using Microsoft.EntityFrameworkCore;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Chat.Application;

/// <summary>
/// Cross-module bridge owned by Chat for Platform Admin live conversation analytics
/// and Failed Webhook Dead-Letter Queue (DLQ) inspection &amp; safe replay.
/// Never exposes raw HMAC secrets or private conversation message bodies.
/// </summary>
public sealed class ChatAdminBridge(
    ChatDbContext db,
    IOutboundWebhookDispatcher dispatcher,
    ICompanyDirectory companies,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock) : IChatAdminBridge
{
    public async Task<ChatPlatformMetrics> GetChatPlatformMetricsAsync(CancellationToken cancellationToken = default)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();

        var conversationStates = await db.Conversations.AsNoTracking().IgnoreQueryFilters()
            .Where(c => !c.IsDeleted)
            .GroupBy(c => c.State)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.Key, g => g.Count, cancellationToken);

        var webhookStatuses = await db.WebhookDeliveries.AsNoTracking().IgnoreQueryFilters()
            .Where(w => !w.IsDeleted)
            .GroupBy(w => w.Status)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.Key, g => g.Count, cancellationToken);

        var aiActive = conversationStates.GetValueOrDefault(ConversationState.AiActive);
        var humanActive = conversationStates.GetValueOrDefault(ConversationState.HumanActive);
        var waiting = conversationStates.GetValueOrDefault(ConversationState.WaitingForHuman);

        return new ChatPlatformMetrics(
            ActiveConversations: aiActive + humanActive + waiting,
            AiActiveConversations: aiActive,
            HumanActiveConversations: humanActive,
            WaitingForHumanConversations: waiting,
            FailedWebhooksDlqCount: webhookStatuses.GetValueOrDefault(WebhookDeliveryStatus.DeadLetter) + webhookStatuses.GetValueOrDefault(WebhookDeliveryStatus.FailedPermanent),
            RetryingWebhooksCount: webhookStatuses.GetValueOrDefault(WebhookDeliveryStatus.Retrying),
            TotalWebhookDeliveries: webhookStatuses.Values.Sum());
    }

    public async Task<PagedResult<AdminWebhookDeliveryItem>> ListFailedWebhookDeliveriesAsync(
        byte? statusFilter,
        Guid? developerTenantId,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var approvedDevs = await companies.ListApprovedDevelopersAsync(null, cancellationToken);
        var devNames = approvedDevs.ToDictionary(d => d.Id, d => d.Name);

        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        var query = db.WebhookDeliveries.AsNoTracking().IgnoreQueryFilters()
            .Where(w => !w.IsDeleted);

        if (statusFilter.HasValue && Enum.IsDefined(typeof(WebhookDeliveryStatus), statusFilter.Value))
        {
            var status = (WebhookDeliveryStatus)statusFilter.Value;
            query = query.Where(w => w.Status == status);
        }
        else
        {
            query = query.Where(w =>
                w.Status == WebhookDeliveryStatus.DeadLetter
                || w.Status == WebhookDeliveryStatus.FailedPermanent
                || w.Status == WebhookDeliveryStatus.Retrying);
        }

        if (developerTenantId.HasValue)
        {
            query = query.Where(w => w.TenantId == developerTenantId.Value);
        }

        var total = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderByDescending(w => w.LastAttemptAtUtc ?? w.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(w => new
            {
                w.Id,
                w.TenantId,
                w.EventId,
                w.EventType,
                w.ConversationId,
                w.CorrelationId,
                w.TargetUrl,
                w.Status,
                w.AttemptCount,
                w.MaxAttempts,
                w.LastHttpStatusCode,
                w.LastLatencyMs,
                w.LastError,
                w.NextRetryAtUtc,
                w.LastAttemptAtUtc,
                w.ReplayedCount,
                w.CreatedAtUtc
            })
            .ToListAsync(cancellationToken);

        var items = rows.Select(w => new AdminWebhookDeliveryItem(
            w.Id,
            w.TenantId,
            devNames.GetValueOrDefault(w.TenantId, "Developer"),
            w.EventId,
            w.EventType,
            w.ConversationId,
            w.CorrelationId,
            w.TargetUrl,
            (byte)w.Status,
            w.AttemptCount,
            w.MaxAttempts,
            w.LastHttpStatusCode,
            w.LastLatencyMs,
            w.LastError,
            w.NextRetryAtUtc,
            w.LastAttemptAtUtc,
            w.ReplayedCount,
            w.CreatedAtUtc)).ToList();

        return new PagedResult<AdminWebhookDeliveryItem>(items, total, page, pageSize);
    }

    public async Task<Result<AdminWebhookDeliveryItem>> ReplayWebhookDeliveryAsync(
        Guid deliveryId,
        CancellationToken cancellationToken = default)
    {
        var now = clock.UtcNow;
        Guid tenantId;

        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var delivery = await db.WebhookDeliveries.IgnoreQueryFilters()
                .FirstOrDefaultAsync(w => !w.IsDeleted && w.Id == deliveryId, cancellationToken);
            if (delivery is null)
            {
                return Result<AdminWebhookDeliveryItem>.Failure(
                    Error.NotFound("WEBHOOK_DELIVERY_NOT_FOUND", "Webhook delivery record was not found."));
            }

            if (delivery.Status == WebhookDeliveryStatus.Succeeded)
            {
                return Result<AdminWebhookDeliveryItem>.Failure(
                    Error.Conflict("WEBHOOK_ALREADY_SUCCEEDED", "Cannot replay a webhook delivery that already succeeded."));
            }

            tenantId = delivery.TenantId;
            delivery.QueueReplay(now);
            await db.SaveChangesAsync(cancellationToken);
        }

        // Attempt immediate signed re-delivery using the existing OutboundWebhookDispatcher
        await dispatcher.DeliverByIdAsync(deliveryId, cancellationToken);

        var devName = await companies.GetNameAsync(tenantId, cancellationToken) ?? "Developer";
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var updated = await db.WebhookDeliveries.AsNoTracking().IgnoreQueryFilters()
                .FirstOrDefaultAsync(w => w.Id == deliveryId, cancellationToken);
            if (updated is null)
            {
                return Result<AdminWebhookDeliveryItem>.Failure(
                    Error.NotFound("WEBHOOK_DELIVERY_NOT_FOUND", "Webhook delivery record was not found."));
            }

            return Result<AdminWebhookDeliveryItem>.Success(new AdminWebhookDeliveryItem(
                updated.Id,
                updated.TenantId,
                devName,
                updated.EventId,
                updated.EventType,
                updated.ConversationId,
                updated.CorrelationId,
                updated.TargetUrl,
                (byte)updated.Status,
                updated.AttemptCount,
                updated.MaxAttempts,
                updated.LastHttpStatusCode,
                updated.LastLatencyMs,
                updated.LastError,
                updated.NextRetryAtUtc,
                updated.LastAttemptAtUtc,
                updated.ReplayedCount,
                updated.CreatedAtUtc));
        }
    }
}

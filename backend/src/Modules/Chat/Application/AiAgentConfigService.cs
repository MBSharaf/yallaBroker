using Microsoft.EntityFrameworkCore;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Chat.Application;

public interface IAiAgentConfigService
{
    Task<AiAgentConfiguration> EnsureDeveloperConfigAsync(Guid developerTenantId, CancellationToken ct = default);
    Task<Result<AiAgentConfigDto>> GetConfigAsync(CancellationToken ct = default);
    Task<Result<AiAgentConfigDto>> UpdateConfigAsync(UpdateAiAgentConfigRequest request, CancellationToken ct = default);
    Task<Result<RotateAiAgentCredentialsResponse>> RotateCredentialsAsync(CancellationToken ct = default);
    Task<Result<PagedResult<WebhookDeliveryDto>>> ListDeliveriesAsync(WebhookDeliveryFilter filter, CancellationToken ct = default);
    Task<Result<WebhookDeliveryDto>> ReplayDeliveryAsync(Guid deliveryId, CancellationToken ct = default);
}

public sealed class AiAgentConfigService(
    ChatDbContext db,
    ICompanyDirectory companies,
    IWebhookSignatureService signatures,
    ISecretProtector secretProtector,
    IOutboundWebhookDispatcher webhookDispatcher,
    ITenantContext tenantContext,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock) : IAiAgentConfigService
{
    private const int MaxPageSize = 100;

    public async Task<AiAgentConfiguration> EnsureDeveloperConfigAsync(Guid developerTenantId, CancellationToken ct = default)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var existing = await db.AiAgentConfigurations.IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.TenantId == developerTenantId && !c.IsDeleted, ct);
            if (existing is not null)
            {
                return existing;
            }

            var devName = await companies.GetNameAsync(developerTenantId, ct) ?? "Developer";
            var (agentKeyId, rawSecret) = signatures.GenerateCredentials();
            var protectedSecret = secretProtector.Protect(rawSecret);
            var created = AiAgentConfiguration.CreateDefault(developerTenantId, devName, agentKeyId, protectedSecret, clock.UtcNow);
            db.AiAgentConfigurations.Add(created);

            try
            {
                await db.SaveChangesAsync(ct);
                return created;
            }
            catch (DbUpdateException)
            {
                db.Entry(created).State = EntityState.Detached;
                return await db.AiAgentConfigurations.IgnoreQueryFilters()
                    .FirstAsync(c => c.TenantId == developerTenantId && !c.IsDeleted, ct);
            }
        }
    }

    public async Task<Result<AiAgentConfigDto>> GetConfigAsync(CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can manage AI agent settings.");
        }

        var config = await EnsureDeveloperConfigAsync(tenantContext.TenantId.Value, ct);
        return Result<AiAgentConfigDto>.Success(ToDto(config));
    }

    public async Task<Result<AiAgentConfigDto>> UpdateConfigAsync(UpdateAiAgentConfigRequest request, CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can update AI agent settings.");
        }

        if (!request.UseBuiltInSandbox && request.IsEnabled && string.IsNullOrWhiteSpace(request.OutboundWebhookUrl))
        {
            return Error.Validation("WEBHOOK_URL_REQUIRED", "Outbound webhook URL is required when built-in sandbox is disabled.");
        }

        var config = await EnsureDeveloperConfigAsync(tenantContext.TenantId.Value, ct);
        var now = clock.UtcNow;
        var previous = new { config.AssistantDisplayNameEn, config.IsEnabled, config.UseBuiltInSandbox, config.OutboundWebhookUrl };
        config.UpdateSettings(
            request.AssistantDisplayNameEn,
            request.AssistantDisplayNameAr,
            request.IsEnabled,
            request.UseBuiltInSandbox,
            request.OutboundWebhookUrl,
            request.TimeoutSeconds,
            request.MaxRetryAttempts,
            request.EscalationKeywordsCsv,
            now);

        db.AddAuditEntry(clock, new AuditEntry(
            "AI_AGENT_CONFIG_UPDATED",
            nameof(AiAgentConfiguration),
            config.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(previous),
            NewValuesJson: AuditJson.Serialize(new { config.AssistantDisplayNameEn, config.IsEnabled, config.UseBuiltInSandbox, config.OutboundWebhookUrl })));

        await db.SaveChangesAsync(ct);
        return Result<AiAgentConfigDto>.Success(ToDto(config));
    }

    public async Task<Result<RotateAiAgentCredentialsResponse>> RotateCredentialsAsync(CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can rotate AI agent credentials.");
        }

        var config = await EnsureDeveloperConfigAsync(tenantContext.TenantId.Value, ct);
        var now = clock.UtcNow;
        var (newKeyId, newRawSecret) = signatures.GenerateCredentials();
        var protectedSecret = secretProtector.Protect(newRawSecret);
        config.RotateCredentials(newKeyId, protectedSecret, now);

        db.AddAuditEntry(clock, new AuditEntry(
            "AI_AGENT_CREDENTIALS_ROTATED",
            nameof(AiAgentConfiguration),
            config.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { AgentKeyId = newKeyId, RotatedAtUtc = now })));

        await db.SaveChangesAsync(ct);
        return Result<RotateAiAgentCredentialsResponse>.Success(new RotateAiAgentCredentialsResponse(newKeyId, newRawSecret, now));
    }

    public async Task<Result<PagedResult<WebhookDeliveryDto>>> ListDeliveriesAsync(WebhookDeliveryFilter filter, CancellationToken ct = default)
    {
        var isAdmin = tenantContext.CompanyType == CompanyType.Platform && tenantContext.ActorType == ActorType.PlatformAdmin;
        var isDev = tenantContext.CompanyType == CompanyType.Developer && tenantContext.TenantId.HasValue;
        if (!isAdmin && !isDev)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Only developers or platform administrators can view webhook deliveries.");
        }

        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, MaxPageSize);

        if (isAdmin)
        {
            using (mutableTenantContext.BeginTemporarySystemBypass())
            {
                var adminQuery = db.WebhookDeliveries.AsNoTracking().IgnoreQueryFilters().Where(d => !d.IsDeleted);
                return Result<PagedResult<WebhookDeliveryDto>>.Success(await QueryDeliveriesAsync(adminQuery, filter, page, pageSize, ct));
            }
        }

        var devQuery = db.WebhookDeliveries.AsNoTracking().Where(d => d.TenantId == tenantContext.TenantId!.Value);
        return Result<PagedResult<WebhookDeliveryDto>>.Success(await QueryDeliveriesAsync(devQuery, filter, page, pageSize, ct));
    }

    public async Task<Result<WebhookDeliveryDto>> ReplayDeliveryAsync(Guid deliveryId, CancellationToken ct = default)
    {
        var isAdmin = tenantContext.CompanyType == CompanyType.Platform && tenantContext.ActorType == ActorType.PlatformAdmin;
        var isDev = tenantContext.CompanyType == CompanyType.Developer && tenantContext.TenantId.HasValue;
        if (!isAdmin && !isDev)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Only developers or platform administrators can replay webhook deliveries.");
        }

        WebhookDelivery? delivery;
        if (isAdmin)
        {
            using (mutableTenantContext.BeginTemporarySystemBypass())
            {
                delivery = await db.WebhookDeliveries.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(d => d.Id == deliveryId && !d.IsDeleted, ct);
            }
        }
        else
        {
            delivery = await db.WebhookDeliveries
                .FirstOrDefaultAsync(d => d.Id == deliveryId && d.TenantId == tenantContext.TenantId!.Value, ct);
        }

        if (delivery is null)
        {
            return Error.NotFound("WEBHOOK_DELIVERY_NOT_FOUND", "Webhook delivery record not found.");
        }

        var now = clock.UtcNow;
        delivery.QueueReplay(now);
        db.AddAuditEntry(clock, new AuditEntry(
            "WEBHOOK_DELIVERY_REPLAYED",
            nameof(WebhookDelivery),
            delivery.Id.ToString(),
            OverrideTenantId: delivery.TenantId,
            NewValuesJson: AuditJson.Serialize(new { delivery.EventType, delivery.ReplayedCount })));
        await db.SaveChangesAsync(ct);

        await webhookDispatcher.DeliverByIdAsync(delivery.Id, ct);

        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var refreshed = await db.WebhookDeliveries.AsNoTracking().IgnoreQueryFilters()
                .FirstAsync(d => d.Id == delivery.Id, ct);
            return Result<WebhookDeliveryDto>.Success(ToDeliveryDto(refreshed));
        }
    }

    private static async Task<PagedResult<WebhookDeliveryDto>> QueryDeliveriesAsync(
        IQueryable<WebhookDelivery> query,
        WebhookDeliveryFilter filter,
        int page,
        int pageSize,
        CancellationToken ct)
    {
        if (filter.DeveloperTenantId.HasValue)
        {
            query = query.Where(d => d.TenantId == filter.DeveloperTenantId.Value);
        }
        if (filter.Status.HasValue)
        {
            query = query.Where(d => d.Status == filter.Status.Value);
        }
        if (filter.ConversationId.HasValue)
        {
            query = query.Where(d => d.ConversationId == filter.ConversationId.Value);
        }

        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(d => d.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(d => new WebhookDeliveryDto(
                d.Id, d.TenantId, d.EventId, d.EventType, d.ConversationId, d.CorrelationId,
                d.IdempotencyKey, d.TargetUrl, d.Status, d.AttemptCount, d.MaxAttempts,
                d.LastHttpStatusCode, d.LastLatencyMs, d.LastError, d.NextRetryAtUtc,
                d.LastAttemptAtUtc, d.CompletedAtUtc, d.ReplayedCount, d.CreatedAtUtc))
            .ToListAsync(ct);

        return new PagedResult<WebhookDeliveryDto>(items, total, page, pageSize);
    }

    private static AiAgentConfigDto ToDto(AiAgentConfiguration c) => new(
        c.Id, c.TenantId, c.AssistantDisplayNameEn, c.AssistantDisplayNameAr,
        c.IsEnabled, c.UseBuiltInSandbox, c.AgentKeyId,
        HasHmacSecret: !string.IsNullOrWhiteSpace(c.WebhookHmacSecretProtected),
        c.OutboundWebhookUrl, c.TimeoutSeconds, c.MaxRetryAttempts,
        c.EscalationKeywordsCsv, c.CredentialsRotatedAtUtc, c.RowVersion);

    private static WebhookDeliveryDto ToDeliveryDto(WebhookDelivery d) => new(
        d.Id, d.TenantId, d.EventId, d.EventType, d.ConversationId, d.CorrelationId,
        d.IdempotencyKey, d.TargetUrl, d.Status, d.AttemptCount, d.MaxAttempts,
        d.LastHttpStatusCode, d.LastLatencyMs, d.LastError, d.NextRetryAtUtc,
        d.LastAttemptAtUtc, d.CompletedAtUtc, d.ReplayedCount, d.CreatedAtUtc);
}

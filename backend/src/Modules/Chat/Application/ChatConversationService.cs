using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Email;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Modules.Chat.Realtime;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Chat.Application;

public interface IChatConversationService
{
    Task<Result<ConversationDetailDto>> StartOrGetConversationAsync(StartConversationRequest request, CancellationToken ct = default);
    Task<Result<PagedResult<ConversationSummaryDto>>> ListConversationsAsync(ConversationFilter filter, CancellationToken ct = default);
    Task<Result<ConversationDetailDto>> GetConversationDetailAsync(Guid conversationId, CancellationToken ct = default);
    Task<Result<PagedResult<ChatMessageDto>>> ListMessagesAsync(Guid conversationId, int page, int pageSize, CancellationToken ct = default);
    Task<Result<ChatMessageDto>> SendMessageAsync(Guid conversationId, SendChatMessageRequest request, CancellationToken ct = default);
    Task<Result> MarkReadAsync(Guid conversationId, CancellationToken ct = default);
    Task<Result> BroadcastTypingAsync(Guid conversationId, bool isTyping, CancellationToken ct = default);
    Task<Result<ConversationSummaryDto>> RequestHumanEscalationAsync(Guid conversationId, EscalateConversationRequest request, CancellationToken ct = default);
    Task<Result<ConversationSummaryDto>> RateConversationAsync(Guid conversationId, RateConversationRequest request, CancellationToken ct = default);
    Task<Result<ConversationSummaryDto>> TakeoverConversationAsync(Guid conversationId, TakeoverConversationRequest request, CancellationToken ct = default);
    Task<Result<ConversationSummaryDto>> HandbackToAiAsync(Guid conversationId, HandbackConversationRequest request, CancellationToken ct = default);
    Task<Result<ConversationSummaryDto>> CloseConversationAsync(Guid conversationId, CancellationToken ct = default);
    Task<Result<ConversationSummaryDto>> ArchiveConversationAsync(Guid conversationId, CancellationToken ct = default);
    Task<Result<DeveloperChatDashboardDto>> GetDeveloperDashboardAsync(CancellationToken ct = default);
}

/// <summary>
/// Orchestrates real-time B2B Chat conversations between Brokerages and Developers,
/// including transparent AI Assistant vs Human Takeover lifecycle, DataScope filtering,
/// verified S3 attachments, live SignalR broadcasts, and unified Phase 10 notifications.
/// </summary>
public sealed class ChatConversationService(
    ChatDbContext db,
    IAiAgentConfigService agentConfigService,
    IChatAttachmentService attachmentService,
    IOutboundWebhookDispatcher webhookDispatcher,
    IAiMessageQuota aiQuota,
    IChatRealtimeBroadcaster realtime,
    IChatMetricsReader metricsReader,
    ICompanyDirectory companies,
    IBrokerageCompanyReader brokerageReader,
    IBrokerageTeamScopeReader teamScopeReader,
    IMarketplaceCatalogReader catalogReader,
    IDeveloperSupportAudienceReader staffReader,
    IPermissionEvaluator permissionEvaluator,
    ITenantContext tenantContext,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock,
    WebAppLinks links) : IChatConversationService
{
    private const int MaxPageSize = 100;

    /// <summary>The apps translate this text, so it must stay as it is.</summary>
    private const string PersonRequestedNotice = "Broker requested a human sales advisor";
    private static readonly TimeSpan PersonReminderGap = TimeSpan.FromMinutes(2);
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<Result<ConversationDetailDto>> StartOrGetConversationAsync(StartConversationRequest request, CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Brokerage || !tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only approved brokerage employees can initiate a developer conversation.");
        }

        var brokerageId = tenantContext.TenantId.Value;
        var brokerUserId = tenantContext.UserId.Value;

        var developer = await companies.GetApprovedDeveloperAsync(request.DeveloperTenantId, ct);
        if (developer is null)
        {
            return Error.NotFound("DEVELOPER_NOT_FOUND", "Approved developer company not found.");
        }

        // Validate optional Project/Unit context strictly through Dual-VIP MarketplaceCatalogReader!
        Guid? contextProjectId = null;
        string? contextProjectName = null;
        Guid? contextUnitId = null;
        string? contextUnitCode = null;

        if (request.UnitId.HasValue)
        {
            var unit = await catalogReader.GetUnitDetailAsync(request.UnitId.Value, ct);
            if (unit is null || unit.Summary.DeveloperId != developer.Id)
            {
                return Error.NotFound("UNIT_NOT_FOUND", "Unit is not visible or does not belong to this developer.");
            }

            contextProjectId = unit.Summary.ProjectId;
            contextProjectName = unit.Summary.ProjectName;
            contextUnitId = unit.Summary.Id;
            contextUnitCode = unit.Summary.Code;
        }
        else if (request.ProjectId.HasValue)
        {
            var project = await catalogReader.GetProjectDetailAsync(request.ProjectId.Value, ct);
            if (project is null || project.Summary.DeveloperId != developer.Id)
            {
                return Error.NotFound("PROJECT_NOT_FOUND", "Project is not visible or does not belong to this developer.");
            }

            contextProjectId = project.Summary.Id;
            contextProjectName = project.Summary.Name;
        }

        // Ensure developer has an AI agent config provisioned
        var agentConfig = await agentConfigService.EnsureDeveloperConfigAsync(developer.Id, ct);

        // Reuse open conversation for same (Developer, Brokerage, Broker, Project) when available
        var existing = await db.Conversations
            .Where(c => c.DeveloperTenantId == developer.Id
                && c.BrokerageTenantId == brokerageId
                && c.BrokerUserId == brokerUserId
                && c.ContextProjectId == contextProjectId
                && c.State != ConversationState.Closed
                && c.State != ConversationState.Archived)
            .OrderByDescending(c => c.LastMessageAtUtc)
            .FirstOrDefaultAsync(ct);

        var now = clock.UtcNow;
        Conversation conversation;
        if (existing is not null)
        {
            if (contextUnitId.HasValue && existing.ContextUnitId != contextUnitId)
            {
                existing.UpdateContext(contextProjectId, contextProjectName, contextUnitId, contextUnitCode, now);
                await db.SaveChangesAsync(ct);
            }

            conversation = existing;
        }
        else
        {
            var brokerageIdentity = await brokerageReader.GetBrokerageIdentityAsync(brokerageId, ct);
            var brokerName = await staffReader.GetUserFullNameAsync(brokerUserId, ct) ?? "Broker";
            conversation = Conversation.Create(
                developer.Id,
                developer.Name,
                brokerageId,
                brokerageIdentity?.Name ?? "Brokerage",
                brokerUserId,
                brokerName,
                contextProjectId,
                contextProjectName,
                contextUnitId,
                contextUnitCode,
                now);

            db.Conversations.Add(conversation);
            db.ActivityLogs.Add(ActivityLog.Create(
                brokerageId,
                brokerUserId,
                tenantContext.ActorType,
                "CONVERSATION_STARTED",
                nameof(Conversation),
                conversation.Id.ToString(),
                $"Started conversation with {developer.Name}{(contextProjectName is not null ? $" ({contextProjectName})" : string.Empty)}.",
                now));
            await db.SaveChangesAsync(ct);
        }

        if (!string.IsNullOrWhiteSpace(request.InitialMessage))
        {
            await SendMessageAsync(
                conversation.Id,
                new SendChatMessageRequest(ChatMessageType.Text, request.InitialMessage.Trim()),
                ct);
        }

        return await GetConversationDetailAsync(conversation.Id, ct);
    }

    public async Task<Result<PagedResult<ConversationSummaryDto>>> ListConversationsAsync(ConversationFilter filter, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Only company employees can access chat conversations.");
        }

        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize <= 0 ? 25 : filter.PageSize, 1, MaxPageSize);

        var scopedQuery = await BuildScopedConversationsQueryAsync(tenantId, userId, companyType, ct);
        if (scopedQuery is null)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Missing required chat view permission.");
        }

        if (filter.State.HasValue)
        {
            scopedQuery = scopedQuery.Where(c => c.State == filter.State.Value);
        }
        if (filter.DeveloperId.HasValue)
        {
            scopedQuery = scopedQuery.Where(c => c.DeveloperTenantId == filter.DeveloperId.Value);
        }
        if (filter.ProjectId.HasValue)
        {
            scopedQuery = scopedQuery.Where(c => c.ContextProjectId == filter.ProjectId.Value);
        }
        if (filter.UnreadOnly)
        {
            scopedQuery = companyType == CompanyType.Developer
                ? scopedQuery.Where(c => c.DeveloperUnreadCount > 0)
                : scopedQuery.Where(c => c.BrokerUnreadCount > 0);
        }
        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var term = filter.Search.Trim();
            scopedQuery = scopedQuery.Where(c =>
                c.DeveloperName.Contains(term)
                || c.BrokerageName.Contains(term)
                || c.BrokerDisplayName.Contains(term)
                || (c.ContextProjectName != null && c.ContextProjectName.Contains(term))
                || (c.LastMessagePreview != null && c.LastMessagePreview.Contains(term)));
        }

        var total = await scopedQuery.CountAsync(ct);
        var rows = await scopedQuery
            .OrderByDescending(c => c.LastMessageAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var devNames = await LoadAssistantNamesAsync(rows.Select(r => r.DeveloperTenantId).Distinct().ToArray(), ct);
        var items = rows.Select(c => ToSummaryDto(c, companyType, devNames)).ToList();

        return Result<PagedResult<ConversationSummaryDto>>.Success(new PagedResult<ConversationSummaryDto>(items, total, page, pageSize));
    }

    public async Task<Result<ConversationDetailDto>> GetConversationDetailAsync(Guid conversationId, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Only company employees can view conversations.");
        }

        var scoped = await BuildScopedConversationsQueryAsync(tenantId, userId, companyType, ct);
        if (scoped is null)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Missing chat view permission.");
        }

        var conversation = await scoped.FirstOrDefaultAsync(c => c.Id == conversationId, ct);
        if (conversation is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        var agentConfig = await agentConfigService.EnsureDeveloperConfigAsync(conversation.DeveloperTenantId, ct);
        var takeoverLogs = await db.ConversationTakeoverLogs.AsNoTracking()
            .Where(l => l.ConversationId == conversation.Id)
            .OrderByDescending(l => l.StartedAtUtc)
            .Take(20)
            .Select(l => new TakeoverLogDto(l.Id, l.EmployeeUserId, l.EmployeeDisplayName, l.StartedAtUtc, l.EndedAtUtc, l.HandbackReason))
            .ToListAsync(ct);

        var now = clock.UtcNow;
        var attachments = await db.ChatMessageAttachments.AsNoTracking()
            .Where(a => a.ConversationId == conversation.Id && a.IsVerified && a.MessageId != null)
            .OrderByDescending(a => a.CreatedAtUtc)
            .Take(30)
            .ToListAsync(ct);

        var nameLookup = new Dictionary<Guid, (string En, string Ar)>
        {
            [conversation.DeveloperTenantId] = (agentConfig.AssistantDisplayNameEn, agentConfig.AssistantDisplayNameAr)
        };

        return Result<ConversationDetailDto>.Success(new ConversationDetailDto(
            ToSummaryDto(conversation, companyType, nameLookup),
            agentConfig.IsEnabled,
            takeoverLogs,
            attachments.Select(a => attachmentService.ToDownloadDto(a, now)).ToList()));
    }

    public async Task<Result<PagedResult<ChatMessageDto>>> ListMessagesAsync(Guid conversationId, int page, int pageSize, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Only company employees can view chat messages.");
        }

        var scoped = await BuildScopedConversationsQueryAsync(tenantId, userId, companyType, ct);
        if (scoped is null)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Missing chat view permission.");
        }

        var conv = await scoped
            .Where(c => c.Id == conversationId)
            .Select(c => new { c.Id, c.DeveloperTenantId, c.BrokerageTenantId, c.BrokerUserId })
            .FirstOrDefaultAsync(ct);

        if (conv is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        var safePage = Math.Max(1, page);
        var safeSize = Math.Clamp(pageSize <= 0 ? 50 : pageSize, 1, MaxPageSize);

        var baseQuery = db.ChatMessages.AsNoTracking().Where(m => m.ConversationId == conversationId);
        var total = await baseQuery.CountAsync(ct);
        var messages = await baseQuery
            .Include(m => m.Attachments)
            .OrderByDescending(m => m.CreatedAtUtc)
            .Skip((safePage - 1) * safeSize)
            .Take(safeSize)
            .ToListAsync(ct);

        messages.Reverse(); // Chronological order inside the page

        // Hydrate referenced unit previews safely (for Brokerage: filtered through Dual-VIP MarketplaceCatalogReader!)
        var allUnitIds = messages
            .Where(m => !string.IsNullOrWhiteSpace(m.ReferencedUnitIdsJson))
            .SelectMany(m => ParseGuidList(m.ReferencedUnitIdsJson))
            .Distinct()
            .ToArray();

        var unitMap = await HydrateReferencedUnitsAsync(allUnitIds, conv.DeveloperTenantId, conv.BrokerageTenantId, conv.BrokerUserId, ct);
        var now = clock.UtcNow;

        var items = messages.Select(m => MapMessageDto(m, unitMap, now)).ToList();
        return Result<PagedResult<ChatMessageDto>>.Success(new PagedResult<ChatMessageDto>(items, total, safePage, safeSize));
    }

    public async Task<Result<ChatMessageDto>> SendMessageAsync(Guid conversationId, SendChatMessageRequest request, CancellationToken ct = default)
    {
        var saved = await db.RetryOnConflictAsync(() => SaveMessageAsync(conversationId, request, ct), ct);
        if (saved.IsFailure)
        {
            return saved.Error;
        }

        var (message, conversation, tookOver) = saved.Value;
        var dto = MapMessageDto(message, new Dictionary<Guid, ReferencedUnitPreviewDto>(), clock.UtcNow);
        // Without a conversation the message is a repeat of one that was already saved and announced.
        if (conversation is not null)
        {
            await AnnounceMessageAsync(conversation, message, dto, tookOver, ct);
        }

        return Result<ChatMessageDto>.Success(dto);
    }

    private sealed record SavedMessage(ChatMessage Message, Conversation? Conversation, bool TookOver);

    private async Task<Result<SavedMessage>> SaveMessageAsync(Guid conversationId, SendChatMessageRequest request, CancellationToken ct)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Only company employees can send messages.");
        }

        var conversation = await db.Conversations.FirstOrDefaultAsync(c => c.Id == conversationId, ct);
        if (conversation is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        if (conversation.State is ConversationState.Closed or ConversationState.Archived)
        {
            return Error.Conflict("CONVERSATION_CLOSED", "Cannot send messages to a closed or archived conversation.");
        }

        // Enforce Broker Own-scope vs Team/Company scope
        if (companyType == CompanyType.Brokerage)
        {
            var canSend = await HasBrokerAccessToConversationAsync(tenantId, userId, conversation, ct);
            if (!canSend)
            {
                return Error.Forbidden("DATA_SCOPE_FORBIDDEN", "Conversation is outside your authorized data scope.");
            }
        }

        // Idempotency via ClientMessageId (critical for flaky mobile connections)
        if (!string.IsNullOrWhiteSpace(request.ClientMessageId))
        {
            var cleanClientId = request.ClientMessageId.Trim();
            var existingMsg = await db.ChatMessages.AsNoTracking()
                .Include(m => m.Attachments)
                .FirstOrDefaultAsync(m => m.ConversationId == conversationId && m.ClientMessageId == cleanClientId, ct);
            if (existingMsg is not null)
            {
                return Result<SavedMessage>.Success(new SavedMessage(existingMsg, Conversation: null, TookOver: false));
            }
        }

        var now = clock.UtcNow;

        // Validate and bind verified attachments
        var boundAttachments = new List<ChatMessageAttachment>();
        if (request.AttachmentIds is { Count: > 0 })
        {
            var requestedIds = request.AttachmentIds.Distinct().ToArray();
            boundAttachments = await db.ChatMessageAttachments
                .Where(a => a.ConversationId == conversationId
                    && requestedIds.Contains(a.Id)
                    && a.IsVerified
                    && a.MessageId == null)
                .ToListAsync(ct);

            if (boundAttachments.Count != requestedIds.Length)
            {
                return Error.Validation("INVALID_ATTACHMENTS", "One or more attachments are unverified, already attached, or do not belong to this conversation.");
            }
        }

        var senderDisplayName = await staffReader.GetUserFullNameAsync(userId, ct)
            ?? (companyType == CompanyType.Developer ? "Developer Advisor" : "Broker");

        // Developer reply rules: requires HumanActive (or auto-takeover if explicitly requested and permitted)
        var autoTookOver = false;
        if (companyType == CompanyType.Developer)
        {
            if (conversation.State != ConversationState.HumanActive)
            {
                if (!request.AutoTakeover)
                {
                    return Error.Conflict("TAKEOVER_REQUIRED", "Take over the conversation from the AI assistant before replying as a human employee.");
                }

                var effective = await permissionEvaluator.GetEffectivePermissionsAsync(userId, tenantId, tenantContext.ActorType, companyType, ct);
                if (effective is null || !effective.Permissions.Contains(P.Chat.Takeover))
                {
                    return Error.Forbidden("ACCESS_FORBIDDEN", "Missing chat.takeover permission to claim this conversation.");
                }

                var log = conversation.StartHumanTakeover(userId, senderDisplayName, now);
                db.ConversationTakeoverLogs.Add(log);
                autoTookOver = true;
            }
        }

        var resolvedType = ResolveMessageType(request.MessageType, boundAttachments);
        var senderType = companyType == CompanyType.Developer ? ChatSenderType.DeveloperHuman : ChatSenderType.Broker;

        var message = ChatMessage.Create(
            conversation.Id,
            conversation.DeveloperTenantId,
            conversation.BrokerageTenantId,
            senderType,
            userId,
            senderDisplayName,
            resolvedType,
            request.TextContent,
            now,
            request.ClientMessageId,
            request.InReplyToMessageId);

        db.ChatMessages.Add(message);
        foreach (var att in boundAttachments)
        {
            att.AttachToMessage(message.Id, now);
            message.Attachments.Add(att);
        }

        var preview = !string.IsNullOrWhiteSpace(request.TextContent)
            ? request.TextContent.Trim()
            : $"[{resolvedType}] {boundAttachments.FirstOrDefault()?.FileName ?? "Attachment"}";
        conversation.RecordMessage(senderType, preview, now);

        // Emit Outbox notifications through Phase 10 unified engine
        if (companyType == CompanyType.Developer)
        {
            db.AddOutboxEvent(new ChatNotificationOutboxDomainEvent(new ChatNotificationOutboxPayload(
                Guid.CreateVersion7(),
                now,
                conversation.Id,
                conversation.DeveloperTenantId,
                conversation.BrokerageTenantId,
                TargetUserId: conversation.BrokerUserId,
                NotifyDeveloperSupportTeam: false,
                IsHumanReply: true,
                IsHighPriority: true,
                TitleEn: $"{senderDisplayName} ({conversation.DeveloperName}) replied",
                TitleAr: $"{senderDisplayName} ({conversation.DeveloperName}) رد عليك",
                BodyEn: Truncate(preview, 160),
                BodyAr: Truncate(preview, 160),
                DeepLink: $"/portal/chat/{conversation.Id}")), tenantId);
        }
        else if (conversation.State is ConversationState.HumanActive or ConversationState.WaitingForHuman)
        {
            db.AddOutboxEvent(new ChatNotificationOutboxDomainEvent(new ChatNotificationOutboxPayload(
                Guid.CreateVersion7(),
                now,
                conversation.Id,
                conversation.DeveloperTenantId,
                conversation.BrokerageTenantId,
                TargetUserId: conversation.ActiveHumanEmployeeId,
                NotifyDeveloperSupportTeam: !conversation.ActiveHumanEmployeeId.HasValue,
                IsHumanReply: false,
                IsHighPriority: true,
                TitleEn: $"New broker message from {conversation.BrokerageName}",
                TitleAr: $"رسالة جديدة من {conversation.BrokerageName}",
                BodyEn: $"{senderDisplayName}: {Truncate(preview, 140)}",
                BodyAr: $"{senderDisplayName}: {Truncate(preview, 140)}",
                DeepLink: $"/portal/chat/{conversation.Id}")), conversation.DeveloperTenantId);
        }

        await db.SaveChangesAsync(ct);
        return Result<SavedMessage>.Success(new SavedMessage(message, conversation, autoTookOver));
    }

    /// <summary>Tells the open pages and, while the AI answers this chat, the developer's AI agent.</summary>
    private async Task AnnounceMessageAsync(Conversation conversation, ChatMessage message, ChatMessageDto dto, bool tookOver, CancellationToken ct)
    {
        var now = message.CreatedAtUtc;
        await realtime.BroadcastMessageAsync(conversation.DeveloperTenantId, conversation.BrokerageTenantId, dto, ct);

        if (tookOver)
        {
            await BroadcastTakeoverStartedAsync(conversation, now, ct);
        }

        // Dispatch Outbound AI Webhook ONLY when Broker sends while conversation is AI_Active (DOC-10 Section 3.1)!
        if (message.SenderType == ChatSenderType.Broker && conversation.State == ConversationState.AiActive)
        {
            if (await IsAiAgentEnabledAsync(conversation.DeveloperTenantId, ct)
                && !await aiQuota.TryConsumeAsync(conversation.DeveloperTenantId, ct))
            {
                await db.RetryOnConflictAsync(() => HandToSalesTeamAsync(conversation.Id, now, ct), ct);
                return;
            }

            var brokerageIdentity = await brokerageReader.GetBrokerageIdentityAsync(conversation.BrokerageTenantId, ct);
            var webhookPayload = new
            {
                eventId = Guid.CreateVersion7(),
                eventType = "chat.message.received",
                occurredAtUtc = now,
                correlationId = tenantContext.CorrelationId,
                developerTenantId = conversation.DeveloperTenantId,
                conversation = new
                {
                    conversationId = conversation.Id,
                    state = "AI_Active",
                    contextProjectId = conversation.ContextProjectId,
                    contextUnitId = conversation.ContextUnitId
                },
                sender = new
                {
                    userId = message.SenderUserId,
                    brokerageTenantId = conversation.BrokerageTenantId,
                    brokerageName = conversation.BrokerageName,
                    displayName = message.SenderDisplayName,
                    verifiedVisibilityContext = new
                    {
                        isPlatformVip = brokerageIdentity?.IsPlatformVip ?? false
                    }
                },
                message = new
                {
                    messageId = message.Id,
                    messageType = message.MessageType.ToString(),
                    textContent = message.TextContent,
                    attachments = dto.Attachments.Select(a => new
                    {
                        attachmentId = a.Id,
                        fileName = a.FileName,
                        mimeType = a.ContentType,
                        sizeBytes = a.SizeBytes,
                        durationSeconds = a.DurationSeconds,
                        // Disk storage gives a path on this site; the assistant runs elsewhere and needs all of it.
                        presignedDownloadUrl = a.DownloadUrl.StartsWith('/') ? links.To(a.DownloadUrl.TrimStart('/')) : a.DownloadUrl,
                        urlExpiresAtUtc = a.UrlExpiresAtUtc
                    }),
                    sentAtUtc = message.CreatedAtUtc
                }
            };

            await webhookDispatcher.DispatchEventAsync(
                conversation.DeveloperTenantId,
                "chat.message.received",
                conversation.Id,
                idempotencyKey: $"msg_{message.Id:N}",
                webhookPayload,
                ct);
        }
    }

    private async Task<bool> IsAiAgentEnabledAsync(Guid developerTenantId, CancellationToken ct)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        return await db.AiAgentConfigurations.AsNoTracking().IgnoreQueryFilters()
            .AnyAsync(c => c.TenantId == developerTenantId && !c.IsDeleted && c.IsEnabled, ct);
    }

    /// <summary>The developer's AI allowance is spent, or its plan ended. The broker still gets an answer, from a person.</summary>
    private async Task<bool> HandToSalesTeamAsync(Guid conversationId, DateTime now, CancellationToken ct)
    {
        var conversation = await db.Conversations.FirstAsync(c => c.Id == conversationId, ct);
        conversation.RequestHumanEscalation("The AI assistant is paused.", now);
        db.AddOutboxEvent(new ChatNotificationOutboxDomainEvent(new ChatNotificationOutboxPayload(
            Guid.CreateVersion7(),
            now,
            conversation.Id,
            conversation.DeveloperTenantId,
            conversation.BrokerageTenantId,
            TargetUserId: null,
            NotifyDeveloperSupportTeam: true,
            IsHumanReply: false,
            IsHighPriority: true,
            TitleEn: "The AI assistant is paused: a broker is waiting",
            TitleAr: "المساعد الذكي متوقف، وفيه بروكر مستني رد",
            BodyEn: $"Reply to {conversation.BrokerageName}. The AI messages are used up or the plan ended. Turn the assistant back on from Billing.",
            BodyAr: $"رد على {conversation.BrokerageName}. رسايل المساعد خلصت أو الاشتراك انتهى. رجّعه من صفحة الاشتراك.",
            DeepLink: $"/portal/chat/{conversation.Id}")), conversation.DeveloperTenantId);
        await db.SaveChangesAsync(ct);

        await realtime.BroadcastStateChangedAsync(
            conversation.DeveloperTenantId,
            conversation.BrokerageTenantId,
            new ChatStateChangedEvent(
                conversation.Id, conversation.State, conversation.ActiveHumanEmployeeId,
                conversation.ActiveHumanDisplayName, conversation.TakeoverStartedAtUtc,
                conversation.TakeoverEndedAtUtc, conversation.EscalationReason, now),
            ct);
        return true;
    }

    public Task<Result> MarkReadAsync(Guid conversationId, CancellationToken ct = default)
        => db.RetryOnConflictAsync(() => SaveReadAsync(conversationId, ct), ct);

    private async Task<Result> SaveReadAsync(Guid conversationId, CancellationToken ct)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Result.Failure(Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required."));
        }

        var conversation = await db.Conversations.FirstOrDefaultAsync(c => c.Id == conversationId, ct);
        if (conversation is null)
        {
            return Result.Failure(Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found."));
        }

        if (companyType == CompanyType.Brokerage && !await HasBrokerAccessToConversationAsync(tenantId, userId, conversation, ct))
        {
            return Result.Failure(Error.Forbidden("DATA_SCOPE_FORBIDDEN", "Conversation is outside your data scope."));
        }

        var now = clock.UtcNow;
        if (companyType == CompanyType.Brokerage)
        {
            conversation.MarkReadByBroker();
            var unread = await db.ChatMessages
                .Where(m => m.ConversationId == conversationId && m.SenderType != ChatSenderType.Broker && m.ReadByBrokerAtUtc == null)
                .ToListAsync(ct);
            foreach (var msg in unread) msg.MarkReadByBroker(now);
        }
        else
        {
            conversation.MarkReadByDeveloper();
            var unread = await db.ChatMessages
                .Where(m => m.ConversationId == conversationId && m.SenderType == ChatSenderType.Broker && m.ReadByDeveloperAtUtc == null)
                .ToListAsync(ct);
            foreach (var msg in unread) msg.MarkReadByDeveloper(now);
        }

        await db.SaveChangesAsync(ct);
        await realtime.BroadcastMessagesReadAsync(conversationId, new ChatMessagesReadEvent(conversationId, companyType, now), ct);
        return Result.Success();
    }

    public async Task<Result> BroadcastTypingAsync(Guid conversationId, bool isTyping, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out _, out var userId, out var companyType))
        {
            return Result.Failure(Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required."));
        }

        var exists = await db.Conversations.AsNoTracking().AnyAsync(c => c.Id == conversationId, ct);
        if (!exists)
        {
            return Result.Failure(Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found."));
        }

        var displayName = await staffReader.GetUserFullNameAsync(userId, ct) ?? "User";
        var senderType = companyType == CompanyType.Developer ? ChatSenderType.DeveloperHuman : ChatSenderType.Broker;
        await realtime.BroadcastTypingAsync(conversationId, new ChatTypingEvent(conversationId, senderType, displayName, isTyping, clock.UtcNow), ct);
        return Result.Success();
    }

    public Task<Result<ConversationSummaryDto>> RateConversationAsync(
        Guid conversationId,
        RateConversationRequest request,
        CancellationToken ct = default)
        => db.RetryOnConflictAsync(() => SaveRatingAsync(conversationId, request.Stars, ct), ct);

    /// <summary>Only the broker of the conversation rates it, not their manager.</summary>
    private async Task<Result<ConversationSummaryDto>> SaveRatingAsync(Guid conversationId, byte stars, CancellationToken ct)
    {
        if (!tenantContext.TryGetCompanyCaller(out _, out var userId, out var companyType) || companyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only the broker of a conversation can rate it.");
        }

        var conversation = await db.Conversations.FirstOrDefaultAsync(c => c.Id == conversationId && c.BrokerUserId == userId, ct);
        if (conversation is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        conversation.Rate(stars, clock.UtcNow);
        await db.SaveChangesAsync(ct);
        var config = await agentConfigService.EnsureDeveloperConfigAsync(conversation.DeveloperTenantId, ct);
        return ToSummaryDto(conversation, companyType, new Dictionary<Guid, (string En, string Ar)>
        {
            [conversation.DeveloperTenantId] = (config.AssistantDisplayNameEn, config.AssistantDisplayNameAr)
        });
    }

    public Task<Result<ConversationSummaryDto>> RequestHumanEscalationAsync(
        Guid conversationId,
        EscalateConversationRequest request,
        CancellationToken ct = default)
        => db.RetryOnConflictAsync(() => SaveEscalationAsync(conversationId, request, ct), ct);

    private async Task<Result<ConversationSummaryDto>> SaveEscalationAsync(
        Guid conversationId,
        EscalateConversationRequest request,
        CancellationToken ct)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only brokerage employees can request human escalation.");
        }

        var conversation = await db.Conversations.FirstOrDefaultAsync(c => c.Id == conversationId, ct);
        if (conversation is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        if (!await HasBrokerAccessToConversationAsync(tenantId, userId, conversation, ct))
        {
            return Error.Forbidden("DATA_SCOPE_FORBIDDEN", "Conversation is outside your data scope.");
        }

        if (conversation.State is ConversationState.Closed or ConversationState.Archived)
        {
            return Error.Conflict("CONVERSATION_CLOSED", "Cannot escalate a closed conversation.");
        }

        var now = clock.UtcNow;
        if (conversation.State != ConversationState.AiActive && await HasJustAskedForPersonAsync(conversation.Id, now, ct))
        {
            // A second tap. The employees already have the notification.
            var assistantNames = await LoadAssistantNamesAsync([conversation.DeveloperTenantId], ct);
            return Result<ConversationSummaryDto>.Success(ToSummaryDto(conversation, companyType, assistantNames));
        }

        conversation.RequestHumanEscalation(request.Reason, now);

        var notice = ChatMessage.Create(
            conversation.Id, conversation.DeveloperTenantId, conversation.BrokerageTenantId,
            ChatSenderType.System, userId, "System", ChatMessageType.SystemNotice,
            string.IsNullOrWhiteSpace(request.Reason)
                ? $"{PersonRequestedNotice}."
                : $"{PersonRequestedNotice}: {request.Reason.Trim()}",
            now);
        db.ChatMessages.Add(notice);

        db.AddOutboxEvent(new ChatNotificationOutboxDomainEvent(new ChatNotificationOutboxPayload(
            Guid.CreateVersion7(),
            now,
            conversation.Id,
            conversation.DeveloperTenantId,
            conversation.BrokerageTenantId,
            TargetUserId: null,
            NotifyDeveloperSupportTeam: true,
            IsHumanReply: false,
            IsHighPriority: true,
            TitleEn: $"Human Takeover Requested — {conversation.BrokerageName}",
            TitleAr: $"بروكر من {conversation.BrokerageName} عايز يكلم موظف",
            BodyEn: string.IsNullOrWhiteSpace(request.Reason)
                ? $"{conversation.BrokerDisplayName} requested a human advisor."
                : request.Reason.Trim(),
            BodyAr: string.IsNullOrWhiteSpace(request.Reason)
                ? $"{conversation.BrokerDisplayName} عايز يكلم موظف مبيعات."
                : request.Reason.Trim(),
            DeepLink: $"/portal/chat/{conversation.Id}")), conversation.DeveloperTenantId);

        await db.SaveChangesAsync(ct);

        await realtime.BroadcastStateChangedAsync(
            conversation.DeveloperTenantId,
            conversation.BrokerageTenantId,
            new ChatStateChangedEvent(
                conversation.Id, conversation.State, conversation.ActiveHumanEmployeeId,
                conversation.ActiveHumanDisplayName, conversation.TakeoverStartedAtUtc,
                conversation.TakeoverEndedAtUtc, conversation.EscalationReason, now),
            ct);

        var names = await LoadAssistantNamesAsync([conversation.DeveloperTenantId], ct);
        return Result<ConversationSummaryDto>.Success(ToSummaryDto(conversation, companyType, names));
    }

    /// <summary>A broker who still waits after <see cref="PersonReminderGap"/> may remind the employees.</summary>
    private Task<bool> HasJustAskedForPersonAsync(Guid conversationId, DateTime now, CancellationToken ct)
    {
        var since = now - PersonReminderGap;
        return db.ChatMessages.AsNoTracking().AnyAsync(
            m => m.ConversationId == conversationId
                && m.SenderType == ChatSenderType.System
                && m.CreatedAtUtc > since
                && m.TextContent != null
                && m.TextContent.StartsWith(PersonRequestedNotice), ct);
    }

    public async Task<Result<ConversationSummaryDto>> TakeoverConversationAsync(
        Guid conversationId,
        TakeoverConversationRequest request,
        CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can take over a conversation from AI.");
        }

        var conversation = await db.Conversations.FirstOrDefaultAsync(c => c.Id == conversationId, ct);
        if (conversation is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        if (conversation.State is ConversationState.Closed or ConversationState.Archived)
        {
            return Error.Conflict("CONVERSATION_CLOSED", "Cannot take over a closed or archived conversation.");
        }

        // The version guards a colleague's takeover. A new message changes it too, and an AI reply must not block an employee.
        if (request.RowVersion is { Length: > 0 } && conversation.State == ConversationState.HumanActive && conversation.ActiveHumanEmployeeId != userId)
        {
            db.Entry(conversation).Property(c => c.RowVersion).OriginalValue = request.RowVersion;
        }

        var now = clock.UtcNow;
        var employeeName = await staffReader.GetUserFullNameAsync(userId, ct) ?? "Developer Advisor";

        // Close any previous open takeover log cleanly if reassigning between human employees
        var openLogs = await db.ConversationTakeoverLogs
            .Where(l => l.ConversationId == conversationId && l.EndedAtUtc == null)
            .ToListAsync(ct);
        foreach (var open in openLogs) open.End(now, $"Transferred to {employeeName}");

        var takeoverLog = conversation.StartHumanTakeover(userId, employeeName, now);
        db.ConversationTakeoverLogs.Add(takeoverLog);

        var notice = ChatMessage.Create(
            conversation.Id, conversation.DeveloperTenantId, conversation.BrokerageTenantId,
            ChatSenderType.System, userId, employeeName, ChatMessageType.SystemNotice,
            $"{employeeName} joined the conversation (Human Advisor).",
            now);
        db.ChatMessages.Add(notice);
        conversation.RecordMessage(ChatSenderType.System, notice.TextContent!, now);

        db.AddAuditEntry(clock, new AuditEntry(
            "CHAT_HUMAN_TAKEOVER_STARTED",
            nameof(Conversation),
            conversation.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { EmployeeUserId = userId, EmployeeDisplayName = employeeName })));

        db.ActivityLogs.Add(ActivityLog.Create(
            tenantId, userId, tenantContext.ActorType, "CHAT_TAKEOVER", nameof(Conversation), conversation.Id.ToString(),
            $"Took over conversation with {conversation.BrokerageName} from AI assistant.", now));

        db.AddOutboxEvent(new ChatNotificationOutboxDomainEvent(new ChatNotificationOutboxPayload(
            Guid.CreateVersion7(),
            now,
            conversation.Id,
            conversation.DeveloperTenantId,
            conversation.BrokerageTenantId,
            TargetUserId: conversation.BrokerUserId,
            NotifyDeveloperSupportTeam: false,
            IsHumanReply: true,
            IsHighPriority: true,
            TitleEn: $"{employeeName} joined your chat",
            TitleAr: $"{employeeName} دخل المحادثة",
            BodyEn: $"{employeeName} from {conversation.DeveloperName} has taken over from the AI assistant.",
            BodyAr: $"{employeeName} من {conversation.DeveloperName} هيكمل معاك بدل المساعد.",
            DeepLink: $"/portal/chat/{conversation.Id}")), tenantId);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Error.Conflict("TAKEOVER_CONFLICT", "Another employee modified or claimed this conversation simultaneously. Please refresh.");
        }

        await BroadcastTakeoverStartedAsync(conversation, now, ct);

        var names = await LoadAssistantNamesAsync([conversation.DeveloperTenantId], ct);
        return Result<ConversationSummaryDto>.Success(ToSummaryDto(conversation, companyType, names));
    }

    public Task<Result<ConversationSummaryDto>> HandbackToAiAsync(
        Guid conversationId,
        HandbackConversationRequest request,
        CancellationToken ct = default)
        => db.RetryOnConflictAsync(() => SaveHandbackAsync(conversationId, request, ct), ct);

    private async Task<Result<ConversationSummaryDto>> SaveHandbackAsync(
        Guid conversationId,
        HandbackConversationRequest request,
        CancellationToken ct)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can return a conversation to AI.");
        }

        var conversation = await db.Conversations.FirstOrDefaultAsync(c => c.Id == conversationId, ct);
        if (conversation is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        if (conversation.State is ConversationState.Closed or ConversationState.Archived)
        {
            return Error.Conflict("CONVERSATION_CLOSED", "Cannot hand back a closed or archived conversation.");
        }

        var now = clock.UtcNow;
        var openLogs = await db.ConversationTakeoverLogs
            .Where(l => l.ConversationId == conversationId && l.EndedAtUtc == null)
            .ToListAsync(ct);
        foreach (var open in openLogs) open.End(now, request.Reason);

        conversation.HandbackToAi(now);
        var notice = ChatMessage.Create(
            conversation.Id, conversation.DeveloperTenantId, conversation.BrokerageTenantId,
            ChatSenderType.System, userId, "System", ChatMessageType.SystemNotice,
            "Conversation returned to the AI assistant.",
            now);
        db.ChatMessages.Add(notice);
        conversation.RecordMessage(ChatSenderType.System, notice.TextContent!, now);

        db.AddAuditEntry(clock, new AuditEntry(
            "CHAT_HUMAN_HANDBACK_TO_AI",
            nameof(Conversation),
            conversation.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { request.Reason })));

        await db.SaveChangesAsync(ct);

        await realtime.BroadcastStateChangedAsync(
            conversation.DeveloperTenantId,
            conversation.BrokerageTenantId,
            new ChatStateChangedEvent(
                conversation.Id, conversation.State, null, null,
                conversation.TakeoverStartedAtUtc, conversation.TakeoverEndedAtUtc, null, now),
            ct);

        await webhookDispatcher.DispatchEventAsync(
            conversation.DeveloperTenantId,
            "chat.takeover.ended",
            conversation.Id,
            idempotencyKey: $"handback_{conversation.Id:N}_{now.Ticks}",
            new
            {
                eventId = Guid.CreateVersion7(),
                eventType = "chat.takeover.ended",
                occurredAtUtc = now,
                developerTenantId = conversation.DeveloperTenantId,
                conversationId = conversation.Id,
                newState = "AI_Active",
                reason = request.Reason
            },
            ct);

        var names = await LoadAssistantNamesAsync([conversation.DeveloperTenantId], ct);
        return Result<ConversationSummaryDto>.Success(ToSummaryDto(conversation, companyType, names));
    }

    public Task<Result<ConversationSummaryDto>> CloseConversationAsync(Guid conversationId, CancellationToken ct = default)
        => db.RetryOnConflictAsync(() => TransitionTerminalStateAsync(conversationId, archive: false, ct), ct);

    public Task<Result<ConversationSummaryDto>> ArchiveConversationAsync(Guid conversationId, CancellationToken ct = default)
        => db.RetryOnConflictAsync(() => TransitionTerminalStateAsync(conversationId, archive: true, ct), ct);

    public async Task<Result<DeveloperChatDashboardDto>> GetDeveloperDashboardAsync(CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out _, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can view the live chat dashboard.");
        }

        var config = await agentConfigService.EnsureDeveloperConfigAsync(tenantId, ct);
        var kpis = await metricsReader.GetDeveloperChatKpisAsync(tenantId, ct);
        var since24h = clock.UtcNow.AddHours(-24);

        var succeeded24h = await db.WebhookDeliveries.AsNoTracking()
            .CountAsync(d => d.Status == WebhookDeliveryStatus.Succeeded && d.CompletedAtUtc >= since24h, ct);
        var retrying = await db.WebhookDeliveries.AsNoTracking()
            .CountAsync(d => d.Status == WebhookDeliveryStatus.Retrying || d.Status == WebhookDeliveryStatus.Pending, ct);
        var deadLetter = await db.WebhookDeliveries.AsNoTracking()
            .CountAsync(d => d.Status == WebhookDeliveryStatus.DeadLetter, ct);

        var ratings = await db.Conversations.AsNoTracking()
            .Where(c => c.BrokerRating != null)
            .GroupBy(_ => 1)
            .Select(g => new { Average = g.Average(c => (double)c.BrokerRating!.Value), Count = g.Count() })
            .FirstOrDefaultAsync(ct);

        var attentionRows = await db.Conversations.AsNoTracking()
            .Where(c => c.State == ConversationState.WaitingForHuman || c.State == ConversationState.HumanActive || c.DeveloperUnreadCount > 0)
            .OrderByDescending(c => c.State == ConversationState.WaitingForHuman)
            .ThenByDescending(c => c.LastMessageAtUtc)
            .Take(12)
            .ToListAsync(ct);

        var names = new Dictionary<Guid, (string En, string Ar)>
        {
            [tenantId] = (config.AssistantDisplayNameEn, config.AssistantDisplayNameAr)
        };

        return Result<DeveloperChatDashboardDto>.Success(new DeveloperChatDashboardDto(
            kpis,
            config.IsEnabled,
            config.UseBuiltInSandbox,
            config.AssistantDisplayNameEn,
            config.AssistantDisplayNameAr,
            succeeded24h,
            retrying,
            deadLetter,
            attentionRows.Select(c => ToSummaryDto(c, CompanyType.Developer, names)).ToList(),
            ratings?.Average,
            ratings?.Count ?? 0));
    }

    private async Task<Result<ConversationSummaryDto>> TransitionTerminalStateAsync(Guid conversationId, bool archive, CancellationToken ct)
    {
        if (!tenantContext.TryGetCompanyCaller(out _, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can close or archive conversations.");
        }

        var conversation = await db.Conversations.FirstOrDefaultAsync(c => c.Id == conversationId, ct);
        if (conversation is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        var now = clock.UtcNow;
        var openLogs = await db.ConversationTakeoverLogs
            .Where(l => l.ConversationId == conversationId && l.EndedAtUtc == null)
            .ToListAsync(ct);
        foreach (var open in openLogs) open.End(now, archive ? "Conversation archived" : "Conversation closed");

        if (archive) conversation.Archive(now);
        else conversation.Close(now);

        db.AddAuditEntry(clock, new AuditEntry(
            archive ? "CHAT_CONVERSATION_ARCHIVED" : "CHAT_CONVERSATION_CLOSED",
            nameof(Conversation),
            conversation.Id.ToString()));

        await db.SaveChangesAsync(ct);

        await realtime.BroadcastStateChangedAsync(
            conversation.DeveloperTenantId,
            conversation.BrokerageTenantId,
            new ChatStateChangedEvent(
                conversation.Id, conversation.State, null, null,
                conversation.TakeoverStartedAtUtc, conversation.TakeoverEndedAtUtc, null, now),
            ct);

        await webhookDispatcher.DispatchEventAsync(
            conversation.DeveloperTenantId,
            "chat.conversation.closed",
            conversation.Id,
            idempotencyKey: $"close_{conversation.Id:N}_{now.Ticks}",
            new
            {
                eventId = Guid.CreateVersion7(),
                eventType = "chat.conversation.closed",
                occurredAtUtc = now,
                developerTenantId = conversation.DeveloperTenantId,
                conversationId = conversation.Id,
                newState = conversation.State.ToString()
            },
            ct);

        var names = await LoadAssistantNamesAsync([conversation.DeveloperTenantId], ct);
        return Result<ConversationSummaryDto>.Success(ToSummaryDto(conversation, companyType, names));
    }

    private async Task BroadcastTakeoverStartedAsync(Conversation conversation, DateTime now, CancellationToken ct)
    {
        await realtime.BroadcastStateChangedAsync(
            conversation.DeveloperTenantId,
            conversation.BrokerageTenantId,
            new ChatStateChangedEvent(
                conversation.Id, conversation.State, conversation.ActiveHumanEmployeeId,
                conversation.ActiveHumanDisplayName, conversation.TakeoverStartedAtUtc,
                conversation.TakeoverEndedAtUtc, conversation.EscalationReason, now),
            ct);

        await webhookDispatcher.DispatchEventAsync(
            conversation.DeveloperTenantId,
            "chat.takeover.started",
            conversation.Id,
            idempotencyKey: $"takeover_{conversation.Id:N}_{now.Ticks}",
            new
            {
                eventId = Guid.CreateVersion7(),
                eventType = "chat.takeover.started",
                occurredAtUtc = now,
                developerTenantId = conversation.DeveloperTenantId,
                conversationId = conversation.Id,
                newState = "Human_Active",
                assignedEmployee = new
                {
                    userId = conversation.ActiveHumanEmployeeId,
                    displayName = conversation.ActiveHumanDisplayName
                }
            },
            ct);
    }

    private async Task<IQueryable<Conversation>?> BuildScopedConversationsQueryAsync(
        Guid tenantId,
        Guid userId,
        CompanyType companyType,
        CancellationToken ct)
    {
        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(
            userId, tenantId, tenantContext.ActorType, companyType, ct);
        if (effective is null) return null;

        if (companyType == CompanyType.Developer)
        {
            if (!effective.Permissions.Contains(P.Chat.View)) return null;
            var query = db.Conversations.AsNoTracking().Where(c => c.DeveloperTenantId == tenantId);
            if (effective.DataScope == DataScope.Own)
            {
                query = query.Where(c => c.ActiveHumanEmployeeId == userId || c.State == ConversationState.WaitingForHuman || c.State == ConversationState.AiActive);
            }

            return query;
        }

        if (companyType == CompanyType.Brokerage)
        {
            if (!effective.Permissions.Contains(P.BrokerChat.View)) return null;
            var query = db.Conversations.AsNoTracking().Where(c => c.BrokerageTenantId == tenantId);
            if (effective.DataScope == DataScope.Own)
            {
                return query.Where(c => c.BrokerUserId == userId);
            }

            if (effective.DataScope == DataScope.Team)
            {
                var teamMembers = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, DataScope.Team, effective.TeamId, ct);
                var allowedUserIds = teamMembers.Select(m => m.UserId).ToHashSet();
                allowedUserIds.Add(userId);
                return query.Where(c => allowedUserIds.Contains(c.BrokerUserId));
            }

            return query;
        }

        return null;
    }

    private async Task<bool> HasBrokerAccessToConversationAsync(Guid tenantId, Guid userId, Conversation conversation, CancellationToken ct)
    {
        if (conversation.BrokerageTenantId != tenantId) return false;
        if (conversation.BrokerUserId == userId) return true;

        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(
            userId, tenantId, tenantContext.ActorType, CompanyType.Brokerage, ct);
        if (effective is null) return false;
        if (effective.DataScope == DataScope.Company) return true;
        if (effective.DataScope == DataScope.Team)
        {
            var members = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, DataScope.Team, effective.TeamId, ct);
            return members.Any(m => m.UserId == conversation.BrokerUserId);
        }

        return false;
    }

    private async Task<Dictionary<Guid, (string En, string Ar)>> LoadAssistantNamesAsync(Guid[] developerIds, CancellationToken ct)
    {
        if (developerIds.Length == 0) return [];
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            return await db.AiAgentConfigurations.AsNoTracking().IgnoreQueryFilters()
                .Where(c => developerIds.Contains(c.TenantId) && !c.IsDeleted)
                .Select(c => new { c.TenantId, c.AssistantDisplayNameEn, c.AssistantDisplayNameAr })
                .ToDictionaryAsync(x => x.TenantId, x => (x.AssistantDisplayNameEn, x.AssistantDisplayNameAr), ct);
        }
    }

    private async Task<Dictionary<Guid, ReferencedUnitPreviewDto>> HydrateReferencedUnitsAsync(
        Guid[] unitIds,
        Guid developerTenantId,
        Guid brokerageTenantId,
        Guid brokerUserId,
        CancellationToken ct)
    {
        if (unitIds.Length == 0) return [];
        var brokerageIdentity = await brokerageReader.GetBrokerageIdentityAsync(brokerageTenantId, ct);
        var isVip = brokerageIdentity?.IsPlatformVip ?? false;

        using (mutableTenantContext.BeginVerifiedBrokerageEvaluationScope(brokerageTenantId, isVip, brokerUserId))
        {
            var units = await catalogReader.GetUnitsByIdsAsync(unitIds, ct);
            return units
                .Where(u => u.DeveloperId == developerTenantId)
                .ToDictionary(u => u.Id, ReferencedUnitPreviewDto.From);
        }
    }

    private ChatMessageDto MapMessageDto(ChatMessage msg, Dictionary<Guid, ReferencedUnitPreviewDto> unitMap, DateTime now)
    {
        var attachments = msg.Attachments
            .Where(a => a.IsVerified)
            .Select(a => attachmentService.ToDownloadDto(a, now))
            .ToList();

        var referenced = ParseGuidList(msg.ReferencedUnitIdsJson)
            .Where(unitMap.ContainsKey)
            .Select(id => unitMap[id])
            .ToList();

        return new ChatMessageDto(
            msg.Id, msg.ConversationId, msg.SenderType, msg.SenderUserId, msg.SenderDisplayName,
            msg.MessageType, msg.TextContent, msg.DeliveryStatus, msg.ClientMessageId,
            msg.InReplyToMessageId, attachments, referenced, msg.CreatedAtUtc,
            msg.ReadByBrokerAtUtc, msg.ReadByDeveloperAtUtc);
    }

    private static ConversationSummaryDto ToSummaryDto(
        Conversation c,
        CompanyType viewerType,
        Dictionary<Guid, (string En, string Ar)> assistantNames)
    {
        var (en, ar) = assistantNames.TryGetValue(c.DeveloperTenantId, out var pair)
            ? pair
            : ($"{c.DeveloperName} AI Assistant", $"مساعد {c.DeveloperName} الذكي");

        return new ConversationSummaryDto(
            c.Id, c.DeveloperTenantId, c.DeveloperName, c.BrokerageTenantId, c.BrokerageName,
            c.BrokerUserId, c.BrokerDisplayName, c.ContextProjectId, c.ContextProjectName,
            c.ContextUnitId, c.ContextUnitCode, c.State, en, ar,
            c.ActiveHumanEmployeeId, c.ActiveHumanDisplayName, c.TakeoverStartedAtUtc,
            c.TakeoverEndedAtUtc, c.EscalationReason, c.LastMessagePreview, c.LastMessageAtUtc,
            UnreadCount: viewerType == CompanyType.Developer ? c.DeveloperUnreadCount : c.BrokerUnreadCount,
            c.RowVersion,
            c.BrokerRating);
    }

    private static ChatMessageType ResolveMessageType(ChatMessageType requested, IReadOnlyList<ChatMessageAttachment> attachments)
    {
        if (requested != ChatMessageType.Text) return requested;
        return attachments.Count > 0 ? attachments[0].AttachmentKind : ChatMessageType.Text;
    }

    private static IReadOnlyList<Guid> ParseGuidList(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            return JsonSerializer.Deserialize<Guid[]>(json, JsonOptions) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }

    private static string Truncate(string text, int maxLen)
        => text.Length <= maxLen ? text : text[..maxLen] + "...";
}

using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
using Platform.Modules.Chat.Application;
using Platform.Modules.Chat.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Chat.Endpoints;

/// <summary>
/// Thin Minimal API endpoints for B2B Chat, Human Takeover, AI Agent Settings,
/// HMAC-signed Inbound AI Webhooks, and the Authorized AI Live Inventory Gateway.
/// </summary>
public static class ChatEndpoints
{
    private const int MaxWebhookBodyBytes = 256 * 1024;

    public static RouteGroupBuilder MapChatModuleEndpoints(this RouteGroupBuilder v1Group)
    {
        var chat = v1Group.MapGroup("/chat")
            .WithTags("Chat & AI")
            .RequireAuthorization("ApprovedCompanyOnly");

        // Start or reuse a conversation (Brokerage -> Developer)
        chat.MapPost("/conversations", async (
            StartConversationRequest request,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.StartOrGetConversationAsync(request, ct)).ToHttpResult(http))
            .ValidateRequest<StartConversationRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.BrokerChat.Send));

        // List conversations (Developer or Brokerage — DataScope enforced in ChatConversationService)
        chat.MapGet("/conversations", async (
            ConversationState? state,
            Guid? developerId,
            Guid? projectId,
            string? search,
            bool? unreadOnly,
            int? page,
            int? pageSize,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
        {
            var filter = new ConversationFilter(state, developerId, projectId, search, unreadOnly ?? false, page ?? 1, pageSize ?? 25);
            return (await svc.ListConversationsAsync(filter, ct)).ToHttpResult(http);
        });

        // Conversation detail (includes Takeover history & verified shared attachments)
        chat.MapGet("/conversations/{conversationId:guid}", async (
            Guid conversationId,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.GetConversationDetailAsync(conversationId, ct)).ToHttpResult(http));

        // Paginated messages with fresh presigned attachment URLs & filtered referenced units
        chat.MapGet("/conversations/{conversationId:guid}/messages", async (
            Guid conversationId,
            int? page,
            int? pageSize,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.ListMessagesAsync(conversationId, page ?? 1, pageSize ?? 50, ct)).ToHttpResult(http));

        // Send message (Broker requires broker_chat.send; Developer requires chat.reply)
        chat.MapPost("/conversations/{conversationId:guid}/messages", async (
            Guid conversationId,
            SendChatMessageRequest request,
            IChatConversationService svc,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var required = tenant.CompanyType == CompanyType.Developer ? P.Chat.Reply : P.BrokerChat.Send;
            if (!await permissions.HasPermissionAsync(tenant, required, ct))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(http);
            }

            return (await svc.SendMessageAsync(conversationId, request, ct)).ToHttpResult(http);
        }).ValidateRequest<SendChatMessageRequest>();

        // Prepare & Confirm tenant-isolated S3 chat attachments (images, voice notes, audio, documents, video)
        chat.MapPost("/conversations/{conversationId:guid}/attachments/prepare", async (
            Guid conversationId,
            PrepareChatAttachmentRequest request,
            IChatAttachmentService attachments,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var required = tenant.CompanyType == CompanyType.Developer ? P.Chat.Reply : P.BrokerChat.Send;
            if (!await permissions.HasPermissionAsync(tenant, required, ct))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(http);
            }

            return (await attachments.PrepareUploadAsync(conversationId, request, ct)).ToHttpResult(http);
        }).ValidateRequest<PrepareChatAttachmentRequest>();

        chat.MapPost("/conversations/{conversationId:guid}/attachments/{attachmentId:guid}/confirm", async (
            Guid conversationId,
            Guid attachmentId,
            IChatAttachmentService attachments,
            HttpContext http,
            CancellationToken ct) =>
            (await attachments.ConfirmUploadAsync(conversationId, attachmentId, ct)).ToHttpResult(http));

        // Mark conversation read
        chat.MapPost("/conversations/{conversationId:guid}/read", async (
            Guid conversationId,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.MarkReadAsync(conversationId, ct)).ToHttpResult(http));

        // Broadcast typing indicator
        chat.MapPost("/conversations/{conversationId:guid}/typing", async (
            Guid conversationId,
            SendTypingRequest request,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.BroadcastTypingAsync(conversationId, request.IsTyping, ct)).ToHttpResult(http));

        // Broker requests human advisor
        chat.MapPost("/conversations/{conversationId:guid}/escalate", async (
            Guid conversationId,
            EscalateConversationRequest request,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.RequestHumanEscalationAsync(conversationId, request, ct)).ToHttpResult(http))
            .ValidateRequest<EscalateConversationRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.BrokerChat.Send));

        chat.MapPut("/conversations/{conversationId:guid}/rating", async (
            Guid conversationId,
            RateConversationRequest request,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.RateConversationAsync(conversationId, request, ct)).ToHttpResult(http))
            .ValidateRequest<RateConversationRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.BrokerChat.Send));

        // Developer Human Takeover / Handback / Close / Archive
        chat.MapPost("/conversations/{conversationId:guid}/takeover", async (
            Guid conversationId,
            TakeoverConversationRequest? request,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.TakeoverConversationAsync(conversationId, request ?? new TakeoverConversationRequest(), ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Chat.Takeover));

        chat.MapPost("/conversations/{conversationId:guid}/handback", async (
            Guid conversationId,
            HandbackConversationRequest request,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.HandbackToAiAsync(conversationId, request, ct)).ToHttpResult(http))
            .ValidateRequest<HandbackConversationRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Chat.Handback));

        chat.MapPost("/conversations/{conversationId:guid}/close", async (
            Guid conversationId,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.CloseConversationAsync(conversationId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Chat.Close));

        chat.MapPost("/conversations/{conversationId:guid}/archive", async (
            Guid conversationId,
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.ArchiveConversationAsync(conversationId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Chat.Close));

        // Developer Live Chat Dashboard
        chat.MapGet("/developer/dashboard", async (
            IChatConversationService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.GetDeveloperDashboardAsync(ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Chat.View));

        // Developer AI Agent Configuration & Credentials Rotation
        chat.MapGet("/agent-config", async (
            IAiAgentConfigService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.GetConfigAsync(ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Chat.AgentSettingsManage));

        chat.MapPut("/agent-config", async (
            UpdateAiAgentConfigRequest request,
            IAiAgentConfigService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.UpdateConfigAsync(request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateAiAgentConfigRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Chat.AgentSettingsManage));

        chat.MapPost("/agent-config/rotate-credentials", async (
            IAiAgentConfigService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.RotateCredentialsAsync(ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Chat.AgentSettingsManage));

        // Webhook Delivery History & DLQ Replay (Developer agent_settings.manage OR Platform Admin webhooks_dlq.manage)
        chat.MapGet("/webhooks/deliveries", async (
            WebhookDeliveryStatus? status,
            Guid? conversationId,
            Guid? developerTenantId,
            int? page,
            int? pageSize,
            IAiAgentConfigService svc,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var required = tenant.CompanyType == CompanyType.Platform ? P.PlatformAdmin.WebhooksDlqManage : P.Chat.AgentSettingsManage;
            if (!await permissions.HasPermissionAsync(tenant, required, ct))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(http);
            }

            var filter = new WebhookDeliveryFilter(status, conversationId, developerTenantId, page ?? 1, pageSize ?? 25);
            return (await svc.ListDeliveriesAsync(filter, ct)).ToHttpResult(http);
        });

        chat.MapPost("/webhooks/deliveries/{deliveryId:guid}/replay", async (
            Guid deliveryId,
            IAiAgentConfigService svc,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var required = tenant.CompanyType == CompanyType.Platform ? P.PlatformAdmin.WebhooksDlqManage : P.Chat.AgentSettingsManage;
            if (!await permissions.HasPermissionAsync(tenant, required, ct))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(http);
            }

            return (await svc.ReplayDeliveryAsync(deliveryId, ct)).ToHttpResult(http);
        });

        // ===== ZERO-TRUST EXTERNAL AI AUTOMATION ENDPOINTS (HMAC-SHA256 Authenticated, NO JWT/Cookie) =====
        var webhooks = v1Group.MapGroup("/webhooks/ai")
            .WithTags("AI Webhooks")
            .AllowAnonymous()
            .RequireRateLimiting(RateLimitPolicies.AiAgents)
            // The body is read before its signature can be checked. The longest answer is 4,000 characters.
            .WithMetadata(new RequestSizeLimitAttribute(MaxWebhookBodyBytes));

        webhooks.MapPost("/messages", async (
            HttpContext http,
            IInboundAiWebhookService inbound,
            CancellationToken ct) =>
        {
            var rawBody = await ReadRawBodyAsync(http.Request, ct);
            var res = await inbound.HandleInboundMessageAsync(
                http.Request.Headers[ChatWebhookHeaders.AgentKey].FirstOrDefault(),
                http.Request.Headers[ChatWebhookHeaders.Timestamp].FirstOrDefault(),
                http.Request.Headers[ChatWebhookHeaders.Signature].FirstOrDefault(),
                http.Request.Headers[ChatWebhookHeaders.IdempotencyKey].FirstOrDefault(),
                http.Request.Headers[ChatWebhookHeaders.CorrelationId].FirstOrDefault(),
                rawBody,
                ct);

            if (!res.IsSuccess) return res.Error!.ToProblemResult(http);
            if (res.Value!.Status == "suppressed_human_active")
            {
                return Results.Accepted(value: res.Value);
            }

            return Results.Ok(res.Value);
        });

        webhooks.MapPost("/typing", async (
            HttpContext http,
            IInboundAiWebhookService inbound,
            CancellationToken ct) =>
        {
            var rawBody = await ReadRawBodyAsync(http.Request, ct);
            var res = await inbound.HandleInboundTypingAsync(
                http.Request.Headers[ChatWebhookHeaders.AgentKey].FirstOrDefault(),
                http.Request.Headers[ChatWebhookHeaders.Timestamp].FirstOrDefault(),
                http.Request.Headers[ChatWebhookHeaders.Signature].FirstOrDefault(),
                rawBody,
                ct);
            return res.ToHttpResult(http);
        });

        var aiGateway = v1Group.MapGroup("/ai-gateway")
            .WithTags("Authorized AI Gateway")
            .AllowAnonymous()
            .RequireRateLimiting(RateLimitPolicies.AiAgents);

        aiGateway.MapGet("/live-inventory/search", async (
            Guid conversationId,
            string? search,
            Guid? projectId,
            int? bedrooms,
            decimal? maxPrice,
            decimal? minArea,
            int? pageSize,
            HttpContext http,
            IAiInventoryGatewayService gateway,
            CancellationToken ct) =>
        {
            var canonical = $"GET.{http.Request.Path}{http.Request.QueryString}";
            var query = new AiLiveInventorySearchQuery(conversationId, search, projectId, bedrooms, maxPrice, minArea, pageSize ?? 10);
            var res = await gateway.SearchLiveInventorySignedAsync(
                http.Request.Headers[ChatWebhookHeaders.AgentKey].FirstOrDefault(),
                http.Request.Headers[ChatWebhookHeaders.Timestamp].FirstOrDefault(),
                http.Request.Headers[ChatWebhookHeaders.Signature].FirstOrDefault(),
                canonical,
                query,
                ct);
            return res.ToHttpResult(http);
        });

        return v1Group;
    }

    private static async Task<string> ReadRawBodyAsync(HttpRequest request, CancellationToken ct)
    {
        using var reader = new StreamReader(request.Body, Encoding.UTF8, detectEncodingFromByteOrderMarks: false, leaveOpen: true);
        return await reader.ReadToEndAsync(ct);
    }
}

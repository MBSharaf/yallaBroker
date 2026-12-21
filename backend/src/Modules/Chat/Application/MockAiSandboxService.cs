using System.Globalization;
using System.Text;
using System.Text.Json;
using Platform.Modules.Chat.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Chat.Application;

public interface IMockAiSandboxService
{
    Task<(int StatusCode, string Summary)> HandleSignedOutboundEventAsync(
        AiAgentConfiguration config,
        string rawSecret,
        string eventType,
        string timestampHeader,
        string signatureHeader,
        string rawPayloadJson,
        CancellationToken ct = default);
}

/// <summary>
/// Built-in Mock AI Automation Sandbox Server (PART 10 + Phase 12 Plan).
/// Executes the FULL end-to-end production contract:
///   1. Verifies the inbound HMAC-SHA256 signature from our platform.
///   2. Queries the real Authorized AI Live Inventory Gateway (enforcing Dual-VIP &amp; SummaryOnly RLS).
///   3. Detects escalation keywords and replies through the real signed InboundAiWebhookService.
/// </summary>
public sealed class MockAiSandboxService(
    IAiInventoryGatewayService inventoryGateway,
    IInboundAiWebhookService inboundWebhook,
    IWebhookSignatureService signatureService,
    IDateTimeProvider clock) : IMockAiSandboxService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<(int StatusCode, string Summary)> HandleSignedOutboundEventAsync(
        AiAgentConfiguration config,
        string rawSecret,
        string eventType,
        string timestampHeader,
        string signatureHeader,
        string rawPayloadJson,
        CancellationToken ct = default)
    {
        var check = signatureService.VerifySignature(rawSecret, timestampHeader, signatureHeader, rawPayloadJson, clock.UtcNow);
        if (!check.IsValid)
        {
            return (401, $"Sandbox rejected signature: {check.Detail}");
        }

        if (!string.Equals(eventType, "chat.message.received", StringComparison.OrdinalIgnoreCase))
        {
            return (200, $"Sandbox acknowledged lifecycle event {eventType}");
        }

        using var doc = JsonDocument.Parse(rawPayloadJson);
        var root = doc.RootElement;
        var conversationId = root.GetProperty("conversation").GetProperty("conversationId").GetGuid();
        Guid? projectId = root.GetProperty("conversation").TryGetProperty("contextProjectId", out var pEl) && pEl.ValueKind == JsonValueKind.String
            ? pEl.GetGuid()
            : null;
        var messageEl = root.GetProperty("message");
        var messageId = messageEl.GetProperty("messageId").GetGuid();
        var text = messageEl.TryGetProperty("textContent", out var tEl) && tEl.ValueKind == JsonValueKind.String
            ? tEl.GetString() ?? string.Empty
            : string.Empty;
        var hasAttachments = messageEl.TryGetProperty("attachments", out var attEl) && attEl.ValueKind == JsonValueKind.Array && attEl.GetArrayLength() > 0;
        var isArabic = text.Any(ch => ch >= 0x0600 && ch <= 0x06FF);

        // Check configured escalation keywords
        var keywords = config.EscalationKeywordsCsv
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var wantsHuman = keywords.Any(k => text.Contains(k, StringComparison.OrdinalIgnoreCase));

        // Query live inventory strictly through the Authorized AI Gateway (Dual VIP + SummaryOnly enforced!)
        var liveInventoryResult = await inventoryGateway.QueryAuthorizedInventoryAsync(
            config.TenantId,
            new AiLiveInventorySearchQuery(conversationId, ProjectId: projectId, PageSize: 5),
            ct);

        var replyText = BuildSandboxReply(config, liveInventoryResult.Value, text, hasAttachments, wantsHuman, isArabic);
        var referencedUnits = liveInventoryResult.IsSuccess && liveInventoryResult.Value is { Units.Count: > 0 }
            ? liveInventoryResult.Value.Units.Take(2).Select(u => u.UnitId).ToList()
            : [];

        var inboundPayload = new InboundAiMessageWebhookRequest(
            EventType: "ai.message.reply",
            ConversationId: conversationId,
            InReplyToMessageId: messageId,
            MessageType: ChatMessageType.Text,
            TextContent: replyText,
            ReferencedUnitIds: referencedUnits,
            RequestHumanEscalation: wantsHuman,
            EscalationReason: wantsHuman ? (isArabic ? "طلب الوسيط التواصل مع موظف المبيعات." : "Broker requested a human sales advisor.") : null);

        var inboundJson = JsonSerializer.Serialize(inboundPayload, JsonOptions);
        var ts = new DateTimeOffset(DateTime.SpecifyKind(clock.UtcNow, DateTimeKind.Utc)).ToUnixTimeSeconds();
        var inboundSig = signatureService.ComputeSignature(rawSecret, ts, inboundJson);
        var idemKey = $"sandbox_reply_{messageId:N}";

        var result = await inboundWebhook.HandleInboundMessageAsync(
            config.AgentKeyId,
            ts.ToString(CultureInfo.InvariantCulture),
            inboundSig,
            idemKey,
            correlationId: $"sandbox-{messageId:N}",
            inboundJson,
            ct);

        return result.IsSuccess
            ? (200, $"Sandbox delivered reply ({result.Value!.Status})")
            : (500, $"Sandbox inbound failed: {result.Error?.Message}");
    }

    private static string BuildSandboxReply(
        AiAgentConfiguration config,
        AiLiveInventorySearchResponse? inventory,
        string brokerText,
        bool hasAttachments,
        bool wantsHuman,
        bool isArabic)
    {
        if (wantsHuman)
        {
            return isArabic
                ? $"أهلاً بك! قمت بتحويل المحادثة إلى فريق المبيعات البشري لدى {config.AssistantDisplayNameAr} وسينضم إليك موظف مختص فور استلام الطلب."
                : $"Understood! I have escalated this conversation to a human sales advisor. A team member will take over shortly.";
        }

        var sb = new StringBuilder();
        if (hasAttachments && string.IsNullOrWhiteSpace(brokerText))
        {
            sb.Append(isArabic
                ? "تم استلام المرفق بنجاح. "
                : "Attachment received cleanly. ");
        }

        if (inventory is null || (inventory.Projects.Count == 0 && inventory.Units.Count == 0))
        {
            sb.Append(isArabic
                ? $"مرحباً بك مع {config.AssistantDisplayNameAr}! لا توجد وحدات منشورة متاحة للعرض حالياً ضمن نطاق البحث، ويمكنك طلب تحويل المحادثة لموظف المبيعات في أي وقت."
                : $"Welcome to {config.AssistantDisplayNameEn}! No live published units matched this scope right now. You can request a human advisor anytime.");
            return sb.ToString();
        }

        if (inventory.Units.Count > 0)
        {
            var top = inventory.Units[0];
            var priceFormatted = top.Price.ToString("N0", CultureInfo.InvariantCulture);
            sb.Append(isArabic
                ? $"حسب المخزون الحي المعتمد لك الآن: تتوفر الوحدة {top.UnitCode} في مشروع {top.ProjectName} بمساحة {top.AreaSqm:0.##} م² بسعر {priceFormatted} {top.CurrencyCode}."
                : $"From live authorized inventory: Unit {top.UnitCode} in {top.ProjectName} ({top.AreaSqm:0.##} sqm) is listed at {top.CurrencyCode} {priceFormatted}.");
            if (inventory.Units.Count > 1)
            {
                sb.Append(isArabic
                    ? $" كما تتوفر {inventory.Units.Count - 1} وحدات إضافية مطابقة."
                    : $" {inventory.Units.Count - 1} additional matching unit(s) are also visible to your brokerage.");
            }
        }
        else
        {
            var project = inventory.Projects[0];
            var fromPrice = project.FromPrice.HasValue
                ? project.FromPrice.Value.ToString("N0", CultureInfo.InvariantCulture)
                : null;
            sb.Append(isArabic
                ? $"مشروع {project.Name} ({project.District}، {project.City}) متاح بنظام الملخص{(fromPrice is not null ? $" بأسعار تبدأ من {fromPrice} {project.CurrencyCode}" : "")}."
                : $"{project.Name} ({project.District}, {project.City}) is open{(fromPrice is not null ? $" with prices starting from {project.CurrencyCode} {fromPrice}" : "")}.");
        }

        return sb.ToString();
    }
}

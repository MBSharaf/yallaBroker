using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Brokerage.Application;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Chat.Application;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Notifications.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;
using SharedPaged = Platform.Shared.Primitives;

namespace Platform.IntegrationTests;

/// <summary>
/// Comprehensive Phase 12 Integration &amp; Security tests covering:
/// 1. End-to-end Broker -> Built-in Mock AI Sandbox -> Authorized Live Inventory Gateway + Live Overview KPIs
/// 2. Zero-Trust Webhook Security (HMAC-SHA256, Replay Window, Idempotency, Cross-Tenant Agent Spoofing, Unauthorized Unit Reference Stripping)
/// 3. Human Takeover, AI Suppression Race Condition (202 Accepted), Handback, Verified Voice/Image Attachments &amp; Notifications
/// 4. Signed AI Live Inventory Gateway Dual-VIP &amp; SummaryOnly Enforcement
/// </summary>
public sealed class ChatAndAiWebhookTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string AdminEmail = "chat-admin@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";
    private const string StrongPass = "StrongP@ss!2026";
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task BrokerChatWithSandbox_ShouldReplyFromLiveAuthorizedInventory_AndUpdateLiveKpis()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "ChatDev Palm", isVip: false);
        var (_, brokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "ChatBrok Nile", isVip: false);

        // Developer publishes a Public project + unit AND a Private VIP Partner unit
        var pubProj = await CreateAndPublishProjectAsync(devClient, "Palm Lagoon", VisibilityMode.Public);
        var pubUnit = await CreateUnitAsync(devClient, pubProj.Id, "PL-101", 6_500_000m);
        var vipUnit = await CreateUnitAsync(devClient, pubProj.Id, "PL-VIP-999", 18_000_000m);
        (await devClient.PatchAsJsonAsync($"/api/v1/developer/units/{vipUnit.Id}/visibility", new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly))).EnsureSuccessStatusCode();

        // Regular brokerage starts a conversation -> built-in sandbox replies through real HMAC + Live Inventory Gateway!
        var startResp = await brokClient.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(
            DeveloperTenantId: devId,
            ProjectId: pubProj.Id,
            InitialMessage: "What units are available in Palm Lagoon?"));
        startResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var detail = (await startResp.Content.ReadFromJsonAsync<ConversationDetailDto>(JsonOpts))!;
        detail.Summary.State.ShouldBe(ConversationState.AiActive);
        detail.Summary.DeveloperName.ShouldBe("ChatDev Palm");

        // The broker does not wait for the AI, so its answer comes from the background.
        await factory.Services.GetRequiredService<WebhookDeliveryPump>().DrainAsync();

        // Messages must contain Broker message + transparent AI Assistant reply referencing ONLY public unit PL-101 (NEVER PL-VIP-999!)
        var msgsResp = await brokClient.GetAsync($"/api/v1/chat/conversations/{detail.Summary.Id}/messages");
        msgsResp.EnsureSuccessStatusCode();
        var msgs = (await msgsResp.Content.ReadFromJsonAsync<SharedPaged.PagedResult<ChatMessageDto>>(JsonOpts))!;
        msgs.Items.Count.ShouldBe(2);
        msgs.Items[0].SenderType.ShouldBe(ChatSenderType.Broker);
        msgs.Items[1].SenderType.ShouldBe(ChatSenderType.AiAssistant);
        msgs.Items[1].TextContent!.ShouldContain("PL-101");
        msgs.Items[1].TextContent!.ShouldNotContain("PL-VIP-999");
        msgs.Items[1].ReferencedUnits.ShouldContain(u => u.UnitId == pubUnit.Id);
        msgs.Items[1].ReferencedUnits.ShouldNotContain(u => u.UnitId == vipUnit.Id);

        // Live Brokerage Overview KPI MUST show real MyConversationsCount >= 1
        var brokOverview = (await brokClient.GetFromJsonAsync<BrokerageOverviewDto>("/api/v1/brokerage/overview", JsonOpts))!;
        brokOverview.MyConversationsCount.ShouldBeGreaterThanOrEqualTo(1);

        // Live Developer Overview & Developer Live Chat Dashboard MUST reflect real AI Active conversation
        var devOverview = (await devClient.GetFromJsonAsync<OverviewDto>("/api/v1/developer/overview", JsonOpts))!;
        devOverview.ActiveAiConversations.ShouldBeGreaterThanOrEqualTo(1);
        devOverview.NewConversations24h.ShouldBeGreaterThanOrEqualTo(1);

        var chatDash = (await devClient.GetFromJsonAsync<DeveloperChatDashboardDto>("/api/v1/chat/developer/dashboard", JsonOpts))!;
        chatDash.Kpis.AiActiveCount.ShouldBeGreaterThanOrEqualTo(1);
        chatDash.WebhookSucceededLast24h.ShouldBeGreaterThanOrEqualTo(1);
    }

    [Fact]
    public async Task InboundAiWebhooks_ShouldEnforceSignatureIdempotencyTenantIsolationAndVipUnitStripping()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (devAId, devAClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "WebhookDev Alpha", isVip: false);
        var (_, devBClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "WebhookDev Beta", isVip: false);
        var (_, brokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "WebhookBrok Regular", isVip: false);

        // Disable sandbox for Dev A so we test raw external webhook calls cleanly
        var cfgA = (await devAClient.GetFromJsonAsync<AiAgentConfigDto>("/api/v1/chat/agent-config", JsonOpts))!;
        (await devAClient.PutAsJsonAsync("/api/v1/chat/agent-config", new UpdateAiAgentConfigRequest(
            cfgA.AssistantDisplayNameEn, cfgA.AssistantDisplayNameAr, IsEnabled: true, UseBuiltInSandbox: false,
            OutboundWebhookUrl: "https://ai.alpha.invalid/hook"))).EnsureSuccessStatusCode();

        // Rotate credentials for Dev A and Dev B to obtain their real 256-bit HMAC secrets once
        var credsA = (await (await devAClient.PostAsync("/api/v1/chat/agent-config/rotate-credentials", null))
            .Content.ReadFromJsonAsync<RotateAiAgentCredentialsResponse>(JsonOpts))!;
        var credsB = (await (await devBClient.PostAsync("/api/v1/chat/agent-config/rotate-credentials", null))
            .Content.ReadFromJsonAsync<RotateAiAgentCredentialsResponse>(JsonOpts))!;

        var projA = await CreateAndPublishProjectAsync(devAClient, "Alpha Heights", VisibilityMode.Public);
        var pubUnitA = await CreateUnitAsync(devAClient, projA.Id, "AH-01", 5_000_000m);
        var vipUnitA = await CreateUnitAsync(devAClient, projA.Id, "AH-VIP-SECRET", 15_000_000m);
        (await devAClient.PatchAsJsonAsync($"/api/v1/developer/units/{vipUnitA.Id}/visibility", new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly))).EnsureSuccessStatusCode();

        var conv = (await (await brokClient.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(devAId, projA.Id)))
            .Content.ReadFromJsonAsync<ConversationDetailDto>(JsonOpts))!;

        using var anonClient = factory.CreateClient();
        var signer = new WebhookSignatureService();
        var nowUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        var replyBody = JsonSerializer.Serialize(new InboundAiMessageWebhookRequest(
            EventType: "ai.message.reply",
            ConversationId: conv.Summary.Id,
            MessageType: ChatMessageType.Text,
            TextContent: "Here are our latest units!",
            ReferencedUnitIds: [pubUnitA.Id, vipUnitA.Id]), JsonOpts);

        // 1. Invalid HMAC signature -> 401 Unauthorized
        var badSigResp = await PostSignedWebhookAsync(anonClient, "/api/v1/webhooks/ai/messages", credsA.AgentKeyId, nowUnix, "v1=deadbeef", "idem-bad-1", replyBody);
        badSigResp.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // 2. Expired timestamp (> 300s replay attack) -> 401 Unauthorized
        var oldUnix = DateTimeOffset.UtcNow.AddMinutes(-10).ToUnixTimeSeconds();
        var expiredSig = signer.ComputeSignature(credsA.WebhookHmacSecretOnce, oldUnix, replyBody);
        var expiredResp = await PostSignedWebhookAsync(anonClient, "/api/v1/webhooks/ai/messages", credsA.AgentKeyId, oldUnix, expiredSig, "idem-exp-1", replyBody);
        expiredResp.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // 3. Wrong-Tenant AI Agent Spoofing: Dev B's valid signature tries posting into Dev A's conversation -> 403 Forbidden!
        var sigB = signer.ComputeSignature(credsB.WebhookHmacSecretOnce, nowUnix, replyBody);
        var spoofResp = await PostSignedWebhookAsync(anonClient, "/api/v1/webhooks/ai/messages", credsB.AgentKeyId, nowUnix, sigB, "idem-spoof-1", replyBody);
        spoofResp.StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 4. Valid Dev A signature -> 200 OK AND unauthorized VIP unit MUST be stripped (FilteredUnauthorizedUnitCount == 1)!
        var sigA = signer.ComputeSignature(credsA.WebhookHmacSecretOnce, nowUnix, replyBody);
        var okResp1 = await PostSignedWebhookAsync(anonClient, "/api/v1/webhooks/ai/messages", credsA.AgentKeyId, nowUnix, sigA, "idem-unique-1", replyBody);
        okResp1.StatusCode.ShouldBe(HttpStatusCode.OK);
        var res1 = (await okResp1.Content.ReadFromJsonAsync<InboundAiWebhookResult>(JsonOpts))!;
        res1.Status.ShouldBe("delivered");
        res1.MessageId.ShouldNotBeNull();
        res1.FilteredUnauthorizedUnitCount.ShouldBe(1);

        // 5. Duplicate Webhook Idempotency: sending SAME X-Idempotency-Key a second time MUST NOT create a 2nd message!
        var okResp2 = await PostSignedWebhookAsync(anonClient, "/api/v1/webhooks/ai/messages", credsA.AgentKeyId, nowUnix, sigA, "idem-unique-1", replyBody);
        okResp2.StatusCode.ShouldBe(HttpStatusCode.OK);
        var res2 = (await okResp2.Content.ReadFromJsonAsync<InboundAiWebhookResult>(JsonOpts))!;
        res2.Status.ShouldBe("duplicate_ignored");
        res2.MessageId.ShouldBe(res1.MessageId);

        var msgs = (await brokClient.GetFromJsonAsync<SharedPaged.PagedResult<ChatMessageDto>>($"/api/v1/chat/conversations/{conv.Summary.Id}/messages", JsonOpts))!;
        msgs.TotalCount.ShouldBe(1);
        msgs.Items[0].ReferencedUnits.Count.ShouldBe(1);
        msgs.Items[0].ReferencedUnits[0].UnitId.ShouldBe(pubUnitA.Id);

        // Verify security audit logs captured both spoofing & unit stripping
        using var scope = factory.Services.CreateScope();
        var auditActions = await scope.ServiceProvider.GetRequiredService<PlatformDbContext>()
            .AuditLogs.AsNoTracking().Select(a => a.Action).ToListAsync();
        auditActions.ShouldContain("SECURITY_WEBHOOK_SIGNATURE_INVALID");
        auditActions.ShouldContain("SECURITY_AI_TENANT_SPOOFING_BLOCKED");
        auditActions.ShouldContain("SECURITY_AI_UNIT_REFERENCE_FILTERED");
    }

    [Fact]
    public async Task HumanTakeover_ShouldSuppressLateAiReplies_SupportVoiceAttachments_AndHandbackCleanly()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "TakeoverDev", isVip: false);
        var (_, brokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "TakeoverBrok", isVip: false);

        var creds = (await (await devClient.PostAsync("/api/v1/chat/agent-config/rotate-credentials", null))
            .Content.ReadFromJsonAsync<RotateAiAgentCredentialsResponse>(JsonOpts))!;
        var cfg = (await devClient.GetFromJsonAsync<AiAgentConfigDto>("/api/v1/chat/agent-config", JsonOpts))!;
        (await devClient.PutAsJsonAsync("/api/v1/chat/agent-config", new UpdateAiAgentConfigRequest(
            cfg.AssistantDisplayNameEn, cfg.AssistantDisplayNameAr, IsEnabled: true, UseBuiltInSandbox: false,
            OutboundWebhookUrl: "https://ai.takeover.invalid/hook"))).EnsureSuccessStatusCode();

        var conv = (await (await brokClient.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(devId)))
            .Content.ReadFromJsonAsync<ConversationDetailDto>(JsonOpts))!;

        // 1. Voice Note upload (.m4a with real ftyp magic bytes) + confirm + send
        var prepVoice = await brokClient.PostAsJsonAsync($"/api/v1/chat/conversations/{conv.Summary.Id}/attachments/prepare",
            new PrepareChatAttachmentRequest("client_question.m4a", "audio/mp4", 64, DurationSeconds: 9, IsVoiceNote: true));
        prepVoice.StatusCode.ShouldBe(HttpStatusCode.OK);
        var voicePlan = (await prepVoice.Content.ReadFromJsonAsync<PrepareChatAttachmentResponse>(JsonOpts))!;

        byte[] validM4a = [0x00, 0x00, 0x00, 0x20, (byte)'f', (byte)'t', (byte)'y', (byte)'p', (byte)'M', (byte)'4', (byte)'A', 0x20, 0x00, 0x00, 0x00, 0x00];
        using (var put = new HttpRequestMessage(HttpMethod.Put, voicePlan.UploadUrl))
        {
            put.Content = new ByteArrayContent(validM4a);
            put.Content.Headers.ContentType = new MediaTypeHeaderValue("audio/mp4");
            (await brokClient.SendAsync(put)).EnsureSuccessStatusCode();
        }

        var confirmedVoice = await brokClient.PostAsync($"/api/v1/chat/conversations/{conv.Summary.Id}/attachments/{voicePlan.AttachmentId}/confirm", null);
        confirmedVoice.StatusCode.ShouldBe(HttpStatusCode.OK);
        var voiceDto = (await confirmedVoice.Content.ReadFromJsonAsync<ChatAttachmentDto>(JsonOpts))!;
        voiceDto.AttachmentKind.ShouldBe(ChatMessageType.VoiceNote);

        // A player asks for a part of the recording, and needs to be told that it is sound.
        using (var part = new HttpRequestMessage(HttpMethod.Get, voiceDto.DownloadUrl))
        {
            part.Headers.Range = new RangeHeaderValue(4, 7);
            var heard = await brokClient.SendAsync(part);
            heard.StatusCode.ShouldBe(HttpStatusCode.PartialContent);
            heard.Content.Headers.ContentType!.MediaType.ShouldBe("audio/mp4");
            (await heard.Content.ReadAsByteArrayAsync()).ShouldBe("ftyp"u8.ToArray());
        }

        // Spoofed executable disguised as PDF MUST fail magic-byte check!
        var prepBad = await brokClient.PostAsJsonAsync($"/api/v1/chat/conversations/{conv.Summary.Id}/attachments/prepare",
            new PrepareChatAttachmentRequest("evil.pdf", "application/pdf", 16));
        var badPlan = (await prepBad.Content.ReadFromJsonAsync<PrepareChatAttachmentResponse>(JsonOpts))!;
        using (var putBad = new HttpRequestMessage(HttpMethod.Put, badPlan.UploadUrl))
        {
            putBad.Content = new ByteArrayContent([(byte)'M', (byte)'Z', 0x90, 0x00, 0x00, 0x00, 0x00, 0x00]);
            putBad.Content.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
            (await brokClient.SendAsync(putBad)).EnsureSuccessStatusCode();
        }
        (await brokClient.PostAsync($"/api/v1/chat/conversations/{conv.Summary.Id}/attachments/{badPlan.AttachmentId}/confirm", null))
            .StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        var sendVoice = await brokClient.PostAsJsonAsync($"/api/v1/chat/conversations/{conv.Summary.Id}/messages",
            new SendChatMessageRequest(ChatMessageType.VoiceNote, TextContent: null, AttachmentIds: [voicePlan.AttachmentId], ClientMessageId: "mob-voice-1"));
        sendVoice.StatusCode.ShouldBe(HttpStatusCode.OK);

        // The outside assistant downloads the recording from its own server, so it needs the whole address.
        using (var scope = factory.Services.CreateScope())
        using (scope.ServiceProvider.GetRequiredService<TenantContext>().BeginTemporarySystemBypass())
        {
            var sent = await scope.ServiceProvider.GetRequiredService<ChatDbContext>().WebhookDeliveries.IgnoreQueryFilters()
                .Where(d => d.PayloadJson.Contains("client_question.m4a")).Select(d => d.PayloadJson).FirstAsync();
            using var payload = JsonDocument.Parse(sent);
            var link = payload.RootElement.GetProperty("message").GetProperty("attachments")[0].GetProperty("presignedDownloadUrl").GetString();
            Uri.TryCreate(link, UriKind.Absolute, out var address).ShouldBeTrue(link);
            address!.Scheme.ShouldStartWith("http");
        }

        // 2. Broker escalates -> WaitingForHuman -> Notification dispatched to Developer staff
        var escResp = await brokClient.PostAsJsonAsync($"/api/v1/chat/conversations/{conv.Summary.Id}/escalate",
            new EscalateConversationRequest("Need custom payment plan negotiation"));
        escResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await escResp.Content.ReadFromJsonAsync<ConversationSummaryDto>(JsonOpts))!.State.ShouldBe(ConversationState.WaitingForHuman);

        await factory.DeliverOutboxAsync();
        var devNotifs = (await devClient.GetFromJsonAsync<SharedPaged.PagedResult<NotificationDto>>("/api/v1/notifications", JsonOpts))!;
        devNotifs.Items.ShouldContain(n => n.DeepLink.Contains(conv.Summary.Id.ToString()));

        // 3. Developer replies BEFORE Takeover without autoTakeover -> 409 Conflict!
        var blockedReply = await devClient.PostAsJsonAsync($"/api/v1/chat/conversations/{conv.Summary.Id}/messages",
            new SendChatMessageRequest(ChatMessageType.Text, "Trying before takeover"));
        blockedReply.StatusCode.ShouldBe(HttpStatusCode.Conflict);

        // 4. Developer executes Human Takeover -> HumanActive + TakeoverLog + Broker notification
        // The version is from before the messages above: a page opened earlier must still be able to take over.
        var takeoverResp = await devClient.PostAsJsonAsync($"/api/v1/chat/conversations/{conv.Summary.Id}/takeover",
            new TakeoverConversationRequest(conv.Summary.RowVersion));
        takeoverResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var taken = (await takeoverResp.Content.ReadFromJsonAsync<ConversationSummaryDto>(JsonOpts))!;
        taken.State.ShouldBe(ConversationState.HumanActive);
        taken.ActiveHumanDisplayName.ShouldNotBeNullOrWhiteSpace();
        taken.TakeoverStartedAtUtc.ShouldNotBeNull();

        // 5. RACE CONDITION GUARD: Late AI webhook arrives during HumanActive -> 202 Accepted (suppressed_human_active)!
        using var anonClient = factory.CreateClient();
        var signer = new WebhookSignatureService();
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var lateBody = JsonSerializer.Serialize(new InboundAiMessageWebhookRequest(
            "ai.message.reply", conv.Summary.Id, TextContent: "Conflicting stale AI reply"), JsonOpts);
        var lateSig = signer.ComputeSignature(creds.WebhookHmacSecretOnce, ts, lateBody);
        var suppressedResp = await PostSignedWebhookAsync(anonClient, "/api/v1/webhooks/ai/messages", creds.AgentKeyId, ts, lateSig, "idem-late-1", lateBody);
        suppressedResp.StatusCode.ShouldBe(HttpStatusCode.Accepted);
        var suppressedResult = (await suppressedResp.Content.ReadFromJsonAsync<InboundAiWebhookResult>(JsonOpts))!;
        suppressedResult.Status.ShouldBe("suppressed_human_active");
        suppressedResult.MessageId.ShouldBeNull();

        // 6. Developer sends human reply -> Broker sees real human name (SenderType.DeveloperHuman)
        var humanReplyResp = await devClient.PostAsJsonAsync($"/api/v1/chat/conversations/{conv.Summary.Id}/messages",
            new SendChatMessageRequest(ChatMessageType.Text, "Hi! I can approve 10% down over 9 years."));
        humanReplyResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var humanMsg = (await humanReplyResp.Content.ReadFromJsonAsync<ChatMessageDto>(JsonOpts))!;
        humanMsg.SenderType.ShouldBe(ChatSenderType.DeveloperHuman);
        humanMsg.SenderDisplayName.ShouldBe(taken.ActiveHumanDisplayName);

        // Verify the suppressed AI reply NEVER leaked into the message list
        var allMsgs = (await brokClient.GetFromJsonAsync<SharedPaged.PagedResult<ChatMessageDto>>($"/api/v1/chat/conversations/{conv.Summary.Id}/messages", JsonOpts))!;
        allMsgs.Items.ShouldNotContain(m => m.TextContent == "Conflicting stale AI reply");

        // 7. Handback to AI -> State returns to AiActive & TakeoverLog.EndedAtUtc recorded
        var handbackResp = await devClient.PostAsJsonAsync($"/api/v1/chat/conversations/{conv.Summary.Id}/handback",
            new HandbackConversationRequest("Negotiation completed"));
        handbackResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await handbackResp.Content.ReadFromJsonAsync<ConversationSummaryDto>(JsonOpts))!.State.ShouldBe(ConversationState.AiActive);

        var detailAfter = (await devClient.GetFromJsonAsync<ConversationDetailDto>($"/api/v1/chat/conversations/{conv.Summary.Id}", JsonOpts))!;
        detailAfter.TakeoverHistory.Count.ShouldBe(1);
        detailAfter.TakeoverHistory[0].EndedAtUtc.ShouldNotBeNull();
        detailAfter.TakeoverHistory[0].HandbackReason.ShouldBe("Negotiation completed");
    }

    [Fact]
    public async Task AuthorizedAiLiveInventoryGateway_ShouldEnforceDualVipAndSummaryOnlyPerConversation()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "GatewayDev", isVip: false);
        var (_, regularBrokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "GatewayBrok Regular", isVip: false);
        var (_, vipBrokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "GatewayBrok VIP", isVip: true);

        var creds = (await (await devClient.PostAsync("/api/v1/chat/agent-config/rotate-credentials", null))
            .Content.ReadFromJsonAsync<RotateAiAgentCredentialsResponse>(JsonOpts))!;

        var pubProj = await CreateAndPublishProjectAsync(devClient, "Gateway Public Park", VisibilityMode.Public);
        var pubUnit = await CreateUnitAsync(devClient, pubProj.Id, "GW-PUB-1", 4_200_000m);
        var earlyUnit = await CreateUnitAsync(devClient, pubProj.Id, "GW-EARLY-VIP", 9_900_000m);
        (await devClient.PatchAsJsonAsync($"/api/v1/developer/units/{earlyUnit.Id}/visibility",
            new SetVisibilityRequest(VisibilityMode.PlatformVipEarlyAccess, DurationHours: 24))).EnsureSuccessStatusCode();

        var summaryProj = await CreateAndPublishProjectAsync(devClient, "Gateway Summary Towers", VisibilityMode.SummaryOnly);
        await CreateUnitAsync(devClient, summaryProj.Id, "GW-SUM-SECRET-CODE", 7_100_000m);

        var regConv = (await (await regularBrokClient.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(devId)))
            .Content.ReadFromJsonAsync<ConversationDetailDto>(JsonOpts))!;
        var vipConv = (await (await vipBrokClient.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(devId)))
            .Content.ReadFromJsonAsync<ConversationDetailDto>(JsonOpts))!;

        using var anonClient = factory.CreateClient();
        var signer = new WebhookSignatureService();

        // Regular brokerage query via AI Gateway -> sees GW-PUB-1, MUST NOT see GW-EARLY-VIP, and SummaryOnly project hides exact unit count & secret code!
        var regResult = await QueryAiGatewayAsync(anonClient, signer, creds.AgentKeyId, creds.WebhookHmacSecretOnce, regConv.Summary.Id);
        regResult.BrokerageIsPlatformVip.ShouldBeFalse();
        regResult.Units.ShouldContain(u => u.UnitId == pubUnit.Id);
        regResult.Units.ShouldNotContain(u => u.UnitId == earlyUnit.Id);
        regResult.Units.ShouldNotContain(u => u.UnitCode == "GW-SUM-SECRET-CODE");
        var summaryCard = regResult.Projects.First(p => p.ProjectId == summaryProj.Id);
        summaryCard.IsSummaryOnly.ShouldBeTrue();
        summaryCard.AvailableUnitsCount.ShouldBeNull();

        // Platform VIP brokerage query via AI Gateway -> DOES see GW-EARLY-VIP!
        var vipResult = await QueryAiGatewayAsync(anonClient, signer, creds.AgentKeyId, creds.WebhookHmacSecretOnce, vipConv.Summary.Id);
        vipResult.BrokerageIsPlatformVip.ShouldBeTrue();
        vipResult.Units.ShouldContain(u => u.UnitId == earlyUnit.Id);
    }

    private async Task<(Guid CompanyId, HttpClient Client)> CreateApprovedCompanyAsync(CompanyType type, string name, bool isVip)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();
        var ownerEmail = $"owner.{tag}@chat.eg";
        var reg = new RegisterCompanyRequest(
            name, $"{name} SAE", type, "EG", $"CR-{tag}", $"TC-{tag}",
            type == CompanyType.Brokerage ? $"GOEIC-{tag}" : null,
            $"office.{tag}@chat.eg", "+201000000031", "New Cairo", "Lead",
            $"Owner {tag}", ownerEmail, StrongPass, "+201000000032");

        var regResp = await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", reg);
        regResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var created = (await regResp.Content.ReadFromJsonAsync<CompanyRegistrationResponse>())!;

        using (var scope = factory.Services.CreateScope())
        {
            var identityDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
            var company = await identityDb.Companies.IgnoreQueryFilters().SingleAsync(c => c.Id == created.CompanyId);
            var admin = await identityDb.Users.IgnoreQueryFilters().FirstAsync(u => u.NormalizedEmail == AdminEmail.ToUpperInvariant());
            company.Approve(admin.Id, DateTime.UtcNow);
            if (isVip && type == CompanyType.Brokerage)
            {
                company.SetPlatformVip(true);
            }
            await identityDb.SaveChangesAsync();
        }

        await factory.GrantPlanWithFeaturesAsync(created.CompanyId, type);
        var authed = await LoginMobileAsync(ownerEmail, StrongPass, $"dev-{tag}");
        return (created.CompanyId, authed);
    }

    private async Task<HttpClient> LoginMobileAsync(string email, string password, string deviceId)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.ClientPlatform, "ios");
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.DeviceId, deviceId);
        var resp = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password));
        resp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var login = (await resp.Content.ReadFromJsonAsync<LoginOutcomeResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
        return client;
    }

    private static async Task<ProjectDto> CreateAndPublishProjectAsync(HttpClient devClient, string name, VisibilityMode mode)
    {
        var resp = await devClient.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            name, ProjectType.Residential, "Cairo", "New Cairo", "Luxury compound", "Clubhouse", new DateOnly(2028, 6, 1), 10m, 8));
        resp.EnsureSuccessStatusCode();
        var proj = (await resp.Content.ReadFromJsonAsync<ProjectDto>(JsonOpts))!;
        (await devClient.PatchAsJsonAsync($"/api/v1/developer/projects/{proj.Id}/visibility", new SetVisibilityRequest(mode))).EnsureSuccessStatusCode();
        (await devClient.PostAsJsonAsync($"/api/v1/developer/projects/{proj.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published))).EnsureSuccessStatusCode();
        return proj;
    }

    private static async Task<UnitDto> CreateUnitAsync(HttpClient devClient, Guid projectId, string code, decimal price)
    {
        var resp = await devClient.PostAsJsonAsync("/api/v1/developer/units", new CreateUnitRequest(
            projectId, code, UnitType.Apartment, 165m, price, Bedrooms: 3, Bathrooms: 2, Floor: "3", View: "Garden"));
        resp.EnsureSuccessStatusCode();
        return (await resp.Content.ReadFromJsonAsync<UnitDto>(JsonOpts))!;
    }

    private static async Task<HttpResponseMessage> PostSignedWebhookAsync(
        HttpClient client, string path, string agentKey, long unixTs, string sig, string idemKey, string rawBody)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, path);
        req.Content = new StringContent(rawBody, Encoding.UTF8, "application/json");
        req.Headers.Add(ChatWebhookHeaders.AgentKey, agentKey);
        req.Headers.Add(ChatWebhookHeaders.Timestamp, unixTs.ToString(CultureInfo.InvariantCulture));
        req.Headers.Add(ChatWebhookHeaders.Signature, sig);
        req.Headers.Add(ChatWebhookHeaders.IdempotencyKey, idemKey);
        return await client.SendAsync(req);
    }

    private static async Task<AiLiveInventorySearchResponse> QueryAiGatewayAsync(
        HttpClient client, WebhookSignatureService signer, string agentKey, string secret, Guid conversationId)
    {
        var pathAndQuery = $"/api/v1/ai-gateway/live-inventory/search?conversationId={conversationId:D}";
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var sig = signer.ComputeSignature(secret, ts, $"GET.{pathAndQuery}");
        using var req = new HttpRequestMessage(HttpMethod.Get, pathAndQuery);
        req.Headers.Add(ChatWebhookHeaders.AgentKey, agentKey);
        req.Headers.Add(ChatWebhookHeaders.Timestamp, ts.ToString(CultureInfo.InvariantCulture));
        req.Headers.Add(ChatWebhookHeaders.Signature, sig);
        var resp = await client.SendAsync(req);
        resp.StatusCode.ShouldBe(HttpStatusCode.OK);
        return (await resp.Content.ReadFromJsonAsync<AiLiveInventorySearchResponse>(JsonOpts))!;
    }
}

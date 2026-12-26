using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Chat.Application;
using Platform.Modules.Commissions.Application;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Crm.Application;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Knowledge.Application;
using Platform.Modules.Knowledge.Domain;
using Platform.Modules.Teams.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;
using SharedPaged = Platform.Shared.Primitives;

namespace Platform.IntegrationTests;

/// <summary>
/// Comprehensive Phase 15 Integration &amp; Security tests (FR-27 + FR-28 + Dual-VIP + Zero-Trust AI Isolation):
///   1. Knowledge Center CRUD, S3 Presigned Magic-Byte Upload (accept PDF, reject spoofed MZ), Versioning &amp; Dual-VIP Library Isolation.
///   2. Zero-Trust AI Knowledge Gateway (/api/v1/ai-gateway/knowledge): HMAC-SHA256 verification, Agent A vs Agent B isolation,
///      InternalOnly &amp; non-AI-source blocking, Dual-VIP conversation scoping, and cross-developer spoofing 403 + AuditLog.
///   3. Enterprise Reports (100% live DB queries), WhatsApp Broadcaster Link Effectiveness (generated + teaser clicks + leads),
///      Brokerage disclosed-only commissions, reports.export permission gate (403 vs 200 CSV), and REPORT_EXPORTED AuditLog.
/// </summary>
public sealed class KnowledgeAndReportsTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string AdminEmail = "knw-admin@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";
    private const string StrongPass = "StrongP@ss!2026";
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task KnowledgeCenter_Versioning_MagicBytes_And_DualVipLibraryIsolation_WorkEndToEnd()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (devAId, devAClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "KnwDev Palm", isVip: false);
        var (_, devBClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "KnwDev Delta", isVip: false);
        var (brokStdId, brokStdClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "KnwBrok Standard", isVip: false);
        var (_, brokPlatVipClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "KnwBrok PlatinumVIP", isVip: true);

        var project = await CreateAndPublishProjectAsync(devAClient, "Palm Knowledge Hub");

        // 1. Developer A creates 4 docs: Public, PrivateVIP, PlatformVIP, InternalOnly
        var pubDoc = await CreateDocAsync(devAClient, "Master Brochure 2026", KnowledgeCategory.ProjectBrochure,
            project.Id, KnowledgeVisibilityMode.PublicApprovedBrokerages, KnowledgeDocumentStatus.Active, isAi: true);
        var privVipDoc = await CreateDocAsync(devAClient, "Private VIP Pre-Launch Prices", KnowledgeCategory.PriceList,
            project.Id, KnowledgeVisibilityMode.MyVipPartnersOnly, KnowledgeDocumentStatus.Active, isAi: true);
        var platVipDoc = await CreateDocAsync(devAClient, "Platform VIP Early Payment Plan", KnowledgeCategory.PaymentPlan,
            project.Id, KnowledgeVisibilityMode.PlatformVipOnly, KnowledgeDocumentStatus.Active, isAi: true);
        var internalDoc = await CreateDocAsync(devAClient, "SECRET Internal Sales Margin Rules", KnowledgeCategory.SalesGuideline,
            project.Id, KnowledgeVisibilityMode.InternalOnly, KnowledgeDocumentStatus.Active, isAi: true);

        // Developer B creates its own public doc
        var devBDoc = await CreateDocAsync(devBClient, "Delta Public Brochure", KnowledgeCategory.CompanyBrochure,
            null, KnowledgeVisibilityMode.PublicApprovedBrokerages, KnowledgeDocumentStatus.Active, isAi: true);

        // 2. Upload v1 valid PDF to Public Brochure + reject spoofed MZ executable disguised as PDF
        var prepOk = await devAClient.PostAsJsonAsync($"/api/v1/knowledge/developer/documents/{pubDoc.Summary.Id}/versions/prepare",
            new PrepareKnowledgeVersionUploadRequest("brochure-v1.pdf", "application/pdf", 64, "Initial official brochure"));
        prepOk.StatusCode.ShouldBe(HttpStatusCode.OK);
        var uploadPlan = (await prepOk.Content.ReadFromJsonAsync<PrepareKnowledgeVersionUploadResponse>(JsonOpts))!;
        uploadPlan.VersionNumber.ShouldBe(1);

        using (var put = new HttpRequestMessage(HttpMethod.Put, uploadPlan.UploadUrl))
        {
            put.Content = new ByteArrayContent("%PDF-1.7\n%Official YallaBroker Brochure"u8.ToArray());
            put.Content.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
            (await devAClient.SendAsync(put)).EnsureSuccessStatusCode();
        }

        var confirmOk = await devAClient.PostAsync($"/api/v1/knowledge/developer/documents/{pubDoc.Summary.Id}/versions/{uploadPlan.VersionId}/confirm", null);
        confirmOk.StatusCode.ShouldBe(HttpStatusCode.OK);
        var confirmedDoc = (await confirmOk.Content.ReadFromJsonAsync<KnowledgeDocumentDetailDto>(JsonOpts))!;
        confirmedDoc.Summary.CurrentVersionNumber.ShouldBe(1);
        confirmedDoc.Summary.HasVerifiedFile.ShouldBeTrue();
        confirmedDoc.CurrentDownloadUrl.ShouldNotBeNullOrWhiteSpace();

        // Spoofed MZ binary claiming application/pdf MUST fail with 400 INVALID_FILE_SIGNATURE
        var prepBad = await devAClient.PostAsJsonAsync($"/api/v1/knowledge/developer/documents/{pubDoc.Summary.Id}/versions/prepare",
            new PrepareKnowledgeVersionUploadRequest("malware.pdf", "application/pdf", 16, "Spoofed"));
        var badPlan = (await prepBad.Content.ReadFromJsonAsync<PrepareKnowledgeVersionUploadResponse>(JsonOpts))!;
        using (var putBad = new HttpRequestMessage(HttpMethod.Put, badPlan.UploadUrl))
        {
            putBad.Content = new ByteArrayContent([(byte)'M', (byte)'Z', 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
            putBad.Content.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
            (await devAClient.SendAsync(putBad)).EnsureSuccessStatusCode();
        }
        (await devAClient.PostAsync($"/api/v1/knowledge/developer/documents/{pubDoc.Summary.Id}/versions/{badPlan.VersionId}/confirm", null))
            .StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        // Add v3 text/FAQ revision
        var revResp = await devAClient.PostAsJsonAsync($"/api/v1/knowledge/developer/documents/{pubDoc.Summary.Id}/versions/text",
            new CreateKnowledgeTextRevisionRequest("Added maintenance deposit note", "What is maintenance fee?", "8% payable 6 months before delivery."));
        revResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await revResp.Content.ReadFromJsonAsync<KnowledgeDocumentDetailDto>(JsonOpts))!.Summary.CurrentVersionNumber.ShouldBe(3);

        // 3. Standard Brokerage sees ONLY Public docs (NEVER InternalOnly, PrivateVIP, or PlatformVIP)
        var stdLib = (await brokStdClient.GetFromJsonAsync<SharedPaged.PagedResult<KnowledgeDocumentSummaryDto>>(
            $"/api/v1/knowledge/library?developerId={devAId}", JsonOpts))!;
        stdLib.Items.Select(d => d.Id).ShouldBe([pubDoc.Summary.Id]);

        // Direct IDOR attempts by Standard Brokerage MUST return 404
        (await brokStdClient.GetAsync($"/api/v1/knowledge/library/{internalDoc.Summary.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await brokStdClient.GetAsync($"/api/v1/knowledge/library/{privVipDoc.Summary.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await brokStdClient.GetAsync($"/api/v1/knowledge/library/{platVipDoc.Summary.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        // Authorized download of Public Brochure succeeds with presigned URL
        var dlResp = await brokStdClient.GetAsync($"/api/v1/knowledge/library/{pubDoc.Summary.Id}/download");
        dlResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await dlResp.Content.ReadFromJsonAsync<KnowledgeDownloadUrlDto>(JsonOpts))!.DownloadUrl.ShouldNotBeNullOrWhiteSpace();

        // Brokerage CANNOT mutate Developer Knowledge Center -> 403 Forbidden
        (await brokStdClient.PostAsJsonAsync("/api/v1/knowledge/developer/documents", new CreateKnowledgeDocumentRequest(
            "Hijack", null, KnowledgeCategory.Faq, null, null, KnowledgeVisibilityMode.PublicApprovedBrokerages,
            KnowledgeDocumentStatus.Active, true, "en", null, "Q", "A"))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 4. Developer A adds Standard Brokerage as Private VIP Partner -> unlocks PrivateVIP doc (still blocks InternalOnly & PlatformVIP)
        (await devAClient.PostAsJsonAsync("/api/v1/developer/vip-partners", new AddVipPartnerRequest(brokStdId))).EnsureSuccessStatusCode();
        var stdAfterVip = (await brokStdClient.GetFromJsonAsync<SharedPaged.PagedResult<KnowledgeDocumentSummaryDto>>(
            $"/api/v1/knowledge/library?developerId={devAId}", JsonOpts))!;
        stdAfterVip.Items.Select(d => d.Id).OrderBy(x => x).ShouldBe(new[] { pubDoc.Summary.Id, privVipDoc.Summary.Id }.OrderBy(x => x));
        stdAfterVip.Items.ShouldNotContain(d => d.Id == internalDoc.Summary.Id);
        stdAfterVip.Items.ShouldNotContain(d => d.Id == platVipDoc.Summary.Id);

        // 5. Platform VIP Brokerage sees Public + PlatformVIP (still blocks InternalOnly & PrivateVIP)
        var platLib = (await brokPlatVipClient.GetFromJsonAsync<SharedPaged.PagedResult<KnowledgeDocumentSummaryDto>>(
            $"/api/v1/knowledge/library?developerId={devAId}", JsonOpts))!;
        platLib.Items.Select(d => d.Id).OrderBy(x => x).ShouldBe(new[] { pubDoc.Summary.Id, platVipDoc.Summary.Id }.OrderBy(x => x));
        platLib.Items.ShouldNotContain(d => d.Id == internalDoc.Summary.Id);
        platLib.Items.ShouldNotContain(d => d.Id == privVipDoc.Summary.Id);

        // Developer A cannot see Developer B's docs in Developer Workspace
        var devAList = (await devAClient.GetFromJsonAsync<SharedPaged.PagedResult<KnowledgeDocumentSummaryDto>>(
            "/api/v1/knowledge/developer/documents", JsonOpts))!;
        devAList.Items.ShouldNotContain(d => d.Id == devBDoc.Summary.Id);
    }

    [Fact]
    public async Task AiKnowledgeGateway_ShouldEnforceHmacAuth_TenantIsolation_DualVip_AndBlockInternalOrDisabledDocs()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (devAId, devAClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "AiKnw DevA", isVip: false);
        var (_, devBClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "AiKnw DevB", isVip: false);
        var (_, brokStdClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "AiKnw StdBrok", isVip: false);
        var (brokPrivId, brokPrivClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "AiKnw PrivVipBrok", isVip: false);
        var (_, brokPlatClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "AiKnw PlatVipBrok", isVip: true);

        // Grant Private VIP to brokPrivId
        (await devAClient.PostAsJsonAsync("/api/v1/developer/vip-partners", new AddVipPartnerRequest(brokPrivId))).EnsureSuccessStatusCode();

        // Rotate AI credentials for Dev A and Dev B
        var credsA = (await (await devAClient.PostAsync("/api/v1/chat/agent-config/rotate-credentials", null))
            .Content.ReadFromJsonAsync<RotateAiAgentCredentialsResponse>(JsonOpts))!;
        var credsB = (await (await devBClient.PostAsync("/api/v1/chat/agent-config/rotate-credentials", null))
            .Content.ReadFromJsonAsync<RotateAiAgentCredentialsResponse>(JsonOpts))!;

        // Dev A creates 5 docs: Public+AI, Public+AI_OFF, PrivateVIP+AI, PlatformVIP+AI, InternalOnly+AI
        var pubAiDoc = await CreateDocAsync(devAClient, "DevA Public AI FAQ", KnowledgeCategory.Faq,
            null, KnowledgeVisibilityMode.PublicApprovedBrokerages, KnowledgeDocumentStatus.Active, isAi: true);
        var pubNoAiDoc = await CreateDocAsync(devAClient, "DevA Public Non-AI Brochure", KnowledgeCategory.ProjectBrochure,
            null, KnowledgeVisibilityMode.PublicApprovedBrokerages, KnowledgeDocumentStatus.Active, isAi: false);
        var privVipAiDoc = await CreateDocAsync(devAClient, "DevA Private VIP AI Sheet", KnowledgeCategory.PriceList,
            null, KnowledgeVisibilityMode.MyVipPartnersOnly, KnowledgeDocumentStatus.Active, isAi: true);
        var platVipAiDoc = await CreateDocAsync(devAClient, "DevA Platform VIP AI Plan", KnowledgeCategory.PaymentPlan,
            null, KnowledgeVisibilityMode.PlatformVipOnly, KnowledgeDocumentStatus.Active, isAi: true);
        var internalAiDoc = await CreateDocAsync(devAClient, "DevA SECRET Internal AI Doc", KnowledgeCategory.SalesGuideline,
            null, KnowledgeVisibilityMode.InternalOnly, KnowledgeDocumentStatus.Active, isAi: true);

        // Dev B creates 1 public AI doc
        var devBDoc = await CreateDocAsync(devBClient, "DevB Public AI FAQ", KnowledgeCategory.Faq,
            null, KnowledgeVisibilityMode.PublicApprovedBrokerages, KnowledgeDocumentStatus.Active, isAi: true);

        // Start conversations with Dev A from each brokerage
        var convStd = (await (await brokStdClient.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(devAId)))
            .Content.ReadFromJsonAsync<ConversationDetailDto>(JsonOpts))!;
        var convPriv = (await (await brokPrivClient.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(devAId)))
            .Content.ReadFromJsonAsync<ConversationDetailDto>(JsonOpts))!;
        var convPlat = (await (await brokPlatClient.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(devAId)))
            .Content.ReadFromJsonAsync<ConversationDetailDto>(JsonOpts))!;

        using var anon = factory.CreateClient();
        var signer = factory.Services.GetRequiredService<IWebhookSignatureService>();

        // 1. Unsigned request -> 401 Unauthorized
        (await anon.GetAsync("/api/v1/ai-gateway/knowledge")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // 2. Agent A without conversationId -> ONLY PublicApprovedBrokerages + IsAiSourceEnabled = true (NEVER Dev B, InternalOnly, VIP, or Non-AI!)
        var pubOnlyResp = await GetSignedAiAsync(anon, signer, credsA, "/api/v1/ai-gateway/knowledge");
        pubOnlyResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var pubOnly = (await pubOnlyResp.Content.ReadFromJsonAsync<AiKnowledgeSearchResponse>(JsonOpts))!;
        pubOnly.Items.Select(i => i.DocumentId).ShouldBe([pubAiDoc.Summary.Id]);
        pubOnly.Items.ShouldNotContain(i => i.DocumentId == pubNoAiDoc.Summary.Id);
        pubOnly.Items.ShouldNotContain(i => i.DocumentId == internalAiDoc.Summary.Id);
        pubOnly.Items.ShouldNotContain(i => i.DocumentId == privVipAiDoc.Summary.Id);
        pubOnly.Items.ShouldNotContain(i => i.DocumentId == platVipAiDoc.Summary.Id);
        pubOnly.Items.ShouldNotContain(i => i.DocumentId == devBDoc.Summary.Id);

        // 3. Agent A with Standard Brokerage conversation -> ONLY Public AI doc
        var stdResp = await GetSignedAiAsync(anon, signer, credsA, $"/api/v1/ai-gateway/knowledge?conversationId={convStd.Summary.Id}");
        stdResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var stdAi = (await stdResp.Content.ReadFromJsonAsync<AiKnowledgeSearchResponse>(JsonOpts))!;
        stdAi.IsBrokeragePrivateVip.ShouldBeFalse();
        stdAi.IsBrokeragePlatformVip.ShouldBeFalse();
        stdAi.Items.Select(i => i.DocumentId).ShouldBe([pubAiDoc.Summary.Id]);

        // 4. Agent A with Private VIP Brokerage conversation -> Public + Private VIP AI doc (NEVER InternalOnly or PlatformVIP!)
        var privResp = await GetSignedAiAsync(anon, signer, credsA, $"/api/v1/ai-gateway/knowledge?conversationId={convPriv.Summary.Id}");
        privResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var privAi = (await privResp.Content.ReadFromJsonAsync<AiKnowledgeSearchResponse>(JsonOpts))!;
        privAi.IsBrokeragePrivateVip.ShouldBeTrue();
        privAi.Items.Select(i => i.DocumentId).OrderBy(x => x).ShouldBe(new[] { pubAiDoc.Summary.Id, privVipAiDoc.Summary.Id }.OrderBy(x => x));
        privAi.Items.ShouldNotContain(i => i.DocumentId == internalAiDoc.Summary.Id);
        privAi.Items.ShouldNotContain(i => i.DocumentId == platVipAiDoc.Summary.Id);

        // 5. Agent A with Platform VIP Brokerage conversation -> Public + Platform VIP AI doc (NEVER InternalOnly or PrivateVIP!)
        var platResp = await GetSignedAiAsync(anon, signer, credsA, $"/api/v1/ai-gateway/knowledge?conversationId={convPlat.Summary.Id}");
        platResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var platAi = (await platResp.Content.ReadFromJsonAsync<AiKnowledgeSearchResponse>(JsonOpts))!;
        platAi.IsBrokeragePlatformVip.ShouldBeTrue();
        platAi.Items.Select(i => i.DocumentId).OrderBy(x => x).ShouldBe(new[] { pubAiDoc.Summary.Id, platVipAiDoc.Summary.Id }.OrderBy(x => x));
        platAi.Items.ShouldNotContain(i => i.DocumentId == internalAiDoc.Summary.Id);
        platAi.Items.ShouldNotContain(i => i.DocumentId == privVipAiDoc.Summary.Id);

        // 6. CROSS-TENANT SPOOFING: Agent B tries querying Dev A's conversation -> 403 Forbidden + Security AuditLog!
        var spoofResp = await GetSignedAiAsync(anon, signer, credsB, $"/api/v1/ai-gateway/knowledge?conversationId={convStd.Summary.Id}");
        spoofResp.StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 7. Direct doc IDOR on AI Gateway: Agent A cannot fetch Dev B's doc OR InternalOnly doc OR Non-AI doc -> 404!
        (await GetSignedAiAsync(anon, signer, credsA, $"/api/v1/ai-gateway/knowledge/{devBDoc.Summary.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await GetSignedAiAsync(anon, signer, credsA, $"/api/v1/ai-gateway/knowledge/{internalAiDoc.Summary.Id}?conversationId={convPriv.Summary.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await GetSignedAiAsync(anon, signer, credsA, $"/api/v1/ai-gateway/knowledge/{pubNoAiDoc.Summary.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        using var scope = factory.Services.CreateScope();
        var actions = await scope.ServiceProvider.GetRequiredService<PlatformDbContext>()
            .AuditLogs.AsNoTracking().Select(a => a.Action).ToListAsync();
        actions.ShouldContain("SECURITY_AI_TENANT_SPOOFING_BLOCKED");
    }

    [Fact]
    public async Task EnterpriseReports_LiveMetrics_WhatsAppEffectiveness_And_AuditedExportPermissionGate_WorkEndToEnd()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "RepDev Skyline", isVip: false);
        var (brokId, brokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "RepBrok Crest", isVip: false);

        var project = await CreateAndPublishProjectAsync(devClient, "Skyline Gardens");
        var unit = await CreateUnitAsync(devClient, project.Id, "SG-202", 8_000_000m);

        // 1. Generate WhatsApp Broadcast + open public teaser link 2 times (anonymous)
        (await devClient.PostAsJsonAsync("/api/v1/developer/whatsapp-broadcast/generate", new WhatsAppRequest(project.Id, "ar")))
            .EnsureSuccessStatusCode();
        using var anon = factory.CreateClient();
        (await anon.GetAsync($"/api/v1/public/projects/{project.Id}")).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await anon.GetAsync($"/api/v1/public/projects/{project.Id}")).StatusCode.ShouldBe(HttpStatusCode.OK);

        // 2. Knowledge document + Lead -> Sold Deal + Disclosed & Undisclosed Commissions
        await CreateDocAsync(devClient, "Skyline Official Brochure", KnowledgeCategory.ProjectBrochure,
            project.Id, KnowledgeVisibilityMode.PublicApprovedBrokerages, KnowledgeDocumentStatus.Active, isAi: true);

        var unit2 = await CreateUnitAsync(devClient, project.Id, "SG-203", 4_000_000m);

        var cil = (await (await brokClient.PostAsJsonAsync("/api/v1/crm/leads", new RegisterLeadRequest(
            devId, project.Id, unit.Id, "Khaled Mansour", "+201099887766")))
            .Content.ReadFromJsonAsync<CilReceiptDto>(JsonOpts))!;
        var deal = (await (await devClient.PostAsJsonAsync($"/api/v1/crm/leads/{cil.LeadId}/convert",
            new ConvertLeadToDealRequest(unit.Id, 8_000_000m, "EGP", DealStatus.Sold)))
            .Content.ReadFromJsonAsync<DealDetailDto>(JsonOpts))!;

        var cil2 = (await (await brokClient.PostAsJsonAsync("/api/v1/crm/leads", new RegisterLeadRequest(
            devId, project.Id, unit2.Id, "Yasser Tarek", "+201099887755")))
            .Content.ReadFromJsonAsync<CilReceiptDto>(JsonOpts))!;
        var deal2 = (await (await devClient.PostAsJsonAsync($"/api/v1/crm/leads/{cil2.LeadId}/convert",
            new ConvertLeadToDealRequest(unit2.Id, 4_000_000m, "EGP", DealStatus.Negotiation)))
            .Content.ReadFromJsonAsync<DealDetailDto>(JsonOpts))!;

        // 1 disclosed commission (200k) on deal + 1 undisclosed commission (50k) on deal2
        (await devClient.PostAsJsonAsync("/api/v1/commissions/records", new CreateCommissionRecordRequest(
            deal.Summary.Id, UseAutoCalculation: false, OverrideBaseAmount: 200_000m, InitialStatus: CommissionStatus.Approved,
            IsDisclosedToBrokerage: true))).EnsureSuccessStatusCode();
        (await devClient.PostAsJsonAsync("/api/v1/commissions/records", new CreateCommissionRecordRequest(
            deal2.Summary.Id, UseAutoCalculation: false, OverrideBaseAmount: 50_000m, InitialStatus: CommissionStatus.Pending,
            IsDisclosedToBrokerage: false))).EnsureSuccessStatusCode();

        // 3. Developer Enterprise Report -> 100% live DB metrics
        var devRepResp = await devClient.GetAsync("/api/v1/reports/developer");
        devRepResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var devRep = (await devRepResp.Content.ReadFromJsonAsync<DeveloperEnterpriseReportDto>(JsonOpts))!;
        devRep.Inventory.TotalProjects.ShouldBe(1);
        devRep.Inventory.SoldUnits.ShouldBe(1);
        devRep.Crm.TotalLeadsInPeriod.ShouldBe(2);
        devRep.Crm.SoldDeals.ShouldBe(1);
        devRep.Crm.ClosedSoldValue.ShouldBe(8_000_000m);
        devRep.Commissions.TotalAccruedAmount.ShouldBe(250_000m);
        devRep.WhatsAppEffectiveness.TotalBroadcastsGenerated.ShouldBe(1);
        devRep.WhatsAppEffectiveness.TotalTeaserClicks.ShouldBe(2);
        devRep.WhatsAppEffectiveness.ByProject.ShouldContain(p => p.ProjectId == project.Id && p.TeaserClicks == 2 && p.LeadsGenerated == 2);
        devRep.Knowledge.ActiveDocuments.ShouldBe(1);
        devRep.Knowledge.AiEnabledDocuments.ShouldBe(1);

        // 4. Brokerage Enterprise Report -> sees ONLY disclosed commission (200k, NEVER the 50k undisclosed!)
        var brokRepResp = await brokClient.GetAsync("/api/v1/reports/brokerage");
        brokRepResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var brokRep = (await brokRepResp.Content.ReadFromJsonAsync<BrokerageEnterpriseReportDto>(JsonOpts))!;
        brokRep.Crm.TotalLeadsInPeriod.ShouldBe(2);
        brokRep.Crm.SoldDeals.ShouldBe(1);
        brokRep.DisclosedCommissions.TotalRecords.ShouldBe(1);
        brokRep.DisclosedCommissions.TotalAccruedAmount.ShouldBe(200_000m);
        brokRep.AccessibleKnowledgeDocsCount.ShouldBeGreaterThanOrEqualTo(1);

        // 5. Invite a Junior Broker WITHOUT reports.export -> 403 Forbidden on /reports/export!
        var roles = (await brokClient.GetFromJsonAsync<List<RoleSummaryDto>>("/api/v1/team/roles", JsonOpts))!;
        var brokerRole = roles.First(r => r.Name.Contains("Broker", StringComparison.OrdinalIgnoreCase) && !r.IsOwnerRole);
        var invEmail = $"junior.{Guid.NewGuid():N}@rep.eg";
        var ownerInfo = (await brokClient.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me", JsonOpts))!;
        string rawToken;
        using (var invScope = factory.Services.CreateScope())
        {
            var tenantCtx = invScope.ServiceProvider.GetRequiredService<TenantContext>();
            tenantCtx.SetAuthenticatedContext(brokId, ownerInfo.CompanyType, ownerInfo.IsPlatformVip, ownerInfo.UserId, ActorType.CompanyEmployee);
            var teamSvc = invScope.ServiceProvider.GetRequiredService<ITeamManagementService>();
            var invRes = await teamSvc.SendInvitationAsync(
                new SendInvitationRequest(invEmail, "Junior Broker", "Sales Agent", brokerRole.Id, null, DataScope.Own), "127.0.0.1");
            invRes.IsSuccess.ShouldBeTrue();
            rawToken = invRes.Value.RawToken;
        }

        (await anon.PostAsJsonAsync("/api/v1/team/invitations/accept",
            new AcceptInvitationRequest(rawToken, StrongPass, "Junior Broker", "+201055544433"))).EnsureSuccessStatusCode();
        var juniorClient = await LoginMobileAsync(invEmail, StrongPass, $"jun-{Guid.NewGuid():N}");
        (await juniorClient.GetAsync("/api/v1/reports/export")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 6. Developer Owner WITH reports.export -> 200 OK CSV + immutable REPORT_EXPORTED AuditLog!
        var exportResp = await devClient.GetAsync("/api/v1/reports/export");
        exportResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        exportResp.Content.Headers.ContentType!.MediaType.ShouldBe("text/csv");
        var csv = await exportResp.Content.ReadAsStringAsync();
        csv.ShouldContain("Skyline Gardens");
        csv.ShouldContain("8000000.00");
        csv.ShouldContain("TeaserClicks=2");

        using var scope = factory.Services.CreateScope();
        var audit = await scope.ServiceProvider.GetRequiredService<PlatformDbContext>()
            .AuditLogs.AsNoTracking()
            .FirstOrDefaultAsync(a => a.Action == "REPORT_EXPORTED" && a.TenantId == devId);
        audit.ShouldNotBeNull();
    }

    private static async Task<HttpResponseMessage> GetSignedAiAsync(
        HttpClient anon,
        IWebhookSignatureService signer,
        RotateAiAgentCredentialsResponse creds,
        string pathAndQuery)
    {
        var tsUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var canonical = $"GET.{pathAndQuery}";
        var sig = signer.ComputeSignature(creds.WebhookHmacSecretOnce, tsUnix, canonical);
        using var req = new HttpRequestMessage(HttpMethod.Get, pathAndQuery);
        req.Headers.Add("X-Platform-Agent-Key", creds.AgentKeyId);
        req.Headers.Add("X-Platform-Timestamp", tsUnix.ToString());
        req.Headers.Add("X-Platform-Signature", sig);
        return await anon.SendAsync(req);
    }

    private static async Task<KnowledgeDocumentDetailDto> CreateDocAsync(
        HttpClient devClient,
        string title,
        KnowledgeCategory category,
        Guid? projectId,
        KnowledgeVisibilityMode visibility,
        KnowledgeDocumentStatus status,
        bool isAi)
    {
        var resp = await devClient.PostAsJsonAsync("/api/v1/knowledge/developer/documents", new CreateKnowledgeDocumentRequest(
            title, $"Official {title}", category, projectId, null, visibility, status, isAi, "both", "official,2026",
            category == KnowledgeCategory.Faq ? $"Question about {title}?" : null,
            category == KnowledgeCategory.Faq ? $"Official answer for {title}." : null));
        resp.StatusCode.ShouldBe(HttpStatusCode.Created);
        return (await resp.Content.ReadFromJsonAsync<KnowledgeDocumentDetailDto>(JsonOpts))!;
    }

    private async Task<(Guid CompanyId, HttpClient Client)> CreateApprovedCompanyAsync(CompanyType type, string name, bool isVip)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();
        var ownerEmail = $"owner.{tag}@knw.eg";
        var reg = new RegisterCompanyRequest(
            name, $"{name} SAE", type, "EG", $"CR-{tag}", $"TC-{tag}",
            type == CompanyType.Brokerage ? $"GOEIC-{tag}" : null,
            $"office.{tag}@knw.eg", "+201000000061", "New Cairo", "Management",
            $"Owner {tag}", ownerEmail, StrongPass, "+201000000062");

        var regResp = await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", reg);
        regResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var created = (await regResp.Content.ReadFromJsonAsync<CompanyRegistrationResponse>())!;

        using (var scope = factory.Services.CreateScope())
        {
            var identityDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
            var company = await identityDb.Companies.IgnoreQueryFilters().SingleAsync(c => c.Id == created.CompanyId);
            var admin = await identityDb.Users.IgnoreQueryFilters().FirstAsync(u => u.NormalizedEmail == AdminEmail.ToUpperInvariant());
            company.Approve(admin.Id, DateTime.UtcNow);
            if (isVip)
            {
                company.SetPlatformVip(true);
            }
            await identityDb.SaveChangesAsync();
        }

        await factory.GrantPlanWithFeaturesAsync(created.CompanyId, type);
        var authed = await LoginMobileAsync(ownerEmail, StrongPass, $"knw-{tag}");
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

    private static async Task<ProjectDto> CreateAndPublishProjectAsync(HttpClient devClient, string name)
    {
        var resp = await devClient.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            name, ProjectType.Residential, "Cairo", "New Cairo", "Compound", "Club", new DateOnly(2028, 12, 1), 10m, 8));
        resp.EnsureSuccessStatusCode();
        var proj = (await resp.Content.ReadFromJsonAsync<ProjectDto>(JsonOpts))!;
        (await devClient.PostAsJsonAsync($"/api/v1/developer/projects/{proj.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published))).EnsureSuccessStatusCode();
        return proj;
    }

    private static async Task<UnitDto> CreateUnitAsync(HttpClient devClient, Guid projectId, string code, decimal price)
    {
        var resp = await devClient.PostAsJsonAsync("/api/v1/developer/units", new CreateUnitRequest(
            projectId, code, UnitType.Apartment, 165m, price, Bedrooms: 3, Bathrooms: 2, Floor: "4", View: "Garden"));
        resp.EnsureSuccessStatusCode();
        return (await resp.Content.ReadFromJsonAsync<UnitDto>(JsonOpts))!;
    }
}

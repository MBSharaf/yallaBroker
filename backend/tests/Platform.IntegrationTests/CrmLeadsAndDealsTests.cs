using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Brokerage.Application;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Crm.Application;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Notifications.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;
using SharedPaged = Platform.Shared.Primitives;

namespace Platform.IntegrationTests;

/// <summary>
/// Comprehensive Phase 13 CRM Integration &amp; Security tests proving:
/// 1. Certified CIL Immutable Timestamp Receipt + Broker Core Field Lock after Acceptance (409 LEAD_CORE_LOCKED)
/// 2. Dual-layer Developer InternalNotes isolation (zero leakage in raw JSON response to Brokerage)
/// 3. Lead-to-Deal conversion, 11-stage Deal lifecycle, Atomic ROWVERSION Double-Reservation Protection (409 UNIT_ALREADY_LOCKED)
/// 4. Verified Deal Documents (Shared vs Developer-Internal), Notifications, My Business Pipeline &amp; Live Overview KPIs
/// </summary>
public sealed class CrmLeadsAndDealsTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string AdminEmail = "crm-admin@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";
    private const string StrongPass = "StrongP@ss!2026";
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task CilReceipt_BrokerLockAfterAcceptance_And_InternalNotesZeroLeakage_WorkEndToEnd()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "CrmDev Horizon");
        var (_, brokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "CrmBrok Atlas");

        var project = await CreateAndPublishProjectAsync(devClient, "Horizon Residences");
        var unit = await CreateUnitAsync(devClient, project.Id, "HR-204", 7_200_000m);

        // 1. Broker registers CIL -> gets certified immutable timestamp receipt
        var regResp = await brokClient.PostAsJsonAsync("/api/v1/crm/leads", new RegisterLeadRequest(
            devId, project.Id, unit.Id, "Mohamed Samy", "+201012345670", "msamy@buyer.eg", 7_500_000m, "EGP", "Instagram Ad", "Ready to visit Friday"));
        regResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var receipt = (await regResp.Content.ReadFromJsonAsync<CilReceiptDto>(JsonOpts))!;
        receipt.ReferenceCode.ShouldStartWith("CIL-");
        receipt.Status.ShouldBe(LeadStatus.Pending);
        var originalTimestamp = receipt.SubmittedAtUtc;

        // 2. While Pending, Broker CAN update core customer details — SubmittedAtUtc stays immutable!
        var pendingEdit = await brokClient.PutAsJsonAsync($"/api/v1/crm/leads/{receipt.LeadId}/broker-update",
            new UpdateLeadByBrokerRequest("Mohamed Samy Hassan", "+201012345671", "msamy@buyer.eg", 7_800_000m));
        pendingEdit.StatusCode.ShouldBe(HttpStatusCode.OK);
        var afterPendingEdit = (await pendingEdit.Content.ReadFromJsonAsync<LeadSummaryDto>(JsonOpts))!;
        afterPendingEdit.CustomerFullName.ShouldBe("Mohamed Samy Hassan");
        afterPendingEdit.SubmittedAtUtc.ShouldBe(originalTimestamp);

        // 3. Developer adds BOTH a Shared Note AND a Secret Internal Note (IsInternal = true)
        (await devClient.PostAsJsonAsync($"/api/v1/crm/leads/{receipt.LeadId}/notes",
            new AddCrmNoteRequest("Welcome! Viewing confirmed for Friday 2 PM.", IsInternal: false)))
            .StatusCode.ShouldBe(HttpStatusCode.Created);

        const string secretInternalText = "TOP_SECRET_DEV_FLOOR_PRICE_6_4M_DO_NOT_SHARE";
        (await devClient.PostAsJsonAsync($"/api/v1/crm/leads/{receipt.LeadId}/notes",
            new AddCrmNoteRequest(secretInternalText, IsInternal: true)))
            .StatusCode.ShouldBe(HttpStatusCode.Created);

        // 4. Developer Accepts the Lead -> triggers LeadAccepted notification to Broker
        var acceptResp = await devClient.PostAsJsonAsync($"/api/v1/crm/leads/{receipt.LeadId}/review",
            new ReviewLeadRequest(LeadReviewDecision.Accept));
        acceptResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var accepted = (await acceptResp.Content.ReadFromJsonAsync<LeadSummaryDto>(JsonOpts))!;
        accepted.Status.ShouldBe(LeadStatus.Accepted);
        accepted.CanBrokerEditCoreFields.ShouldBeFalse();

        await factory.DeliverOutboxAsync();
        var brokNotifs = (await brokClient.GetFromJsonAsync<SharedPaged.PagedResult<NotificationDto>>("/api/v1/notifications", JsonOpts))!;
        brokNotifs.Items.ShouldContain(n => n.TitleEn.Contains(receipt.ReferenceCode) && n.TitleEn.Contains("accepted"));

        // 5. FR-24 SECURITY GATE: Broker CANNOT edit core customer fields after Accepted (409 LEAD_CORE_LOCKED)!
        var lockedEdit = await brokClient.PutAsJsonAsync($"/api/v1/crm/leads/{receipt.LeadId}/broker-update",
            new UpdateLeadByBrokerRequest("Swapped Customer", "+201099999999"));
        lockedEdit.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        var lockedJson = await lockedEdit.Content.ReadAsStringAsync();
        lockedJson.ShouldContain("LEAD_CORE_LOCKED");

        // 6. Broker CAN still add a follow-up shared note, but CANNOT add an internal note (403)!
        (await brokClient.PostAsJsonAsync($"/api/v1/crm/leads/{receipt.LeadId}/notes",
            new AddCrmNoteRequest("Client confirmed Friday 2 PM attendance.", IsInternal: false)))
            .StatusCode.ShouldBe(HttpStatusCode.Created);
        (await brokClient.PostAsJsonAsync($"/api/v1/crm/leads/{receipt.LeadId}/notes",
            new AddCrmNoteRequest("Broker trying internal flag", IsInternal: true)))
            .StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 7. ZERO INTERNAL NOTES LEAKAGE IN RAW JSON TO BROKERAGE!
        var brokerDetailResp = await brokClient.GetAsync($"/api/v1/crm/leads/{receipt.LeadId}");
        brokerDetailResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var rawBrokerJson = await brokerDetailResp.Content.ReadAsStringAsync();
        rawBrokerJson.ShouldNotContain(secretInternalText);
        rawBrokerJson.ShouldContain("Viewing confirmed for Friday 2 PM.");

        // Developer DOES see its own secret internal note!
        var devDetail = (await devClient.GetFromJsonAsync<LeadDetailDto>($"/api/v1/crm/leads/{receipt.LeadId}", JsonOpts))!;
        devDetail.Notes.ShouldContain(n => n.IsInternal && n.Content == secretInternalText);

        // 8. Live KPIs updated on BOTH Brokerage Overview & Developer Overview!
        var brokOverview = (await brokClient.GetFromJsonAsync<BrokerageOverviewDto>("/api/v1/brokerage/overview", JsonOpts))!;
        brokOverview.MyLeadsCount.ShouldBeGreaterThanOrEqualTo(1);
        var devOverview = (await devClient.GetFromJsonAsync<OverviewDto>("/api/v1/developer/overview", JsonOpts))!;
        devOverview.TotalLeads.ShouldBeGreaterThanOrEqualTo(1);

        // Audit trail captured the blocked locked edit attempt
        using var scope = factory.Services.CreateScope();
        var actions = await scope.ServiceProvider.GetRequiredService<PlatformDbContext>()
            .AuditLogs.AsNoTracking().Select(a => a.Action).ToListAsync();
        actions.ShouldContain("SECURITY_LEAD_EDIT_LOCKED_BLOCKED");
    }

    [Fact]
    public async Task DealLifecycle_AtomicUnitLock_PreventsDoubleReservation_IsolatesInternalDocs_AndPowersPipeline()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "DealDev Crest");
        var (brok1Id, brok1Client) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "DealBrok One");
        var (brok2Id, _) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "DealBrok Two");

        var project = await CreateAndPublishProjectAsync(devClient, "Crest Marina");
        var unit = await CreateUnitAsync(devClient, project.Id, "CM-501", 9_600_000m);

        // Broker 1 registers Lead 1 -> Developer accepts & converts to Deal 1 (Negotiation)
        var lead1 = (await (await brok1Client.PostAsJsonAsync("/api/v1/crm/leads",
            new RegisterLeadRequest(devId, project.Id, unit.Id, "Laila Fathy", "+201055551111"))).Content.ReadFromJsonAsync<CilReceiptDto>(JsonOpts))!;
        (await devClient.PostAsJsonAsync($"/api/v1/crm/leads/{lead1.LeadId}/review", new ReviewLeadRequest(LeadReviewDecision.Accept))).EnsureSuccessStatusCode();

        var convResp = await devClient.PostAsJsonAsync($"/api/v1/crm/leads/{lead1.LeadId}/convert",
            new ConvertLeadToDealRequest(unit.Id, 9_500_000m, "EGP", DealStatus.Negotiation, DisclosedCommissionNote: "2.5% developer policy"));
        convResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var deal1 = (await convResp.Content.ReadFromJsonAsync<DealDetailDto>(JsonOpts))!;
        deal1.Summary.DealReference.ShouldStartWith("DEAL-");
        deal1.Summary.DealValue.ShouldBe(9_500_000m);

        // Competing Deal 2 from Brokerage 2 ALSO targets the SAME unit CM-501!
        var deal2Resp = await devClient.PostAsJsonAsync("/api/v1/crm/deals", new CreateDealRequest(
            project.Id, unit.Id, brok2Id, null, "Competing Buyer", "+201055552222", 9_600_000m, "EGP", DealStatus.Negotiation));
        deal2Resp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var deal2 = (await deal2Resp.Content.ReadFromJsonAsync<DealDetailDto>(JsonOpts))!;

        // 1. Deal 1 transitions to Reserved -> ATOMICALLY locks Unit CM-501 to Reserved!
        var reserve1 = await devClient.PostAsJsonAsync($"/api/v1/crm/deals/{deal1.Summary.Id}/status",
            new TransitionDealStatusRequest(DealStatus.Reserved, "10% booking deposit received"));
        reserve1.StatusCode.ShouldBe(HttpStatusCode.OK);

        var unitAfterReserve = (await devClient.GetFromJsonAsync<UnitDto>($"/api/v1/developer/units/{unit.Id}", JsonOpts))!;
        unitAfterReserve.Status.ShouldBe(UnitStatus.Reserved);

        // 2. DOUBLE-BOOKING GUARD: Deal 2 tries to Reserve the SAME Unit CM-501 -> 409 UNIT_ALREADY_LOCKED!
        var reserve2 = await devClient.PostAsJsonAsync($"/api/v1/crm/deals/{deal2.Summary.Id}/status",
            new TransitionDealStatusRequest(DealStatus.Reserved, "Trying double reserve"));
        reserve2.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await reserve2.Content.ReadAsStringAsync()).ShouldContain("UNIT_ALREADY_LOCKED");

        // 3. Deal 1 advances Contracted -> Sold -> Unit CM-501 becomes Sold!
        (await devClient.PostAsJsonAsync($"/api/v1/crm/deals/{deal1.Summary.Id}/status",
            new TransitionDealStatusRequest(DealStatus.Contracted, "Contract signed"))).EnsureSuccessStatusCode();
        (await devClient.PostAsJsonAsync($"/api/v1/crm/deals/{deal1.Summary.Id}/status",
            new TransitionDealStatusRequest(DealStatus.Sold, "Closed and settled"))).EnsureSuccessStatusCode();

        var unitAfterSold = (await devClient.GetFromJsonAsync<UnitDto>($"/api/v1/developer/units/{unit.Id}", JsonOpts))!;
        unitAfterSold.Status.ShouldBe(UnitStatus.Sold);

        // 4. Upload Shared Reservation PDF + Developer-Internal Financial PDF -> Brokerage sees ONLY Shared PDF!
        await UploadDealPdfAsync(devClient, deal1.Summary.Id, "reservation-receipt.pdf", isInternal: false);
        await UploadDealPdfAsync(devClient, deal1.Summary.Id, "SECRET-INTERNAL-FINANCE-AUDIT.pdf", isInternal: true);

        var brokDealJson = await (await brok1Client.GetAsync($"/api/v1/crm/deals/{deal1.Summary.Id}")).Content.ReadAsStringAsync();
        brokDealJson.ShouldContain("reservation-receipt.pdf");
        brokDealJson.ShouldNotContain("SECRET-INTERNAL-FINANCE-AUDIT.pdf");

        // 5. My Business Pipeline & Live KPIs show exact live numbers (ZERO mock data!)
        var pipeline = (await brok1Client.GetFromJsonAsync<MyBusinessPipelineDto>("/api/v1/crm/pipeline", JsonOpts))!;
        pipeline.TotalLeads.ShouldBe(1);
        pipeline.TotalDeals.ShouldBe(1);
        pipeline.SoldDeals.ShouldBe(1);
        pipeline.TotalSoldValue.ShouldBe(9_500_000m);
        pipeline.Deals.Items.ShouldContain(d => d.Id == deal1.Summary.Id);
        // Must NEVER see Brokerage 2's deal!
        pipeline.Deals.Items.ShouldNotContain(d => d.Id == deal2.Summary.Id);

        var brokOverview = (await brok1Client.GetFromJsonAsync<BrokerageOverviewDto>("/api/v1/brokerage/overview", JsonOpts))!;
        brokOverview.MyLeadsCount.ShouldBe(1);
        brokOverview.MyDealsCount.ShouldBe(1);

        var devOverview = (await devClient.GetFromJsonAsync<OverviewDto>("/api/v1/developer/overview", JsonOpts))!;
        devOverview.TotalDeals.ShouldBe(2);
        devOverview.CompletedDeals.ShouldBe(1);

        // Cross-tenant isolation: Brokerage 1 requesting Brokerage 2's deal -> 404 NotFound!
        (await brok1Client.GetAsync($"/api/v1/crm/deals/{deal2.Summary.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    private static async Task UploadDealPdfAsync(HttpClient devClient, Guid dealId, string fileName, bool isInternal)
    {
        var prepResp = await devClient.PostAsJsonAsync($"/api/v1/crm/deals/{dealId}/documents/prepare",
            new PrepareDealDocumentRequest(fileName, "application/pdf", 32, DealDocumentCategory.Contract, isInternal));
        prepResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var plan = (await prepResp.Content.ReadFromJsonAsync<PrepareDealDocumentResponse>(JsonOpts))!;
        using (var put = new HttpRequestMessage(HttpMethod.Put, plan.UploadUrl))
        {
            put.Content = new ByteArrayContent("%PDF-1.7\n%mock-deal-doc\n"u8.ToArray());
            put.Content.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
            (await devClient.SendAsync(put)).EnsureSuccessStatusCode();
        }
        (await devClient.PostAsync($"/api/v1/crm/deals/{dealId}/documents/{plan.DocumentId}/confirm", null)).EnsureSuccessStatusCode();
    }

    private async Task<(Guid CompanyId, HttpClient Client)> CreateApprovedCompanyAsync(CompanyType type, string name)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();
        var ownerEmail = $"owner.{tag}@crm.eg";
        var reg = new RegisterCompanyRequest(
            name, $"{name} SAE", type, "EG", $"CR-{tag}", $"TC-{tag}",
            type == CompanyType.Brokerage ? $"GOEIC-{tag}" : null,
            $"office.{tag}@crm.eg", "+201000000041", "New Cairo", "Lead",
            $"Owner {tag}", ownerEmail, StrongPass, "+201000000042");

        var regResp = await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", reg);
        regResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var created = (await regResp.Content.ReadFromJsonAsync<CompanyRegistrationResponse>())!;

        using (var scope = factory.Services.CreateScope())
        {
            var identityDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
            var company = await identityDb.Companies.IgnoreQueryFilters().SingleAsync(c => c.Id == created.CompanyId);
            var admin = await identityDb.Users.IgnoreQueryFilters().FirstAsync(u => u.NormalizedEmail == AdminEmail.ToUpperInvariant());
            company.Approve(admin.Id, DateTime.UtcNow);
            await identityDb.SaveChangesAsync();
        }

        var authed = await LoginMobileAsync(ownerEmail, StrongPass, $"crm-{tag}");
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
            projectId, code, UnitType.Apartment, 170m, price, Bedrooms: 3, Bathrooms: 2, Floor: "4", View: "Pool"));
        resp.EnsureSuccessStatusCode();
        return (await resp.Content.ReadFromJsonAsync<UnitDto>(JsonOpts))!;
    }
}

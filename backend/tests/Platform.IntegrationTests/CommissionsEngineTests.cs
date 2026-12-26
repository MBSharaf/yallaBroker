using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Commissions.Application;
using Platform.Modules.Commissions.Domain;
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
/// Comprehensive Phase 14 Commission Management Engine Integration &amp; Sovereignty tests (FR-26 + BR-06 + BR-13):
///   1. Plans &amp; Rules (Project + Brokerage-specific + Active Temporary Bonus) -> Live Preview -> Commission Record
///   2. Eligibility -> Approval -> Partial Payout -> Overpayment rejection (422) -> Final Payout (Paid) -> Safe CSV Export
///   3. Strict Redaction: Brokerage sees disclosed commission &amp; shared notes ONLY (ZERO InternalFinanceNotes / AppliedPlanName)
///   4. Commercial Neutrality &amp; Sovereignty: Brokerage AND Platform Admin mutations return 403 Forbidden; Undisclosed &amp; Cross-Brokerage IDOR return 404!
/// </summary>
public sealed class CommissionsEngineTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string AdminEmail = "com-admin@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";
    private const string StrongPass = "StrongP@ss!2026";
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task CommissionPlans_Preview_PartialToFullPayouts_CsvExport_And_RedactedBrokerageView_WorkEndToEnd()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "ComDev Palm");
        var (brokId, brokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "ComBrok Nile");

        var project = await CreateAndPublishProjectAsync(devClient, "Palm Sovereign");
        var unit = await CreateUnitAsync(devClient, project.Id, "PS-501", 10_000_000m);

        // 1. Broker registers CIL -> Developer converts to Deal (10,000,000 EGP)
        var cilResp = await brokClient.PostAsJsonAsync("/api/v1/crm/leads", new RegisterLeadRequest(
            devId, project.Id, unit.Id, "Nader Fawzy", "+201001122334"));
        cilResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var cil = (await cilResp.Content.ReadFromJsonAsync<CilReceiptDto>(JsonOpts))!;

        var convResp = await devClient.PostAsJsonAsync($"/api/v1/crm/leads/{cil.LeadId}/convert",
            new ConvertLeadToDealRequest(unit.Id, 10_000_000m, "EGP", DealStatus.Contracted));
        convResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var deal = (await convResp.Content.ReadFromJsonAsync<DealDetailDto>(JsonOpts))!;

        // 2. Developer creates a Commission Plan + Brokerage-Specific Rate (3.0%) + Temporary Bonus (+0.5%)
        var planResp = await devClient.PostAsJsonAsync("/api/v1/commissions/plans", new CreateCommissionPlanRequest(
            "2026 Flagship Commission Plan", "Standard residential schedule", project.Id, "EGP", "10% down payment collected"));
        planResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var plan = (await planResp.Content.ReadFromJsonAsync<CommissionPlanDto>(JsonOpts))!;

        (await devClient.PostAsJsonAsync($"/api/v1/commissions/plans/{plan.Id}/rules", new CreateCommissionRuleRequest(
            "Nile Brokerage Special 3%", CommissionRuleScope.BrokerageCompany,
            ProjectId: project.Id, BrokerageTenantId: brokId, CalculationType: CommissionCalculationType.Percentage,
            RatePercent: 3.0m, Priority: 20))).StatusCode.ShouldBe(HttpStatusCode.Created);

        (await devClient.PostAsJsonAsync($"/api/v1/commissions/plans/{plan.Id}/rules", new CreateCommissionRuleRequest(
            "Launch Closing Booster +0.5%", CommissionRuleScope.Project,
            ProjectId: project.Id, CalculationType: CommissionCalculationType.Percentage,
            IsTemporaryOffer: true, BonusRatePercent: 0.5m,
            OfferStartsAtUtc: DateTime.UtcNow.AddDays(-2), OfferEndsAtUtc: DateTime.UtcNow.AddDays(10),
            Priority: 30))).StatusCode.ShouldBe(HttpStatusCode.Created);

        // 3. Preview calculation -> 3.0% (300,000) + 0.5% bonus (50,000) = 350,000 EGP
        var prevResp = await devClient.PostAsJsonAsync("/api/v1/commissions/preview", new PreviewCommissionRequest(deal.Summary.Id));
        prevResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var preview = (await prevResp.Content.ReadFromJsonAsync<CommissionCalculationPreviewDto>(JsonOpts))!;
        preview.BaseCommissionAmount.ShouldBe(300_000.00m);
        preview.BonusAmount.ShouldBe(50_000.00m);
        preview.TotalCommissionAmount.ShouldBe(350_000.00m);
        preview.TemporaryOfferApplied.ShouldBeTrue();

        // 4. Developer creates Commission Record with Secret Internal Finance Notes
        const string secretFinanceNote = "SECRET_DEV_CASHFLOW_BUFFER_DO_NOT_EXPOSE";
        var recResp = await devClient.PostAsJsonAsync("/api/v1/commissions/records", new CreateCommissionRecordRequest(
            deal.Summary.Id, UseAutoCalculation: true, InitialStatus: CommissionStatus.Pending,
            IsDisclosedToBrokerage: true, EligibilityNotes: "Payable 50% on contract, 50% after 90 days.",
            InternalFinanceNotes: secretFinanceNote));
        recResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var created = (await recResp.Content.ReadFromJsonAsync<CommissionRecordDetailDto>(JsonOpts))!;
        created.Summary.TotalCommissionAmount.ShouldBe(350_000.00m);
        created.Summary.Status.ShouldBe(CommissionStatus.Pending);

        // Duplicate active commission for the same Deal MUST fail with 409!
        var dupResp = await devClient.PostAsJsonAsync("/api/v1/commissions/records", new CreateCommissionRecordRequest(deal.Summary.Id));
        dupResp.StatusCode.ShouldBe(HttpStatusCode.Conflict);

        // Cannot pay while Pending (409 COMMISSION_NOT_PAYABLE)
        (await devClient.PostAsJsonAsync($"/api/v1/commissions/records/{created.Summary.Id}/payments",
            new RecordCommissionPaymentRequest(100_000m, CommissionPaymentMethod.BankTransfer, "WIRE-EARLY")))
            .StatusCode.ShouldBe(HttpStatusCode.Conflict);

        // 5. Developer transitions Pending -> Eligible -> Approved
        (await devClient.PostAsJsonAsync($"/api/v1/commissions/records/{created.Summary.Id}/status",
            new TransitionCommissionStatusRequest(CommissionStatus.Eligible))).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await devClient.PostAsJsonAsync($"/api/v1/commissions/records/{created.Summary.Id}/status",
            new TransitionCommissionStatusRequest(CommissionStatus.Approved))).StatusCode.ShouldBe(HttpStatusCode.OK);

        // 6. Developer records Partial Payout (150,000) -> Status becomes PartiallyPaid, Remaining = 200,000
        const string secretBankNote = "INTERNAL_TREASURY_IBAN_COST_CENTER_99";
        var pay1Resp = await devClient.PostAsJsonAsync($"/api/v1/commissions/records/{created.Summary.Id}/payments",
            new RecordCommissionPaymentRequest(150_000m, CommissionPaymentMethod.BankTransfer, "WIRE-2026-001",
                SharedNote: "First tranche transferred.", InternalFinanceNote: secretBankNote));
        pay1Resp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var afterPay1 = (await pay1Resp.Content.ReadFromJsonAsync<CommissionRecordDetailDto>(JsonOpts))!;
        afterPay1.Summary.Status.ShouldBe(CommissionStatus.PartiallyPaid);
        afterPay1.Summary.PaidAmount.ShouldBe(150_000.00m);
        afterPay1.Summary.RemainingAmount.ShouldBe(200_000.00m);

        // Overpayment (200,000.01) MUST be rejected with 400 PAYMENT_EXCEEDS_REMAINING!
        var overResp = await devClient.PostAsJsonAsync($"/api/v1/commissions/records/{created.Summary.Id}/payments",
            new RecordCommissionPaymentRequest(200_000.01m, CommissionPaymentMethod.Cheque, "CHQ-OVER"));
        overResp.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await overResp.Content.ReadAsStringAsync()).ShouldContain("PAYMENT_EXCEEDS_REMAINING");

        // Cannot cancel once payments exist (409 COMMISSION_HAS_PAYMENTS)
        (await devClient.PostAsJsonAsync($"/api/v1/commissions/records/{created.Summary.Id}/status",
            new TransitionCommissionStatusRequest(CommissionStatus.Cancelled, "Attempt cancel")))
            .StatusCode.ShouldBe(HttpStatusCode.Conflict);

        // 7. Final Payout (200,000) -> Status automatically transitions to Paid, Remaining = 0!
        var pay2Resp = await devClient.PostAsJsonAsync($"/api/v1/commissions/records/{created.Summary.Id}/payments",
            new RecordCommissionPaymentRequest(200_000m, CommissionPaymentMethod.Cheque, "CHQ-2026-002", SharedNote: "Final settlement."));
        pay2Resp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var afterPay2 = (await pay2Resp.Content.ReadFromJsonAsync<CommissionRecordDetailDto>(JsonOpts))!;
        afterPay2.Summary.Status.ShouldBe(CommissionStatus.Paid);
        afterPay2.Summary.PaidAmount.ShouldBe(350_000.00m);
        afterPay2.Summary.RemainingAmount.ShouldBe(0.00m);
        afterPay2.Payments.Count.ShouldBe(2);

        // 8. Developer CSV Export works and contains exact amounts
        var csvResp = await devClient.GetAsync("/api/v1/commissions/records/export");
        csvResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var csv = await csvResp.Content.ReadAsStringAsync();
        csv.ShouldContain(created.Summary.ReferenceCode);
        csv.ShouldContain("350000.00");

        // 9. Brokerage Read-Only View: sees disclosed commission & payments, ZERO InternalFinanceNotes & ZERO AppliedPlanName!
        var brokRawJson = await brokClient.GetStringAsync($"/api/v1/commissions/records/{created.Summary.Id}");
        brokRawJson.ShouldNotContain(secretFinanceNote);
        brokRawJson.ShouldNotContain(secretBankNote);

        var brokDetail = JsonSerializer.Deserialize<CommissionRecordDetailDto>(brokRawJson, JsonOpts)!;
        brokDetail.Summary.TotalCommissionAmount.ShouldBe(350_000.00m);
        brokDetail.Summary.PaidAmount.ShouldBe(350_000.00m);
        brokDetail.Summary.Status.ShouldBe(CommissionStatus.Paid);
        brokDetail.Summary.InternalFinanceNotes.ShouldBeNull();
        brokDetail.Summary.AppliedPlanName.ShouldBeNull();
        brokDetail.Payments.Count.ShouldBe(2);
        brokDetail.Payments.ShouldAllBe(p => p.InternalFinanceNote == null);

        var brokSummary = (await brokClient.GetFromJsonAsync<CommissionOverviewSummaryDto>("/api/v1/commissions/summary", JsonOpts))!;
        brokSummary.PaidCount.ShouldBe(1);
        brokSummary.TotalPaidAmount.ShouldBe(350_000.00m);

        // 10. Unified Phase 10 Notification delivered to Broker!
        await factory.DeliverOutboxAsync();
        var notifs = (await brokClient.GetFromJsonAsync<SharedPaged.PagedResult<NotificationDto>>("/api/v1/notifications", JsonOpts))!;
        notifs.Items.ShouldContain(n => n.BodyEn.Contains(created.Summary.ReferenceCode));
    }

    [Fact]
    public async Task CommercialNeutrality_BrokerageAndPlatformAdminMutationsBlocked_And_UndisclosedAndCrossTenantIsolated()
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var adminClient = await LoginMobileAsync(AdminEmail, AdminPass, "com-super-admin");
        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, "ComDev Neutrality");
        var (_, brokAClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "ComBrok Alpha");
        var (_, brokBClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "ComBrok Beta");

        var project = await CreateAndPublishProjectAsync(devClient, "Neutrality Heights");
        var cilResp = await brokAClient.PostAsJsonAsync("/api/v1/crm/leads", new RegisterLeadRequest(
            devId, project.Id, null, "Hany Adel", "+201009876543"));
        var cil = (await cilResp.Content.ReadFromJsonAsync<CilReceiptDto>(JsonOpts))!;

        var convResp = await devClient.PostAsJsonAsync($"/api/v1/crm/leads/{cil.LeadId}/convert",
            new ConvertLeadToDealRequest(null, 5_000_000m, "EGP", DealStatus.Accepted));
        var deal = (await convResp.Content.ReadFromJsonAsync<DealDetailDto>(JsonOpts))!;

        // Developer creates an UNDISCLOSED commission record (IsDisclosedToBrokerage = false)
        var recResp = await devClient.PostAsJsonAsync("/api/v1/commissions/records", new CreateCommissionRecordRequest(
            deal.Summary.Id, UseAutoCalculation: false, OverrideCalculationType: CommissionCalculationType.FixedAmount,
            OverrideBaseAmount: 125_000m, IsDisclosedToBrokerage: false));
        recResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var undisclosed = (await recResp.Content.ReadFromJsonAsync<CommissionRecordDetailDto>(JsonOpts))!;

        // 1. Undisclosed record is invisible (404) even to Brokerage A until Developer chooses to disclose it!
        (await brokAClient.GetAsync($"/api/v1/commissions/records/{undisclosed.Summary.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        // 2. Brokerage A CANNOT read plans or mutate commissions (403 Forbidden)!
        (await brokAClient.GetAsync("/api/v1/commissions/plans")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await brokAClient.PostAsJsonAsync("/api/v1/commissions/plans", new CreateCommissionPlanRequest("Hijack Plan")))
            .StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await brokAClient.PostAsJsonAsync($"/api/v1/commissions/records/{undisclosed.Summary.Id}/status",
            new TransitionCommissionStatusRequest(CommissionStatus.Approved))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await brokAClient.PostAsJsonAsync($"/api/v1/commissions/records/{undisclosed.Summary.Id}/payments",
            new RecordCommissionPaymentRequest(10_000m, CommissionPaymentMethod.Cash, "FAKE-1"))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 3. BR-06 & FR-26 COMMERCIAL NEUTRALITY: Platform Super Admin CANNOT view/create/approve/pay Developer commissions (403 Forbidden)!
        (await adminClient.GetAsync("/api/v1/commissions/plans")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await adminClient.PostAsJsonAsync("/api/v1/commissions/plans", new CreateCommissionPlanRequest("Admin Plan")))
            .StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await adminClient.PostAsJsonAsync($"/api/v1/commissions/records/{undisclosed.Summary.Id}/status",
            new TransitionCommissionStatusRequest(CommissionStatus.Approved))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await adminClient.PostAsJsonAsync($"/api/v1/commissions/records/{undisclosed.Summary.Id}/payments",
            new RecordCommissionPaymentRequest(10_000m, CommissionPaymentMethod.Cash, "ADMIN-FAKE"))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 4. Even after Developer discloses record to Brokerage A, Brokerage B STILL gets 404 (Cross-Tenant IDOR blocked)!
        (await devClient.PutAsJsonAsync($"/api/v1/commissions/records/{undisclosed.Summary.Id}",
            new UpdateCommissionRecordRequest(125_000m, 0m, null, IsDisclosedToBrokerage: true))).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await brokAClient.GetAsync($"/api/v1/commissions/records/{undisclosed.Summary.Id}")).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await brokBClient.GetAsync($"/api/v1/commissions/records/{undisclosed.Summary.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    private async Task<(Guid CompanyId, HttpClient Client)> CreateApprovedCompanyAsync(CompanyType type, string name)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();
        var ownerEmail = $"owner.{tag}@com.eg";
        var reg = new RegisterCompanyRequest(
            name, $"{name} SAE", type, "EG", $"CR-{tag}", $"TC-{tag}",
            type == CompanyType.Brokerage ? $"GOEIC-{tag}" : null,
            $"office.{tag}@com.eg", "+201000000051", "New Cairo", "Finance",
            $"Owner {tag}", ownerEmail, StrongPass, "+201000000052");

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

        await factory.GrantPlanWithFeaturesAsync(created.CompanyId, type);
        var authed = await LoginMobileAsync(ownerEmail, StrongPass, $"com-{tag}");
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
            projectId, code, UnitType.Apartment, 170m, price, Bedrooms: 3, Bathrooms: 2, Floor: "5", View: "Lagoon"));
        resp.EnsureSuccessStatusCode();
        return (await resp.Content.ReadFromJsonAsync<UnitDto>(JsonOpts))!;
    }
}

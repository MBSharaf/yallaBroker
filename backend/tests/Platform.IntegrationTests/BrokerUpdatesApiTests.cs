using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Commissions.Application;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Crm.Application;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>Brokers hear about every change on the units of their clients, offer deals, and get an answer on time.</summary>
public sealed class BrokerUpdatesApiTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    private const string Leads = "/api/v1/crm/leads";
    private const string Deals = "/api/v1/crm/deals";
    private const string Units = "/api/v1/developer/units";

    private sealed record Market(Guid DeveloperId, HttpClient Developer, ProjectDto Project, UnitDto Unit);

    private async Task<Market> OpenMarketAsync()
    {
        var (developerId, _, developer) = await CreateApprovedCompanyAsync(CompanyType.Developer, "Updates Dev");
        var (project, unit) = await PublishProjectAsync(developer, $"Updates {Guid.NewGuid():N}"[..20]);
        return new Market(developerId, developer, project, unit);
    }

    private async Task<HttpClient> BrokerAsync() => (await CreateApprovedCompanyAsync(CompanyType.Brokerage)).Owner;

    private static string NewPhone() => $"010{Random.Shared.Next(10_000_000, 99_999_999)}";

    private static async Task<CilReceiptDto> RegisterAsync(HttpClient broker, Market market, Guid? unitId)
        => await ReadAsync<CilReceiptDto>(await broker.PostAsJsonAsync(Leads,
            new RegisterLeadRequest(market.DeveloperId, market.Project.Id, unitId, "Mona Fathy", NewPhone())));

    private static Task<UnitDto?> UnitAsync(Market market, Guid? id = null)
        => market.Developer.GetFromJsonAsync<UnitDto>($"{Units}/{id ?? market.Unit.Id}");

    private static async Task SetStatusAsync(Market market, UnitStatus status)
        => (await market.Developer.PatchAsJsonAsync($"{Units}/{market.Unit.Id}/status", new SetUnitStatusRequest(status, (await UnitAsync(market))!.RowVersion))).EnsureSuccessStatusCode();

    private static async Task<UnitDto> AddUnitAsync(Market market, string code)
        => await ReadAsync<UnitDto>(await market.Developer.PostAsJsonAsync(Units,
            new CreateUnitRequest(market.Project.Id, code, UnitType.Apartment, 120m, 3_000_000m, Bedrooms: 2, Bathrooms: 1, Floor: "1", View: "Garden")));

    private async Task<List<NotificationDto>> InboxAsync(HttpClient client, NotificationType? type = null)
    {
        await Factory.DeliverOutboxAsync();
        var page = await client.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications?pageSize=50");
        return page!.Items.Where(n => type is null || n.Type == type).ToList();
    }

    private async Task ChangeAsync(Func<CrmDbContext, Task> change)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
        await change(scope.ServiceProvider.GetRequiredService<CrmDbContext>());
    }

    private async Task RunRemindersAsync()
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<CrmReminders>().SendDueAsync();
    }

    private static async Task<DealSummaryDto> OfferAsync(HttpClient broker, Guid leadId, string? note = null)
        => (await ReadAsync<DealDetailDto>(await broker.PostAsJsonAsync($"{Deals}/offers", new OfferDealRequest(leadId, Note: note)))).Summary;

    private static Task<HttpResponseMessage> MoveAsync(HttpClient developer, Guid dealId, DealStatus status)
        => developer.PostAsJsonAsync($"{Deals}/{dealId}/status", new TransitionDealStatusRequest(status, "Because"));

    [Fact]
    public async Task UnitStatus_ShouldReachBrokersWithAClientOnTheUnit_EvenWhenTheyDoNotFollow()
    {
        var market = await OpenMarketAsync();
        var (onUnit, onProject, stranger) = (await BrokerAsync(), await BrokerAsync(), await BrokerAsync());
        await RegisterAsync(onUnit, market, market.Unit.Id);
        await RegisterAsync(onProject, market, null);

        await SetStatusAsync(market, UnitStatus.Reserved);

        var told = (await InboxAsync(onUnit, NotificationType.UnitStatusChanged)).ShouldHaveSingleItem();
        told.BodyAr.ShouldContain("محجوزة");
        told.BodyAr.ShouldContain(market.Unit.Code);
        told.BodyEn.ShouldContain("Reserved");
        (await InboxAsync(onProject, NotificationType.UnitStatusChanged)).ShouldHaveSingleItem().BodyAr.ShouldContain("محجوزة");
        (await InboxAsync(stranger, NotificationType.UnitStatusChanged)).ShouldBeEmpty();

        await SetStatusAsync(market, UnitStatus.Available);
        (await InboxAsync(onUnit, NotificationType.UnitStatusChanged)).ShouldContain(n => n.BodyAr.Contains("متاحة"));
        await SetStatusAsync(market, UnitStatus.Sold);
        (await InboxAsync(onUnit, NotificationType.UnitStatusChanged)).ShouldContain(n => n.BodyAr.Contains("اتباعت"));
    }

    [Fact]
    public async Task UnitStatus_ShouldReachAFollowerWithAClientOnce_AndNotABrokerWhoseClientWasRefused()
    {
        var market = await OpenMarketAsync();
        var (follower, refused) = (await BrokerAsync(), await BrokerAsync());
        (await follower.PostAsync($"/api/v1/marketplace/follows/{market.DeveloperId}", null)).EnsureSuccessStatusCode();
        await RegisterAsync(follower, market, market.Unit.Id);
        var lead = await RegisterAsync(refused, market, market.Unit.Id);
        (await market.Developer.PostAsJsonAsync($"{Leads}/{lead.LeadId}/review", new ReviewLeadRequest(LeadReviewDecision.Reject, "No"))).EnsureSuccessStatusCode();

        await SetStatusAsync(market, UnitStatus.Reserved);

        (await InboxAsync(follower, NotificationType.UnitStatusChanged)).ShouldHaveSingleItem();
        (await InboxAsync(refused, NotificationType.UnitStatusChanged)).ShouldBeEmpty();
    }

    [Fact]
    public async Task PriceAndBulkChanges_ShouldNameTheUnitOfTheClient()
    {
        var market = await OpenMarketAsync();
        var second = await AddUnitAsync(market, "B-202");
        var (broker, follower) = (await BrokerAsync(), await BrokerAsync());
        await RegisterAsync(broker, market, second.Id);
        (await follower.PostAsync($"/api/v1/marketplace/follows/{market.DeveloperId}", null)).EnsureSuccessStatusCode();
        (await market.Developer.PatchAsJsonAsync($"{Units}/{second.Id}/price", new SetPriceRequest(3_100_000m, second.RowVersion))).EnsureSuccessStatusCode();
        (await InboxAsync(broker, NotificationType.UnitPriceUpdated)).ShouldHaveSingleItem().BodyAr.ShouldContain("B-202");

        (await market.Developer.PostAsJsonAsync($"{Units}/bulk-update", new BulkUpdateUnitsRequest([market.Unit.Id, second.Id], Status: UnitStatus.Reserved))).EnsureSuccessStatusCode();

        var told = (await InboxAsync(broker, NotificationType.UnitStatusChanged)).ShouldHaveSingleItem();
        told.BodyAr.ShouldContain("B-202");
        told.BodyAr.ShouldContain("محجوزة");
        (await InboxAsync(follower, NotificationType.UnitStatusChanged)).ShouldHaveSingleItem();
    }

    [Fact]
    public async Task PrivateUnit_ShouldStayHiddenFromABrokerWithAClientOnTheProjectOnly()
    {
        var market = await OpenMarketAsync();
        var broker = await BrokerAsync();
        await RegisterAsync(broker, market, null);
        (await market.Developer.PatchAsJsonAsync($"{Units}/{market.Unit.Id}/visibility", new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly, null))).EnsureSuccessStatusCode();

        await SetStatusAsync(market, UnitStatus.Reserved);

        (await InboxAsync(broker)).ShouldNotContain(n => n.BodyAr.Contains(market.Unit.Code));
        (await InboxAsync(broker, NotificationType.UnitStatusChanged)).ShouldBeEmpty();
    }

    [Fact]
    public async Task ClosedProject_ShouldReachBrokersWithClientsOnIt()
    {
        var market = await OpenMarketAsync();
        var (broker, stranger) = (await BrokerAsync(), await BrokerAsync());
        await RegisterAsync(broker, market, market.Unit.Id);

        (await market.Developer.PostAsJsonAsync($"/api/v1/developer/projects/{market.Project.Id}/status", new SetProjectStatusRequest(ProjectStatus.Archived))).EnsureSuccessStatusCode();

        (await InboxAsync(broker)).ShouldContain(n => n.TitleAr.Contains("اتقفل") && n.TitleAr.Contains(market.Project.Name));
        (await InboxAsync(stranger)).ShouldNotContain(n => n.TitleAr.Contains(market.Project.Name));
    }

    [Fact]
    public async Task Broker_ShouldOfferADeal_AndTheDeveloperAnswersWithinSevenDays()
    {
        var market = await OpenMarketAsync();
        var (broker, rival) = (await BrokerAsync(), await BrokerAsync());
        var lead = await RegisterAsync(broker, market, market.Unit.Id);

        (await rival.PostAsJsonAsync($"{Deals}/offers", new OfferDealRequest(lead.LeadId))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await market.Developer.PostAsJsonAsync($"{Deals}/offers", new OfferDealRequest(lead.LeadId))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        var deal = await OfferAsync(broker, lead.LeadId, "العميل عايز يعاين يوم الخميس");
        deal.Status.ShouldBe(DealStatus.NewLead);
        deal.DealValue.ShouldBe(market.Unit.Price);
        deal.ResponseDueAtUtc!.Value.ShouldBe(deal.CreatedAtUtc.AddDays(7), TimeSpan.FromSeconds(1));
        (await ErrorCodeAsync(await broker.PostAsJsonAsync($"{Deals}/offers", new OfferDealRequest(lead.LeadId)))).ShouldBe("DEAL_ALREADY_OPEN");
        (await InboxAsync(market.Developer)).ShouldContain(n => n.TitleAr.Contains(deal.DealReference) && n.DeepLink == $"/portal/crm/deals/{deal.Id}");
        (await market.Developer.GetFromJsonAsync<DealDetailDto>($"{Deals}/{deal.Id}"))!.Notes.ShouldHaveSingleItem().Content.ShouldContain("يعاين");
        (await rival.GetAsync($"{Deals}/{deal.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await ErrorCodeAsync(await market.Developer.PostAsJsonAsync($"{Leads}/{lead.LeadId}/convert", new ConvertLeadToDealRequest()))).ShouldBe("DEAL_ALREADY_OPEN");

        var accepted = await ReadAsync<DealSummaryDto>(await MoveAsync(market.Developer, deal.Id, DealStatus.Accepted));
        accepted.ResponseDueAtUtc.ShouldBeNull();
        var summary = (await broker.GetFromJsonAsync<LeadDetailDto>($"{Leads}/{lead.LeadId}"))!.Summary;
        summary.Status.ShouldBe(LeadStatus.Converted);
        summary.ConvertedDealId.ShouldBe(deal.Id);
        (await InboxAsync(broker, NotificationType.DealStatusChanged)).ShouldNotBeEmpty();
    }

    [Fact]
    public async Task RefusedOffer_ShouldLeaveTheClientWithTheirCompany()
    {
        var market = await OpenMarketAsync();
        var broker = await BrokerAsync();
        var lead = await RegisterAsync(broker, market, market.Unit.Id);
        var deal = await OfferAsync(broker, lead.LeadId);

        (await MoveAsync(market.Developer, deal.Id, DealStatus.Rejected)).EnsureSuccessStatusCode();

        var summary = (await broker.GetFromJsonAsync<LeadDetailDto>($"{Leads}/{lead.LeadId}"))!.Summary;
        summary.Status.ShouldBe(LeadStatus.Pending);
        summary.ProtectedUntilUtc.ShouldNotBeNull();
        (await OfferAsync(broker, lead.LeadId)).Id.ShouldNotBe(deal.Id);
    }

    [Fact]
    public async Task TwoOffersAtTheSameMoment_ShouldLeaveOneDeal()
    {
        var market = await OpenMarketAsync();
        var broker = await BrokerAsync();
        var lead = await RegisterAsync(broker, market, market.Unit.Id);

        var answers = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => broker.PostAsJsonAsync($"{Deals}/offers", new OfferDealRequest(lead.LeadId))));

        answers.Count(a => a.StatusCode == HttpStatusCode.Created).ShouldBe(1);
        answers.Count(a => a.StatusCode == HttpStatusCode.Conflict).ShouldBe(5);
    }

    [Fact]
    public async Task Offer_ShouldBeRefused_WhenTheUnitIsNoLongerAvailable()
    {
        var market = await OpenMarketAsync();
        var broker = await BrokerAsync();
        var lead = await RegisterAsync(broker, market, market.Unit.Id);
        await SetStatusAsync(market, UnitStatus.Sold);

        (await ErrorCodeAsync(await broker.PostAsJsonAsync($"{Deals}/offers", new OfferDealRequest(lead.LeadId)))).ShouldBe("UNIT_ALREADY_LOCKED");
    }

    [Fact]
    public async Task Developer_ShouldBeRemindedBeforeAndAtTheEndOfTheTime_ForClientsAndDeals()
    {
        var market = await OpenMarketAsync();
        var broker = await BrokerAsync();
        var lead = await RegisterAsync(broker, market, market.Unit.Id);
        lead.ResponseDueAtUtc!.Value.ShouldBe(lead.SubmittedAtUtc.AddHours(24), TimeSpan.FromSeconds(1));
        var deal = await OfferAsync(broker, lead.LeadId);
        await ChangeAsync(async db =>
        {
            await db.Leads.Where(l => l.Id == lead.LeadId).ExecuteUpdateAsync(set => set.SetProperty(l => l.RemindDeveloperAtUtc, DateTime.UtcNow.AddMinutes(-1)));
            await db.Deals.Where(d => d.Id == deal.Id).ExecuteUpdateAsync(set => set.SetProperty(d => d.RemindDeveloperAtUtc, DateTime.UtcNow.AddMinutes(-1)));
        });

        await RunRemindersAsync();
        await RunRemindersAsync();
        var early = await InboxAsync(market.Developer);
        early.Count(n => n.TitleAr.Contains("لسه مستني ردك")).ShouldBe(1);
        early.Count(n => n.TitleAr.Contains("لسه مستنية ردك")).ShouldBe(1);

        await ChangeAsync(async db =>
        {
            var past = DateTime.UtcNow.AddMinutes(-1);
            await db.Leads.Where(l => l.Id == lead.LeadId).ExecuteUpdateAsync(set => set.SetProperty(l => l.RemindDeveloperAtUtc, past).SetProperty(l => l.ResponseDueAtUtc, past));
            await db.Deals.Where(d => d.Id == deal.Id).ExecuteUpdateAsync(set => set.SetProperty(d => d.RemindDeveloperAtUtc, past).SetProperty(d => d.ResponseDueAtUtc, past));
        });
        await RunRemindersAsync();
        await RunRemindersAsync();
        (await InboxAsync(market.Developer)).Count(n => n.BodyAr.Contains("مهلة الرد خلصت")).ShouldBe(2);
    }

    [Fact]
    public async Task PuttingAClientUnderReview_ShouldCountAsAnAnswer()
    {
        var market = await OpenMarketAsync();
        var lead = await RegisterAsync(await BrokerAsync(), market, null);

        var reviewed = await ReadAsync<LeadSummaryDto>(await market.Developer.PostAsJsonAsync($"{Leads}/{lead.LeadId}/review", new ReviewLeadRequest(LeadReviewDecision.UnderReview)));

        reviewed.ResponseDueAtUtc.ShouldBeNull();
        (await market.Developer.PutAsJsonAsync("/api/v1/crm/client-rules", new ClientRulesDto(90, 48))).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task LostDeal_ShouldPutItsUnitBackOnSale_AndTellTheBrokers()
    {
        var market = await OpenMarketAsync();
        var (broker, waiting) = (await BrokerAsync(), await BrokerAsync());
        var deal = await OfferAsync(broker, (await RegisterAsync(broker, market, market.Unit.Id)).LeadId);
        await RegisterAsync(waiting, market, market.Unit.Id);
        (await MoveAsync(market.Developer, deal.Id, DealStatus.Reserved)).EnsureSuccessStatusCode();
        (await UnitAsync(market))!.Status.ShouldBe(UnitStatus.Reserved);

        (await MoveAsync(market.Developer, deal.Id, DealStatus.Lost)).EnsureSuccessStatusCode();

        (await UnitAsync(market))!.Status.ShouldBe(UnitStatus.Available);
        (await InboxAsync(waiting, NotificationType.UnitStatusChanged)).ShouldContain(n => n.BodyAr.Contains("متاحة"));
    }

    [Fact]
    public async Task LostDeal_ShouldNotFreeAUnitThatItNeverReserved()
    {
        var market = await OpenMarketAsync();
        var broker = await BrokerAsync();
        var deal = await OfferAsync(broker, (await RegisterAsync(broker, market, market.Unit.Id)).LeadId);
        await SetStatusAsync(market, UnitStatus.Reserved);

        (await MoveAsync(market.Developer, deal.Id, DealStatus.Lost)).EnsureSuccessStatusCode();

        (await UnitAsync(market))!.Status.ShouldBe(UnitStatus.Reserved);
    }

    [Fact]
    public async Task Unit_ShouldShowItsOwnTerms_AndTheCommissionOfTheReadersCompanyOnly()
    {
        var market = await OpenMarketAsync();
        var (partnerId, _, partner) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var other = await BrokerAsync();
        async Task<MarketplaceUnitDetail> SeeAsync(HttpClient broker) => (await broker.GetFromJsonAsync<MarketplaceUnitDetail>($"/api/v1/marketplace/units/{market.Unit.Id}"))!;
        var before = await SeeAsync(other);
        before.Summary.Commission.ShouldBeNull();
        before.ProjectInstallmentYears.ShouldBe(8);

        var plan = await ReadAsync<CommissionPlanDto>(await market.Developer.PostAsJsonAsync("/api/v1/commissions/plans", new CreateCommissionPlanRequest("Secret plan name")));
        foreach (var rule in new[]
        {
            new CreateCommissionRuleRequest("Everyone", CommissionRuleScope.GlobalDefault, RatePercent: 3m),
            new CreateCommissionRuleRequest("Partner", CommissionRuleScope.BrokerageCompany, BrokerageTenantId: partnerId, RatePercent: 5m)
        })
        {
            (await market.Developer.PostAsJsonAsync($"/api/v1/commissions/plans/{plan.Id}/rules", rule)).EnsureSuccessStatusCode();
        }

        var unit = (await UnitAsync(market))!;
        (await market.Developer.PutAsJsonAsync($"{Units}/{unit.Id}", new UpdateUnitRequest(
            unit.Code, unit.Type, unit.AreaSqm, unit.Bedrooms, unit.Bathrooms, unit.Floor, unit.View, unit.Finishing, 750_000m, null, unit.RowVersion, InstallmentYears: 5))).EnsureSuccessStatusCode();

        var seen = await SeeAsync(other);
        seen.ProjectInstallmentYears.ShouldBe(5);
        seen.Summary.DownPayment.ShouldBe(750_000m);
        seen.Summary.Commission.ShouldBe(new MarketplaceUnitCommission(3m, 150_000m, 0m));
        (await SeeAsync(partner)).Summary.Commission!.RatePercent.ShouldBe(5m);
        var list = await other.GetStringAsync($"/api/v1/marketplace/units?projectId={market.Project.Id}");
        list.ShouldContain("150000");
        list.ShouldNotContain("Secret plan name");
        (await other.GetStringAsync($"/api/v1/marketplace/units/{unit.Id}/share-card")).ShouldNotContain("ommission");
    }

    [Fact]
    public async Task Push_ShouldSpeakTheLanguageOfThePhone()
    {
        var market = await OpenMarketAsync();
        var (arabic, english) = (await BrokerAsync(), await BrokerAsync());
        var tag = Guid.NewGuid().ToString("N");
        async Task FollowOnPhoneAsync(HttpClient broker, string token, string? language)
        {
            (await broker.PostAsync($"/api/v1/marketplace/follows/{market.DeveloperId}", null)).EnsureSuccessStatusCode();
            (await broker.PostAsJsonAsync("/api/v1/notifications/devices", new RegisterPushDeviceRequest(PushPlatform.Android, token, token, "1.0.0", language))).EnsureSuccessStatusCode();
        }

        await FollowOnPhoneAsync(arabic, $"ExponentPushToken[ar-{tag}]", null);
        await FollowOnPhoneAsync(english, $"ExponentPushToken[en-{tag}]", "en");
        await SetStatusAsync(market, UnitStatus.Reserved);
        await Factory.DeliverOutboxAsync();

        var pushes = Factory.Pushes.Sent.Where(p => p.Token.Contains(tag) && p.Type == NotificationType.UnitStatusChanged).ToList();
        pushes.Single(p => p.Token.Contains("ar-")).Body.ShouldContain("محجوزة");
        pushes.Single(p => p.Token.Contains("en-")).Body.ShouldContain("Reserved");
    }
}

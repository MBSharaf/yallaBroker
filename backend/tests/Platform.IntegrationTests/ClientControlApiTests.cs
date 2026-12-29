using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Crm.Application;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Modules.Notifications.Application;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>Client protection, moving clients, answer time, follow-ups and unit holds, on real SQL Server.</summary>
public sealed class ClientControlApiTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    private const string Leads = "/api/v1/crm/leads";
    private const string Holds = "/api/v1/crm/unit-holds";

    private sealed record Market(Guid DeveloperId, HttpClient Developer, ProjectDto Project, UnitDto Unit);

    private async Task<Market> OpenMarketAsync()
    {
        var (developerId, _, developer) = await CreateApprovedCompanyAsync(CompanyType.Developer, "Control Dev");
        var (project, unit) = await PublishProjectAsync(developer, "Control Towers");
        return new Market(developerId, developer, project, unit);
    }

    private static Task<HttpResponseMessage> RegisterClientAsync(HttpClient broker, Market market, string phone, string name = "Mona Fathy")
        => broker.PostAsJsonAsync(Leads, new RegisterLeadRequest(market.DeveloperId, market.Project.Id, market.Unit.Id, name, phone));

    private static Task<HttpResponseMessage> ReviewAsync(HttpClient developer, Guid leadId, LeadReviewDecision decision)
        => developer.PostAsJsonAsync($"{Leads}/{leadId}/review", new ReviewLeadRequest(decision, "Not reachable"));

    private async Task ChangeAsync(Func<CrmDbContext, Task> change)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
        await change(scope.ServiceProvider.GetRequiredService<CrmDbContext>());
    }

    private async Task RunRemindersAsync()
    {
        await using (var scope = Factory.Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<CrmReminders>().SendDueAsync();
        }

        await Factory.DeliverOutboxAsync();
    }

    private static async Task<IReadOnlyList<NotificationDto>> InboxAsync(HttpClient client)
        => (await client.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<NotificationDto>>("/api/v1/notifications"))!.Items;

    [Fact]
    public async Task Client_ShouldBelongToTheFirstCompany_UntilTheDeveloperRefusesThem()
    {
        var market = await OpenMarketAsync();
        var (_, _, first) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "First Brokers");
        var (_, _, second) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "Second Brokers");

        var receipt = await ReadAsync<CilReceiptDto>(await RegisterClientAsync(first, market, "01012345678"));
        receipt.ProtectedUntilUtc!.Value.ShouldBe(receipt.SubmittedAtUtc.AddDays(90), TimeSpan.FromSeconds(1));

        // The same person, written another way.
        var refused = await RegisterClientAsync(second, market, "+20 101 234 5678");
        refused.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        var body = await refused.Content.ReadAsStringAsync();
        body.ShouldContain("CLIENT_ALREADY_PROTECTED");
        body.ShouldNotContain("First Brokers");
        (await ErrorCodeAsync(await RegisterClientAsync(first, market, "0020 1012345678"))).ShouldBe("CLIENT_ALREADY_IN_YOUR_COMPANY");

        (await ReviewAsync(market.Developer, receipt.LeadId, LeadReviewDecision.Reject)).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await RegisterClientAsync(second, market, "01012345678")).StatusCode.ShouldBe(HttpStatusCode.Created);

        // The developer cannot take back a client who has moved on to another company.
        (await ErrorCodeAsync(await ReviewAsync(market.Developer, receipt.LeadId, LeadReviewDecision.Accept))).ShouldBe("CLIENT_HELD_ON_PROJECT");
    }

    [Fact]
    public async Task TwoCompanies_RegisteringOneClientAtTheSameMoment_ShouldLeaveOneWinner()
    {
        var market = await OpenMarketAsync();
        var (_, _, first) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var (_, _, second) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);

        var answers = await Task.WhenAll(Enumerable.Range(0, 10).Select(i => RegisterClientAsync(i % 2 == 0 ? first : second, market, "01155667788")));

        answers.Count(a => a.StatusCode == HttpStatusCode.Created).ShouldBe(1);
        answers.Count(a => a.StatusCode == HttpStatusCode.Conflict).ShouldBe(9);
    }

    [Fact]
    public async Task Protection_ShouldFollowTheDevelopersRules_AndEndOnTime()
    {
        var market = await OpenMarketAsync();
        var (_, _, first) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var (_, _, second) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        (await market.Developer.PutAsJsonAsync("/api/v1/crm/client-rules", new ClientRulesDto(30, 4))).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await market.Developer.PutAsJsonAsync("/api/v1/crm/client-rules", new ClientRulesDto(0, 4))).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await first.PutAsJsonAsync("/api/v1/crm/client-rules", new ClientRulesDto(30, 4))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        var receipt = await ReadAsync<CilReceiptDto>(await RegisterClientAsync(first, market, "01233344455"));
        receipt.ProtectedUntilUtc!.Value.ShouldBe(receipt.SubmittedAtUtc.AddDays(30), TimeSpan.FromSeconds(1));
        receipt.ResponseDueAtUtc!.Value.ShouldBe(receipt.SubmittedAtUtc.AddHours(4), TimeSpan.FromSeconds(1));

        await ChangeAsync(db => db.ClientProtections.Where(p => p.LeadId == receipt.LeadId)
            .ExecuteUpdateAsync(set => set.SetProperty(p => p.EndsAtUtc, DateTime.UtcNow.AddMinutes(-1))));
        (await RegisterClientAsync(second, market, "01233344455")).StatusCode.ShouldBe(HttpStatusCode.Created);
    }

    [Fact]
    public async Task ClientWithADeal_ShouldStayProtected_UntilTheDealIsLost()
    {
        var market = await OpenMarketAsync();
        var (_, _, first) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var (_, _, second) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var receipt = await ReadAsync<CilReceiptDto>(await RegisterClientAsync(first, market, "01044455566"));
        var deal = await ReadAsync<DealDetailDto>(await market.Developer.PostAsJsonAsync($"{Leads}/{receipt.LeadId}/convert", new ConvertLeadToDealRequest()));

        (await RegisterClientAsync(second, market, "01044455566")).StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await market.Developer.PostAsJsonAsync($"/api/v1/crm/deals/{deal.Summary.Id}/status", new TransitionDealStatusRequest(DealStatus.Lost, "Changed plans"))).EnsureSuccessStatusCode();
        (await RegisterClientAsync(second, market, "01044455566")).StatusCode.ShouldBe(HttpStatusCode.Created);
    }

    [Fact]
    public async Task ClientsOfAnEmployeeWhoLeft_ShouldMoveToAColleague()
    {
        var market = await OpenMarketAsync();
        var (_, _, owner) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var (leaverId, leaver) = await AddEmployeeAsync(owner, "Broker", "Samir Leaver");
        var (heirId, heir) = await AddEmployeeAsync(owner, "Broker", "Hana Heir");
        var receipt = await ReadAsync<CilReceiptDto>(await RegisterClientAsync(leaver, market, "01099900011"));
        (await heir.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<LeadSummaryDto>>(Leads))!.Items.ShouldBeEmpty();

        var move = new MoveClientsRequest(leaverId, heirId);
        (await leaver.PostAsJsonAsync("/api/v1/crm/clients/move", move)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await ReadAsync<MoveClientsResult>(await owner.PostAsJsonAsync("/api/v1/crm/clients/move", move))).Clients.ShouldBe(1);

        (await heir.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<LeadSummaryDto>>(Leads))!.Items.Single().Id.ShouldBe(receipt.LeadId);
        (await leaver.GetAsync($"{Leads}/{receipt.LeadId}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        await Factory.DeliverOutboxAsync();
        (await InboxAsync(heir)).ShouldContain(n => n.TitleAr.Contains("اتنقل ليك عميل واحد"));

        // Another company cannot move them, even when it knows the ids.
        var (_, _, stranger) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        (await stranger.PostAsJsonAsync("/api/v1/crm/clients/move", new MoveClientsRequest(heirId, leaverId))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Reminders_ShouldReachTheDeveloperAndTheEmployeeOnce()
    {
        var market = await OpenMarketAsync();
        var (_, _, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var receipt = await ReadAsync<CilReceiptDto>(await RegisterClientAsync(broker, market, "01511122233"));
        var followUp = await ReadAsync<FollowUpDto>(await broker.PostAsJsonAsync($"{Leads}/{receipt.LeadId}/follow-ups", new PlanFollowUpRequest("Call about the visit", DateTime.UtcNow.AddMinutes(-5))));
        await ChangeAsync(db => db.Leads.Where(l => l.Id == receipt.LeadId)
            .ExecuteUpdateAsync(set => set.SetProperty(l => l.RemindDeveloperAtUtc, DateTime.UtcNow.AddMinutes(-1))));

        await RunRemindersAsync();
        await RunRemindersAsync();

        (await InboxAsync(market.Developer)).Count(n => n.TitleAr.Contains("لسه مستني ردك")).ShouldBe(1);
        (await InboxAsync(broker)).Count(n => n.BodyAr == "Call about the visit").ShouldBe(1);

        // The developer sees neither the reminder in the client nor in its own list.
        (await market.Developer.GetFromJsonAsync<List<FollowUpDto>>($"/api/v1/crm/follow-ups?leadId={receipt.LeadId}"))!.ShouldBeEmpty();
        (await market.Developer.PostAsync($"/api/v1/crm/follow-ups/{followUp.Id}/done", null)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await broker.PostAsync($"/api/v1/crm/follow-ups/{followUp.Id}/done", null)).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await broker.GetFromJsonAsync<List<FollowUpDto>>("/api/v1/crm/follow-ups"))!.ShouldBeEmpty();
    }

    [Fact]
    public async Task UnitHold_ShouldKeepTheUnit_AndGiveItBackWhenItEnds()
    {
        var market = await OpenMarketAsync();
        var (_, _, first) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var (_, _, second) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var hold = await ReadAsync<UnitHoldDto>(await first.PostAsJsonAsync(Holds, new RequestUnitHoldRequest(market.Unit.Id, 24, null, "Client visits tomorrow")));
        (await ErrorCodeAsync(await first.PostAsJsonAsync(Holds, new RequestUnitHoldRequest(market.Unit.Id, 24)))).ShouldBe("UNIT_HOLD_ALREADY_OPEN");
        var rival = await ReadAsync<UnitHoldDto>(await second.PostAsJsonAsync(Holds, new RequestUnitHoldRequest(market.Unit.Id, 48)));
        (await first.PostAsJsonAsync($"{Holds}/{hold.Id}/decision", new DecideUnitHoldRequest(true))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        (await ReadAsync<UnitHoldDto>(await market.Developer.PostAsJsonAsync($"{Holds}/{hold.Id}/decision", new DecideUnitHoldRequest(true)))).Status.ShouldBe(UnitHoldStatus.Active);
        (await UnitStatusAsync(market)).ShouldBe(UnitStatus.Reserved);
        (await ErrorCodeAsync(await market.Developer.PostAsJsonAsync($"{Holds}/{rival.Id}/decision", new DecideUnitHoldRequest(true)))).ShouldBe("UNIT_ALREADY_LOCKED");
        (await second.GetFromJsonAsync<List<UnitHoldDto>>(Holds))!.ShouldAllBe(h => h.Id == rival.Id);
        (await second.PostAsync($"{Holds}/{hold.Id}/release", null)).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        await ChangeAsync(db => db.UnitHolds.Where(h => h.Id == hold.Id).ExecuteUpdateAsync(set => set.SetProperty(h => h.EndsAtUtc, DateTime.UtcNow.AddMinutes(-1))));
        await RunRemindersAsync();
        (await UnitStatusAsync(market)).ShouldBe(UnitStatus.Available);
        (await InboxAsync(first)).ShouldContain(n => n.TitleAr.Contains("خلص"));

        // A brokerage that gives up its hold puts the unit back on sale too.
        (await market.Developer.PostAsJsonAsync($"{Holds}/{rival.Id}/decision", new DecideUnitHoldRequest(true))).EnsureSuccessStatusCode();
        (await second.PostAsync($"{Holds}/{rival.Id}/release", null)).EnsureSuccessStatusCode();
        (await UnitStatusAsync(market)).ShouldBe(UnitStatus.Available);
    }

    [Fact]
    public async Task HeldUnit_ShouldGoToTheDealOfTheSameCompanyOnly()
    {
        var market = await OpenMarketAsync();
        var (firstId, _, first) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var (secondId, _, _) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var hold = await ReadAsync<UnitHoldDto>(await first.PostAsJsonAsync(Holds, new RequestUnitHoldRequest(market.Unit.Id, 24)));
        (await market.Developer.PostAsJsonAsync($"{Holds}/{hold.Id}/decision", new DecideUnitHoldRequest(true))).EnsureSuccessStatusCode();
        CreateDealRequest For(Guid brokerage) => new(market.Project.Id, market.Unit.Id, brokerage, null, "Buyer", "01000011122", 5_000_000m, "EGP", DealStatus.Reserved);

        (await ErrorCodeAsync(await market.Developer.PostAsJsonAsync("/api/v1/crm/deals", For(secondId)))).ShouldBe("UNIT_ALREADY_LOCKED");
        (await market.Developer.PostAsJsonAsync("/api/v1/crm/deals", For(firstId))).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await first.GetFromJsonAsync<List<UnitHoldDto>>(Holds))!.Single().Status.ShouldBe(UnitHoldStatus.TurnedIntoDeal);
        (await UnitStatusAsync(market)).ShouldBe(UnitStatus.Reserved);
    }

    private static async Task<UnitStatus> UnitStatusAsync(Market market)
        => (await market.Developer.GetFromJsonAsync<UnitDto>($"/api/v1/developer/units/{market.Unit.Id}"))!.Status;
}

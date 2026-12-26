using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Billing.Application;
using Platform.Modules.Billing.Persistence;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Commissions.Application;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Teams.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.IntegrationTests;

/// <summary>Features that only some plans hold, and the warnings before a plan runs out.</summary>
public sealed partial class BillingAndPaymobApiTests
{
    private const string Locked = "PLAN_FEATURE_LOCKED";
    private const string Partners = "/api/v1/developer/vip-partners";

    [Fact]
    public async Task StarterDeveloper_IsRefusedTheGrowthFeatures_UntilItUpgrades()
    {
        var (brokerageId, _) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        var (_, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        await BuyAsync(developer, new CreatePaymobCheckoutRequest("DEV_STARTER"));
        var project = await CreateProjectAsync(developer);
        (await LockedFeaturesAsync(developer)).ShouldBe([PlanFeatures.Commissions, PlanFeatures.VipPartners, PlanFeatures.Reports], ignoreOrder: true);

        Func<Task<HttpResponseMessage>>[] growthOnly =
        [
            () => developer.GetAsync("/api/v1/commissions/summary"),
            () => developer.GetAsync("/api/v1/commissions/records"),
            () => developer.PostAsJsonAsync("/api/v1/commissions/plans", new CreateCommissionPlanRequest("Plan")),
            () => developer.GetAsync("/api/v1/reports/developer"),
            () => developer.GetAsync("/api/v1/reports/export"),
            () => developer.GetAsync($"{Partners}/search?name=Nile"),
            () => developer.PostAsJsonAsync(Partners, new AddVipPartnerRequest(brokerageId)),
            () => developer.PatchAsJsonAsync($"{Projects}/{project.Id}/visibility", new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly))
        ];
        foreach (var call in growthOnly)
        {
            (await ErrorCodeAsync(await call())).ShouldBe(Locked);
        }

        // What the plan does include keeps working, and so does ending an access that was given before.
        (await developer.PatchAsJsonAsync($"{Projects}/{project.Id}/visibility", new SetVisibilityRequest(VisibilityMode.SummaryOnly))).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await developer.GetAsync(Partners)).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await developer.DeleteAsync($"{Partners}/{brokerageId}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        await BuyAsync(developer, new CreatePaymobCheckoutRequest("DEV_GROWTH"));
        (await LockedFeaturesAsync(developer)).ShouldBeEmpty();
        foreach (var call in growthOnly)
        {
            var response = await call();
            response.IsSuccessStatusCode.ShouldBeTrue(await response.Content.ReadAsStringAsync());
        }
    }

    [Fact]
    public async Task Brokerage_GetsReportsWithPro_AndItsOwnPermissionsWithBusiness()
    {
        var (_, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        Task<HttpResponseMessage> ReportAsync() => broker.GetAsync("/api/v1/reports/brokerage");
        Task<HttpResponseMessage> TeamAsync() => broker.GetAsync("/api/v1/brokerage/team-activity");
        Task<HttpResponseMessage> NewRoleAsync() => broker.PostAsJsonAsync("/api/v1/team/roles", new CreateRoleRequest($"Role {NewTag()}", "Custom", [P.Team.View]));
        async Task<bool> HomeShowsTeamAsync()
            => (await broker.GetFromJsonAsync<Platform.Modules.Brokerage.Application.BrokerageOverviewDto>("/api/v1/brokerage/overview"))!.TeamSummary is not null;

        (await ErrorCodeAsync(await ReportAsync())).ShouldBe(Locked);
        (await ErrorCodeAsync(await TeamAsync())).ShouldBe(Locked);
        (await ErrorCodeAsync(await NewRoleAsync())).ShouldBe(Locked);
        (await HomeShowsTeamAsync()).ShouldBeFalse();
        // A brokerage always sees the commissions that developers owe it.
        (await broker.GetAsync("/api/v1/commissions/summary")).StatusCode.ShouldBe(HttpStatusCode.OK);

        await BuyAsync(broker, new CreatePaymobCheckoutRequest("BRK_PRO"));
        (await ReportAsync()).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await TeamAsync()).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await HomeShowsTeamAsync()).ShouldBeTrue();
        (await ErrorCodeAsync(await NewRoleAsync())).ShouldBe(Locked);

        await BuyAsync(broker, new CreatePaymobCheckoutRequest("BRK_BUSINESS"));
        (await NewRoleAsync()).StatusCode.ShouldBe(HttpStatusCode.Created);
    }

    [Fact]
    public async Task PlanAlerts_WarnAtEachStep_AndOnlyOnce()
    {
        var (companyId, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        await BuyAsync(developer, new CreatePaymobCheckoutRequest("DEV_STARTER"));
        await SendPlanAlertsAsync();
        (await AlertTitlesAsync(developer)).ShouldBeEmpty();

        await CreateProjectAsync(developer);
        await CreateProjectAsync(developer);
        await SendPlanAlertsAsync();
        await SendPlanAlertsAsync();
        (await AlertTitlesAsync(developer)).ShouldBe(["وصلت لحد المشروعات في باقتك"]);

        await SetPlanEndAsync(companyId, TimeSpan.FromDays(6.5));
        await SendPlanAlertsAsync();
        await SendPlanAlertsAsync();
        (await AlertTitlesAsync(developer)).Count(title => title == "باقتك هتخلص بعد 7 أيام").ShouldBe(1);

        // Two servers at the same moment must not both send.
        await SetPlanEndAsync(companyId, TimeSpan.FromHours(20));
        await Task.WhenAll(SendPlanAlertsAsync(), SendPlanAlertsAsync());
        (await AlertTitlesAsync(developer)).Count(title => title == "باقتك هتخلص بعد يوم").ShouldBe(1);
        (await AlertTitlesAsync(developer)).Count.ShouldBe(3);
    }

    private async Task SendPlanAlertsAsync()
    {
        await using var scope = factory.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<IPlanAlertService>().SendDueAsync();
    }

    private async Task SetPlanEndAsync(Guid companyId, TimeSpan fromNow)
    {
        await using var scope = SystemScope();
        var end = DateTime.UtcNow + fromNow;
        await scope.ServiceProvider.GetRequiredService<BillingDbContext>().TenantSubscriptions
            .Where(s => s.TenantId == companyId)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.CurrentPeriodEndUtc, end));
    }

    private async Task<List<string>> AlertTitlesAsync(HttpClient client)
    {
        await factory.DeliverOutboxAsync();
        return (await client.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<NotificationDto>>("/api/v1/notifications"))!.Items
            .Where(n => n.DeepLink == "/portal/billing").Select(n => n.TitleAr).ToList();
    }

    private static async Task<IReadOnlyList<string>> LockedFeaturesAsync(HttpClient client)
        => (await client.GetFromJsonAsync<MyPermissionsResponse>("/api/v1/team/my-permissions"))!.LockedFeatures;
}

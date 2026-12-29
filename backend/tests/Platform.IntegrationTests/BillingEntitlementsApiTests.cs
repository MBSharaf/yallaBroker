using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Platform.Modules.Billing.Application;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Marketplace.Application;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Modules.Teams.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>What a company gets for its money, and what it loses when the money stops.</summary>
public sealed partial class BillingAndPaymobApiTests
{
    private const string Checkout = "/api/v1/billing/paymob/checkout";
    private const string Projects = "/api/v1/developer/projects";
    private const string Invitations = "/api/v1/team/invitations";

    [Fact]
    public async Task EndedSubscription_ShouldLoseVip()
    {
        var (companyId, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        await BuyAsync(broker, new CreatePaymobCheckoutRequest("BRK_VIP"));
        (await IsVipAsync(companyId)).ShouldBeTrue();

        await RunMaintenanceAsync(TimeSpan.FromDays(20));
        (await IsVipAsync(companyId)).ShouldBeTrue();

        await RunMaintenanceAsync(TimeSpan.FromDays(32));
        (await IsVipAsync(companyId)).ShouldBeFalse();
        (await SubscriptionAsync(broker)).Status.ShouldBe(SubscriptionStatus.Expired);
    }

    [Fact]
    public async Task SandboxPayments_OfTwoCompaniesInTheSameMinute_AreBothConfirmed()
    {
        for (var i = 0; i < 2; i++)
        {
            var (_, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
            var checkout = await StartCheckoutAsync(broker, new CreatePaymobCheckoutRequest("BRK_PRO"));
            var response = await broker.PostAsync($"/api/v1/billing/paymob/sandbox-complete/{checkout.TransactionId}", null);
            (await response.Content.ReadFromJsonAsync<PaymobWebhookProcessResult>())!.Status.ShouldBe("Succeeded");
            (await SubscriptionAsync(broker)).Status.ShouldBe(SubscriptionStatus.Active);
        }
    }

    [Fact]
    public async Task RefundedPayment_ShouldEndThePlan_AndAReplayedSuccessMustNotReviveIt()
    {
        var (companyId, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        var payment = await BuyAsync(broker, new CreatePaymobCheckoutRequest("BRK_VIP"));

        (await SendWebhookAsync(payment, refunded: true, refundedCents: 100)).Status.ShouldBe("PartiallyRefunded");
        (await IsVipAsync(companyId)).ShouldBeTrue();

        (await SendWebhookAsync(payment, refunded: true, refundedCents: payment.AmountCents)).Status.ShouldBe("Refunded");
        (await IsVipAsync(companyId)).ShouldBeFalse();
        (await SubscriptionAsync(broker)).Status.ShouldBe(SubscriptionStatus.Expired);

        (await SendWebhookAsync(payment)).DuplicateIgnored.ShouldBeTrue();
        (await IsVipAsync(companyId)).ShouldBeFalse();
    }

    [Fact]
    public async Task LaunchBoost_ShouldCreateOneCampaign_AndARefundShouldEndIt()
    {
        var (_, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        var (_, otherDeveloper) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        var project = await CreateProjectAsync(developer);

        (await ErrorCodeAsync(await developer.PostAsJsonAsync(Checkout, new CreatePaymobCheckoutRequest("BOOST_WEEKLY")))).ShouldBe("BOOST_PROJECT_REQUIRED");
        var boost = new CreatePaymobCheckoutRequest("BOOST_WEEKLY", TargetProjectId: project.Id);
        (await ErrorCodeAsync(await developer.PostAsJsonAsync(Checkout, boost))).ShouldBe("BOOST_PROJECT_INELIGIBLE");

        (await developer.PostAsJsonAsync($"{Projects}/{project.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published))).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await ErrorCodeAsync(await otherDeveloper.PostAsJsonAsync(Checkout, boost))).ShouldBe("BOOST_PROJECT_INELIGIBLE");

        var payment = await BuyAsync(developer, boost);
        await SendWebhookAsync(payment);
        await RunMaintenanceAsync(TimeSpan.Zero);

        var campaign = (await CampaignsAsync(payment.TransactionId)).ShouldHaveSingleItem();
        campaign.TargetId.ShouldBe(project.Id);
        campaign.Status.ShouldBe(SponsoredCampaignStatus.Active);
        campaign.IncludedPushes.ShouldBe(1);
        (campaign.EndsAtUtc - campaign.StartsAtUtc).ShouldBe(TimeSpan.FromDays(7));

        var mine = (await developer.GetFromJsonAsync<List<DeveloperCampaignDto>>("/api/v1/developer/campaigns"))!.ShouldHaveSingleItem();
        mine.ProjectId.ShouldBe(project.Id);
        mine.PaymentTransactionId.ShouldBe(payment.TransactionId);
        (await otherDeveloper.GetFromJsonAsync<List<DeveloperCampaignDto>>("/api/v1/developer/campaigns"))!.ShouldBeEmpty();

        await SendWebhookAsync(payment, refunded: true, refundedCents: payment.AmountCents);
        (await CampaignsAsync(payment.TransactionId)).ShouldHaveSingleItem().Status.ShouldBe(SponsoredCampaignStatus.Ended);
    }

    [Fact]
    public async Task AdminBilling_ShouldListSubscriptionsWithTheirCompany_AndCountTheMoney()
    {
        var tag = NewTag();
        var (companyId, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", tag);
        await factory.EnsurePlatformAdminAsync("billing-viewer@platform.eg", StrongPass, "Super Admin");
        var admin = await LoginAsync("billing-viewer@platform.eg", tag);
        var before = (await admin.GetFromJsonAsync<AdminBillingSummaryDto>("/api/v1/admin/billing/summary"))!;

        var payment = await BuyAsync(broker, new CreatePaymobCheckoutRequest("BRK_PRO"));

        var after = (await admin.GetFromJsonAsync<AdminBillingSummaryDto>("/api/v1/admin/billing/summary"))!;
        after.ActiveSubscriptions.ShouldBe(before.ActiveSubscriptions + 1);
        (Egypt(after) - Egypt(before)).ShouldBe(payment.AmountCents / 100m);
        var list = (await admin.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<AdminSubscriptionDto>>("/api/v1/admin/billing/subscriptions?pageSize=100"))!;
        var row = list.Items.Single(s => s.CompanyId == companyId);
        row.PlanCode.ShouldBe("BRK_PRO");
        row.CompanyName.ShouldNotBeNullOrEmpty();
        (await broker.GetAsync("/api/v1/admin/billing/summary")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        static decimal Egypt(AdminBillingSummaryDto summary) => summary.Revenue.Where(r => r.CurrencyCode == "EGP").Sum(r => r.Amount);
    }

    [Fact]
    public async Task ProjectLimit_ShouldFollowThePlan()
    {
        var (companyId, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        // After the free month the limits of the starter plan apply.
        await SetApprovedAsync(companyId, TrialOverAgo(days: 1));
        await CreateProjectAsync(developer);
        await CreateProjectAsync(developer);
        (await ErrorCodeAsync(await PostProjectAsync(developer))).ShouldBe("PROJECT_LIMIT_REACHED");

        await BuyAsync(developer, new CreatePaymobCheckoutRequest("DEV_GROWTH"));
        await CreateProjectAsync(developer);
    }

    [Fact]
    public async Task SeatLimit_ShouldCountInvitations_AndGrowWithAPaidSeat()
    {
        var (_, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        var roleId = await AgentRoleIdAsync(broker);
        for (var seat = 2; seat <= 5; seat++)
        {
            (await InviteAsync(broker, roleId)).StatusCode.ShouldBe(HttpStatusCode.Created);
        }

        (await ErrorCodeAsync(await InviteAsync(broker, roleId))).ShouldBe("SEAT_LIMIT_REACHED");

        await BuyAsync(broker, new CreatePaymobCheckoutRequest("ADDON_SEAT_BRK"));
        (await InviteAsync(broker, roleId)).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await ErrorCodeAsync(await InviteAsync(broker, roleId))).ShouldBe("SEAT_LIMIT_REACHED");
    }

    [Fact]
    public async Task AiMessages_ShouldStopAtTheAllowance_ThenUsePurchasedCredits()
    {
        var (companyId, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        (await ConsumeAiMessageAsync(companyId)).ShouldBeTrue();
        var shown = (await developer.GetFromJsonAsync<CompanyUsageDto>("/api/v1/billing/usage"))!;
        shown.AiMessagesUsedThisMonth.ShouldBe(1);
        shown.HasPaidPlan.ShouldBeFalse();
        shown.MonthlyAiMessages!.Value.ShouldBeGreaterThan(3);
        await UseUpAllowanceExceptAsync(companyId, remaining: 3);

        var results = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => ConsumeAiMessageAsync(companyId)));
        results.Count(allowed => allowed).ShouldBe(3);

        await BuyAsync(developer, new CreatePaymobCheckoutRequest("ADDON_AI_5K"));
        (await ConsumeAiMessageAsync(companyId)).ShouldBeTrue();
        await using var scope = SystemScope();
        var usage = await scope.ServiceProvider.GetRequiredService<BillingDbContext>().TenantAiUsages.AsNoTracking().SingleAsync(u => u.TenantId == companyId);
        usage.PurchasedBalance.ShouldBe(4_999);
    }

    [Fact]
    public async Task DeveloperWhosePlanEnded_KeepsItForThreeDays_ThenStopsUntilItPays()
    {
        var (companyId, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        await BuyAsync(developer, new CreatePaymobCheckoutRequest("DEV_GROWTH"));
        var onSale = await CreateProjectAsync(developer);
        var draft = await CreateProjectAsync(developer);
        (await SetProjectStatusAsync(developer, onSale.Id, ProjectStatus.Published)).StatusCode.ShouldBe(HttpStatusCode.OK);
        var unit = (await (await PostUnitAsync(developer, onSale.Id)).Content.ReadFromJsonAsync<UnitDto>())!;
        var roleId = await AgentRoleIdAsync(developer);
        var email = $"late.{NewTag()}@billing-test.io";
        (await InviteAsync(developer, roleId, email)).StatusCode.ShouldBe(HttpStatusCode.Created);
        await factory.DeliverOutboxAsync();
        var token = factory.Emails.TokenFor(email, "accept-invitation");
        await BuyAsync(developer, new CreatePaymobCheckoutRequest("ADDON_AI_5K"));

        await EndPlanAsync(companyId, daysAgo: 2);
        var grace = await UsageAsync(developer);
        (grace.IsStopped, grace.HasPaidPlan, grace.PlanCode, grace.MaxProjects).ShouldBe((false, false, "DEV_GROWTH", 6));
        grace.WorksUntilUtc!.Value.ShouldBe(DateTime.UtcNow.AddDays(1), TimeSpan.FromMinutes(5));
        await CreateProjectAsync(developer);
        (await ConsumeAiMessageAsync(companyId)).ShouldBeTrue();

        await EndPlanAsync(companyId, daysAgo: 4);
        (await UsageAsync(developer)).IsStopped.ShouldBeTrue();
        (await ErrorCodeAsync(await PostProjectAsync(developer))).ShouldBe("PLAN_REQUIRED");
        (await ErrorCodeAsync(await SetProjectStatusAsync(developer, draft.Id, ProjectStatus.Published))).ShouldBe("PLAN_REQUIRED");
        (await ErrorCodeAsync(await PostUnitAsync(developer, onSale.Id))).ShouldBe("PLAN_REQUIRED");
        (await ErrorCodeAsync(await UploadSheetAsync(developer, onSale.Id))).ShouldBe("PLAN_REQUIRED");
        (await ErrorCodeAsync(await developer.PostAsJsonAsync("/api/v1/developer/posts", new SavePostRequest("News", "Text", PostType.NewProject)))).ShouldBe("PLAN_REQUIRED");
        (await ErrorCodeAsync(await developer.PostAsJsonAsync("/api/v1/developer/offers", new SaveOfferRequest(onSale.Id, null, "Offer", "Text", 5m, null, null, DateTime.UtcNow)))).ShouldBe("PLAN_REQUIRED");
        (await ErrorCodeAsync(await InviteAsync(developer, roleId))).ShouldBe("PLAN_REQUIRED");
        (await ErrorCodeAsync(await factory.CreateClient().PostAsJsonAsync($"{Invitations}/accept", new AcceptInvitationRequest(token, StrongPass, "Late", "+201009998877")))).ShouldBe("PLAN_REQUIRED");
        (await ErrorCodeAsync(await developer.PostAsJsonAsync(Checkout, new CreatePaymobCheckoutRequest("ADDON_SEAT_DEV")))).ShouldBe("PLAN_REQUIRED");
        (await ConsumeAiMessageAsync(companyId)).ShouldBeFalse();

        // What brokers already see stays correct: the developer can still read, change prices, and take a project off sale.
        (await developer.GetAsync(Projects)).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await developer.PatchAsJsonAsync($"/api/v1/developer/units/{unit.Id}/price", new SetPriceRequest(unit.Price + 1m, unit.RowVersion))).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await SetProjectStatusAsync(developer, onSale.Id, ProjectStatus.Draft)).StatusCode.ShouldBe(HttpStatusCode.OK);

        await BuyAsync(developer, new CreatePaymobCheckoutRequest("DEV_GROWTH"));
        await CreateProjectAsync(developer);
        (await ConsumeAiMessageAsync(companyId)).ShouldBeTrue();
        (await UsageAsync(developer)).PurchasedAiMessages.ShouldBe(5_000);
    }

    [Fact]
    public async Task DeveloperThatNeverPaid_GetsAFreeMonthThenThreeDays_AndAnAdminCanStartIt()
    {
        var (companyId, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        var trial = await UsageAsync(developer);
        (trial.State, trial.PlanCode, trial.MaxProjects).ShouldBe((CompanyPlanState.Trial, "DEV_ENTERPRISE", null));
        trial.WorksUntilUtc.ShouldBe(trial.TrialStartedAtUtc!.Value.AddMonths(1));
        await CreateProjectAsync(developer);

        await SetApprovedAsync(companyId, TrialOverAgo(days: 1));
        (await UsageAsync(developer)).State.ShouldBe(CompanyPlanState.Grace);

        await SetApprovedAsync(companyId, TrialOverAgo(days: 4));
        (await ErrorCodeAsync(await PostProjectAsync(developer))).ShouldBe("PLAN_REQUIRED");

        var admin = await LoginAsync(AdminEmail, NewTag(), AdminPass);
        (await admin.PostAsJsonAsync($"/api/v1/admin/billing/companies/{companyId}/plan", new GrantPlanRequest("DEV_STARTER", 1, "Paid by bank"))).StatusCode.ShouldBe(HttpStatusCode.OK);
        await CreateProjectAsync(developer);
    }

    [Fact]
    public async Task AdminUsageTable_ShouldShowWhatEachCompanyUsed_ByMonth()
    {
        var (developerId, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        await BuyAsync(developer, new CreatePaymobCheckoutRequest("DEV_STARTER"));
        await CreateProjectAsync(developer);
        var deleted = await CreateProjectAsync(developer);
        (await developer.DeleteAsync($"{Projects}/{deleted.Id}")).IsSuccessStatusCode.ShouldBeTrue();
        (await InviteAsync(developer, await AgentRoleIdAsync(developer))).StatusCode.ShouldBe(HttpStatusCode.Created);

        // Messages of the plan and purchased ones count together, also when they come at the same moment.
        (await ConsumeAiMessageAsync(developerId)).ShouldBeTrue();
        await UseUpAllowanceExceptAsync(developerId, remaining: 1);
        await BuyAsync(developer, new CreatePaymobCheckoutRequest("ADDON_AI_5K"));
        (await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => ConsumeAiMessageAsync(developerId)))).ShouldAllBe(allowed => allowed);
        var (stoppedId, _) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        await SetApprovedAsync(stoppedId, TrialOverAgo(days: 4));
        var (brokerageId, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "SA", NewTag());

        var admin = await LoginAsync(AdminEmail, NewTag(), AdminPass);
        var row = await UsageRowAsync(admin, developerId);
        (row.PlanCode, row.State, row.MonthlyAmount, row.CurrencyCode).ShouldBe(("DEV_STARTER", CompanyPlanState.Paid, 11_400m, "EGP"));
        (row.UsedSeats, row.MaxSeats, row.AddedSeats).ShouldBe((2, 10, 1));
        (row.UsedProjects, row.MaxProjects, row.AddedProjects).ShouldBe((1, 2, 2));
        (row.AiMessages, row.MonthlyAiMessages, row.PurchasedAiMessages).ShouldBe((6, 5_000, 4_996));
        row.EndsAtUtc.ShouldBe((await SubscriptionAsync(developer)).CurrentPeriodEndUtc);
        row.StartsAtUtc.ShouldBe((await SubscriptionAsync(developer)).CurrentPeriodStartUtc);
        row.LastPaidAtUtc.ShouldNotBeNull();

        var lastMonth = DateTime.UtcNow.AddMonths(-1).ToString("yyyy-MM-01", CultureInfo.InvariantCulture);
        var before = await UsageRowAsync(admin, developerId, $"&month={lastMonth}");
        (before.AiMessages, before.AddedProjects, before.AddedSeats, before.UsedProjects).ShouldBe((0, 0, 0, 1));

        (await UsageRowAsync(admin, stoppedId, "&state=3")).State.ShouldBe(CompanyPlanState.Stopped);
        var free = await UsageRowAsync(admin, brokerageId, "&type=2&state=4");
        (free.PlanCode, free.UsedSeats, free.MaxSeats, free.MaxProjects).ShouldBe(("BRK_FREE", 1, 3, null));

        var company = (await admin.GetFromJsonAsync<AdminCompanyBillingDto>($"/api/v1/admin/billing/companies/{developerId}"))!;
        (company.Usage.UsedSeats, company.Usage.UsedProjects).ShouldBe((2, 1));
        company.AiMonths.ShouldHaveSingleItem().Messages.ShouldBe(6);

        var file = await admin.GetAsync("/api/v1/admin/billing/companies/export?lang=ar");
        file.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await file.Content.ReadAsByteArrayAsync()).Take(2).ShouldBe("PK"u8.ToArray());
        (await broker.GetAsync("/api/v1/admin/billing/companies")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await broker.GetAsync("/api/v1/admin/billing/companies/export")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Notices_ShouldWarnTheOwnerBeforeThePlanEnds_AtTheLimits_AndWhenItStops_OnceEach()
    {
        var (companyId, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        await BuyAsync(developer, new CreatePaymobCheckoutRequest("DEV_STARTER"));
        await CreateProjectAsync(developer);
        await CreateProjectAsync(developer);
        (await ConsumeAiMessageAsync(companyId)).ShouldBeTrue();
        await UseUpAllowanceExceptAsync(companyId, remaining: 900);

        // A month is still left: only the limits speak. 2 of 2 projects, and 82% of the messages.
        (await NoticesAsync(developer)).ShouldBe(
            ["You are close to the limit of assistant messages of this month", "You reached the limit of projects"], ignoreOrder: true);

        await EndPlanAsync(companyId, daysAgo: -2);
        var soon = await NoticesAsync(developer);
        soon.ShouldContain("Your plan ends soon");
        // A new paid period starts the limit notices again, so only the ending one is counted here.
        soon.Count(t => t == "Your plan ends soon").ShouldBe(1);

        await EndPlanAsync(companyId, daysAgo: 1);
        (await NoticesAsync(developer)).ShouldContain("Pay for a plan to keep working");
        await EndPlanAsync(companyId, daysAgo: 4);
        (await NoticesAsync(developer)).ShouldContain("Your account is paused");

        var before = (await NoticesAsync(developer)).Count;
        (await NoticesAsync(developer)).Count.ShouldBe(before);
        var page = (await developer.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications?pageSize=50"))!;
        page.Items.Single(n => n.TitleEn == "Your account is paused").DeepLink.ShouldBe("/portal/billing");
    }

    [Fact]
    public async Task BrokerageWithoutAPaidPlan_KeepsItsFreePlan()
    {
        var (companyId, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        await BuyAsync(broker, new CreatePaymobCheckoutRequest("BRK_PRO"));
        await EndPlanAsync(companyId, daysAgo: 30);

        var usage = await UsageAsync(broker);
        (usage.PlanCode, usage.IsStopped, usage.WorksUntilUtc).ShouldBe(("BRK_FREE", false, null));
        (await InviteAsync(broker, await AgentRoleIdAsync(broker))).StatusCode.ShouldBe(HttpStatusCode.Created);
    }

    [Fact]
    public async Task Checkout_ShouldRefuseEmployeesWithoutThePermission_AndMoreThanAYear()
    {
        var (_, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        (await ErrorCodeAsync(await broker.PostAsJsonAsync(Checkout, new CreatePaymobCheckoutRequest("BRK_VIP", 13)))).ShouldBe("BILLING_QUANTITY_NOT_ALLOWED");

        var email = $"agent.{NewTag()}@billing-test.io";
        (await InviteAsync(broker, await AgentRoleIdAsync(broker), email)).StatusCode.ShouldBe(HttpStatusCode.Created);
        await factory.DeliverOutboxAsync();
        var token = factory.Emails.TokenFor(email, "accept-invitation");
        (await factory.CreateClient().PostAsJsonAsync($"{Invitations}/accept", new AcceptInvitationRequest(token, StrongPass, "Agent", "+201009998877"))).StatusCode.ShouldBe(HttpStatusCode.Created);

        var agent = await LoginAsync(email, NewTag());
        (await agent.PostAsJsonAsync(Checkout, new CreatePaymobCheckoutRequest("BRK_VIP"))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await agent.GetAsync("/api/v1/billing/transactions")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task SameSuccessWebhook_SentAtTheSameMoment_ShouldBuyOneMonthOnly()
    {
        var (_, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        await BuyAsync(broker, new CreatePaymobCheckoutRequest("BRK_VIP"));
        var endOfFirstMonth = (await SubscriptionAsync(broker)).CurrentPeriodEndUtc;
        var renewal = await StartCheckoutAsync(broker, new CreatePaymobCheckoutRequest("BRK_VIP"));

        var answers = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => PostWebhookAsync(renewal)));

        answers.ShouldAllBe(a => a.StatusCode == HttpStatusCode.OK || a.StatusCode == HttpStatusCode.Conflict);
        (await SendWebhookAsync(renewal)).DuplicateIgnored.ShouldBeTrue();
        (await SubscriptionAsync(broker)).CurrentPeriodEndUtc.ShouldBe(endOfFirstMonth.AddMonths(1));
    }

    [Fact]
    public async Task TwoPaymentsOfOneCompany_ConfirmedAtTheSameMoment_ShouldBothCount()
    {
        var (_, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        var first = await StartCheckoutAsync(broker, new CreatePaymobCheckoutRequest("BRK_VIP"));
        var second = await StartCheckoutAsync(broker, new CreatePaymobCheckoutRequest("BRK_VIP"));

        var answers = await Task.WhenAll(PostWebhookAsync(first), PostWebhookAsync(second));

        answers.ShouldAllBe(a => a.StatusCode == HttpStatusCode.OK || a.StatusCode == HttpStatusCode.Conflict);
        await SendWebhookAsync(first); // Paymob sends a refused webhook again
        await SendWebhookAsync(second);
        var subscription = await SubscriptionAsync(broker);
        subscription.CurrentPeriodEndUtc.ShouldBe(subscription.CurrentPeriodStartUtc.AddMonths(2), TimeSpan.FromDays(3));
    }

    [Fact]
    public async Task AiTopUps_ConfirmedAtTheSameMoment_ShouldAllBeCredited()
    {
        const int Rounds = 4;
        var (companyId, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        await BuyAsync(developer, new CreatePaymobCheckoutRequest("ADDON_AI_5K"));

        for (var round = 0; round < Rounds; round++)
        {
            var first = await StartCheckoutAsync(developer, new CreatePaymobCheckoutRequest("ADDON_AI_5K"));
            var second = await StartCheckoutAsync(developer, new CreatePaymobCheckoutRequest("ADDON_AI_5K"));
            var answers = await Task.WhenAll(PostWebhookAsync(first), PostWebhookAsync(second));
            answers.ShouldAllBe(a => a.StatusCode == HttpStatusCode.OK);
        }

        await using var scope = SystemScope();
        var usage = await scope.ServiceProvider.GetRequiredService<BillingDbContext>().TenantAiUsages.AsNoTracking().SingleAsync(u => u.TenantId == companyId);
        usage.PurchasedBalance.ShouldBe(5_000 * (1 + (Rounds * 2)));
    }

    [Fact]
    public async Task ProjectLimit_ShouldHold_WhenRequestsArriveTogether()
    {
        var (companyId, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        // After the free month the limits of the starter plan apply.
        await SetApprovedAsync(companyId, TrialOverAgo(days: 1));

        var answers = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => PostProjectAsync(developer)));

        answers.Count(a => a.StatusCode == HttpStatusCode.Created).ShouldBe(2);
        answers.Count(a => a.StatusCode == HttpStatusCode.Conflict).ShouldBe(6);
    }

    [Fact]
    public async Task SeatLimit_ShouldHold_WhenInvitationsAreSentAndAcceptedTogether()
    {
        var (_, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        var roleId = await AgentRoleIdAsync(broker);
        var emails = Enumerable.Range(0, 8).Select(_ => $"seat.{NewTag()}@billing-test.io").ToArray();

        var answers = await Task.WhenAll(emails.Select(email => InviteAsync(broker, roleId, email)));

        answers.Count(a => a.StatusCode == HttpStatusCode.Created).ShouldBe(4);
        answers.Count(a => a.StatusCode == HttpStatusCode.Conflict).ShouldBe(4);

        await factory.DeliverOutboxAsync();
        var tokens = emails.Where((_, i) => answers[i].StatusCode == HttpStatusCode.Created).Select(email => factory.Emails.TokenFor(email, "accept-invitation"));
        var joined = await Task.WhenAll(tokens.Select(token => factory.CreateClient().PostAsJsonAsync(
            $"{Invitations}/accept", new AcceptInvitationRequest(token, StrongPass, "Agent", "+201009998877"))));
        joined.ShouldAllBe(a => a.StatusCode == HttpStatusCode.Created);
    }

    [Theory]
    [InlineData("is_refund")]
    [InlineData("is_void")]
    public async Task RefundReportedAsItsOwnTransaction_ShouldEndThePlan(string kind)
    {
        var (companyId, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        var payment = await BuyAsync(broker, new CreatePaymobCheckoutRequest("BRK_VIP"));

        await SendChildTransactionAsync(payment, kind, payment.AmountCents, success: false);
        (await IsVipAsync(companyId)).ShouldBeTrue();

        (await SendChildTransactionAsync(payment, kind, payment.AmountCents, success: true)).Status.ShouldBe("Refunded");
        (await IsVipAsync(companyId)).ShouldBeFalse();
    }

    [Fact]
    public async Task RefundReportedAsItsOwnTransaction_ForAPartOfTheMoney_ShouldKeepThePlan()
    {
        var (companyId, broker) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", NewTag());
        var payment = await BuyAsync(broker, new CreatePaymobCheckoutRequest("BRK_VIP"));

        (await SendChildTransactionAsync(payment, "is_refund", 100, success: true)).Status.ShouldBe("PartiallyRefunded");
        (await IsVipAsync(companyId)).ShouldBeTrue();
    }

    [Theory]
    [InlineData("BOOST_WEEKLY", 1, false)]
    [InlineData("BOOST_FULL", 2, true)]
    public async Task PaidCampaign_ShouldShowTheAdminWhatItIncludes(string planCode, int pushes, bool pinnedPost)
    {
        var (_, developer) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "EG", NewTag());
        var project = await CreateProjectAsync(developer);
        (await developer.PostAsJsonAsync($"{Projects}/{project.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published))).StatusCode.ShouldBe(HttpStatusCode.OK);
        await BuyAsync(developer, new CreatePaymobCheckoutRequest(planCode, TargetProjectId: project.Id));

        var admin = await LoginAsync(AdminEmail, NewTag(), AdminPass);
        var campaigns = (await admin.GetFromJsonAsync<JsonElement>("/api/v1/admin/sponsored-campaigns?pageSize=100")).GetProperty("items").EnumerateArray();
        var campaign = campaigns.Single(c => c.GetProperty("targetId").GetGuid() == project.Id);
        campaign.GetProperty("includedPushes").GetInt32().ShouldBe(pushes);
        campaign.TryGetProperty("includesPinnedPost", out var includesPin).ShouldBeTrue();
        includesPin.GetBoolean().ShouldBe(pinnedPost);
    }

    private static string NewTag() => Guid.NewGuid().ToString("N")[..8];

    private async Task<PaymobCheckoutResponse> BuyAsync(HttpClient client, CreatePaymobCheckoutRequest request)
    {
        var checkout = await StartCheckoutAsync(client, request);
        (await SendWebhookAsync(checkout)).Status.ShouldBe("Succeeded");
        return checkout;
    }

    private static async Task<PaymobCheckoutResponse> StartCheckoutAsync(HttpClient client, CreatePaymobCheckoutRequest request)
    {
        var response = await client.PostAsJsonAsync(Checkout, request);
        response.StatusCode.ShouldBe(HttpStatusCode.Created, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<PaymobCheckoutResponse>())!;
    }

    private async Task<PaymobWebhookProcessResult> SendWebhookAsync(PaymobCheckoutResponse checkout, bool refunded = false, long refundedCents = 0)
    {
        var response = await PostWebhookAsync(checkout, refunded, refundedCents);
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<PaymobWebhookProcessResult>())!;
    }

    private Task<HttpResponseMessage> PostWebhookAsync(PaymobCheckoutResponse checkout, bool refunded = false, long refundedCents = 0)
    {
        var secret = factory.Services.GetRequiredService<IOptions<PaymobOptions>>().Value.ResolveHmacSecret(checkout.RegionCode);
        var json = BuildPaymobWebhookJson(
            checkout.TransactionId, Math.Abs(checkout.TransactionId.GetHashCode() / 2), checkout.AmountCents, checkout.CurrencyCode, success: true, refunded, refundedCents);
        return factory.CreateClient().PostAsync(
            $"/api/v1/billing/paymob/webhook?hmac={SignWebhook(secret, json)}",
            new StringContent(json, Encoding.UTF8, "application/json"));
    }

    /// <summary>Paymob reports a refund as a new transaction of the same order that points to the paid one.</summary>
    private async Task<PaymobWebhookProcessResult> SendChildTransactionAsync(PaymobCheckoutResponse checkout, string kind, long amountCents, bool success)
    {
        var body = JsonNode.Parse(BuildPaymobWebhookJson(
            checkout.TransactionId, Random.Shared.Next(1, 1_000_000_000), amountCents, checkout.CurrencyCode, success))!;
        body["obj"]!["has_parent_transaction"] = true;
        body["obj"]![kind] = true;
        var json = body.ToJsonString();
        var secret = factory.Services.GetRequiredService<IOptions<PaymobOptions>>().Value.ResolveHmacSecret(checkout.RegionCode);
        var response = await factory.CreateClient().PostAsync(
            $"/api/v1/billing/paymob/webhook?hmac={SignWebhook(secret, json)}",
            new StringContent(json, Encoding.UTF8, "application/json"));
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<PaymobWebhookProcessResult>())!;
    }

    private static async Task<TenantSubscriptionDto> SubscriptionAsync(HttpClient client)
        => (await client.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/billing/subscription"))!;

    private static Task<HttpResponseMessage> PostProjectAsync(HttpClient developer)
        => developer.PostAsJsonAsync(Projects, new SaveProjectRequest(
            $"Project {NewTag()}", ProjectType.Residential, "Cairo", "New Cairo", "Compound", "Clubhouse", null, 10m, 8));

    private static async Task<ProjectDto> CreateProjectAsync(HttpClient developer)
    {
        var response = await PostProjectAsync(developer);
        response.StatusCode.ShouldBe(HttpStatusCode.Created, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<ProjectDto>())!;
    }

    private static async Task<Guid> AgentRoleIdAsync(HttpClient owner)
        => (await owner.GetFromJsonAsync<List<RoleDetailDto>>("/api/v1/team/roles"))!.First(r => !r.IsOwnerRole && !r.Permissions.Contains("billing.manage")).Id;

    private static Task<HttpResponseMessage> InviteAsync(HttpClient owner, Guid roleId, string? email = null)
        => owner.PostAsJsonAsync(Invitations, new SendInvitationRequest(email ?? $"seat.{NewTag()}@billing-test.io", "Seat Holder", "Agent", roleId));

    private static async Task<string?> ErrorCodeAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        response.IsSuccessStatusCode.ShouldBeFalse(body);
        return JsonDocument.Parse(body).RootElement.GetProperty("errorCode").GetString();
    }

    private static async Task<CompanyUsageRowDto> UsageRowAsync(HttpClient admin, Guid companyId, string filter = "")
    {
        for (var page = 1; ; page++)
        {
            var answer = (await admin.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<CompanyUsageRowDto>>(
                $"/api/v1/admin/billing/companies?pageSize=100&page={page}{filter}"))!;
            if (answer.Items.SingleOrDefault(r => r.CompanyId == companyId) is { } row)
            {
                return row;
            }

            answer.Items.ShouldNotBeEmpty("The company is not in the table.");
        }
    }

    /// <summary>Sends what is due and returns the titles the owner now has from billing.</summary>
    private async Task<List<string>> NoticesAsync(HttpClient owner)
    {
        await using (var scope = SystemScope())
        {
            await scope.ServiceProvider.GetRequiredService<IBillingNoticeService>().SendDueAsync();
        }

        await factory.DeliverOutboxAsync();
        var page = (await owner.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications?pageSize=50"))!;
        return page.Items.Where(n => n.DeepLink == "/portal/billing").Select(n => n.TitleEn).ToList();
    }

    private static async Task<CompanyUsageDto> UsageAsync(HttpClient client)
        => (await client.GetFromJsonAsync<CompanyUsageDto>("/api/v1/billing/usage"))!;

    private static Task<HttpResponseMessage> SetProjectStatusAsync(HttpClient developer, Guid projectId, ProjectStatus status)
        => developer.PostAsJsonAsync($"{Projects}/{projectId}/status", new SetProjectStatusRequest(status));

    private static Task<HttpResponseMessage> PostUnitAsync(HttpClient developer, Guid projectId)
        => developer.PostAsJsonAsync("/api/v1/developer/units", new CreateUnitRequest(projectId, $"U-{NewTag()}", UnitType.Apartment, 100m, 1_000_000m));

    private static Task<HttpResponseMessage> UploadSheetAsync(HttpClient developer, Guid projectId)
        => developer.PostAsync(
            $"{Projects}/{projectId}/price-sheet-imports",
            new MultipartFormDataContent { { new ByteArrayContent(Encoding.UTF8.GetBytes("Unit Code,Price\nA-1,100")), "file", "units.csv" } });

    /// <summary>An approval date that makes the free month have ended this many days ago.</summary>
    private static DateTime TrialOverAgo(int days) => DateTime.UtcNow.AddMonths(-1).AddDays(-days);

    private async Task EndPlanAsync(Guid companyId, int daysAgo)
    {
        await using var scope = SystemScope();
        var end = DateTime.UtcNow.AddDays(-daysAgo);
        await scope.ServiceProvider.GetRequiredService<BillingDbContext>().TenantSubscriptions
            .Where(s => s.TenantId == companyId)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.CurrentPeriodEndUtc, end));
        await RunMaintenanceAsync(TimeSpan.Zero);
    }

    private async Task SetApprovedAsync(Guid companyId, DateTime approvedAt)
    {
        await using var scope = SystemScope();
        await scope.ServiceProvider.GetRequiredService<IdentityDbContext>().Companies
            .Where(c => c.Id == companyId)
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.VerifiedAtUtc, approvedAt));
    }

    private AsyncServiceScope SystemScope()
    {
        var scope = factory.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
        return scope;
    }

    private async Task<bool> IsVipAsync(Guid companyId)
    {
        await using var scope = SystemScope();
        return await scope.ServiceProvider.GetRequiredService<IdentityDbContext>().Companies.AsNoTracking()
            .Where(c => c.Id == companyId).Select(c => c.IsPlatformVip).SingleAsync();
    }

    private async Task<List<SponsoredCampaign>> CampaignsAsync(Guid paymentId)
    {
        await using var scope = SystemScope();
        return await scope.ServiceProvider.GetRequiredService<MarketplaceDbContext>().SponsoredCampaigns.AsNoTracking()
            .Where(c => c.PaymentTransactionId == paymentId).ToListAsync();
    }

    private async Task RunMaintenanceAsync(TimeSpan later)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        await ActivatorUtilities.CreateInstance<BillingFulfillmentService>(scope.ServiceProvider, new LaterClock(later)).RunMaintenanceAsync();
    }

    private async Task<bool> ConsumeAiMessageAsync(Guid companyId)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IAiMessageQuota>().TryConsumeAsync(companyId);
    }

    private async Task UseUpAllowanceExceptAsync(Guid companyId, int remaining)
    {
        await using var scope = SystemScope();
        var limit = (await scope.ServiceProvider.GetRequiredService<ICompanyEntitlementReader>().GetAsync(companyId)).MonthlyAiMessages!.Value;
        await scope.ServiceProvider.GetRequiredService<BillingDbContext>().TenantAiUsages
            .Where(u => u.TenantId == companyId)
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.UsedThisMonth, limit - remaining));
    }

    private sealed class LaterClock(TimeSpan later) : IDateTimeProvider
    {
        public DateTime UtcNow => DateTime.UtcNow + later;
        public DateOnly UtcToday => DateOnly.FromDateTime(UtcNow);
    }
}

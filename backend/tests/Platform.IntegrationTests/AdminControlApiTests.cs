using System.Net;
using System.Net.Http.Json;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Billing.Application;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Notifications.Application;
using Platform.Modules.PlatformAdmin.Application;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>What the platform team controls: subscriptions, prices, discount codes, single users, projects and announcements.</summary>
public sealed class AdminControlApiTests(FoundationWebApplicationFactory factory) : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    private const string Billing = "/api/v1/admin/billing";

    private static Task<BillingRegionalCatalogDto?> PricesAsync(HttpClient client)
        => client.GetFromJsonAsync<BillingRegionalCatalogDto>("/api/v1/billing/pricing?previewRegion=EG");

    [Fact]
    public async Task Admin_ShouldGiveAPlanAndMessages_AndOnlyWithThePermission()
    {
        var admin = await AdminAsync("Super Admin");
        var (companyId, _, owner) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var grant = new GrantPlanRequest("BRK_VIP", 2, "Launch partner");

        var given = await ReadAsync<AdminCompanyBillingDto>(await admin.PostAsJsonAsync($"{Billing}/companies/{companyId}/plan", grant));
        given.Subscription!.PlanCode.ShouldBe("BRK_VIP");
        given.Subscription.CurrentPeriodEndUtc.ShouldBe(DateTime.UtcNow.AddMonths(2), TimeSpan.FromMinutes(5));
        (await owner.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!.IsPlatformVip.ShouldBeTrue();

        var extended = await ReadAsync<AdminCompanyBillingDto>(await admin.PostAsJsonAsync($"{Billing}/companies/{companyId}/plan", grant with { Months = 1 }));
        extended.Subscription!.CurrentPeriodEndUtc.ShouldBe(DateTime.UtcNow.AddMonths(3), TimeSpan.FromDays(2));
        (await ReadAsync<AdminCompanyBillingDto>(await admin.PostAsJsonAsync($"{Billing}/companies/{companyId}/ai-messages", new GrantAiMessagesRequest(500, "Apology"))))
            .Usage.PurchasedAiMessages.ShouldBe(500);

        (await ErrorCodeAsync(await admin.PostAsJsonAsync($"{Billing}/companies/{companyId}/plan", grant with { PlanCode = "DEV_GROWTH" }))).ShouldBe("PLAN_AUDIENCE_MISMATCH");
        (await admin.PostAsJsonAsync($"{Billing}/companies/{companyId}/plan", grant with { Reason = "" })).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var support = await AdminAsync("Support Admin");
        (await support.PostAsJsonAsync($"{Billing}/companies/{companyId}/plan", grant)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await owner.PostAsJsonAsync($"{Billing}/companies/{companyId}/plan", grant)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task ChangedPrice_ShouldSurviveARestart_AndShowToEveryone()
    {
        var admin = await AdminAsync("Super Admin");
        var before = (await PricesAsync(Factory.CreateClient()))!.BrokeragePlans.Single(p => p.PlanCode == "BRK_VIP");
        var saved = await admin.PutAsJsonAsync($"{Billing}/prices/BRK_VIP/EG", new SavePriceRequest(before.ActualAmount + 100m, before.ActualAmount + 300m));
        saved.StatusCode.ShouldBe(HttpStatusCode.OK);
        try
        {
            await using (var scope = Factory.Services.CreateAsyncScope())
            {
                await BillingCatalogSeeder.SeedAsync(scope.ServiceProvider.GetRequiredService<BillingDbContext>());
            }

            var after = (await PricesAsync(Factory.CreateClient()))!.BrokeragePlans.Single(p => p.PlanCode == "BRK_VIP");
            after.ActualAmount.ShouldBe(before.ActualAmount + 100m);
            after.DisplayOriginalAmount.ShouldBe(before.ActualAmount + 300m);
            (await admin.PutAsJsonAsync($"{Billing}/prices/BRK_VIP/EG", new SavePriceRequest(500m, 400m))).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
            (await ErrorCodeAsync(await admin.PutAsJsonAsync($"{Billing}/prices/BRK_FREE/EG", new SavePriceRequest(10m, null)))).ShouldBe("PLAN_FREE_STATE_LOCKED");
        }
        finally
        {
            await admin.PutAsJsonAsync($"{Billing}/prices/BRK_VIP/EG", new SavePriceRequest(before.ActualAmount, before.DisplayOriginalAmount));
        }
    }

    [Fact]
    public async Task DiscountCode_ShouldLowerOnePaymentPerCompany_AndStopAtItsLimit()
    {
        var admin = await AdminAsync("Super Admin");
        var (_, _, first) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var (_, _, second) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var request = new SaveDiscountCodeRequest("Launch20", 20, "BRK_VIP", 1, DateTime.UtcNow.AddMinutes(-1), DateTime.UtcNow.AddDays(3));
        var code = await ReadAsync<DiscountCodeDto>(await admin.PostAsJsonAsync($"{Billing}/discount-codes", request));
        (await ErrorCodeAsync(await admin.PostAsJsonAsync($"{Billing}/discount-codes", request with { Code = "LAUNCH20" }))).ShouldBe("DISCOUNT_CODE_EXISTS");

        var price = (await PricesAsync(first))!.BrokeragePlans.Single(p => p.PlanCode == "BRK_VIP").ActualAmount;
        (await ReadAsync<DiscountOfferDto>(await first.PostAsJsonAsync("/api/v1/billing/discount-codes/check", new CheckDiscountRequest("launch20 ")))).PercentOff.ShouldBe(20);
        var checkout = await ReadAsync<PaymobCheckoutResponse>(await first.PostAsJsonAsync("/api/v1/billing/paymob/checkout", new CreatePaymobCheckoutRequest("BRK_VIP", DiscountCode: "launch20")));
        checkout.AmountCents.ShouldBe((long)(price * 80m));

        // The last use is taken by an open payment, so nobody else gets it.
        (await ErrorCodeAsync(await second.PostAsJsonAsync("/api/v1/billing/paymob/checkout", new CreatePaymobCheckoutRequest("BRK_VIP", DiscountCode: "LAUNCH20")))).ShouldBe("DISCOUNT_CODE_NOT_USABLE");
        (await first.PostAsync($"/api/v1/billing/paymob/sandbox-complete/{checkout.TransactionId}", null)).EnsureSuccessStatusCode();
        (await ErrorCodeAsync(await first.PostAsJsonAsync("/api/v1/billing/paymob/checkout", new CreatePaymobCheckoutRequest("BRK_VIP", DiscountCode: "LAUNCH20")))).ShouldBe("DISCOUNT_CODE_ALREADY_USED");
        (await admin.GetFromJsonAsync<List<DiscountCodeDto>>($"{Billing}/discount-codes"))!.Single(c => c.Id == code.Id).Uses.ShouldBe(1);

        (await admin.PostAsync($"{Billing}/discount-codes/{code.Id}/stop", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await ErrorCodeAsync(await second.PostAsJsonAsync("/api/v1/billing/discount-codes/check", new CheckDiscountRequest("LAUNCH20")))).ShouldBe("DISCOUNT_CODE_NOT_USABLE");

        using var workbook = new XLWorkbook(await admin.GetStreamAsync($"{Billing}/revenue/export?lang=en"));
        workbook.Worksheets.Select(w => w.Name).ShouldBe(["Dashboard", "Active plans", "Payments"]);
        workbook.Worksheet("Payments").RangeUsed()!.CellsUsed().ShouldContain(c => c.GetString() == "LAUNCH20");
    }

    [Fact]
    public async Task BlockedUser_ShouldLoseAccessAtOnce_AndTheirCompanyCannotUndoIt()
    {
        var admin = await AdminAsync("Super Admin");
        var (companyId, _, owner) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var (userId, employee) = await AddEmployeeAsync(owner, "Broker", "Blocked Person");
        var users = $"/api/v1/admin/companies/{companyId}/users";
        (await admin.GetFromJsonAsync<List<AdminCompanyUserDto>>(users))!.Count.ShouldBe(2);

        (await admin.PostAsJsonAsync($"{users}/{userId}/block", new BlockUserRequest(true))).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await ReadAsync<AdminCompanyUserDto>(await admin.PostAsJsonAsync($"{users}/{userId}/block", new BlockUserRequest(true, "Spam")))).Status.ShouldBe(UserStatus.Blocked);
        (await employee.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await owner.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.OK);

        var member = (await owner.GetFromJsonAsync<List<Platform.Modules.Teams.Application.MemberListItemDto>>("/api/v1/team/members"))!.Single(m => m.UserId == userId);
        await owner.PostAsync($"/api/v1/team/members/{member.MembershipId}/deactivate", null);
        await owner.PostAsync($"/api/v1/team/members/{member.MembershipId}/reactivate", null);
        (await admin.GetFromJsonAsync<List<AdminCompanyUserDto>>(users))!.Single(u => u.Id == userId).Status.ShouldBe(UserStatus.Blocked);
        (await ReadAsync<AdminCompanyUserDto>(await admin.PostAsJsonAsync($"{users}/{userId}/block", new BlockUserRequest(false)))).Status.ShouldBe(UserStatus.Active);
        (await owner.GetAsync(users)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        var notes = $"/api/v1/admin/companies/{companyId}/notes";
        (await admin.PostAsJsonAsync(notes, new WriteCompanyNoteRequest("Called the owner."))).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await admin.GetFromJsonAsync<List<CompanyNoteDto>>(notes))!.Single().Body.ShouldBe("Called the owner.");
        (await owner.GetAsync(notes)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task HiddenProject_ShouldLeaveTheMarket_UntilTheTeamShowsItAgain()
    {
        var moderator = await AdminAsync("Content Moderator");
        var (_, _, developer) = await CreateApprovedCompanyAsync(CompanyType.Developer);
        var (_, _, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var (project, unit) = await PublishProjectAsync(developer, "Hidden Towers");
        var moderation = $"/api/v1/admin/moderation/projects/{project.Id}";
        (await broker.GetAsync($"/api/v1/marketplace/units/{unit.Id}")).StatusCode.ShouldBe(HttpStatusCode.OK);

        (await moderator.PostAsJsonAsync($"{moderation}/hide", new ModerateRemovePostRequest("The pictures belong to someone else"))).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await broker.GetAsync($"/api/v1/marketplace/units/{unit.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await ErrorCodeAsync(await developer.PostAsJsonAsync($"/api/v1/developer/projects/{project.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published)))).ShouldBe("PROJECT_HIDDEN_BY_PLATFORM");
        (await developer.GetFromJsonAsync<ProjectDto>($"/api/v1/developer/projects/{project.Id}"))!.HiddenReason.ShouldBe("The pictures belong to someone else");
        await Factory.DeliverOutboxAsync();
        (await developer.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<NotificationDto>>("/api/v1/notifications"))!.Items.ShouldContain(n => n.TitleAr == "مشروعك اتخفى من السوق");

        (await moderator.PostAsync($"{moderation}/show", null)).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await broker.GetAsync($"/api/v1/marketplace/units/{unit.Id}")).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await (await AdminAsync("Support Admin")).PostAsync($"{moderation}/show", null)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task ScheduledAnnouncement_ShouldShowAndNotifyOnlyWhenItStarts()
    {
        var admin = await AdminAsync("Super Admin");
        var (_, _, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var start = DateTime.UtcNow.AddHours(2);
        var created = await ReadAsync<PlatformAnnouncementDto>(await admin.PostAsJsonAsync("/api/v1/admin/announcements", new SavePlatformAnnouncementRequest(
            "Maintenance", "صيانة", "Tonight.", "الليلة.", AnnouncementAudience.Brokerages, AnnouncementSeverity.Maintenance, start, start.AddHours(1), NotifyAudience: true)));
        await SendDueAsync();
        (await broker.GetFromJsonAsync<List<PlatformAnnouncementDto>>("/api/v1/announcements/active"))!.ShouldNotContain(a => a.Id == created.Id);
        (await TitlesAsync(broker)).ShouldNotContain("صيانة");

        await using (var scope = Factory.Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<PlatformAdminDbContext>().PlatformAnnouncements.Where(a => a.Id == created.Id)
                .ExecuteUpdateAsync(set => set.SetProperty(a => a.StartsAtUtc, DateTime.UtcNow.AddMinutes(-1)));
        }

        await SendDueAsync();
        await SendDueAsync();
        (await broker.GetFromJsonAsync<List<PlatformAnnouncementDto>>("/api/v1/announcements/active"))!.ShouldContain(a => a.Id == created.Id);
        (await TitlesAsync(broker)).Count(t => t == "صيانة").ShouldBe(1);
    }

    private async Task SendDueAsync()
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<AnnouncementSender>().SendDueAsync();
    }

    private static async Task<IReadOnlyList<string>> TitlesAsync(HttpClient client)
        => (await client.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<NotificationDto>>("/api/v1/notifications"))!.Items.Select(n => n.TitleAr).ToList();
}

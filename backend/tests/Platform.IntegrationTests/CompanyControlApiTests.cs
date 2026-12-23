using System.Net;
using System.Net.Http.Json;
using ClosedXML.Excel;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Commissions.Application;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Crm.Application;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Teams.Application;
using Platform.Shared.Abstractions;
using Shouldly;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.IntegrationTests;

/// <summary>Commission objections, Excel files, the company log, sales targets and price approvals, on real SQL Server.</summary>
public sealed class CompanyControlApiTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    private const string Dev = "/api/v1/developer";
    private const string Records = "/api/v1/commissions/records";
    private const string Targets = "/api/v1/crm/targets";

    private sealed record Sale(Guid DeveloperId, HttpClient Developer, Guid BrokerageId, HttpClient Broker, UnitDto Unit, DealDetailDto Deal);

    private async Task<Sale> SellAsync(DealStatus status = DealStatus.Contracted)
    {
        var (developerId, _, developer) = await CreateApprovedCompanyAsync(CompanyType.Developer, "Selling Dev");
        var (brokerageId, _, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "Selling Brokers");
        var (project, unit) = await PublishProjectAsync(developer, "Sold Towers");
        var receipt = await ReadAsync<CilReceiptDto>(await broker.PostAsJsonAsync("/api/v1/crm/leads", new RegisterLeadRequest(developerId, project.Id, unit.Id, "=SUM(A1)", "01055512345")));
        var deal = await ReadAsync<DealDetailDto>(await developer.PostAsJsonAsync($"/api/v1/crm/leads/{receipt.LeadId}/convert", new ConvertLeadToDealRequest(unit.Id, 5_000_000m, "EGP", status)));
        return new Sale(developerId, developer, brokerageId, broker, unit, deal);
    }

    private static async Task<IReadOnlyList<NotificationDto>> InboxAsync(HttpClient client)
        => (await client.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<NotificationDto>>("/api/v1/notifications"))!.Items;

    private static async Task<XLWorkbook> OpenExcelAsync(HttpClient client, string path)
    {
        var response = await client.GetAsync(path);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return new XLWorkbook(new MemoryStream(await response.Content.ReadAsByteArrayAsync()));
    }

    private async Task<HttpClient> PriceEditorAsync(HttpClient owner)
    {
        (await owner.PostAsJsonAsync("/api/v1/team/roles", new CreateRoleRequest("Price Editor", "Changes prices", [P.Projects.View, P.Units.View, P.Units.PriceEdit, P.Units.OffersManage]))).EnsureSuccessStatusCode();
        return (await AddEmployeeAsync(owner, "Price Editor", "Nada Prices")).Client;
    }

    [Fact]
    public async Task Objection_ShouldReachTheDeveloper_AndTheAnswerTheBrokerage()
    {
        var sale = await SellAsync();
        var record = (await ReadAsync<CommissionRecordDetailDto>(await sale.Developer.PostAsJsonAsync(Records, new CreateCommissionRecordRequest(
            sale.Deal.Summary.Id, UseAutoCalculation: false, OverrideCalculationType: CommissionCalculationType.Percentage, OverrideRatePercent: 2m)))).Summary;
        var path = $"{Records}/{record.Id}/objections";

        var opened = await ReadAsync<CommissionObjectionDto>(await sale.Broker.PostAsJsonAsync(path, new ObjectionTextRequest("We agreed on 3%, not 2%.")));
        (await ErrorCodeAsync(await sale.Broker.PostAsJsonAsync(path, new ObjectionTextRequest("Another one")))).ShouldBe("OBJECTION_ALREADY_OPEN");
        await Factory.DeliverOutboxAsync();
        (await InboxAsync(sale.Developer)).ShouldContain(n => n.BodyEn == "We agreed on 3%, not 2%.");

        // The two roles do not swap, and a stranger sees nothing.
        (await sale.Broker.PostAsJsonAsync($"/api/v1/commissions/objections/{opened.Id}/answer", new ObjectionTextRequest("Approved"))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await sale.Developer.PostAsJsonAsync(path, new ObjectionTextRequest("Not mine"))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        var (_, _, stranger) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        (await stranger.GetAsync(path)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await stranger.PostAsJsonAsync(path, new ObjectionTextRequest("Let me in"))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        var (_, _, otherDeveloper) = await CreateApprovedCompanyAsync();
        (await otherDeveloper.PostAsJsonAsync($"/api/v1/commissions/objections/{opened.Id}/answer", new ObjectionTextRequest("Not yours"))).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        await ReadAsync<CommissionObjectionDto>(await sale.Developer.PostAsJsonAsync($"/api/v1/commissions/objections/{opened.Id}/answer", new ObjectionTextRequest("You are right, we will correct it.")));
        (await ErrorCodeAsync(await sale.Developer.PostAsJsonAsync($"/api/v1/commissions/objections/{opened.Id}/answer", new ObjectionTextRequest("Again")))).ShouldBe("OBJECTION_ALREADY_ANSWERED");
        await Factory.DeliverOutboxAsync();
        (await InboxAsync(sale.Broker)).ShouldContain(n => n.BodyEn == "You are right, we will correct it.");
        (await sale.Broker.GetFromJsonAsync<List<CommissionObjectionDto>>(path))!.ShouldHaveSingleItem().Reply.ShouldBe("You are right, we will correct it.");

        // An objection never changes the amount.
        (await sale.Broker.GetFromJsonAsync<CommissionRecordDetailDto>($"{Records}/{record.Id}"))!.Summary.TotalCommissionAmount.ShouldBe(record.TotalCommissionAmount);
    }

    [Fact]
    public async Task ExcelFiles_ShouldHoldOnlyTheCompanysOwnRows_AndNoLiveFormulas()
    {
        var sale = await SellAsync();
        using (var clients = await OpenExcelAsync(sale.Broker, "/api/v1/crm/leads/export?lang=en"))
        {
            var sheet = clients.Worksheet("Clients");
            sheet.Cell(2, 3).GetString().ShouldBe("=SUM(A1)");
            sheet.Cell(2, 3).HasFormula.ShouldBeFalse();
        }

        using (var units = await OpenExcelAsync(sale.Developer, $"{Dev}/units/export?lang=en"))
        {
            units.Worksheet("Units").Cell(2, 2).GetString().ShouldBe(sale.Unit.Code);
        }

        var (_, _, stranger) = await CreateApprovedCompanyAsync();
        using (var empty = await OpenExcelAsync(stranger, $"{Dev}/units/export?projectId={sale.Unit.ProjectId}&lang=en"))
        {
            empty.Worksheet("Units").Cell(2, 2).IsEmpty().ShouldBeTrue();
        }

        var (_, agent) = await AddEmployeeAsync(sale.Developer, "Sales Agent", "Omar Agent");
        (await agent.GetAsync($"{Dev}/units/export")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await agent.GetAsync("/api/v1/crm/leads/export")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task CompanyLog_ShouldShowWhoChangedWhat_ToTheCompanyOnly()
    {
        var (_, _, owner) = await CreateApprovedCompanyAsync();
        var (_, unit) = await PublishProjectAsync(owner, "Logged Towers");
        (await owner.PatchAsJsonAsync($"{Dev}/units/{unit.Id}/price", new SetPriceRequest(5_100_000m, unit.RowVersion))).EnsureSuccessStatusCode();

        var log = (await owner.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<CompanyLogItemDto>>("/api/v1/team/company-log?area=units"))!;
        var change = log.Items.Single(i => i.Action == "UNIT_PRICE_CHANGED");
        change.ActorName.ShouldNotBeNullOrWhiteSpace();
        change.After!.ShouldContain("5100000");
        log.Items.ShouldAllBe(i => !i.Action.StartsWith("AUTH_"));

        var (_, _, stranger) = await CreateApprovedCompanyAsync();
        (await stranger.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<CompanyLogItemDto>>("/api/v1/team/company-log"))!.Items.ShouldNotContain(i => i.EntityId == unit.Id.ToString());
        var (_, agent) = await AddEmployeeAsync(owner, "Sales Agent", "Omar Agent");
        (await agent.GetAsync("/api/v1/team/company-log")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Targets_ShouldCountSoldDealsOfTheMonth_ForEmployeesAndBrokerages()
    {
        var sale = await SellAsync(DealStatus.Sold);
        var month = new DateOnly(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1);

        var saved = await ReadAsync<List<SalesTargetDto>>(await sale.Developer.PutAsJsonAsync(Targets, new SaveSalesTargetRequest(month, TargetSubject.Brokerage, sale.BrokerageId, 4, 20_000_000m)));
        var target = saved.ShouldHaveSingleItem();
        (target.SubjectName, target.DealsDone, target.SalesDone).ShouldBe(("Selling Brokers", 1, 5_000_000m));

        // Saving again changes the same target.
        (await ReadAsync<List<SalesTargetDto>>(await sale.Developer.PutAsJsonAsync(Targets, new SaveSalesTargetRequest(month, TargetSubject.Brokerage, sale.BrokerageId, 6, 0m)))).ShouldHaveSingleItem().Deals.ShouldBe(6);

        var (sellerId, seller) = await AddEmployeeAsync(sale.Broker, "Broker", "Salma Seller");
        (await sale.Broker.PutAsJsonAsync(Targets, new SaveSalesTargetRequest(month, TargetSubject.Employee, sellerId, 2, 0m))).EnsureSuccessStatusCode();
        (await sale.Broker.PutAsJsonAsync(Targets, new SaveSalesTargetRequest(month, TargetSubject.Brokerage, sale.BrokerageId, 2, 0m))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await seller.PutAsJsonAsync(Targets, new SaveSalesTargetRequest(month, TargetSubject.Employee, sellerId, 1, 0m))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await sale.Developer.PutAsJsonAsync(Targets, new SaveSalesTargetRequest(month, TargetSubject.Employee, sellerId, 2, 0m))).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        // Neither side sees the targets of the other.
        (await sale.Broker.GetFromJsonAsync<List<SalesTargetDto>>($"{Targets}?month={month:yyyy-MM-dd}"))!.ShouldHaveSingleItem().SubjectName.ShouldBe("Salma Seller");
        (await sale.Developer.DeleteAsync($"{Targets}/{target.Id}")).EnsureSuccessStatusCode();
        (await sale.Developer.GetFromJsonAsync<List<SalesTargetDto>>($"{Targets}?month={month:yyyy-MM-dd}"))!.ShouldBeEmpty();
    }

    [Fact]
    public async Task BigPriceDrop_ShouldWaitForAManager_OnEveryPath()
    {
        var (_, _, owner) = await CreateApprovedCompanyAsync();
        var (project, unit) = await PublishProjectAsync(owner, "Guarded Towers");
        var editor = await PriceEditorAsync(owner);
        (await editor.PutAsJsonAsync($"{Dev}/price-rule", new PriceRuleDto(90))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await owner.PutAsJsonAsync($"{Dev}/price-rule", new PriceRuleDto(5))).EnsureSuccessStatusCode();

        // 4% passes, but a second 4% within the month does not.
        var path = $"{Dev}/units/{unit.Id}/price";
        unit = await ReadAsync<UnitDto>(await editor.PatchAsJsonAsync(path, new SetPriceRequest(4_800_000m, unit.RowVersion)));
        (await ErrorCodeAsync(await editor.PatchAsJsonAsync(path, new SetPriceRequest(4_610_000m, unit.RowVersion)))).ShouldBe("PRICE_NEEDS_APPROVAL");
        (await ErrorCodeAsync(await editor.PostAsJsonAsync($"{Dev}/units/bulk-update", new BulkUpdateUnitsRequest([unit.Id], PricePercentDelta: -10m)))).ShouldBe("PRICE_NEEDS_APPROVAL");
        (await ErrorCodeAsync(await editor.PostAsJsonAsync($"{Dev}/offers", new SaveOfferRequest(project.Id, unit.Id, "Big offer", null, 20m, null, null, DateTime.UtcNow)))).ShouldBe("PRICE_NEEDS_APPROVAL");
        (await ErrorCodeAsync(await editor.PostAsJsonAsync($"{Dev}/offers", new SaveOfferRequest(project.Id, unit.Id, "Fixed price", null, null, null, 3_000_000m, DateTime.UtcNow)))).ShouldBe("PRICE_NEEDS_APPROVAL");

        var ask = new AskPriceApprovalRequest(4_500_000m, "A cash buyer");
        var waiting = await ReadAsync<PriceApprovalDto>(await editor.PostAsJsonAsync($"{Dev}/units/{unit.Id}/price-approvals", ask));
        (await ErrorCodeAsync(await editor.PostAsJsonAsync($"{Dev}/units/{unit.Id}/price-approvals", ask))).ShouldBe("PRICE_APPROVAL_ALREADY_WAITING");
        var decision = $"{Dev}/price-approvals/{waiting.Id}/decision";
        (await editor.PostAsJsonAsync(decision, new DecidePriceApprovalRequest(true, null))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        var (_, _, stranger) = await CreateApprovedCompanyAsync();
        (await stranger.PostAsJsonAsync(decision, new DecidePriceApprovalRequest(true, null))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await owner.GetFromJsonAsync<UnitDto>($"{Dev}/units/{unit.Id}"))!.Price.ShouldBe(4_800_000m);

        (await owner.PostAsJsonAsync(decision, new DecidePriceApprovalRequest(true, null))).EnsureSuccessStatusCode();
        (await owner.GetFromJsonAsync<UnitDto>($"{Dev}/units/{unit.Id}"))!.Price.ShouldBe(4_500_000m);
        (await ErrorCodeAsync(await owner.PostAsJsonAsync(decision, new DecidePriceApprovalRequest(true, null)))).ShouldBe("PRICE_APPROVAL_CLOSED");
        await Factory.DeliverOutboxAsync();
        (await InboxAsync(owner)).ShouldContain(n => n.TitleEn.Contains("needs your approval"));
        (await InboxAsync(editor)).ShouldContain(n => n.TitleEn.Contains("is approved"));
    }

    [Fact]
    public async Task ApprovalOnAnOldPrice_ShouldNotApply_AndNoRuleMeansNoLimit()
    {
        var (_, _, owner) = await CreateApprovedCompanyAsync();
        var (_, unit) = await PublishProjectAsync(owner, "Free Towers");
        var editor = await PriceEditorAsync(owner);
        unit = await ReadAsync<UnitDto>(await editor.PatchAsJsonAsync($"{Dev}/units/{unit.Id}/price", new SetPriceRequest(3_000_000m, unit.RowVersion)));

        var waiting = await ReadAsync<PriceApprovalDto>(await editor.PostAsJsonAsync($"{Dev}/units/{unit.Id}/price-approvals", new AskPriceApprovalRequest(2_000_000m, null)));
        (await owner.PatchAsJsonAsync($"{Dev}/units/{unit.Id}/price", new SetPriceRequest(3_500_000m, unit.RowVersion))).EnsureSuccessStatusCode();
        (await ErrorCodeAsync(await owner.PostAsJsonAsync($"{Dev}/price-approvals/{waiting.Id}/decision", new DecidePriceApprovalRequest(true, null)))).ShouldBe("PRICE_CHANGED_SINCE_REQUEST");
        (await owner.PostAsJsonAsync($"{Dev}/price-approvals/{waiting.Id}/decision", new DecidePriceApprovalRequest(false, null))).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await owner.PostAsJsonAsync($"{Dev}/price-approvals/{waiting.Id}/decision", new DecidePriceApprovalRequest(false, "Too low"))).EnsureSuccessStatusCode();
        (await owner.GetFromJsonAsync<UnitDto>($"{Dev}/units/{unit.Id}"))!.Price.ShouldBe(3_500_000m);
    }
}

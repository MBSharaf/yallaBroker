using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Application.Import;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>Where a unit is, which model it follows and how it is paid: typed by hand, read from a sheet, and shown to brokers.</summary>
public sealed class UnitExtrasApiTests(WebAppHostingFactory factory) : CompanyApiTests(factory), IClassFixture<WebAppHostingFactory>
{
    private const string Dev = "/api/v1/developer";

    private static readonly UnitExtras Full = new("Phase 2", "B3", "A", "Left", true, "North", 45.5m, 480_000m, 300_000m, PaymentFrequency.Quarterly);

    private static CreateUnitRequest NewUnit(Guid projectId, UnitExtras? extras)
        => new(projectId, "X-1", UnitType.Apartment, 130m, 6_000_000m, Extras: extras);

    private static UpdateUnitRequest Edit(UnitDto unit, UnitExtras? extras)
        => new(unit.Code, unit.Type, unit.AreaSqm, null, null, null, null, null, null, null, unit.RowVersion, Extras: extras);

    private async Task<(HttpClient Developer, ProjectDto Project)> DeveloperAsync()
    {
        var (_, _, developer) = await CreateApprovedCompanyAsync();
        var (project, _) = await PublishProjectAsync(developer, $"Extras {Guid.NewGuid():N}"[..20]);
        return (developer, project);
    }

    [Fact]
    public async Task Unit_ShouldKeepEveryExtra_AfterCreateAndRead()
    {
        var (developer, project) = await DeveloperAsync();
        var unit = await ReadAsync<UnitDto>(await developer.PostAsJsonAsync($"{Dev}/units", NewUnit(project.Id, Full)));

        (await developer.GetFromJsonAsync<UnitDto>($"{Dev}/units/{unit.Id}"))!.Extras.ShouldBe(Full);
    }

    [Fact]
    public async Task Update_WithoutExtras_ShouldKeepThem_AndWithExtrasShouldReplaceThem()
    {
        var (developer, project) = await DeveloperAsync();
        var unit = await ReadAsync<UnitDto>(await developer.PostAsJsonAsync($"{Dev}/units", NewUnit(project.Id, Full)));

        // What a phone with the app from before this release sends.
        unit = await ReadAsync<UnitDto>(await developer.PutAsJsonAsync($"{Dev}/units/{unit.Id}", Edit(unit, null)));
        unit.Extras.ShouldBe(Full);
        await using (var scope = Factory.Services.CreateAsyncScope())
        {
            // The log must not read as if the values were erased.
            var logged = await scope.ServiceProvider.GetRequiredService<CatalogDbContext>().AuditLogs
                .Where(a => a.EntityId == unit.Id.ToString() && a.Action == "UNIT_UPDATED").Select(a => a.NewValuesJson).SingleAsync();
            logged.ShouldNotBeNull().ShouldContain("B3");
        }

        unit = await ReadAsync<UnitDto>(await developer.PutAsJsonAsync($"{Dev}/units/{unit.Id}", Edit(unit, new UnitExtras(Building: "B4"))));
        unit.Extras.ShouldBe(new UnitExtras(Building: "B4"));
    }

    public static TheoryData<UnitExtras> Impossible =>
    [
        new UnitExtras(Building: new string('b', 51)),
        new UnitExtras(MaintenanceDeposit: -1),
        new UnitExtras(OutdoorAreaSqm: -1),
        new UnitExtras(PaymentFrequency: (PaymentFrequency)9)
    ];

    [Theory]
    [MemberData(nameof(Impossible))]
    public async Task Create_WithImpossibleExtras_ShouldBeRefused(UnitExtras extras)
    {
        var (developer, project) = await DeveloperAsync();
        (await developer.PostAsJsonAsync($"{Dev}/units", NewUnit(project.Id, extras))).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    private const string Titles = "كود الوحدة,السعر,المساحة,المبنى,كود النموذج,وديعة الصيانة,تكرار القسط\n";

    private static async Task<UnitDto> UnitAsync(HttpClient developer, Guid projectId, string code)
        => (await developer.GetFromJsonAsync<Platform.Modules.Catalog.Application.PagedResult<UnitDto>>($"{Dev}/units?projectId={projectId}&search={code}"))!.Items.Single();

    [Fact]
    public async Task Sheet_ShouldFillTheExtras_AndAnEmptyCellShouldKeepThem()
    {
        var (developer, project) = await DeveloperAsync();
        const string First = Titles + "S-1,6000000,130,B3,A,8%,ربع سنوي\n";
        await ConfirmAsync(developer, (await UploadAsync(developer, project.Id, First)).Id);

        var extras = (await UnitAsync(developer, project.Id, "S-1")).Extras!;
        extras.ShouldBe(new UnitExtras(Building: "B3", ModelCode: "A", MaintenanceDeposit: 480_000m, PaymentFrequency: PaymentFrequency.Quarterly));
        (await UploadAsync(developer, project.Id, First)).UnchangedCount.ShouldBe(1);

        var second = await UploadAsync(developer, project.Id, Titles + "S-1,6000000,130,,B,,\n");
        second.Rows.Single().Changes.ShouldBe([new FieldChange("modelCode", "A", "B")]);
        await ConfirmAsync(developer, second.Id);
        (await UnitAsync(developer, project.Id, "S-1")).Extras.ShouldBe(extras with { ModelCode = "B" });
    }

    [Fact]
    public async Task Sheet_WithAShareAndNoPrice_ShouldUseThePriceOfTheUnit()
    {
        var (developer, project) = await DeveloperAsync();

        // A-101 costs 5,000,000. New units need a price of their own.
        var import = await UploadAsync(developer, project.Id, "كود الوحدة,دفعة الاستلام\nA-101,10%\n");
        await ConfirmAsync(developer, import.Id);
        (await UnitAsync(developer, project.Id, "A-101")).Extras!.DeliveryPayment.ShouldBe(500_000m);
    }

    [Fact]
    public async Task Sheet_WithARememberedOldMapping_ShouldStillReadTheNewColumns()
    {
        var (developer, project) = await DeveloperAsync();
        const string Sheet = Titles + "S-1,6000000,130,B3,A,8%,ربع سنوي\n";

        // An import from before this release knew the first three columns only.
        var old = await UploadAsync(developer, project.Id, Sheet);
        await ReadAsync<ImportDto>(await developer.PutAsJsonAsync($"{Dev}/price-sheet-imports/{old.Id}/mapping",
            new Dictionary<string, string> { ["code"] = "كود الوحدة", ["price"] = "السعر", ["areaSqm"] = "المساحة" }));
        await ConfirmAsync(developer, old.Id);
        (await UnitAsync(developer, project.Id, "S-1")).Extras!.Building.ShouldBeNull();

        (await UploadAsync(developer, project.Id, Sheet)).Mapping["building"].ShouldBe("المبنى");
    }

    [Fact]
    public async Task Broker_ShouldSeeTheExtras_AndAVisitorShouldNot()
    {
        var (developer, project) = await DeveloperAsync();
        var unit = await ReadAsync<UnitDto>(await developer.PostAsJsonAsync($"{Dev}/units", NewUnit(project.Id, Full)));
        var (_, _, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);

        (await broker.GetFromJsonAsync<MarketplaceUnitDetail>($"/api/v1/marketplace/units/{unit.Id}"))!.Extras
            .ShouldBe(new MarketplaceUnitExtras("Phase 2", "B3", "A", "Left", true, "North", 45.5m, 480_000m, 300_000m, 2));

        // The place identifies the unit as its code does, and the code is for registered brokerages.
        var page = await Factory.CreateClient().GetStringAsync($"/api/v1/public/units/{unit.Id}");
        page.ShouldContain("6000000");
        foreach (var hidden in new[] { "building", "modelCode", "floorPosition", "extras", "B3" })
        {
            page.ShouldNotContain(hidden, Case.Sensitive);
        }
    }

    [Fact]
    public async Task Sheet_ThatWorkedBeforeTheNewColumns_ShouldKeepWorking()
    {
        var (developer, project) = await DeveloperAsync();
        const string Sheet = "كود الوحدة,السعر,المساحة,المبنى,الصيانة\nS-1,6000000,130,B3,شامل\n";
        var old = await UploadAsync(developer, project.Id, Sheet);
        old.Rows.Single().ErrorCode.ShouldBe("MAINTENANCE_INVALID");

        // The developer takes the column out once. It cannot be read, so it is not put back next time.
        await ReadAsync<ImportDto>(await developer.PutAsJsonAsync($"{Dev}/price-sheet-imports/{old.Id}/mapping",
            new Dictionary<string, string> { ["code"] = "كود الوحدة", ["price"] = "السعر", ["areaSqm"] = "المساحة" }));
        await ConfirmAsync(developer, old.Id);

        var next = await UploadAsync(developer, project.Id, Sheet);
        next.ErrorCount.ShouldBe(0);
        next.Mapping.ShouldNotContainKey("maintenanceDeposit");
        next.Mapping["building"].ShouldBe("المبنى");
    }
}

using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Application.Import;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Chat.Application;
using Platform.Modules.Commissions.Application;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Crm.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>A developer lists units from a sheet, shares them on WhatsApp, and only registered brokerages can answer.</summary>
public sealed class ListingAndSharingApiTests(WebAppHostingFactory factory) : CompanyApiTests(factory), IClassFixture<WebAppHostingFactory>
{
    private const string Dev = "/api/v1/developer";
    private const string Photo = "https://img.example.com/w_1600,q_auto/a-1.jpg";

    private const string Sheet = "كود الوحدة,السعر,المساحة,عمولة البروكر,سنوات التقسيط,لينك الصور\n"
        + "ZK-1,\"6,000,000\",130,3.5%,8,\"" + Photo + ", https://img.example.com/a-2.jpg\"\n"
        + "ZK-2,\"7,000,000\",150,,,\n";

    private static async Task<ImportDto> UploadAsync(HttpClient developer, Guid projectId, string csv)
        => await ReadAsync<ImportDto>(await developer.PostAsync($"{Dev}/projects/{projectId}/price-sheet-imports",
            new MultipartFormDataContent { { new ByteArrayContent(Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(csv)).ToArray()), "file", "units.csv" } }));

    private static async Task<ImportDto> ConfirmAsync(HttpClient developer, Guid importId)
        => await ReadAsync<ImportDto>(await developer.PostAsJsonAsync($"{Dev}/price-sheet-imports/{importId}/confirm", new ConfirmImportRequest()));

    private async Task<(Guid Id, HttpClient Developer, ProjectDto Project, List<UnitDto> Units)> ImportedAsync()
    {
        var (id, _, developer) = await CreateApprovedCompanyAsync(CompanyType.Developer, "Sheet Homes");
        var project = await ReadAsync<ProjectDto>(await developer.PostAsJsonAsync($"{Dev}/projects", new SaveProjectRequest(
            $"Sheet Park {Guid.NewGuid():N}"[..22], ProjectType.Residential, "Cairo", "New Cairo", "A <b>green</b> compound", "Club", null, 10m, 6)));
        await ConfirmAsync(developer, (await UploadAsync(developer, project.Id, Sheet)).Id);
        (await developer.PostAsJsonAsync($"{Dev}/projects/{project.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published))).EnsureSuccessStatusCode();
        var units = (await developer.GetFromJsonAsync<Platform.Modules.Catalog.Application.PagedResult<UnitDto>>($"{Dev}/units?projectId={project.Id}"))!.Items.OrderBy(u => u.Code).ToList();
        return (id, developer, project, units);
    }

    [Fact]
    public async Task Sheet_ShouldBringCommissionYearsAndPhotos_ToEveryUnit()
    {
        var (_, developer, project, units) = await ImportedAsync();
        units[0].CommissionPercent.ShouldBe(3.5m);
        units[0].InstallmentYears.ShouldBe(8);
        units[1].CommissionPercent.ShouldBeNull();
        (await developer.GetFromJsonAsync<List<CatalogAssetDto>>($"{Dev}/assets?ownerKind=3&ownerId={units[0].Id}"))!.Select(a => a.SignedUrl).ShouldBe([Photo, "https://img.example.com/a-2.jpg"]);

        // The same file again changes nothing, and new links replace the old ones.
        (await UploadAsync(developer, project.Id, Sheet)).UnchangedCount.ShouldBe(2);
        await ConfirmAsync(developer, (await UploadAsync(developer, project.Id, Sheet.Replace("/a-2.jpg", "/a-3.jpg"))).Id);
        (await developer.GetFromJsonAsync<List<CatalogAssetDto>>($"{Dev}/assets?ownerKind=3&ownerId={units[0].Id}"))!.Select(a => a.SignedUrl).ShouldBe([Photo, "https://img.example.com/a-3.jpg"]);
    }

    [Theory]
    [InlineData("ZK-9,5000000,100,3,8,http://img.example.com/a.jpg", "IMAGES_INVALID")]
    [InlineData("ZK-9,5000000,100,3,8,javascript:alert(1)", "IMAGES_INVALID")]
    [InlineData("ZK-9,5000000,100,120,8,", "COMMISSION_INVALID")]
    public async Task Sheet_ShouldRefuseUnsafeLinksAndImpossibleCommissions(string row, string error)
    {
        var (_, _, developer) = await CreateApprovedCompanyAsync();
        var (project, _) = await PublishProjectAsync(developer, "Bad Sheet");
        var import = await UploadAsync(developer, project.Id, Sheet.Split('\n')[0] + "\n" + row + "\n");
        import.Rows.Single().ErrorCode.ShouldBe(error);
    }

    [Fact]
    public async Task CommissionOfTheUnit_ShouldReachTheBroker_AndTheCommissionRecord()
    {
        var (_, developer, project, units) = await ImportedAsync();
        var (brokerageId, _, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);

        (await broker.GetFromJsonAsync<MarketplaceUnitDetail>($"/api/v1/marketplace/units/{units[0].Id}"))!.Summary.Commission.ShouldBe(new MarketplaceUnitCommission(3.5m, 210_000m, 0m));
        (await broker.GetStringAsync($"/api/v1/marketplace/units/{units[0].Id}")).ShouldNotContain("nitCommissionPercent");

        var deal = await ReadAsync<DealDetailDto>(await developer.PostAsJsonAsync("/api/v1/crm/deals",
            new CreateDealRequest(project.Id, units[0].Id, brokerageId, null, "Buyer", "01000011122", 6_000_000m)));
        var preview = await ReadAsync<CommissionCalculationPreviewDto>(await developer.PostAsJsonAsync("/api/v1/commissions/preview", new PreviewCommissionRequest(deal.Summary.Id)));
        preview.TotalCommissionAmount.ShouldBe(210_000m);
    }

    [Fact]
    public async Task PublicLinks_ShouldShowTheUnitToAnyone_WithoutCodeCommissionOrContacts()
    {
        var (_, developer, project, units) = await ImportedAsync();
        var visitor = Factory.CreateClient();

        var page = (await visitor.GetFromJsonAsync<PublicProjectDto>($"/api/v1/public/projects/{project.Id}"))!;
        page.Units!.Select(u => u.Price).ShouldBe([6_000_000m, 7_000_000m]);
        page.Units![0].CoverUrl.ShouldBe(Photo);

        var raw = await visitor.GetStringAsync($"/api/v1/public/units/{units[0].Id}");
        raw.ShouldNotContain("ZK-1");
        raw.ShouldNotContain("ommission");
        var unit = (await visitor.GetFromJsonAsync<PublicUnitDto>($"/api/v1/public/units/{units[0].Id}"))!;
        unit.Price.ShouldBe(6_000_000m);
        unit.InstallmentYears.ShouldBe(8);
        unit.Photos.ShouldBe([Photo, "https://img.example.com/a-2.jpg"]);

        // A unit for VIP partners only has no public page, although its project has one.
        (await developer.PatchAsJsonAsync($"{Dev}/units/{units[0].Id}/visibility", new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly))).EnsureSuccessStatusCode();
        (await visitor.GetAsync($"/api/v1/public/units/{units[0].Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await visitor.GetFromJsonAsync<PublicProjectDto>($"/api/v1/public/projects/{project.Id}"))!.Units!.ShouldHaveSingleItem();
    }

    [Fact]
    public async Task WhatsAppPreview_ShouldDescribeTheUnit()
    {
        var (_, developer, project, units) = await ImportedAsync();
        var visitor = Factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        var message = await ReadAsync<WhatsAppMessage>(await developer.PostAsJsonAsync($"{Dev}/whatsapp-broadcast/generate", new WhatsAppRequest(project.Id, "ar", units[0].Id)));
        message.Link.ShouldEndWith($"/u/{units[0].Id}");
        message.Text.ShouldContain("6,000,000");
        message.Text.ShouldNotContain("ZK-1");

        var html = await visitor.GetStringAsync($"/u/{units[0].Id}");
        html.ShouldContain(WebAppHostingFactory.PageMarker);
        html.ShouldContain("property=\"og:title\"");
        html.ShouldContain("6,000,000");
        html.ShouldContain($"/api/v1/public/units/{units[0].Id}/cover");
        (await visitor.GetAsync($"/api/v1/public/units/{units[0].Id}/cover")).Headers.Location!.ToString().ShouldBe(Photo);
        var projectHtml = await visitor.GetStringAsync($"/p/{project.Id}");
        projectHtml.ShouldContain(project.Name);
        projectHtml.ShouldNotContain("<b>green</b>");

        // A wrong link still opens the website, which says that the page is not available.
        (await visitor.GetAsync($"/u/{Guid.NewGuid()}")).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task BrokersShareText_ShouldCarryTheLink_OnlyWhenThePageIsOpen()
    {
        var (_, developer, _, units) = await ImportedAsync();
        var (brokerageId, _, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        (await broker.GetFromJsonAsync<MarketplaceUnitShareCard>($"/api/v1/marketplace/units/{units[0].Id}/share-card"))!.ShareTextAr.ShouldContain($"/u/{units[0].Id}");

        (await developer.PostAsJsonAsync($"{Dev}/vip-partners", new AddVipPartnerRequest(brokerageId))).EnsureSuccessStatusCode();
        (await developer.PatchAsJsonAsync($"{Dev}/units/{units[0].Id}/visibility", new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly))).EnsureSuccessStatusCode();
        (await broker.GetFromJsonAsync<MarketplaceUnitShareCard>($"/api/v1/marketplace/units/{units[0].Id}/share-card"))!.ShareTextAr.ShouldNotContain("/u/");
    }

    [Fact]
    public async Task ChatLeadsAndDeals_ShouldNeedARegisteredAndApprovedCompany()
    {
        var (developerId, _, project, units) = await ImportedAsync();
        var (_, _, notApproved) = await RegisterAsync(CompanyType.Brokerage);
        var requests = new (string Path, object Body)[]
        {
            ("/api/v1/crm/leads", new RegisterLeadRequest(developerId, project.Id, units[0].Id, "Mona Fathy", "01012345678")),
            ("/api/v1/crm/deals/offers", new OfferDealRequest(Guid.NewGuid())),
            ("/api/v1/chat/conversations", new { developerTenantId = developerId, projectId = project.Id, unitId = units[0].Id })
        };
        foreach (var (path, body) in requests)
        {
            (await Factory.CreateClient().PostAsJsonAsync(path, body)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized, path);
            (await notApproved.PostAsJsonAsync(path, body)).StatusCode.ShouldBe(HttpStatusCode.Forbidden, path);
        }
    }

    private sealed class AiReader : IColumnMappingAdvisor
    {
        public Task<ColumnMapping> SuggestMappingAsync(Guid tenantId, IReadOnlyList<string> headers, IReadOnlyList<IReadOnlyList<string>> sampleRows, CancellationToken ct = default)
            => Task.FromResult(new ColumnMapping(new Dictionary<string, string> { [SheetFields.Code] = headers[0], [SheetFields.Price] = headers[1], [SheetFields.Area] = headers[2] }, ByAi: true));
    }

    [Fact]
    public async Task Import_ShouldSayWhetherTheAiReadTheColumns()
    {
        var (_, email, developer) = await CreateApprovedCompanyAsync();
        var (project, _) = await PublishProjectAsync(developer, "AI Sheet");
        (await UploadAsync(developer, project.Id, Sheet)).ReadByAi.ShouldBeFalse();

        await using var withAi = Factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<IColumnMappingAdvisor>();
            services.AddScoped<IColumnMappingAdvisor, AiReader>();
        }));
        var client = withAi.CreateClient();
        client.DefaultRequestHeaders.Authorization = developer.DefaultRequestHeaders.Authorization;
        foreach (var header in developer.DefaultRequestHeaders.Where(h => h.Key != "Authorization"))
        {
            client.DefaultRequestHeaders.TryAddWithoutValidation(header.Key, header.Value);
        }

        var import = await UploadAsync(client, project.Id, "xx,yy,zz\nB-1,5000000,120\n");
        import.ReadByAi.ShouldBeTrue();
        import.NewCount.ShouldBe(1);
        email.ShouldNotBeEmpty();
    }
}

using System.Net;
using System.Net.Http.Json;
using System.Text;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Application.Import;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Modules.Identity.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;
using UnitPage = Platform.Modules.Catalog.Application.PagedResult<Platform.Modules.Catalog.Application.UnitDto>;

namespace Platform.IntegrationTests;

/// <summary>Phase 8 through the API: projects, units, price sheets, visibility and WhatsApp messages.</summary>
public sealed class CatalogApiTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    private const string Dev = "/api/v1/developer";

    [Fact]
    public async Task Overview_ShouldCountRealProjectsAndUnits()
    {
        var (owner, project) = await ProjectAsync();
        var first = await UnitAsync(owner, project, "A-1", 5_000_000);
        await UnitAsync(owner, project, "A-2", 7_000_000);
        await PatchAsync<UnitDto>(owner, $"units/{first.Id}/status", new SetUnitStatusRequest(UnitStatus.Sold, first.RowVersion));

        var overview = (await owner.GetFromJsonAsync<OverviewDto>($"{Dev}/overview"))!;
        overview.Projects.ShouldBe(1);
        overview.PublishedProjects.ShouldBe(1);
        overview.Units.ShouldBe(new UnitCounts(1, 0, 1, 0));
        overview.AvailableValue.ShouldBe(7_000_000);
        overview.RecentChanges.Single().NewStatus.ShouldBe(UnitStatus.Sold);
    }

    [Fact]
    public async Task PriceChange_ShouldKeepHistory_AndRejectAnOldVersion()
    {
        var (owner, project) = await ProjectAsync();
        var unit = await UnitAsync(owner, project, "A-1", 5_000_000);
        var updated = await PatchAsync<UnitDto>(owner, $"units/{unit.Id}/price", new SetPriceRequest(5_500_000, unit.RowVersion));
        updated.Price.ShouldBe(5_500_000);

        var stale = await owner.PatchAsJsonAsync($"{Dev}/units/{unit.Id}/price", new SetPriceRequest(1, unit.RowVersion));
        stale.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await ErrorCodeAsync(stale)).ShouldBe("UNIT_ROWVERSION_CONFLICT");

        var history = (await owner.GetFromJsonAsync<UnitHistoryDto>($"{Dev}/units/{unit.Id}/history"))!;
        history.Prices.Single().OldPrice.ShouldBe(5_000_000);
        history.Prices.Single().NewPrice.ShouldBe(5_500_000);
        (await AuditActionsAsync(unit.Id)).ShouldContain("UNIT_PRICE_CHANGED");
    }

    [Fact]
    public async Task TwoPeopleReservingTheSameUnit_ShouldEndWithOneReservation()
    {
        var (owner, project) = await ProjectAsync();
        var unit = await UnitAsync(owner, project, "A-1", 5_000_000);

        var attempts = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ =>
            owner.PatchAsJsonAsync($"{Dev}/units/{unit.Id}/status", new SetUnitStatusRequest(UnitStatus.Reserved, unit.RowVersion))));

        attempts.Count(r => r.StatusCode == HttpStatusCode.OK).ShouldBe(1);
        attempts.Count(r => r.StatusCode == HttpStatusCode.Conflict).ShouldBe(4);
        (await owner.GetFromJsonAsync<UnitHistoryDto>($"{Dev}/units/{unit.Id}/history"))!.Statuses.Count.ShouldBe(1);
    }

    [Fact]
    public async Task Names_AndCodes_ShouldBeUnique_AndValuesChecked()
    {
        var (owner, project) = await ProjectAsync();
        (await ErrorCodeAsync(await owner.PostAsJsonAsync($"{Dev}/projects", Details(project.Name)))).ShouldBe("PROJECT_NAME_TAKEN");

        await UnitAsync(owner, project, "A-1", 1_000_000);
        (await ErrorCodeAsync(await owner.PostAsJsonAsync($"{Dev}/units", new CreateUnitRequest(project.Id, "A-1", UnitType.Villa, 100, 1)))).ShouldBe("UNIT_CODE_TAKEN");
        (await owner.PostAsJsonAsync($"{Dev}/units", new CreateUnitRequest(project.Id, "A-2", UnitType.Villa, 0, -1))).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task ReservedUnits_ShouldProtectTheirProjectFromDeletion()
    {
        var (owner, project) = await ProjectAsync();
        var unit = await UnitAsync(owner, project, "A-1", 1_000_000);
        unit = await PatchAsync<UnitDto>(owner, $"units/{unit.Id}/status", new SetUnitStatusRequest(UnitStatus.Reserved, unit.RowVersion));
        (await owner.DeleteAsync($"{Dev}/projects/{project.Id}")).StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await owner.DeleteAsync($"{Dev}/units/{unit.Id}")).StatusCode.ShouldBe(HttpStatusCode.Conflict);

        await PatchAsync<UnitDto>(owner, $"units/{unit.Id}/status", new SetUnitStatusRequest(UnitStatus.Available, unit.RowVersion));
        (await owner.DeleteAsync($"{Dev}/projects/{project.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await owner.GetFromJsonAsync<UnitPage>($"{Dev}/units"))!.TotalCount.ShouldBe(0);
    }

    [Fact]
    public async Task AnotherCompany_ShouldSeeAndChangeNothing()
    {
        var (owner, project) = await ProjectAsync();
        var unit = await UnitAsync(owner, project, "A-1", 1_000_000);
        var import = await UploadAsync(owner, project, "unit code,price,area\nA-1,2000000,100");
        var (other, _) = await ProjectAsync();

        (await other.GetAsync($"{Dev}/projects/{project.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await other.PatchAsJsonAsync($"{Dev}/units/{unit.Id}/price", new SetPriceRequest(1, unit.RowVersion))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await other.GetAsync($"{Dev}/price-sheet-imports/{import.Id}/preview")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await other.PostAsJsonAsync($"{Dev}/price-sheet-imports/{import.Id}/confirm", new ConfirmImportRequest())).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await PostFileAsync(other, project, "x.csv", "code,price\nB-1,1"u8.ToArray())).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        var brokerage = (await CreateApprovedCompanyAsync(CompanyType.Brokerage)).Owner;
        (await brokerage.GetAsync($"{Dev}/profile")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await brokerage.GetAsync($"{Dev}/projects")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task ArabicExcel_ShouldPreviewFirst_ThenCommitWithHistory()
    {
        var (owner, project) = await ProjectAsync();
        var existing = await UnitAsync(owner, project, "A-101", 7_500_000);
        await UnitAsync(owner, project, "A-999", 1_000_000);

        var sheet = Excel(
            ["قائمة أسعار ديسمبر"],
            ["كود الوحدة", "النوع", "المساحة م2", "سعر المتر", "السعر الإجمالي", "المقدم", "حالة الوحدة"],
            ["A-101", "شقة 3 غرف", 165, 48_000, 7_900_000, "10%", "متاح"],
            ["V-12", "فيلا", "٣٢٠ م2", 76_000, "٢٤٬٥٠٠٬٠٠٠ جنيه", 2_450_000, "محجوز"]);
        var response = await PostFileAsync(owner, project, "أسعار.xlsx", sheet);
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var preview = (await response.Content.ReadFromJsonAsync<ImportDto>())!;

        (preview.NewCount, preview.ChangedCount, preview.ErrorCount, preview.MissingFromFileCount).ShouldBe((1, 1, 0, 1));
        preview.Rows[0].Changes.ShouldContain(new FieldChange("price", "7500000", "7900000"));
        preview.Rows[0].Changes.ShouldContain(new FieldChange("downPayment", null, "790000"));
        (await owner.GetFromJsonAsync<UnitDto>($"{Dev}/units/{existing.Id}"))!.Price.ShouldBe(7_500_000, "a preview must not touch units");

        var confirmed = await ConfirmAsync(owner, preview.Id);
        confirmed.Status.ShouldBe(ImportStatus.Committed);
        (await ConfirmAsync(owner, preview.Id)).Status.ShouldBe(ImportStatus.Committed, "a second press changes nothing");

        var units = (await owner.GetFromJsonAsync<UnitPage>($"{Dev}/units"))!.Items;
        units.Count.ShouldBe(3);
        var villa = units.Single(u => u.Code == "V-12");
        (villa.Type, villa.AreaSqm, villa.Price, villa.Status).ShouldBe((UnitType.Villa, 320m, 24_500_000m, UnitStatus.Reserved));
        (await owner.GetFromJsonAsync<UnitHistoryDto>($"{Dev}/units/{existing.Id}/history"))!.Prices.Single().Source.ShouldBe(ChangeSource.Import);
        (await AuditActionsAsync(existing.Id)).ShouldContain("UNIT_PRICE_CHANGED");
    }

    [Fact]
    public async Task Confirm_ShouldUndoEverything_WhenOneUnitChangedAfterThePreview()
    {
        var (owner, project) = await ProjectAsync();
        var units = new List<UnitDto>();
        for (var i = 1; i <= 6; i++)
        {
            units.Add(await UnitAsync(owner, project, $"A-{i}", 1_000_000));
        }

        var import = await UploadAsync(owner, project, "code;price;area\n" + string.Join('\n', units.Select(u => $"{u.Code};2000000;100")) + "\nNEW-1;3000000;120");
        await PatchAsync<UnitDto>(owner, $"units/{units[4].Id}/price", new SetPriceRequest(1_500_000, units[4].RowVersion));

        var response = await owner.PostAsJsonAsync($"{Dev}/price-sheet-imports/{import.Id}/confirm", new ConfirmImportRequest());
        response.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await response.Content.ReadAsStringAsync()).ShouldContain("row 6");

        var after = (await owner.GetFromJsonAsync<UnitPage>($"{Dev}/units"))!.Items;
        after.Count.ShouldBe(6);
        after.Count(u => u.Price == 1_000_000).ShouldBe(5);
    }

    [Fact]
    public async Task Confirm_ShouldUndoEverything_WhenTheDatabaseRejectsOneRow()
    {
        var (owner, project) = await ProjectAsync();
        var unit = await UnitAsync(owner, project, "A-1", 1_000_000);
        var import = await UploadAsync(owner, project, "code,price,area\nA-1,2000000,100\nB-1,3000000,100");
        await UnitAsync(owner, project, "B-1", 9_000_000); // A colleague adds the same code after the preview.

        (await owner.PostAsJsonAsync($"{Dev}/price-sheet-imports/{import.Id}/confirm", new ConfirmImportRequest())).StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await owner.GetFromJsonAsync<UnitDto>($"{Dev}/units/{unit.Id}"))!.Price.ShouldBe(1_000_000);
        (await owner.GetFromJsonAsync<UnitHistoryDto>($"{Dev}/units/{unit.Id}/history"))!.Prices.ShouldBeEmpty();
    }

    [Fact]
    public async Task Formulas_AndBadRows_ShouldBeReported_AndSkippedOnlyOnRequest()
    {
        var (owner, project) = await ProjectAsync();
        var import = await UploadAsync(owner, project,
            "code,price,area,status\n\"=CMD|' /C calc'!A0\",1000000,100,available\n+HYPERLINK(1),1000000,100,available\nA-1,abc,100,available\nA-2,1000000,100,weird\nA-3,1000000,100,available\nA-3,2000000,100,available");
        import.Rows.Select(r => r.ErrorCode).ShouldBe(["FORMULA_NOT_ALLOWED", "FORMULA_NOT_ALLOWED", "PRICE_INVALID", "STATUS_UNKNOWN", null, "DUPLICATE_CODE"]);

        var refused = await owner.PostAsJsonAsync($"{Dev}/price-sheet-imports/{import.Id}/confirm", new ConfirmImportRequest());
        (await ErrorCodeAsync(refused)).ShouldBe("IMPORT_HAS_ERRORS");
        await ConfirmAsync(owner, import.Id, skipErrors: true);
        (await owner.GetFromJsonAsync<UnitPage>($"{Dev}/units"))!.Items.Single().Code.ShouldBe("A-3");
    }

    [Fact]
    public async Task DamagedOrForeignFiles_ShouldBeRefused()
    {
        var (owner, project) = await ProjectAsync();
        (await ErrorCodeAsync(await PostFileAsync(owner, project, "a.xlsx", "not a zip"u8.ToArray()))).ShouldBe("SHEET_UNREADABLE");
        (await ErrorCodeAsync(await PostFileAsync(owner, project, "a.exe", "MZ"u8.ToArray()))).ShouldBe("SHEET_UNREADABLE");
        (await ErrorCodeAsync(await PostFileAsync(owner, project, "a.csv", "code,price"u8.ToArray()))).ShouldBe("SHEET_EMPTY");
        var long_ = "code,price,area\n" + string.Join('\n', Enumerable.Range(1, SheetReader.MaxRows + 1).Select(i => $"A-{i},1,1"));
        (await ErrorCodeAsync(await PostFileAsync(owner, project, "a.csv", Encoding.UTF8.GetBytes(long_)))).ShouldBe("SHEET_TOO_LARGE");
    }

    [Fact]
    public async Task ReopeningASoldUnit_ShouldWarn_AndAWrongColumnShouldBeCorrectable()
    {
        var (owner, project) = await ProjectAsync();
        var unit = await UnitAsync(owner, project, "A-1", 1_000_000);
        await PatchAsync<UnitDto>(owner, $"units/{unit.Id}/status", new SetUnitStatusRequest(UnitStatus.Sold, unit.RowVersion));

        const string csv = "code,area,status,offer\nA-1,100,available,1200000";
        var import = await UploadAsync(owner, project, csv);
        import.Rows.Single().ReopensUnit.ShouldBeTrue();
        import.Mapping.ShouldNotContainKey("price");

        var mapping = new Dictionary<string, string>(import.Mapping) { ["price"] = "offer" };
        var response = await owner.PutAsJsonAsync($"{Dev}/price-sheet-imports/{import.Id}/mapping", mapping);
        (await response.Content.ReadFromJsonAsync<ImportDto>())!.Rows.Single().Changes.ShouldContain(new FieldChange("price", "1000000", "1200000"));
        await ConfirmAsync(owner, import.Id);

        (await UploadAsync(owner, project, csv)).Mapping["price"].ShouldBe("offer", "the same layout keeps the confirmed mapping");
    }

    [Fact]
    public async Task EarlyAccess_ShouldNeedADuration_AndTurnPublicByItself()
    {
        var (owner, project) = await ProjectAsync();
        var unit = await UnitAsync(owner, project, "A-1", 1_000_000);
        (await owner.PatchAsJsonAsync($"{Dev}/units/{unit.Id}/visibility", new SetVisibilityRequest(VisibilityMode.PlatformVipEarlyAccess, 5))).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var early = await PatchAsync<UnitDto>(owner, $"units/{unit.Id}/visibility", new SetVisibilityRequest(VisibilityMode.PlatformVipEarlyAccess, 24));
        early.EarlyAccessEndsAtUtc!.Value.ShouldBe(DateTime.UtcNow.AddHours(24), TimeSpan.FromMinutes(5));

        await ReleaseAsync(TimeSpan.FromHours(23));
        (await owner.GetFromJsonAsync<UnitDto>($"{Dev}/units/{unit.Id}"))!.VisibilityMode.ShouldBe(VisibilityMode.PlatformVipEarlyAccess);
        await ReleaseAsync(TimeSpan.FromHours(25));
        (await owner.GetFromJsonAsync<UnitDto>($"{Dev}/units/{unit.Id}"))!.VisibilityMode.ShouldBe(VisibilityMode.Public);
        (await AuditActionsAsync(unit.Id)).ShouldContain("EARLY_ACCESS_ENDED");
    }

    [Fact]
    public async Task VipPartners_ShouldBeApprovedBrokerages_FoundByName()
    {
        var name = $"Nile {Guid.NewGuid():N}"[..14];
        var brokerage = await CreateApprovedCompanyAsync(CompanyType.Brokerage, name);
        var (owner, _) = await ProjectAsync();

        (await owner.GetFromJsonAsync<List<CompanyListing>>($"{Dev}/vip-partners/search?name=N"))!.ShouldBeEmpty();
        (await owner.GetFromJsonAsync<List<CompanyListing>>($"{Dev}/vip-partners/search?name={Uri.EscapeDataString(name)}"))!.Single().Id.ShouldBe(brokerage.CompanyId);
        (await owner.PostAsJsonAsync($"{Dev}/vip-partners", new AddVipPartnerRequest(Guid.NewGuid()))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await owner.PostAsJsonAsync($"{Dev}/vip-partners", new AddVipPartnerRequest(brokerage.CompanyId))).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await owner.GetFromJsonAsync<List<VipPartnerDto>>($"{Dev}/vip-partners"))!.Single().Name.ShouldBe(name);
        await owner.DeleteAsync($"{Dev}/vip-partners/{brokerage.CompanyId}");
        (await owner.GetFromJsonAsync<List<VipPartnerDto>>($"{Dev}/vip-partners"))!.ShouldBeEmpty();
    }

    [Fact]
    public async Task WhatsApp_ShouldShareOnlyWhatEveryoneMaySee()
    {
        var (owner, project) = await ProjectAsync();
        await UnitAsync(owner, project, "OPEN-1", 6_000_000);
        var secret = await UnitAsync(owner, project, "SECRET-1", 2_000_000);
        await PatchAsync<UnitDto>(owner, $"units/{secret.Id}/visibility", new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly));

        var message = await MessageAsync(owner, project, "ar");
        message.Text.ShouldContain("6,000,000");
        message.Text.ShouldContain("عدد الوحدات المتاحة: 1");
        message.Text.ShouldNotContain("2,000,000");
        message.Text.ShouldNotContain("OPEN-1");
        message.Text.ShouldNotContain("SECRET-1");
        message.Text.ShouldEndWith($"/p/{project.Id}");
        (await MessageAsync(owner, project, "en")).Text.ShouldContain("Prices from EGP 6,000,000");

        var anonymous = Factory.CreateClient();
        (await anonymous.GetFromJsonAsync<PublicProjectDto>($"/api/v1/public/projects/{project.Id}"))!.FromPrice.ShouldBe(6_000_000);

        await PatchAsync<ProjectDto>(owner, $"projects/{project.Id}/visibility", new SetVisibilityRequest(VisibilityMode.SummaryOnly));
        (await MessageAsync(owner, project, "ar")).Text.ShouldNotContain("عدد الوحدات");

        await PatchAsync<ProjectDto>(owner, $"projects/{project.Id}/visibility", new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly));
        (await ErrorCodeAsync(await owner.PostAsJsonAsync($"{Dev}/whatsapp-broadcast/generate", new WhatsAppRequest(project.Id, "ar")))).ShouldBe("CONTENT_NOT_PUBLIC");
        (await anonymous.GetAsync($"/api/v1/public/projects/{project.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Profile_ShouldSave_AndIgnoreFieldsThatAreNotTheirs()
    {
        var (owner, _) = await ProjectAsync();
        var response = await owner.PutAsJsonAsync($"{Dev}/profile", new { about = "We build.", website = "https://example.com", isPlatformVip = true, companyName = "Hacked" });
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var profile = (await owner.GetFromJsonAsync<ProfileDto>($"{Dev}/profile"))!;
        (profile.About, profile.CompanyName).ShouldBe(("We build.", "Review Co"));
        (await owner.PutAsJsonAsync($"{Dev}/profile", new { website = "javascript:alert(1)" })).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await owner.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!.ShouldNotBeNull();
    }

    [Fact]
    public async Task BulkUpdate_ShouldUpdatePricesAndStatusesAtomically_AndProtectSoldUnits()
    {
        var (owner, project) = await ProjectAsync();
        var u1 = await UnitAsync(owner, project, "BK-1", 4_000_000);
        var u2 = await UnitAsync(owner, project, "BK-2", 6_000_000);
        await PatchAsync<UnitDto>(owner, $"units/{u2.Id}/status", new SetUnitStatusRequest(UnitStatus.Sold, u2.RowVersion));

        // Reopening a sold unit without allowReopenSold must fail atomically without modifying u1
        var blocked = await owner.PostAsJsonAsync($"{Dev}/units/bulk-update", new BulkUpdateUnitsRequest([u1.Id, u2.Id], PricePercentDelta: 10, Status: UnitStatus.Available));
        blocked.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await ErrorCodeAsync(blocked)).ShouldBe("SOLD_UNIT_REOPEN_BLOCKED");
        (await owner.GetFromJsonAsync<UnitDto>($"{Dev}/units/{u1.Id}"))!.Price.ShouldBe(4_000_000);

        // Price-only +10% across both units succeeds atomically and logs price history
        var ok = await owner.PostAsJsonAsync($"{Dev}/units/bulk-update", new BulkUpdateUnitsRequest([u1.Id, u2.Id], PricePercentDelta: 10));
        ok.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await owner.GetFromJsonAsync<UnitDto>($"{Dev}/units/{u1.Id}"))!.Price.ShouldBe(4_400_000);
        (await owner.GetFromJsonAsync<UnitDto>($"{Dev}/units/{u2.Id}"))!.Price.ShouldBe(6_600_000);
        (await owner.GetFromJsonAsync<UnitHistoryDto>($"{Dev}/units/{u1.Id}/history"))!.Prices.Single().NewPrice.ShouldBe(4_400_000);
    }

    [Fact]
    public async Task PostsOffersMediaAndGrants_ShouldWorkEndToEnd()
    {
        var (owner, project) = await ProjectAsync();
        var unit = await UnitAsync(owner, project, "M-1", 5_000_000);
        var brokerage = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"Grant Co {Guid.NewGuid():N}"[..16]);

        // 1. Scheduled post auto-publishes when time passes
        var postResp = await owner.PostAsJsonAsync($"{Dev}/posts", new SavePostRequest("Launch News", "Body text", PostType.NewProject, project.Id));
        postResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var post = (await postResp.Content.ReadFromJsonAsync<PostDto>())!;
        (await owner.PostAsJsonAsync($"{Dev}/posts/{post.Id}/status", new SetPostStatusRequest(PostStatus.Scheduled, DateTime.UtcNow.AddHours(2)))).StatusCode.ShouldBe(HttpStatusCode.OK);
        await ReleaseAsync(TimeSpan.FromHours(3));
        (await owner.GetFromJsonAsync<PostDto>($"{Dev}/posts/{post.Id}"))!.Status.ShouldBe(PostStatus.Published);

        // 2. Offer create & stop
        var offerResp = await owner.PostAsJsonAsync($"{Dev}/offers", new SaveOfferRequest(project.Id, unit.Id, "Ramadan 5%", "Terms", 5, null, null, DateTime.UtcNow, DateTime.UtcNow.AddDays(10)));
        offerResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var offer = (await offerResp.Content.ReadFromJsonAsync<UnitOfferDto>())!;
        (await owner.PostAsync($"{Dev}/offers/{offer.Id}/stop", null)).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await owner.GetFromJsonAsync<List<UnitOfferDto>>($"{Dev}/offers?projectId={project.Id}"))!.Single().IsActive.ShouldBeFalse();

        // 3. Specific visibility grant
        var grantResp = await owner.PostAsJsonAsync($"{Dev}/visibility-grants", new AddVisibilityGrantRequest(VisibilityTargetKind.Unit, unit.Id, brokerage.CompanyId));
        grantResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var grant = (await grantResp.Content.ReadFromJsonAsync<VisibilityGrantDto>())!;
        (await owner.GetFromJsonAsync<List<VisibilityGrantDto>>($"{Dev}/visibility-grants?targetKind=2&targetId={unit.Id}"))!.Single().BrokerageId.ShouldBe(brokerage.CompanyId);
        (await owner.DeleteAsync($"{Dev}/visibility-grants/{grant.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // 4. Media asset presign + Magic Bytes check + attach + delete
        var presignBad = await owner.PostAsJsonAsync($"{Dev}/assets/presign", new PresignAssetRequest(CatalogAssetOwnerKind.Project, project.Id, CatalogAssetRole.BrochurePdf, "bad.pdf", "application/pdf", 16));
        var badUrl = (await presignBad.Content.ReadFromJsonAsync<PresignAssetResponse>())!;
        using (var fake = new ByteArrayContent("MZ fake exe data"u8.ToArray()))
        {
            fake.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("application/pdf");
            (await owner.PutAsync(badUrl.UploadUrl, fake)).StatusCode.ShouldBe(HttpStatusCode.OK);
        }
        (await ErrorCodeAsync(await owner.PostAsJsonAsync($"{Dev}/assets", new AttachAssetRequest(CatalogAssetOwnerKind.Project, project.Id, CatalogAssetRole.BrochurePdf, "bad.pdf", badUrl.StorageKey, "application/pdf", 16)))).ShouldBe("FILE_CONTENT_MISMATCH");

        var presignGood = await owner.PostAsJsonAsync($"{Dev}/assets/presign", new PresignAssetRequest(CatalogAssetOwnerKind.Project, project.Id, CatalogAssetRole.BrochurePdf, "brochure.pdf", "application/pdf", DocumentUploads.Pdf.Length));
        var goodUrl = (await presignGood.Content.ReadFromJsonAsync<PresignAssetResponse>())!;
        using (var pdf = new ByteArrayContent(DocumentUploads.Pdf))
        {
            pdf.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("application/pdf");
            (await owner.PutAsync(goodUrl.UploadUrl, pdf)).StatusCode.ShouldBe(HttpStatusCode.OK);
        }
        var attachResp = await owner.PostAsJsonAsync($"{Dev}/assets", new AttachAssetRequest(CatalogAssetOwnerKind.Project, project.Id, CatalogAssetRole.BrochurePdf, "brochure.pdf", goodUrl.StorageKey, "application/pdf", DocumentUploads.Pdf.Length));
        attachResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var asset = (await attachResp.Content.ReadFromJsonAsync<CatalogAssetDto>())!;
        (await owner.GetFromJsonAsync<List<CatalogAssetDto>>($"{Dev}/assets?ownerKind=2&ownerId={project.Id}"))!.Single().Id.ShouldBe(asset.Id);
        // A brochure is not a picture, so the project has no cover until an image is uploaded.
        (await owner.GetFromJsonAsync<ProjectDto>($"{Dev}/projects/{project.Id}"))!.CoverImageUrl.ShouldBeNull();
        (await owner.DeleteAsync($"{Dev}/assets/{asset.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        byte[] png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00];
        var presignCover = await owner.PostAsJsonAsync($"{Dev}/assets/presign", new PresignAssetRequest(CatalogAssetOwnerKind.Project, project.Id, CatalogAssetRole.Cover, "cover.png", "image/png", png.Length));
        var coverUpload = (await presignCover.Content.ReadFromJsonAsync<PresignAssetResponse>())!;
        using (var image = new ByteArrayContent(png))
        {
            image.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/png");
            (await owner.PutAsync(coverUpload.UploadUrl, image)).StatusCode.ShouldBe(HttpStatusCode.OK);
        }
        (await owner.PostAsJsonAsync($"{Dev}/assets", new AttachAssetRequest(CatalogAssetOwnerKind.Project, project.Id, CatalogAssetRole.Cover, "cover.png", coverUpload.StorageKey, "image/png", png.Length))).StatusCode.ShouldBe(HttpStatusCode.Created);

        var listed = (await owner.GetFromJsonAsync<List<ProjectDto>>($"{Dev}/projects"))!.Single(p => p.Id == project.Id);
        (await owner.GetByteArrayAsync(listed.CoverImageUrl)).ShouldBe(png);
    }

    [Fact]
    public async Task EarlyAccessReleaser_ShouldAggregateOutboxEventsPerProject_AndImportShouldRejectBadPercentOrFractionalRooms()
    {
        var (owner, project) = await ProjectAsync();
        var u1 = await UnitAsync(owner, project, "EA-1", 5_000_000);
        var u2 = await UnitAsync(owner, project, "EA-2", 6_000_000);
        await PatchAsync<UnitDto>(owner, $"units/{u1.Id}/visibility", new SetVisibilityRequest(VisibilityMode.PlatformVipEarlyAccess, 24));
        await PatchAsync<UnitDto>(owner, $"units/{u2.Id}/visibility", new SetVisibilityRequest(VisibilityMode.PlatformVipEarlyAccess, 24));

        await ReleaseAsync(TimeSpan.FromHours(25));
        using (var scope = Factory.Services.CreateScope())
        {
            scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
            var db = scope.ServiceProvider.GetRequiredService<CatalogDbContext>();
            var events = await db.OutboxMessages
                .Where(m => m.EventType == "catalog.project.updated" && m.PayloadJson.Contains(project.Id.ToString()) && m.PayloadJson.Contains("\"public\""))
                .ToListAsync();
            events.Count.ShouldBe(1, "expiring multiple units in one project must emit ONE aggregated notification event");
        }

        var badImport = await UploadAsync(owner, project,
            "code,price,area,down payment,bedrooms\nEA-1,,100,10%,3\nEA-2,6000000,100,150%,3\nEA-3,6000000,100,10%,2.5");
        badImport.Rows[0].ErrorCode.ShouldBeNull();
        badImport.Rows[0].Changes.ShouldContain(new FieldChange("downPayment", null, "500000"));
        badImport.Rows[1].ErrorCode.ShouldBe("DOWN_PAYMENT_INVALID");
        badImport.Rows[2].ErrorCode.ShouldBe("ROOMS_INVALID");
    }

    private static SaveProjectRequest Details(string name)
        => new(name, ProjectType.Residential, "Cairo", "New Cairo", null, null, new DateOnly(2028, 6, 1), 10, 8);

    private async Task<(HttpClient Owner, ProjectDto Project)> ProjectAsync()
    {
        var owner = (await CreateApprovedCompanyAsync()).Owner;
        var created = await owner.PostAsJsonAsync($"{Dev}/projects", Details("Palm Crest"));
        created.StatusCode.ShouldBe(HttpStatusCode.Created);
        var project = (await created.Content.ReadFromJsonAsync<ProjectDto>())!;
        project.Status.ShouldBe(ProjectStatus.Draft);
        var published = await owner.PostAsJsonAsync($"{Dev}/projects/{project.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published));
        return (owner, (await published.Content.ReadFromJsonAsync<ProjectDto>())!);
    }

    private static async Task<UnitDto> UnitAsync(HttpClient owner, ProjectDto project, string code, decimal price)
    {
        var response = await owner.PostAsJsonAsync($"{Dev}/units", new CreateUnitRequest(project.Id, code, UnitType.Apartment, 100, price));
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        return (await response.Content.ReadFromJsonAsync<UnitDto>())!;
    }

    private static async Task<T> PatchAsync<T>(HttpClient client, string path, object body)
    {
        var response = await client.PatchAsJsonAsync($"{Dev}/{path}", body);
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    private static Task<HttpResponseMessage> PostFileAsync(HttpClient client, ProjectDto project, string name, byte[] content)
        => client.PostAsync($"{Dev}/projects/{project.Id}/price-sheet-imports", new MultipartFormDataContent { { new ByteArrayContent(content), "file", name } });

    private static async Task<ImportDto> UploadAsync(HttpClient client, ProjectDto project, string csv)
    {
        var response = await PostFileAsync(client, project, "prices.csv", Encoding.UTF8.GetBytes(csv));
        response.StatusCode.ShouldBe(HttpStatusCode.Created, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<ImportDto>())!;
    }

    private static async Task<ImportDto> ConfirmAsync(HttpClient client, Guid id, bool skipErrors = false)
    {
        var response = await client.PostAsJsonAsync($"{Dev}/price-sheet-imports/{id}/confirm", new ConfirmImportRequest(skipErrors));
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<ImportDto>())!;
    }

    private static async Task<WhatsAppMessage> MessageAsync(HttpClient client, ProjectDto project, string language)
        => (await (await client.PostAsJsonAsync($"{Dev}/whatsapp-broadcast/generate", new WhatsAppRequest(project.Id, language))).Content.ReadFromJsonAsync<WhatsAppMessage>())!;

    private static byte[] Excel(params object[][] rows)
    {
        using var book = new XLWorkbook();
        book.AddWorksheet("Prices").Cell(1, 1).InsertData(rows);
        using var stream = new MemoryStream();
        book.SaveAs(stream);
        return stream.ToArray();
    }

    private async Task<List<string>> AuditActionsAsync(Guid entityId)
    {
        using var scope = Factory.Services.CreateScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
        var id = entityId.ToString();
        return await scope.ServiceProvider.GetRequiredService<CatalogDbContext>().AuditLogs.Where(a => a.EntityId == id).Select(a => a.Action).ToListAsync();
    }

    private async Task ReleaseAsync(TimeSpan later)
    {
        using var scope = Factory.Services.CreateScope();
        var services = scope.ServiceProvider;
        await new EarlyAccessReleaser(services.GetRequiredService<CatalogDbContext>(), services.GetRequiredService<TenantContext>(), new LaterClock(later)).ReleaseDueAsync();
    }

    private sealed class LaterClock(TimeSpan later) : IDateTimeProvider
    {
        public DateTime UtcNow => DateTime.UtcNow + later;
        public DateOnly UtcToday => DateOnly.FromDateTime(UtcNow);
    }
}

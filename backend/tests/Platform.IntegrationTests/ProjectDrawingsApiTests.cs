using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Application.Drawings;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;
using Platform.TestSupport;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>Stands in for the webhook of the AI team and keeps every request.</summary>
public sealed class DrawingReader : HttpMessageHandler
{
    public List<(HttpRequestMessage Request, string Body)> Requests { get; } = [];
    public HttpStatusCode Answer { get; set; } = HttpStatusCode.OK;

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Requests.Add((request, await request.Content!.ReadAsStringAsync(cancellationToken)));
        return new HttpResponseMessage(Answer);
    }
}

public sealed class DrawingsFactory : FoundationWebApplicationFactory
{
    public const string Secret = "test-only-drawings-secret";
    public DrawingReader Reader { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("AI_DRAWINGS_WEBHOOK_URL", "https://n8n.example.com/webhook/drawings");
        builder.UseSetting("AI_DRAWINGS_HMAC_SECRET", Secret);
        builder.ConfigureServices(services => services.AddHttpClient(DrawingSender.HttpClientName).ConfigurePrimaryHttpMessageHandler(() => Reader));
    }
}

/// <summary>A developer adds a sheet and a PDF; the pages go out, the answers come back, and brokers see the drawing of each unit.</summary>
public sealed class ProjectDrawingsApiTests(DrawingsFactory factory) : CompanyApiTests(factory), IClassFixture<DrawingsFactory>
{
    private const string Dev = "/api/v1/developer";
    private const string Hook = "/api/v1/webhooks/ai/drawings";
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10, 0x4A, 0x46, 0x49, 0x46, 0, 1];
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull };

    private async Task<(HttpClient Developer, ProjectDto Project)> DeveloperAsync()
    {
        var (_, _, developer) = await CreateApprovedCompanyAsync();
        var (project, _) = await PublishProjectAsync(developer, $"Drawn {Guid.NewGuid():N}"[..20]);
        return (developer, project);
    }

    private static async Task<UnitDto> UnitAsync(HttpClient developer, Guid projectId, string code, string? model, int bedrooms = 3, string? building = null)
        => await ReadAsync<UnitDto>(await developer.PostAsJsonAsync($"{Dev}/units",
            new CreateUnitRequest(projectId, code, UnitType.Apartment, 120m, 6_000_000m, Bedrooms: bedrooms, Bathrooms: 2, Extras: new UnitExtras(ModelCode: model, Building: building))));

    private static async Task<StartedDrawings> StartAsync(HttpClient developer, Guid projectId, int pages, string name = "palm.pdf", byte[]? content = null)
    {
        var bytes = content ?? Jpeg;
        var started = await ReadAsync<StartedDrawings>(await developer.PostAsJsonAsync($"{Dev}/projects/{projectId}/drawings", new StartDrawingsRequest(name,
            [.. Enumerable.Range(1, pages).Select(n => new NewDrawingPage(n, SampleDrawing.Width, SampleDrawing.Height, bytes.Length, $"text {n}"))])));
        foreach (var page in started.Pages)
        {
            using var body = new ByteArrayContent(bytes);
            body.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
            (await developer.PutAsync(page.Upload.UploadUrl, body)).StatusCode.ShouldBe(HttpStatusCode.OK);
        }

        return started;
    }

    private static async Task<StartedDrawings> UploadAsync(HttpClient developer, Guid projectId, int pages, string name = "palm.pdf")
    {
        var started = await StartAsync(developer, projectId, pages, name);
        (await developer.PostAsync($"{Dev}/drawings/{started.JobId}/finish", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        return started;
    }

    private async Task SendAsync()
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<DrawingSender>().SendDueAsync();
    }

    private List<(HttpRequestMessage Request, string Body)> SentFor(Guid jobId) => factory.Reader.Requests.Where(r => r.Body.Contains(jobId.ToString())).ToList();

    private Task<HttpResponseMessage> AnswerAsync(object result, string secret = DrawingsFactory.Secret, long late = 0, string key = "drawings")
        => PostRawAsync(JsonSerializer.Serialize(result, Json), secret, late, key);

    private Task<HttpResponseMessage> PostRawAsync(string body, string secret = DrawingsFactory.Secret, long late = 0, string key = "drawings")
    {
        var seconds = DateTimeOffset.UtcNow.ToUnixTimeSeconds() - late;
        var request = new HttpRequestMessage(HttpMethod.Post, Hook) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        request.Headers.Add(WebhookSigning.KeyHeader, key);
        request.Headers.Add(WebhookSigning.TimestampHeader, seconds.ToString(CultureInfo.InvariantCulture));
        request.Headers.Add(WebhookSigning.SignatureHeader, WebhookSigning.Sign(secret, seconds, body));
        return Factory.CreateClient().SendAsync(request);
    }

    private static DrawingResult Result(StartedDrawings job, int page, params DrawingItem[] items)
        => new("drawings.page.result", job.JobId, job.Pages[page].PageId, "ok", null, items);

    private static async Task<ProjectDrawingsDto> DrawingsAsync(HttpClient developer, Guid projectId)
        => (await developer.GetFromJsonAsync<ProjectDrawingsDto>($"{Dev}/projects/{projectId}/drawings"))!;

    private async Task PassMinutesAsync(Guid jobId, int minutes)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
        await scope.ServiceProvider.GetRequiredService<CatalogDbContext>().Database
            .ExecuteSqlAsync($"UPDATE cat.DrawingPages SET SentAtUtc = DATEADD(MINUTE, {-minutes}, SentAtUtc) WHERE JobId = {jobId}");
    }

    [Fact]
    public async Task Page_ShouldGoOutSigned_WithTheModelsOfTheSheet_AndNoPrice()
    {
        var (developer, project) = await DeveloperAsync();
        await UnitAsync(developer, project.Id, "U-1", "A 1", building: "B-3");
        await UnitAsync(developer, project.Id, "U-2", "a-1");
        var job = await UploadAsync(developer, project.Id, 2);
        await SendAsync();
        await SendAsync();

        var sent = SentFor(job.JobId);
        sent.Count.ShouldBe(2, "a page is not sent again while its answer may still come");
        var (request, body) = sent[0];
        string Header(string name) => request.Headers.GetValues(name).Single();
        WebhookSigning.IsValid(DrawingsFactory.Secret, Header(WebhookSigning.TimestampHeader), Header(WebhookSigning.SignatureHeader), body, DateTime.UtcNow).ShouldBeTrue();
        Header(WebhookSigning.KeyHeader).ShouldBe("drawings");

        var page = JsonDocument.Parse(body).RootElement;
        page.GetProperty("eventType").GetString().ShouldBe("drawings.page.read");
        page.GetProperty("resultUrl").GetString().ShouldEndWith(Hook);
        page.GetProperty("page").GetProperty("text").GetString().ShouldBe("text 1");
        page.GetProperty("project").GetProperty("buildings")[0].GetString().ShouldBe("B-3");
        var model = page.GetProperty("project").GetProperty("models").EnumerateArray().Single(m => m.GetProperty("units").GetInt32() == 2);
        model.GetProperty("bedrooms")[0].GetInt32().ShouldBe(3);
        body.ShouldNotContain("6000000");
        body.ShouldNotContain("price", Case.Insensitive);

        var image = new Uri(page.GetProperty("image").GetProperty("url").GetString()!);
        image.IsAbsoluteUri.ShouldBeTrue();
        (await Factory.CreateClient().GetByteArrayAsync(image.PathAndQuery)).ShouldBe(Jpeg);
        (await DrawingsAsync(developer, project.Id)).Jobs.Single().Pages.ShouldAllBe(p => p.Status == DrawingPageStatus.Sent);
    }

    [Fact]
    public async Task Answer_ShouldGiveEveryUnitItsDrawing_AndBrokersTheMap()
    {
        var (developer, project) = await DeveloperAsync();
        var unit = await UnitAsync(developer, project.Id, "U-1", "a 1", building: "b 3");
        var other = await UnitAsync(developer, project.Id, "U-2", "Z", 1);
        var job = await UploadAsync(developer, project.Id, 4);

        var accepted = await ReadAsync<DrawingAccepted>(await AnswerAsync(Result(job, 0, SampleDrawing.Plan() with { ModelCode = "A-1" })));
        accepted.Items.ShouldHaveSingleItem().Interactive.ShouldBeTrue();
        await ReadAsync<DrawingAccepted>(await AnswerAsync(Result(job, 1, new DrawingItem(DrawingItem.MasterPlan, Buildings: [new DrawingBuilding("B-3", [250, 500])]))));
        await ReadAsync<DrawingAccepted>(await AnswerAsync(Result(job, 2, new DrawingItem(DrawingItem.Maquette))));
        await ReadAsync<DrawingAccepted>(await AnswerAsync(Result(job, 3, new DrawingItem(DrawingItem.Other))));

        var mine = await DrawingsAsync(developer, project.Id);
        mine.CanRead.ShouldBeTrue();
        mine.UnitsWithPlan.ShouldBe(1);
        mine.Jobs.Single().Pages.Select(p => p.Kinds.Single()).ShouldBe(["unit_plan", "master_plan", "maquette", "other"]);

        var (_, _, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var seen = (await broker.GetFromJsonAsync<MarketplaceUnitDetail>($"/api/v1/marketplace/units/{unit.Id}"))!;
        var drawing = seen.Drawing.ShouldNotBeNull();
        drawing.Plan.ShouldNotBeNull().Rooms.Count.ShouldBe(11);
        (await broker.GetByteArrayAsync(drawing.Url!)).ShouldBe(Jpeg);
        var map = seen.MasterPlan.ShouldNotBeNull();
        (map.X, map.Y).ShouldBe((250m, 500m));
        var second = (await broker.GetFromJsonAsync<MarketplaceUnitDetail>($"/api/v1/marketplace/units/{other.Id}"))!;
        second.Drawing.ShouldBeNull();
        second.MasterPlan.ShouldNotBeNull().X.ShouldBeNull();
        (await broker.GetFromJsonAsync<MarketplaceProjectDetail>($"/api/v1/marketplace/projects/{project.Id}"))!.Assets.Select(a => a.FileName).ShouldBe(["palm.pdf - 2", "palm.pdf - 3"]);

        // People with only a link see the maquette and nothing that says which unit is where.
        var visitor = Factory.CreateClient();
        (await visitor.GetFromJsonAsync<PublicProjectDto>($"/api/v1/public/projects/{project.Id}"))!.Photos!.Count.ShouldBe(1);
        var page = await visitor.GetStringAsync($"/api/v1/public/units/{unit.Id}");
        page.ShouldNotContain("drawing");
        page.ShouldNotContain("masterPlan");
    }

    [Fact]
    public async Task PrivateUnits_ShouldKeepTheirPagesFromOtherBrokers()
    {
        var (developer, project) = await DeveloperAsync();
        var open = await UnitAsync(developer, project.Id, "U-1", "A1");
        var secret = await UnitAsync(developer, project.Id, "U-2", "P1");
        await developer.PatchAsJsonAsync($"{Dev}/units/{secret.Id}/visibility", new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly));
        var job = await UploadAsync(developer, project.Id, 2);
        var (_, _, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        async Task<int> PicturesAsync() => (await broker.GetFromJsonAsync<MarketplaceProjectDetail>($"/api/v1/marketplace/projects/{project.Id}"))!.Assets.Count;

        (await PicturesAsync()).ShouldBe(0, "nobody knows yet what is on these pages");
        await ReadAsync<DrawingAccepted>(await AnswerAsync(Result(job, 0, SampleDrawing.Plan() with { ModelCode = "A1" }, SampleDrawing.Plan() with { ModelCode = "P1" })));
        await ReadAsync<DrawingAccepted>(await AnswerAsync(Result(job, 1, SampleDrawing.Plan() with { ModelCode = "P1", Confidence = 0.1m })));

        (await PicturesAsync()).ShouldBe(0);
        var drawing = (await broker.GetFromJsonAsync<MarketplaceUnitDetail>($"/api/v1/marketplace/units/{open.Id}"))!.Drawing.ShouldNotBeNull();
        drawing.Url.ShouldBeNull();
        drawing.Plan.ShouldNotBeNull();
        (await broker.GetAsync($"/api/v1/marketplace/units/{secret.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await DrawingsAsync(developer, project.Id)).Models.Where(m => m.Drawing is not null).ShouldAllBe(m => m.Drawing!.Url != null);
    }

    [Fact]
    public async Task AbandonedUploads_AndDeletedProjects_ShouldLeaveNothingBehind()
    {
        var (developer, project) = await DeveloperAsync();
        var half = await StartAsync(developer, project.Id, 1, "half.pdf");
        var fresh = await StartAsync(developer, project.Id, 1, "fresh.pdf");
        await using (var scope = Factory.Services.CreateAsyncScope())
        {
            scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
            await scope.ServiceProvider.GetRequiredService<CatalogDbContext>().Database.ExecuteSqlAsync($"UPDATE cat.DrawingPages SET CreatedAtUtc = DATEADD(DAY, -2, CreatedAtUtc) WHERE JobId = {half.JobId}");
        }

        await using (var scope = Factory.Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<DrawingSender>().CleanUpAsync();
        }

        (await StoredAsync(half)).ShouldBeFalse();
        (await StoredAsync(fresh)).ShouldBeTrue("this upload may still be going on");
        (await developer.PostAsync($"{Dev}/drawings/{fresh.JobId}/finish", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await developer.DeleteAsync($"{Dev}/projects/{project.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await StoredAsync(fresh)).ShouldBeFalse();
    }

    private async Task<bool> StoredAsync(StartedDrawings job)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IObjectStorage>().InspectObjectAsync(job.Pages[0].Upload.StorageKey) is not null;
    }

    [Fact]
    public async Task Answer_ThatIsNotFromTheAiTeam_OrIsWrong_ShouldChangeNothing()
    {
        var (developer, project) = await DeveloperAsync();
        await UnitAsync(developer, project.Id, "U-1", "A1");
        var job = await UploadAsync(developer, project.Id, 1);
        var result = Result(job, 0, SampleDrawing.Plan());

        (await AnswerAsync(result, secret: "another secret")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await AnswerAsync(result, late: 301)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await AnswerAsync(result, key: "agt_dev_1")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await Factory.CreateClient().PostAsJsonAsync(Hook, result)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await PostRawAsync("{ not json")).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await PostRawAsync("null")).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var refused = await AnswerAsync(Result(job, 0, SampleDrawing.Plan() with { Confidence = 7 }));
        refused.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await refused.Content.ReadAsStringAsync()).ShouldContain("items[0].confidence", customMessage: "the AI team must see what to repair");
        (await AnswerAsync(result with { PageId = Guid.NewGuid() })).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await PostRawAsync(new string(' ', DrawingInbox.MaxBodyBytes + 1))).StatusCode.ShouldBe(HttpStatusCode.RequestEntityTooLarge);
        (await DrawingsAsync(developer, project.Id)).Jobs.Single().Pages.Single().Status.ShouldBe(DrawingPageStatus.Waiting);
    }

    [Fact]
    public async Task Pages_ShouldWaitForTheSheet_AndShowAsPicturesUntilTheyAreRead()
    {
        var (_, _, developer) = await CreateApprovedCompanyAsync();
        var project = await ReadAsync<ProjectDto>(await developer.PostAsJsonAsync($"{Dev}/projects", new SaveProjectRequest($"Empty {Guid.NewGuid():N}"[..20], ProjectType.Residential, "Cairo", "New Cairo", null, null, null, null, null)));
        await developer.PostAsJsonAsync($"{Dev}/projects/{project.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published));
        var job = await UploadAsync(developer, project.Id, 1);
        await SendAsync();
        SentFor(job.JobId).ShouldBeEmpty("the reader needs the model codes of the sheet");

        await UnitAsync(developer, project.Id, "U-1", "A1");
        await SendAsync();
        SentFor(job.JobId).Count.ShouldBe(1);
        var (_, _, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        (await broker.GetFromJsonAsync<MarketplaceProjectDetail>($"/api/v1/marketplace/projects/{project.Id}"))!.Assets.Count.ShouldBe(1);
    }

    [Fact]
    public async Task Page_WithoutAnAnswer_ShouldBeAskedThreeTimes_ThenAgainWhenTheDeveloperAsks()
    {
        var (developer, project) = await DeveloperAsync();
        await UnitAsync(developer, project.Id, "U-1", "A1");
        var job = await UploadAsync(developer, project.Id, 1);
        for (var i = 0; i < 4; i++)
        {
            await SendAsync();
            await PassMinutesAsync(job.JobId, 11);
        }

        SentFor(job.JobId).Count.ShouldBe(3);
        var page = (await DrawingsAsync(developer, project.Id)).Jobs.Single().Pages.Single();
        (page.Status, page.Error).ShouldBe((DrawingPageStatus.Failed, "NO_ANSWER"));

        (await developer.PostAsync($"{Dev}/drawings/{job.JobId}/retry", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        await SendAsync();
        SentFor(job.JobId).Count.ShouldBe(4);

        // An answer that comes late is still an answer.
        await ReadAsync<DrawingAccepted>(await AnswerAsync(Result(job, 0, SampleDrawing.Plan())));
        (await DrawingsAsync(developer, project.Id)).UnitsWithPlan.ShouldBe(1);
        await ReadAsync<DrawingAccepted>(await AnswerAsync(new DrawingResult("drawings.page.result", job.JobId, job.Pages[0].PageId, "failed", "too blurry", null)));
        var after = await DrawingsAsync(developer, project.Id);
        after.Jobs.Single().Pages.Single().Error.ShouldBe("too blurry");
        after.UnitsWithPlan.ShouldBe(1, "a failed second reading does not erase the first");
    }

    [Fact]
    public async Task Webhook_ThatIsDown_ShouldGetEveryPageLater_AndFailNone()
    {
        var (developer, project) = await DeveloperAsync();
        await UnitAsync(developer, project.Id, "U-1", "A1");
        var job = await UploadAsync(developer, project.Id, 3);
        try
        {
            factory.Reader.Answer = HttpStatusCode.BadGateway;
            for (var i = 1; i <= 5; i++)
            {
                await SendAsync();
                await SendAsync();
                SentFor(job.JobId).Count.ShouldBe(i, "the other pages wait too");
                await PassMinutesAsync(job.JobId, 3);
            }
        }
        finally
        {
            factory.Reader.Answer = HttpStatusCode.OK;
        }

        (await DrawingsAsync(developer, project.Id)).Jobs.Single().Pages.ShouldAllBe(p => p.Status == DrawingPageStatus.Waiting);
        await SendAsync();
        SentFor(job.JobId).Count.ShouldBe(8);
        (await DrawingsAsync(developer, project.Id)).Jobs.Single().Pages.ShouldAllBe(p => p.Status == DrawingPageStatus.Sent);
    }

    [Fact]
    public async Task NoMoreThanTenPages_ShouldBeOpenAtOnce()
    {
        var (developer, project) = await DeveloperAsync();
        await UnitAsync(developer, project.Id, "U-1", "A1");
        var job = await UploadAsync(developer, project.Id, 12);
        await SendAsync();
        await SendAsync();
        SentFor(job.JobId).Count.ShouldBe(10);
        await AnswerAsync(Result(job, 0, new DrawingItem(DrawingItem.Other)));
        await SendAsync();
        SentFor(job.JobId).Count.ShouldBe(11);
    }

    [Fact]
    public async Task Upload_ShouldReplaceTheSameFile_RefuseWhatIsNotAPicture_AndStayInItsCompany()
    {
        var (developer, project) = await DeveloperAsync();
        var first = await UploadAsync(developer, project.Id, 2);
        var half = await developer.PostAsJsonAsync($"{Dev}/projects/{project.Id}/drawings", new StartDrawingsRequest("palm.pdf", [new NewDrawingPage(1, 10, 10, 10)]));
        var started = await ReadAsync<StartedDrawings>(half);
        (await ErrorCodeAsync(await developer.PostAsync($"{Dev}/drawings/{started.JobId}/finish", null))).ShouldBe("FILE_NOT_UPLOADED");
        (await DrawingsAsync(developer, project.Id)).Jobs.Single().JobId.ShouldBe(first.JobId, "the old drawings stay until the new ones are complete");

        var program = await StartAsync(developer, project.Id, 1, content: "MZ this is a program"u8.ToArray());
        (await ErrorCodeAsync(await developer.PostAsync($"{Dev}/drawings/{program.JobId}/finish", null))).ShouldBe("FILE_CONTENT_MISMATCH");

        var second = await UploadAsync(developer, project.Id, 1);
        await UploadAsync(developer, project.Id, 1, "maquette.pdf");
        (await DrawingsAsync(developer, project.Id)).Jobs.Select(j => j.FileName).ShouldBe(["maquette.pdf", "palm.pdf"]);

        var (_, _, stranger) = await CreateApprovedCompanyAsync();
        (await stranger.GetAsync($"{Dev}/projects/{project.Id}/drawings")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await stranger.PostAsJsonAsync($"{Dev}/projects/{project.Id}/drawings", new StartDrawingsRequest("a.pdf", [new NewDrawingPage(1, 1, 1, 1)]))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await stranger.DeleteAsync($"{Dev}/drawings/{second.JobId}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await stranger.PostAsync($"{Dev}/drawings/{second.JobId}/retry", null)).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        (await developer.DeleteAsync($"{Dev}/drawings/{second.JobId}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await AnswerAsync(Result(second, 0, new DrawingItem(DrawingItem.Other)))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }
}

using System.Net;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Application.Import;
using Shouldly;

namespace Platform.UnitTests;

/// <summary>How the columns and the photo links of a price sheet are read.</summary>
public sealed class PriceSheetReadingTests
{
    private sealed class AiServer(string answer) : HttpMessageHandler, IHttpClientFactory
    {
        public string? Asked { get; private set; }

        public HttpClient CreateClient(string name) => new(this, disposeHandler: false);

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Asked = await request.Content!.ReadAsStringAsync(cancellationToken);
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(answer, Encoding.UTF8, "application/json") };
        }
    }

    private static Task<ColumnMapping> ReadAsync(AiServer ai, string? webhook, params string[] headers)
        => new HybridColumnMappingAdvisor(
            new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["AI_PARSING_WEBHOOK_URL"] = webhook }).Build(),
            NullLogger<HybridColumnMappingAdvisor>.Instance, ai).SuggestMappingAsync(Guid.NewGuid(), headers, [["A-1", "5000000", "3"]]);

    [Fact]
    public async Task SuggestMapping_WhenAColumnIsUnknown_AsksTheAiAndKeepsItsAnswer()
    {
        var ai = new AiServer("""{"mapping":{"commission":"نصيبك","price":"نصيبك","madeUp":"نصيبك"}}""");

        var mapping = await ReadAsync(ai, "https://ai.example.com/parse", "كود الوحدة", "السعر", "نصيبك");

        mapping.ByAi.ShouldBeTrue();
        mapping.Fields.ShouldBe(new Dictionary<string, string> { ["code"] = "كود الوحدة", ["price"] = "السعر", ["commission"] = "نصيبك" }, ignoreOrder: true);
        ai.Asked!.ShouldContain("\"photos\"");
    }

    [Fact]
    public async Task SuggestMapping_WhenEveryColumnIsKnownOrNoAiIsConnected_DoesNotAsk()
    {
        var ai = new AiServer("""{"mapping":{"view":"xyz"}}""");

        (await ReadAsync(ai, "https://ai.example.com/parse", "كود الوحدة", "السعر", "عمولة البروكر", "لينكات الصور")).Fields.Keys.ShouldBe(["code", "price", "commission", "photos"], ignoreOrder: true);
        (await ReadAsync(ai, null, "كود الوحدة", "xyz")).ByAi.ShouldBeFalse();
        ai.Asked.ShouldBeNull();
    }

    [Theory]
    [InlineData("https://a.example/1.jpg\nhttps://a.example/2.jpg", 2)]
    [InlineData("https://a.example/w_1,q_auto/1.jpg, https://a.example/2.jpg", 2)]
    [InlineData("", 0)]
    public void PhotoLinks_WhenLinksAreSafe_ReadsEachOne(string cell, int count)
    {
        PhotoLinks.TryRead(cell, out var links).ShouldBeTrue();
        (links?.Count ?? 0).ShouldBe(count);
    }

    [Theory]
    [InlineData("http://a.example/1.jpg")]
    [InlineData("data:image/png;base64,AAAA")]
    [InlineData("https://user:pass@a.example/1.jpg")]
    [InlineData("photo.jpg")]
    public void PhotoLinks_WhenALinkIsUnsafe_RefusesTheCell(string cell) => PhotoLinks.TryRead(cell, out _).ShouldBeFalse();

    [Fact]
    public void PhotoLinks_WhenTheLinkIsAGoogleDrivePage_PointsToThePictureItself()
    {
        PhotoLinks.TryRead("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing", out var links).ShouldBeTrue();
        links!.Single().ShouldBe("https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOp&sz=w1600");
    }
}

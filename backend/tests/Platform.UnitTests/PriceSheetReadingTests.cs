using System.Net;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Application.Import;
using Platform.Modules.Catalog.Domain;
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
        ai.Asked!.ShouldNotContain("5000000", customMessage: "no price leaves the platform");
        ai.Asked!.ShouldContain("9999999");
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

    [Fact]
    public void Match_ShouldKnowTheNewColumns_AndLeaveTheOldOnesAlone()
    {
        var titles = new Dictionary<string, string>
        {
            ["code"] = "كود الوحدة", ["modelCode"] = "كود النموذج", ["type"] = "نوع الوحدة", ["phase"] = "المرحلة", ["building"] = "المبنى", ["floor"] = "الدور",
            ["floorPosition"] = "مكانها في الدور", ["facesStreet"] = "على شارع", ["facing"] = "الواجهة", ["areaSqm"] = "المساحة", ["outdoorAreaSqm"] = "مساحة الحديقة",
            ["price"] = "السعر", ["maintenanceDeposit"] = "وديعة الصيانة", ["deliveryPayment"] = "دفعة الاستلام", ["paymentFrequency"] = "تكرار القسط"
        };

        ColumnMatcher.Match([.. titles.Values, "إجمالي القسط", "سعر المتر"]).ShouldBe(titles, ignoreOrder: true);
        ColumnMatcher.Match(["Unit code", "Unit type", "Model code", "Building", "Phase", "Garden area", "Maintenance deposit", "Payment frequency"]).Keys
            .ShouldBe(["code", "type", "modelCode", "building", "phase", "outdoorAreaSqm", "maintenanceDeposit", "paymentFrequency"], ignoreOrder: true);
    }

    /// <summary>The titles of <c>sheetTemplate.ts</c>, which developers download and fill in.</summary>
    [Theory]
    [InlineData("كود الوحدة,نوع الوحدة,المساحة,السعر,المقدم,سنوات التقسيط,عمولة البروكر,الحالة,عدد الغرف,الحمامات,الدور,الإطلالة,التشطيب,لينكات الصور,المرحلة,المبنى,كود النموذج,مكانها في الدور,على شارع,الواجهة,مساحة الحديقة أو الروف,وديعة الصيانة,دفعة الاستلام,تكرار القسط")]
    [InlineData("Unit code,Unit type,Area,Price,Down payment,Installment years,Broker commission,Status,Bedrooms,Bathrooms,Floor,View,Finishing,Photo links,Phase,Building,Model code,Place on the floor,On a street,Facing,Garden or roof area,Maintenance deposit,Payment on delivery,Installments are paid")]
    public void Match_ShouldKnowEveryTitleOfOurOwnTemplate(string titles)
    {
        string[] fields = ["code", "type", "areaSqm", "price", "downPayment", "installmentYears", "commission", "status", "bedrooms", "bathrooms", "floor", "view", "finishing", "photos",
            "phase", "building", "modelCode", "floorPosition", "facesStreet", "facing", "outdoorAreaSqm", "maintenanceDeposit", "deliveryPayment", "paymentFrequency"];
        var headers = titles.Split(',');

        ColumnMatcher.Match(headers).ShouldBe(fields.Zip(headers).ToDictionary(pair => pair.First, pair => pair.Second), ignoreOrder: true);
    }

    [Fact]
    public void WithAddedFields_ShouldOnlyFillNewFields_FromColumnsNotInUse()
    {
        var remembered = new Dictionary<string, string> { ["code"] = "كود الوحدة", ["type"] = "النموذج" };

        ColumnMatcher.WithAddedFields(remembered, ["كود الوحدة", "النموذج", "المبنى", "السعر"])
            .ShouldBe(new Dictionary<string, string>(remembered) { ["building"] = "المبنى" }, ignoreOrder: true);
    }

    /// <summary>A row with a code, a price and one more cell.</summary>
    private static (ParsedRow? Row, string? Error) ParseCell(string field, string cell)
        => RowParser.Parse(["A-1", "6000000", cell], new Dictionary<string, string> { ["code"] = "c", ["price"] = "p", [field] = "x" }, ["c", "p", "x"]);

    [Theory]
    [InlineData("نعم", true)]
    [InlineData("Yes", true)]
    [InlineData("1", true)]
    [InlineData("لا", false)]
    [InlineData("no", false)]
    [InlineData("0", false)]
    public void Parse_ShouldReadWhetherTheUnitFacesAStreet(string cell, bool expected)
        => ParseCell("facesStreet", cell).Row!.Extras!.FacesStreet.ShouldBe(expected);

    [Theory]
    [InlineData("شهري", PaymentFrequency.Monthly)]
    [InlineData("ربع سنوي", PaymentFrequency.Quarterly)]
    [InlineData("كل 3 شهور", PaymentFrequency.Quarterly)]
    [InlineData("quarterly", PaymentFrequency.Quarterly)]
    public void Parse_ShouldReadTheFrequency(string cell, PaymentFrequency expected)
        => ParseCell("paymentFrequency", cell).Row!.Extras!.PaymentFrequency.ShouldBe(expected);

    [Theory]
    [InlineData("480000", 480000, null)]
    [InlineData("8%", null, 8)]
    [InlineData("0.08", null, 8)]
    [InlineData("0", 0, null)]
    public void Parse_ShouldReadADepositAsAnAmountOrAShare(string cell, int? amount, int? percent)
    {
        var row = ParseCell("maintenanceDeposit", cell).Row!;
        row.Extras!.MaintenanceDeposit.ShouldBe(amount);
        row.MaintenancePercent.ShouldBe(percent);
    }

    [Theory]
    [InlineData("facesStreet", "maybe", "STREET_INVALID")]
    [InlineData("paymentFrequency", "سنوي", "FREQUENCY_UNKNOWN")]
    [InlineData("outdoorAreaSqm", "big", "OUTDOOR_AREA_INVALID")]
    [InlineData("maintenanceDeposit", "120%", "MAINTENANCE_INVALID")]
    [InlineData("deliveryPayment", "-5", "DELIVERY_PAYMENT_INVALID")]
    [InlineData("building", "=1+1", "FORMULA_NOT_ALLOWED")]
    public void Parse_ShouldRefuseACellItCannotRead(string field, string cell, string error)
        => ParseCell(field, cell).Error.ShouldBe(error);

    /// <summary>Titles of real sheets that hold a word of a new column but mean something else.</summary>
    [Theory]
    [InlineData("مساحة المبنى", "areaSqm")]
    [InlineData("Building Area", "areaSqm")]
    [InlineData("Building Type", "type")]
    [InlineData("نوع المبنى", "type")]
    [InlineData("Garden View", "view")]
    [InlineData("مساحة حديقة/روف", "outdoorAreaSqm")]
    [InlineData("سعر الوحدة شامل الصيانة", "price")]
    [InlineData("السعر شامل الصيانة", null)]
    [InlineData("السعر بدون الصيانة", null)]
    [InlineData("Price incl. maintenance", null)]
    [InlineData("سعر متر الحديقة", null)]
    [InlineData("Garden Price", null)]
    [InlineData("موعد استلام المرحلة", null)]
    [InlineData("حالة المبنى", null)]
    public void Match_ShouldNotTakeATitleForANewColumn_BecauseOfOneWord(string title, string? field)
        => ColumnMatcher.Match([title]).Keys.SingleOrDefault().ShouldBe(field);

    [Theory]
    [InlineData("building", "-")]
    [InlineData("facing", "–")]
    [InlineData("outdoorAreaSqm", "-")]
    [InlineData("outdoorAreaSqm", "لا يوجد")]
    [InlineData("maintenanceDeposit", "N/A")]
    [InlineData("facesStreet", "-")]
    [InlineData("paymentFrequency", "—")]
    public void Parse_ShouldReadADashInANewColumnAsNothing(string field, string cell)
    {
        var (row, error) = ParseCell(field, cell);
        error.ShouldBeNull();
        row!.Extras.ShouldBe(new UnitExtras());
    }

    [Theory]
    [InlineData("كل أربع شهور")]
    [InlineData("bi-monthly")]
    [InlineData("نصف سنوي")]
    public void Parse_ShouldRefuseAFrequencyWeDoNotSupport(string cell) => ParseCell("paymentFrequency", cell).Error.ShouldBe("FREQUENCY_UNKNOWN");

    [Theory]
    [InlineData("Maintenance %", "8", 8)]
    [InlineData("نسبة وديعة الصيانة", "8", 8)]
    [InlineData("Maintenance %", "0.08", 8)]
    public void Parse_WhenTheTitleSaysPercent_ShouldReadAShare(string title, string cell, int percent)
    {
        var row = RowParser.Parse(["A-1", cell], new Dictionary<string, string> { ["code"] = "c", ["maintenanceDeposit"] = title }, ["c", title]).Row!;
        row.MaintenancePercent.ShouldBe(percent);
        row.Extras!.MaintenanceDeposit.ShouldBeNull();
    }
}

using Platform.Modules.Catalog.Application.Drawings;
using Platform.Modules.Catalog.Domain;
using Platform.Shared.Contracts;
using Platform.TestSupport;
using Shouldly;

namespace Platform.UnitTests;

/// <summary>What the AI team may send, which plans are good enough to draw, and which units they belong to.</summary>
public sealed class DrawingTests
{
    private static readonly DrawingItem Plan = SampleDrawing.Plan();

    private static List<string> Problems(DrawingItem plan) => DrawingCheck.Problems(plan, SampleDrawing.Width, SampleDrawing.Height);
    private static DrawingItem With(string room, Func<DrawingRoom, DrawingRoom> change) => Plan with { Rooms = Plan.Rooms!.Select(r => r.Id == room ? change(r) : r).ToList() };
    private static string? ShapeError(DrawingItem item) => DrawingCheck.ShapeError(SampleDrawing.Result() with { Items = [item] });

    [Fact]
    public void Example_ShouldBeAccepted_AndDrawn()
    {
        DrawingCheck.ShapeError(SampleDrawing.Result()).ShouldBeNull();
        Problems(Plan).ShouldBeEmpty();
    }

    [Fact]
    public void Plan_ThatWouldBeDrawnWrong_ShouldSayWhy()
    {
        Problems(Plan with { Confidence = 0.59m }).ShouldBe(["LOW_CONFIDENCE"]);
        Problems(Plan with { Bedrooms = 2 }).ShouldBe(["ROOM_COUNT_MISMATCH: bedrooms 2, drawn 3"]);
        // The bedroom is L-shaped. Without its corners it covers the dressing room.
        Problems(With("r9", r => r with { Points = null })).ShouldBe(["ROOMS_OVERLAP: r9 r10"]);
        Problems(With("r11", r => r with { Box = [900, 960, 990, 990], DimensionsM = null }) with { Box = [0, 0, 1000, 1000] }).ShouldBe(["ROOMS_NOT_CONNECTED: r11"]);

        var turned = Plan with { Rooms = Plan.Rooms!.Select(r => r.Id is "r2" or "r5" or "r7" or "r8" ? r with { DimensionsM = [6, 1] } : r).ToList() };
        Problems(turned).ShouldBe(["DIMENSIONS_MISMATCH: r2 r7 r8"], "the corridor really is long and narrow");
        Problems(With("r2", r => r with { DimensionsM = [3, 3] })).ShouldBeEmpty("one wrong size among eleven does not spoil the plan");
        var onlySize = Plan with { Rooms = Plan.Rooms!.Select(r => r with { DimensionsM = r.Id == "r2" ? [3, 3] : null }).ToList() };
        Problems(onlySize).ShouldBe(["DIMENSIONS_MISMATCH: r2"], "nothing else says that the plan is right");
    }

    [Fact]
    public void CornersAndFrame_ShouldAgreeWithTheBoxes()
    {
        // Gemini gives y before x. Whoever turns the boxes and forgets the corners sends this.
        Problems(With("r9", r => r with { Points = [.. r.Points!.Select(p => (IReadOnlyList<decimal>)[p[1], p[0]])] })).ShouldContain("POINTS_MISMATCH: r9");
        Problems(With("r9", r => r with { Points = [[r.Box[0], r.Box[1]], [r.Box[2], r.Box[1]], [r.Box[2], r.Box[3]], [r.Box[0], r.Box[3] - 200]] })).ShouldContain("POINTS_MISMATCH: r9", "a side is not straight");
        Problems(Plan with { Box = [0, 0, 300, 300] }).ShouldBe([DrawingCheck.BoxMismatch]);
        Problems(Plan with { Box = [500, 0, 501, 1000] }).ShouldBe([DrawingCheck.BoxMismatch]);
    }

    public static TheoryData<string, DrawingItem> WrongShapes => new()
    {
        { "kind", Plan with { Kind = "floor" } },
        { "confidence", Plan with { Confidence = null } },
        { "rooms", Plan with { Rooms = null } },
        { "box", Plan with { Box = null } },
        { "rooms[0].type", With("r1", r => r with { Type = "hall" }) },
        { "rooms[0].box", With("r1", r => r with { Box = [500, 10, 100, 20] }) },
        { "rooms[0].box", With("r1", r => r with { Box = [10, 10, 1100, 20] }) },
        { "rooms[1].id", With("r2", r => r with { Id = "r1" }) },
        { "rooms[0].points", With("r1", r => r with { Points = [[1, 1], [2, 2]] }) },
        { "rooms[0].dimensionsM", With("r1", r => r with { DimensionsM = [0, 3] }) },
        { "doors", Plan with { Doors = [new DrawingDoor("door", ["r1", "r99"], [1, 1])] } },
        { "windows", Plan with { Windows = [new DrawingWindow("r1", "top", 9, 3)] } },
        { "buildings", new DrawingItem(DrawingItem.MasterPlan) }
    };

    [Theory]
    [MemberData(nameof(WrongShapes))]
    public void Answer_OfTheWrongShape_ShouldBeRefusedWithItsPlace(string place, DrawingItem item)
        => ShapeError(item).ShouldNotBeNull().ShouldStartWith($"items[0].{place}");

    private static DrawingPage Page(int number, params CheckedDrawing[] items)
    {
        var page = DrawingPage.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), "a.pdf", number, 9, $"key-{number}", 880, 1100, null);
        page.Wait();
        page.MarkRead(DrawingBook.ToJson(items), new DateTime(2026, 12, 31, 0, number, 0, DateTimeKind.Utc));
        return page;
    }

    private static CheckedDrawing Drawn(string? model, int bedrooms = 3, decimal? area = null, bool interactive = true)
        => new(Plan with { ModelCode = model, Bedrooms = bedrooms, Bathrooms = 2, AreaSqm = area }, interactive);

    private static DrawnUnit Unit(string? model, int? bedrooms = 3, decimal area = 120, string? building = null) => new(model, bedrooms, 2, area, building);
    private static DrawingBook Book(DrawnUnit[] units, params DrawingPage[] pages) => new(pages, units, p => p.StorageKey);

    [Fact]
    public void Unit_ShouldFollowTheDrawingOfItsModel_InAnySpelling()
    {
        var book = Book([Unit("A 1"), Unit("a-1"), Unit("A11", 2)], Page(1, Drawn("A_1")));
        book.DrawingOf(Unit("a-1"))!.Url.ShouldBe("key-1");
        book.DrawingOf(Unit("a-1"))!.Plan.ShouldNotBeNull().Rooms.Count.ShouldBe(11);
        book.DrawingOf(Unit("A11", 2)).ShouldBeNull();
    }

    [Fact]
    public void Unit_WithOtherRoomsThanItsDrawing_ShouldShowTheOriginalOnly()
    {
        var drawing = Book([Unit("A1", 2)], Page(1, Drawn("A1"))).DrawingOf(Unit("A1", 2)).ShouldNotBeNull();
        drawing.Plan.ShouldBeNull();
        drawing.Url.ShouldBe("key-1");
        Book([Unit("A1")], Page(1, Drawn("A1", interactive: false))).DrawingOf(Unit("A1"))!.Plan.ShouldBeNull();
    }

    [Fact]
    public void DrawingWithoutACode_ShouldGoOnlyToTheOneModelThatFits()
    {
        DrawnUnit[] units = [Unit("A1"), Unit("B1", 2, 90)];
        Book(units, Page(1, Drawn(null))).DrawingOf(units[0])!.Url.ShouldBe("key-1");
        Book(units, Page(1, Drawn("Type X"))).DrawingOf(units[0]).ShouldBeNull("a code that is not in the sheet is not guessed");
        Book([Unit(null)], Page(1, Drawn("Type X"))).DrawingOf(Unit(null))!.Url.ShouldBe("key-1", "a sheet without codes cannot say that this one is wrong");

        DrawnUnit[] twins = [Unit("A1"), Unit("A2", 3, 150)];
        Book(twins, Page(1, Drawn(null))).DrawingOf(twins[0]).ShouldBeNull("two models have three bedrooms");
        Book(twins, Page(1, Drawn(null, area: 148))).DrawingOf(twins[1])!.Url.ShouldBe("key-1", "the written area decides");
        Book(units, Page(1, Drawn(null)), Page(2, Drawn(null))).DrawingOf(units[0]).ShouldBeNull("two drawings fit");
        Book(twins, Page(1, Drawn("A1")), Page(2, Drawn(null))).DrawingOf(twins[1]).ShouldBeNull("the second page may be another drawing of the first model");
        Book(units, Page(1, Drawn(null)), Unread(2)).DrawingOf(units[0]).ShouldBeNull("the next page may fit too");
    }

    [Fact]
    public void UnitsWithoutModelCodes_ShouldBeGroupedByRoomsAndArea()
    {
        var book = Book([Unit(null), Unit(null), Unit(null, 2, 90)], Page(1, Drawn(null)));
        book.Groups.Count.ShouldBe(2);
        book.DrawingOf(Unit(null))!.Url.ShouldBe("key-1");
        book.DrawingOf(Unit(null, 2, 90)).ShouldBeNull();
    }

    [Fact]
    public void Plan_WithOtherBathroomsOrAnotherSize_ShouldNotBeTrusted()
    {
        Book([Unit("A1") with { Bathrooms = 3 }], Page(1, Drawn("A1"))).DrawingOf(Unit("A1") with { Bathrooms = 3 })!.Plan.ShouldBeNull();
        Book([Unit("A1")], Page(1, Drawn("A1", area: 60))).DrawingOf(Unit("A1"))!.Plan.ShouldBeNull();
        Book([Unit("A1")], Page(1, Drawn("A1", area: 98))).DrawingOf(Unit("A1"))!.Plan.ShouldNotBeNull("a net area beside a gross one");
    }

    [Fact]
    public void FloorsOfOneUnit_ShouldShowTheOriginal()
        => Book([Unit("V1")], Page(1, Drawn("V1"), Drawn("V1", 0))).DrawingOf(Unit("V1"))!.Plan.ShouldBeNull("one floor is not the unit");

    [Fact]
    public void PagesWithPrivateUnits_ShouldStayPrivate()
    {
        var (open, secret) = (Unit("A1"), Unit("P1", 4, 300) with { IsOpen = false });
        var (alone, shared) = (Page(1, Drawn("A1")), Page(2, Drawn("A1"), Drawn("P1", 4)));
        var maquette = Page(3, new CheckedDrawing(new DrawingItem(DrawingItem.Maquette), false));

        var book = Book([open, secret], shared, maquette, Page(4, Drawn("Z", 7)), Unread(5));
        book.DrawingOf(open)!.Url.ShouldBeNull("the page also shows the private unit");
        book.DrawingOf(open)!.Plan.ShouldNotBeNull();
        book.DrawingOf(secret)!.Url.ShouldBe("key-2", "the other drawing on it is open to all");
        book.Pictures().Select(p => p.Url).ShouldBe(["key-3"]);
        Book([open, secret], alone).DrawingOf(open)!.Url.ShouldBe("key-1");

        // Only a summary of this project is open, so nobody may see its pages.
        new DrawingBook([alone, maquette, Unread(5)], [open], p => p.StorageKey, isProjectOpen: false).Pictures().Select(p => p.Url).ShouldBe(["key-3"]);
    }

    private static DrawingPage Unread(int number)
    {
        var page = DrawingPage.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), "a.pdf", number, 9, $"key-{number}", 1, 1, null);
        page.Wait();
        return page;
    }

    [Fact]
    public void BetterAndNewerDrawing_ShouldWin()
        => Book([Unit("A1")], Page(1, Drawn("A1")), Page(2, Drawn("A1")), Page(3, Drawn("A1", interactive: false))).DrawingOf(Unit("A1"))!.Url.ShouldBe("key-2");

    [Fact]
    public void MasterPlan_ShouldMarkTheBuilding_AndPicturesShouldLeaveOutWhatUnitsShow()
    {
        var map = new CheckedDrawing(new DrawingItem(DrawingItem.MasterPlan, Buildings: [new DrawingBuilding("B-3", [250, 500])]), false);
        var book = Book([Unit("A1")], Page(1, map), Page(2, Drawn("A1")), Page(3, new CheckedDrawing(new DrawingItem(DrawingItem.Maquette), false)),
            Page(4, new CheckedDrawing(new DrawingItem(DrawingItem.Other), false)), Page(5, Drawn("Z9", 5)), Unread(6), Page(7, new CheckedDrawing(new DrawingItem(DrawingItem.Maquette), false), new CheckedDrawing(new DrawingItem(DrawingItem.Other), false)));

        book.MasterPlanFor(Unit("A1", building: "b 3")).ShouldBe(new MarketplaceMasterPlan("key-1", 880, 1100, 250, 500));
        book.MasterPlanFor(Unit("A1"))!.X.ShouldBeNull();
        book.Pictures().Select(p => p.Url).ShouldBe(["key-1", "key-3", "key-5", "key-6", "key-7"]);
        book.Maquettes().ShouldBe(["key-3"], "text beside a maquette may be prices");
    }
}

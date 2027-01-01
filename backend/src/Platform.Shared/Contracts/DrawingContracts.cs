namespace Platform.Shared.Contracts;

/// <summary>
/// The rooms of one flat as data, read from the developer's drawing. The apps draw them.
/// Every position is from 0 to 1000 over the whole page: x from the left, y from the top. A box is x1, y1, x2, y2.
/// The contract with the AI team is docs/n8n-drawings/README.md.
/// </summary>
public sealed record DrawingPlan(IReadOnlyList<DrawingRoom> Rooms, IReadOnlyList<DrawingDoor> Doors, IReadOnlyList<DrawingWindow> Windows);

/// <param name="Points">The corners, only for a room that is not a rectangle.</param>
/// <param name="DimensionsM">As written on the drawing, in the written order.</param>
public sealed record DrawingRoom(
    string Id, string Type, string? Label, IReadOnlyList<decimal> Box,
    IReadOnlyList<IReadOnlyList<decimal>>? Points = null, IReadOnlyList<decimal>? DimensionsM = null);

public sealed record DrawingDoor(string Kind, IReadOnlyList<string> Between, IReadOnlyList<decimal> At);

public sealed record DrawingWindow(string Room, string Side, decimal From, decimal To);

/// <summary>The drawing of a unit: the original page, and the rooms when they were read well enough to draw.</summary>
/// <param name="Url">The whole page. Empty when it also shows units that this reader may not see.</param>
/// <param name="Box">The part of the page that shows this unit.</param>
public sealed record MarketplaceUnitDrawing(string? Url, int Width, int Height, IReadOnlyList<decimal> Box, DrawingPlan? Plan);

/// <summary>The map of the project. X and Y are the unit's building, from 0 to 1000. Empty when it is not marked.</summary>
public sealed record MarketplaceMasterPlan(string Url, int Width, int Height, decimal? X, decimal? Y);

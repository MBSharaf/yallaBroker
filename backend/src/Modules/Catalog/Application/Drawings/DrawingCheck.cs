using Platform.Shared.Contracts;

namespace Platform.Modules.Catalog.Application.Drawings;

/// <summary>Refuses an answer of the wrong shape, and finds plans that would be drawn wrong.</summary>
public static class DrawingCheck
{
    private const int MaxItems = 20;
    private const int MaxRooms = 40;
    private const int MaxOpenings = 60;
    private const int MaxBuildings = 200;
    private const int MaxCorners = 24;
    private const decimal Page = 1000;
    private const decimal LeastConfidence = 0.6m;

    /// <summary>Two rooms may share a thin strip, because a wall is not read to the last pixel.</summary>
    private const double MostOverlap = 0.1;

    /// <summary>How far the shape of a room may be from its written size: 1.45 times.</summary>
    private const double MostStretch = 1.45;

    /// <summary>The thickest wall between two rooms, as a share of the page.</summary>
    private const decimal WidestWall = 40;

    /// <summary>How far two readings of one edge may be apart.</summary>
    private const decimal SameEdge = 15;
    private const decimal ThinnestDrawing = 50;

    private static readonly HashSet<string> Kinds = [DrawingItem.UnitPlan, DrawingItem.MasterPlan, DrawingItem.Maquette, DrawingItem.Other];
    private static readonly HashSet<string> Sides = ["top", "right", "bottom", "left"];
    private static readonly HashSet<string> DoorKinds = ["door", "opening", "sliding"];
    private static readonly HashSet<string> RoomTypes =
    [
        "reception", "living", "dining", "bedroom", "master_bedroom", "kitchen", "bathroom", "toilet", "corridor", "entrance", "dressing",
        "terrace", "balcony", "laundry", "storage", "office", "maid_room", "stairs", "garden", "roof", "other"
    ];

    /// <returns>The first thing that is wrong with the shape of the answer, or null.</returns>
    public static string? ShapeError(DrawingResult result)
    {
        if (result.EventType != "drawings.page.result")
        {
            return "eventType must be drawings.page.result";
        }

        if (result.Status == "failed")
        {
            return null;
        }

        if (result.Status != "ok")
        {
            return "status must be ok or failed";
        }

        if (result.Items is null || result.Items.Count > MaxItems)
        {
            return $"items is required, with at most {MaxItems}";
        }

        return result.Items.Select((item, index) => item is null ? $"items[{index}] is empty" : ItemError(item) is { } error ? $"items[{index}].{error}" : null)
            .FirstOrDefault(error => error is not null);
    }

    private static string? ItemError(DrawingItem item)
    {
        if (item.Kind is null || !Kinds.Contains(item.Kind))
        {
            return "kind is not known";
        }

        if (item.Box is not null && !IsBox(item.Box))
        {
            return "box must be x1, y1, x2, y2 from 0 to 1000";
        }

        if (item.ModelCode?.Length > 50 || item.Title?.Length > 200)
        {
            return "modelCode or title is too long";
        }

        return item.Kind switch
        {
            DrawingItem.UnitPlan => PlanError(item),
            DrawingItem.MasterPlan => item.Buildings is null || item.Buildings.Count > MaxBuildings ? $"buildings is required, with at most {MaxBuildings}"
                : item.Buildings.Any(b => b is null || string.IsNullOrWhiteSpace(b.Name) || b.Name.Length > 50 || !IsPoint(b.At)) ? "buildings need a name and a place"
                : null,
            _ => null
        };
    }

    private static string? PlanError(DrawingItem plan)
    {
        if (plan.Box is null)
        {
            return "box is required";
        }

        if (plan.Confidence is not (>= 0 and <= 1))
        {
            return "confidence must be from 0 to 1";
        }

        if (plan.Bedrooms is not (>= 0 and <= 50) || plan.Bathrooms is not (>= 0 and <= 50) || plan.AreaSqm is <= 0)
        {
            return "bedrooms, bathrooms or areaSqm is wrong";
        }

        if (plan.Rooms is null || plan.Rooms.Count is < 2 or > MaxRooms)
        {
            return $"rooms must be from 2 to {MaxRooms}";
        }

        var ids = new HashSet<string>();
        for (var i = 0; i < plan.Rooms.Count; i++)
        {
            var room = plan.Rooms[i];
            if (room is null || string.IsNullOrWhiteSpace(room.Id) || room.Id.Length > 10 || !ids.Add(room.Id))
            {
                return $"rooms[{i}].id must be there once";
            }

            if (room.Type is null || !RoomTypes.Contains(room.Type))
            {
                return $"rooms[{i}].type is not known";
            }

            if (!IsBox(room.Box) || room.Label?.Length > 100)
            {
                return $"rooms[{i}].box must be x1, y1, x2, y2 from 0 to 1000";
            }

            if (room.Points is not null && (room.Points.Count is < 4 or > MaxCorners || !room.Points.All(IsPoint)))
            {
                return $"rooms[{i}].points must be from 4 to {MaxCorners} corners";
            }

            if (room.DimensionsM is not null && (room.DimensionsM.Count != 2 || room.DimensionsM.Any(d => d is <= 0 or > 100)))
            {
                return $"rooms[{i}].dimensionsM must be two sizes in metres";
            }
        }

        var doors = plan.Doors ?? [];
        if (doors.Count > MaxOpenings || doors.Any(d => d is null || !DoorKinds.Contains(d.Kind ?? "") || !IsPoint(d.At)
            || d.Between is not { Count: 2 } || d.Between[0] == d.Between[1] || d.Between.Any(id => id != "outside" && !ids.Contains(id ?? ""))))
        {
            return "doors need a kind, two rooms that exist, and a place";
        }

        var windows = plan.Windows ?? [];
        return windows.Count > MaxOpenings || windows.Any(w => w is null || !ids.Contains(w.Room ?? "") || !Sides.Contains(w.Side ?? "")
            || w.From < 0 || w.To > Page || w.From >= w.To)
            ? "windows need a room that exists, a side, and from before to"
            : null;
    }

    /// <summary>Why a plan is not drawn. The original drawing is shown then.</summary>
    /// <param name="width">Of the page in pixels, because positions are shares of a page that is not square.</param>
    public static List<string> Problems(DrawingItem plan, int width, int height)
    {
        var problems = new List<string>();
        var rooms = plan.Rooms!;
        if (plan.Confidence < LeastConfidence)
        {
            problems.Add("LOW_CONFIDENCE");
        }

        var bedrooms = rooms.Count(r => r.Type is "bedroom" or "master_bedroom");
        if (bedrooms != plan.Bedrooms)
        {
            problems.Add($"ROOM_COUNT_MISMATCH: bedrooms {plan.Bedrooms}, drawn {bedrooms}");
        }

        for (var i = 0; i < rooms.Count; i++)
        {
            for (var j = i + 1; j < rooms.Count; j++)
            {
                if (Overlap(rooms[i], rooms[j]) > MostOverlap)
                {
                    problems.Add($"ROOMS_OVERLAP: {rooms[i].Id} {rooms[j].Id}");
                }
            }
        }

        var sized = rooms.Where(r => r.DimensionsM is not null).ToList();
        var stretched = sized.Where(r => Stretch(r, width, height) > MostStretch).ToList();
        if (stretched.Count > sized.Count / 4)
        {
            problems.Add($"DIMENSIONS_MISMATCH: {string.Join(' ', stretched.Select(r => r.Id))}");
        }

        var bent = rooms.Where(r => r.Points is not null && !IsShapeOfItsBox(r)).ToList();
        if (bent.Count > 0)
        {
            problems.Add($"POINTS_MISMATCH: {string.Join(' ', bent.Select(r => r.Id))}");
        }

        if (!IsBoxOfItsRooms(plan))
        {
            problems.Add(BoxMismatch);
        }

        if (Alone(rooms) is { Count: > 0 } alone)
        {
            problems.Add($"ROOMS_NOT_CONNECTED: {string.Join(' ', alone)}");
        }

        return problems;
    }

    /// <summary>The frame does not hold the rooms, so nobody knows which part of the page this drawing is.</summary>
    public const string BoxMismatch = "BOX_MISMATCH";

    /// <summary>The corners reach the sides of the box, and every side is horizontal or vertical. Swapped x and y are found here.</summary>
    private static bool IsShapeOfItsBox(DrawingRoom room)
    {
        var points = room.Points!;
        var isStraight = points.Select((p, i) => (A: p, B: points[(i + 1) % points.Count])).All(side => Math.Min(Math.Abs(side.A[0] - side.B[0]), Math.Abs(side.A[1] - side.B[1])) <= SameEdge / 3);
        decimal[] reach = [points.Min(p => p[0]), points.Min(p => p[1]), points.Max(p => p[0]), points.Max(p => p[1])];
        return isStraight && reach.Zip(room.Box).All(edge => Math.Abs(edge.First - edge.Second) <= SameEdge);
    }

    private static bool IsBoxOfItsRooms(DrawingItem plan)
    {
        var box = plan.Box!;
        return box[2] - box[0] >= ThinnestDrawing && box[3] - box[1] >= ThinnestDrawing
            && plan.Rooms!.All(r => r.Box[0] >= box[0] - SameEdge && r.Box[1] >= box[1] - SameEdge && r.Box[2] <= box[2] + SameEdge && r.Box[3] <= box[3] + SameEdge);
    }

    private static bool IsPoint(IReadOnlyList<decimal>? p) => p is { Count: 2 } && p.All(v => v is >= 0 and <= Page);

    private static bool IsBox(IReadOnlyList<decimal>? b) => b is { Count: 4 } && b.All(v => v is >= 0 and <= Page) && b[0] < b[2] && b[1] < b[3];

    private static IReadOnlyList<IReadOnlyList<decimal>> Corners(DrawingRoom room)
        => room.Points ?? [[room.Box[0], room.Box[1]], [room.Box[2], room.Box[1]], [room.Box[2], room.Box[3]], [room.Box[0], room.Box[3]]];

    /// <summary>The shared part of two rooms, as a share of the smaller one. The corners of both cut the page into cells.</summary>
    private static double Overlap(DrawingRoom a, DrawingRoom b)
    {
        var (first, second) = (Corners(a), Corners(b));
        var xs = first.Concat(second).Select(p => p[0]).Distinct().Order().ToArray();
        var ys = first.Concat(second).Select(p => p[1]).Distinct().Order().ToArray();
        decimal areaA = 0, areaB = 0, both = 0;
        for (var i = 0; i < xs.Length - 1; i++)
        {
            for (var j = 0; j < ys.Length - 1; j++)
            {
                var (x, y, cell) = ((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2, (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]));
                var (inA, inB) = (Contains(first, x, y), Contains(second, x, y));
                areaA += inA ? cell : 0;
                areaB += inB ? cell : 0;
                both += inA && inB ? cell : 0;
            }
        }

        var smaller = Math.Min(areaA, areaB);
        return smaller == 0 ? 1 : (double)(both / smaller);
    }

    private static bool Contains(IReadOnlyList<IReadOnlyList<decimal>> corners, decimal x, decimal y)
    {
        var inside = false;
        for (int i = 0, j = corners.Count - 1; i < corners.Count; j = i++)
        {
            var (a, b) = (corners[i], corners[j]);
            if (a[1] > y != b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
            {
                inside = !inside;
            }
        }

        return inside;
    }

    /// <summary>1 when the shape is exactly as written, in whichever order the two sizes were written.</summary>
    private static double Stretch(DrawingRoom room, int width, int height)
    {
        var drawn = (double)((room.Box[2] - room.Box[0]) * width / ((room.Box[3] - room.Box[1]) * height));
        var written = (double)(room.DimensionsM![0] / room.DimensionsM[1]);
        return Math.Min(Ratio(drawn, written), Ratio(drawn, 1 / written));
    }

    private static double Ratio(double a, double b) => a > b ? a / b : b / a;

    private static List<string> Alone(IReadOnlyList<DrawingRoom> rooms)
    {
        var reached = new HashSet<int> { 0 };
        var next = new Queue<int>([0]);
        while (next.TryDequeue(out var from))
        {
            for (var i = 0; i < rooms.Count; i++)
            {
                if (!reached.Contains(i) && AreNear(rooms[from].Box, rooms[i].Box))
                {
                    reached.Add(i);
                    next.Enqueue(i);
                }
            }
        }

        // The larger group is the flat, whichever room came first.
        return rooms.Where((_, i) => reached.Count * 2 >= rooms.Count ? !reached.Contains(i) : reached.Contains(i)).Select(r => r.Id).ToList();
    }

    private static bool AreNear(IReadOnlyList<decimal> a, IReadOnlyList<decimal> b)
        => a[0] - WidestWall <= b[2] && b[0] - WidestWall <= a[2] && a[1] - WidestWall <= b[3] && b[1] - WidestWall <= a[3];
}

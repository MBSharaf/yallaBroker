using System.Text.Json;
using Platform.Modules.Catalog.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Catalog.Application.Drawings;

/// <summary>The facts of a unit that say which drawing it follows.</summary>
/// <param name="IsOpen">Every brokerage may see this unit. Its drawing is no secret then.</param>
public sealed record DrawnUnit(string? ModelCode, int? Bedrooms, int? Bathrooms, decimal AreaSqm, string? Building, bool IsOpen = true);

/// <summary>
/// The pages of a project as one book. It gives every unit its drawing when it is asked, not when a page is read,
/// so a price sheet that comes later or changes a code needs no second reading.
/// </summary>
public sealed class DrawingBook
{
    /// <summary>How close a written area must be to link a drawing that has no code.</summary>
    private const decimal AreaTolerance = 0.05m;

    /// <summary>A sheet often gives the gross area and a drawing the net one. Further apart than this, one of them is wrong.</summary>
    private const decimal AreaDoubt = 0.35m;
    private static readonly JsonSerializerOptions Json = JsonSerializerOptions.Web;

    private sealed record Plan(DrawingPage Page, CheckedDrawing Drawing)
    {
        public DrawingItem Item => Drawing.Item;
        public string Key { get; } = MatchKey.Of(Drawing.Item.ModelCode);
    }

    private readonly Func<DrawingPage, string> urlOf;
    private readonly bool isOpen;
    private readonly List<(DrawingPage Page, IReadOnlyList<CheckedDrawing> Items)> pages;
    private readonly Dictionary<string, Plan> planOfGroup = [];
    private readonly HashSet<string> openGroups;

    /// <param name="units">All units of the project, because a drawing without a code is linked only when one model fits it.</param>
    /// <param name="isProjectOpen">Every brokerage may see the project and its units, not only a summary.</param>
    public DrawingBook(IEnumerable<DrawingPage> pages, IReadOnlyCollection<DrawnUnit> units, Func<DrawingPage, string> urlOf, bool isProjectOpen = true)
    {
        this.urlOf = urlOf;
        this.pages = pages.Where(p => p.Status != DrawingPageStatus.Uploading)
            .OrderBy(p => p.CreatedAtUtc).ThenBy(p => p.PageNumber).Select(p => (p, Items(p))).ToList();
        Groups = units.GroupBy(GroupOf).ToDictionary(g => g.Key, g => (g.First(), g.Count()));
        isOpen = isProjectOpen && units.All(u => u.IsOpen);
        openGroups = isProjectOpen ? units.Where(u => u.IsOpen).Select(GroupOf).ToHashSet() : [];

        var plans = this.pages.SelectMany(p => p.Items.Where(i => i.Item.Kind == DrawingItem.UnitPlan).Select(i => new Plan(p.Page, i)))
            .OrderByDescending(p => p.Drawing.Interactive).ThenByDescending(p => p.Page.ReadAtUtc).ToList();
        foreach (var (key, (unit, _)) in Groups)
        {
            if (plans.FirstOrDefault(p => p.Key.Length > 0 && p.Key == MatchKey.Of(unit.ModelCode)) is { } named)
            {
                // Two plans with one code in one file are the floors of one unit. Neither of them alone is the unit, so the original is shown.
                var floors = plans.Count(p => p.Key == named.Key && p.Page.JobId == named.Page.JobId);
                planOfGroup[key] = floors > 1 ? named with { Drawing = named.Drawing with { Interactive = false } } : named;
            }
        }

        LinkByShape(plans);
    }

    /// <summary>
    /// A drawing without a code goes to the only model of the whole sheet that fits it, and only when no second drawing fits that model.
    /// It waits until every page is read, because the next page may fit too. A code that the sheet does not know is never guessed.
    /// </summary>
    private void LinkByShape(List<Plan> plans)
    {
        if (pages.Any(p => p.Page.ResultJson is null && p.Page.Status is DrawingPageStatus.Waiting or DrawingPageStatus.Sent))
        {
            return;
        }

        var sheetHasCodes = Groups.Keys.Any(key => !key.StartsWith('~'));
        var unnamed = plans.Where(p => p.Key.Length == 0 || !sheetHasCodes).ToList();
        foreach (var plan in unnamed)
        {
            var fits = Groups.Where(g => Fits(plan.Item, g.Value.Unit)).ToList();
            if (fits.Count == 1 && !planOfGroup.ContainsKey(fits[0].Key) && plans.Count(other => Fits(other.Item, fits[0].Value.Unit)) == 1)
            {
                planOfGroup[fits[0].Key] = plan;
            }
        }
    }

    /// <summary>One entry for each model code, or for each set of rooms and area when the sheet has no code.</summary>
    public IReadOnlyDictionary<string, (DrawnUnit Unit, int Count)> Groups { get; }

    public static IReadOnlyList<CheckedDrawing> Items(DrawingPage page)
        => page.ResultJson is null ? [] : JsonSerializer.Deserialize<List<CheckedDrawing>>(page.ResultJson, Json) ?? [];

    public static string ToJson(IReadOnlyList<CheckedDrawing> items) => JsonSerializer.Serialize(items, Json);

    public static string GroupOf(DrawnUnit unit)
        => MatchKey.Of(unit.ModelCode) is { Length: > 0 } code ? code : FormattableString.Invariant($"~{unit.Bedrooms}/{unit.Bathrooms}/{unit.AreaSqm:0.##}");

    /// <summary>Call this only for a unit that the reader may see.</summary>
    public MarketplaceUnitDrawing? DrawingOf(DrawnUnit unit)
    {
        var group = GroupOf(unit);
        if (!planOfGroup.TryGetValue(group, out var plan))
        {
            return null;
        }

        var item = plan.Item;
        var url = MayShow(plan.Page, group) ? urlOf(plan.Page) : null;
        var drawn = plan.Drawing.Interactive && Agrees(item, unit) ? new DrawingPlan(item.Rooms!, item.Doors ?? [], item.Windows ?? []) : null;
        return url is null && drawn is null ? null : new MarketplaceUnitDrawing(url, plan.Page.WidthPx, plan.Page.HeightPx, item.Box!, drawn);
    }

    /// <summary>A plan with other rooms or another size than the sheet was read wrong or has the wrong code. The reader sees the original.</summary>
    private static bool Agrees(DrawingItem plan, DrawnUnit unit)
        => (unit.Bedrooms is null || unit.Bedrooms == plan.Bedrooms)
            && (unit.Bathrooms is null || unit.Bathrooms == plan.Bathrooms)
            && (plan.AreaSqm is not { } area || Math.Abs(area - unit.AreaSqm) <= unit.AreaSqm * AreaDoubt);

    /// <summary>Whether a whole page may be shown to somebody who may see units of this group: every other plan on it is of units that all brokerages see.</summary>
    private bool MayShow(DrawingPage page, string? group)
        => isOpen || pages.First(p => p.Page == page).Items.Where(i => i.Item.Kind == DrawingItem.UnitPlan)
            .All(plan => planOfGroup.Any(g => (g.Key == group || openGroups.Contains(g.Key)) && g.Value.Page == page && g.Value.Item == plan.Item));

    /// <param name="unit">The unit that the reader is looking at.</param>
    public MarketplaceMasterPlan? MasterPlanFor(DrawnUnit unit)
    {
        var maps = pages.Where(p => MayShow(p.Page, GroupOf(unit)))
            .SelectMany(p => p.Items.Where(i => i.Item.Kind == DrawingItem.MasterPlan).Select(i => (p.Page, i.Item.Buildings))).ToList();
        if (maps.Count == 0)
        {
            return null;
        }

        var key = MatchKey.Of(unit.Building);
        var marked = maps.Select(m => (m.Page, Place: key.Length == 0 ? null : m.Buildings?.FirstOrDefault(b => MatchKey.Of(b.Name) == key))).ToList();
        var (page, place) = marked.FirstOrDefault(m => m.Place is not null) is { Place: not null } found ? found : marked[0];
        return new MarketplaceMasterPlan(urlOf(page), page.WidthPx, page.HeightPx, place?.At[0], place?.At[1]);
    }

    /// <summary>
    /// Pages for the photos of the project: the maquette and the master plan. Where every brokerage sees every unit, also drawings that no unit
    /// follows and pages that nobody read yet. Elsewhere such a page could show a private unit or its price, so it stays with the developer.
    /// </summary>
    public IEnumerable<MarketplaceAssetItem> Pictures()
    {
        var used = planOfGroup.Values.Select(p => (p.Page.Id, p.Item)).ToHashSet();
        return pages
            .Where(p => HasOnly(p.Items, DrawingItem.Maquette, DrawingItem.MasterPlan)
                || (isOpen && (p.Page.ResultJson is null || p.Items.Any(i => i.Item.Kind is DrawingItem.Maquette or DrawingItem.MasterPlan
                    || (i.Item.Kind == DrawingItem.UnitPlan && !used.Contains((p.Page.Id, i.Item)))))))
            .Select(p => new MarketplaceAssetItem(p.Page.Id, (byte)CatalogAssetRole.GalleryImage, $"{p.Page.FileName} - {p.Page.PageNumber}", "image/jpeg", urlOf(p.Page)));
    }

    /// <summary>The only pages for people without an account: pictures of the maquette with nothing else on them. Text beside it may be prices.</summary>
    public IEnumerable<string> Maquettes() => pages.Where(p => HasOnly(p.Items, DrawingItem.Maquette)).Select(p => urlOf(p.Page));

    private static bool HasOnly(IReadOnlyList<CheckedDrawing> items, params string[] kinds) => items.Count > 0 && items.All(i => kinds.Contains(i.Item.Kind));

    private static bool Fits(DrawingItem plan, DrawnUnit unit)
        => plan.Bedrooms == unit.Bedrooms
            && (unit.Bathrooms is null || plan.Bathrooms == unit.Bathrooms)
            && (plan.AreaSqm is not { } area || Math.Abs(area - unit.AreaSqm) <= unit.AreaSqm * AreaTolerance);
}

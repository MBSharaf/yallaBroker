using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Application.Drawings;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application;

/// <summary>The title, text and picture that WhatsApp shows under a link.</summary>
public sealed record LinkPreview(string Title, string Description);

/// <summary>What anyone with a link may see. Unit codes, commissions and contacts stay for registered brokerages.</summary>
public sealed class PublicListing(
    CatalogDbContext db,
    TenantContext tenant,
    IDateTimeProvider clock,
    ICompanyDirectory companies,
    IObjectStorage storage,
    IWhatsAppAnalyticsRecorder? analytics = null)
{
    private const int MaxUnits = 60;
    private const int MaxPhotos = 20;

    public static bool IsOpen(Project project)
        => project.Status == ProjectStatus.Published && project.VisibilityMode is (VisibilityMode.Public or VisibilityMode.SummaryOnly);

    /// <summary>Units with a page of their own. A reserved or sold one keeps its page, because its link was already sent.</summary>
    public static IQueryable<Unit> OpenUnits(IQueryable<Unit> units)
        => units.Where(u => u.VisibilityMode == VisibilityMode.Public && u.Status != UnitStatus.Suspended
            && u.Project!.Status == ProjectStatus.Published && u.Project.VisibilityMode == VisibilityMode.Public);

    public async Task<Result<PublicProjectDto>> ProjectAsync(Guid id, CancellationToken ct)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        var project = await db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id, ct);
        if (project is null || !IsOpen(project) || await companies.GetNameAsync(project.TenantId, ct) is not { } developer)
        {
            return CatalogErrors.ProjectNotFound;
        }

        var fromPrice = await db.Units.AsNoTracking()
            .Where(u => u.ProjectId == id && u.Status == UnitStatus.Available && (u.VisibilityMode == VisibilityMode.Public || u.VisibilityMode == VisibilityMode.SummaryOnly))
            .MinAsync(u => (decimal?)u.Price, ct);
        var units = await OpenUnits(db.Units.AsNoTracking()).Where(u => u.ProjectId == id && u.Status == UnitStatus.Available)
            .OrderBy(u => u.Price).ThenBy(u => u.Id).Take(MaxUnits)
            .Select(u => new PublicUnitCard(u.Id, u.Type, u.AreaSqm, u.Bedrooms, u.Floor, u.Price, u.CurrencyCode, null)).ToListAsync(ct);
        var photos = await PhotosAsync(CatalogAssetOwnerKind.Project, [id], ct);
        var pages = await db.DrawingPages.AsNoTracking().Where(p => p.ProjectId == id && p.ResultJson != null).ToListAsync(ct);
        var maquettes = new DrawingBook(pages, [], page => storage.CreateObjectDownloadUrl(page.StorageKey, clock.UtcNow).Url).Maquettes();
        var unitPhotos = await PhotosAsync(CatalogAssetOwnerKind.Unit, units.Select(u => u.Id).ToArray(), ct);
        if (analytics is not null)
        {
            await analytics.RecordTeaserLinkOpenedAsync(project.TenantId, project.Id, project.Name, ct);
        }

        return new PublicProjectDto(
            project.Name, developer, project.Type, project.City, project.District, fromPrice, project.Description, project.Facilities,
            project.DeliveryDate, project.DownPaymentPercent, project.InstallmentYears, [.. photos[id].Concat(maquettes).Take(MaxPhotos)],
            units.Select(u => u with { CoverUrl = unitPhotos[u.Id].FirstOrDefault() ?? photos[id].FirstOrDefault() }).ToList());
    }

    public async Task<Result<PublicUnitDto>> UnitAsync(Guid id, CancellationToken ct)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        var unit = await OpenUnits(db.Units.AsNoTracking().Include(u => u.Project)).FirstOrDefaultAsync(u => u.Id == id, ct);
        if (unit?.Project is not { } project || await companies.GetNameAsync(unit.TenantId, ct) is not { } developer)
        {
            return CatalogErrors.UnitNotFound;
        }

        var photos = await PhotosAsync(CatalogAssetOwnerKind.Unit, [id], ct);
        var projectPhotos = await PhotosAsync(CatalogAssetOwnerKind.Project, [project.Id], ct);
        return new PublicUnitDto(
            unit.Id, project.Id, project.Name, developer, project.City, project.District, unit.Type, unit.AreaSqm, unit.Bedrooms, unit.Bathrooms,
            unit.Floor, unit.View, unit.Finishing, unit.Description, unit.Price, unit.CurrencyCode, unit.DownPayment,
            unit.InstallmentYears ?? project.InstallmentYears, project.DeliveryDate, unit.Status,
            [.. (photos[id].Any() ? photos[id] : projectPhotos[project.Id]).Take(MaxPhotos)]);
    }

    public async Task<LinkPreview?> ProjectPreviewAsync(Guid id, CancellationToken ct)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        var project = await db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id, ct);
        if (project is null || !IsOpen(project))
        {
            return null;
        }

        var prices = db.Units.Where(u => u.ProjectId == id && u.Status == UnitStatus.Available && u.VisibilityMode == VisibilityMode.Public);
        var fromPrice = await prices.MinAsync(u => (decimal?)u.Price, ct);
        return new LinkPreview(
            $"{project.Name} - {await companies.GetNameAsync(project.TenantId, ct)}",
            Join(fromPrice is { } price ? $"الأسعار تبدأ من {Money(price)} جنيه" : null, Terms(project.DownPaymentPercent, project.InstallmentYears), $"{project.District}، {project.City}"));
    }

    public async Task<LinkPreview?> UnitPreviewAsync(Guid id, CancellationToken ct)
    {
        var found = await UnitAsync(id, ct);
        return found.IsFailure ? null : new LinkPreview($"{UnitNames.Arabic(found.Value.Type)} في {found.Value.ProjectName} - {Money(found.Value.Price)} جنيه", Facts(found.Value));
    }

    /// <summary>The first photo of a project or a unit, for the preview under a link.</summary>
    public async Task<string?> CoverAsync(CatalogAssetOwnerKind kind, Guid id, CancellationToken ct)
    {
        if (kind == CatalogAssetOwnerKind.Unit)
        {
            var unit = await UnitAsync(id, ct);
            return unit.IsSuccess ? unit.Value.Photos.FirstOrDefault() : null;
        }

        using var bypass = tenant.BeginTemporarySystemBypass();
        var project = await db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id, ct);
        return project is not null && IsOpen(project) ? (await PhotosAsync(kind, [id], ct))[id].FirstOrDefault() : null;
    }

    public static string Facts(PublicUnitDto unit) => Join(
        $"{unit.AreaSqm:0.##} م²", unit.Bedrooms is { } rooms ? ArabicCount.Rooms(rooms) : null, unit.Floor is { } floor ? $"الدور {floor}" : null,
        unit.DownPayment is { } down ? $"مقدم {Money(down)} جنيه" : null, unit.InstallmentYears is { } years ? $"تقسيط {ArabicCount.Years(years)}" : null, $"{unit.District}، {unit.City}");

    private static string? Terms(decimal? down, int? years) => (down, years) switch
    {
        ({ } share, { } length) => $"مقدم {share:0.##}% وتقسيط {ArabicCount.Years(length)}",
        ({ } share, null) => $"مقدم {share:0.##}%",
        (null, { } length) => $"تقسيط {ArabicCount.Years(length)}",
        _ => null
    };

    private static string Join(params string?[] parts) => string.Join(" · ", parts.Where(p => p is not null));

    private static string Money(decimal amount) => amount.ToString("N0", CultureInfo.InvariantCulture);

    /// <summary>Links live for minutes, so they are made for each reader. The cover comes first.</summary>
    private async Task<ILookup<Guid, string>> PhotosAsync(CatalogAssetOwnerKind kind, Guid[] owners, CancellationToken ct)
    {
        var rows = await db.CatalogAssets.AsNoTracking()
            .Where(a => a.OwnerKind == kind && owners.Contains(a.OwnerId) && a.ContentType.StartsWith("image/"))
            .OrderByDescending(a => a.Role == CatalogAssetRole.Cover).ThenBy(a => a.SortOrder).ThenBy(a => a.CreatedAtUtc)
            .Select(a => new { a.OwnerId, a.StorageKey, a.ExternalUrl }).ToListAsync(ct);
        return rows.ToLookup(a => a.OwnerId, a => PhotoLinks.UrlOf(storage, a.StorageKey, a.ExternalUrl, clock.UtcNow));
    }
}

public static class UnitNames
{
    public static string Arabic(UnitType type) => type switch
    {
        UnitType.Apartment => "شقة", UnitType.Villa => "فيلا", UnitType.TownHouse => "تاون هاوس", UnitType.TwinHouse => "توين هاوس",
        UnitType.Duplex => "دوبلكس", UnitType.Penthouse => "بنتهاوس", UnitType.Studio => "ستوديو", UnitType.Chalet => "شاليه",
        UnitType.Office => "مكتب", UnitType.Shop => "محل", UnitType.Clinic => "عيادة", _ => "وحدة"
    };
}

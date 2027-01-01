using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Email;
using Platform.Modules.Catalog.Application.Drawings;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using SharedPaged = Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application;

/// <summary>
/// Dual-Layer Brokerage Marketplace Reader over CatalogDbContext.
/// Executes WITHOUT IsSystemBypass on inventory tables so BOTH LINQ predicates (Layer 1)
/// and SQL Server RLS sec.CatalogIsolationPolicy (Layer 2) enforce Dual VIP & SummaryOnly isolation.
/// </summary>
public sealed class MarketplaceCatalogReader(
    CatalogDbContext db,
    ITenantContext tenantContext,
    TenantContext mutableTenantContext,
    ICompanyDirectory companies,
    IObjectStorage storage,
    IDateTimeProvider clock,
    WebAppLinks links) : IMarketplaceCatalogReader
{
    private const int MaxPageSize = 50;

    public async Task<SharedPaged.PagedResult<MarketplaceProjectCard>> SearchProjectsAsync(MarketplaceProjectFilter filter, CancellationToken ct = default)
    {
        if (!TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return new SharedPaged.PagedResult<MarketplaceProjectCard>([], 0, 1, 20);
        }

        var now = clock.UtcNow;
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, MaxPageSize);

        var approvedDevs = await companies.ListApprovedDevelopersAsync(search: null, ct);
        var devNames = approvedDevs.ToDictionary(d => d.Id, d => d.Name);

        var query = VisibleProjectsQuery(brokerageId, isPlatformVip, now);

        if (filter.DeveloperId.HasValue)
        {
            query = query.Where(p => p.TenantId == filter.DeveloperId.Value);
        }

        if (!string.IsNullOrWhiteSpace(filter.City))
        {
            var city = filter.City.Trim();
            query = query.Where(p => p.City.Contains(city));
        }

        if (!string.IsNullOrWhiteSpace(filter.District))
        {
            var district = filter.District.Trim();
            query = query.Where(p => p.District.Contains(district));
        }

        if (filter.ProjectType.HasValue)
        {
            var type = (ProjectType)filter.ProjectType.Value;
            query = query.Where(p => p.Type == type);
        }

        if (filter.EarlyAccessOnly)
        {
            query = query.Where(p => p.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && p.EarlyAccessEndsAtUtc > now);
        }

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var term = filter.Search.Trim();
            var matchedDevIds = approvedDevs
                .Where(d => d.Name.Contains(term, StringComparison.OrdinalIgnoreCase))
                .Select(d => d.Id)
                .ToArray();
            query = query.Where(p =>
                p.Name.Contains(term)
                || p.City.Contains(term)
                || p.District.Contains(term)
                || matchedDevIds.Contains(p.TenantId));
        }

        var rawProjects = await query
            .Select(p => new ProjectRow(
                p.Id, p.TenantId, p.Name, p.Type, p.City, p.District,
                p.DeliveryDate, p.DownPaymentPercent, p.InstallmentYears,
                p.VisibilityMode, p.EarlyAccessEndsAtUtc, p.UpdatedAtUtc ?? p.CreatedAtUtc))
            .ToListAsync(ct);

        if (rawProjects.Count == 0)
        {
            return new SharedPaged.PagedResult<MarketplaceProjectCard>([], 0, page, pageSize);
        }

        var sortBy = filter.SortBy?.Trim().ToLowerInvariant();
        var dependsOnUnits = filter.MinPrice.HasValue || filter.MaxPrice.HasValue || filter.HasOffersOnly || sortBy is "price_asc" or "price_desc";
        if (!dependsOnUnits)
        {
            var pageRows = (sortBy == "name" ? rawProjects.OrderBy(p => p.Name) : rawProjects.OrderByDescending(p => p.UpdatedAtUtc))
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToList();
            return new SharedPaged.PagedResult<MarketplaceProjectCard>(
                await HydrateProjectCardsAsync(pageRows, devNames, brokerageId, isPlatformVip, now, ct), rawProjects.Count, page, pageSize);
        }

        IEnumerable<MarketplaceProjectCard> filtered = await HydrateProjectCardsAsync(rawProjects, devNames, brokerageId, isPlatformVip, now, ct);
        if (filter.MinPrice.HasValue)
        {
            filtered = filtered.Where(c => c.FromPrice.HasValue && c.FromPrice.Value >= filter.MinPrice.Value);
        }
        if (filter.MaxPrice.HasValue)
        {
            filtered = filtered.Where(c => c.FromPrice.HasValue && c.FromPrice.Value <= filter.MaxPrice.Value);
        }
        if (filter.HasOffersOnly)
        {
            filtered = filtered.Where(c => c.ActiveOfferCount > 0);
        }

        var ordered = (sortBy switch
        {
            "price_asc" => filtered.OrderBy(c => c.FromPrice ?? decimal.MaxValue).ThenBy(c => c.Name),
            "price_desc" => filtered.OrderByDescending(c => c.FromPrice ?? -1m).ThenBy(c => c.Name),
            "name" => filtered.OrderBy(c => c.Name),
            _ => filtered.OrderByDescending(c => c.UpdatedAtUtc)
        }).ToList();

        var total = ordered.Count;
        var items = ordered.Skip((page - 1) * pageSize).Take(pageSize).ToList();
        return new SharedPaged.PagedResult<MarketplaceProjectCard>(items, total, page, pageSize);
    }

    public async Task<MarketplaceProjectDetail?> GetProjectDetailAsync(Guid projectId, CancellationToken ct = default)
    {
        if (!TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return null;
        }

        var now = clock.UtcNow;
        var raw = await VisibleProjectsQuery(brokerageId, isPlatformVip, now)
            .Where(p => p.Id == projectId)
            .Select(p => new ProjectDetailRow(
                p.Id, p.TenantId, p.Name, p.Type, p.City, p.District,
                p.Description, p.Facilities, p.DeliveryDate, p.DownPaymentPercent, p.InstallmentYears,
                p.VisibilityMode, p.EarlyAccessEndsAtUtc, p.UpdatedAtUtc ?? p.CreatedAtUtc))
            .FirstOrDefaultAsync(ct);

        if (raw is null)
        {
            return null;
        }

        var dev = await companies.GetApprovedDeveloperAsync(raw.TenantId, ct);
        var devName = dev?.Name ?? string.Empty;
        var devNames = new Dictionary<Guid, string> { [raw.TenantId] = devName };

        var summaryCards = await HydrateProjectCardsAsync(
            [new ProjectRow(raw.Id, raw.TenantId, raw.Name, raw.Type, raw.City, raw.District,
                raw.DeliveryDate, raw.DownPaymentPercent, raw.InstallmentYears,
                raw.VisibilityMode, raw.EarlyAccessEndsAtUtc, raw.UpdatedAtUtc)],
            devNames, brokerageId, isPlatformVip, now, ct);

        var summary = summaryCards[0];
        var profile = await LoadPublicDeveloperProfileAsync(raw.TenantId, ct);
        var book = await LoadDrawingsAsync(raw.Id, raw.VisibilityMode, ct);
        IReadOnlyList<MarketplaceAssetItem> assets = [.. await LoadAssetsAsync(CatalogAssetOwnerKind.Project, raw.Id, ct), .. book.Pictures()];
        var offers = await LoadOffersAsync(raw.TenantId, raw.Id, unitId: null, devNames, brokerageId, isPlatformVip, now, ct);

        var visibleUnits = await VisibleUnitsQuery(brokerageId, isPlatformVip, now, excludeSummaryOnly: false)
            .Where(u => u.ProjectId == raw.Id)
            .Select(u => new UnitRow(
                u.Id, u.TenantId, u.ProjectId, raw.Name, raw.Type, raw.City, raw.District,
                u.Code, u.Type, u.AreaSqm, u.Bedrooms, u.Bathrooms, u.Floor, u.View, u.Finishing,
                u.Price, u.CurrencyCode, u.DownPayment, u.Status, u.VisibilityMode, u.EarlyAccessEndsAtUtc,
                u.UpdatedAtUtc ?? u.CreatedAtUtc, u.CommissionPercent))
            .ToListAsync(ct);

        var unitIdsWithOffer = offers.Where(o => o.UnitId.HasValue).Select(o => o.UnitId!.Value).ToHashSet();

        // STRICT SummaryOnly enforcement: never expose UnitCode or exact counts for SummaryOnly projects or units!
        var summaryOnlyUnits = raw.VisibilityMode == VisibilityMode.SummaryOnly
            ? visibleUnits
            : visibleUnits.Where(u => u.VisibilityMode == VisibilityMode.SummaryOnly).ToList();

        var detailedUnitRows = raw.VisibilityMode == VisibilityMode.SummaryOnly
            ? []
            : visibleUnits.Where(u => u.VisibilityMode != VisibilityMode.SummaryOnly).ToList();

        var summaryModels = summaryOnlyUnits
            .Where(u => u.Status == UnitStatus.Available)
            .GroupBy(u => new { u.UnitType, u.Bedrooms, u.CurrencyCode })
            .OrderBy(g => g.Min(x => x.Price))
            .Select(g => new MarketplaceUnitTypeSummary(
                (byte)g.Key.UnitType,
                g.Key.Bedrooms,
                g.Min(x => x.AreaSqm),
                g.Max(x => x.AreaSqm),
                g.Min(x => x.Price),
                g.Key.CurrencyCode))
            .ToList();

        var unitCards = await WithCoversAsync(detailedUnitRows
            .OrderBy(u => u.Status)
            .ThenBy(u => u.Price)
            .Select(u => ToUnitCard(u, devName, unitIdsWithOffer.Contains(u.Id), now))
            .ToList(), ct);

        return new MarketplaceProjectDetail(
            summary,
            raw.Description,
            raw.Facilities,
            profile?.About,
            profile?.Website,
            profile?.Phone,
            profile?.Email,
            assets,
            offers,
            unitCards,
            summaryModels);
    }

    public async Task<IReadOnlyList<MarketplaceProjectCard>> GetProjectsByIdsAsync(IReadOnlyCollection<Guid> projectIds, CancellationToken ct = default)
    {
        if (projectIds.Count == 0 || !TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return [];
        }

        var now = clock.UtcNow;
        var raw = await VisibleProjectsQuery(brokerageId, isPlatformVip, now)
            .Where(p => projectIds.Contains(p.Id))
            .Select(p => new ProjectRow(
                p.Id, p.TenantId, p.Name, p.Type, p.City, p.District,
                p.DeliveryDate, p.DownPaymentPercent, p.InstallmentYears,
                p.VisibilityMode, p.EarlyAccessEndsAtUtc, p.UpdatedAtUtc ?? p.CreatedAtUtc))
            .ToListAsync(ct);

        if (raw.Count == 0)
        {
            return [];
        }

        var approvedDevs = await companies.ListApprovedDevelopersAsync(search: null, ct);
        var devNames = approvedDevs.ToDictionary(d => d.Id, d => d.Name);
        return await HydrateProjectCardsAsync(raw, devNames, brokerageId, isPlatformVip, now, ct);
    }

    public async Task<SharedPaged.PagedResult<MarketplaceUnitCard>> SearchUnitsAsync(MarketplaceUnitFilter filter, CancellationToken ct = default)
    {
        if (!TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return new SharedPaged.PagedResult<MarketplaceUnitCard>([], 0, 1, 24);
        }

        var now = clock.UtcNow;
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, MaxPageSize);

        var approvedDevs = await companies.ListApprovedDevelopersAsync(search: null, ct);
        var devNames = approvedDevs.ToDictionary(d => d.Id, d => d.Name);

        // STRICT anti-leakage: SummaryOnly units & units in SummaryOnly projects are EXCLUDED from individual unit search & totalCount!
        var query = VisibleUnitsQuery(brokerageId, isPlatformVip, now, excludeSummaryOnly: true);

        if (filter.DeveloperId.HasValue)
        {
            query = query.Where(u => u.TenantId == filter.DeveloperId.Value);
        }
        if (filter.ProjectId.HasValue)
        {
            query = query.Where(u => u.ProjectId == filter.ProjectId.Value);
        }
        if (!string.IsNullOrWhiteSpace(filter.City))
        {
            var city = filter.City.Trim();
            query = query.Where(u => u.Project!.City.Contains(city));
        }
        if (!string.IsNullOrWhiteSpace(filter.District))
        {
            var district = filter.District.Trim();
            query = query.Where(u => u.Project!.District.Contains(district));
        }
        if (filter.ProjectType.HasValue)
        {
            var pType = (ProjectType)filter.ProjectType.Value;
            query = query.Where(u => u.Project!.Type == pType);
        }
        if (filter.UnitType.HasValue)
        {
            var uType = (UnitType)filter.UnitType.Value;
            query = query.Where(u => u.Type == uType);
        }
        if (filter.MinPrice.HasValue)
        {
            query = query.Where(u => u.Price >= filter.MinPrice.Value);
        }
        if (filter.MaxPrice.HasValue)
        {
            query = query.Where(u => u.Price <= filter.MaxPrice.Value);
        }
        if (filter.MinArea.HasValue)
        {
            query = query.Where(u => u.AreaSqm >= filter.MinArea.Value);
        }
        if (filter.MaxArea.HasValue)
        {
            query = query.Where(u => u.AreaSqm <= filter.MaxArea.Value);
        }
        if (filter.Bedrooms.HasValue)
        {
            query = query.Where(u => u.Bedrooms == filter.Bedrooms.Value);
        }
        if (filter.Status.HasValue && filter.Status.Value != (byte)UnitStatus.Suspended)
        {
            var st = (UnitStatus)filter.Status.Value;
            query = query.Where(u => u.Status == st);
        }
        if (filter.EarlyAccessOnly)
        {
            query = query.Where(u =>
                (u.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && u.EarlyAccessEndsAtUtc > now)
                || (u.Project!.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && u.Project.EarlyAccessEndsAtUtc > now));
        }
        if (filter.HasOffersOnly)
        {
            query = query.Where(u => db.UnitOffers.IgnoreQueryFilters().Any(o =>
                o.IsActive && !o.IsDeleted && (o.EndsAtUtc == null || o.EndsAtUtc > now)
                && o.ProjectId == u.ProjectId && (o.UnitId == null || o.UnitId == u.Id)));
        }
        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var term = filter.Search.Trim();
            var matchedDevs = approvedDevs
                .Where(d => d.Name.Contains(term, StringComparison.OrdinalIgnoreCase))
                .Select(d => d.Id)
                .ToArray();
            query = query.Where(u =>
                u.Code.Contains(term)
                || u.Project!.Name.Contains(term)
                || u.Project.City.Contains(term)
                || u.Project.District.Contains(term)
                || matchedDevs.Contains(u.TenantId));
        }

        var ordered = filter.SortBy?.Trim().ToLowerInvariant() switch
        {
            "price_asc" => query.OrderBy(u => u.Price).ThenBy(u => u.Id),
            "price_desc" => query.OrderByDescending(u => u.Price).ThenBy(u => u.Id),
            "area_desc" => query.OrderByDescending(u => u.AreaSqm).ThenBy(u => u.Id),
            _ => query.OrderByDescending(u => u.UpdatedAtUtc ?? u.CreatedAtUtc).ThenBy(u => u.Id)
        };

        // Sort only the IDs: sorting 50,000 complete rows to show 20 of them is much slower.
        var pageIds = await ordered.Skip((page - 1) * pageSize).Take(pageSize).Select(u => u.Id).ToListAsync(ct);
        var totalCount = pageIds.Count < pageSize && (pageIds.Count > 0 || page == 1)
            ? (page - 1) * pageSize + pageIds.Count
            : await query.CountAsync(ct);
        if (pageIds.Count == 0)
        {
            return new SharedPaged.PagedResult<MarketplaceUnitCard>([], totalCount, page, pageSize);
        }

        var unordered = await VisibleUnitsQuery(brokerageId, isPlatformVip, now, excludeSummaryOnly: true)
            .Where(u => pageIds.Contains(u.Id))
            .Select(u => new UnitRow(
                u.Id, u.TenantId, u.ProjectId, u.Project!.Name, u.Project.Type, u.Project.City, u.Project.District,
                u.Code, u.Type, u.AreaSqm, u.Bedrooms, u.Bathrooms, u.Floor, u.View, u.Finishing,
                u.Price, u.CurrencyCode, u.DownPayment, u.Status, u.VisibilityMode, u.EarlyAccessEndsAtUtc,
                u.UpdatedAtUtc ?? u.CreatedAtUtc, u.CommissionPercent))
            .ToListAsync(ct);

        var rows = unordered.OrderBy(r => pageIds.IndexOf(r.Id)).ToList();
        var projectIds = rows.Select(r => r.ProjectId).Distinct().ToArray();
        var activeOfferTargets = await db.UnitOffers.AsNoTracking().IgnoreQueryFilters()
            .Where(o => o.IsActive && !o.IsDeleted && (o.EndsAtUtc == null || o.EndsAtUtc > now) && projectIds.Contains(o.ProjectId))
            .Select(o => new { o.ProjectId, o.UnitId })
            .ToListAsync(ct);

        var items = rows.Select(r =>
        {
            var hasOffer = activeOfferTargets.Any(o => o.ProjectId == r.ProjectId && (o.UnitId == null || o.UnitId == r.Id));
            return ToUnitCard(r, devNames.GetValueOrDefault(r.TenantId, string.Empty), hasOffer, now);
        }).ToList();

        return new SharedPaged.PagedResult<MarketplaceUnitCard>(await WithCoversAsync(items, ct), totalCount, page, pageSize);
    }

    public async Task<MarketplaceUnitDetail?> GetUnitDetailAsync(Guid unitId, CancellationToken ct = default)
    {
        if (!TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return null;
        }

        var now = clock.UtcNow;
        var row = await VisibleUnitsQuery(brokerageId, isPlatformVip, now, excludeSummaryOnly: true)
            .Where(u => u.Id == unitId)
            .Select(u => new
            {
                Unit = new UnitRow(
                    u.Id, u.TenantId, u.ProjectId, u.Project!.Name, u.Project.Type, u.Project.City, u.Project.District,
                    u.Code, u.Type, u.AreaSqm, u.Bedrooms, u.Bathrooms, u.Floor, u.View, u.Finishing,
                    u.Price, u.CurrencyCode, u.DownPayment, u.Status, u.VisibilityMode, u.EarlyAccessEndsAtUtc,
                    u.UpdatedAtUtc ?? u.CreatedAtUtc, u.CommissionPercent),
                u.Description,
                Drawn = new DrawnUnit(u.ModelCode, u.Bedrooms, u.Bathrooms, u.AreaSqm, u.Building, u.VisibilityMode == VisibilityMode.Public),
                ProjectMode = u.Project!.VisibilityMode,
                u.Project!.DeliveryDate,
                u.Project.DownPaymentPercent,
                InstallmentYears = u.InstallmentYears ?? u.Project.InstallmentYears,
                Extras = new MarketplaceUnitExtras(u.Phase, u.Building, u.ModelCode, u.FloorPosition, u.FacesStreet, u.Facing,
                    u.OutdoorAreaSqm, u.MaintenanceDeposit, u.DeliveryPayment, (byte?)u.PaymentFrequency)
            })
            .FirstOrDefaultAsync(ct);

        if (row is null)
        {
            return null;
        }

        var dev = await companies.GetApprovedDeveloperAsync(row.Unit.TenantId, ct);
        var devName = dev?.Name ?? string.Empty;
        var devNames = new Dictionary<Guid, string> { [row.Unit.TenantId] = devName };
        var assets = await LoadAssetsAsync(CatalogAssetOwnerKind.Unit, unitId, ct);
        var book = await LoadDrawingsAsync(row.Unit.ProjectId, row.ProjectMode, ct);
        var offers = await LoadOffersAsync(row.Unit.TenantId, row.Unit.ProjectId, unitId, devNames, brokerageId, isPlatformVip, now, ct);

        return new MarketplaceUnitDetail(
            ToUnitCard(row.Unit, devName, offers.Count > 0, now),
            row.Description,
            row.DeliveryDate,
            row.DownPaymentPercent,
            row.InstallmentYears,
            assets,
            offers,
            row.Extras,
            book.DrawingOf(row.Drawn),
            book.MasterPlanFor(row.Drawn));
    }

    public async Task<IReadOnlyList<MarketplaceUnitCard>> GetUnitsByIdsAsync(IReadOnlyCollection<Guid> unitIds, CancellationToken ct = default)
    {
        if (unitIds.Count == 0 || !TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return [];
        }

        var now = clock.UtcNow;
        var rows = await VisibleUnitsQuery(brokerageId, isPlatformVip, now, excludeSummaryOnly: true)
            .Where(u => unitIds.Contains(u.Id))
            .Select(u => new UnitRow(
                u.Id, u.TenantId, u.ProjectId, u.Project!.Name, u.Project.Type, u.Project.City, u.Project.District,
                u.Code, u.Type, u.AreaSqm, u.Bedrooms, u.Bathrooms, u.Floor, u.View, u.Finishing,
                u.Price, u.CurrencyCode, u.DownPayment, u.Status, u.VisibilityMode, u.EarlyAccessEndsAtUtc,
                u.UpdatedAtUtc ?? u.CreatedAtUtc, u.CommissionPercent))
            .ToListAsync(ct);

        if (rows.Count == 0)
        {
            return [];
        }

        var approvedDevs = await companies.ListApprovedDevelopersAsync(search: null, ct);
        var devNames = approvedDevs.ToDictionary(d => d.Id, d => d.Name);
        return await WithCoversAsync(
            rows.Select(r => ToUnitCard(r, devNames.GetValueOrDefault(r.TenantId, string.Empty), hasOffer: false, now)).ToList(), ct);
    }

    public async Task<MarketplaceUnitShareCard?> GetUnitShareCardAsync(Guid unitId, CancellationToken ct = default)
    {
        var detail = await GetUnitDetailAsync(unitId, ct);
        if (detail is null)
        {
            return null;
        }

        var projectAssets = await LoadAssetsAsync(CatalogAssetOwnerKind.Project, detail.Summary.ProjectId, ct);
        var coverUrl = detail.Assets.FirstOrDefault()?.Url ?? projectAssets.FirstOrDefault()?.Url;
        var s = detail.Summary;

        var priceFormatted = s.Price.ToString("N0", CultureInfo.InvariantCulture);
        var roomsEn = s.Bedrooms.HasValue ? $"{s.Bedrooms} BR" : "";
        var roomsAr = s.Bedrooms is { } bedrooms ? ArabicCount.Rooms(bedrooms) : "";
        var installmentsEn = detail.ProjectInstallmentYears.HasValue ? $" · Up to {detail.ProjectInstallmentYears} yrs installments" : "";
        var installmentsAr = detail.ProjectInstallmentYears is { } years ? $" · تقسيط لحد {ArabicCount.Years(years)}" : "";

        // Only a unit that everyone may see has a page to link to.
        var isOpen = await PublicListing.OpenUnits(db.Units.AsNoTracking().IgnoreQueryFilters()).AnyAsync(u => u.Id == unitId && !u.IsDeleted, ct);
        var link = links.To($"u/{unitId}");
        var linkEn = isOpen ? $"\n\nPhotos and details:\n{link}" : string.Empty;
        var linkAr = isOpen ? $"\n\nالصور والتفاصيل:\n{link}" : string.Empty;

        // Strictly buyer-facing: ZERO unit code if sensitive? Actually unit type/specs/price only, ZERO internal IDs, ZERO commission, ZERO VIP labels.
        var shareTextEn = $"{s.ProjectName} by {s.DeveloperName}\n{s.District}, {s.City}\n{(UnitType)s.UnitType} · {s.AreaSqm:N0} sqm{(roomsEn.Length > 0 ? " · " + roomsEn : "")}\nPrice: {s.CurrencyCode} {priceFormatted}{installmentsEn}{linkEn}";
        var shareTextAr = $"*{s.ProjectName}* من {s.DeveloperName}\n{s.District}، {s.City}\nالمساحة: {s.AreaSqm:N0} م²{(roomsAr.Length > 0 ? " · " + roomsAr : "")}\nالسعر: {priceFormatted} {s.CurrencyCode}{installmentsAr}{linkAr}";

        return new MarketplaceUnitShareCard(
            s.DeveloperName,
            s.ProjectName,
            s.City,
            s.District,
            s.UnitType,
            s.AreaSqm,
            s.Bedrooms,
            s.Bathrooms,
            s.Floor,
            s.View,
            s.Finishing,
            s.Price,
            s.CurrencyCode,
            s.DownPayment,
            detail.ProjectInstallmentYears,
            detail.ProjectDeliveryDate,
            coverUrl,
            shareTextAr,
            shareTextEn);
    }

    public async Task<bool> IsProjectVisibleAsync(Guid projectId, CancellationToken ct = default)
    {
        if (!TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return false;
        }

        return await VisibleProjectsQuery(brokerageId, isPlatformVip, clock.UtcNow)
            .AnyAsync(p => p.Id == projectId, ct);
    }

    public async Task<bool> IsUnitVisibleForSavingAsync(Guid unitId, CancellationToken ct = default)
    {
        if (!TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return false;
        }

        return await VisibleUnitsQuery(brokerageId, isPlatformVip, clock.UtcNow, excludeSummaryOnly: true)
            .AnyAsync(u => u.Id == unitId, ct);
    }

    public async Task<SharedPaged.PagedResult<MarketplaceDeveloperCard>> ListDevelopersAsync(string? search, int page, int pageSize, CancellationToken ct = default)
    {
        if (!TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return new SharedPaged.PagedResult<MarketplaceDeveloperCard>([], 0, 1, 20);
        }

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

        var developers = await companies.ListApprovedDevelopersAsync(search, ct);
        var total = developers.Count;
        if (total == 0)
        {
            return new SharedPaged.PagedResult<MarketplaceDeveloperCard>([], 0, page, pageSize);
        }

        var slice = developers.Skip((page - 1) * pageSize).Take(pageSize).ToList();
        var devIds = slice.Select(d => d.Id).ToArray();
        var now = clock.UtcNow;

        var profiles = await LoadPublicDeveloperProfilesAsync(devIds, ct);
        var projectCounts = await VisibleProjectsQuery(brokerageId, isPlatformVip, now)
            .Where(p => devIds.Contains(p.TenantId))
            .GroupBy(p => p.TenantId)
            .Select(g => new { TenantId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TenantId, x => x.Count, ct);

        var offerCounts = await VisibleOffersQuery(brokerageId, isPlatformVip, now)
            .Where(o => devIds.Contains(o.TenantId))
            .GroupBy(o => o.TenantId)
            .Select(g => new { TenantId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TenantId, x => x.Count, ct);

        var logos = await LoadPrimaryAssetsByOwnerAsync(CatalogAssetOwnerKind.CompanyProfile, devIds, CatalogAssetRole.Logo, ct);

        var items = slice.Select(d =>
        {
            profiles.TryGetValue(d.Id, out var prof);
            return new MarketplaceDeveloperCard(
                d.Id,
                d.Name,
                d.CountryCode,
                prof?.About,
                prof?.Website,
                logos.GetValueOrDefault(d.Id),
                projectCounts.GetValueOrDefault(d.Id, 0),
                offerCounts.GetValueOrDefault(d.Id, 0));
        }).ToList();

        return new SharedPaged.PagedResult<MarketplaceDeveloperCard>(items, total, page, pageSize);
    }

    public async Task<MarketplaceDeveloperProfile?> GetDeveloperProfileAsync(Guid developerId, CancellationToken ct = default)
    {
        if (!TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return null;
        }

        var dev = await companies.GetApprovedDeveloperAsync(developerId, ct);
        if (dev is null)
        {
            return null;
        }

        var now = clock.UtcNow;
        var profile = await LoadPublicDeveloperProfileAsync(developerId, ct);
        var assets = await LoadAssetsAsync(CatalogAssetOwnerKind.CompanyProfile, developerId, ct);
        var logoUrl = assets.FirstOrDefault(a => a.Role == (byte)CatalogAssetRole.Logo)?.Url;
        var coverUrl = assets.FirstOrDefault(a => a.Role == (byte)CatalogAssetRole.Cover)?.Url;

        var projectsPage = await SearchProjectsAsync(new MarketplaceProjectFilter(DeveloperId: developerId, Page: 1, PageSize: 50), ct);
        var feedPage = await ListFeedPostsAsync(new MarketplaceFeedFilter(DeveloperId: developerId, Page: 1, PageSize: 20), ct);
        var offersPage = await ListActiveOffersAsync(developerId, projectId: null, page: 1, pageSize: 20, ct);

        return new MarketplaceDeveloperProfile(
            dev.Id,
            dev.Name,
            dev.CountryCode,
            profile?.About,
            profile?.Website,
            profile?.Phone,
            profile?.Email,
            logoUrl,
            coverUrl,
            projectsPage.Items,
            feedPage.Items,
            offersPage.Items);
    }

    public async Task<SharedPaged.PagedResult<MarketplaceFeedPost>> ListFeedPostsAsync(MarketplaceFeedFilter filter, CancellationToken ct = default)
    {
        if (!TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return new SharedPaged.PagedResult<MarketplaceFeedPost>([], 0, 1, 20);
        }

        var now = clock.UtcNow;
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, MaxPageSize);

        var query = VisiblePostsQuery(brokerageId, isPlatformVip, now);

        if (filter.DeveloperId.HasValue)
        {
            query = query.Where(p => p.TenantId == filter.DeveloperId.Value);
        }
        if (filter.PostType.HasValue)
        {
            var pt = (PostType)filter.PostType.Value;
            query = query.Where(p => p.Type == pt);
        }
        if (filter.RestrictToPostIds is not null)
        {
            if (filter.RestrictToPostIds.Count == 0)
            {
                return new SharedPaged.PagedResult<MarketplaceFeedPost>([], 0, page, pageSize);
            }
            query = query.Where(p => filter.RestrictToPostIds.Contains(p.Id));
        }

        var total = await query.CountAsync(ct);
        if (total == 0)
        {
            return new SharedPaged.PagedResult<MarketplaceFeedPost>([], 0, page, pageSize);
        }

        var rows = await query
            .OrderByDescending(p => p.PublishedAtUtc ?? p.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new
            {
                p.Id, p.TenantId, p.ProjectId, p.UnitId, p.Title, p.Body,
                p.Type, p.VisibilityMode, p.EarlyAccessEndsAtUtc,
                PublishedAtUtc = p.PublishedAtUtc ?? p.CreatedAtUtc
            })
            .ToListAsync(ct);

        var approvedDevs = await companies.ListApprovedDevelopersAsync(search: null, ct);
        var devNames = approvedDevs.ToDictionary(d => d.Id, d => d.Name);

        var projectIds = rows.Where(r => r.ProjectId.HasValue).Select(r => r.ProjectId!.Value).Distinct().ToArray();
        var projectNames = projectIds.Length == 0
            ? new Dictionary<Guid, string>()
            : await VisibleProjectsQuery(brokerageId, isPlatformVip, now)
                .Where(p => projectIds.Contains(p.Id))
                .Select(p => new { p.Id, p.Name })
                .ToDictionaryAsync(p => p.Id, p => p.Name, ct);

        var postIds = rows.Select(r => r.Id).ToArray();
        var postAssets = await LoadAssetsByOwnersAsync(CatalogAssetOwnerKind.Post, postIds, ct);

        var items = rows.Select(r => new MarketplaceFeedPost(
            r.Id,
            r.TenantId,
            devNames.GetValueOrDefault(r.TenantId, string.Empty),
            r.ProjectId,
            r.ProjectId.HasValue ? projectNames.GetValueOrDefault(r.ProjectId.Value) : null,
            r.UnitId,
            r.Title,
            r.Body,
            (byte)r.Type,
            (byte)r.VisibilityMode,
            r.EarlyAccessEndsAtUtc,
            r.PublishedAtUtc,
            postAssets.GetValueOrDefault(r.Id) ?? [])).ToList();

        return new SharedPaged.PagedResult<MarketplaceFeedPost>(items, total, page, pageSize);
    }

    public async Task<SharedPaged.PagedResult<MarketplaceOfferItem>> ListActiveOffersAsync(Guid? developerId, Guid? projectId, int page, int pageSize, CancellationToken ct = default)
    {
        if (!TryGetBrokerageViewer(out var brokerageId, out var isPlatformVip))
        {
            return new SharedPaged.PagedResult<MarketplaceOfferItem>([], 0, 1, 20);
        }

        var now = clock.UtcNow;
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

        var query = VisibleOffersQuery(brokerageId, isPlatformVip, now);
        if (developerId.HasValue)
        {
            query = query.Where(o => o.TenantId == developerId.Value);
        }
        if (projectId.HasValue)
        {
            query = query.Where(o => o.ProjectId == projectId.Value);
        }

        var total = await query.CountAsync(ct);
        if (total == 0)
        {
            return new SharedPaged.PagedResult<MarketplaceOfferItem>([], 0, page, pageSize);
        }

        var rows = await query
            .OrderByDescending(o => o.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(o => new
            {
                o.Id, o.TenantId, o.ProjectId, o.UnitId, o.Title, o.Description,
                o.DiscountPercent, o.DiscountAmount, o.OfferPrice, o.StartsAtUtc, o.EndsAtUtc
            })
            .ToListAsync(ct);

        var approvedDevs = await companies.ListApprovedDevelopersAsync(search: null, ct);
        var devNames = approvedDevs.ToDictionary(d => d.Id, d => d.Name);

        var projectIds = rows.Select(r => r.ProjectId).Distinct().ToArray();
        var projectNames = await VisibleProjectsQuery(brokerageId, isPlatformVip, now)
            .Where(p => projectIds.Contains(p.Id))
            .Select(p => new { p.Id, p.Name })
            .ToDictionaryAsync(p => p.Id, p => p.Name, ct);

        var unitIds = rows.Where(r => r.UnitId.HasValue).Select(r => r.UnitId!.Value).Distinct().ToArray();
        var unitCodes = unitIds.Length == 0
            ? new Dictionary<Guid, string>()
            : await VisibleUnitsQuery(brokerageId, isPlatformVip, now, excludeSummaryOnly: true)
                .Where(u => unitIds.Contains(u.Id))
                .Select(u => new { u.Id, u.Code })
                .ToDictionaryAsync(u => u.Id, u => u.Code, ct);

        var items = rows.Select(r => new MarketplaceOfferItem(
            r.Id,
            r.TenantId,
            devNames.GetValueOrDefault(r.TenantId, string.Empty),
            r.ProjectId,
            projectNames.GetValueOrDefault(r.ProjectId, string.Empty),
            r.UnitId,
            r.UnitId.HasValue ? unitCodes.GetValueOrDefault(r.UnitId.Value) : null,
            r.Title,
            r.Description,
            r.DiscountPercent,
            r.DiscountAmount,
            r.OfferPrice,
            r.StartsAtUtc,
            r.EndsAtUtc)).ToList();

        return new SharedPaged.PagedResult<MarketplaceOfferItem>(items, total, page, pageSize);
    }

    public async Task<bool> DeveloperOwnsPostAsync(Guid developerTenantId, Guid postId, CancellationToken ct = default)
        => await db.Posts.AsNoTracking()
            .AnyAsync(p => p.Id == postId && p.TenantId == developerTenantId && !p.IsDeleted, ct);

    public async Task<SponsorableProjectInfo?> GetSponsorableProjectInfoAsync(Guid projectId, CancellationToken ct = default)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        var now = clock.UtcNow;
        var row = await db.Projects.AsNoTracking().IgnoreQueryFilters()
            .Where(p => p.Id == projectId && !p.IsDeleted)
            .Select(p => new { p.Id, p.TenantId, p.Name, p.Status, p.VisibilityMode, p.EarlyAccessEndsAtUtc })
            .FirstOrDefaultAsync(ct);

        if (row is null)
        {
            return null;
        }

        var isDeveloperApproved = await companies.GetApprovedDeveloperAsync(row.TenantId, ct) is not null;
        var isPublicOrSummary = row.VisibilityMode is VisibilityMode.Public or VisibilityMode.SummaryOnly
            || (row.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && row.EarlyAccessEndsAtUtc <= now);

        return new SponsorableProjectInfo(
            row.Id,
            row.TenantId,
            row.Name,
            row.Status == ProjectStatus.Published,
            isPublicOrSummary,
            isDeveloperApproved);
    }

    public async Task<bool> IsPublishedPublicPostAsync(Guid postId, CancellationToken ct = default)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        var now = clock.UtcNow;
        return await db.Posts.AsNoTracking().IgnoreQueryFilters()
            .AnyAsync(p => p.Id == postId && !p.IsDeleted && p.Status == PostStatus.Published
                && (p.VisibilityMode == VisibilityMode.Public
                    || p.VisibilityMode == VisibilityMode.SummaryOnly
                    || (p.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && p.EarlyAccessEndsAtUtc <= now)), ct);
    }

    // -------------------------------------------------------------------------
    // Dual-Layer Visibility Query Builders (NO IsSystemBypass -> SQL Server RLS runs too!)
    // -------------------------------------------------------------------------

    private bool TryGetBrokerageViewer(out Guid brokerageTenantId, out bool isPlatformVip)
    {
        if (tenantContext is { IsAuthenticated: true, CompanyType: CompanyType.Brokerage, TenantId: { } id })
        {
            brokerageTenantId = id;
            isPlatformVip = tenantContext.IsPlatformVip;
            return true;
        }

        brokerageTenantId = Guid.Empty;
        isPlatformVip = false;
        return false;
    }

    private IQueryable<Project> VisibleProjectsQuery(Guid brokerageId, bool isPlatformVip, DateTime now)
        => db.Projects.AsNoTracking().IgnoreQueryFilters()
            .Where(p => !p.IsDeleted && p.Status == ProjectStatus.Published
                && (p.VisibilityMode == VisibilityMode.Public
                    || p.VisibilityMode == VisibilityMode.SummaryOnly
                    || (p.VisibilityMode == VisibilityMode.MyVipPartnersOnly && (
                        db.VipPartners.IgnoreQueryFilters().Any(v => v.TenantId == p.TenantId && v.BrokerageTenantId == brokerageId)
                        || db.VisibilityGrants.IgnoreQueryFilters().Any(g =>
                            g.TenantId == p.TenantId && g.TargetKind == VisibilityTargetKind.Project
                            && g.TargetId == p.Id && g.BrokerageTenantId == brokerageId)))
                    || (p.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess
                        && (isPlatformVip || (p.EarlyAccessEndsAtUtc != null && p.EarlyAccessEndsAtUtc <= now)))));

    private IQueryable<Unit> VisibleUnitsQuery(Guid brokerageId, bool isPlatformVip, DateTime now, bool excludeSummaryOnly)
        => db.Units.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted && u.Status != UnitStatus.Suspended
                && u.Project != null && !u.Project.IsDeleted && u.Project.Status == ProjectStatus.Published
                && (!excludeSummaryOnly || (u.VisibilityMode != VisibilityMode.SummaryOnly && u.Project.VisibilityMode != VisibilityMode.SummaryOnly))
                && (u.Project.VisibilityMode == VisibilityMode.Public
                    || u.Project.VisibilityMode == VisibilityMode.SummaryOnly
                    || (u.Project.VisibilityMode == VisibilityMode.MyVipPartnersOnly && (
                        db.VipPartners.IgnoreQueryFilters().Any(v => v.TenantId == u.Project.TenantId && v.BrokerageTenantId == brokerageId)
                        || db.VisibilityGrants.IgnoreQueryFilters().Any(g =>
                            g.TenantId == u.Project.TenantId && g.TargetKind == VisibilityTargetKind.Project
                            && g.TargetId == u.ProjectId && g.BrokerageTenantId == brokerageId)))
                    || (u.Project.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess
                        && (isPlatformVip || (u.Project.EarlyAccessEndsAtUtc != null && u.Project.EarlyAccessEndsAtUtc <= now))))
                && (u.VisibilityMode == VisibilityMode.Public
                    || u.VisibilityMode == VisibilityMode.SummaryOnly
                    || (u.VisibilityMode == VisibilityMode.MyVipPartnersOnly && (
                        db.VipPartners.IgnoreQueryFilters().Any(v => v.TenantId == u.TenantId && v.BrokerageTenantId == brokerageId)
                        || db.VisibilityGrants.IgnoreQueryFilters().Any(g =>
                            g.TenantId == u.TenantId && g.TargetKind == VisibilityTargetKind.Unit
                            && g.TargetId == u.Id && g.BrokerageTenantId == brokerageId)))
                    || (u.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess
                        && (isPlatformVip || (u.EarlyAccessEndsAtUtc != null && u.EarlyAccessEndsAtUtc <= now)))));

    private IQueryable<Post> VisiblePostsQuery(Guid brokerageId, bool isPlatformVip, DateTime now)
        => db.Posts.AsNoTracking().IgnoreQueryFilters()
            .Where(p => !p.IsDeleted && p.Status == PostStatus.Published
                && (p.VisibilityMode == VisibilityMode.Public
                    || p.VisibilityMode == VisibilityMode.SummaryOnly
                    || (p.VisibilityMode == VisibilityMode.MyVipPartnersOnly
                        && db.VipPartners.IgnoreQueryFilters().Any(v => v.TenantId == p.TenantId && v.BrokerageTenantId == brokerageId))
                    || (p.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess
                        && (isPlatformVip || (p.EarlyAccessEndsAtUtc != null && p.EarlyAccessEndsAtUtc <= now)))));

    private IQueryable<UnitOffer> VisibleOffersQuery(Guid brokerageId, bool isPlatformVip, DateTime now)
        => db.UnitOffers.AsNoTracking().IgnoreQueryFilters()
            .Where(o => o.IsActive && !o.IsDeleted && (o.EndsAtUtc == null || o.EndsAtUtc > now)
                && VisibleProjectsQuery(brokerageId, isPlatformVip, now).Any(p => p.Id == o.ProjectId)
                && (o.UnitId == null || VisibleUnitsQuery(brokerageId, isPlatformVip, now, excludeSummaryOnly: false).Any(u => u.Id == o.UnitId)));

    // -------------------------------------------------------------------------
    // Batch Hydration Helpers (Zero N+1)
    // -------------------------------------------------------------------------

    private async Task<List<MarketplaceProjectCard>> HydrateProjectCardsAsync(
        IReadOnlyList<ProjectRow> projects,
        IReadOnlyDictionary<Guid, string> devNames,
        Guid brokerageId,
        bool isPlatformVip,
        DateTime now,
        CancellationToken ct)
    {
        var ids = projects.Select(p => p.Id).ToArray();

        var unitStats = await VisibleUnitsQuery(brokerageId, isPlatformVip, now, excludeSummaryOnly: false)
            .Where(u => ids.Contains(u.ProjectId) && u.Status == UnitStatus.Available)
            .GroupBy(u => u.ProjectId)
            .Select(g => new
            {
                ProjectId = g.Key,
                FromPrice = g.Min(u => u.Price),
                CurrencyCode = g.Min(u => u.CurrencyCode),
                Count = g.Count(),
                SummaryOnlyCount = g.Count(u => u.VisibilityMode == VisibilityMode.SummaryOnly)
            })
            .ToDictionaryAsync(x => x.ProjectId, ct);

        var offerCounts = await VisibleOffersQuery(brokerageId, isPlatformVip, now)
            .Where(o => ids.Contains(o.ProjectId))
            .GroupBy(o => o.ProjectId)
            .Select(g => new { ProjectId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ProjectId, x => x.Count, ct);

        var covers = await LoadPrimaryAssetsByOwnerAsync(CatalogAssetOwnerKind.Project, ids, CatalogAssetRole.Cover, ct);

        return projects.Select(p =>
        {
            var units = unitStats.GetValueOrDefault(p.Id);
            var isSummaryOnly = p.VisibilityMode == VisibilityMode.SummaryOnly;

            // NEVER expose exact available count when project is SummaryOnly or contains SummaryOnly units!
            int? availableCount = isSummaryOnly || units?.SummaryOnlyCount > 0 ? null : units?.Count ?? 0;

            return new MarketplaceProjectCard(
                p.Id,
                p.TenantId,
                devNames.GetValueOrDefault(p.TenantId, string.Empty),
                p.Name,
                (byte)p.Type,
                p.City,
                p.District,
                covers.GetValueOrDefault(p.Id),
                p.DeliveryDate,
                p.DownPaymentPercent,
                p.InstallmentYears,
                (byte)p.VisibilityMode,
                p.EarlyAccessEndsAtUtc,
                IsPrivateVipAccess: p.VisibilityMode == VisibilityMode.MyVipPartnersOnly,
                IsEarlyAccessActive: p.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && p.EarlyAccessEndsAtUtc > now,
                IsSummaryOnly: isSummaryOnly,
                FromPrice: units?.FromPrice,
                CurrencyCode: units?.CurrencyCode ?? "EGP",
                AvailableUnitsCount: availableCount,
                ActiveOfferCount: offerCounts.GetValueOrDefault(p.Id, 0),
                UpdatedAtUtc: p.UpdatedAtUtc);
        }).ToList();
    }

    private async Task<List<MarketplaceOfferItem>> LoadOffersAsync(
        Guid developerId,
        Guid projectId,
        Guid? unitId,
        IReadOnlyDictionary<Guid, string> devNames,
        Guid brokerageId,
        bool isPlatformVip,
        DateTime now,
        CancellationToken ct)
    {
        var query = VisibleOffersQuery(brokerageId, isPlatformVip, now)
            .Where(o => o.TenantId == developerId && o.ProjectId == projectId);
        if (unitId.HasValue)
        {
            query = query.Where(o => o.UnitId == null || o.UnitId == unitId.Value);
        }

        var rows = await query
            .OrderByDescending(o => o.CreatedAtUtc)
            .Select(o => new
            {
                o.Id, o.TenantId, o.ProjectId, o.UnitId, o.Title, o.Description,
                o.DiscountPercent, o.DiscountAmount, o.OfferPrice, o.StartsAtUtc, o.EndsAtUtc
            })
            .ToListAsync(ct);

        if (rows.Count == 0)
        {
            return [];
        }

        var projectName = await VisibleProjectsQuery(brokerageId, isPlatformVip, now)
            .Where(p => p.Id == projectId)
            .Select(p => p.Name)
            .FirstOrDefaultAsync(ct) ?? string.Empty;

        return rows.Select(r => new MarketplaceOfferItem(
            r.Id, r.TenantId, devNames.GetValueOrDefault(r.TenantId, string.Empty),
            r.ProjectId, projectName, r.UnitId, UnitCode: null,
            r.Title, r.Description, r.DiscountPercent, r.DiscountAmount, r.OfferPrice,
            r.StartsAtUtc, r.EndsAtUtc)).ToList();
    }

    private async Task<PublicDevProfile?> LoadPublicDeveloperProfileAsync(Guid developerId, CancellationToken ct)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        return await db.CompanyProfiles.AsNoTracking().IgnoreQueryFilters()
            .Where(p => p.TenantId == developerId && !p.IsDeleted)
            .Select(p => new PublicDevProfile(p.TenantId, p.About, p.Website, p.Phone, p.Email))
            .FirstOrDefaultAsync(ct);
    }

    private async Task<Dictionary<Guid, PublicDevProfile>> LoadPublicDeveloperProfilesAsync(Guid[] developerIds, CancellationToken ct)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        return await db.CompanyProfiles.AsNoTracking().IgnoreQueryFilters()
            .Where(p => developerIds.Contains(p.TenantId) && !p.IsDeleted)
            .Select(p => new PublicDevProfile(p.TenantId, p.About, p.Website, p.Phone, p.Email))
            .ToDictionaryAsync(p => p.TenantId, ct);
    }

    private async Task<IReadOnlyList<MarketplaceAssetItem>> LoadAssetsAsync(CatalogAssetOwnerKind kind, Guid ownerId, CancellationToken ct)
    {
        var map = await LoadAssetsByOwnersAsync(kind, [ownerId], ct);
        return map.GetValueOrDefault(ownerId) ?? [];
    }

    /// <summary>Call this only for a project or a unit that the reader may see. It also reads units that the reader may not see: they decide which pages are private.</summary>
    private async Task<DrawingBook> LoadDrawingsAsync(Guid projectId, VisibilityMode mode, CancellationToken ct)
    {
        var pages = await db.DrawingPages.AsNoTracking().IgnoreQueryFilters().Where(p => !p.IsDeleted && p.ProjectId == projectId).ToListAsync(ct);
        if (pages.Count == 0)
        {
            return new DrawingBook([], [], _ => string.Empty);
        }

        List<DrawnUnit> units;
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            units = await DrawingService.UnitsOf(db.Units.AsNoTracking().IgnoreQueryFilters(), projectId).ToListAsync(ct);
        }

        return new DrawingBook(pages, units, page => storage.CreateObjectDownloadUrl(page.StorageKey, clock.UtcNow).Url, mode == VisibilityMode.Public);
    }

    private async Task<Dictionary<Guid, IReadOnlyList<MarketplaceAssetItem>>> LoadAssetsByOwnersAsync(
        CatalogAssetOwnerKind kind,
        Guid[] ownerIds,
        CancellationToken ct)
    {
        if (ownerIds.Length == 0)
        {
            return [];
        }

        var rows = await db.CatalogAssets.AsNoTracking().IgnoreQueryFilters()
            .Where(a => !a.IsDeleted && a.OwnerKind == kind && ownerIds.Contains(a.OwnerId))
            .OrderBy(a => a.SortOrder)
            .Select(a => new { a.Id, a.OwnerId, a.Role, a.FileName, a.ContentType, a.StorageKey, a.ExternalUrl })
            .ToListAsync(ct);

        var now = clock.UtcNow;
        var result = new Dictionary<Guid, List<MarketplaceAssetItem>>();
        foreach (var row in rows)
        {
            var url = PhotoLinks.UrlOf(storage, row.StorageKey, row.ExternalUrl, now);
            if (!result.TryGetValue(row.OwnerId, out var list))
            {
                list = [];
                result[row.OwnerId] = list;
            }
            list.Add(new MarketplaceAssetItem(row.Id, (byte)row.Role, row.FileName, row.ContentType, url));
        }

        return result.ToDictionary(kvp => kvp.Key, kvp => (IReadOnlyList<MarketplaceAssetItem>)kvp.Value);
    }

    private async Task<Dictionary<Guid, string>> LoadPrimaryAssetsByOwnerAsync(
        CatalogAssetOwnerKind kind,
        Guid[] ownerIds,
        CatalogAssetRole preferredRole,
        CancellationToken ct)
    {
        var all = await LoadAssetsByOwnersAsync(kind, ownerIds, ct);
        var map = new Dictionary<Guid, string>();
        foreach (var (ownerId, list) in all)
        {
            var images = list.Where(a => a.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase)).ToList();
            var pick = images.FirstOrDefault(a => a.Role == (byte)preferredRole) ?? images.FirstOrDefault();
            if (pick is not null)
            {
                map[ownerId] = pick.Url;
            }
        }
        return map;
    }

    /// <summary>A unit shows its own photo, or the cover of its project when it has none.</summary>
    private async Task<List<MarketplaceUnitCard>> WithCoversAsync(List<MarketplaceUnitCard> cards, CancellationToken ct)
    {
        var unitCovers = await LoadPrimaryAssetsByOwnerAsync(
            CatalogAssetOwnerKind.Unit, cards.Select(c => c.Id).ToArray(), CatalogAssetRole.Cover, ct);
        var projectCovers = await LoadPrimaryAssetsByOwnerAsync(
            CatalogAssetOwnerKind.Project, cards.Select(c => c.ProjectId).Distinct().ToArray(), CatalogAssetRole.Cover, ct);
        return cards
            .Select(c => c with { CoverImageUrl = unitCovers.GetValueOrDefault(c.Id) ?? projectCovers.GetValueOrDefault(c.ProjectId) })
            .ToList();
    }

    private static MarketplaceUnitCard ToUnitCard(UnitRow u, string devName, bool hasOffer, DateTime now) => new(
        u.Id, u.TenantId, devName, u.ProjectId, u.ProjectName, (byte)u.ProjectType, u.City, u.District,
        u.Code, (byte)u.UnitType, u.AreaSqm, u.Bedrooms, u.Bathrooms, u.Floor, u.View, u.Finishing,
        u.Price, u.CurrencyCode, u.DownPayment, (byte)u.Status, (byte)u.VisibilityMode, u.EarlyAccessEndsAtUtc,
        IsPrivateVipAccess: u.VisibilityMode == VisibilityMode.MyVipPartnersOnly,
        IsEarlyAccessActive: u.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && u.EarlyAccessEndsAtUtc > now,
        HasActiveOffer: hasOffer,
        UpdatedAtUtc: u.UpdatedAtUtc,
        UnitCommissionPercent: u.CommissionPercent);

    private sealed record PublicDevProfile(Guid TenantId, string? About, string? Website, string? Phone, string? Email);
    private sealed record ProjectRow(
        Guid Id, Guid TenantId, string Name, ProjectType Type, string City, string District,
        DateOnly? DeliveryDate, decimal? DownPaymentPercent, int? InstallmentYears,
        VisibilityMode VisibilityMode, DateTime? EarlyAccessEndsAtUtc, DateTime UpdatedAtUtc);
    private sealed record ProjectDetailRow(
        Guid Id, Guid TenantId, string Name, ProjectType Type, string City, string District,
        string? Description, string? Facilities, DateOnly? DeliveryDate, decimal? DownPaymentPercent, int? InstallmentYears,
        VisibilityMode VisibilityMode, DateTime? EarlyAccessEndsAtUtc, DateTime UpdatedAtUtc);
    private sealed record UnitRow(
        Guid Id, Guid TenantId, Guid ProjectId, string ProjectName, ProjectType ProjectType, string City, string District,
        string Code, UnitType UnitType, decimal AreaSqm, int? Bedrooms, int? Bathrooms, string? Floor, string? View,
        string? Finishing, decimal Price, string CurrencyCode, decimal? DownPayment, UnitStatus Status,
        VisibilityMode VisibilityMode, DateTime? EarlyAccessEndsAtUtc, DateTime UpdatedAtUtc, decimal? CommissionPercent);
}

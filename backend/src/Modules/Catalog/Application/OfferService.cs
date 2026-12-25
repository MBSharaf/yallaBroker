using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application;

public interface IOfferService
{
    Task<IReadOnlyList<UnitOfferDto>> OffersAsync(Guid? projectId, Guid? unitId, CancellationToken ct = default);
    Task<Result<UnitOfferDto>> CreateOfferAsync(SaveOfferRequest request, CancellationToken ct = default);
    Task<Result<UnitOfferDto>> UpdateOfferAsync(Guid id, SaveOfferRequest request, CancellationToken ct = default);
    Task<Result<UnitOfferDto>> StopOfferAsync(Guid id, CancellationToken ct = default);
    Task<Result> DeleteOfferAsync(Guid id, CancellationToken ct = default);
}

public sealed class OfferService(
    CatalogDbContext db,
    ITenantContext tenant,
    IDateTimeProvider clock,
    PriceGuard priceGuard,
    ICompanyEntitlementReader entitlements) : IOfferService
{
    private const int MaxListSize = 200;

    public async Task<IReadOnlyList<UnitOfferDto>> OffersAsync(Guid? projectId, Guid? unitId, CancellationToken ct = default)
    {
        var query = db.UnitOffers.AsNoTracking();
        if (projectId.HasValue)
        {
            query = query.Where(o => o.ProjectId == projectId.Value);
        }

        if (unitId.HasValue)
        {
            query = query.Where(o => o.UnitId == unitId.Value);
        }

        return await ProjectOfferDtos(query.OrderByDescending(o => o.IsActive).ThenByDescending(o => o.CreatedAtUtc).Take(MaxListSize)).ToListAsync(ct);
    }

    public async Task<Result<UnitOfferDto>> CreateOfferAsync(SaveOfferRequest request, CancellationToken ct = default)
    {
        if (!await db.Projects.AsNoTracking().AnyAsync(p => p.Id == request.ProjectId, ct))
        {
            return CatalogErrors.ProjectNotFound;
        }

        if (request.UnitId.HasValue && !await db.Units.AsNoTracking().AnyAsync(u => u.Id == request.UnitId.Value && u.ProjectId == request.ProjectId, ct))
        {
            return CatalogErrors.UnitNotFound;
        }

        if (await entitlements.FindStopAsync(tenant.TenantId!.Value, ct) is { } stopped)
        {
            return stopped;
        }

        if (await priceGuard.CheckOfferAsync(request.ProjectId, request.UnitId, request.DiscountPercent, request.DiscountAmount, request.OfferPrice, ct) is { } refused)
        {
            return refused;
        }

        var offer = UnitOffer.Create(tenant.TenantId!.Value, request.ProjectId, request.UnitId, request.ToDetails());
        db.UnitOffers.Add(offer);
        db.AddAuditEntry(clock, new AuditEntry("OFFER_CREATED", nameof(UnitOffer), offer.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { offer.ProjectId, offer.UnitId, offer.Title, offer.DiscountPercent, offer.OfferPrice })));
        db.AddOutboxEvent(new ProjectUpdatedEvent(Guid.CreateVersion7(), clock.UtcNow, offer.ProjectId, "offer", offer.UnitId.HasValue ? 1 : 0));
        await db.SaveChangesAsync(ct);

        return await ProjectOfferDtos(db.UnitOffers.AsNoTracking().Where(o => o.Id == offer.Id)).FirstAsync(ct);
    }

    public async Task<Result<UnitOfferDto>> UpdateOfferAsync(Guid id, SaveOfferRequest request, CancellationToken ct = default)
    {
        var offer = await db.UnitOffers.FirstOrDefaultAsync(o => o.Id == id, ct);
        if (offer is null)
        {
            return CatalogErrors.OfferNotFound;
        }

        if (await priceGuard.CheckOfferAsync(offer.ProjectId, offer.UnitId, request.DiscountPercent, request.DiscountAmount, request.OfferPrice, ct) is { } refused)
        {
            return refused;
        }

        var before = new { offer.Title, offer.DiscountPercent, offer.DiscountAmount, offer.OfferPrice, offer.EndsAtUtc };
        offer.Update(request.ToDetails());
        db.AddAuditEntry(clock, new AuditEntry("OFFER_UPDATED", nameof(UnitOffer), offer.Id.ToString(),
            AuditJson.Serialize(before), AuditJson.Serialize(new { offer.Title, offer.DiscountPercent, offer.DiscountAmount, offer.OfferPrice, offer.EndsAtUtc })));
        await db.SaveChangesAsync(ct);

        return await ProjectOfferDtos(db.UnitOffers.AsNoTracking().Where(o => o.Id == offer.Id)).FirstAsync(ct);
    }

    public async Task<Result<UnitOfferDto>> StopOfferAsync(Guid id, CancellationToken ct = default)
    {
        var offer = await db.UnitOffers.FirstOrDefaultAsync(o => o.Id == id, ct);
        if (offer is null)
        {
            return CatalogErrors.OfferNotFound;
        }

        offer.Stop();
        db.AddAuditEntry(clock, new AuditEntry("OFFER_STOPPED", nameof(UnitOffer), offer.Id.ToString()));
        await db.SaveChangesAsync(ct);
        return await ProjectOfferDtos(db.UnitOffers.AsNoTracking().Where(o => o.Id == offer.Id)).FirstAsync(ct);
    }

    public async Task<Result> DeleteOfferAsync(Guid id, CancellationToken ct = default)
    {
        var offer = await db.UnitOffers.FirstOrDefaultAsync(o => o.Id == id, ct);
        if (offer is null)
        {
            return Result.Failure(CatalogErrors.OfferNotFound);
        }

        db.UnitOffers.Remove(offer);
        db.AddAuditEntry(clock, new AuditEntry("OFFER_DELETED", nameof(UnitOffer), offer.Id.ToString()));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    private IQueryable<UnitOfferDto> ProjectOfferDtos(IQueryable<UnitOffer> query)
        => query.Select(o => new UnitOfferDto(
            o.Id, o.ProjectId, db.Projects.Where(p => p.Id == o.ProjectId).Select(p => p.Name).FirstOrDefault() ?? string.Empty,
            o.UnitId, o.UnitId == null ? null : db.Units.Where(u => u.Id == o.UnitId).Select(u => u.Code).FirstOrDefault(),
            o.Title, o.Description, o.DiscountPercent, o.DiscountAmount, o.OfferPrice,
            o.StartsAtUtc, o.EndsAtUtc, o.IsActive, o.CreatedAtUtc));
}

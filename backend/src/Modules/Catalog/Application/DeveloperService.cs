using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Email;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application;

public interface IDeveloperService
{
    Task<ProfileDto> ProfileAsync(CancellationToken ct = default);
    Task<ProfileDto> UpdateProfileAsync(UpdateProfileRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<VipPartnerDto>> PartnersAsync(CancellationToken ct = default);
    Task<IReadOnlyList<CompanyListing>> SearchBrokeragesAsync(string? name, CancellationToken ct = default);
    Task<Result> AddPartnerAsync(Guid brokerageId, CancellationToken ct = default);
    Task RemovePartnerAsync(Guid brokerageId, CancellationToken ct = default);
    Task<Result<WhatsAppMessage>> WhatsAppAsync(WhatsAppRequest request, CancellationToken ct = default);
}

/// <summary>The developer's public profile, private VIP partners, and WhatsApp messages.</summary>
public sealed class DeveloperService(
    CatalogDbContext db,
    TenantContext tenant,
    IDateTimeProvider clock,
    ICompanyDirectory companies,
    WebAppLinks links,
    PublicListing listing,
    IWhatsAppAnalyticsRecorder? whatsAppAnalytics = null) : IDeveloperService
{
    private const int SearchResults = 10;
    private const int MinSearchLength = 2;
    private const int MaxPartnersList = 500;

    public async Task<ProfileDto> ProfileAsync(CancellationToken ct)
    {
        var profile = await db.CompanyProfiles.AsNoTracking().FirstOrDefaultAsync(ct);
        var name = await companies.GetNameAsync(tenant.TenantId!.Value, ct);
        return new ProfileDto(name ?? string.Empty, profile?.About, profile?.Website, profile?.Phone, profile?.Email);
    }

    public async Task<ProfileDto> UpdateProfileAsync(UpdateProfileRequest request, CancellationToken ct)
    {
        var profile = await db.CompanyProfiles.FirstOrDefaultAsync(ct);
        if (profile is null)
        {
            profile = CompanyProfile.Create(tenant.TenantId!.Value);
            db.CompanyProfiles.Add(profile);
        }

        profile.Update(request.About, request.Website, request.Phone, request.Email);
        db.AddAuditEntry(clock, new AuditEntry("COMPANY_PROFILE_UPDATED", nameof(CompanyProfile), profile.Id.ToString()));
        await db.SaveChangesAsync(ct);
        return await ProfileAsync(ct);
    }

    public async Task<IReadOnlyList<VipPartnerDto>> PartnersAsync(CancellationToken ct)
    {
        var partners = await db.VipPartners.AsNoTracking()
            .OrderByDescending(p => p.AddedAtUtc)
            .Take(MaxPartnersList)
            .ToDictionaryAsync(p => p.BrokerageTenantId, p => p.AddedAtUtc, ct);
        return (await companies.GetBrokeragesAsync(partners.Keys, ct))
            .Select(c => new VipPartnerDto(c.Id, c.Name, c.IsPlatformVip, partners[c.Id]))
            .ToList();
    }

    /// <summary>At least two letters, so that the list of brokerages cannot be read out in one call.</summary>
    public async Task<IReadOnlyList<CompanyListing>> SearchBrokeragesAsync(string? name, CancellationToken ct)
        => name?.Trim() is { Length: >= MinSearchLength } part ? await companies.SearchBrokeragesAsync(part, SearchResults, ct) : [];

    public async Task<Result> AddPartnerAsync(Guid brokerageId, CancellationToken ct)
    {
        if ((await companies.GetBrokeragesAsync([brokerageId], ct)).Count == 0)
        {
            return Result.Failure(CatalogErrors.BrokerageNotFound);
        }

        if (!await db.VipPartners.AsNoTracking().AnyAsync(p => p.BrokerageTenantId == brokerageId, ct))
        {
            db.VipPartners.Add(new VipPartner { TenantId = tenant.TenantId!.Value, BrokerageTenantId = brokerageId, AddedAtUtc = clock.UtcNow });
            db.AddAuditEntry(clock, new AuditEntry("VIP_PARTNER_ADDED", nameof(VipPartner), brokerageId.ToString()));
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (ex.IsDuplicateKey())
            {
                // A colleague added the same partner at the same moment.
            }
        }

        return Result.Success();
    }

    public async Task RemovePartnerAsync(Guid brokerageId, CancellationToken ct)
    {
        if (await db.VipPartners.FirstOrDefaultAsync(p => p.BrokerageTenantId == brokerageId, ct) is { } partner)
        {
            db.VipPartners.Remove(partner);
            db.AddAuditEntry(clock, new AuditEntry("VIP_PARTNER_REMOVED", nameof(VipPartner), brokerageId.ToString()));
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task<Result<WhatsAppMessage>> WhatsAppAsync(WhatsAppRequest request, CancellationToken ct)
    {
        var project = await db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == request.ProjectId, ct);
        if (project is null)
        {
            return CatalogErrors.ProjectNotFound;
        }

        if (!PublicListing.IsOpen(project))
        {
            return CatalogErrors.NotPublic;
        }

        var arabic = request.Language == "ar";
        if (request.UnitId is { } unitId)
        {
            return await UnitMessageAsync(project.Id, unitId, arabic, ct);
        }

        var developer = await companies.GetNameAsync(tenant.TenantId!.Value, ct);
        var units = OpenUnits(project.Id);
        var fromPrice = await units.MinAsync(u => (decimal?)u.Price, ct);

        // The exact number of units stays private in summary mode.
        int? count = project.VisibilityMode == VisibilityMode.Public && !await units.AnyAsync(u => u.VisibilityMode == VisibilityMode.SummaryOnly, ct)
            ? await units.CountAsync(ct)
            : null;

        var link = links.To($"p/{project.Id}");
        var text = new StringBuilder();
        void Line(string ar, string en) => text.Append(arabic ? ar : en).Append('\n');

        Line($"*{project.Name}* من {developer}", $"*{project.Name}* by {developer}");
        Line($"{project.District}، {project.City}", $"{project.District}, {project.City}");
        if (fromPrice is { } price)
        {
            var amount = price.ToString("N0", CultureInfo.InvariantCulture);
            Line($"الأسعار تبدأ من {amount} جنيه", $"Prices from EGP {amount}");
        }

        if (count > 0)
        {
            Line($"عدد الوحدات المتاحة: {count}", $"Units available: {count}");
        }

        if (project is { DownPaymentPercent: { } down, InstallmentYears: { } years })
        {
            Line($"مقدم {down:0.##}% وتقسيط على {ArabicCount.Years(years)}", $"{down:0.##}% down payment, {years}-year installments");
        }

        text.Append('\n');
        Line("المتاح والأسعار من هنا:", "For availability and prices:");
        text.Append(link);

        if (whatsAppAnalytics is not null)
        {
            await whatsAppAnalytics.RecordBroadcastGeneratedAsync(tenant.TenantId!.Value, project.Id, project.Name, arabic ? "ar" : "en", ct);
        }

        return new WhatsAppMessage(text.ToString(), link);
    }

    private async Task<Result<WhatsAppMessage>> UnitMessageAsync(Guid projectId, Guid unitId, bool arabic, CancellationToken ct)
    {
        var found = await listing.UnitAsync(unitId, ct);
        if (found.IsFailure || found.Value.ProjectId != projectId)
        {
            return CatalogErrors.NotPublic;
        }

        var unit = found.Value;
        var link = links.To($"u/{unit.Id}");
        var price = unit.Price.ToString("N0", CultureInfo.InvariantCulture);
        var rooms = unit.Bedrooms is { } count ? $" · {count} bedrooms" : string.Empty;
        var years = unit.InstallmentYears is { } length ? $" · {length}-year installments" : string.Empty;
        return new WhatsAppMessage(arabic
            ? $"*{UnitNames.Arabic(unit.Type)} في {unit.ProjectName}* من {unit.DeveloperName}\n{PublicListing.Facts(unit)}\nالسعر: {price} جنيه\n\nالصور والتفاصيل:\n{link}"
            : $"*{unit.Type} in {unit.ProjectName}* by {unit.DeveloperName}\n{unit.District}, {unit.City}\n{unit.AreaSqm:0.##} sqm{rooms}{years}\nPrice: EGP {price}\n\nPhotos and details:\n{link}", link);
    }

    private IQueryable<Unit> OpenUnits(Guid projectId)
        => db.Units.AsNoTracking().Where(u => u.ProjectId == projectId && u.Status == UnitStatus.Available
            && (u.VisibilityMode == VisibilityMode.Public || u.VisibilityMode == VisibilityMode.SummaryOnly));
}

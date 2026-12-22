using Microsoft.EntityFrameworkCore;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;

namespace Platform.Modules.Identity.Application;

/// <summary>
/// Allows Billing to automatically toggle Brokerage Platform VIP status (48h Early Access + VIP Badge)
/// strictly upon verified Paymob payment settlement without exposing IdentityDbContext.
/// </summary>
public sealed class CompanyVipActivationBridge(
    IdentityDbContext db,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock) : ICompanyVipActivationBridge
{
    public async Task<bool> SetBrokeragePlatformVipAsync(
        Guid companyId,
        bool isPlatformVip,
        string reason,
        CancellationToken cancellationToken = default)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        var company = await db.Companies.IgnoreQueryFilters()
            .FirstOrDefaultAsync(c => !c.IsDeleted && c.Id == companyId && c.CompanyType == CompanyType.Brokerage, cancellationToken);

        if (company is null)
        {
            return false;
        }

        var prev = company.IsPlatformVip;
        if (prev == isPlatformVip)
        {
            return true;
        }

        company.SetPlatformVip(isPlatformVip);
        db.AddAuditEntry(clock, new AuditEntry(
            isPlatformVip ? "Company.PlatformVipActivatedByBilling" : "Company.PlatformVipRevokedByBilling",
            nameof(Company),
            company.Id.ToString(),
            OverrideTenantId: company.Id,
            OverrideActorType: ActorType.SystemWorker,
            PreviousValuesJson: AuditJson.Serialize(new { IsPlatformVip = prev }),
            NewValuesJson: AuditJson.Serialize(new { IsPlatformVip = isPlatformVip, Reason = reason })));

        await db.SaveChangesAsync(cancellationToken);
        return true;
    }
}

using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Modules.Brokerage.Domain;
using Platform.Modules.Brokerage.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Brokerage.Application;

public interface IBrokerageProfileService
{
    Task<Result<BrokerageProfileDto>> GetProfileAsync(CancellationToken ct = default);
    Task<Result<BrokerageProfileDto>> UpdateProfileAsync(UpdateBrokerageProfileRequest request, CancellationToken ct = default);
}

public sealed class BrokerageProfileService(
    BrokerageDbContext db,
    IBrokerageCompanyReader companyReader,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IBrokerageProfileService
{
    public async Task<Result<BrokerageProfileDto>> GetProfileAsync(CancellationToken ct = default)
    {
        if (tenantContext.TenantId is not { } tenantId || tenantContext.CompanyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only approved brokerage companies can access this profile.");
        }

        var identity = await companyReader.GetBrokerageIdentityAsync(tenantId, ct);
        if (identity is null)
        {
            return Error.NotFound("COMPANY_NOT_FOUND", "Brokerage company not found.");
        }

        var profile = await db.BrokerageProfiles.AsNoTracking().FirstOrDefaultAsync(ct);

        return Result<BrokerageProfileDto>.Success(new BrokerageProfileDto(
            CompanyId: identity.CompanyId,
            CompanyName: identity.Name,
            LegalName: identity.LegalName,
            CountryCode: identity.CountryCode,
            GoeicRegistryNo: identity.GoeicRegistryNo,
            IsPlatformVip: identity.IsPlatformVip,
            VerifiedAtUtc: identity.VerifiedAtUtc,
            About: profile?.About,
            Website: profile?.Website,
            Phone: profile?.Phone ?? identity.PhoneNumber,
            Email: profile?.Email ?? identity.OfficialEmail,
            City: profile?.City ?? identity.Address,
            Specialization: profile?.Specialization));
    }

    public async Task<Result<BrokerageProfileDto>> UpdateProfileAsync(UpdateBrokerageProfileRequest request, CancellationToken ct = default)
    {
        if (tenantContext.TenantId is not { } tenantId || tenantContext.CompanyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only approved brokerage companies can update this profile.");
        }

        var profile = await db.BrokerageProfiles.FirstOrDefaultAsync(ct);
        if (profile is null)
        {
            profile = BrokerageProfile.Create(tenantId);
            db.BrokerageProfiles.Add(profile);
        }

        var before = new { profile.About, profile.Website, profile.Phone, profile.Email, profile.City, profile.Specialization };
        profile.Update(request.About, request.Website, request.Phone, request.Email, request.City, request.Specialization);

        var now = clock.UtcNow;
        db.AddAuditEntry(clock, new AuditEntry(
            "BROKERAGE_PROFILE_UPDATED",
            nameof(BrokerageProfile),
            profile.Id.ToString(),
            AuditJson.Serialize(before),
            AuditJson.Serialize(new { profile.About, profile.Website, profile.Phone, profile.Email, profile.City, profile.Specialization })));

        db.ActivityLogs.Add(ActivityLog.Create(
            tenantId,
            tenantContext.UserId,
            tenantContext.ActorType,
            "BROKERAGE_PROFILE_UPDATED",
            nameof(BrokerageProfile),
            profile.Id.ToString(),
            "Updated brokerage company profile details.",
            now));

        await db.SaveChangesAsync(ct);
        return await GetProfileAsync(ct);
    }
}

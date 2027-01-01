using Microsoft.EntityFrameworkCore;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Identity.Application;

public sealed record AdminCompanyUserDto(
    Guid Id, string FullName, string Email, bool IsCompanyOwner, UserStatus Status, bool EmailConfirmed, bool MfaEnabled, DateTime? LastLoginAtUtc, DateTime CreatedAtUtc);

public sealed record BlockUserRequest(bool Blocked, string? Reason = null);

public interface ICompanyUsersAdminService
{
    Task<IReadOnlyList<AdminCompanyUserDto>> ListAsync(Guid companyId, CancellationToken ct = default);
    Task<Result<AdminCompanyUserDto>> SetBlockedAsync(Guid companyId, Guid userId, BlockUserRequest request, string? ipAddress, CancellationToken ct = default);
}

/// <summary>Lets the platform team stop one person without stopping their company.</summary>
public sealed class CompanyUsersAdminService(IdentityDbContext db, TenantContext tenant, IDateTimeProvider clock, IPushDeviceRevoker? pushRevoker = null) : ICompanyUsersAdminService
{
    private const int MaxListed = 500;

    public async Task<IReadOnlyList<AdminCompanyUserDto>> ListAsync(Guid companyId, CancellationToken ct = default)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        return await db.Users.AsNoTracking()
            .Where(u => u.CompanyId == companyId && !u.IsPlatformUser)
            .OrderByDescending(u => u.IsCompanyOwner).ThenBy(u => u.FullName)
            .Take(MaxListed)
            .Select(u => new AdminCompanyUserDto(u.Id, u.FullName, u.Email, u.IsCompanyOwner, u.Status, u.EmailConfirmed, u.MfaEnabled, u.LastLoginAtUtc, u.CreatedAtUtc))
            .ToListAsync(ct);
    }

    public async Task<Result<AdminCompanyUserDto>> SetBlockedAsync(Guid companyId, Guid userId, BlockUserRequest request, string? ipAddress, CancellationToken ct = default)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId && u.CompanyId == companyId && !u.IsPlatformUser, ct);
        if (user is null)
        {
            return Error.NotFound("USER_NOT_FOUND", "User not found.");
        }

        if (request.Blocked)
        {
            // This also changes the security stamp, which ends every session of the account at once.
            user.Block();
        }
        else
        {
            user.Unblock();
        }

        db.AddAuditEntry(clock, new AuditEntry(
            request.Blocked ? "COMPANY_USER_BLOCKED" : "COMPANY_USER_UNBLOCKED", nameof(User), user.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { request.Reason }), IpAddress: ipAddress, OverrideTenantId: companyId));
        await db.SaveChangesAsync(ct);
        if (request.Blocked && pushRevoker is not null)
        {
            await pushRevoker.RevokeAllForUserAsync(userId, ct);
        }

        return new AdminCompanyUserDto(
            user.Id, user.FullName, user.Email, user.IsCompanyOwner, user.Status, user.EmailConfirmed, user.MfaEnabled, user.LastLoginAtUtc, user.CreatedAtUtc);
    }
}

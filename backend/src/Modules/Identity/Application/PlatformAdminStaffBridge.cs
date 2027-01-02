using Microsoft.EntityFrameworkCore;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using SharedPaged = Platform.Shared.Primitives;

namespace Platform.Modules.Identity.Application;

/// <summary>
/// Cross-module bridge for Platform Admin staff management and Identity aggregate metrics.
/// Executes strictly for Platform Admin operations without exposing IdentityDbContext to PlatformAdmin.
/// </summary>
public sealed class PlatformAdminStaffBridge(
    IdentityDbContext db,
    IPasswordHashingService passwordHasher,
    TenantContext tenantContext,
    IDateTimeProvider clock) : IPlatformAdminStaffBridge
{
    public async Task<SharedPaged.PagedResult<PlatformAdminStaffItem>> ListPlatformAdminsAsync(
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var query = db.Users.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted && u.IsPlatformUser);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(u =>
                u.FullName.Contains(term)
                || u.Email.Contains(term)
                || (u.PlatformRole != null && u.PlatformRole.Contains(term)));
        }

        var total = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(u => u.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(u => new PlatformAdminStaffItem(
                u.Id,
                u.Email,
                u.FullName,
                u.PlatformRole ?? "Platform Admin",
                u.Status == UserStatus.Active,
                u.MfaEnabled,
                u.LastLoginAtUtc,
                u.CreatedAtUtc))
            .ToListAsync(cancellationToken);

        return new SharedPaged.PagedResult<PlatformAdminStaffItem>(items, total, page, pageSize);
    }

    public async Task<PlatformAdminStaffItem?> GetPlatformAdminByIdAsync(
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Users.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted && u.IsPlatformUser && u.Id == userId)
            .Select(u => new PlatformAdminStaffItem(
                u.Id,
                u.Email,
                u.FullName,
                u.PlatformRole ?? "Platform Admin",
                u.Status == UserStatus.Active,
                u.MfaEnabled,
                u.LastLoginAtUtc,
                u.CreatedAtUtc))
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<Result<PlatformAdminStaffItem>> CreatePlatformAdminAsync(
        string email,
        string fullName,
        string platformRole,
        string plainPassword,
        CancellationToken cancellationToken = default)
    {
        var normalized = email.Trim().ToUpperInvariant();
        using var bypass = tenantContext.BeginTemporarySystemBypass();

        var exists = await db.Users.AsNoTracking().IgnoreQueryFilters()
            .AnyAsync(u => !u.IsDeleted && u.NormalizedEmail == normalized, cancellationToken);
        if (exists)
        {
            return Result<PlatformAdminStaffItem>.Failure(
                Error.Conflict("DUPLICATE_EMAIL", "A user account with this email already exists."));
        }

        var hash = passwordHasher.HashPassword(plainPassword);
        var user = User.CreatePlatformAdmin(email, fullName, platformRole, hash, emailConfirmed: true);
        db.Users.Add(user);
        await db.SaveChangesAsync(cancellationToken);

        return Result<PlatformAdminStaffItem>.Success(new PlatformAdminStaffItem(
            user.Id,
            user.Email,
            user.FullName,
            user.PlatformRole ?? platformRole,
            user.Status == UserStatus.Active,
            user.MfaEnabled,
            user.LastLoginAtUtc,
            user.CreatedAtUtc));
    }

    public async Task<Result<PlatformAdminStaffItem>> ResetPlatformAdminMfaAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var user = await db.Users.IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => !u.IsDeleted && u.IsPlatformUser && u.Id == userId, cancellationToken);
        if (user is null)
        {
            return Error.NotFound("PLATFORM_ADMIN_NOT_FOUND", "Platform administrator account was not found.");
        }

        // This also changes the security stamp, which ends every session of the account.
        user.DisableMfa();
        await db.SaveChangesAsync(cancellationToken);
        return (await GetPlatformAdminByIdAsync(userId, cancellationToken))!;
    }

    public async Task<Result<PlatformAdminStaffItem>> UpdatePlatformAdminRoleAsync(
        Guid userId,
        string platformRole,
        CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var user = await db.Users.IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => !u.IsDeleted && u.IsPlatformUser && u.Id == userId, cancellationToken);
        if (user is null)
        {
            return Result<PlatformAdminStaffItem>.Failure(
                Error.NotFound("PLATFORM_ADMIN_NOT_FOUND", "Platform administrator account was not found."));
        }

        user.UpdatePlatformRole(platformRole);
        await db.SaveChangesAsync(cancellationToken);

        return Result<PlatformAdminStaffItem>.Success(new PlatformAdminStaffItem(
            user.Id,
            user.Email,
            user.FullName,
            user.PlatformRole ?? platformRole,
            user.Status == UserStatus.Active,
            user.MfaEnabled,
            user.LastLoginAtUtc,
            user.CreatedAtUtc));
    }

    public async Task<Result<PlatformAdminStaffItem>> SetPlatformAdminActiveStatusAsync(
        Guid userId,
        bool isActive,
        string reason,
        CancellationToken cancellationToken = default)
    {
        var now = clock.UtcNow;
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var user = await db.Users.IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => !u.IsDeleted && u.IsPlatformUser && u.Id == userId, cancellationToken);
        if (user is null)
        {
            return Result<PlatformAdminStaffItem>.Failure(
                Error.NotFound("PLATFORM_ADMIN_NOT_FOUND", "Platform administrator account was not found."));
        }

        if (isActive)
        {
            user.Reactivate();
        }
        else
        {
            user.Deactivate();
            var activeTokens = await db.RefreshTokens
                .Where(rt => rt.UserId == user.Id && rt.RevokedAtUtc == null)
                .ToListAsync(cancellationToken);
            foreach (var rt in activeTokens)
            {
                rt.Revoke(now, reason);
            }

            var activeDevices = await db.UserDevices
                .Where(d => d.UserId == user.Id && !d.IsRevoked)
                .ToListAsync(cancellationToken);
            foreach (var device in activeDevices)
            {
                device.Revoke(now);
            }
        }

        await db.SaveChangesAsync(cancellationToken);

        return Result<PlatformAdminStaffItem>.Success(new PlatformAdminStaffItem(
            user.Id,
            user.Email,
            user.FullName,
            user.PlatformRole ?? "Platform Admin",
            user.Status == UserStatus.Active,
            user.MfaEnabled,
            user.LastLoginAtUtc,
            user.CreatedAtUtc));
    }

    public async Task<int> CountActiveSuperAdminsAsync(CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var roles = await db.Users.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted && u.IsPlatformUser && u.Status == UserStatus.Active && u.PlatformRole != null)
            .Select(u => u.PlatformRole!)
            .ToListAsync(cancellationToken);

        return roles.Count(IsSuperAdminRoleName);
    }

    public async Task<int> CountAdminsInRoleAsync(string roleName, CancellationToken cancellationToken = default)
    {
        var target = NormalizeRoleKey(roleName);
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var roles = await db.Users.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted && u.IsPlatformUser && u.PlatformRole != null)
            .Select(u => u.PlatformRole!)
            .ToListAsync(cancellationToken);

        return roles.Count(r => string.Equals(NormalizeRoleKey(r), target, StringComparison.OrdinalIgnoreCase));
    }

    public async Task<IdentityPlatformMetrics> GetIdentityAnalyticsSnapshotAsync(CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var companies = await db.Companies.AsNoTracking().IgnoreQueryFilters()
            .Where(c => !c.IsDeleted)
            .Select(c => new { c.CompanyType, c.Status, c.IsPlatformVip })
            .ToListAsync(cancellationToken);

        var users = await db.Users.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted && u.Status == UserStatus.Active)
            .GroupBy(u => new
            {
                u.IsPlatformUser,
                CompanyType = u.Company != null ? (CompanyType?)u.Company.CompanyType : null,
                CompanyStatus = u.Company != null ? (CompanyStatus?)u.Company.Status : null
            })
            .Select(g => new { g.Key.IsPlatformUser, g.Key.CompanyType, g.Key.CompanyStatus, Count = g.Count() })
            .ToListAsync(cancellationToken);

        return new IdentityPlatformMetrics(
            TotalCompanies: companies.Count,
            ActiveDevelopers: companies.Count(c => c.CompanyType == CompanyType.Developer && c.Status == CompanyStatus.Approved),
            ActiveBrokerages: companies.Count(c => c.CompanyType == CompanyType.Brokerage && c.Status == CompanyStatus.Approved),
            PendingCompanies: companies.Count(c => c.Status == CompanyStatus.Pending),
            UnderReviewCompanies: companies.Count(c => c.Status == CompanyStatus.UnderReview),
            SuspendedCompanies: companies.Count(c => c.Status == CompanyStatus.Suspended),
            PlatformVipBrokerages: companies.Count(c => c.CompanyType == CompanyType.Brokerage && c.Status == CompanyStatus.Approved && c.IsPlatformVip),
            TotalCompanyEmployees: users.Where(u => !u.IsPlatformUser).Sum(u => u.Count),
            ActiveBrokers: users.Where(u => !u.IsPlatformUser && u.CompanyType == CompanyType.Brokerage && u.CompanyStatus == CompanyStatus.Approved).Sum(u => u.Count),
            ActivePlatformAdmins: users.Where(u => u.IsPlatformUser).Sum(u => u.Count));
    }

    private static bool IsSuperAdminRoleName(string? roleName)
        => string.Equals(NormalizeRoleKey(roleName), "SUPERADMIN", StringComparison.OrdinalIgnoreCase);

    private static string NormalizeRoleKey(string? roleName)
        => (roleName ?? string.Empty).Replace(" ", string.Empty, StringComparison.Ordinal).Trim().ToUpperInvariant();
}

using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Platform.Infrastructure.Security;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Identity.Security;

public sealed record SessionCompany(CompanyStatus Status, CompanyType CompanyType, bool IsPlatformVip);

/// <summary>What decides whether a signed-in request may go on. Without a device row the session does not exist.</summary>
public sealed record SessionState(
    UserStatus Status,
    string SecurityStamp,
    bool IsPlatformUser,
    bool MfaEnabled,
    SessionCompany? Company,
    bool? IsDeviceRevoked);

public sealed class SessionStates(IdentityDbContext db, AccessCache cache)
{
    private const string Kind = "session";

    public Task<SessionState?> GetAsync(Guid userId, Guid sessionId, CancellationToken cancellationToken)
        => cache.GetAsync(
            Kind,
            userId,
            sessionId,
            () => db.Users.AsNoTracking()
                .Where(u => u.Id == userId)
                .Select(u => new SessionState(
                    u.Status,
                    u.SecurityStamp,
                    u.IsPlatformUser,
                    u.MfaEnabled,
                    u.Company == null ? null : new SessionCompany(u.Company.Status, u.Company.CompanyType, u.Company.IsPlatformVip),
                    db.UserDevices.Where(d => d.Id == sessionId && d.UserId == userId).Select(d => (bool?)d.IsRevoked).FirstOrDefault()))
                .FirstOrDefaultAsync(cancellationToken),
            // Platform administrators are few and powerful, so they are always looked up.
            session => session is { IsPlatformUser: false, Status: UserStatus.Active, IsDeviceRevoked: false });

    public static AccessCacheInvalidator CreateInvalidator(AccessCache cache) => new(cache, StaleBy);

    private static StaleAccess? StaleBy(EntityEntry entry) => entry.Entity switch
    {
        User user => new StaleAccess(Kind, user.Id),
        UserDevice device => new StaleAccess(Kind, device.UserId),
        // Every session of the company holds its status. This is rare, so all answers go.
        Company when entry.State != EntityState.Added => StaleAccess.Everything,
        _ => null
    };
}

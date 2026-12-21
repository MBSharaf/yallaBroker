using Microsoft.EntityFrameworkCore;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Identity.Application;

/// <summary>
/// Implements cross-module user lifecycle operations for Teams without exposing IdentityDbContext.
/// Guarantees immediate revocation of all Web &amp; Mobile sessions on deactivation or deletion.
/// </summary>
public sealed class UserAccountBridge(
    IdentityDbContext db,
    IPasswordHashingService passwordHasher,
    IDateTimeProvider clock) : IUserAccountBridge
{
    public Task<string?> GetPlatformRoleAsync(Guid userId, CancellationToken cancellationToken = default)
        => db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId && u.IsPlatformUser && u.Status == UserStatus.Active)
            .Select(u => u.PlatformRole)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<bool> EmailExistsAsync(string email, CancellationToken cancellationToken = default)
    {
        var normalized = email.Trim().ToUpperInvariant();
        return await db.Users.AsNoTracking().AnyAsync(u => u.NormalizedEmail == normalized, cancellationToken);
    }

    public async Task<Result<CreatedEmployeeUser>> CreateInvitedEmployeeUserAsync(
        Guid companyId,
        string email,
        string fullName,
        string? phoneNumber,
        string plainPassword,
        CancellationToken cancellationToken = default)
    {
        var normalized = email.Trim().ToUpperInvariant();
        if (await db.Users.AsNoTracking().AnyAsync(u => u.NormalizedEmail == normalized, cancellationToken))
        {
            return Result<CreatedEmployeeUser>.Failure(
                Error.Conflict("DUPLICATE_EMAIL", "A user account with this email already exists."));
        }

        var hash = passwordHasher.HashPassword(plainPassword);
        var user = User.CreateCompanyEmployee(companyId, email, fullName, phoneNumber, hash);
        db.Users.Add(user);
        await db.SaveChangesAsync(cancellationToken);

        return Result<CreatedEmployeeUser>.Success(new CreatedEmployeeUser(user.Id, user.Email, user.FullName));
    }

    public async Task DeactivateUserAndRevokeAllSessionsAsync(
        Guid userId,
        string reason,
        CancellationToken cancellationToken = default)
    {
        var utcNow = clock.UtcNow;
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null)
        {
            return;
        }

        user.Deactivate();
        await RevokeAllSessionsInternalAsync(user.Id, reason, utcNow, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task ReactivateUserAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null)
        {
            return;
        }

        user.Reactivate();
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task SoftDeleteUserAndRevokeAllSessionsAsync(
        Guid userId,
        Guid? deletedByUserId,
        string reason,
        CancellationToken cancellationToken = default)
    {
        var utcNow = clock.UtcNow;
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null)
        {
            return;
        }

        user.MarkDeleted(utcNow, deletedByUserId);
        await RevokeAllSessionsInternalAsync(user.Id, reason, utcNow, cancellationToken);

        // Invalidate any pending email verification / password reset tokens for this user
        var pendingActionTokens = await db.UserActionTokens
            .Where(t => t.UserId == user.Id && t.ConsumedAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var token in pendingActionTokens)
        {
            token.MarkConsumed(utcNow);
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task RotateSecurityStampAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null)
        {
            return;
        }

        user.RotateSecurityStamp();
        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task RevokeAllSessionsInternalAsync(Guid userId, string reason, DateTime utcNow, CancellationToken cancellationToken)
    {
        var activeTokens = await db.RefreshTokens
            .Where(rt => rt.UserId == userId && rt.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var rt in activeTokens)
        {
            rt.Revoke(utcNow, reason);
        }

        var activeDevices = await db.UserDevices
            .Where(d => d.UserId == userId && !d.IsRevoked)
            .ToListAsync(cancellationToken);
        foreach (var device in activeDevices)
        {
            device.Revoke(utcNow);
        }
    }
}

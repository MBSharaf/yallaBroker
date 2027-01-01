using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.Notifications.Persistence;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Notifications.Push;

public interface IPushTokenCleaner
{
    /// <param name="sentAtUtc">When the message was sent. A phone that registered again after that keeps its token.</param>
    Task RemoveAsync(IReadOnlyCollection<string> tokens, DateTime sentAtUtc, CancellationToken ct = default);

    /// <summary>A suspended company is signed out everywhere, so its phones go quiet too.</summary>
    Task RemoveCompanyAsync(Guid companyId, CancellationToken ct = default);
}

/// <summary>Works as the system, because the phones belong to many people and companies.</summary>
public sealed class PushTokenCleaner(
    NotificationsDbContext db,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock) : IPushTokenCleaner
{
    public async Task RemoveAsync(IReadOnlyCollection<string> tokens, DateTime sentAtUtc, CancellationToken ct = default)
    {
        if (tokens.Count > 0)
        {
            await RemoveAsync(t => tokens.Contains(t.Token) && t.LastSeenAtUtc <= sentAtUtc, ct);
        }
    }

    public Task RemoveCompanyAsync(Guid companyId, CancellationToken ct = default)
        => RemoveAsync(t => t.TenantId == companyId, ct);

    private async Task RemoveAsync(Expression<Func<PushDeviceToken, bool>> which, CancellationToken ct)
    {
        var now = clock.UtcNow;
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        await db.PushDeviceTokens
            .IgnoreQueryFilters()
            .Where(which)
            .Where(t => t.IsActive)
            .ExecuteUpdateAsync(set => set
                .SetProperty(t => t.IsActive, false)
                .SetProperty(t => t.RevokedAtUtc, now), ct);
    }
}

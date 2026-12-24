using Microsoft.EntityFrameworkCore;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Primitives;

namespace Platform.Modules.Crm.Application;

/// <summary>
/// Keeps one company in charge of a client on a project until the hold ends. The changes are saved together with the lead
/// by the caller, who passes a refused save to <see cref="IsAlreadyProtected"/>.
/// </summary>
public sealed class ClientProtectionService(CrmDbContext db, TenantContext tenant, IDateTimeProvider clock)
{
    private static readonly Error AlreadyYours = Error.Conflict(
        "CLIENT_ALREADY_IN_YOUR_COMPANY", "Your company already registered this client on this project.");

    private static readonly Error HeldOnProject = Error.Conflict(
        "CLIENT_HELD_ON_PROJECT", "This client already has another open registration on this project.");

    /// <summary>Says nothing about the other company, its name or the date, because the caller has no right to know them.</summary>
    private static readonly Error ProtectedForOther = Error.Conflict(
        "CLIENT_ALREADY_PROTECTED", "Another company already registered this client on this project, and the protection period has not ended.");

    public async Task<(int ProtectionDays, int ResponseHours)> GetRulesAsync(Guid developerTenantId, CancellationToken ct)
    {
        using (tenant.BeginTemporarySystemBypass())
        {
            var rules = await db.ClientRules.AsNoTracking()
                .Where(r => r.TenantId == developerTenantId)
                .Select(r => new { r.ProtectionDays, r.ResponseHours })
                .FirstOrDefaultAsync(ct);
            return rules is null
                ? (Domain.ClientRules.DefaultProtectionDays, Domain.ClientRules.DefaultResponseHours)
                : (rules.ProtectionDays, Math.Min(rules.ResponseHours, Domain.ClientRules.MaxResponseHours));
        }
    }

    /// <summary>Takes the hold for this lead, or says why another lead has it.</summary>
    public async Task<Result> TakeAsync(Lead lead, int protectionDays, CancellationToken ct)
    {
        var now = clock.UtcNow;
        var key = ClientPhone.KeyOf(lead.CustomerPhone);
        ClientProtection? current;
        using (tenant.BeginTemporarySystemBypass())
        {
            // An ended hold is removed first, so that the unique index only ever refuses a client who is really held.
            await db.ClientProtections
                .Where(p => p.DeveloperTenantId == lead.DeveloperTenantId && p.ProjectId == lead.ProjectId && p.PhoneKey == key
                    && p.EndsAtUtc != null && p.EndsAtUtc <= now)
                .ExecuteDeleteAsync(ct);
            current = await db.ClientProtections.AsNoTracking()
                .FirstOrDefaultAsync(p => p.DeveloperTenantId == lead.DeveloperTenantId && p.ProjectId == lead.ProjectId && p.PhoneKey == key, ct);
        }

        if (current is not null && current.LeadId != lead.Id)
        {
            return Result.Failure(RefusalFor(current.BrokerageTenantId));
        }

        if (current is null)
        {
            await ReleaseAsync(lead, ct);
            var endsAt = EndOf(lead, protectionDays, now);
            db.ClientProtections.Add(ClientProtection.For(lead, endsAt));
            lead.Protect(endsAt);
        }

        return Result.Success();
    }

    /// <summary>The days count from the registration, so that editing a client never makes their hold longer.</summary>
    private static DateTime? EndOf(Lead lead, int protectionDays, DateTime now)
    {
        if (lead.Status == LeadStatus.Converted)
        {
            return null;
        }

        var end = lead.SubmittedAtUtc.AddDays(protectionDays);
        return end > now ? end : now.AddDays(protectionDays);
    }

    public async Task ReleaseAsync(Lead lead, CancellationToken ct)
    {
        db.ClientProtections.RemoveRange(await db.ClientProtections.Where(p => p.LeadId == lead.Id).ToListAsync(ct));
        lead.Protect(null);
    }

    /// <summary>A client with a deal stays with their company for as long as the deal is open or sold.</summary>
    public async Task KeepOpenAsync(Lead lead, CancellationToken ct)
    {
        foreach (var protection in await db.ClientProtections.Where(p => p.LeadId == lead.Id).ToListAsync(ct))
        {
            protection.KeepOpen();
        }

        lead.Protect(null);
    }

    public static bool IsAlreadyProtected(DbUpdateException exception)
        => exception.InnerException?.Message.Contains("ClientProtections", StringComparison.Ordinal) == true;

    /// <summary>Two registrations of one client at the same moment: the second save fails, and by then it is not known who won.</summary>
    public static Error RefusedByRace => ProtectedForOther;

    private Error RefusalFor(Guid holderTenantId) => tenant.CompanyType == CompanyType.Developer
        ? HeldOnProject
        : holderTenantId == tenant.TenantId ? AlreadyYours : ProtectedForOther;
}

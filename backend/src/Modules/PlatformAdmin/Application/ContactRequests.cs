using Microsoft.EntityFrameworkCore;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.PlatformAdmin.Application;

public sealed record ContactRequestDto(
    Guid Id,
    string Reference,
    string FullName,
    string Email,
    string? PhoneNumber,
    string? CompanyName,
    string Topic,
    string Message,
    ContactRequestStatus Status,
    DateTime CreatedAtUtc,
    DateTime? HandledAtUtc,
    string? HandledByName);

public sealed record ContactRequestListDto(PagedResult<ContactRequestDto> Requests, int NewCount);

/// <summary>The platform team's side of the contact page. The endpoints require the support permission.</summary>
public interface IContactRequestService
{
    Task<ContactRequestListDto> ListAsync(ContactRequestStatus? status, int page, int pageSize, CancellationToken ct = default);
    Task<Result> SetDoneAsync(Guid requestId, bool done, CancellationToken ct = default);
}

public sealed class ContactRequestService(
    PlatformAdminDbContext db,
    ITenantContext caller,
    IPlatformAdminStaffBridge staff,
    IDateTimeProvider clock) : IContactRequestService
{
    private const int MaxPageSize = 100;
    private static readonly Error NotFound = Error.NotFound("CONTACT_REQUEST_NOT_FOUND", "Contact request was not found.");

    public async Task<ContactRequestListDto> ListAsync(ContactRequestStatus? status, int page, int pageSize, CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);
        var requests = db.ContactRequests.AsNoTracking().Where(r => status == null || r.Status == status);
        var total = await requests.CountAsync(ct);
        var items = await requests
            // The ones nobody answered come first, the newest on top.
            .OrderBy(r => r.Status)
            .ThenByDescending(r => r.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new ContactRequestDto(
                r.Id, r.Reference, r.FullName, r.Email, r.PhoneNumber, r.CompanyName, r.Topic, r.Message,
                r.Status, r.CreatedAtUtc, r.HandledAtUtc, r.HandledByName))
            .ToListAsync(ct);
        var waiting = await db.ContactRequests.CountAsync(r => r.Status == ContactRequestStatus.New, ct);
        return new ContactRequestListDto(new PagedResult<ContactRequestDto>(items, total, page, pageSize), waiting);
    }

    public async Task<Result> SetDoneAsync(Guid requestId, bool done, CancellationToken ct = default)
    {
        var request = await db.ContactRequests.FirstOrDefaultAsync(r => r.Id == requestId, ct);
        if (request is null)
        {
            return Result.Failure(NotFound);
        }

        if (done)
        {
            var admin = await staff.GetPlatformAdminByIdAsync(caller.UserId!.Value, ct);
            request.MarkDone(admin?.FullName ?? string.Empty, clock.UtcNow);
        }
        else
        {
            request.Reopen();
        }

        db.AddAuditEntry(clock, new AuditEntry(
            done ? "ContactRequest.Done" : "ContactRequest.Reopened",
            nameof(ContactRequest),
            request.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { request.Reference, request.Status })));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }
}

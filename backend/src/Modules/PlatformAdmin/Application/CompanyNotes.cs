using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.PlatformAdmin.Application;

public sealed record WriteCompanyNoteRequest(string Body);

public sealed record CompanyNoteDto(Guid Id, string AuthorName, string Body, DateTime CreatedAtUtc);

public sealed class WriteCompanyNoteValidator : AbstractValidator<WriteCompanyNoteRequest>
{
    public WriteCompanyNoteValidator() => RuleFor(x => x.Body).NotEmpty().MaximumLength(CompanyNote.MaxLength);
}

public interface ICompanyNoteService
{
    Task<IReadOnlyList<CompanyNoteDto>> ListAsync(Guid companyId, CancellationToken ct = default);
    Task<Result<CompanyNoteDto>> WriteAsync(Guid companyId, WriteCompanyNoteRequest request, CancellationToken ct = default);
}

public sealed class CompanyNoteService(
    PlatformAdminDbContext db, IPlatformAdminStaffBridge staff, ICompanyDirectory companies, ITenantContext caller, IDateTimeProvider clock) : ICompanyNoteService
{
    private const int MaxListed = 100;

    public async Task<IReadOnlyList<CompanyNoteDto>> ListAsync(Guid companyId, CancellationToken ct = default)
        => await db.CompanyNotes.AsNoTracking()
            .Where(n => n.CompanyId == companyId)
            .OrderByDescending(n => n.CreatedAtUtc)
            .Take(MaxListed)
            .Select(n => new CompanyNoteDto(n.Id, n.AuthorName, n.Body, n.CreatedAtUtc))
            .ToListAsync(ct);

    public async Task<Result<CompanyNoteDto>> WriteAsync(Guid companyId, WriteCompanyNoteRequest request, CancellationToken ct = default)
    {
        if (await companies.GetNameAsync(companyId, ct) is null)
        {
            return Error.NotFound("COMPANY_NOT_FOUND", "Company not found.");
        }

        var author = await staff.GetPlatformAdminByIdAsync(caller.UserId!.Value, ct);
        var note = CompanyNote.Write(companyId, caller.UserId.Value, author?.FullName ?? "Admin", request.Body, clock.UtcNow);
        db.CompanyNotes.Add(note);
        db.AddAuditEntry(clock, new AuditEntry("CompanyNote.Written", nameof(CompanyNote), note.Id.ToString(), OverrideTenantId: companyId));
        await db.SaveChangesAsync(ct);
        return new CompanyNoteDto(note.Id, note.AuthorName, note.Body, note.CreatedAtUtc);
    }
}

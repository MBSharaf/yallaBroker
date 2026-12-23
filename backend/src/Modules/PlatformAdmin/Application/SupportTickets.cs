using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.PlatformAdmin.Application;

public sealed record OpenSupportTicketRequest(string Subject, string Topic, string Message);

public sealed record SendSupportMessageRequest(string Message);

public sealed record SupportTicketDto(
    Guid Id,
    string Reference,
    string Subject,
    string Topic,
    SupportTicketStatus Status,
    string CompanyName,
    byte CompanyType,
    string OpenedByName,
    DateTime CreatedAtUtc,
    DateTime LastMessageAtUtc);

/// <param name="AuthorName">Null for the customer when the platform wrote it: a customer talks to the team, not to a person.</param>
public sealed record SupportMessageDto(Guid Id, bool IsFromPlatform, string? AuthorName, string Body, DateTime CreatedAtUtc);

public sealed record SupportTicketDetailDto(SupportTicketDto Ticket, IReadOnlyList<SupportMessageDto> Messages);

public sealed record SupportQueueDto(PagedResult<SupportTicketDto> Tickets, int OpenCount);

public sealed class OpenSupportTicketRequestValidator : AbstractValidator<OpenSupportTicketRequest>
{
    public OpenSupportTicketRequestValidator()
    {
        RuleFor(x => x.Subject).NotEmpty().MaximumLength(SupportTicket.MaxSubjectLength);
        RuleFor(x => x.Topic).Must(topic => SupportTopics.All.Contains(topic)).WithMessage("Choose one of the listed topics.");
        RuleFor(x => x.Message).NotEmpty().MaximumLength(SupportTicket.MaxBodyLength);
    }
}

public sealed class SendSupportMessageRequestValidator : AbstractValidator<SendSupportMessageRequest>
{
    public SendSupportMessageRequestValidator() => RuleFor(x => x.Message).NotEmpty().MaximumLength(SupportTicket.MaxBodyLength);
}

/// <summary>Tickets of the signed-in employee. Nobody else in the company sees them.</summary>
public interface ISupportTicketService
{
    Task<Result<IReadOnlyList<SupportTicketDto>>> ListMineAsync(CancellationToken ct = default);
    Task<Result<SupportTicketDetailDto>> GetMineAsync(Guid ticketId, CancellationToken ct = default);
    Task<Result<SupportTicketDetailDto>> OpenAsync(OpenSupportTicketRequest request, CancellationToken ct = default);
    Task<Result<SupportTicketDetailDto>> SendAsync(Guid ticketId, SendSupportMessageRequest request, CancellationToken ct = default);
}

public interface ISupportQueueService
{
    Task<int> CountOpenAsync(CancellationToken ct = default);
    Task<SupportQueueDto> ListAsync(SupportTicketStatus? status, int page, int pageSize, CancellationToken ct = default);
    Task<Result<SupportTicketDetailDto>> GetAsync(Guid ticketId, CancellationToken ct = default);
    Task<Result<SupportTicketDetailDto>> ReplyAsync(Guid ticketId, SendSupportMessageRequest request, CancellationToken ct = default);
    Task<Result<SupportTicketDetailDto>> SolveAsync(Guid ticketId, CancellationToken ct = default);
}

public static class SupportErrors
{
    public static readonly Error CompanyOnly = Error.Forbidden("SUPPORT_COMPANY_ONLY", "Support tickets are for approved companies.");
    public static readonly Error TicketNotFound = Error.NotFound("SUPPORT_TICKET_NOT_FOUND", "Support ticket was not found.");
    public static readonly Error TooManyOpen = Error.Conflict("SUPPORT_TOO_MANY_OPEN", "You have too many open tickets. Please continue in one of them.");
}

public sealed class SupportTicketService(
    PlatformAdminDbContext db,
    ITenantContext caller,
    ICompanyDirectory companies,
    IDeveloperSupportAudienceReader people,
    IDateTimeProvider clock) : ISupportTicketService
{
    private const int MaxOpenTickets = 10;
    private const int MaxListed = 100;

    public async Task<Result<IReadOnlyList<SupportTicketDto>>> ListMineAsync(CancellationToken ct = default)
    {
        if (!caller.TryGetCompanyCaller(out _, out var userId, out _))
        {
            return Result.Failure<IReadOnlyList<SupportTicketDto>>(SupportErrors.CompanyOnly);
        }

        IReadOnlyList<SupportTicketDto> tickets = await db.SupportTickets.AsNoTracking()
            .Where(t => t.OpenedByUserId == userId)
            .OrderByDescending(t => t.LastMessageAtUtc)
            .Take(MaxListed)
            .Select(SupportMapping.ToDto)
            .ToListAsync(ct);
        return Result.Success(tickets);
    }

    public async Task<Result<SupportTicketDetailDto>> GetMineAsync(Guid ticketId, CancellationToken ct = default)
    {
        var ticket = await FindMineAsync(ticketId, ct);
        return ticket is null ? SupportErrors.TicketNotFound : ticket.ToDetail(showPlatformNames: false);
    }

    public async Task<Result<SupportTicketDetailDto>> OpenAsync(OpenSupportTicketRequest request, CancellationToken ct = default)
    {
        if (!caller.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return SupportErrors.CompanyOnly;
        }

        var open = await db.SupportTickets.AsNoTracking()
            .CountAsync(t => t.OpenedByUserId == userId && t.Status != SupportTicketStatus.Solved, ct);
        if (open >= MaxOpenTickets)
        {
            return SupportErrors.TooManyOpen;
        }

        var ticket = SupportTicket.Open(
            tenantId,
            await companies.GetNameAsync(tenantId, ct) ?? string.Empty,
            (byte)companyType,
            userId,
            await people.GetUserFullNameAsync(userId, ct) ?? string.Empty,
            request.Subject,
            request.Topic,
            request.Message,
            clock.UtcNow);
        db.SupportTickets.Add(ticket);
        AlertTeam(ticket, "New support ticket", "تذكرة دعم جديدة");
        await db.SaveChangesAsync(ct);
        return ticket.ToDetail(showPlatformNames: false);
    }

    public async Task<Result<SupportTicketDetailDto>> SendAsync(Guid ticketId, SendSupportMessageRequest request, CancellationToken ct = default)
    {
        var ticket = await FindMineAsync(ticketId, ct);
        if (ticket is null)
        {
            return SupportErrors.TicketNotFound;
        }

        db.SupportMessages.Add(ticket.AddCustomerMessage(ticket.OpenedByUserId, ticket.OpenedByName, request.Message, clock.UtcNow));
        AlertTeam(ticket, "New message on a support ticket", "رسالة جديدة على تذكرة دعم");
        await db.SaveChangesAsync(ct);
        return ticket.ToDetail(showPlatformNames: false);
    }

    private void AlertTeam(SupportTicket ticket, string titleEn, string titleAr)
        => db.AddOutboxEvent(new PlatformTeamAlertDomainEvent(
            Guid.CreateVersion7(), clock.UtcNow, PlatformPermissions.PlatformAdmin.SupportManage, titleEn, titleAr,
            $"{ticket.CompanyName}: {ticket.Subject}", $"/admin/support/{ticket.Id}", nameof(SupportTicket), ticket.Id));

    private async Task<SupportTicket?> FindMineAsync(Guid ticketId, CancellationToken ct)
        => caller.TryGetCompanyCaller(out _, out var userId, out _)
            ? await db.SupportTickets.Include(t => t.Messages).FirstOrDefaultAsync(t => t.Id == ticketId && t.OpenedByUserId == userId, ct)
            : null;
}

/// <summary>The platform team's side. The endpoints require the support permission.</summary>
public sealed class SupportQueueService(
    PlatformAdminDbContext db,
    TenantContext caller,
    IPlatformAdminStaffBridge staff,
    IDateTimeProvider clock) : ISupportQueueService
{
    private const int MaxPageSize = 100;

    public async Task<int> CountOpenAsync(CancellationToken ct = default)
    {
        using var bypass = caller.BeginTemporarySystemBypass();
        return await db.SupportTickets.AsNoTracking().CountAsync(t => t.Status == SupportTicketStatus.Open, ct);
    }

    public async Task<SupportQueueDto> ListAsync(SupportTicketStatus? status, int page, int pageSize, CancellationToken ct = default)
    {
        using var bypass = caller.BeginTemporarySystemBypass();
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);
        var tickets = db.SupportTickets.AsNoTracking().Where(t => status == null || t.Status == status);
        var total = await tickets.CountAsync(ct);
        var items = await tickets
            // The ones that wait for the team come first, the longest wait on top.
            .OrderBy(t => t.Status)
            .ThenBy(t => t.Status == SupportTicketStatus.Open ? t.LastMessageAtUtc : DateTime.MaxValue)
            .ThenByDescending(t => t.LastMessageAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(SupportMapping.ToDto)
            .ToListAsync(ct);
        return new SupportQueueDto(new PagedResult<SupportTicketDto>(items, total, page, pageSize), await CountOpenAsync(ct));
    }

    public async Task<Result<SupportTicketDetailDto>> GetAsync(Guid ticketId, CancellationToken ct = default)
    {
        using var bypass = caller.BeginTemporarySystemBypass();
        var ticket = await FindAsync(ticketId, ct);
        return ticket is null ? SupportErrors.TicketNotFound : ticket.ToDetail(showPlatformNames: true);
    }

    public async Task<Result<SupportTicketDetailDto>> ReplyAsync(Guid ticketId, SendSupportMessageRequest request, CancellationToken ct = default)
    {
        using var bypass = caller.BeginTemporarySystemBypass();
        var ticket = await FindAsync(ticketId, ct);
        if (ticket is null)
        {
            return SupportErrors.TicketNotFound;
        }

        var adminId = caller.UserId!.Value;
        var admin = await staff.GetPlatformAdminByIdAsync(adminId, ct);
        var message = ticket.AddPlatformReply(adminId, admin?.FullName ?? string.Empty, request.Message, clock.UtcNow);
        db.SupportMessages.Add(message);
        Audit("SupportTicket.Replied", ticket);
        db.AddOutboxEvent(
            new SupportReplyDomainEvent(message.Id, message.CreatedAtUtc, ticket.Id, ticket.TenantId, ticket.OpenedByUserId, ticket.Subject),
            ticket.TenantId);
        await db.SaveChangesAsync(ct);
        return ticket.ToDetail(showPlatformNames: true);
    }

    public async Task<Result<SupportTicketDetailDto>> SolveAsync(Guid ticketId, CancellationToken ct = default)
    {
        using var bypass = caller.BeginTemporarySystemBypass();
        var ticket = await FindAsync(ticketId, ct);
        if (ticket is null)
        {
            return SupportErrors.TicketNotFound;
        }

        ticket.Solve();
        Audit("SupportTicket.Solved", ticket);
        await db.SaveChangesAsync(ct);
        return ticket.ToDetail(showPlatformNames: true);
    }

    private Task<SupportTicket?> FindAsync(Guid ticketId, CancellationToken ct)
        => db.SupportTickets.Include(t => t.Messages).FirstOrDefaultAsync(t => t.Id == ticketId, ct);

    private void Audit(string action, SupportTicket ticket)
        => db.AddAuditEntry(clock, new AuditEntry(
            action,
            nameof(SupportTicket),
            ticket.Id.ToString(),
            OverrideTenantId: ticket.TenantId,
            NewValuesJson: AuditJson.Serialize(new { ticket.Reference, ticket.Status })));
}

internal static class SupportMapping
{
    public static readonly System.Linq.Expressions.Expression<Func<SupportTicket, SupportTicketDto>> ToDto = t => new SupportTicketDto(
        t.Id, t.Reference, t.Subject, t.Topic, t.Status, t.CompanyName, t.CompanyType, t.OpenedByName, t.CreatedAtUtc, t.LastMessageAtUtc);

    private static readonly Func<SupportTicket, SupportTicketDto> Map = ToDto.Compile();

    public static SupportTicketDetailDto ToDetail(this SupportTicket ticket, bool showPlatformNames) => new(
        Map(ticket),
        ticket.Messages
            .OrderBy(m => m.CreatedAtUtc)
            .ThenBy(m => m.Id)
            .Select(m => new SupportMessageDto(m.Id, m.IsFromPlatform, m.IsFromPlatform && !showPlatformNames ? null : m.AuthorName, m.Body, m.CreatedAtUtc))
            .ToList());
}

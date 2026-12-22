using Platform.Shared.Entities;

namespace Platform.Modules.PlatformAdmin.Domain;

public enum SupportTicketStatus : byte
{
    /// <summary>The platform team has to answer.</summary>
    Open = 1,
    /// <summary>The platform team answered, and the customer reads it.</summary>
    Answered = 2,
    Solved = 3
}

public static class SupportTopics
{
    public static readonly IReadOnlyList<string> All = ["projects", "clients", "chats", "billing", "team", "other"];
}

/// <summary>A question from one employee of a company to the platform team.</summary>
public sealed class SupportTicket : BaseEntity, ITenantOwned, IHasRowVersion
{
    public const int MaxSubjectLength = 160;
    public const int MaxBodyLength = 4000;

    public Guid TenantId { get; set; }
    public Guid OpenedByUserId { get; private set; }
    /// <summary>Names as they were when the ticket was opened, so the list needs no other module.</summary>
    public string OpenedByName { get; private set; } = string.Empty;
    public string CompanyName { get; private set; } = string.Empty;
    public byte CompanyType { get; private set; }
    public string Reference { get; private set; } = string.Empty;
    public string Subject { get; private set; } = string.Empty;
    public string Topic { get; private set; } = string.Empty;
    public SupportTicketStatus Status { get; private set; } = SupportTicketStatus.Open;
    public DateTime LastMessageAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    public List<SupportMessage> Messages { get; } = [];

    private SupportTicket() { }

    public static SupportTicket Open(
        Guid tenantId,
        string companyName,
        byte companyType,
        Guid userId,
        string userName,
        string subject,
        string topic,
        string message,
        DateTime utcNow)
    {
        var ticket = new SupportTicket
        {
            TenantId = tenantId,
            CompanyName = companyName,
            CompanyType = companyType,
            OpenedByUserId = userId,
            OpenedByName = userName,
            Subject = subject.Trim(),
            Topic = topic,
            LastMessageAtUtc = utcNow
        };
        ticket.Reference = ticket.Id.ToString("N")[^6..].ToUpperInvariant();
        ticket.AddCustomerMessage(userId, userName, message, utcNow);
        return ticket;
    }

    /// <summary>A new message from the customer opens a solved ticket again.</summary>
    public SupportMessage AddCustomerMessage(Guid userId, string userName, string body, DateTime utcNow)
        => Add(isFromPlatform: false, userId, userName, body, SupportTicketStatus.Open, utcNow);

    public SupportMessage AddPlatformReply(Guid adminUserId, string adminName, string body, DateTime utcNow)
        => Add(isFromPlatform: true, adminUserId, adminName, body, SupportTicketStatus.Answered, utcNow);

    public void Solve() => Status = SupportTicketStatus.Solved;

    private SupportMessage Add(bool isFromPlatform, Guid userId, string name, string body, SupportTicketStatus status, DateTime utcNow)
    {
        var message = SupportMessage.Create(TenantId, Id, isFromPlatform, userId, name, body.Trim(), utcNow);
        Messages.Add(message);
        Status = status;
        LastMessageAtUtc = utcNow;
        return message;
    }
}

public sealed class SupportMessage : ITenantOwned
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid TenantId { get; set; }
    public Guid TicketId { get; private set; }
    public bool IsFromPlatform { get; private set; }
    public Guid AuthorUserId { get; private set; }
    public string AuthorName { get; private set; } = string.Empty;
    public string Body { get; private set; } = string.Empty;
    public DateTime CreatedAtUtc { get; private set; }

    private SupportMessage() { }

    internal static SupportMessage Create(Guid tenantId, Guid ticketId, bool isFromPlatform, Guid userId, string name, string body, DateTime utcNow) => new()
    {
        TenantId = tenantId,
        TicketId = ticketId,
        IsFromPlatform = isFromPlatform,
        AuthorUserId = userId,
        AuthorName = name,
        Body = body,
        CreatedAtUtc = utcNow
    };
}

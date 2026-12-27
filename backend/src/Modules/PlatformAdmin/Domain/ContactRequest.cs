namespace Platform.Modules.PlatformAdmin.Domain;

public enum ContactRequestStatus : byte
{
    New = 1,
    Done = 2
}

/// <summary>What a visitor wrote on the contact or call page, kept until the platform team has answered.</summary>
public sealed class ContactRequest
{
    public Guid Id { get; private set; }
    public string Reference { get; private set; } = string.Empty;
    public string FullName { get; private set; } = string.Empty;
    public string Email { get; private set; } = string.Empty;
    public string? PhoneNumber { get; private set; }
    public string? CompanyName { get; private set; }
    public string Topic { get; private set; } = string.Empty;
    public string Message { get; private set; } = string.Empty;
    public ContactRequestStatus Status { get; private set; } = ContactRequestStatus.New;
    public DateTime CreatedAtUtc { get; private set; }
    public DateTime? HandledAtUtc { get; private set; }
    public string? HandledByName { get; private set; }

    private ContactRequest() { }

    public static ContactRequest Receive(Guid id, string reference, string fullName, string email, string? phoneNumber, string? companyName, string topic, string message, DateTime utcNow) => new()
    {
        Id = id,
        Reference = reference,
        FullName = fullName,
        Email = email,
        PhoneNumber = phoneNumber,
        CompanyName = companyName,
        Topic = topic,
        Message = message,
        CreatedAtUtc = utcNow
    };

    public void MarkDone(string handledByName, DateTime utcNow)
    {
        Status = ContactRequestStatus.Done;
        HandledByName = handledByName;
        HandledAtUtc = utcNow;
    }

    public void Reopen()
    {
        Status = ContactRequestStatus.New;
        HandledByName = null;
        HandledAtUtc = null;
    }
}

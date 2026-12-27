using System.Net;
using System.Net.Mail;
using System.Text.Json;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.PlatformAdmin.Application;

/// <summary>What a visitor writes on the public contact page.</summary>
public sealed record SendContactMessageRequest(string FullName, string Email, string? PhoneNumber, string? CompanyName, string Topic, string Message);

/// <param name="Reference">The visitor quotes it when they follow up; it is also in the email subject.</param>
public sealed record ContactMessageReceipt(string Reference);

public static class ContactTopics
{
    public static readonly IReadOnlyList<string> All = ["sales", "support", "billing", "privacy", "complaint", "other"];
}

public sealed record ContactMessageReceivedDomainEvent(
    Guid EventId,
    string Reference,
    string FullName,
    string Email,
    string? PhoneNumber,
    string? CompanyName,
    string Topic,
    string Message,
    DateTime OccurredAtUtc) : IDomainEvent
{
    public const string Type = "platform.contact.received";

    public string EventType => Type;
}

public sealed class SendContactMessageRequestValidator : AbstractValidator<SendContactMessageRequest>
{
    public SendContactMessageRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(200);
        // The address becomes the reply address of a real email, so it must be one that email can use.
        RuleFor(x => x.Email).NotEmpty().MaximumLength(256)
            .Must(email => MailAddress.TryCreate(email, out var parsed) && parsed.Address == email)
            .WithMessage("Enter a valid email address.");
        RuleFor(x => x.PhoneNumber).MaximumLength(50);
        RuleFor(x => x.CompanyName).MaximumLength(200);
        RuleFor(x => x.Topic).Must(topic => ContactTopics.All.Contains(topic)).WithMessage("Choose one of the listed topics.");
        RuleFor(x => x.Message).NotEmpty().MinimumLength(10).MaximumLength(4000);
    }
}

public interface IContactMessageService
{
    Task<ContactMessageReceipt> ReceiveAsync(SendContactMessageRequest request, CancellationToken ct = default);
}

/// <summary>Saves the request for the admin page, then emails it: a mail server that is down does not lose it.</summary>
public sealed class ContactMessageService(PlatformAdminDbContext db, IDateTimeProvider clock) : IContactMessageService
{
    public async Task<ContactMessageReceipt> ReceiveAsync(SendContactMessageRequest request, CancellationToken ct = default)
    {
        var id = Guid.CreateVersion7();
        var reference = $"YB-{id.ToString("N")[^8..].ToUpperInvariant()}";
        var saved = ContactRequest.Receive(
            id,
            reference,
            request.FullName.Trim(),
            request.Email,
            request.PhoneNumber?.Trim(),
            request.CompanyName?.Trim(),
            request.Topic,
            request.Message.Trim(),
            clock.UtcNow);
        db.ContactRequests.Add(saved);
        db.AddOutboxEvent(new ContactMessageReceivedDomainEvent(
            id, reference, saved.FullName, saved.Email, saved.PhoneNumber, saved.CompanyName, saved.Topic, saved.Message, saved.CreatedAtUtc));
        db.AddOutboxEvent(new PlatformTeamAlertDomainEvent(
            Guid.CreateVersion7(), clock.UtcNow, PlatformPermissions.PlatformAdmin.SupportManage,
            "New contact request", "طلب تواصل جديد",
            $"{saved.FullName} {saved.PhoneNumber}".Trim(), "/admin/requests", nameof(ContactRequest), saved.Id));
        await db.SaveChangesAsync(ct);
        return new ContactMessageReceipt(reference);
    }
}

public sealed class ContactMessageEmailHandler(IEmailSender email, IConfiguration configuration) : IOutboxEventHandler
{
    public string EventType => ContactMessageReceivedDomainEvent.Type;

    public Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var message = JsonSerializer.Deserialize<ContactMessageReceivedDomainEvent>(payloadJson, JsonSerializerOptions.Web)!;
        var inbox = InboxOf(configuration)
            ?? throw new InvalidOperationException("CONTACT_EMAIL is not set, so contact messages have no recipient.");
        return email.SendAsync(
            // Only our own words go into the subject. The visitor's text stays in the encoded body.
            new EmailMessage(inbox, $"[{message.Reference}] Contact form: {message.Topic}", Render(message), ReplyTo: message.Email),
            cancellationToken);
    }

    /// <summary>Without its own address, the form writes to the platform administrator.</summary>
    public static string? InboxOf(IConfiguration configuration)
        => new[] { configuration["CONTACT_EMAIL"], configuration["PLATFORM_ADMIN_EMAIL"] }
            .FirstOrDefault(address => !string.IsNullOrWhiteSpace(address));

    private static string Render(ContactMessageReceivedDomainEvent message)
    {
        static string Row(string label, string? value)
            => string.IsNullOrWhiteSpace(value) ? string.Empty : $"<p><strong>{label}:</strong> {WebUtility.HtmlEncode(value)}</p>";

        return $"""
            <div style="max-width:560px;margin:auto;padding:24px;font-family:Arial,sans-serif;color:#0F172A;line-height:1.7">
            {Row("Name", message.FullName)}{Row("Email", message.Email)}{Row("Phone", message.PhoneNumber)}{Row("Company", message.CompanyName)}
            <hr style="border:0;border-top:1px solid #E2E8F0;margin:24px 0">
            <div dir="auto" style="white-space:pre-wrap">{WebUtility.HtmlEncode(message.Message)}</div>
            </div>
            """;
    }
}

namespace Platform.Shared.Contracts;

/// <param name="ReplyTo">Where an answer goes, when that is not the sender address.</param>
public sealed record EmailMessage(string To, string Subject, string HtmlBody, string? ReplyTo = null);

public interface IEmailSender
{
    Task SendAsync(EmailMessage message, CancellationToken cancellationToken = default);
}

/// <summary>
/// Handles one outbox event type. Delivery is at-least-once, so handlers must tolerate a repeat.
/// Event types without a handler stay Pending for the module that will own them (Phase 10 notifications).
/// </summary>
public interface IOutboxEventHandler
{
    string EventType { get; }
    Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default);
}

/// <summary>Encrypts one-time tokens so the outbox never stores a usable link in plain text.</summary>
public interface ISecretProtector
{
    string Protect(string secret);
    string Unprotect(string protectedSecret);
}

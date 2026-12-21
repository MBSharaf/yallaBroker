using System.Globalization;
using Platform.Modules.Chat.Application;
using Platform.Modules.Chat.Domain;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.UnitTests;

public sealed class ChatWebhookAndRulesTests
{
    private readonly WebhookSignatureService _signer = new();

    [Fact]
    public void WebhookSignature_ValidPayloadWithinWindow_ShouldPass()
    {
        var (_, secret) = _signer.GenerateCredentials();
        var now = new DateTime(2026, 12, 21, 14, 0, 0, DateTimeKind.Utc);
        var ts = new DateTimeOffset(now).ToUnixTimeSeconds();
        const string body = "{\"conversationId\":\"01948d75-0000-7000-8000-000000000001\"}";

        var sig = _signer.ComputeSignature(secret, ts, body);
        var result = _signer.VerifySignature(secret, ts.ToString(CultureInfo.InvariantCulture), sig, body, now.AddSeconds(45));

        result.IsValid.ShouldBeTrue();
        result.Error.ShouldBe(SignatureVerificationError.None);
    }

    [Fact]
    public void WebhookSignature_ExpiredTimestampOrTamperedBody_ShouldFail()
    {
        var (_, secret) = _signer.GenerateCredentials();
        var now = new DateTime(2026, 12, 21, 14, 0, 0, DateTimeKind.Utc);
        var expiredTs = new DateTimeOffset(now.AddMinutes(-10)).ToUnixTimeSeconds();
        const string body = "{\"textContent\":\"hello\"}";

        var expiredSig = _signer.ComputeSignature(secret, expiredTs, body);
        var expiredCheck = _signer.VerifySignature(secret, expiredTs.ToString(CultureInfo.InvariantCulture), expiredSig, body, now);
        expiredCheck.IsValid.ShouldBeFalse();
        expiredCheck.Error.ShouldBe(SignatureVerificationError.TimestampExpired);

        var validTs = new DateTimeOffset(now).ToUnixTimeSeconds();
        var validSig = _signer.ComputeSignature(secret, validTs, body);
        var tamperedCheck = _signer.VerifySignature(secret, validTs.ToString(CultureInfo.InvariantCulture), validSig, "{\"textContent\":\"tampered\"}", now);
        tamperedCheck.IsValid.ShouldBeFalse();
        tamperedCheck.Error.ShouldBe(SignatureVerificationError.InvalidSignature);
    }

    [Fact]
    public void ChatAttachmentRules_ShouldValidateMagicBytesAndRejectSpoofedPayloads()
    {
        byte[] pngHead = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D];
        byte[] m4aHead = [0x00, 0x00, 0x00, 0x20, (byte)'f', (byte)'t', (byte)'y', (byte)'p', (byte)'M', (byte)'4', (byte)'A', 0x20];
        byte[] pdfHead = "%PDF-1.7\n..."u8.ToArray();
        byte[] exeHead = [(byte)'M', (byte)'Z', 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00];

        ChatAttachmentRules.MatchesMagicBytes(pngHead, "image/png").ShouldBeTrue();
        ChatAttachmentRules.MatchesMagicBytes(m4aHead, "audio/mp4").ShouldBeTrue();
        ChatAttachmentRules.MatchesMagicBytes(pdfHead, "application/pdf").ShouldBeTrue();
        ChatAttachmentRules.MatchesMagicBytes(exeHead, "audio/mp4").ShouldBeFalse();
        ChatAttachmentRules.MatchesMagicBytes(exeHead, "application/pdf").ShouldBeFalse();
        ChatAttachmentRules.ResolveKind("audio/mp4", isVoiceNote: true).ShouldBe(ChatAttachmentRules.AttachmentKind.VoiceNote);
    }

    [Fact]
    public void WebhookDelivery_ShouldRetryWithBackoffThenDeadLetterAndSupportReplay()
    {
        var now = new DateTime(2026, 12, 21, 14, 0, 0, DateTimeKind.Utc);
        var delivery = WebhookDelivery.CreatePending(
            Guid.CreateVersion7(), Guid.CreateVersion7(), "chat.message.received",
            Guid.CreateVersion7(), "corr-1", "idem-1", "https://ai.example.com/hook", "{}", maxAttempts: 3, now);

        delivery.MarkFailure(503, 120, "Service Unavailable", isRetryable: true, now);
        delivery.Status.ShouldBe(WebhookDeliveryStatus.Retrying);
        delivery.NextRetryAtUtc.ShouldBe(now.AddSeconds(5));

        delivery.MarkFailure(504, 10000, "Gateway Timeout", isRetryable: true, now.AddSeconds(10));
        delivery.Status.ShouldBe(WebhookDeliveryStatus.Retrying);
        delivery.NextRetryAtUtc.ShouldBe(now.AddSeconds(40));

        delivery.MarkFailure(500, 200, "Internal Error", isRetryable: true, now.AddSeconds(50));
        delivery.Status.ShouldBe(WebhookDeliveryStatus.DeadLetter);
        delivery.NextRetryAtUtc.ShouldBeNull();

        delivery.QueueReplay(now.AddMinutes(5));
        delivery.Status.ShouldBe(WebhookDeliveryStatus.Pending);
        delivery.ReplayedCount.ShouldBe(1);
        delivery.AttemptCount.ShouldBe(0);

        // Non-retryable 403 must fail permanently without entering DLQ retry loop
        delivery.MarkFailure(403, 50, "Forbidden", isRetryable: false, now.AddMinutes(5));
        delivery.Status.ShouldBe(WebhookDeliveryStatus.FailedPermanent);
    }
}

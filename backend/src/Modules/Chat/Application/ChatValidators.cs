using FluentValidation;
using Platform.Modules.Chat.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Chat.Application;

public sealed class StartConversationRequestValidator : AbstractValidator<StartConversationRequest>
{
    public StartConversationRequestValidator()
    {
        RuleFor(x => x.DeveloperTenantId).NotEmpty();
        RuleFor(x => x.InitialMessage).MaximumLength(4000);
    }
}

public sealed class SendChatMessageRequestValidator : AbstractValidator<SendChatMessageRequest>
{
    public SendChatMessageRequestValidator()
    {
        RuleFor(x => x.MessageType).IsInEnum();
        RuleFor(x => x.TextContent).MaximumLength(4000);
        RuleFor(x => x.ClientMessageId).MaximumLength(100);
        RuleFor(x => x.AttachmentIds)
            .Must(ids => ids is null || ids.Count <= 10)
            .WithMessage("At most 10 attachments can be attached to a single message.");
        RuleFor(x => x)
            .Must(x => !string.IsNullOrWhiteSpace(x.TextContent) || (x.AttachmentIds is { Count: > 0 }))
            .WithMessage("A message must contain text content or at least one verified attachment.");
    }
}

public sealed class PrepareChatAttachmentRequestValidator : AbstractValidator<PrepareChatAttachmentRequest>
{
    public PrepareChatAttachmentRequestValidator()
    {
        RuleFor(x => x.FileName).NotEmpty().MaximumLength(240);
        RuleFor(x => x.ContentType)
            .NotEmpty()
            .MaximumLength(120)
            .Must(ChatAttachmentRules.IsSupported)
            .WithMessage("Unsupported chat attachment content type.");
        RuleFor(x => x.SizeBytes)
            .GreaterThan(0)
            .Must((req, size) => !ChatAttachmentRules.IsSupported(req.ContentType) || size <= ChatAttachmentRules.MaxBytesFor(req.ContentType))
            .WithMessage("Attachment exceeds the maximum allowed file size for its type.");
        RuleFor(x => x.DurationSeconds)
            .InclusiveBetween(1, 600)
            .When(x => x.DurationSeconds.HasValue);
    }
}

public sealed class UpdateAiAgentConfigRequestValidator : AbstractValidator<UpdateAiAgentConfigRequest>
{
    public UpdateAiAgentConfigRequestValidator()
    {
        RuleFor(x => x.AssistantDisplayNameEn).NotEmpty().MaximumLength(140);
        RuleFor(x => x.AssistantDisplayNameAr).NotEmpty().MaximumLength(140);
        RuleFor(x => x.TimeoutSeconds).InclusiveBetween(3, 45);
        RuleFor(x => x.MaxRetryAttempts).InclusiveBetween(1, 8);
        RuleFor(x => x.EscalationKeywordsCsv).MaximumLength(600);
        RuleFor(x => x.OutboundWebhookUrl)
            .MaximumLength(500)
            .Must(url => string.IsNullOrWhiteSpace(url)
                || url.StartsWith("sandbox://", StringComparison.OrdinalIgnoreCase)
                || (Uri.TryCreate(url, UriKind.Absolute, out var target)
                    && (target.Scheme == Uri.UriSchemeHttps || (target.Scheme == Uri.UriSchemeHttp && target.IsLoopback))))
            .WithMessage("Outbound webhook URL must use HTTPS (or localhost/sandbox in development).");
    }
}

public sealed class EscalateConversationRequestValidator : AbstractValidator<EscalateConversationRequest>
{
    public EscalateConversationRequestValidator()
    {
        RuleFor(x => x.Reason).MaximumLength(400);
    }
}

public sealed class HandbackConversationRequestValidator : AbstractValidator<HandbackConversationRequest>
{
    public HandbackConversationRequestValidator()
    {
        RuleFor(x => x.Reason).MaximumLength(400);
    }
}

public sealed class RateConversationRequestValidator : AbstractValidator<RateConversationRequest>
{
    public RateConversationRequestValidator() => RuleFor(x => x.Stars).InclusiveBetween((byte)1, (byte)5);
}

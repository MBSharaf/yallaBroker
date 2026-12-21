using FluentValidation;
using Platform.Modules.Knowledge.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Knowledge.Application;

public sealed class CreateKnowledgeDocumentRequestValidator : AbstractValidator<CreateKnowledgeDocumentRequest>
{
    public CreateKnowledgeDocumentRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(220);
        RuleFor(x => x.Description).MaximumLength(2000);
        RuleFor(x => x.Category).IsInEnum();
        RuleFor(x => x.VisibilityMode).IsInEnum();
        RuleFor(x => x.InitialStatus).IsInEnum();
        RuleFor(x => x.TagsCsv).MaximumLength(400);
        RuleFor(x => x.FaqQuestion).MaximumLength(500);
        RuleFor(x => x.FaqAnswer).MaximumLength(4000);
        RuleFor(x => x.FaqAnswer)
            .NotEmpty()
            .When(x => x.Category == KnowledgeCategory.Faq && !string.IsNullOrWhiteSpace(x.FaqQuestion))
            .WithMessage("FAQ answer is required when FAQ question is provided.");
    }
}

public sealed class UpdateKnowledgeDocumentRequestValidator : AbstractValidator<UpdateKnowledgeDocumentRequest>
{
    public UpdateKnowledgeDocumentRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(220);
        RuleFor(x => x.Description).MaximumLength(2000);
        RuleFor(x => x.Category).IsInEnum();
        RuleFor(x => x.VisibilityMode).IsInEnum();
        RuleFor(x => x.TagsCsv).MaximumLength(400);
        RuleFor(x => x.FaqQuestion).MaximumLength(500);
        RuleFor(x => x.FaqAnswer).MaximumLength(4000);
    }
}

public sealed class SetKnowledgeStatusRequestValidator : AbstractValidator<SetKnowledgeStatusRequest>
{
    public SetKnowledgeStatusRequestValidator()
    {
        RuleFor(x => x.Status).IsInEnum();
    }
}

public sealed class PrepareKnowledgeVersionUploadRequestValidator : AbstractValidator<PrepareKnowledgeVersionUploadRequest>
{
    public PrepareKnowledgeVersionUploadRequestValidator()
    {
        RuleFor(x => x.FileName).NotEmpty().MaximumLength(260);
        RuleFor(x => x.ContentType)
            .NotEmpty()
            .Must(KnowledgeFileRules.IsSupported)
            .WithMessage("Unsupported file type. Allowed: PDF, DOCX, XLSX, CSV, TXT, JPEG, PNG, WEBP.");
        RuleFor(x => x.SizeBytes)
            .GreaterThan(0)
            .LessThanOrEqualTo(KnowledgeFileRules.MaxDocumentBytes);
        RuleFor(x => x.ChangeNote).MaximumLength(400);
    }
}

public sealed class CreateKnowledgeTextRevisionRequestValidator : AbstractValidator<CreateKnowledgeTextRevisionRequest>
{
    public CreateKnowledgeTextRevisionRequestValidator()
    {
        RuleFor(x => x.ChangeNote).NotEmpty().MaximumLength(400);
        RuleFor(x => x.FaqQuestion).MaximumLength(500);
        RuleFor(x => x.FaqAnswer).NotEmpty().MaximumLength(4000);
    }
}

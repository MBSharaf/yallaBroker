using FluentValidation;
using Platform.Modules.Crm.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Crm.Application;

public sealed class RegisterLeadRequestValidator : AbstractValidator<RegisterLeadRequest>
{
    public RegisterLeadRequestValidator()
    {
        RuleFor(x => x.DeveloperTenantId).NotEmpty();
        RuleFor(x => x.ProjectId).NotEmpty();
        RuleFor(x => x.CustomerFullName).NotEmpty().MinimumLength(2).MaximumLength(160);
        RuleFor(x => x.CustomerPhone).NotEmpty().MinimumLength(7).MaximumLength(40);
        RuleFor(x => x.CustomerEmail).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.CustomerEmail));
        RuleFor(x => x.CustomerBudget).GreaterThanOrEqualTo(0m).When(x => x.CustomerBudget.HasValue);
        RuleFor(x => x.LeadSource).MaximumLength(100);
        RuleFor(x => x.InitialNote).MaximumLength(2000);
    }
}

public sealed class UpdateLeadByBrokerRequestValidator : AbstractValidator<UpdateLeadByBrokerRequest>
{
    public UpdateLeadByBrokerRequestValidator()
    {
        RuleFor(x => x.CustomerFullName).NotEmpty().MinimumLength(2).MaximumLength(160);
        RuleFor(x => x.CustomerPhone).NotEmpty().MinimumLength(7).MaximumLength(40);
        RuleFor(x => x.CustomerEmail).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.CustomerEmail));
        RuleFor(x => x.CustomerBudget).GreaterThanOrEqualTo(0m).When(x => x.CustomerBudget.HasValue);
    }
}

public sealed class UpdateLeadByDeveloperRequestValidator : AbstractValidator<UpdateLeadByDeveloperRequest>
{
    public UpdateLeadByDeveloperRequestValidator()
    {
        RuleFor(x => x.CustomerFullName).NotEmpty().MinimumLength(2).MaximumLength(160);
        RuleFor(x => x.CustomerPhone).NotEmpty().MinimumLength(7).MaximumLength(40);
        RuleFor(x => x.CustomerEmail).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.CustomerEmail));
        RuleFor(x => x.CustomerBudget).GreaterThanOrEqualTo(0m).When(x => x.CustomerBudget.HasValue);
    }
}

public sealed class ReviewLeadRequestValidator : AbstractValidator<ReviewLeadRequest>
{
    public ReviewLeadRequestValidator()
    {
        RuleFor(x => x.Decision).IsInEnum();
        RuleFor(x => x.ReasonOrMessage)
            .NotEmpty()
            .MaximumLength(500)
            .When(x => x.Decision is LeadReviewDecision.Reject or LeadReviewDecision.RequestUpdate)
            .WithMessage("A clear reason or update message is required when rejecting or requesting an update.");
    }
}

public sealed class AssignEmployeeRequestValidator : AbstractValidator<AssignEmployeeRequest>
{
    public AssignEmployeeRequestValidator()
    {
        RuleFor(x => x.EmployeeUserId).NotEmpty();
    }
}

public sealed class AddCrmNoteRequestValidator : AbstractValidator<AddCrmNoteRequest>
{
    public AddCrmNoteRequestValidator()
    {
        RuleFor(x => x.Content).NotEmpty().MaximumLength(2000);
    }
}

public sealed class ConvertLeadToDealRequestValidator : AbstractValidator<ConvertLeadToDealRequest>
{
    public ConvertLeadToDealRequestValidator()
    {
        RuleFor(x => x.DealValue).GreaterThanOrEqualTo(0m);
        RuleFor(x => x.InitialStatus).IsInEnum();
        RuleFor(x => x.DisclosedCommissionNote).MaximumLength(300);
    }
}

public sealed class CreateDealRequestValidator : AbstractValidator<CreateDealRequest>
{
    public CreateDealRequestValidator()
    {
        RuleFor(x => x.ProjectId).NotEmpty();
        RuleFor(x => x.BrokerageTenantId).NotEmpty();
        RuleFor(x => x.CustomerFullName).NotEmpty().MinimumLength(2).MaximumLength(160);
        RuleFor(x => x.CustomerPhone).NotEmpty().MinimumLength(7).MaximumLength(40);
        RuleFor(x => x.DealValue).GreaterThanOrEqualTo(0m);
        RuleFor(x => x.InitialStatus).IsInEnum();
    }
}

public sealed class OfferDealRequestValidator : AbstractValidator<OfferDealRequest>
{
    public OfferDealRequestValidator()
    {
        RuleFor(x => x.LeadId).NotEmpty();
        RuleFor(x => x.DealValue).GreaterThanOrEqualTo(0m);
        RuleFor(x => x.Note).MaximumLength(2000);
    }
}

public sealed class UpdateDealRequestValidator : AbstractValidator<UpdateDealRequest>
{
    public UpdateDealRequestValidator()
    {
        RuleFor(x => x.DealValue).GreaterThanOrEqualTo(0m);
        RuleFor(x => x.DisclosedCommissionNote).MaximumLength(300);
    }
}

public sealed class TransitionDealStatusRequestValidator : AbstractValidator<TransitionDealStatusRequest>
{
    public TransitionDealStatusRequestValidator()
    {
        RuleFor(x => x.TargetStatus).IsInEnum();
        RuleFor(x => x.Reason).MaximumLength(500);
    }
}

public sealed class PrepareDealDocumentRequestValidator : AbstractValidator<PrepareDealDocumentRequest>
{
    public PrepareDealDocumentRequestValidator()
    {
        RuleFor(x => x.FileName).NotEmpty().MaximumLength(240);
        RuleFor(x => x.ContentType)
            .NotEmpty()
            .Must(AllowedFileRules.IsSupportedMediaOrDocument)
            .WithMessage("Only PDF, JPEG, PNG, and WebP files are allowed for deal documents.");
        RuleFor(x => x.SizeBytes).InclusiveBetween(1, AllowedFileRules.MaxMediaBytes);
        RuleFor(x => x.Category).IsInEnum();
    }
}

public sealed class ClientRulesValidator : AbstractValidator<ClientRulesDto>
{
    public ClientRulesValidator()
    {
        RuleFor(x => x.ProtectionDays).InclusiveBetween(7, 365);
        RuleFor(x => x.ResponseHours).InclusiveBetween(1, ClientRules.MaxResponseHours);
    }
}

public sealed class MoveClientsRequestValidator : AbstractValidator<MoveClientsRequest>
{
    public MoveClientsRequestValidator()
    {
        RuleFor(x => x.FromUserId).NotEmpty();
        RuleFor(x => x.ToUserId).NotEmpty().NotEqual(x => x.FromUserId);
        RuleFor(x => x.LeadIds).Must(ids => ids is null || ids.Count <= 500);
    }
}

public sealed class PlanFollowUpRequestValidator : AbstractValidator<PlanFollowUpRequest>
{
    public PlanFollowUpRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.DueAtUtc).NotEmpty();
    }
}

public sealed class RequestUnitHoldValidator : AbstractValidator<RequestUnitHoldRequest>
{
    public RequestUnitHoldValidator()
    {
        RuleFor(x => x.UnitId).NotEmpty();
        RuleFor(x => x.Hours).InclusiveBetween(1, UnitHold.MaxHours);
        RuleFor(x => x.Note).MaximumLength(300);
    }
}

public sealed class DecideUnitHoldValidator : AbstractValidator<DecideUnitHoldRequest>
{
    public DecideUnitHoldValidator()
    {
        RuleFor(x => x.Reason).NotEmpty().MaximumLength(300).When(x => !x.Approve);
    }
}

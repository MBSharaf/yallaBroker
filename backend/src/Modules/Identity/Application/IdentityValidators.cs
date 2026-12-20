using FluentValidation;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Identity.Application;

public static class PasswordValidationRules
{
    public static IRuleBuilderOptions<T, string> StrongPassword<T>(this IRuleBuilder<T, string> ruleBuilder)
    {
        return ruleBuilder
            .NotEmpty().WithMessage("Password is required.")
            .MinimumLength(10).WithMessage("Password must be at least 10 characters.")
            .MaximumLength(128).WithMessage("Password must not exceed 128 characters.")
            .Matches("[A-Z]").WithMessage("Password must contain at least one uppercase letter.")
            .Matches("[a-z]").WithMessage("Password must contain at least one lowercase letter.")
            .Matches("[0-9]").WithMessage("Password must contain at least one digit.")
            .Matches("[^a-zA-Z0-9]").WithMessage("Password must contain at least one special character.");
    }
}

public sealed class RegisterCompanyRequestValidator : AbstractValidator<RegisterCompanyRequest>
{
    public RegisterCompanyRequestValidator()
    {
        RuleFor(x => x.CompanyName).NotEmpty().MaximumLength(200);
        RuleFor(x => x.LegalName).NotEmpty().MaximumLength(250);
        RuleFor(x => x.CompanyType)
            .Must(t => t is CompanyType.Developer or CompanyType.Brokerage)
            .WithMessage("BR-01: Only Developer or Brokerage companies are permitted to register. Independent individuals/freelancers are not allowed.");
        RuleFor(x => x.CountryCode).NotEmpty().Length(2);
        RuleFor(x => x.CommercialRegisterNo).NotEmpty().MaximumLength(100);
        RuleFor(x => x.TaxCardNo).NotEmpty().MaximumLength(100);
        RuleFor(x => x.GoeicRegistryNo).MaximumLength(100);
        RuleFor(x => x.OfficialEmail).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.PhoneNumber).NotEmpty().MaximumLength(50);
        RuleFor(x => x.Address).NotEmpty().MaximumLength(500);
        RuleFor(x => x.ContactPersonName).NotEmpty().MaximumLength(200);
        RuleFor(x => x.OwnerFullName).NotEmpty().MaximumLength(200);
        RuleFor(x => x.OwnerEmail).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.OwnerPassword).StrongPassword();
        RuleFor(x => x.OwnerPhoneNumber).MaximumLength(50);
    }
}

public sealed class PresignDocumentRequestValidator : AbstractValidator<PresignDocumentRequest>
{
    public PresignDocumentRequestValidator()
    {
        RuleFor(x => x.DocumentCode).NotEmpty().MaximumLength(60);
        RuleFor(x => x.FileName).NotEmpty().MaximumLength(255);
        RuleFor(x => x.ContentType).NotEmpty().MaximumLength(100);
        RuleFor(x => x.FileSizeBytes).GreaterThan(0).LessThanOrEqualTo(25 * 1024 * 1024);
    }
}

public sealed class AttachDocumentRequestValidator : AbstractValidator<AttachDocumentRequest>
{
    public AttachDocumentRequestValidator()
    {
        RuleFor(x => x.DocumentCode).NotEmpty().MaximumLength(60);
        RuleFor(x => x.OriginalFileName).NotEmpty().MaximumLength(255);
        RuleFor(x => x.StorageKey).NotEmpty().MaximumLength(500);
        RuleFor(x => x.ContentType).NotEmpty().MaximumLength(100);
        RuleFor(x => x.FileSizeBytes).GreaterThan(0);
    }
}

public sealed class ResubmitCompanyRequestValidator : AbstractValidator<ResubmitCompanyRequest>
{
    public ResubmitCompanyRequestValidator()
    {
        RuleFor(x => x.CompanyName).NotEmpty().MaximumLength(200);
        RuleFor(x => x.LegalName).NotEmpty().MaximumLength(250);
        RuleFor(x => x.CommercialRegisterNo).NotEmpty().MaximumLength(100);
        RuleFor(x => x.TaxCardNo).NotEmpty().MaximumLength(100);
        RuleFor(x => x.GoeicRegistryNo).MaximumLength(100);
        RuleFor(x => x.PhoneNumber).NotEmpty().MaximumLength(50);
        RuleFor(x => x.Address).NotEmpty().MaximumLength(500);
        RuleFor(x => x.ContactPersonName).NotEmpty().MaximumLength(200);
    }
}

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.Password).NotEmpty().MaximumLength(128);
    }
}

public sealed class MfaChallengeRequestValidator : AbstractValidator<MfaChallengeRequest>
{
    public MfaChallengeRequestValidator()
    {
        RuleFor(x => x.MfaChallengeToken).NotEmpty();
        RuleFor(x => x.MfaCode).NotEmpty().Length(6);
    }
}

public sealed class MfaVerifyRequestValidator : AbstractValidator<MfaVerifyRequest>
{
    public MfaVerifyRequestValidator() => RuleFor(x => x.Code).NotEmpty().Length(6);
}

public sealed class MfaDisableRequestValidator : AbstractValidator<MfaDisableRequest>
{
    public MfaDisableRequestValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty().MaximumLength(128);
        RuleFor(x => x.Code).NotEmpty().Length(6);
    }
}

public sealed class ForgotPasswordRequestValidator : AbstractValidator<ForgotPasswordRequest>
{
    public ForgotPasswordRequestValidator() => RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
}

public sealed class ResetPasswordRequestValidator : AbstractValidator<ResetPasswordRequest>
{
    public ResetPasswordRequestValidator()
    {
        RuleFor(x => x.Token).NotEmpty();
        RuleFor(x => x.NewPassword).StrongPassword();
    }
}

public sealed class RejectCompanyRequestValidator : AbstractValidator<RejectCompanyRequest>
{
    public RejectCompanyRequestValidator()
    {
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("A clear rejection reason is mandatory.")
            .MinimumLength(5).WithMessage("Rejection reason must be at least 5 characters.")
            .MaximumLength(1000);
    }
}

public sealed class SuspendCompanyRequestValidator : AbstractValidator<SuspendCompanyRequest>
{
    public SuspendCompanyRequestValidator()
    {
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("A clear suspension reason is mandatory.")
            .MinimumLength(5).WithMessage("Suspension reason must be at least 5 characters.")
            .MaximumLength(1000);
    }
}

public sealed class UpsertVerificationRequirementRequestValidator : AbstractValidator<UpsertVerificationRequirementRequest>
{
    public UpsertVerificationRequirementRequestValidator()
    {
        RuleFor(x => x.CountryCode).NotEmpty().Length(2);
        RuleFor(x => x.CompanyType).Must(t => t is CompanyType.Developer or CompanyType.Brokerage);
        RuleFor(x => x.DocumentCode).NotEmpty().MaximumLength(60);
        RuleFor(x => x.DisplayNameAr).NotEmpty().MaximumLength(200);
        RuleFor(x => x.DisplayNameEn).NotEmpty().MaximumLength(200);
        RuleFor(x => x.DescriptionAr).NotEmpty().MaximumLength(500);
        RuleFor(x => x.DescriptionEn).NotEmpty().MaximumLength(500);
        RuleFor(x => x.MaxFileSizeBytes).GreaterThan(0);
    }
}

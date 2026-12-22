using FluentValidation;
using Platform.Shared.Validation;

namespace Platform.Modules.PlatformAdmin.Application;

public sealed class ModerateRemovePostRequestValidator : AbstractValidator<ModerateRemovePostRequest>
{
    public ModerateRemovePostRequestValidator()
    {
        RuleFor(x => x.Reason).NotEmpty().MinimumLength(5).MaximumLength(500);
    }
}

public sealed class SavePlatformAnnouncementRequestValidator : AbstractValidator<SavePlatformAnnouncementRequest>
{
    public SavePlatformAnnouncementRequestValidator()
    {
        RuleFor(x => x.TitleEn).NotEmpty().MaximumLength(160);
        RuleFor(x => x.TitleAr).NotEmpty().MaximumLength(160);
        RuleFor(x => x.BodyEn).NotEmpty().MaximumLength(2000);
        RuleFor(x => x.BodyAr).NotEmpty().MaximumLength(2000);
        RuleFor(x => x.Audience).IsInEnum();
        RuleFor(x => x.Severity).IsInEnum();
        RuleFor(x => x.EndsAtUtc)
            .Must((req, ends) => !ends.HasValue || ends.Value > req.StartsAtUtc)
            .WithMessage("EndsAtUtc must be after StartsAtUtc.");
    }
}

public sealed class SavePlatformAdminRoleRequestValidator : AbstractValidator<SavePlatformAdminRoleRequest>
{
    public SavePlatformAdminRoleRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MinimumLength(2).MaximumLength(80);
        RuleFor(x => x.Description).MaximumLength(400);
        RuleFor(x => x.Permissions).NotNull().NotEmpty()
            .WithMessage("A platform admin role must contain at least one platform permission.");
    }
}

public sealed class CreatePlatformAdminRequestValidator : AbstractValidator<CreatePlatformAdminRequest>
{
    public CreatePlatformAdminRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.FullName).NotEmpty().MinimumLength(2).MaximumLength(160);
        RuleFor(x => x.PlatformRole).NotEmpty().MaximumLength(80);
        RuleFor(x => x.Password).StrongPassword();
    }
}

public sealed class UpdatePlatformAdminRoleRequestValidator : AbstractValidator<UpdatePlatformAdminRoleRequest>
{
    public UpdatePlatformAdminRoleRequestValidator()
    {
        RuleFor(x => x.PlatformRole).NotEmpty().MaximumLength(80);
    }
}

public sealed class UpdatePlatformSettingRequestValidator : AbstractValidator<UpdatePlatformSettingRequest>
{
    public UpdatePlatformSettingRequestValidator()
    {
        RuleFor(x => x.Value).NotEmpty().MaximumLength(1000);
        RuleFor(x => x.Description).MaximumLength(500);
    }
}

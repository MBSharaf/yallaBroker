using FluentValidation;

namespace Platform.Modules.Notifications.Application;

public sealed class RegisterPushDeviceRequestValidator : AbstractValidator<RegisterPushDeviceRequest>
{
    public RegisterPushDeviceRequestValidator()
    {
        RuleFor(x => x.Platform).IsInEnum();
        RuleFor(x => x.Token).NotEmpty().MinimumLength(10).MaximumLength(512);
        RuleFor(x => x.DeviceId).MaximumLength(128);
        RuleFor(x => x.AppVersion).MaximumLength(40);
        RuleFor(x => x.Language).Must(language => language is null or "ar" or "en");
    }
}

public sealed class UpdateNotificationPreferencesRequestValidator : AbstractValidator<UpdateNotificationPreferencesRequest>
{
    public UpdateNotificationPreferencesRequestValidator()
    {
        RuleFor(x => x.Preferences).NotEmpty().Must(list => list is null || list.Count <= 30)
            .WithMessage("Too many preference entries in one request.");
        RuleForEach(x => x.Preferences).ChildRules(item =>
        {
            item.RuleFor(p => p.NotificationType).IsInEnum();
        });
    }
}

public sealed class DispatchSponsoredBoostRequestValidator : AbstractValidator<DispatchSponsoredBoostRequest>
{
    public DispatchSponsoredBoostRequestValidator()
    {
        RuleFor(x => x.CustomHeadlineEn).MaximumLength(160);
        RuleFor(x => x.CustomHeadlineAr).MaximumLength(160);
    }
}

public sealed class UpdateAntiSpamLimitRequestValidator : AbstractValidator<UpdateAntiSpamLimitRequest>
{
    public UpdateAntiSpamLimitRequestValidator()
    {
        RuleFor(x => x.DailyLimit).InclusiveBetween(1, 10);
    }
}

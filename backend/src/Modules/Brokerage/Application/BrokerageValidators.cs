using FluentValidation;

namespace Platform.Modules.Brokerage.Application;

public sealed class UpdateBrokerageProfileRequestValidator : AbstractValidator<UpdateBrokerageProfileRequest>
{
    public UpdateBrokerageProfileRequestValidator()
    {
        RuleFor(x => x.About).MaximumLength(2000);
        RuleFor(x => x.Website)
            .MaximumLength(300)
            .Must(w => string.IsNullOrWhiteSpace(w)
                || (Uri.TryCreate(w.Trim(), UriKind.Absolute, out var uri)
                    && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps)))
            .WithMessage("Website must be a valid http(s) URL.");
        RuleFor(x => x.Phone).MaximumLength(40);
        RuleFor(x => x.Email).MaximumLength(200).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email));
        RuleFor(x => x.City).MaximumLength(120);
        RuleFor(x => x.Specialization).MaximumLength(200);
    }
}

using FluentValidation;
using Platform.Modules.Marketplace.Domain;

namespace Platform.Modules.Marketplace.Application;

public sealed class SaveCommunityValidator : AbstractValidator<SaveCommunityRequest>
{
    public SaveCommunityValidator()
    {
        RuleFor(x => x.Slug).NotEmpty().MaximumLength(80).Matches("^[a-zA-Z0-9\\-_ ]+$");
        RuleFor(x => x.NameEn).NotEmpty().MaximumLength(120);
        RuleFor(x => x.NameAr).NotEmpty().MaximumLength(120);
        RuleFor(x => x.DescriptionEn).MaximumLength(1000);
        RuleFor(x => x.DescriptionAr).MaximumLength(1000);
        RuleFor(x => x.CoverImageUrl).MaximumLength(500);
        RuleFor(x => x.PostingRules).MaximumLength(1000);
        RuleFor(x => x.DisplayOrder).InclusiveBetween(0, 10_000);
    }
}

public sealed class SaveItemValidator : AbstractValidator<SaveItemRequest>
{
    public SaveItemValidator()
    {
        RuleFor(x => x.TargetKind).IsInEnum();
        RuleFor(x => x.TargetId).NotEmpty();
    }
}

public sealed class AssignPostCommunitiesValidator : AbstractValidator<AssignPostCommunitiesRequest>
{
    public AssignPostCommunitiesValidator()
    {
        RuleFor(x => x.CommunityIds).NotNull();
        RuleFor(x => x.CommunityIds.Count).LessThanOrEqualTo(10).When(x => x.CommunityIds is not null);
    }
}

public sealed class CreateSponsoredCampaignValidator : AbstractValidator<CreateSponsoredCampaignRequest>
{
    public CreateSponsoredCampaignValidator()
    {
        RuleFor(x => x.TargetType).IsInEnum();
        RuleFor(x => x.TargetId).NotEmpty();
        RuleFor(x => x.BadgeLabelEn).MaximumLength(80);
        RuleFor(x => x.BadgeLabelAr).MaximumLength(80);
        RuleFor(x => x.EndsAtUtc).GreaterThan(x => x.StartsAtUtc)
            .WithMessage("EndsAtUtc must be after StartsAtUtc.");
    }
}

public sealed class UpdateSponsoredCampaignValidator : AbstractValidator<UpdateSponsoredCampaignRequest>
{
    public UpdateSponsoredCampaignValidator()
    {
        RuleFor(x => x.BadgeLabelEn).MaximumLength(80);
        RuleFor(x => x.BadgeLabelAr).MaximumLength(80);
        RuleFor(x => x.EndsAtUtc).GreaterThan(x => x.StartsAtUtc)
            .WithMessage("EndsAtUtc must be after StartsAtUtc.");
    }
}

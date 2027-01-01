using FluentValidation;
using Platform.Modules.Catalog.Domain;

namespace Platform.Modules.Catalog.Application;

public sealed record ProfileDto(string CompanyName, string? About, string? Website, string? Phone, string? Email);
public sealed record UpdateProfileRequest(string? About, string? Website, string? Phone, string? Email);

public sealed record UnitCounts(int Available, int Reserved, int Sold, int Suspended);
public sealed record RecentChange(string UnitCode, string ProjectName, DateTime ChangedAtUtc, decimal? OldPrice, decimal? NewPrice, UnitStatus? OldStatus, UnitStatus? NewStatus);
public sealed record OverviewDto(
    int Projects,
    int PublishedProjects,
    UnitCounts Units,
    decimal AvailableValue,
    int EarlyAccessItems,
    int VipPartners,
    IReadOnlyList<RecentChange> RecentChanges,
    int ActiveAiConversations = 0,
    int WaitingForHumanConversations = 0,
    int HumanActiveConversations = 0,
    int NewConversations24h = 0,
    int TotalLeads = 0,
    int PendingLeads = 0,
    int ActiveLeads = 0,
    int TotalDeals = 0,
    int CompletedDeals = 0);

public sealed record ProjectDto(
    Guid Id, string Name, ProjectType Type, string City, string District, string? Description, string? Facilities,
    DateOnly? DeliveryDate, decimal? DownPaymentPercent, int? InstallmentYears, ProjectStatus Status,
    VisibilityMode VisibilityMode, DateTime? EarlyAccessEndsAtUtc, int UnitCount, int AvailableCount, decimal? FromPrice, byte[] RowVersion,
    string? CoverImageUrl, string? HiddenReason = null);

public sealed record SaveProjectRequest(
    string Name, ProjectType Type, string City, string District, string? Description, string? Facilities,
    DateOnly? DeliveryDate, decimal? DownPaymentPercent, int? InstallmentYears, byte[]? RowVersion = null)
{
    public ProjectDetails ToDetails() => new(Name, Type, City, District, Description, Facilities, DeliveryDate, DownPaymentPercent, InstallmentYears);
}

public sealed record SetProjectStatusRequest(ProjectStatus Status);

public sealed record UnitDto(
    Guid Id, Guid ProjectId, string ProjectName, string Code, UnitType Type, decimal AreaSqm, int? Bedrooms, int? Bathrooms,
    string? Floor, string? View, string? Finishing, decimal Price, string CurrencyCode, decimal? DownPayment, string? Description,
    UnitStatus Status, VisibilityMode VisibilityMode, DateTime? EarlyAccessEndsAtUtc, byte[] RowVersion,
    string? CoverImageUrl, int? InstallmentYears = null, decimal? CommissionPercent = null, UnitExtras? Extras = null);

public sealed record CreateUnitRequest(
    Guid ProjectId, string Code, UnitType Type, decimal AreaSqm, decimal Price, int? Bedrooms = null, int? Bathrooms = null,
    string? Floor = null, string? View = null, string? Finishing = null, decimal? DownPayment = null, string? Description = null,
    int? InstallmentYears = null, decimal? CommissionPercent = null, UnitExtras? Extras = null)
{
    public UnitDetails ToDetails() => new(Code, Type, AreaSqm, Bedrooms, Bathrooms, Floor, View, Finishing, DownPayment, Description, InstallmentYears, CommissionPercent, Extras);
}

public sealed record UpdateUnitRequest(
    string Code, UnitType Type, decimal AreaSqm, int? Bedrooms, int? Bathrooms, string? Floor, string? View,
    string? Finishing, decimal? DownPayment, string? Description, byte[] RowVersion,
    int? InstallmentYears = null, decimal? CommissionPercent = null, UnitExtras? Extras = null)
{
    public UnitDetails ToDetails() => new(Code, Type, AreaSqm, Bedrooms, Bathrooms, Floor, View, Finishing, DownPayment, Description, InstallmentYears, CommissionPercent, Extras);
}

public sealed record SetPriceRequest(decimal Price, byte[] RowVersion);
public sealed record SetUnitStatusRequest(UnitStatus Status, byte[] RowVersion);
public sealed record SetVisibilityRequest(VisibilityMode Mode, int? DurationHours = null);

public sealed record UnitFilter(Guid? ProjectId, UnitStatus? Status, string? Search, int Page = 1, int PageSize = 25);
public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount);

public sealed record PriceChangeDto(decimal OldPrice, decimal NewPrice, ChangeSource Source, DateTime ChangedAtUtc);
public sealed record StatusChangeDto(UnitStatus OldStatus, UnitStatus NewStatus, ChangeSource Source, DateTime ChangedAtUtc);
public sealed record UnitHistoryDto(IReadOnlyList<PriceChangeDto> Prices, IReadOnlyList<StatusChangeDto> Statuses);

public sealed record VipPartnerDto(Guid BrokerageId, string Name, bool IsPlatformVip, DateTime AddedAtUtc);
public sealed record AddVipPartnerRequest(Guid BrokerageId);

public sealed record WhatsAppRequest(Guid ProjectId, string Language, Guid? UnitId = null);
public sealed record WhatsAppMessage(string Text, string Link);
/// <summary>What anyone with the link may read. Unit codes, commissions and the developer's contacts are for registered brokerages.</summary>
/// <param name="Units">The open units. Empty when the developer shows a summary only.</param>
public sealed record PublicProjectDto(
    string Name, string DeveloperName, ProjectType Type, string City, string District, decimal? FromPrice,
    string? Description = null, string? Facilities = null, DateOnly? DeliveryDate = null, decimal? DownPaymentPercent = null, int? InstallmentYears = null,
    IReadOnlyList<string>? Photos = null, IReadOnlyList<PublicUnitCard>? Units = null);

public sealed record PublicUnitCard(
    Guid Id, UnitType Type, decimal AreaSqm, int? Bedrooms, string? Floor, decimal Price, string CurrencyCode, string? CoverUrl);

public sealed record PublicUnitDto(
    Guid Id, Guid ProjectId, string ProjectName, string DeveloperName, string City, string District, UnitType Type, decimal AreaSqm,
    int? Bedrooms, int? Bathrooms, string? Floor, string? View, string? Finishing, string? Description, decimal Price, string CurrencyCode,
    decimal? DownPayment, int? InstallmentYears, DateOnly? DeliveryDate, UnitStatus Status, IReadOnlyList<string> Photos);

// Phase 8 Part 2 DTOs: Bulk Update, Media Assets, Posts, Special Offers & Specific Visibility Grants
public sealed record BulkUpdateUnitsRequest(
    IReadOnlyList<Guid> UnitIds,
    decimal? PricePercentDelta = null,
    decimal? PriceFixedDelta = null,
    UnitStatus? Status = null,
    VisibilityMode? VisibilityMode = null,
    int? DurationHours = null,
    bool AllowReopenSold = false);

public sealed record BulkUpdateUnitsResult(int UpdatedCount, IReadOnlyList<Guid> UnitIds);

public sealed record PresignAssetRequest(CatalogAssetOwnerKind OwnerKind, Guid OwnerId, CatalogAssetRole Role, string FileName, string ContentType, long SizeBytes);
public sealed record PresignAssetResponse(string StorageKey, string UploadUrl, string Method, DateTime ExpiresAtUtc, IReadOnlyDictionary<string, string> RequiredHeaders);
public sealed record AttachAssetRequest(CatalogAssetOwnerKind OwnerKind, Guid OwnerId, CatalogAssetRole Role, string FileName, string StorageKey, string ContentType, long SizeBytes, int SortOrder = 0);
public sealed record CatalogAssetDto(Guid Id, CatalogAssetOwnerKind OwnerKind, Guid OwnerId, CatalogAssetRole Role, string FileName, string ContentType, long SizeBytes, int SortOrder, string SignedUrl, DateTime CreatedAtUtc);

public sealed record PostDto(
    Guid Id, string Title, string Body, PostType Type, PostStatus Status,
    VisibilityMode VisibilityMode, DateTime? EarlyAccessEndsAtUtc,
    Guid? ProjectId, string? ProjectName, Guid? UnitId, string? UnitCode,
    DateTime? ScheduledForUtc, DateTime? PublishedAtUtc, DateTime CreatedAtUtc, byte[] RowVersion);

public sealed record SavePostRequest(string Title, string Body, PostType Type, Guid? ProjectId = null, Guid? UnitId = null, byte[]? RowVersion = null)
{
    public PostDetails ToDetails() => new(Title, Body, Type, ProjectId, UnitId);
}

public sealed record SetPostStatusRequest(PostStatus Status, DateTime? ScheduledForUtc = null);

public sealed record UnitOfferDto(
    Guid Id, Guid ProjectId, string ProjectName, Guid? UnitId, string? UnitCode,
    string Title, string? Description, decimal? DiscountPercent, decimal? DiscountAmount, decimal? OfferPrice,
    DateTime StartsAtUtc, DateTime? EndsAtUtc, bool IsActive, DateTime CreatedAtUtc);

public sealed record SaveOfferRequest(
    Guid ProjectId, Guid? UnitId, string Title, string? Description,
    decimal? DiscountPercent, decimal? DiscountAmount, decimal? OfferPrice,
    DateTime StartsAtUtc, DateTime? EndsAtUtc = null)
{
    public UnitOfferDetails ToDetails() => new(Title, Description, DiscountPercent, DiscountAmount, OfferPrice, StartsAtUtc, EndsAtUtc);
}

public sealed record VisibilityGrantDto(Guid Id, VisibilityTargetKind TargetKind, Guid TargetId, Guid BrokerageId, string BrokerageName, bool IsPlatformVip, DateTime GrantedAtUtc);
public sealed record AddVisibilityGrantRequest(VisibilityTargetKind TargetKind, Guid TargetId, Guid BrokerageId);

public sealed class UpdateProfileValidator : AbstractValidator<UpdateProfileRequest>
{
    public UpdateProfileValidator()
    {
        RuleFor(x => x.About).MaximumLength(2000);
        RuleFor(x => x.Website).MaximumLength(300)
            .Must(x => Uri.TryCreate(x, UriKind.Absolute, out var uri) && uri.Scheme is "https" or "http")
            .When(x => !string.IsNullOrWhiteSpace(x.Website)).WithMessage("Enter a full web address that starts with https://");
        RuleFor(x => x.Phone).MaximumLength(50);
        RuleFor(x => x.Email).MaximumLength(256).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email));
    }
}

public sealed class SaveProjectValidator : AbstractValidator<SaveProjectRequest>
{
    public SaveProjectValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Type).IsInEnum();
        RuleFor(x => x.City).NotEmpty().MaximumLength(100);
        RuleFor(x => x.District).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Description).MaximumLength(4000);
        RuleFor(x => x.Facilities).MaximumLength(1000);
        RuleFor(x => x.DownPaymentPercent).InclusiveBetween(0, 100);
        RuleFor(x => x.InstallmentYears).InclusiveBetween(0, 30);
    }
}

/// <summary>The one set of limits for a unit, typed by hand or read from a price sheet.</summary>
public sealed class UnitDetailsValidator : AbstractValidator<UnitDetails>
{
    public const decimal MaxPrice = 100_000_000_000m;

    public UnitDetailsValidator()
    {
        RuleFor(x => x.Code).NotEmpty().MaximumLength(50);
        RuleFor(x => x.Type).IsInEnum();
        RuleFor(x => x.AreaSqm).GreaterThan(0).LessThanOrEqualTo(1_000_000);
        RuleFor(x => x.Bedrooms).InclusiveBetween(0, 50);
        RuleFor(x => x.Bathrooms).InclusiveBetween(0, 50);
        RuleFor(x => x.Floor).MaximumLength(50);
        RuleFor(x => x.View).MaximumLength(100);
        RuleFor(x => x.Finishing).MaximumLength(100);
        RuleFor(x => x.DownPayment).InclusiveBetween(0, MaxPrice);
        RuleFor(x => x.InstallmentYears).InclusiveBetween(0, 30);
        RuleFor(x => x.CommissionPercent).InclusiveBetween(0, 100);
        RuleFor(x => x.Description).MaximumLength(2000);
        RuleFor(x => x.Extras!).SetValidator(new UnitExtrasValidator()).When(x => x.Extras is not null);
    }
}

public sealed class UnitExtrasValidator : AbstractValidator<UnitExtras>
{
    public UnitExtrasValidator()
    {
        RuleFor(x => x.Phase).MaximumLength(100);
        RuleFor(x => x.Building).MaximumLength(50);
        RuleFor(x => x.ModelCode).MaximumLength(50);
        RuleFor(x => x.FloorPosition).MaximumLength(50);
        RuleFor(x => x.Facing).MaximumLength(50);
        RuleFor(x => x.OutdoorAreaSqm).InclusiveBetween(0, 1_000_000);
        RuleFor(x => x.MaintenanceDeposit).InclusiveBetween(0, UnitDetailsValidator.MaxPrice);
        RuleFor(x => x.DeliveryPayment).InclusiveBetween(0, UnitDetailsValidator.MaxPrice);
        RuleFor(x => x.PaymentFrequency).IsInEnum();
    }
}

public sealed class CreateUnitValidator : AbstractValidator<CreateUnitRequest>
{
    public CreateUnitValidator()
    {
        RuleFor(x => x.Price).GreaterThan(0).LessThanOrEqualTo(UnitDetailsValidator.MaxPrice);
        RuleFor(x => x.ToDetails()).SetValidator(new UnitDetailsValidator()).OverridePropertyName(string.Empty);
    }
}

public sealed class UpdateUnitValidator : AbstractValidator<UpdateUnitRequest>
{
    public UpdateUnitValidator()
    {
        RuleFor(x => x.RowVersion).NotEmpty();
        RuleFor(x => x.ToDetails()).SetValidator(new UnitDetailsValidator()).OverridePropertyName(string.Empty);
    }
}

public sealed class SetPriceValidator : AbstractValidator<SetPriceRequest>
{
    public SetPriceValidator()
    {
        RuleFor(x => x.RowVersion).NotEmpty();
        RuleFor(x => x.Price).GreaterThan(0).LessThanOrEqualTo(UnitDetailsValidator.MaxPrice);
    }
}

public sealed class SetUnitStatusValidator : AbstractValidator<SetUnitStatusRequest>
{
    public SetUnitStatusValidator()
    {
        RuleFor(x => x.RowVersion).NotEmpty();
        RuleFor(x => x.Status).IsInEnum();
    }
}

public sealed class BulkUpdateUnitsValidator : AbstractValidator<BulkUpdateUnitsRequest>
{
    public BulkUpdateUnitsValidator()
    {
        RuleFor(x => x.UnitIds).NotEmpty().Must(ids => ids is null || ids.Count <= 200).WithMessage("At most 200 units may be updated at once.");
        RuleFor(x => x.PricePercentDelta).InclusiveBetween(-50, 200).When(x => x.PricePercentDelta.HasValue);
        RuleFor(x => x.PriceFixedDelta).InclusiveBetween(-UnitDetailsValidator.MaxPrice, UnitDetailsValidator.MaxPrice).When(x => x.PriceFixedDelta.HasValue);
        RuleFor(x => x.Status).IsInEnum().When(x => x.Status.HasValue);
        RuleFor(x => x.VisibilityMode).IsInEnum().When(x => x.VisibilityMode.HasValue);
    }
}

public sealed class SavePostValidator : AbstractValidator<SavePostRequest>
{
    public SavePostValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Body).NotEmpty().MaximumLength(4000);
        RuleFor(x => x.Type).IsInEnum();
    }
}

public sealed class SaveOfferValidator : AbstractValidator<SaveOfferRequest>
{
    public SaveOfferValidator()
    {
        RuleFor(x => x.ProjectId).NotEmpty();
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Description).MaximumLength(1000);
        RuleFor(x => x.DiscountPercent).InclusiveBetween(0.01m, 95m).When(x => x.DiscountPercent.HasValue);
        RuleFor(x => x.DiscountAmount).GreaterThan(0).LessThanOrEqualTo(UnitDetailsValidator.MaxPrice).When(x => x.DiscountAmount.HasValue);
        RuleFor(x => x.OfferPrice).GreaterThan(0).LessThanOrEqualTo(UnitDetailsValidator.MaxPrice).When(x => x.OfferPrice.HasValue);
        RuleFor(x => x.EndsAtUtc).GreaterThan(x => x.StartsAtUtc).When(x => x.EndsAtUtc.HasValue);
    }
}

public sealed class SetProjectStatusValidator : AbstractValidator<SetProjectStatusRequest>
{
    public SetProjectStatusValidator() => RuleFor(x => x.Status).IsInEnum().WithMessage("Unknown project status.");
}

public sealed class SetPostStatusValidator : AbstractValidator<SetPostStatusRequest>
{
    public SetPostStatusValidator() => RuleFor(x => x.Status).IsInEnum().WithMessage("Unknown post status.");
}

public sealed class AddVipPartnerValidator : AbstractValidator<AddVipPartnerRequest>
{
    public AddVipPartnerValidator() => RuleFor(x => x.BrokerageId).NotEmpty();
}

public sealed class WhatsAppRequestValidator : AbstractValidator<WhatsAppRequest>
{
    public WhatsAppRequestValidator()
    {
        RuleFor(x => x.ProjectId).NotEmpty();
        RuleFor(x => x.Language).NotEmpty().MaximumLength(10);
    }
}

public sealed class AddVisibilityGrantValidator : AbstractValidator<AddVisibilityGrantRequest>
{
    public AddVisibilityGrantValidator()
    {
        RuleFor(x => x.TargetKind).IsInEnum().WithMessage("Invalid visibility grant target.");
        RuleFor(x => x.TargetId).NotEmpty();
        RuleFor(x => x.BrokerageId).NotEmpty();
    }
}

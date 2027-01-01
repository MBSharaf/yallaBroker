using FluentValidation;
using Platform.Modules.Catalog.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Catalog.Application.Drawings;

public sealed record StartDrawingsRequest(string FileName, IReadOnlyList<NewDrawingPage> Pages);
public sealed record NewDrawingPage(int Number, int Width, int Height, long SizeBytes, string? Text = null);
public sealed record StartedDrawings(Guid JobId, IReadOnlyList<StartedDrawingPage> Pages);
public sealed record StartedDrawingPage(Guid PageId, int Number, PresignAssetResponse Upload);

/// <param name="CanRead">Whether the reading service of the AI team is connected.</param>
/// <param name="UnitsWithPlan">Units that show an interactive drawing or the original one.</param>
public sealed record ProjectDrawingsDto(
    bool CanRead, int Units, int UnitsWithPlan, IReadOnlyList<DrawingJobDto> Jobs, IReadOnlyList<ModelDrawingDto> Models);

public sealed record DrawingJobDto(Guid JobId, string FileName, DateTime CreatedAtUtc, IReadOnlyList<DrawingPageDto> Pages);
public sealed record DrawingPageDto(Guid Id, int Number, DrawingPageStatus Status, string Url, IReadOnlyList<string> Kinds, string? Error);

/// <summary>The units that share one drawing.</summary>
/// <param name="Code">Empty for units without a model code, which are grouped by rooms and area.</param>
public sealed record ModelDrawingDto(string? Code, int? Bedrooms, decimal AreaSqm, int Units, MarketplaceUnitDrawing? Drawing);

/// <summary>What the AI team sends for one page. See docs/n8n-drawings/README.md.</summary>
public sealed record DrawingResult(string? EventType, Guid JobId, Guid PageId, string? Status, string? Error, IReadOnlyList<DrawingItem>? Items);

public sealed record DrawingItem(
    string Kind,
    IReadOnlyList<decimal>? Box = null,
    string? ModelCode = null,
    string? Title = null,
    decimal? Confidence = null,
    int? Bedrooms = null,
    int? Bathrooms = null,
    decimal? AreaSqm = null,
    IReadOnlyList<DrawingRoom>? Rooms = null,
    IReadOnlyList<DrawingDoor>? Doors = null,
    IReadOnlyList<DrawingWindow>? Windows = null,
    IReadOnlyList<DrawingBuilding>? Buildings = null)
{
    public const string UnitPlan = "unit_plan";
    public const string MasterPlan = "master_plan";
    public const string Maquette = "maquette";
    public const string Other = "other";
}

public sealed record DrawingBuilding(string Name, IReadOnlyList<decimal> At);

public sealed record DrawingAccepted(bool Accepted, IReadOnlyList<DrawingItemOutcome> Items);

/// <param name="Interactive">False means that the original drawing is shown.</param>
public sealed record DrawingItemOutcome(int Index, string Kind, bool Interactive, IReadOnlyList<string> Problems);

/// <summary>An item as it is stored: what was sent, and what the checks said.</summary>
public sealed record CheckedDrawing(DrawingItem Item, bool Interactive);

public sealed class StartDrawingsValidator : AbstractValidator<StartDrawingsRequest>
{
    public const int MaxPages = 60;
    private const int MaxSide = 6000;

    public StartDrawingsValidator()
    {
        RuleFor(x => x.FileName).NotEmpty().MaximumLength(260);
        RuleFor(x => x.Pages).NotEmpty().Must(pages => pages is null || (pages.Count <= MaxPages && pages.DistinctBy(p => p?.Number).Count() == pages.Count))
            .WithMessage($"Send from 1 to {MaxPages} pages, each once.");
        RuleForEach(x => x.Pages).NotNull().ChildRules(page =>
        {
            page.RuleFor(p => p.Number).GreaterThan(0);
            page.RuleFor(p => p.Width).InclusiveBetween(1, MaxSide);
            page.RuleFor(p => p.Height).InclusiveBetween(1, MaxSide);
            page.RuleFor(p => p.SizeBytes).InclusiveBetween(1, AllowedFileRules.MaxMediaBytes);
        });
    }
}

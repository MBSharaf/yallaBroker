using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Domain;

public enum ProjectType : byte { Residential = 1, Commercial = 2, Administrative = 3, Medical = 4, Coastal = 5, MixedUse = 6 }

public enum ProjectStatus : byte { Draft = 1, Published = 2, Archived = 3 }

/// <summary>Who sees an item. For a unit to show, both its project and the unit itself must allow it.</summary>
public enum VisibilityMode : byte { Public = 1, SummaryOnly = 2, MyVipPartnersOnly = 3, PlatformVipEarlyAccess = 4 }

/// <summary>A project or a unit: an item with its own visibility.</summary>
public interface IVisibleItem
{
    Guid Id { get; }
    VisibilityMode VisibilityMode { get; }
    DateTime? EarlyAccessEndsAtUtc { get; }
    void SetVisibility(VisibilityMode mode, DateTime? earlyAccessEndsAtUtc);
}

public sealed record ProjectDetails(
    string Name,
    ProjectType Type,
    string City,
    string District,
    string? Description,
    string? Facilities,
    DateOnly? DeliveryDate,
    decimal? DownPaymentPercent,
    int? InstallmentYears);

public sealed class Project : BaseEntity, ITenantOwned, IHasRowVersion, IVisibleItem
{
    public Guid TenantId { get; set; }
    public string Name { get; private set; } = string.Empty;
    public ProjectType Type { get; private set; }
    public string City { get; private set; } = string.Empty;
    public string District { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public string? Facilities { get; private set; }
    public DateOnly? DeliveryDate { get; private set; }
    public decimal? DownPaymentPercent { get; private set; }
    public int? InstallmentYears { get; private set; }
    public ProjectStatus Status { get; private set; } = ProjectStatus.Draft;
    public VisibilityMode VisibilityMode { get; private set; } = VisibilityMode.Public;
    public DateTime? EarlyAccessEndsAtUtc { get; private set; }
    /// <summary>Set by the platform team. The developer cannot publish the project while it is there.</summary>
    public string? HiddenReason { get; private set; }
    public DateTime? HiddenAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private Project() { }

    public static Project Create(Guid tenantId, ProjectDetails details)
    {
        var project = new Project { TenantId = tenantId };
        project.Update(details);
        return project;
    }

    public void Update(ProjectDetails details)
    {
        Name = details.Name.Trim();
        Type = details.Type;
        City = details.City.Trim();
        District = details.District.Trim();
        Description = Text.OrNull(details.Description);
        Facilities = Text.OrNull(details.Facilities);
        DeliveryDate = details.DeliveryDate;
        DownPaymentPercent = details.DownPaymentPercent;
        InstallmentYears = details.InstallmentYears;
    }

    public void SetStatus(ProjectStatus status) => Status = status;

    /// <summary>Archived projects are off the market everywhere, in the queries and in the database rules.</summary>
    public void HideByPlatform(string reason, DateTime utcNow)
    {
        HiddenReason = reason.Trim();
        HiddenAtUtc = utcNow;
        Status = ProjectStatus.Archived;
    }

    public void ShowAgain()
    {
        HiddenReason = null;
        HiddenAtUtc = null;
        Status = ProjectStatus.Published;
    }

    public void SetVisibility(VisibilityMode mode, DateTime? earlyAccessEndsAtUtc)
    {
        VisibilityMode = mode;
        EarlyAccessEndsAtUtc = mode == VisibilityMode.PlatformVipEarlyAccess ? earlyAccessEndsAtUtc : null;
    }
}

internal static class Text
{
    public static string? OrNull(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Domain;

public enum UnitType : byte
{
    Apartment = 1, Villa = 2, TownHouse = 3, TwinHouse = 4, Duplex = 5, Penthouse = 6,
    Studio = 7, Chalet = 8, Office = 9, Shop = 10, Clinic = 11, Other = 12
}

public enum UnitStatus : byte { Available = 1, Reserved = 2, Sold = 3, Suspended = 4 }

public enum ChangeSource : byte { Manual = 1, Import = 2 }

/// <param name="Extras">Null leaves what the unit already has, so a client that does not know these fields cannot erase them.</param>
public sealed record UnitDetails(
    string Code,
    UnitType Type,
    decimal AreaSqm,
    int? Bedrooms,
    int? Bathrooms,
    string? Floor,
    string? View,
    string? Finishing,
    decimal? DownPayment,
    string? Description,
    int? InstallmentYears = null,
    decimal? CommissionPercent = null,
    UnitExtras? Extras = null);

public sealed class Unit : BaseEntity, ITenantOwned, IHasRowVersion, IVisibleItem
{
    public Guid TenantId { get; set; }
    public Guid ProjectId { get; private set; }
    public Project? Project { get; private set; }
    public string Code { get; private set; } = string.Empty;
    public UnitType Type { get; private set; }
    public decimal AreaSqm { get; private set; }
    public int? Bedrooms { get; private set; }
    public int? Bathrooms { get; private set; }
    public string? Floor { get; private set; }
    public string? View { get; private set; }
    public string? Finishing { get; private set; }
    public decimal Price { get; private set; }
    public string CurrencyCode { get; private set; } = "EGP";
    public decimal? DownPayment { get; private set; }
    public string? Description { get; private set; }

    /// <summary>Empty when the unit follows the installment years of its project.</summary>
    public int? InstallmentYears { get; private set; }

    /// <summary>What a brokerage earns on this unit. Empty when the commission rules of the company decide.</summary>
    public decimal? CommissionPercent { get; private set; }

    public string? Phase { get; private set; }
    public string? Building { get; private set; }
    public string? ModelCode { get; private set; }
    public string? FloorPosition { get; private set; }
    public bool? FacesStreet { get; private set; }
    public string? Facing { get; private set; }
    public decimal? OutdoorAreaSqm { get; private set; }
    public decimal? MaintenanceDeposit { get; private set; }
    public decimal? DeliveryPayment { get; private set; }
    public PaymentFrequency? PaymentFrequency { get; private set; }

    public UnitStatus Status { get; private set; } = UnitStatus.Available;
    public VisibilityMode VisibilityMode { get; private set; } = VisibilityMode.Public;
    public DateTime? EarlyAccessEndsAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private Unit() { }

    public static Unit Create(Guid tenantId, Guid projectId, UnitDetails details, decimal price, UnitStatus status = UnitStatus.Available)
    {
        var unit = new Unit { TenantId = tenantId, ProjectId = projectId, Price = price, Status = status };
        unit.Update(details);
        return unit;
    }

    public UnitDetails ToDetails() => new(Code, Type, AreaSqm, Bedrooms, Bathrooms, Floor, View, Finishing, DownPayment, Description, InstallmentYears, CommissionPercent,
        new UnitExtras(Phase, Building, ModelCode, FloorPosition, FacesStreet, Facing, OutdoorAreaSqm, MaintenanceDeposit, DeliveryPayment, PaymentFrequency));

    public void Update(UnitDetails details)
    {
        Code = details.Code.Trim();
        Type = details.Type;
        AreaSqm = details.AreaSqm;
        Bedrooms = details.Bedrooms;
        Bathrooms = details.Bathrooms;
        Floor = Text.OrNull(details.Floor);
        View = Text.OrNull(details.View);
        Finishing = Text.OrNull(details.Finishing);
        DownPayment = details.DownPayment;
        Description = Text.OrNull(details.Description);
        InstallmentYears = details.InstallmentYears;
        CommissionPercent = details.CommissionPercent;
        if (details.Extras is { } extras)
        {
            Phase = Text.OrNull(extras.Phase);
            Building = Text.OrNull(extras.Building);
            ModelCode = Text.OrNull(extras.ModelCode);
            FloorPosition = Text.OrNull(extras.FloorPosition);
            FacesStreet = extras.FacesStreet;
            Facing = Text.OrNull(extras.Facing);
            OutdoorAreaSqm = extras.OutdoorAreaSqm;
            MaintenanceDeposit = extras.MaintenanceDeposit;
            DeliveryPayment = extras.DeliveryPayment;
            PaymentFrequency = extras.PaymentFrequency;
        }
    }

    /// <returns>The history row to save, or null when the price stays the same.</returns>
    public UnitPriceChange? SetPrice(decimal price, ChangeSource source, Guid? userId, DateTime utcNow)
    {
        if (price == Price)
        {
            return null;
        }

        var change = new UnitPriceChange
        {
            TenantId = TenantId, UnitId = Id, OldPrice = Price, NewPrice = price,
            Source = source, ChangedByUserId = userId, ChangedAtUtc = utcNow
        };
        Price = price;
        return change;
    }

    /// <returns>The history row to save, or null when the status stays the same.</returns>
    public UnitStatusChange? SetStatus(UnitStatus status, ChangeSource source, Guid? userId, DateTime utcNow)
    {
        if (status == Status)
        {
            return null;
        }

        var change = new UnitStatusChange
        {
            TenantId = TenantId, UnitId = Id, OldStatus = Status, NewStatus = status,
            Source = source, ChangedByUserId = userId, ChangedAtUtc = utcNow
        };
        Status = status;
        return change;
    }

    public void SetVisibility(VisibilityMode mode, DateTime? earlyAccessEndsAtUtc)
    {
        VisibilityMode = mode;
        EarlyAccessEndsAtUtc = mode == VisibilityMode.PlatformVipEarlyAccess ? earlyAccessEndsAtUtc : null;
    }
}

/// <summary>Append-only.</summary>
public sealed class UnitPriceChange : ITenantOwned
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid TenantId { get; set; }
    public Guid UnitId { get; init; }
    public decimal OldPrice { get; init; }
    public decimal NewPrice { get; init; }
    public ChangeSource Source { get; init; }
    public Guid? ChangedByUserId { get; init; }
    public DateTime ChangedAtUtc { get; init; }
}

/// <summary>Append-only.</summary>
public sealed class UnitStatusChange : ITenantOwned
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid TenantId { get; set; }
    public Guid UnitId { get; init; }
    public UnitStatus OldStatus { get; init; }
    public UnitStatus NewStatus { get; init; }
    public ChangeSource Source { get; init; }
    public Guid? ChangedByUserId { get; init; }
    public DateTime ChangedAtUtc { get; init; }
}

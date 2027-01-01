namespace Platform.Modules.Catalog.Domain;

public enum PaymentFrequency : byte { Monthly = 1, Quarterly = 2 }

/// <summary>Where the unit is, which model it follows, and the payment terms beside its down payment and years.</summary>
/// <param name="ModelCode">Units of one model share their drawings.</param>
/// <param name="OutdoorAreaSqm">The garden or the roof.</param>
/// <param name="PaymentFrequency">Empty means monthly.</param>
public sealed record UnitExtras(
    string? Phase = null,
    string? Building = null,
    string? ModelCode = null,
    string? FloorPosition = null,
    bool? FacesStreet = null,
    string? Facing = null,
    decimal? OutdoorAreaSqm = null,
    decimal? MaintenanceDeposit = null,
    decimal? DeliveryPayment = null,
    PaymentFrequency? PaymentFrequency = null);

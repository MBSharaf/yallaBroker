using Platform.Shared.Entities;

namespace Platform.Modules.Billing.Domain;

/// <summary>A warning that a company already got about its plan. The unique key keeps each one from being sent twice.</summary>
public sealed class PlanAlert : BaseEntity, ITenantOwned
{
    public const int MaxKeyLength = 80;

    public Guid TenantId { get; set; }
    public string AlertKey { get; private set; } = string.Empty;

    private PlanAlert() { }

    public static PlanAlert Create(Guid tenantId, string alertKey, DateTime utcNow) => new()
    {
        TenantId = tenantId,
        AlertKey = alertKey,
        CreatedAtUtc = utcNow
    };
}

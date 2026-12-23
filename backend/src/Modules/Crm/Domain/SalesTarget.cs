using Platform.Shared.Entities;

namespace Platform.Modules.Crm.Domain;

public enum TargetSubject : byte
{
    Employee = 1,
    Brokerage = 2
}

/// <summary>What a company expects from an employee, or a developer from a brokerage, in one month.</summary>
public sealed class SalesTarget : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }

    /// <summary>First day of the UTC month.</summary>
    public DateOnly Month { get; private set; }
    public TargetSubject Subject { get; private set; }
    public Guid SubjectId { get; private set; }
    public string SubjectName { get; private set; } = string.Empty;
    public int Deals { get; private set; }
    public decimal SalesValue { get; private set; }

    private SalesTarget() { }

    public static SalesTarget For(Guid tenantId, DateOnly month, TargetSubject subject, Guid subjectId, string subjectName) => new()
    {
        TenantId = tenantId,
        Month = month,
        Subject = subject,
        SubjectId = subjectId,
        SubjectName = subjectName
    };

    public void Set(int deals, decimal salesValue)
    {
        Deals = deals;
        SalesValue = salesValue;
    }
}

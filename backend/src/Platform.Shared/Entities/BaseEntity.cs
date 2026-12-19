namespace Platform.Shared.Entities;

public interface IAuditableEntity
{
    DateTime CreatedAtUtc { get; set; }
    Guid? CreatedByUserId { get; set; }
    DateTime? UpdatedAtUtc { get; set; }
    Guid? UpdatedByUserId { get; set; }
}

public interface ISoftDeletable
{
    bool IsDeleted { get; set; }
    DateTime? DeletedAtUtc { get; set; }
    Guid? DeletedByUserId { get; set; }
}

public interface ITenantOwned
{
    Guid TenantId { get; set; }
}

public interface IBilateralTenantOwned
{
    Guid DeveloperTenantId { get; set; }
    Guid BrokerageTenantId { get; set; }
}

public interface IHasRowVersion
{
    byte[] RowVersion { get; set; }
}

public abstract class BaseEntity : IAuditableEntity, ISoftDeletable
{
    public Guid Id { get; protected set; } = Guid.CreateVersion7();
    public DateTime CreatedAtUtc { get; set; }
    public Guid? CreatedByUserId { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }
    public Guid? UpdatedByUserId { get; set; }
    public bool IsDeleted { get; set; }
    public DateTime? DeletedAtUtc { get; set; }
    public Guid? DeletedByUserId { get; set; }
}

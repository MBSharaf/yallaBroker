using Platform.Shared.Entities;

namespace Platform.Modules.Teams.Domain;

public sealed class TeamGroup : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public string Name { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public Guid? LeaderMembershipId { get; private set; }

    private TeamGroup() { }

    public static TeamGroup Create(Guid tenantId, string name, string? description = null, Guid? leaderMembershipId = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        return new TeamGroup
        {
            TenantId = tenantId,
            Name = name.Trim(),
            Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim(),
            LeaderMembershipId = leaderMembershipId
        };
    }

    public void Update(string name, string? description, Guid? leaderMembershipId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        Name = name.Trim();
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
        LeaderMembershipId = leaderMembershipId;
    }
}

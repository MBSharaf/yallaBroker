namespace Platform.Modules.Notifications.Domain;

/// <summary>
/// Platform-wide ledger enforcing the atomic Anti-Spam Daily Limit for SponsoredLaunchBoost pushes.
/// Unique constraint on (DispatchDateUtc, SequenceNumber) guarantees no concurrent race can exceed the daily limit.
/// </summary>
public sealed class SponsoredPushDispatchLog
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public DateOnly DispatchDateUtc { get; private set; }
    public int SequenceNumber { get; private set; }
    public Guid CampaignId { get; private set; }
    public Guid ProjectId { get; private set; }
    public Guid? TargetCommunityId { get; private set; }
    public Guid DispatchedByUserId { get; private set; }
    public int RecipientCount { get; private set; }
    public DateTime DispatchedAtUtc { get; private set; }

    private SponsoredPushDispatchLog() { }

    public static SponsoredPushDispatchLog Create(
        DateOnly dispatchDateUtc,
        int sequenceNumber,
        Guid campaignId,
        Guid projectId,
        Guid? targetCommunityId,
        Guid dispatchedByUserId,
        int recipientCount,
        DateTime utcNow) => new()
        {
            Id = Guid.CreateVersion7(),
            DispatchDateUtc = dispatchDateUtc,
            SequenceNumber = sequenceNumber,
            CampaignId = campaignId,
            ProjectId = projectId,
            TargetCommunityId = targetCommunityId,
            DispatchedByUserId = dispatchedByUserId,
            RecipientCount = recipientCount,
            DispatchedAtUtc = utcNow
        };
}

using Platform.Shared.Entities;

namespace Platform.Modules.Marketplace.Domain;

public enum SponsoredTargetType : byte
{
    Project = 1,
    Offer = 2
}

public enum SponsoredCampaignStatus : byte
{
    Draft = 1,
    Scheduled = 2,
    Active = 3,
    Paused = 4,
    Ended = 5
}

/// <summary>
/// Sponsored / Launch Boost campaign managed by Platform Admin.
/// Powers Featured Marketplace Slots and Pinned Sponsored Community Posts with automatic Hangfire expiry.
/// </summary>
public sealed class SponsoredCampaign : BaseEntity, IHasRowVersion
{
    public Guid DeveloperTenantId { get; private set; }
    public SponsoredTargetType TargetType { get; private set; }
    public Guid TargetId { get; private set; }
    public Guid? PinnedPostId { get; private set; }
    public Guid? TargetCommunityId { get; private set; }
    public string BadgeLabelEn { get; private set; } = "Featured · New Launch";
    public string BadgeLabelAr { get; private set; } = "مميز · إطلاق جديد";
    public DateTime StartsAtUtc { get; private set; }
    public DateTime EndsAtUtc { get; private set; }
    public SponsoredCampaignStatus Status { get; private set; } = SponsoredCampaignStatus.Draft;
    /// <summary>The admin who created it, or the customer who bought it.</summary>
    public Guid CreatedByAdminId { get; private set; }
    /// <summary>Set when the campaign was bought through Billing.</summary>
    public Guid? PaymentTransactionId { get; private set; }
    /// <summary>Push notifications the customer paid for. An admin sends them, one a day at most.</summary>
    public int IncludedPushes { get; private set; }
    /// <summary>The customer paid for a pinned community post. An admin chooses the post and the community.</summary>
    public bool IncludesPinnedPost { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private SponsoredCampaign() { }

    public static SponsoredCampaign Create(
        Guid developerTenantId,
        SponsoredTargetType targetType,
        Guid targetId,
        Guid? pinnedPostId,
        Guid? targetCommunityId,
        string? badgeLabelEn,
        string? badgeLabelAr,
        DateTime startsAtUtc,
        DateTime endsAtUtc,
        Guid adminUserId)
    {
        if (endsAtUtc <= startsAtUtc)
        {
            throw new ArgumentException("EndsAtUtc must be after StartsAtUtc.", nameof(endsAtUtc));
        }

        return new SponsoredCampaign
        {
            DeveloperTenantId = developerTenantId,
            TargetType = targetType,
            TargetId = targetId,
            PinnedPostId = pinnedPostId,
            TargetCommunityId = targetCommunityId,
            BadgeLabelEn = string.IsNullOrWhiteSpace(badgeLabelEn) ? "Featured · New Launch" : badgeLabelEn.Trim(),
            BadgeLabelAr = string.IsNullOrWhiteSpace(badgeLabelAr) ? "مميز · إطلاق جديد" : badgeLabelAr.Trim(),
            StartsAtUtc = startsAtUtc,
            EndsAtUtc = endsAtUtc,
            Status = SponsoredCampaignStatus.Scheduled,
            CreatedByAdminId = adminUserId
        };
    }

    public void LinkPayment(Guid paymentTransactionId, int includedPushes, bool includesPinnedPost)
    {
        PaymentTransactionId = paymentTransactionId;
        IncludedPushes = includedPushes;
        IncludesPinnedPost = includesPinnedPost;
    }

    public void UpdateDetails(
        Guid? pinnedPostId,
        Guid? targetCommunityId,
        string? badgeLabelEn,
        string? badgeLabelAr,
        DateTime startsAtUtc,
        DateTime endsAtUtc)
    {
        if (Status == SponsoredCampaignStatus.Ended)
        {
            throw new InvalidOperationException("Cannot edit an ended sponsored campaign.");
        }

        if (endsAtUtc <= startsAtUtc)
        {
            throw new ArgumentException("EndsAtUtc must be after StartsAtUtc.", nameof(endsAtUtc));
        }

        PinnedPostId = pinnedPostId;
        TargetCommunityId = targetCommunityId;
        BadgeLabelEn = string.IsNullOrWhiteSpace(badgeLabelEn) ? "Featured · New Launch" : badgeLabelEn.Trim();
        BadgeLabelAr = string.IsNullOrWhiteSpace(badgeLabelAr) ? "مميز · إطلاق جديد" : badgeLabelAr.Trim();
        StartsAtUtc = startsAtUtc;
        EndsAtUtc = endsAtUtc;
    }

    public void Activate() => Status = SponsoredCampaignStatus.Active;
    public void Pause() => Status = SponsoredCampaignStatus.Paused;
    public void End() => Status = SponsoredCampaignStatus.Ended;
}

/// <summary>Daily aggregated impressions and clicks per campaign to avoid hot-row contention during heavy browsing.</summary>
public sealed class SponsoredCampaignDailyStat
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid CampaignId { get; private set; }
    public DateOnly StatDateUtc { get; private set; }
    public long Impressions { get; private set; }
    public long Clicks { get; private set; }

    private SponsoredCampaignDailyStat() { }

    public static SponsoredCampaignDailyStat Create(Guid campaignId, DateOnly statDateUtc, long impressions, long clicks)
        => new()
        {
            CampaignId = campaignId,
            StatDateUtc = statDateUtc,
            Impressions = impressions,
            Clicks = clicks
        };
}

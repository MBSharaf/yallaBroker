using Platform.Shared.Entities;

namespace Platform.Modules.PlatformAdmin.Domain;

public enum AnnouncementAudience : byte
{
    All = 1,
    Developers = 2,
    Brokerages = 3
}

public enum AnnouncementSeverity : byte
{
    Info = 1,
    Important = 2,
    Maintenance = 3
}

/// <summary>
/// Official platform-wide administrative announcement / maintenance notice (PART 12).
/// Never modifies company commercial terms; strictly informational/operational.
/// </summary>
public sealed class PlatformAnnouncement : BaseEntity, IHasRowVersion
{
    public string TitleEn { get; private set; } = string.Empty;
    public string TitleAr { get; private set; } = string.Empty;
    public string BodyEn { get; private set; } = string.Empty;
    public string BodyAr { get; private set; } = string.Empty;
    public AnnouncementAudience Audience { get; private set; } = AnnouncementAudience.All;
    public AnnouncementSeverity Severity { get; private set; } = AnnouncementSeverity.Info;
    public DateTime StartsAtUtc { get; private set; }
    public DateTime? EndsAtUtc { get; private set; }
    public bool IsActive { get; private set; } = true;
    public Guid CreatedByAdminId { get; private set; }
    public int BroadcastRecipientCount { get; private set; }

    /// <summary>The notifications still have to go out, at the start time.</summary>
    public bool NotifyWhenStarted { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private PlatformAnnouncement() { }

    public static PlatformAnnouncement Create(
        string titleEn,
        string titleAr,
        string bodyEn,
        string bodyAr,
        AnnouncementAudience audience,
        AnnouncementSeverity severity,
        DateTime startsAtUtc,
        DateTime? endsAtUtc,
        bool isActive,
        Guid adminUserId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(titleEn);
        ArgumentException.ThrowIfNullOrWhiteSpace(titleAr);
        ArgumentException.ThrowIfNullOrWhiteSpace(bodyEn);
        ArgumentException.ThrowIfNullOrWhiteSpace(bodyAr);

        if (endsAtUtc.HasValue && endsAtUtc.Value <= startsAtUtc)
        {
            throw new ArgumentException("EndsAtUtc must be after StartsAtUtc.", nameof(endsAtUtc));
        }

        return new PlatformAnnouncement
        {
            TitleEn = titleEn.Trim(),
            TitleAr = titleAr.Trim(),
            BodyEn = bodyEn.Trim(),
            BodyAr = bodyAr.Trim(),
            Audience = audience,
            Severity = severity,
            StartsAtUtc = startsAtUtc,
            EndsAtUtc = endsAtUtc,
            IsActive = isActive,
            CreatedByAdminId = adminUserId
        };
    }

    public void Update(
        string titleEn,
        string titleAr,
        string bodyEn,
        string bodyAr,
        AnnouncementAudience audience,
        AnnouncementSeverity severity,
        DateTime startsAtUtc,
        DateTime? endsAtUtc,
        bool isActive)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(titleEn);
        ArgumentException.ThrowIfNullOrWhiteSpace(titleAr);
        ArgumentException.ThrowIfNullOrWhiteSpace(bodyEn);
        ArgumentException.ThrowIfNullOrWhiteSpace(bodyAr);

        if (endsAtUtc.HasValue && endsAtUtc.Value <= startsAtUtc)
        {
            throw new ArgumentException("EndsAtUtc must be after StartsAtUtc.", nameof(endsAtUtc));
        }

        TitleEn = titleEn.Trim();
        TitleAr = titleAr.Trim();
        BodyEn = bodyEn.Trim();
        BodyAr = bodyAr.Trim();
        Audience = audience;
        Severity = severity;
        StartsAtUtc = startsAtUtc;
        EndsAtUtc = endsAtUtc;
        IsActive = isActive;
    }

    public void NotifyLater() => NotifyWhenStarted = true;

    public void RecordBroadcast(int recipientCount)
    {
        BroadcastRecipientCount += Math.Max(0, recipientCount);
        NotifyWhenStarted = false;
    }

    public void Deactivate() => IsActive = false;

    public void SoftDelete(DateTime utcNow, Guid? deletedByUserId)
    {
        IsActive = false;
        IsDeleted = true;
        DeletedAtUtc = utcNow;
        DeletedByUserId = deletedByUserId;
    }
}

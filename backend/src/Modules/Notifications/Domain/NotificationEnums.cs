namespace Platform.Modules.Notifications.Domain;

/// <summary>
/// Unified notification event types across the entire platform (PART 11 + Dual VIP + Launch Boost).
/// </summary>
public enum NotificationType : byte
{
    NewProjectPublished = 1,
    NewUnitPublished = 2,
    UnitPriceUpdated = 3,
    UnitStatusChanged = 4,
    SpecialOfferPublished = 5,
    NewDeveloperPost = 6,
    VipEarlyAccess = 7,
    PrivateVipInventory = 8,
    SponsoredLaunchBoost = 9,
    NewChatMessage = 10,
    HumanReply = 11,
    LeadAccepted = 12,
    LeadRejected = 13,
    LeadUpdated = 14,
    DealStatusChanged = 15,
    NewActivity = 16,
    NewInvitation = 17,
    CompanyApproval = 18,
    PlatformAnnouncement = 19,
    SupportReply = 20
}

public enum NotificationPriority : byte
{
    Normal = 1,
    High = 2
}

public enum PushPlatform : byte
{
    Ios = 1,
    Android = 2,
    Web = 3
}

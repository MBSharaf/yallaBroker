namespace Platform.Modules.Knowledge.Domain;

/// <summary>Knowledge Center content taxonomy matching PART 7.10 and FR-27.</summary>
public enum KnowledgeCategory : byte
{
    CompanyBrochure = 1,
    ProjectBrochure = 2,
    PriceList = 3,
    PaymentPlan = 4,
    UnitDocument = 5,
    Faq = 6,
    SalesGuideline = 7,
    MarketingMaterial = 8,
    GeneralFile = 9
}

/// <summary>
/// Strict access control mode enforced in both Application LINQ (Layer 1)
/// and SQL Server 2022 Row-Level Security sec.KnowledgeIsolationPolicy (Layer 2).
/// </summary>
public enum KnowledgeVisibilityMode : byte
{
    /// <summary>Visible ONLY to the owning Developer's employees. Never exposed to brokerages or brokerage AI sessions.</summary>
    InternalOnly = 1,
    /// <summary>Visible to the Developer and all approved Brokerages.</summary>
    PublicApprovedBrokerages = 2,
    /// <summary>Visible to the Developer and its DeveloperPrivateVipPartners only.</summary>
    MyVipPartnersOnly = 3,
    /// <summary>Visible to the Developer and Platform VIP Brokerages (IsPlatformVip = 1) only.</summary>
    PlatformVipOnly = 4
}

public enum KnowledgeDocumentStatus : byte
{
    Draft = 1,
    Active = 2,
    Archived = 3
}

public enum WhatsAppLinkEventKind : byte
{
    BroadcastGenerated = 1,
    TeaserLinkOpened = 2
}

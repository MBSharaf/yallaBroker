namespace Platform.Modules.Crm.Domain;

/// <summary>Lead (CIL) review and conversion lifecycle (FR-24).</summary>
public enum LeadStatus : byte
{
    Pending = 1,
    UnderReview = 2,
    Accepted = 3,
    Rejected = 4,
    UpdateRequested = 5,
    Converted = 6,
    Archived = 7
}

/// <summary>Full 11-stage Deal lifecycle (PART 7.8 + DOC-08 + FR-25).</summary>
public enum DealStatus : byte
{
    NewLead = 1,
    UnderReview = 2,
    Accepted = 3,
    Contacted = 4,
    Viewing = 5,
    Negotiation = 6,
    Reserved = 7,
    Contracted = 8,
    Sold = 9,
    Lost = 10,
    Rejected = 11
}

public enum DealDocumentCategory : byte
{
    ReservationForm = 1,
    Contract = 2,
    PaymentReceipt = 3,
    CustomerId = 4,
    Other = 5
}

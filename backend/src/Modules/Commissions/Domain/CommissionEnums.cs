namespace Platform.Modules.Commissions.Domain;

/// <summary>Rule matching scope supporting all PART 7.9 dimensions.</summary>
public enum CommissionRuleScope : byte
{
    GlobalDefault = 1,
    Project = 2,
    BrokerageCompany = 3,
    UnitType = 4,
    SpecificUnit = 5,
    DealValueTier = 6
}

/// <summary>Commission calculation model: Percentage of Deal Value or Fixed Amount (PART 7.9).</summary>
public enum CommissionCalculationType : byte
{
    Percentage = 1,
    FixedAmount = 2
}

/// <summary>Commission record payout &amp; eligibility lifecycle (PART 7.9 + FR-26).</summary>
public enum CommissionStatus : byte
{
    Pending = 1,
    Eligible = 2,
    Approved = 3,
    PartiallyPaid = 4,
    Paid = 5,
    Cancelled = 6
}

/// <summary>Supported offline/bank payout recording methods (Platform takes 0% cut and never processes escrow).</summary>
public enum CommissionPaymentMethod : byte
{
    BankTransfer = 1,
    Cheque = 2,
    Cash = 3,
    WireTransfer = 4,
    Other = 5
}

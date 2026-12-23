using Platform.Modules.Crm.Domain;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.UnitTests;

public sealed class CrmDomainTests
{
    [Fact]
    public void Lead_BrokerCoreFields_ShouldBeEditableOnlyInPendingOrUpdateRequested_AndKeepTimestampImmutable()
    {
        var submittedAt = new DateTime(2026, 12, 21, 10, 15, 30, DateTimeKind.Utc);
        var lead = Lead.Register(
            "CIL-20261221-AABBCC", Guid.CreateVersion7(), "Palm Crest", Guid.CreateVersion7(), "Nile Horizon",
            Guid.CreateVersion7(), "Salma", Guid.CreateVersion7(), "Palm Lagoon", null, null,
            "Ahmed Tarek", "+201012345678", null, 8_000_000m, "EGP", "Referral", submittedAt);

        lead.CanBrokerEditCoreFields().ShouldBeTrue();
        lead.UpdateCoreByBroker("Ahmed Tarek Updated", "+201099998888", "a@test.eg", 8_500_000m, "Portal", submittedAt.AddMinutes(5));
        lead.SubmittedAtUtc.ShouldBe(submittedAt); // Strictly immutable!

        lead.RequestUpdate("Please verify national phone", submittedAt.AddMinutes(10));
        lead.CanBrokerEditCoreFields().ShouldBeTrue();
        lead.UpdateCoreByBroker("Ahmed Tarek Final", "+201077776666", null, 8_500_000m, null, submittedAt.AddMinutes(12));
        lead.Status.ShouldBe(LeadStatus.Pending); // Auto re-submitted

        lead.Accept(submittedAt.AddMinutes(20));
        lead.CanBrokerEditCoreFields().ShouldBeFalse();
        Should.Throw<InvalidOperationException>(() =>
            lead.UpdateCoreByBroker("Hijacked Customer", "+201000000000", null, null, null, submittedAt.AddMinutes(25)));
    }

    [Fact]
    public void LeadAndDealNotes_ShouldBlockBrokerInternalNotes_AndNeverLeakInternalPreview()
    {
        var now = DateTime.UtcNow;
        var lead = Lead.Register(
            "CIL-20261221-112233", Guid.CreateVersion7(), "Dev", Guid.CreateVersion7(), "Brok",
            Guid.CreateVersion7(), "Broker", Guid.CreateVersion7(), "Proj", null, null,
            "Client", "+201011112222", null, null, "EGP", "Direct", now);

        lead.RecordNotePreview("Shared update for broker", isInternal: false, now);
        lead.RecordNotePreview("SECRET MARGIN 12% INTERNAL ONLY", isInternal: true, now.AddMinutes(1));
        lead.LastNotePreview.ShouldBe("Shared update for broker");

        Should.Throw<InvalidOperationException>(() =>
            LeadNote.Create(lead.Id, lead.DeveloperTenantId, lead.BrokerageTenantId, Guid.CreateVersion7(), "Broker", CompanyType.Brokerage, "Sneaky", isInternal: true, now));
        Should.Throw<InvalidOperationException>(() =>
            DealNote.Create(Guid.CreateVersion7(), lead.DeveloperTenantId, lead.BrokerageTenantId, Guid.CreateVersion7(), "Broker", CompanyType.Brokerage, "Sneaky", isInternal: true, now));
    }

    [Fact]
    public void Deal_ShouldRoundMoneyToTwoDecimalsAndStampMilestoneTimestamps()
    {
        var t0 = new DateTime(2026, 12, 21, 12, 0, 0, DateTimeKind.Utc);
        var deal = Deal.Create(
            "DEAL-20261221-FFEEDD", null, null,
            Guid.CreateVersion7(), "Dev", Guid.CreateVersion7(), "Brok", Guid.CreateVersion7(), "Broker",
            Guid.CreateVersion7(), "Proj", Guid.CreateVersion7(), "U-1", "Buyer", "+201000001111",
            7_450_123.456m, "egp", "2.5% disclosed", DealStatus.Negotiation, null, null, t0);

        deal.DealValue.ShouldBe(7_450_123.46m);
        deal.CurrencyCode.ShouldBe("EGP");
        deal.ReservedAtUtc.ShouldBeNull();

        deal.TransitionStatus(DealStatus.Reserved, "Deposit paid", t0.AddHours(1));
        deal.ReservedAtUtc.ShouldBe(t0.AddHours(1));

        deal.TransitionStatus(DealStatus.Contracted, "Signed", t0.AddHours(2));
        deal.ContractedAtUtc.ShouldBe(t0.AddHours(2));

        deal.TransitionStatus(DealStatus.Sold, "Full closing", t0.AddHours(3));
        deal.ClosedAtUtc.ShouldBe(t0.AddHours(3));
    }
}

public sealed class ClientPhoneTests
{
    [Theory]
    [InlineData("01012345678")]
    [InlineData("+20 101 234 5678")]
    [InlineData("00201012345678")]
    [InlineData("+20 (0)10-1234-5678")]
    [InlineData("٠١٠١٢٣٤٥٦٧٨")]
    public void KeyOf_ShouldBeTheSame_ForEveryWayToWriteOneNumber(string phone)
        => ClientPhone.KeyOf(phone).ShouldBe("201012345678");

    [Theory]
    [InlineData("+966 50 123 4567", "966501234567")]
    [InlineData("+971501234567", "971501234567")]
    [InlineData("0225551234", "0225551234")]
    public void KeyOf_ShouldKeepOtherNumbers(string phone, string expected) => ClientPhone.KeyOf(phone).ShouldBe(expected);
}

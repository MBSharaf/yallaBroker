using System.Text;
using Platform.Modules.Knowledge.Application;
using Platform.Modules.Knowledge.Domain;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.UnitTests.Knowledge;

public sealed class KnowledgeAndReportsUnitTests
{
    [Fact]
    public void KnowledgeFileRules_MagicBytes_ShouldAcceptValidFormatsAndRejectSpoofedBinaries()
    {
        var validPdf = "%PDF-1.7\n1 0 obj"u8.ToArray();
        var validPng = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D };
        var validXlsx = new byte[] { 0x50, 0x4B, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00 };
        var validCsv = Encoding.UTF8.GetBytes("UnitCode,Price\nA-101,5500000");

        var spoofedExe = new byte[] { 0x4D, 0x5A, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00 }; // MZ PE header
        var binaryWithNullAsCsv = new byte[] { 0x41, 0x42, 0x00, 0x43, 0x44 };

        KnowledgeFileRules.MatchesMagicBytes(validPdf, "application/pdf").ShouldBeTrue();
        KnowledgeFileRules.MatchesMagicBytes(validPng, "image/png").ShouldBeTrue();
        KnowledgeFileRules.MatchesMagicBytes(validXlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").ShouldBeTrue();
        KnowledgeFileRules.MatchesMagicBytes(validCsv, "text/csv").ShouldBeTrue();

        KnowledgeFileRules.MatchesMagicBytes(spoofedExe, "application/pdf").ShouldBeFalse();
        KnowledgeFileRules.MatchesMagicBytes(spoofedExe, "image/png").ShouldBeFalse();
        KnowledgeFileRules.MatchesMagicBytes(binaryWithNullAsCsv, "text/csv").ShouldBeFalse();
        KnowledgeFileRules.IsSupported("application/x-msdownload").ShouldBeFalse();
    }

    [Fact]
    public void KnowledgeDocument_VersionPromotionAndAiToggle_ShouldTrackCurrentRevisionCleanly()
    {
        var devId = Guid.CreateVersion7();
        var userId = Guid.CreateVersion7();
        var now = DateTime.UtcNow;

        var doc = KnowledgeDocument.Create(
            devId, "Palm Horizon", "Q4 Price List", "Updated pricing for Phase 2",
            KnowledgeCategory.PriceList, null, null, null, null,
            KnowledgeVisibilityMode.MyVipPartnersOnly, KnowledgeDocumentStatus.Draft,
            isAiSourceEnabled: false, "en", "pricing, phase2, pricing", null, null, now);

        doc.Status.ShouldBe(KnowledgeDocumentStatus.Draft);
        doc.PublishedAtUtc.ShouldBeNull();
        doc.TagsCsv.ShouldBe("pricing, phase2");

        var v1 = KnowledgeDocumentVersion.CreatePendingFile(
            devId, doc.Id, 1, "Initial upload", "tenants/dev/knowledge/doc/v1.pdf",
            "prices-v1.pdf", "application/pdf", 1024, userId, "Sara Admin", now);
        v1.IsFileVerified.ShouldBeFalse();

        v1.MarkFileVerified(2048, now.AddMinutes(1));
        doc.PromoteVerifiedVersion(v1, now.AddMinutes(1));
        doc.SetStatus(KnowledgeDocumentStatus.Active, now.AddMinutes(2));
        doc.SetAiSourceEnabled(true, now.AddMinutes(3));

        doc.CurrentVersionNumber.ShouldBe(1);
        doc.CurrentFileName.ShouldBe("prices-v1.pdf");
        doc.CurrentFileSizeBytes.ShouldBe(2048);
        doc.CurrentFileVerified.ShouldBeTrue();
        doc.Status.ShouldBe(KnowledgeDocumentStatus.Active);
        doc.PublishedAtUtc.ShouldNotBeNull();
        doc.IsAiSourceEnabled.ShouldBeTrue();
    }

    [Fact]
    public void EnterpriseReportsService_CsvSafe_ShouldNeutralizeFormulaInjectionAndEscapeCommas()
    {
        EnterpriseReportsService.CsvSafe("=CMD|' /C calc'!A0").ShouldStartWith("'=");
        EnterpriseReportsService.CsvSafe("+1+1").ShouldBe("'+1+1");
        EnterpriseReportsService.CsvSafe("-2+3").ShouldBe("'-2+3");
        EnterpriseReportsService.CsvSafe("@SUM(A1:A5)").ShouldBe("'@SUM(A1:A5)");
        EnterpriseReportsService.CsvSafe("New Cairo, Phase 2").ShouldBe("\"New Cairo, Phase 2\"");
        EnterpriseReportsService.CsvSafe("Palm \"Elite\"").ShouldBe("\"Palm \"\"Elite\"\"\"");
    }
}

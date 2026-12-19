using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Identity.Persistence;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Platform.Modules.Identity.Migrations;

/// <summary>
/// Phase 6 Identity Schema &amp; SQL Server RLS Migration:
/// Creates idn.* tables (Companies, VerificationDocumentRequirements with Egypt GOEIC defaults,
/// CompanyVerificationDocuments, Users, UserDevices, RefreshTokens, LoginActivities, UserActionTokens)
/// and enforces sec.IdentityIsolationPolicy on CompanyVerificationDocuments.
/// </summary>
public partial class IdentitySchemaAndRls : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.EnsureSchema(name: "idn");

        migrationBuilder.CreateTable(
            name: "Companies",
            schema: "idn",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                LegalName = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: false),
                CompanyType = table.Column<byte>(type: "tinyint", nullable: false),
                Status = table.Column<byte>(type: "tinyint", nullable: false),
                CountryCode = table.Column<string>(type: "nvarchar(2)", maxLength: 2, nullable: false),
                CommercialRegisterNo = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                TaxCardNo = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                GoeicRegistryNo = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                OfficialEmail = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                PhoneNumber = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                Address = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                ContactPersonName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                LogoStorageKey = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                IsPlatformVip = table.Column<bool>(type: "bit", nullable: false),
                RejectionReason = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                AllowResubmission = table.Column<bool>(type: "bit", nullable: false),
                SuspensionReason = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                VerifiedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                VerifiedByAdminId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                SuspendedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                SuspendedByAdminId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                UpdatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                DeletedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                DeletedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Companies", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "LoginActivities",
            schema: "idn",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                EmailAttempted = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                ClientPlatform = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                DeviceIdentifier = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: true),
                IpAddress = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                UserAgent = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                Outcome = table.Column<byte>(type: "tinyint", nullable: false),
                OccurredAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_LoginActivities", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "VerificationDocumentRequirements",
            schema: "idn",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                CountryCode = table.Column<string>(type: "nvarchar(2)", maxLength: 2, nullable: false),
                CompanyType = table.Column<byte>(type: "tinyint", nullable: false),
                DocumentCode = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                DisplayNameAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                DisplayNameEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                DescriptionAr = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                DescriptionEn = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                IsRequired = table.Column<bool>(type: "bit", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                AllowedMimeTypes = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                MaxFileSizeBytes = table.Column<long>(type: "bigint", nullable: false),
                CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                UpdatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                DeletedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                DeletedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_VerificationDocumentRequirements", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Users",
            schema: "idn",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                Email = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                NormalizedEmail = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                FullName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                PhoneNumber = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                PasswordHash = table.Column<string>(type: "nvarchar(512)", maxLength: 512, nullable: false),
                CompanyId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                IsPlatformUser = table.Column<bool>(type: "bit", nullable: false),
                IsCompanyOwner = table.Column<bool>(type: "bit", nullable: false),
                PlatformRole = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                EmailConfirmed = table.Column<bool>(type: "bit", nullable: false),
                MfaEnabled = table.Column<bool>(type: "bit", nullable: false),
                MfaSecretProtected = table.Column<string>(type: "nvarchar(512)", maxLength: 512, nullable: true),
                MfaPendingSecretProtected = table.Column<string>(type: "nvarchar(512)", maxLength: 512, nullable: true),
                SecurityStamp = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                FailedLoginCount = table.Column<int>(type: "int", nullable: false),
                LockoutEndUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                Status = table.Column<byte>(type: "tinyint", nullable: false),
                LastLoginAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                UpdatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                DeletedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                DeletedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Users", x => x.Id);
                table.ForeignKey(
                    name: "FK_Users_Companies_CompanyId",
                    column: x => x.CompanyId,
                    principalSchema: "idn",
                    principalTable: "Companies",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "CompanyVerificationDocuments",
            schema: "idn",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                CompanyId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                RequirementId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                DocumentCode = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                OriginalFileName = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                StorageKey = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                ContentType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                FileSizeBytes = table.Column<long>(type: "bigint", nullable: false),
                FileSha256 = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                VerificationStatus = table.Column<byte>(type: "tinyint", nullable: false),
                ReviewNotes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                UpdatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                DeletedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                DeletedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_CompanyVerificationDocuments", x => x.Id);
                table.ForeignKey(
                    name: "FK_CompanyVerificationDocuments_Companies_CompanyId",
                    column: x => x.CompanyId,
                    principalSchema: "idn",
                    principalTable: "Companies",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_CompanyVerificationDocuments_VerificationDocumentRequirements_RequirementId",
                    column: x => x.RequirementId,
                    principalSchema: "idn",
                    principalTable: "VerificationDocumentRequirements",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "UserActionTokens",
            schema: "idn",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                Purpose = table.Column<byte>(type: "tinyint", nullable: false),
                TokenHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                ExpiresAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                ConsumedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_UserActionTokens", x => x.Id);
                table.ForeignKey(
                    name: "FK_UserActionTokens_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "idn",
                    principalTable: "Users",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "UserDevices",
            schema: "idn",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                DeviceIdentifier = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                ClientPlatform = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                DeviceName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                UserAgent = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                LastIpAddress = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                LastSeenAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                IsRevoked = table.Column<bool>(type: "bit", nullable: false),
                RevokedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                UpdatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                DeletedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                DeletedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_UserDevices", x => x.Id);
                table.ForeignKey(
                    name: "FK_UserDevices_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "idn",
                    principalTable: "Users",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "RefreshTokens",
            schema: "idn",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                DeviceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TokenFamilyId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TokenHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                ExpiresAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                RevokedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                RevokedReason = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                ReplacedByTokenId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                CreatedByIp = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_RefreshTokens", x => x.Id);
                table.ForeignKey(
                    name: "FK_RefreshTokens_UserDevices_DeviceId",
                    column: x => x.DeviceId,
                    principalSchema: "idn",
                    principalTable: "UserDevices",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_RefreshTokens_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "idn",
                    principalTable: "Users",
                    principalColumn: "Id");
            });

        var seededAt = new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc);
        const string defaultMimes = "application/pdf,image/jpeg,image/png,image/webp";

        migrationBuilder.InsertData(
            schema: "idn",
            table: "VerificationDocumentRequirements",
            columns:
            [
                "Id", "AllowedMimeTypes", "CompanyType", "CountryCode", "CreatedAtUtc", "CreatedByUserId",
                "DeletedAtUtc", "DeletedByUserId", "DescriptionAr", "DescriptionEn", "DisplayNameAr", "DisplayNameEn",
                "DisplayOrder", "DocumentCode", "IsActive", "IsDeleted", "IsRequired", "MaxFileSizeBytes",
                "UpdatedAtUtc", "UpdatedByUserId"
            ],
            values: new object[,]
            {
                {
                    IdentitySeedIds.EgDevCommercialRegister, defaultMimes, (byte)1, "EG", seededAt, null, null, null,
                    "صورة واضحة وحديثة من السجل التجاري لشركة التطوير العقاري.",
                    "Recent valid Commercial Register extract for the developer company.",
                    "السجل التجاري الحديث", "Commercial Register", 1, "COMMERCIAL_REGISTER", true, false, true, 10485760L, null, null
                },
                {
                    IdentitySeedIds.EgDevTaxCard, defaultMimes, (byte)1, "EG", seededAt, null, null, null,
                    "صورة سارية من البطاقة الضريبية للشركة.",
                    "Valid corporate Tax Card.",
                    "البطاقة الضريبية", "Tax Card", 2, "TAX_CARD", true, false, true, 10485760L, null, null
                },
                {
                    IdentitySeedIds.EgDevSignatoryId, defaultMimes, (byte)1, "EG", seededAt, null, null, null,
                    "إثبات هوية الشخص المفوض بإدارة حساب الشركة على المنصة.",
                    "Government ID of the company authorized signatory.",
                    "بطاقة الرقم القومي للمفوض بالتوقيع", "Authorized Signatory National ID", 3, "AUTHORIZED_SIGNATORY_ID", true, false, true, 10485760L, null, null
                },
                {
                    IdentitySeedIds.EgBrokCommercialRegister, defaultMimes, (byte)2, "EG", seededAt, null, null, null,
                    "صورة واضحة وحديثة من السجل التجاري لشركة التسويق العقاري.",
                    "Recent valid Commercial Register extract for the brokerage company.",
                    "السجل التجاري الحديث", "Commercial Register", 1, "COMMERCIAL_REGISTER", true, false, true, 10485760L, null, null
                },
                {
                    IdentitySeedIds.EgBrokTaxCard, defaultMimes, (byte)2, "EG", seededAt, null, null, null,
                    "صورة سارية من البطاقة الضريبية لشركة التسويق.",
                    "Valid brokerage corporate Tax Card.",
                    "البطاقة الضريبية", "Tax Card", 2, "TAX_CARD", true, false, true, 10485760L, null, null
                },
                {
                    IdentitySeedIds.EgBrokGoeicCert, defaultMimes, (byte)2, "EG", seededAt, null, null, null,
                    "شهادة القيد بالهيئة العامة للرقابة على الصادرات والواردات وفق القانون 21 لسنة 2022 (قابلة للتخصيص كإلزامي أو اختياري من إدارة المنصة).",
                    "GOEIC brokerage registry certificate under Egyptian Law 21/2022 (configurable required/optional by Platform Admin).",
                    "شهادة القيد بسجل الوسطاء العقاريين (GOEIC)", "GOEIC Real Estate Brokers Registry Certificate", 3, "GOEIC_REGISTRY_CERT", true, false, true, 10485760L, null, null
                },
                {
                    IdentitySeedIds.EgBrokSignatoryId, defaultMimes, (byte)2, "EG", seededAt, null, null, null,
                    "إثبات هوية الشخص المفوض بإدارة حساب شركة التسويق على المنصة.",
                    "Government ID of the brokerage authorized signatory.",
                    "بطاقة الرقم القومي للمفوض بالتوقيع", "Authorized Signatory National ID", 4, "AUTHORIZED_SIGNATORY_ID", true, false, true, 10485760L, null, null
                }
            });

        migrationBuilder.CreateIndex(
            name: "IX_Companies_Type_Status_IsVip",
            schema: "idn",
            table: "Companies",
            columns: ["CompanyType", "Status", "IsPlatformVip"]);

        migrationBuilder.CreateIndex(
            name: "UQ_Companies_CommercialReg_Country",
            schema: "idn",
            table: "Companies",
            columns: ["CommercialRegisterNo", "CountryCode"],
            unique: true,
            filter: "[IsDeleted] = 0");

        migrationBuilder.CreateIndex(
            name: "IX_CompanyVerificationDocs_Tenant_Company_Code",
            schema: "idn",
            table: "CompanyVerificationDocuments",
            columns: ["TenantId", "CompanyId", "DocumentCode"]);

        migrationBuilder.CreateIndex(
            name: "IX_CompanyVerificationDocuments_CompanyId",
            schema: "idn",
            table: "CompanyVerificationDocuments",
            column: "CompanyId");

        migrationBuilder.CreateIndex(
            name: "IX_CompanyVerificationDocuments_RequirementId",
            schema: "idn",
            table: "CompanyVerificationDocuments",
            column: "RequirementId");

        migrationBuilder.CreateIndex(
            name: "IX_LoginActivities_TenantId_OccurredAtUtc",
            schema: "idn",
            table: "LoginActivities",
            columns: ["TenantId", "OccurredAtUtc"]);

        migrationBuilder.CreateIndex(
            name: "IX_LoginActivities_UserId_OccurredAtUtc",
            schema: "idn",
            table: "LoginActivities",
            columns: ["UserId", "OccurredAtUtc"]);

        migrationBuilder.CreateIndex(
            name: "IX_RefreshTokens_DeviceId",
            schema: "idn",
            table: "RefreshTokens",
            column: "DeviceId");

        migrationBuilder.CreateIndex(
            name: "IX_RefreshTokens_UserId_FamilyId",
            schema: "idn",
            table: "RefreshTokens",
            columns: ["UserId", "TokenFamilyId"]);

        migrationBuilder.CreateIndex(
            name: "UQ_RefreshTokens_TokenHash",
            schema: "idn",
            table: "RefreshTokens",
            column: "TokenHash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_UserActionTokens_UserId",
            schema: "idn",
            table: "UserActionTokens",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "UQ_UserActionTokens_TokenHash",
            schema: "idn",
            table: "UserActionTokens",
            column: "TokenHash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_UserDevices_TenantId_UserId",
            schema: "idn",
            table: "UserDevices",
            columns: ["TenantId", "UserId"]);

        migrationBuilder.CreateIndex(
            name: "UQ_UserDevices_UserId_DeviceIdentifier",
            schema: "idn",
            table: "UserDevices",
            columns: ["UserId", "DeviceIdentifier"],
            unique: true,
            filter: "[IsDeleted] = 0");

        migrationBuilder.CreateIndex(
            name: "IX_Users_CompanyId_Status",
            schema: "idn",
            table: "Users",
            columns: ["CompanyId", "Status"]);

        migrationBuilder.CreateIndex(
            name: "UQ_Users_NormalizedEmail",
            schema: "idn",
            table: "Users",
            column: "NormalizedEmail",
            unique: true,
            filter: "[IsDeleted] = 0");

        migrationBuilder.CreateIndex(
            name: "UQ_VerificationDocReq_Country_Type_Code",
            schema: "idn",
            table: "VerificationDocumentRequirements",
            columns: ["CountryCode", "CompanyType", "DocumentCode"],
            unique: true,
            filter: "[IsDeleted] = 0");

        foreach (var batch in IdentitySqlServerRlsScripts.IdentitySecurityBatches)
        {
            migrationBuilder.Sql(batch);
        }
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        foreach (var batch in IdentitySqlServerRlsScripts.DropIdentitySecurityBatches)
        {
            migrationBuilder.Sql(batch);
        }

        migrationBuilder.DropTable(name: "CompanyVerificationDocuments", schema: "idn");
        migrationBuilder.DropTable(name: "LoginActivities", schema: "idn");
        migrationBuilder.DropTable(name: "RefreshTokens", schema: "idn");
        migrationBuilder.DropTable(name: "UserActionTokens", schema: "idn");
        migrationBuilder.DropTable(name: "VerificationDocumentRequirements", schema: "idn");
        migrationBuilder.DropTable(name: "UserDevices", schema: "idn");
        migrationBuilder.DropTable(name: "Users", schema: "idn");
        migrationBuilder.DropTable(name: "Companies", schema: "idn");
    }
}

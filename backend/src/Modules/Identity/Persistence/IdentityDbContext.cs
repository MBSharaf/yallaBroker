using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Identity.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Identity.Persistence;

public static class IdentitySeedIds
{
    public static readonly Guid EgDevCommercialRegister = new("01940000-0001-7000-8000-000000000001");
    public static readonly Guid EgDevTaxCard = new("01940000-0001-7000-8000-000000000002");
    public static readonly Guid EgDevSignatoryId = new("01940000-0001-7000-8000-000000000003");
    public static readonly Guid EgBrokCommercialRegister = new("01940000-0001-7000-8000-000000000004");
    public static readonly Guid EgBrokTaxCard = new("01940000-0001-7000-8000-000000000005");
    public static readonly Guid EgBrokGoeicCert = new("01940000-0001-7000-8000-000000000006");
    public static readonly Guid EgBrokSignatoryId = new("01940000-0001-7000-8000-000000000007");
}

public sealed class IdentityDbContext(
    DbContextOptions<IdentityDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    /// <summary>One row for each device of a user.</summary>
    internal const string UserDeviceIndex = "UQ_UserDevices_UserId_DeviceIdentifier";

    public DbSet<Company> Companies => Set<Company>();
    public DbSet<VerificationDocumentRequirement> VerificationDocumentRequirements => Set<VerificationDocumentRequirement>();
    public DbSet<CompanyVerificationDocument> CompanyVerificationDocuments => Set<CompanyVerificationDocument>();
    public DbSet<User> Users => Set<User>();
    public DbSet<UserDevice> UserDevices => Set<UserDevice>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<LoginActivity> LoginActivities => Set<LoginActivity>();
    public DbSet<UserActionToken> UserActionTokens => Set<UserActionToken>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        var isSqlServer = Database.IsSqlServer();
        var schema = isSqlServer ? "idn" : null;
        var dtType = isSqlServer ? "datetime2(3)" : "TEXT";

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);

        ConfigureCompanies(modelBuilder, schema, isSqlServer, dtType);
        ConfigureVerificationDocumentRequirements(modelBuilder, schema, isSqlServer, dtType);
        ConfigureCompanyVerificationDocuments(modelBuilder, schema, isSqlServer, dtType);
        ConfigureUsers(modelBuilder, schema, isSqlServer, dtType);
        ConfigureUserDevices(modelBuilder, schema, isSqlServer, dtType);
        ConfigureRefreshTokens(modelBuilder, schema, dtType);
        ConfigureLoginActivities(modelBuilder, schema, dtType);
        ConfigureUserActionTokens(modelBuilder, schema, dtType);

        ApplyGlobalFilters(modelBuilder);
    }

    private static void ConfigureCompanies(ModelBuilder modelBuilder, string? schema, bool isSqlServer, string dtType)
    {
        modelBuilder.Entity<Company>(entity =>
        {
            entity.ToTable("Companies", schema);
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Name).HasMaxLength(200).IsRequired();
            entity.Property(x => x.LegalName).HasMaxLength(250).IsRequired();
            entity.Property(x => x.CountryCode).HasMaxLength(2).IsRequired();
            entity.Property(x => x.CommercialRegisterNo).HasMaxLength(100).IsRequired();
            entity.Property(x => x.TaxCardNo).HasMaxLength(100).IsRequired();
            entity.Property(x => x.GoeicRegistryNo).HasMaxLength(100);
            entity.Property(x => x.OfficialEmail).HasMaxLength(256).IsRequired();
            entity.Property(x => x.PhoneNumber).HasMaxLength(50).IsRequired();
            entity.Property(x => x.Address).HasMaxLength(500).IsRequired();
            entity.Property(x => x.ContactPersonName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.LogoStorageKey).HasMaxLength(500);
            entity.Property(x => x.RejectionReason).HasMaxLength(1000);
            entity.Property(x => x.SuspensionReason).HasMaxLength(1000);

            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.VerifiedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.SuspendedAtUtc).HasColumnType(dtType);

            if (isSqlServer)
            {
                entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            }
            else
            {
                entity.Property(x => x.RowVersion).IsConcurrencyToken();
            }

            var crIndex = entity.HasIndex(x => new { x.CommercialRegisterNo, x.CountryCode })
                .IsUnique()
                .HasDatabaseName("UQ_Companies_CommercialReg_Country");
            crIndex.HasFilter(isSqlServer ? "[IsDeleted] = 0" : "\"IsDeleted\" = 0");

            entity.HasIndex(x => new { x.CompanyType, x.Status, x.IsPlatformVip })
                .HasDatabaseName("IX_Companies_Type_Status_IsVip");
        });
    }

    private static void ConfigureVerificationDocumentRequirements(ModelBuilder modelBuilder, string? schema, bool isSqlServer, string dtType)
    {
        modelBuilder.Entity<VerificationDocumentRequirement>(entity =>
        {
            entity.ToTable("VerificationDocumentRequirements", schema);
            entity.HasKey(x => x.Id);

            entity.Property(x => x.CountryCode).HasMaxLength(2).IsRequired();
            entity.Property(x => x.DocumentCode).HasMaxLength(60).IsRequired();
            entity.Property(x => x.DisplayNameAr).HasMaxLength(200).IsRequired();
            entity.Property(x => x.DisplayNameEn).HasMaxLength(200).IsRequired();
            entity.Property(x => x.DescriptionAr).HasMaxLength(500).IsRequired();
            entity.Property(x => x.DescriptionEn).HasMaxLength(500).IsRequired();
            entity.Property(x => x.AllowedMimeTypes).HasMaxLength(300).IsRequired();

            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dtType);

            var uq = entity.HasIndex(x => new { x.CountryCode, x.CompanyType, x.DocumentCode })
                .IsUnique()
                .HasDatabaseName("UQ_VerificationDocReq_Country_Type_Code");
            uq.HasFilter(isSqlServer ? "[IsDeleted] = 0" : "\"IsDeleted\" = 0");

            var seededAt = new DateTime(2026, 12, 19, 0, 0, 0, DateTimeKind.Utc);
            const string defaultMimes = "application/pdf,image/jpeg,image/png,image/webp";

            entity.HasData(
                new
                {
                    Id = IdentitySeedIds.EgDevCommercialRegister,
                    CountryCode = "EG",
                    CompanyType = CompanyType.Developer,
                    DocumentCode = "COMMERCIAL_REGISTER",
                    DisplayNameAr = "السجل التجاري الحديث",
                    DisplayNameEn = "Commercial Register",
                    DescriptionAr = "صورة واضحة وحديثة من السجل التجاري لشركة التطوير العقاري.",
                    DescriptionEn = "Recent valid Commercial Register extract for the developer company.",
                    IsRequired = true,
                    IsActive = true,
                    DisplayOrder = 1,
                    AllowedMimeTypes = defaultMimes,
                    MaxFileSizeBytes = 10_485_760L,
                    CreatedAtUtc = seededAt,
                    IsDeleted = false
                },
                new
                {
                    Id = IdentitySeedIds.EgDevTaxCard,
                    CountryCode = "EG",
                    CompanyType = CompanyType.Developer,
                    DocumentCode = "TAX_CARD",
                    DisplayNameAr = "البطاقة الضريبية",
                    DisplayNameEn = "Tax Card",
                    DescriptionAr = "صورة سارية من البطاقة الضريبية للشركة.",
                    DescriptionEn = "Valid corporate Tax Card.",
                    IsRequired = true,
                    IsActive = true,
                    DisplayOrder = 2,
                    AllowedMimeTypes = defaultMimes,
                    MaxFileSizeBytes = 10_485_760L,
                    CreatedAtUtc = seededAt,
                    IsDeleted = false
                },
                new
                {
                    Id = IdentitySeedIds.EgDevSignatoryId,
                    CountryCode = "EG",
                    CompanyType = CompanyType.Developer,
                    DocumentCode = "AUTHORIZED_SIGNATORY_ID",
                    DisplayNameAr = "بطاقة الرقم القومي للمفوض بالتوقيع",
                    DisplayNameEn = "Authorized Signatory National ID",
                    DescriptionAr = "إثبات هوية الشخص المفوض بإدارة حساب الشركة على المنصة.",
                    DescriptionEn = "Government ID of the company authorized signatory.",
                    IsRequired = true,
                    IsActive = true,
                    DisplayOrder = 3,
                    AllowedMimeTypes = defaultMimes,
                    MaxFileSizeBytes = 10_485_760L,
                    CreatedAtUtc = seededAt,
                    IsDeleted = false
                },
                new
                {
                    Id = IdentitySeedIds.EgBrokCommercialRegister,
                    CountryCode = "EG",
                    CompanyType = CompanyType.Brokerage,
                    DocumentCode = "COMMERCIAL_REGISTER",
                    DisplayNameAr = "السجل التجاري الحديث",
                    DisplayNameEn = "Commercial Register",
                    DescriptionAr = "صورة واضحة وحديثة من السجل التجاري لشركة التسويق العقاري.",
                    DescriptionEn = "Recent valid Commercial Register extract for the brokerage company.",
                    IsRequired = true,
                    IsActive = true,
                    DisplayOrder = 1,
                    AllowedMimeTypes = defaultMimes,
                    MaxFileSizeBytes = 10_485_760L,
                    CreatedAtUtc = seededAt,
                    IsDeleted = false
                },
                new
                {
                    Id = IdentitySeedIds.EgBrokTaxCard,
                    CountryCode = "EG",
                    CompanyType = CompanyType.Brokerage,
                    DocumentCode = "TAX_CARD",
                    DisplayNameAr = "البطاقة الضريبية",
                    DisplayNameEn = "Tax Card",
                    DescriptionAr = "صورة سارية من البطاقة الضريبية لشركة التسويق.",
                    DescriptionEn = "Valid brokerage corporate Tax Card.",
                    IsRequired = true,
                    IsActive = true,
                    DisplayOrder = 2,
                    AllowedMimeTypes = defaultMimes,
                    MaxFileSizeBytes = 10_485_760L,
                    CreatedAtUtc = seededAt,
                    IsDeleted = false
                },
                new
                {
                    Id = IdentitySeedIds.EgBrokGoeicCert,
                    CountryCode = "EG",
                    CompanyType = CompanyType.Brokerage,
                    DocumentCode = "GOEIC_REGISTRY_CERT",
                    DisplayNameAr = "شهادة القيد بسجل الوسطاء العقاريين (GOEIC)",
                    DisplayNameEn = "GOEIC Real Estate Brokers Registry Certificate",
                    DescriptionAr = "شهادة القيد بالهيئة العامة للرقابة على الصادرات والواردات وفق القانون 21 لسنة 2022 (قابلة للتخصيص كإلزامي أو اختياري من إدارة المنصة).",
                    DescriptionEn = "GOEIC brokerage registry certificate under Egyptian Law 21/2022 (configurable required/optional by Platform Admin).",
                    IsRequired = true,
                    IsActive = true,
                    DisplayOrder = 3,
                    AllowedMimeTypes = defaultMimes,
                    MaxFileSizeBytes = 10_485_760L,
                    CreatedAtUtc = seededAt,
                    IsDeleted = false
                },
                new
                {
                    Id = IdentitySeedIds.EgBrokSignatoryId,
                    CountryCode = "EG",
                    CompanyType = CompanyType.Brokerage,
                    DocumentCode = "AUTHORIZED_SIGNATORY_ID",
                    DisplayNameAr = "بطاقة الرقم القومي للمفوض بالتوقيع",
                    DisplayNameEn = "Authorized Signatory National ID",
                    DescriptionAr = "إثبات هوية الشخص المفوض بإدارة حساب شركة التسويق على المنصة.",
                    DescriptionEn = "Government ID of the brokerage authorized signatory.",
                    IsRequired = true,
                    IsActive = true,
                    DisplayOrder = 4,
                    AllowedMimeTypes = defaultMimes,
                    MaxFileSizeBytes = 10_485_760L,
                    CreatedAtUtc = seededAt,
                    IsDeleted = false
                });
        });
    }

    private static void ConfigureCompanyVerificationDocuments(ModelBuilder modelBuilder, string? schema, bool isSqlServer, string dtType)
    {
        modelBuilder.Entity<CompanyVerificationDocument>(entity =>
        {
            entity.ToTable("CompanyVerificationDocuments", schema);
            entity.HasKey(x => x.Id);

            entity.Property(x => x.DocumentCode).HasMaxLength(60).IsRequired();
            entity.Property(x => x.OriginalFileName).HasMaxLength(255).IsRequired();
            entity.Property(x => x.StorageKey).HasMaxLength(500).IsRequired();
            entity.Property(x => x.ContentType).HasMaxLength(100).IsRequired();
            entity.Property(x => x.FileSha256).HasMaxLength(64);
            entity.Property(x => x.ReviewNotes).HasMaxLength(500);

            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dtType);

            entity.HasOne(x => x.Company)
                .WithMany(c => c.VerificationDocuments)
                .HasForeignKey(x => x.CompanyId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasOne(x => x.Requirement)
                .WithMany()
                .HasForeignKey(x => x.RequirementId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasIndex(x => new { x.TenantId, x.CompanyId, x.DocumentCode })
                .HasDatabaseName("IX_CompanyVerificationDocs_Tenant_Company_Code");
        });
    }

    private static void ConfigureUsers(ModelBuilder modelBuilder, string? schema, bool isSqlServer, string dtType)
    {
        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("Users", schema);
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Email).HasMaxLength(256).IsRequired();
            entity.Property(x => x.NormalizedEmail).HasMaxLength(256).IsRequired();
            entity.Property(x => x.FullName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.PhoneNumber).HasMaxLength(50);
            entity.Property(x => x.PasswordHash).HasMaxLength(512).IsRequired();
            entity.Property(x => x.PlatformRole).HasMaxLength(80);
            entity.Property(x => x.MfaSecretProtected).HasMaxLength(512);
            entity.Property(x => x.MfaPendingSecretProtected).HasMaxLength(512);
            entity.Property(x => x.SecurityStamp).HasMaxLength(64).IsRequired();

            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.LockoutEndUtc).HasColumnType(dtType);
            entity.Property(x => x.LastLoginAtUtc).HasColumnType(dtType);

            if (isSqlServer)
            {
                entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            }
            else
            {
                entity.Property(x => x.RowVersion).IsConcurrencyToken();
            }

            entity.HasOne(x => x.Company)
                .WithMany()
                .HasForeignKey(x => x.CompanyId)
                .OnDelete(DeleteBehavior.NoAction);

            var emailIndex = entity.HasIndex(x => x.NormalizedEmail)
                .IsUnique()
                .HasDatabaseName("UQ_Users_NormalizedEmail");
            emailIndex.HasFilter(isSqlServer ? "[IsDeleted] = 0" : "\"IsDeleted\" = 0");

            entity.HasIndex(x => new { x.CompanyId, x.Status })
                .HasDatabaseName("IX_Users_CompanyId_Status");
        });
    }

    private static void ConfigureUserDevices(ModelBuilder modelBuilder, string? schema, bool isSqlServer, string dtType)
    {
        modelBuilder.Entity<UserDevice>(entity =>
        {
            entity.ToTable("UserDevices", schema);
            entity.HasKey(x => x.Id);

            entity.Property(x => x.DeviceIdentifier).HasMaxLength(128).IsRequired();
            entity.Property(x => x.ClientPlatform).HasMaxLength(32).IsRequired();
            entity.Property(x => x.DeviceName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.UserAgent).HasMaxLength(500);
            entity.Property(x => x.LastIpAddress).HasMaxLength(64);

            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.LastSeenAtUtc).HasColumnType(dtType);
            entity.Property(x => x.RevokedAtUtc).HasColumnType(dtType);

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.NoAction);

            var uq = entity.HasIndex(x => new { x.UserId, x.DeviceIdentifier })
                .IsUnique()
                .HasDatabaseName(UserDeviceIndex);
            uq.HasFilter(isSqlServer ? "[IsDeleted] = 0" : "\"IsDeleted\" = 0");

            entity.HasIndex(x => new { x.TenantId, x.UserId })
                .HasDatabaseName("IX_UserDevices_TenantId_UserId");
        });
    }

    private static void ConfigureRefreshTokens(ModelBuilder modelBuilder, string? schema, string dtType)
    {
        modelBuilder.Entity<RefreshToken>(entity =>
        {
            entity.ToTable("RefreshTokens", schema);
            entity.HasKey(x => x.Id);

            entity.Property(x => x.TokenHash).HasMaxLength(64).IsRequired();
            entity.Property(x => x.RevokedReason).HasMaxLength(120);
            entity.Property(x => x.CreatedByIp).HasMaxLength(64);

            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.ExpiresAtUtc).HasColumnType(dtType);
            entity.Property(x => x.RevokedAtUtc).HasColumnType(dtType);

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasOne(x => x.Device)
                .WithMany()
                .HasForeignKey(x => x.DeviceId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasIndex(x => x.TokenHash)
                .IsUnique()
                .HasDatabaseName("UQ_RefreshTokens_TokenHash");

            entity.HasIndex(x => new { x.UserId, x.TokenFamilyId })
                .HasDatabaseName("IX_RefreshTokens_UserId_FamilyId");
        });
    }

    private static void ConfigureLoginActivities(ModelBuilder modelBuilder, string? schema, string dtType)
    {
        modelBuilder.Entity<LoginActivity>(entity =>
        {
            entity.ToTable("LoginActivities", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).ValueGeneratedOnAdd();

            entity.Property(x => x.EmailAttempted).HasMaxLength(256).IsRequired();
            entity.Property(x => x.ClientPlatform).HasMaxLength(32).IsRequired();
            entity.Property(x => x.DeviceIdentifier).HasMaxLength(128);
            entity.Property(x => x.IpAddress).HasMaxLength(64);
            entity.Property(x => x.UserAgent).HasMaxLength(500);
            entity.Property(x => x.OccurredAtUtc).HasColumnType(dtType);

            entity.HasIndex(x => new { x.UserId, x.OccurredAtUtc })
                .HasDatabaseName("IX_LoginActivities_UserId_OccurredAtUtc");
            entity.HasIndex(x => new { x.TenantId, x.OccurredAtUtc })
                .HasDatabaseName("IX_LoginActivities_TenantId_OccurredAtUtc");
        });
    }

    private static void ConfigureUserActionTokens(ModelBuilder modelBuilder, string? schema, string dtType)
    {
        modelBuilder.Entity<UserActionToken>(entity =>
        {
            entity.ToTable("UserActionTokens", schema);
            entity.HasKey(x => x.Id);

            entity.Property(x => x.TokenHash).HasMaxLength(64).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.ExpiresAtUtc).HasColumnType(dtType);
            entity.Property(x => x.ConsumedAtUtc).HasColumnType(dtType);

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasIndex(x => x.TokenHash)
                .IsUnique()
                .HasDatabaseName("UQ_UserActionTokens_TokenHash");
        });
    }
}

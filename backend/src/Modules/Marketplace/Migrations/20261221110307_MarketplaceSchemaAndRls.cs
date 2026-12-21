using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Marketplace.Persistence;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Platform.Modules.Marketplace.Migrations
{
    /// <inheritdoc />
    public partial class MarketplaceSchemaAndRls : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "mkt");

            migrationBuilder.CreateTable(
                name: "Communities",
                schema: "mkt",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Slug = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    NameAr = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    DescriptionEn = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    DescriptionAr = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    CoverImageUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    PostingRules = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    IsArchived = table.Column<bool>(type: "bit", nullable: false),
                    DisplayOrder = table.Column<int>(type: "int", nullable: false),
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
                    table.PrimaryKey("PK_Communities", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SavedItems",
                schema: "mkt",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TargetKind = table.Column<byte>(type: "tinyint", nullable: false),
                    TargetId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SavedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SavedItems", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SponsoredCampaigns",
                schema: "mkt",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeveloperTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TargetType = table.Column<byte>(type: "tinyint", nullable: false),
                    TargetId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PinnedPostId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    TargetCommunityId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    BadgeLabelEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    BadgeLabelAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    StartsAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    EndsAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    CreatedByAdminId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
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
                    table.PrimaryKey("PK_SponsoredCampaigns", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "CommunityPosts",
                schema: "mkt",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CommunityId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PostId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeveloperTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    IsPinned = table.Column<bool>(type: "bit", nullable: false),
                    PinnedUntilUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    AssignedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    AssignedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CommunityPosts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CommunityPosts_Communities_CommunityId",
                        column: x => x.CommunityId,
                        principalSchema: "mkt",
                        principalTable: "Communities",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SponsoredCampaignDailyStats",
                schema: "mkt",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CampaignId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StatDateUtc = table.Column<DateOnly>(type: "date", nullable: false),
                    Impressions = table.Column<long>(type: "bigint", nullable: false),
                    Clicks = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SponsoredCampaignDailyStats", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SponsoredCampaignDailyStats_SponsoredCampaigns_CampaignId",
                        column: x => x.CampaignId,
                        principalSchema: "mkt",
                        principalTable: "SponsoredCampaigns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.InsertData(
                schema: "mkt",
                table: "Communities",
                columns: new[] { "Id", "CoverImageUrl", "CreatedAtUtc", "CreatedByUserId", "DeletedAtUtc", "DeletedByUserId", "DescriptionAr", "DescriptionEn", "DisplayOrder", "IsActive", "IsArchived", "IsDeleted", "NameAr", "NameEn", "PostingRules", "Slug", "UpdatedAtUtc", "UpdatedByUserId" },
                values: new object[,]
                {
                    { new Guid("30000000-0000-4000-8000-000000000001"), null, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null, null, null, "إطلاقات سكنية وإدارية وتجارية في العاصمة الإدارية الجديدة.", "Residential, administrative and commercial launches in the New Administrative Capital.", 1, true, false, false, "العاصمة الإدارية الجديدة", "New Capital", null, "new-capital", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null },
                    { new Guid("30000000-0000-4000-8000-000000000002"), null, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null, null, null, "مشروعات التجمع الخامس ومدينة المستقبل والمربع الذهبي.", "Fifth Settlement, Mostakbal City and Golden Square developments.", 2, true, false, false, "القاهرة الجديدة", "New Cairo", null, "new-cairo", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null },
                    { new Guid("30000000-0000-4000-8000-000000000003"), null, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null, null, null, "رأس الحكمة وسيدي عبد الرحمن ومشروعات الساحل الشمالي.", "Ras El Hekma, Sidi Abdel Rahman and coastal vacation communities.", 3, true, false, false, "الساحل الشمالي", "North Coast", null, "north-coast", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null },
                    { new Guid("30000000-0000-4000-8000-000000000004"), null, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null, null, null, "زايد الجديدة و6 أكتوبر ومجمعات غرب القاهرة.", "New Zayed, 6th of October and West Cairo residential compounds.", 4, true, false, false, "الشيخ زايد وأكتوبر", "Sheikh Zayed & October", null, "west-cairo", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null },
                    { new Guid("30000000-0000-4000-8000-000000000005"), null, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null, null, null, "المولات والمكاتب والعيادات والعقارات التجارية.", "Malls, offices, clinics and high-yield commercial real estate.", 5, true, false, false, "التجاري والإداري", "Commercial & Admin", null, "commercial-admin", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null },
                    { new Guid("30000000-0000-4000-8000-000000000006"), null, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null, null, null, "الفيلات الفاخرة والعين السخنة والبحر الأحمر والوحدات المميزة.", "Signature villas, Red Sea, Ain Sokhna and prime branded residences.", 6, true, false, false, "العقارات الفاخرة والساحلية", "Luxury & Coastal", null, "luxury-coastal", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), null }
                });

            migrationBuilder.CreateIndex(
                name: "IX_Communities_Active_Order",
                schema: "mkt",
                table: "Communities",
                columns: new[] { "IsActive", "IsArchived", "DisplayOrder" });

            migrationBuilder.CreateIndex(
                name: "UQ_Communities_Slug",
                schema: "mkt",
                table: "Communities",
                column: "Slug",
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_CommunityPosts_Feed",
                schema: "mkt",
                table: "CommunityPosts",
                columns: new[] { "CommunityId", "IsPinned", "AssignedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_CommunityPosts_PostId",
                schema: "mkt",
                table: "CommunityPosts",
                column: "PostId");

            migrationBuilder.CreateIndex(
                name: "UQ_CommunityPosts_Community_Post",
                schema: "mkt",
                table: "CommunityPosts",
                columns: new[] { "CommunityId", "PostId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SavedItems_Tenant_User_SavedAt",
                schema: "mkt",
                table: "SavedItems",
                columns: new[] { "TenantId", "UserId", "SavedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "UQ_SavedItems_Tenant_User_Target",
                schema: "mkt",
                table: "SavedItems",
                columns: new[] { "TenantId", "UserId", "TargetKind", "TargetId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_SponsoredStats_Campaign_Date",
                schema: "mkt",
                table: "SponsoredCampaignDailyStats",
                columns: new[] { "CampaignId", "StatDateUtc" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SponsoredCampaigns_Community",
                schema: "mkt",
                table: "SponsoredCampaigns",
                columns: new[] { "TargetCommunityId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_SponsoredCampaigns_Window",
                schema: "mkt",
                table: "SponsoredCampaigns",
                columns: new[] { "Status", "StartsAtUtc", "EndsAtUtc" });

            foreach (var batch in MarketplaceRlsScripts.Up)
            {
                migrationBuilder.Sql(batch);
            }
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var batch in MarketplaceRlsScripts.Down)
            {
                migrationBuilder.Sql(batch);
            }

            migrationBuilder.DropTable(
                name: "CommunityPosts",
                schema: "mkt");

            migrationBuilder.DropTable(
                name: "SavedItems",
                schema: "mkt");

            migrationBuilder.DropTable(
                name: "SponsoredCampaignDailyStats",
                schema: "mkt");

            migrationBuilder.DropTable(
                name: "Communities",
                schema: "mkt");

            migrationBuilder.DropTable(
                name: "SponsoredCampaigns",
                schema: "mkt");
        }
    }
}

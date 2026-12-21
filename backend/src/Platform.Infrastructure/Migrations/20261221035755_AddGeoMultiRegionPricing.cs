using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Platform.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddGeoMultiRegionPricing : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SubscriptionPlans",
                schema: "adm",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Code = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Audience = table.Column<byte>(type: "tinyint", nullable: false),
                    DisplayNameEn = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    DisplayNameAr = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    StartsAt = table.Column<bool>(type: "bit", nullable: false),
                    IsHighlighted = table.Column<bool>(type: "bit", nullable: false),
                    DisplayOrder = table.Column<int>(type: "int", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SubscriptionPlans", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "PlanPrices",
                schema: "adm",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CountryCode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    Currency = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    RegularAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlanPrices", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PlanPrices_SubscriptionPlans_PlanId",
                        column: x => x.PlanId,
                        principalSchema: "adm",
                        principalTable: "SubscriptionPlans",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.InsertData(
                schema: "adm",
                table: "SubscriptionPlans",
                columns: new[] { "Id", "Audience", "Code", "CreatedAtUtc", "DisplayNameAr", "DisplayNameEn", "DisplayOrder", "IsActive", "IsHighlighted", "StartsAt", "UpdatedAtUtc" },
                values: new object[,]
                {
                    { new Guid("10000000-0000-4000-8000-000000000001"), (byte)1, "starter", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "بداية", "Starter", 1, true, false, false, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("10000000-0000-4000-8000-000000000002"), (byte)1, "growth", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "نمو", "Growth", 2, true, true, false, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("10000000-0000-4000-8000-000000000003"), (byte)1, "enterprise", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "كبار المطورين", "Enterprise", 3, true, false, true, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("10000000-0000-4000-8000-000000000004"), (byte)2, "free", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "مجانية", "Free", 1, true, false, false, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("10000000-0000-4000-8000-000000000005"), (byte)2, "pro", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "برو", "Pro", 2, true, false, false, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("10000000-0000-4000-8000-000000000006"), (byte)2, "business", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "بيزنس", "Business", 3, true, false, false, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("10000000-0000-4000-8000-000000000007"), (byte)2, "vip", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "VIP", "VIP", 4, true, true, false, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) }
                });

            migrationBuilder.InsertData(
                schema: "adm",
                table: "PlanPrices",
                columns: new[] { "Id", "Amount", "CountryCode", "CreatedAtUtc", "Currency", "IsActive", "PlanId", "RegularAmount", "UpdatedAtUtc" },
                values: new object[,]
                {
                    { new Guid("20000000-0000-4000-8000-000000000001"), 8550m, "EG", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "EGP", true, new Guid("10000000-0000-4000-8000-000000000001"), 11400m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000002"), 16500m, "EG", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "EGP", true, new Guid("10000000-0000-4000-8000-000000000002"), 22000m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000003"), 36000m, "EG", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "EGP", true, new Guid("10000000-0000-4000-8000-000000000003"), 48000m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000004"), 0m, "EG", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "EGP", true, new Guid("10000000-0000-4000-8000-000000000004"), null, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000005"), 2550m, "EG", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "EGP", true, new Guid("10000000-0000-4000-8000-000000000005"), 3400m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000006"), 5550m, "EG", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "EGP", true, new Guid("10000000-0000-4000-8000-000000000006"), 7400m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000007"), 8550m, "EG", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "EGP", true, new Guid("10000000-0000-4000-8000-000000000007"), 11400m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000008"), 900m, "SA", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "SAR", true, new Guid("10000000-0000-4000-8000-000000000001"), 1200m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000009"), 1800m, "SA", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "SAR", true, new Guid("10000000-0000-4000-8000-000000000002"), 2400m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000010"), 3750m, "SA", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "SAR", true, new Guid("10000000-0000-4000-8000-000000000003"), 5000m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000011"), 0m, "SA", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "SAR", true, new Guid("10000000-0000-4000-8000-000000000004"), null, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000012"), 300m, "SA", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "SAR", true, new Guid("10000000-0000-4000-8000-000000000005"), 400m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000013"), 600m, "SA", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "SAR", true, new Guid("10000000-0000-4000-8000-000000000006"), 800m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000014"), 900m, "SA", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "SAR", true, new Guid("10000000-0000-4000-8000-000000000007"), 1200m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000015"), 900m, "AE", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "AED", true, new Guid("10000000-0000-4000-8000-000000000001"), 1200m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000016"), 1800m, "AE", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "AED", true, new Guid("10000000-0000-4000-8000-000000000002"), 2400m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000017"), 3750m, "AE", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "AED", true, new Guid("10000000-0000-4000-8000-000000000003"), 5000m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000018"), 0m, "AE", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "AED", true, new Guid("10000000-0000-4000-8000-000000000004"), null, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000019"), 300m, "AE", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "AED", true, new Guid("10000000-0000-4000-8000-000000000005"), 400m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000020"), 600m, "AE", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "AED", true, new Guid("10000000-0000-4000-8000-000000000006"), 800m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000021"), 900m, "AE", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "AED", true, new Guid("10000000-0000-4000-8000-000000000007"), 1200m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000022"), 240m, "DEFAULT", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "USD", true, new Guid("10000000-0000-4000-8000-000000000001"), 320m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000023"), 480m, "DEFAULT", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "USD", true, new Guid("10000000-0000-4000-8000-000000000002"), 640m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000024"), 1050m, "DEFAULT", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "USD", true, new Guid("10000000-0000-4000-8000-000000000003"), 1400m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000025"), 0m, "DEFAULT", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "USD", true, new Guid("10000000-0000-4000-8000-000000000004"), null, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000026"), 75m, "DEFAULT", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "USD", true, new Guid("10000000-0000-4000-8000-000000000005"), 100m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000027"), 165m, "DEFAULT", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "USD", true, new Guid("10000000-0000-4000-8000-000000000006"), 220m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) },
                    { new Guid("20000000-0000-4000-8000-000000000028"), 240m, "DEFAULT", new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc), "USD", true, new Guid("10000000-0000-4000-8000-000000000007"), 320m, new DateTime(2026, 12, 21, 0, 0, 0, 0, DateTimeKind.Utc) }
                });

            migrationBuilder.CreateIndex(
                name: "IX_PlanPrices_CountryCode_IsActive",
                schema: "adm",
                table: "PlanPrices",
                columns: new[] { "CountryCode", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "UQ_PlanPrices_PlanId_CountryCode",
                schema: "adm",
                table: "PlanPrices",
                columns: new[] { "PlanId", "CountryCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SubscriptionPlans_Audience_IsActive_DisplayOrder",
                schema: "adm",
                table: "SubscriptionPlans",
                columns: new[] { "Audience", "IsActive", "DisplayOrder" });

            migrationBuilder.CreateIndex(
                name: "UQ_SubscriptionPlans_Code",
                schema: "adm",
                table: "SubscriptionPlans",
                column: "Code",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PlanPrices",
                schema: "adm");

            migrationBuilder.DropTable(
                name: "SubscriptionPlans",
                schema: "adm");
        }
    }
}

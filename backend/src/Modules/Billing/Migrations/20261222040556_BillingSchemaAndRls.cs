using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Billing.Persistence;

#nullable disable

namespace Platform.Modules.Billing.Migrations
{
    /// <inheritdoc />
    public partial class BillingSchemaAndRls : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "bil");

            migrationBuilder.CreateTable(
                name: "PaymentTransactions",
                schema: "bil",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PricingPlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PlanCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Quantity = table.Column<int>(type: "int", nullable: false),
                    RegionCode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    CurrencyCode = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                    ExpectedAmountCents = table.Column<long>(type: "bigint", nullable: false),
                    PaidAmountCents = table.Column<long>(type: "bigint", nullable: true),
                    PaymobIntentionId = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    PaymobOrderId = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    PaymobTransactionId = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    CheckoutUrl = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    IdempotencyKey = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    FailureReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RawWebhookPayloadJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CompletedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    TargetProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    BoostDeliveredAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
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
                    table.PrimaryKey("PK_PaymentTransactions", x => x.Id);
                    table.CheckConstraint("CK_PaymentTransactions_PositiveAmount", "[ExpectedAmountCents] > 0 AND [Quantity] >= 1");
                });

            migrationBuilder.CreateTable(
                name: "PricingPlans",
                schema: "bil",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PlanCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    AudienceType = table.Column<byte>(type: "tinyint", nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    NameAr = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    DescriptionEn = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: false),
                    DescriptionAr = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: false),
                    IncludedSeats = table.Column<int>(type: "int", nullable: true),
                    IncludedSeatsEgypt = table.Column<int>(type: "int", nullable: true),
                    IncludedProjects = table.Column<int>(type: "int", nullable: true),
                    IncludedAiMessages = table.Column<int>(type: "int", nullable: true),
                    StartsAt = table.Column<bool>(type: "bit", nullable: false),
                    IsHighlighted = table.Column<bool>(type: "bit", nullable: false),
                    GrantsPlatformVip = table.Column<bool>(type: "bit", nullable: false),
                    FeaturesJson = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PricingPlans", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TenantAiUsages",
                schema: "bil",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MonthKey = table.Column<int>(type: "int", nullable: false),
                    UsedThisMonth = table.Column<int>(type: "int", nullable: false),
                    PurchasedBalance = table.Column<int>(type: "int", nullable: false),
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
                    table.PrimaryKey("PK_TenantAiUsages", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TenantSubscriptions",
                schema: "bil",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PricingPlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PlanCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    RegionCode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    CurrencyCode = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                    LockedActualAmount = table.Column<decimal>(type: "decimal(12,2)", nullable: false),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    CurrentPeriodStartUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    CurrentPeriodEndUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    AutoRenew = table.Column<bool>(type: "bit", nullable: false),
                    GrantsPlatformVip = table.Column<bool>(type: "bit", nullable: false),
                    VipSyncPending = table.Column<bool>(type: "bit", nullable: false),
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
                    table.PrimaryKey("PK_TenantSubscriptions", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RegionalPlanPrices",
                schema: "bil",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PricingPlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RegionCode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    CurrencyCode = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                    DisplayOriginalAmount = table.Column<decimal>(type: "decimal(12,2)", nullable: true),
                    ActualAmount = table.Column<decimal>(type: "decimal(12,2)", nullable: false),
                    MarketingDiscountBadge = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    PaymobIntegrationKey = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RegionalPlanPrices", x => x.Id);
                    table.CheckConstraint("CK_RegionalPlanPrices_Amounts", "[ActualAmount] >= 0 AND ([DisplayOriginalAmount] IS NULL OR [DisplayOriginalAmount] > [ActualAmount])");
                    table.ForeignKey(
                        name: "FK_RegionalPlanPrices_PricingPlans_PricingPlanId",
                        column: x => x.PricingPlanId,
                        principalSchema: "bil",
                        principalTable: "PricingPlans",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PaymentTransactions_Tenant_Created",
                schema: "bil",
                table: "PaymentTransactions",
                columns: new[] { "TenantId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "UQ_PaymentTransactions_IdempotencyKey",
                schema: "bil",
                table: "PaymentTransactions",
                column: "IdempotencyKey",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_PaymentTransactions_PaymobTransactionId",
                schema: "bil",
                table: "PaymentTransactions",
                column: "PaymobTransactionId",
                unique: true,
                filter: "[PaymobTransactionId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PricingPlans_Audience_Sort",
                schema: "bil",
                table: "PricingPlans",
                columns: new[] { "AudienceType", "SortOrder" });

            migrationBuilder.CreateIndex(
                name: "UQ_PricingPlans_PlanCode",
                schema: "bil",
                table: "PricingPlans",
                column: "PlanCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_RegionalPlanPrices_Plan_Region",
                schema: "bil",
                table: "RegionalPlanPrices",
                columns: new[] { "PricingPlanId", "RegionCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_TenantAiUsages_TenantId",
                schema: "bil",
                table: "TenantAiUsages",
                column: "TenantId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TenantSubscriptions_Status_End",
                schema: "bil",
                table: "TenantSubscriptions",
                columns: new[] { "Status", "CurrentPeriodEndUtc" });

            migrationBuilder.CreateIndex(
                name: "UQ_TenantSubscriptions_TenantId",
                schema: "bil",
                table: "TenantSubscriptions",
                column: "TenantId",
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.Sql(BillingRlsScripts.DropBillingRlsSql);
            migrationBuilder.Sql(BillingRlsScripts.CreateBillingRlsSql);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(BillingRlsScripts.DropBillingRlsSql);

            migrationBuilder.DropTable(
                name: "PaymentTransactions",
                schema: "bil");

            migrationBuilder.DropTable(
                name: "RegionalPlanPrices",
                schema: "bil");

            migrationBuilder.DropTable(
                name: "TenantAiUsages",
                schema: "bil");

            migrationBuilder.DropTable(
                name: "TenantSubscriptions",
                schema: "bil");

            migrationBuilder.DropTable(
                name: "PricingPlans",
                schema: "bil");
        }
    }
}

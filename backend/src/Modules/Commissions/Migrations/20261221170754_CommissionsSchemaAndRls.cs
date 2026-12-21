using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Commissions.Persistence;

#nullable disable

namespace Platform.Modules.Commissions.Migrations
{
    /// <inheritdoc />
    public partial class CommissionsSchemaAndRls : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "com");

            migrationBuilder.CreateTable(
                name: "CommissionPlans",
                schema: "com",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: true),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ProjectName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    CurrencyCode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    EligibilityTerms = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: true),
                    EffectiveFromUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    EffectiveToUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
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
                    table.PrimaryKey("PK_CommissionPlans", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "CommissionRecords",
                schema: "com",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ReferenceCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    DealId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DealReference = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    DeveloperTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeveloperName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    BrokerageTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrokerageName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    BrokerUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrokerDisplayName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ProjectName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    UnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UnitCode = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    AppliedPlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    AppliedPlanName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    AppliedRuleId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    AppliedRuleSummary = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    DealValue = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CalculationType = table.Column<byte>(type: "tinyint", nullable: false),
                    AppliedRatePercent = table.Column<decimal>(type: "decimal(6,4)", nullable: true),
                    BaseCommissionAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    BonusAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    TotalCommissionAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    PaidAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    RemainingAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CurrencyCode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    IsDisclosedToBrokerage = table.Column<bool>(type: "bit", nullable: false),
                    EligibilityNotes = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: true),
                    InternalFinanceNotes = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    CancellationReason = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    EligibleAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    ApprovedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    ApprovedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    PaidInFullAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    CancelledAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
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
                    table.PrimaryKey("PK_CommissionRecords", x => x.Id);
                    table.CheckConstraint("CK_CommissionRecords_AmountsValid", "[DealValue] >= 0 AND [BaseCommissionAmount] >= 0 AND [BonusAmount] >= 0 AND [TotalCommissionAmount] >= 0 AND [PaidAmount] >= 0 AND [RemainingAmount] >= 0 AND [PaidAmount] <= [TotalCommissionAmount]");
                });

            migrationBuilder.CreateTable(
                name: "CommissionRules",
                schema: "com",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CommissionPlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ScopeType = table.Column<byte>(type: "tinyint", nullable: false),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ProjectName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    BrokerageTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    BrokerageName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    UnitType = table.Column<byte>(type: "tinyint", nullable: true),
                    UnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UnitCode = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    MinDealValue = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    MaxDealValue = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    CalculationType = table.Column<byte>(type: "tinyint", nullable: false),
                    RatePercent = table.Column<decimal>(type: "decimal(6,4)", nullable: true),
                    FixedAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    IsTemporaryOffer = table.Column<bool>(type: "bit", nullable: false),
                    BonusRatePercent = table.Column<decimal>(type: "decimal(6,4)", nullable: true),
                    BonusFixedAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    OfferStartsAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    OfferEndsAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    Priority = table.Column<int>(type: "int", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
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
                    table.PrimaryKey("PK_CommissionRules", x => x.Id);
                    table.CheckConstraint("CK_CommissionRules_NonNegativeAmounts", "([RatePercent] IS NULL OR [RatePercent] >= 0) AND ([FixedAmount] IS NULL OR [FixedAmount] >= 0) AND ([BonusRatePercent] IS NULL OR [BonusRatePercent] >= 0) AND ([BonusFixedAmount] IS NULL OR [BonusFixedAmount] >= 0)");
                    table.ForeignKey(
                        name: "FK_CommissionRules_CommissionPlans_CommissionPlanId",
                        column: x => x.CommissionPlanId,
                        principalSchema: "com",
                        principalTable: "CommissionPlans",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "CommissionHistory",
                schema: "com",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CommissionRecordId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeveloperTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrokerageTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ActorUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ActorDisplayName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    EventType = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    FromStatus = table.Column<byte>(type: "tinyint", nullable: true),
                    ToStatus = table.Column<byte>(type: "tinyint", nullable: true),
                    PreviousAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    NewAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    Summary = table.Column<string>(type: "nvarchar(600)", maxLength: 600, nullable: false),
                    IsInternalOnly = table.Column<bool>(type: "bit", nullable: false),
                    OccurredAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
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
                    table.PrimaryKey("PK_CommissionHistory", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CommissionHistory_CommissionRecords_CommissionRecordId",
                        column: x => x.CommissionRecordId,
                        principalSchema: "com",
                        principalTable: "CommissionRecords",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "CommissionPayments",
                schema: "com",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CommissionRecordId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeveloperTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrokerageTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    IsDisclosedToBrokerage = table.Column<bool>(type: "bit", nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CurrencyCode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    PaymentMethod = table.Column<byte>(type: "tinyint", nullable: false),
                    ReferenceNumber = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    PaidAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    SharedNote = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    InternalFinanceNote = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: true),
                    RecordedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RecordedByDisplayName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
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
                    table.PrimaryKey("PK_CommissionPayments", x => x.Id);
                    table.CheckConstraint("CK_CommissionPayments_PositiveAmount", "[Amount] > 0");
                    table.ForeignKey(
                        name: "FK_CommissionPayments_CommissionRecords_CommissionRecordId",
                        column: x => x.CommissionRecordId,
                        principalSchema: "com",
                        principalTable: "CommissionRecords",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CommHistory_RecordId_OccurredAt",
                schema: "com",
                table: "CommissionHistory",
                columns: new[] { "CommissionRecordId", "OccurredAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_CommPayments_RecordId_PaidAt",
                schema: "com",
                table: "CommissionPayments",
                columns: new[] { "CommissionRecordId", "PaidAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_CommPlans_Dev_Project",
                schema: "com",
                table: "CommissionPlans",
                columns: new[] { "TenantId", "ProjectId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_CommRecords_Brok_Disclosed_Status",
                schema: "com",
                table: "CommissionRecords",
                columns: new[] { "BrokerageTenantId", "IsDisclosedToBrokerage", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_CommRecords_DealId",
                schema: "com",
                table: "CommissionRecords",
                column: "DealId");

            migrationBuilder.CreateIndex(
                name: "IX_CommRecords_Dev_Status",
                schema: "com",
                table: "CommissionRecords",
                columns: new[] { "DeveloperTenantId", "Status" });

            migrationBuilder.CreateIndex(
                name: "UQ_CommRecords_ReferenceCode",
                schema: "com",
                table: "CommissionRecords",
                column: "ReferenceCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CommissionRules_CommissionPlanId",
                schema: "com",
                table: "CommissionRules",
                column: "CommissionPlanId");

            migrationBuilder.CreateIndex(
                name: "IX_CommRules_Dev_Plan",
                schema: "com",
                table: "CommissionRules",
                columns: new[] { "TenantId", "CommissionPlanId", "IsActive" });

            foreach (var sql in CommissionsRlsScripts.Up)
            {
                migrationBuilder.Sql(sql);
            }
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var sql in CommissionsRlsScripts.Down)
            {
                migrationBuilder.Sql(sql);
            }

            migrationBuilder.DropTable(
                name: "CommissionHistory",
                schema: "com");

            migrationBuilder.DropTable(
                name: "CommissionPayments",
                schema: "com");

            migrationBuilder.DropTable(
                name: "CommissionRules",
                schema: "com");

            migrationBuilder.DropTable(
                name: "CommissionRecords",
                schema: "com");

            migrationBuilder.DropTable(
                name: "CommissionPlans",
                schema: "com");
        }
    }
}

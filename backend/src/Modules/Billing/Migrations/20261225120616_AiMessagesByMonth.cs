using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Billing.Persistence;

#nullable disable

namespace Platform.Modules.Billing.Migrations
{
    /// <inheritdoc />
    public partial class AiMessagesByMonth : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "TenantAiMonths",
                schema: "bil",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MonthKey = table.Column<int>(type: "int", nullable: false),
                    Messages = table.Column<int>(type: "int", nullable: false),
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
                    table.PrimaryKey("PK_TenantAiMonths", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "UQ_TenantAiMonths_Tenant_Month",
                schema: "bil",
                table: "TenantAiMonths",
                columns: new[] { "TenantId", "MonthKey" },
                unique: true);

            // The month that is running keeps what was already counted. Older months were never stored.
            migrationBuilder.Sql("""
                INSERT INTO [bil].[TenantAiMonths] ([Id], [TenantId], [MonthKey], [Messages], [CreatedAtUtc], [IsDeleted])
                SELECT NEWID(), [TenantId], [MonthKey], [UsedThisMonth], SYSUTCDATETIME(), 0
                FROM [bil].[TenantAiUsages]
                WHERE [UsedThisMonth] > 0 AND [IsDeleted] = 0;
                """);
            migrationBuilder.Sql(BillingRlsScripts.AddAiMonthsSql);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(BillingRlsScripts.RemoveAiMonthsSql);
            migrationBuilder.DropTable(
                name: "TenantAiMonths",
                schema: "bil");
        }
    }
}

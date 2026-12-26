using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Billing.Persistence;

#nullable disable

namespace Platform.Modules.Billing.Migrations
{
    /// <inheritdoc />
    public partial class PlanAlerts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PlanAlerts",
                schema: "bil",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AlertKey = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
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
                    table.PrimaryKey("PK_PlanAlerts", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "UQ_PlanAlerts_Tenant_Key",
                schema: "bil",
                table: "PlanAlerts",
                columns: new[] { "TenantId", "AlertKey" },
                unique: true);

            migrationBuilder.Sql(BillingRlsScripts.AddPlanAlertsSql);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(BillingRlsScripts.RemovePlanAlertsSql);
            migrationBuilder.DropTable(
                name: "PlanAlerts",
                schema: "bil");
        }
    }
}

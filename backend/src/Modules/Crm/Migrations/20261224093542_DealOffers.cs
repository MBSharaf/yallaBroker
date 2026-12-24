using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Crm.Migrations
{
    /// <inheritdoc />
    public partial class DealOffers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "RemindDeveloperAtUtc",
                schema: "crm",
                table: "Deals",
                type: "datetime2(3)",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ResponseDueAtUtc",
                schema: "crm",
                table: "Deals",
                type: "datetime2(3)",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Leads_Dev_Project_Unit",
                schema: "crm",
                table: "Leads",
                columns: new[] { "DeveloperTenantId", "ProjectId", "UnitId" });

            migrationBuilder.CreateIndex(
                name: "IX_Deals_RemindDeveloperAt",
                schema: "crm",
                table: "Deals",
                column: "RemindDeveloperAtUtc",
                filter: "[RemindDeveloperAtUtc] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Deals_UnitId",
                schema: "crm",
                table: "Deals",
                column: "UnitId");

            migrationBuilder.CreateIndex(
                name: "UQ_Deals_OpenPerLead",
                schema: "crm",
                table: "Deals",
                column: "LeadId",
                unique: true,
                filter: "[LeadId] IS NOT NULL AND [Status] <> 10 AND [Status] <> 11 AND [IsDeleted] = 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Leads_Dev_Project_Unit",
                schema: "crm",
                table: "Leads");

            migrationBuilder.DropIndex(
                name: "IX_Deals_RemindDeveloperAt",
                schema: "crm",
                table: "Deals");

            migrationBuilder.DropIndex(
                name: "IX_Deals_UnitId",
                schema: "crm",
                table: "Deals");

            migrationBuilder.DropIndex(
                name: "UQ_Deals_OpenPerLead",
                schema: "crm",
                table: "Deals");

            migrationBuilder.DropColumn(
                name: "RemindDeveloperAtUtc",
                schema: "crm",
                table: "Deals");

            migrationBuilder.DropColumn(
                name: "ResponseDueAtUtc",
                schema: "crm",
                table: "Deals");
        }
    }
}

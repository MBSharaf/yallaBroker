using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Crm.Persistence;

#nullable disable

namespace Platform.Modules.Crm.Migrations
{
    /// <inheritdoc />
    public partial class ClientControl : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ProtectedUntilUtc",
                schema: "crm",
                table: "Leads",
                type: "datetime2(3)",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "RemindDeveloperAtUtc",
                schema: "crm",
                table: "Leads",
                type: "datetime2(3)",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ResponseDueAtUtc",
                schema: "crm",
                table: "Leads",
                type: "datetime2(3)",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ClientProtections",
                schema: "crm",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeveloperTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrokerageTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PhoneKey = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    LeadId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    EndsAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClientProtections", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ClientRules",
                schema: "crm",
                columns: table => new
                {
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ProtectionDays = table.Column<int>(type: "int", nullable: false),
                    ResponseHours = table.Column<int>(type: "int", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClientRules", x => x.TenantId);
                });

            migrationBuilder.CreateTable(
                name: "LeadFollowUps",
                schema: "crm",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    LeadId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    LeadReferenceCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    CustomerFullName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    AssignedUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AssignedDisplayName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    DueAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    RemindedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    DoneAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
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
                    table.PrimaryKey("PK_LeadFollowUps", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "UnitHolds",
                schema: "crm",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeveloperTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrokerageTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeveloperName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    BrokerageName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    RequestedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RequestedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ProjectName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    UnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UnitCode = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    LeadId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CustomerFullName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    Hours = table.Column<int>(type: "int", nullable: false),
                    Note = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    DecisionReason = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    DecidedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    DecidedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    EndsAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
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
                    table.PrimaryKey("PK_UnitHolds", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Leads_RemindDeveloperAt",
                schema: "crm",
                table: "Leads",
                column: "RemindDeveloperAtUtc",
                filter: "[RemindDeveloperAtUtc] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_ClientProtections_LeadId",
                schema: "crm",
                table: "ClientProtections",
                column: "LeadId");

            migrationBuilder.CreateIndex(
                name: "UQ_ClientProtections_Developer_Project_Phone",
                schema: "crm",
                table: "ClientProtections",
                columns: new[] { "DeveloperTenantId", "ProjectId", "PhoneKey" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_LeadFollowUps_LeadId",
                schema: "crm",
                table: "LeadFollowUps",
                column: "LeadId");

            migrationBuilder.CreateIndex(
                name: "IX_LeadFollowUps_Tenant_User_Due",
                schema: "crm",
                table: "LeadFollowUps",
                columns: new[] { "TenantId", "AssignedUserId", "DueAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_UnitHolds_Brokerage_Status",
                schema: "crm",
                table: "UnitHolds",
                columns: new[] { "BrokerageTenantId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_UnitHolds_Developer_Status",
                schema: "crm",
                table: "UnitHolds",
                columns: new[] { "DeveloperTenantId", "Status" });

            migrationBuilder.CreateIndex(
                name: "UQ_UnitHolds_OpenPerUnitAndBrokerage",
                schema: "crm",
                table: "UnitHolds",
                columns: new[] { "UnitId", "BrokerageTenantId" },
                unique: true,
                filter: "[Status] IN (1, 2)");

            migrationBuilder.Sql(CrmRlsScripts.ControlTablesUp);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(CrmRlsScripts.ControlTablesDown);

            migrationBuilder.DropTable(
                name: "ClientProtections",
                schema: "crm");

            migrationBuilder.DropTable(
                name: "ClientRules",
                schema: "crm");

            migrationBuilder.DropTable(
                name: "LeadFollowUps",
                schema: "crm");

            migrationBuilder.DropTable(
                name: "UnitHolds",
                schema: "crm");

            migrationBuilder.DropIndex(
                name: "IX_Leads_RemindDeveloperAt",
                schema: "crm",
                table: "Leads");

            migrationBuilder.DropColumn(
                name: "ProtectedUntilUtc",
                schema: "crm",
                table: "Leads");

            migrationBuilder.DropColumn(
                name: "RemindDeveloperAtUtc",
                schema: "crm",
                table: "Leads");

            migrationBuilder.DropColumn(
                name: "ResponseDueAtUtc",
                schema: "crm",
                table: "Leads");
        }
    }
}

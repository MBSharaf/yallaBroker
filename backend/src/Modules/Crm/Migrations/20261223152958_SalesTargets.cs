using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Crm.Persistence;

#nullable disable

namespace Platform.Modules.Crm.Migrations
{
    /// <inheritdoc />
    public partial class SalesTargets : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SalesTargets",
                schema: "crm",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Month = table.Column<DateOnly>(type: "date", nullable: false),
                    Subject = table.Column<byte>(type: "tinyint", nullable: false),
                    SubjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SubjectName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Deals = table.Column<int>(type: "int", nullable: false),
                    SalesValue = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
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
                    table.PrimaryKey("PK_SalesTargets", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "UQ_SalesTargets_Tenant_Month_Subject",
                schema: "crm",
                table: "SalesTargets",
                columns: new[] { "TenantId", "Month", "Subject", "SubjectId" },
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.Sql(CrmRlsScripts.SalesTargetsUp);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(CrmRlsScripts.SalesTargetsDown);

            migrationBuilder.DropTable(
                name: "SalesTargets",
                schema: "crm");
        }
    }
}

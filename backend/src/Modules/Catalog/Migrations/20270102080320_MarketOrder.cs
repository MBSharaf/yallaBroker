using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Catalog.Migrations
{
    /// <inheritdoc />
    public partial class MarketOrder : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ChangedAtUtc",
                schema: "cat",
                table: "Units",
                type: "datetime2(3)",
                nullable: false,
                computedColumnSql: "COALESCE([UpdatedAtUtc], [CreatedAtUtc])",
                stored: true);

            migrationBuilder.CreateIndex(
                name: "IX_Units_Market",
                schema: "cat",
                table: "Units",
                columns: new[] { "ChangedAtUtc", "Id" },
                descending: new[] { true, false })
                .Annotation("SqlServer:Include", new[] { "ProjectId", "TenantId", "Code", "Type", "AreaSqm", "Bedrooms", "Price", "Status", "VisibilityMode", "EarlyAccessEndsAtUtc", "IsDeleted" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Units_Market",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "ChangedAtUtc",
                schema: "cat",
                table: "Units");
        }
    }
}

using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Catalog.Migrations
{
    /// <inheritdoc />
    public partial class UnitCommissionAndPhotoLinks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "CommissionPercent",
                schema: "cat",
                table: "Units",
                type: "decimal(5,2)",
                precision: 5,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "ReadByAi",
                schema: "cat",
                table: "PriceSheetImportBatches",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ExternalUrl",
                schema: "cat",
                table: "CatalogAssets",
                type: "nvarchar(2000)",
                maxLength: 2000,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CommissionPercent",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "ReadByAi",
                schema: "cat",
                table: "PriceSheetImportBatches");

            migrationBuilder.DropColumn(
                name: "ExternalUrl",
                schema: "cat",
                table: "CatalogAssets");
        }
    }
}

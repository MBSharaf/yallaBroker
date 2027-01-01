using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Catalog.Migrations
{
    /// <inheritdoc />
    public partial class UnitExtras : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Building",
                schema: "cat",
                table: "Units",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "DeliveryPayment",
                schema: "cat",
                table: "Units",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "FacesStreet",
                schema: "cat",
                table: "Units",
                type: "bit",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Facing",
                schema: "cat",
                table: "Units",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FloorPosition",
                schema: "cat",
                table: "Units",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "MaintenanceDeposit",
                schema: "cat",
                table: "Units",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ModelCode",
                schema: "cat",
                table: "Units",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "OutdoorAreaSqm",
                schema: "cat",
                table: "Units",
                type: "decimal(10,2)",
                precision: 10,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<byte>(
                name: "PaymentFrequency",
                schema: "cat",
                table: "Units",
                type: "tinyint",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Phase",
                schema: "cat",
                table: "Units",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Building",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "DeliveryPayment",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "FacesStreet",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "Facing",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "FloorPosition",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "MaintenanceDeposit",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "ModelCode",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "OutdoorAreaSqm",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "PaymentFrequency",
                schema: "cat",
                table: "Units");

            migrationBuilder.DropColumn(
                name: "Phase",
                schema: "cat",
                table: "Units");
        }
    }
}

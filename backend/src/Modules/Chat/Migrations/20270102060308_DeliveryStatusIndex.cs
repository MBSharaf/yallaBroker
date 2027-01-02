using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Chat.Migrations
{
    /// <inheritdoc />
    public partial class DeliveryStatusIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_WebhookDeliveries_Status_NextRetryAt",
                schema: "cht",
                table: "WebhookDeliveries");

            migrationBuilder.CreateIndex(
                name: "IX_WebhookDeliveries_Status_NextRetryAt",
                schema: "cht",
                table: "WebhookDeliveries",
                columns: new[] { "Status", "NextRetryAtUtc" })
                .Annotation("SqlServer:Include", new[] { "IsDeleted" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_WebhookDeliveries_Status_NextRetryAt",
                schema: "cht",
                table: "WebhookDeliveries");

            migrationBuilder.CreateIndex(
                name: "IX_WebhookDeliveries_Status_NextRetryAt",
                schema: "cht",
                table: "WebhookDeliveries",
                columns: new[] { "Status", "NextRetryAtUtc" });
        }
    }
}

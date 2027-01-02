using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Notifications.Migrations
{
    /// <inheritdoc />
    public partial class RecipientIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_PushDeviceTokens_User_Active",
                schema: "ntf",
                table: "PushDeviceTokens",
                columns: new[] { "UserId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_Notifications_User_Unread",
                schema: "ntf",
                table: "Notifications",
                column: "RecipientUserId",
                filter: "[IsRead] = 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_PushDeviceTokens_User_Active",
                schema: "ntf",
                table: "PushDeviceTokens");

            migrationBuilder.DropIndex(
                name: "IX_Notifications_User_Unread",
                schema: "ntf",
                table: "Notifications");
        }
    }
}

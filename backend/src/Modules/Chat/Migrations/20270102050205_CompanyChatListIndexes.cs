using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Chat.Migrations
{
    /// <inheritdoc />
    public partial class CompanyChatListIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_Conversations_Brok_LastMsgAt",
                schema: "cht",
                table: "Conversations",
                columns: new[] { "BrokerageTenantId", "LastMessageAtUtc" })
                .Annotation("SqlServer:Include", new[] { "DeveloperTenantId", "State", "BrokerUserId", "IsDeleted" });

            migrationBuilder.CreateIndex(
                name: "IX_Conversations_Dev_LastMsgAt",
                schema: "cht",
                table: "Conversations",
                columns: new[] { "DeveloperTenantId", "LastMessageAtUtc" })
                .Annotation("SqlServer:Include", new[] { "BrokerageTenantId", "State", "ActiveHumanEmployeeId", "IsDeleted" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Conversations_Brok_LastMsgAt",
                schema: "cht",
                table: "Conversations");

            migrationBuilder.DropIndex(
                name: "IX_Conversations_Dev_LastMsgAt",
                schema: "cht",
                table: "Conversations");
        }
    }
}

using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Chat.Migrations
{
    /// <inheritdoc />
    public partial class ConversationRating : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<byte>(
                name: "BrokerRating",
                schema: "cht",
                table: "Conversations",
                type: "tinyint",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "BrokerRating",
                schema: "cht",
                table: "Conversations");
        }
    }
}

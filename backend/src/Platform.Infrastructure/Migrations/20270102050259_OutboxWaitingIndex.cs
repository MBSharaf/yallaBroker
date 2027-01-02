using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class OutboxWaitingIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_OutboxMessages_Waiting_EventType_OccurredAt",
                schema: "core",
                table: "OutboxMessages",
                columns: new[] { "EventType", "OccurredAtUtc" },
                filter: "[Status] <> 3 AND [Status] <> 5")
                .Annotation("SqlServer:Include", new[] { "Status", "NextRetryAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_OutboxMessages_Waiting_EventType_OccurredAt",
                schema: "core",
                table: "OutboxMessages");
        }
    }
}

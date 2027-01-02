using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Teams.Migrations
{
    /// <inheritdoc />
    public partial class MembershipUserIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_Memberships_UserId",
                schema: "tms",
                table: "CompanyMemberships",
                column: "UserId",
                filter: "[IsDeleted] = 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Memberships_UserId",
                schema: "tms",
                table: "CompanyMemberships");
        }
    }
}

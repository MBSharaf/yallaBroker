using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Marketplace.Migrations
{
    /// <inheritdoc />
    public partial class PaidPinnedPost : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IncludesPinnedPost",
                schema: "mkt",
                table: "SponsoredCampaigns",
                type: "bit",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IncludesPinnedPost",
                schema: "mkt",
                table: "SponsoredCampaigns");
        }
    }
}

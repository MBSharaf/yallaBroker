using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.Marketplace.Migrations
{
    /// <inheritdoc />
    public partial class LaunchBoostPayments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "IncludedPushes",
                schema: "mkt",
                table: "SponsoredCampaigns",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<Guid>(
                name: "PaymentTransactionId",
                schema: "mkt",
                table: "SponsoredCampaigns",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "UQ_SponsoredCampaigns_Payment",
                schema: "mkt",
                table: "SponsoredCampaigns",
                column: "PaymentTransactionId",
                unique: true,
                filter: "[PaymentTransactionId] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "UQ_SponsoredCampaigns_Payment",
                schema: "mkt",
                table: "SponsoredCampaigns");

            migrationBuilder.DropColumn(
                name: "IncludedPushes",
                schema: "mkt",
                table: "SponsoredCampaigns");

            migrationBuilder.DropColumn(
                name: "PaymentTransactionId",
                schema: "mkt",
                table: "SponsoredCampaigns");
        }
    }
}

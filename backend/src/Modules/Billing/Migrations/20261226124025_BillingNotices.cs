using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Billing.Persistence;

#nullable disable

namespace Platform.Modules.Billing.Migrations
{
    /// <inheritdoc />
    public partial class BillingNotices : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SentNotices",
                schema: "bil",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Key = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    UpdatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    DeletedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SentNotices", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "UQ_SentNotices_Tenant_Key",
                schema: "bil",
                table: "SentNotices",
                columns: new[] { "TenantId", "Key" },
                unique: true);
            migrationBuilder.Sql(BillingRlsScripts.AddSentNoticesSql);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(BillingRlsScripts.RemoveSentNoticesSql);
            migrationBuilder.DropTable(
                name: "SentNotices",
                schema: "bil");
        }
    }
}

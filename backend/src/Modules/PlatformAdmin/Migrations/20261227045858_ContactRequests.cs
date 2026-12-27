using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.PlatformAdmin.Migrations
{
    /// <inheritdoc />
    public partial class ContactRequests : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ContactRequests",
                schema: "adm",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Reference = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    FullName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Email = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                    PhoneNumber = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    CompanyName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Topic = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Message = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    HandledAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    HandledByName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ContactRequests", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ContactRequests_Status_CreatedAt",
                schema: "adm",
                table: "ContactRequests",
                columns: new[] { "Status", "CreatedAtUtc" });

            // Requests sent before this page existed are still in the outbox: show them too.
            migrationBuilder.Sql("""
                IF OBJECT_ID(N'core.OutboxMessages') IS NOT NULL
                INSERT INTO adm.ContactRequests (Id, Reference, FullName, Email, PhoneNumber, CompanyName, Topic, Message, Status, CreatedAtUtc)
                SELECT o.Id, j.Reference, j.FullName, j.Email, j.PhoneNumber, j.CompanyName, j.Topic, j.Message, 1, o.OccurredAtUtc
                FROM core.OutboxMessages o
                CROSS APPLY OPENJSON(o.PayloadJson) WITH (
                    Reference nvarchar(16) '$.reference',
                    FullName nvarchar(200) '$.fullName',
                    Email nvarchar(256) '$.email',
                    PhoneNumber nvarchar(50) '$.phoneNumber',
                    CompanyName nvarchar(200) '$.companyName',
                    Topic nvarchar(20) '$.topic',
                    Message nvarchar(4000) '$.message') j
                WHERE o.EventType = N'platform.contact.received';
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ContactRequests",
                schema: "adm");
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.PlatformAdmin.Persistence;

#nullable disable

namespace Platform.Modules.PlatformAdmin.Migrations
{
    /// <inheritdoc />
    public partial class SupportTickets : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SupportTickets",
                schema: "adm",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OpenedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OpenedByName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    CompanyName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    CompanyType = table.Column<byte>(type: "tinyint", nullable: false),
                    Reference = table.Column<string>(type: "nvarchar(6)", maxLength: 6, nullable: false),
                    Subject = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Topic = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    LastMessageAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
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
                    table.PrimaryKey("PK_SupportTickets", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SupportMessages",
                schema: "adm",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TicketId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    IsFromPlatform = table.Column<bool>(type: "bit", nullable: false),
                    AuthorUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AuthorName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Body = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SupportMessages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SupportMessages_SupportTickets_TicketId",
                        column: x => x.TicketId,
                        principalSchema: "adm",
                        principalTable: "SupportTickets",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SupportMessages_Ticket_CreatedAt",
                schema: "adm",
                table: "SupportMessages",
                columns: new[] { "TicketId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_SupportTickets_Status_LastMessage",
                schema: "adm",
                table: "SupportTickets",
                columns: new[] { "Status", "LastMessageAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_SupportTickets_Tenant_User_LastMessage",
                schema: "adm",
                table: "SupportTickets",
                columns: new[] { "TenantId", "OpenedByUserId", "LastMessageAtUtc" });

            migrationBuilder.Sql(SupportRlsScripts.Up);

            // The seeder adds missing roles but never edits one that exists, so the ready-made roles get the new keys here.
            migrationBuilder.Sql("""
                INSERT INTO [adm].[PlatformAdminRolePermissions] ([RoleId], [PermissionKey])
                SELECT r.[Id], k.[PermissionKey]
                FROM [adm].[PlatformAdminRoles] r
                JOIN (VALUES
                    (N'Super Admin', N'platform.support.manage'), (N'Super Admin', N'platform.billing.view'),
                    (N'Platform Admin', N'platform.support.manage'), (N'Platform Admin', N'platform.billing.view'),
                    (N'Support Admin', N'platform.support.manage')) k ([RoleName], [PermissionKey]) ON k.[RoleName] = r.[Name]
                WHERE r.[IsSystemRole] = 1 AND NOT EXISTS (
                    SELECT 1 FROM [adm].[PlatformAdminRolePermissions] e
                    WHERE e.[RoleId] = r.[Id] AND e.[PermissionKey] = k.[PermissionKey]);
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(SupportRlsScripts.Down);

            migrationBuilder.DropTable(
                name: "SupportMessages",
                schema: "adm");

            migrationBuilder.DropTable(
                name: "SupportTickets",
                schema: "adm");
        }
    }
}

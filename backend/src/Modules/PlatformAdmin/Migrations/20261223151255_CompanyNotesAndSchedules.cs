using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Modules.PlatformAdmin.Migrations
{
    /// <inheritdoc />
    public partial class CompanyNotesAndSchedules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "NotifyWhenStarted",
                schema: "adm",
                table: "PlatformAnnouncements",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "CompanyNotes",
                schema: "adm",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CompanyId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AuthorUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AuthorName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Body = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CompanyNotes", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CompanyNotes_Company_CreatedAt",
                schema: "adm",
                table: "CompanyNotes",
                columns: new[] { "CompanyId", "CreatedAtUtc" });

            // The seeder adds missing roles but never edits one that exists, so the ready-made roles get the new keys here.
            migrationBuilder.Sql("""
                INSERT INTO [adm].[PlatformAdminRolePermissions] ([RoleId], [PermissionKey])
                SELECT r.[Id], k.[PermissionKey]
                FROM [adm].[PlatformAdminRoles] r
                JOIN (VALUES
                    (N'Super Admin', N'platform.billing.manage'), (N'Super Admin', N'platform.projects.hide'),
                    (N'Platform Admin', N'platform.billing.manage'), (N'Platform Admin', N'platform.projects.hide'),
                    (N'Content Moderator', N'platform.projects.hide')) k ([RoleName], [PermissionKey]) ON k.[RoleName] = r.[Name]
                WHERE r.[IsSystemRole] = 1 AND NOT EXISTS (
                    SELECT 1 FROM [adm].[PlatformAdminRolePermissions] e
                    WHERE e.[RoleId] = r.[Id] AND e.[PermissionKey] = k.[PermissionKey]);
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CompanyNotes",
                schema: "adm");

            migrationBuilder.DropColumn(
                name: "NotifyWhenStarted",
                schema: "adm",
                table: "PlatformAnnouncements");
        }
    }
}

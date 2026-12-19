using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Teams.Persistence;

#nullable disable

namespace Platform.Modules.Teams.Migrations;

/// <summary>
/// Phase 7 Teams &amp; Flexible Permission Builder SQL Server Migration:
/// Creates tms.* tables and enforces sec.TeamsIsolationPolicy RLS across all tenant-scoped tables.
/// </summary>
public partial class TeamsSchemaAndRls : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.EnsureSchema(name: "tms");

        migrationBuilder.CreateTable(
            name: "Roles",
            schema: "tms",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                Scope = table.Column<byte>(type: "tinyint", nullable: false),
                Name = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                NormalizedName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                IsSystemDefault = table.Column<bool>(type: "bit", nullable: false),
                IsOwnerRole = table.Column<bool>(type: "bit", nullable: false),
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
                table.PrimaryKey("PK_Roles", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Teams",
            schema: "tms",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                LeaderMembershipId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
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
                table.PrimaryKey("PK_Teams", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Invitations",
            schema: "tms",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                Email = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                NormalizedEmail = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                FullName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                JobTitle = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                RoleId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TeamId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                DataScope = table.Column<byte>(type: "tinyint", nullable: false),
                TokenHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                Status = table.Column<byte>(type: "tinyint", nullable: false),
                InvitedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                ExpiresAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                AcceptedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                AcceptedUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                ResentCount = table.Column<int>(type: "int", nullable: false),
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
                table.PrimaryKey("PK_Invitations", x => x.Id);
                table.ForeignKey(
                    name: "FK_Invitations_Roles_RoleId",
                    column: x => x.RoleId,
                    principalSchema: "tms",
                    principalTable: "Roles",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "RolePermissions",
            schema: "tms",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                RoleId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                PermissionKey = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_RolePermissions", x => x.Id);
                table.ForeignKey(
                    name: "FK_RolePermissions_Roles_RoleId",
                    column: x => x.RoleId,
                    principalSchema: "tms",
                    principalTable: "Roles",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "CompanyMemberships",
            schema: "tms",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                Email = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                FullName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                PhoneNumber = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                JobTitle = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                TeamId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                DataScope = table.Column<byte>(type: "tinyint", nullable: false),
                IsCompanyOwner = table.Column<bool>(type: "bit", nullable: false),
                Status = table.Column<byte>(type: "tinyint", nullable: false),
                JoinedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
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
                table.PrimaryKey("PK_CompanyMemberships", x => x.Id);
                table.ForeignKey(
                    name: "FK_CompanyMemberships_Teams_TeamId",
                    column: x => x.TeamId,
                    principalSchema: "tms",
                    principalTable: "Teams",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "MembershipRoles",
            schema: "tms",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                MembershipId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                RoleId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_MembershipRoles", x => x.Id);
                table.ForeignKey(
                    name: "FK_MembershipRoles_CompanyMemberships_MembershipId",
                    column: x => x.MembershipId,
                    principalSchema: "tms",
                    principalTable: "CompanyMemberships",
                    principalColumn: "Id");
                table.ForeignKey(
                    name: "FK_MembershipRoles_Roles_RoleId",
                    column: x => x.RoleId,
                    principalSchema: "tms",
                    principalTable: "Roles",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateTable(
            name: "UserPermissionOverrides",
            schema: "tms",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                MembershipId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                PermissionKey = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                IsGranted = table.Column<bool>(type: "bit", nullable: false),
                Reason = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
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
                table.PrimaryKey("PK_UserPermissionOverrides", x => x.Id);
                table.ForeignKey(
                    name: "FK_UserPermissionOverrides_CompanyMemberships_MembershipId",
                    column: x => x.MembershipId,
                    principalSchema: "tms",
                    principalTable: "CompanyMemberships",
                    principalColumn: "Id");
            });

        migrationBuilder.CreateIndex(
            name: "IX_CompanyMemberships_TeamId",
            schema: "tms",
            table: "CompanyMemberships",
            column: "TeamId");

        migrationBuilder.CreateIndex(
            name: "IX_Memberships_TenantId_Status",
            schema: "tms",
            table: "CompanyMemberships",
            columns: ["TenantId", "Status"]);

        migrationBuilder.CreateIndex(
            name: "UQ_Memberships_TenantId_UserId",
            schema: "tms",
            table: "CompanyMemberships",
            columns: ["TenantId", "UserId"],
            unique: true,
            filter: "[IsDeleted] = 0");

        migrationBuilder.CreateIndex(
            name: "IX_Invitations_RoleId",
            schema: "tms",
            table: "Invitations",
            column: "RoleId");

        migrationBuilder.CreateIndex(
            name: "IX_Invitations_Tenant_Email_Status",
            schema: "tms",
            table: "Invitations",
            columns: ["TenantId", "NormalizedEmail", "Status"]);

        migrationBuilder.CreateIndex(
            name: "UQ_Invitations_TokenHash",
            schema: "tms",
            table: "Invitations",
            column: "TokenHash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_MembershipRoles_RoleId",
            schema: "tms",
            table: "MembershipRoles",
            column: "RoleId");

        migrationBuilder.CreateIndex(
            name: "UQ_MembershipRoles_Membership_Role",
            schema: "tms",
            table: "MembershipRoles",
            columns: ["MembershipId", "RoleId"],
            unique: true);

        migrationBuilder.CreateIndex(
            name: "UQ_RolePermissions_RoleId_Key",
            schema: "tms",
            table: "RolePermissions",
            columns: ["RoleId", "PermissionKey"],
            unique: true);

        migrationBuilder.CreateIndex(
            name: "UQ_Roles_TenantId_NormalizedName",
            schema: "tms",
            table: "Roles",
            columns: ["TenantId", "NormalizedName"],
            unique: true,
            filter: "[IsDeleted] = 0");

        migrationBuilder.CreateIndex(
            name: "UQ_Teams_TenantId_Name",
            schema: "tms",
            table: "Teams",
            columns: ["TenantId", "Name"],
            unique: true,
            filter: "[IsDeleted] = 0");

        migrationBuilder.CreateIndex(
            name: "IX_UserPermissionOverrides_MembershipId",
            schema: "tms",
            table: "UserPermissionOverrides",
            column: "MembershipId");

        migrationBuilder.CreateIndex(
            name: "UQ_UserPermOverrides_Tenant_Membership_Key",
            schema: "tms",
            table: "UserPermissionOverrides",
            columns: ["TenantId", "MembershipId", "PermissionKey"],
            unique: true,
            filter: "[IsDeleted] = 0");

        foreach (var batch in TeamsSqlServerRlsScripts.TeamsSecurityBatches)
        {
            migrationBuilder.Sql(batch);
        }
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        foreach (var batch in TeamsSqlServerRlsScripts.DropTeamsSecurityBatches)
        {
            migrationBuilder.Sql(batch);
        }

        migrationBuilder.DropTable(name: "Invitations", schema: "tms");
        migrationBuilder.DropTable(name: "MembershipRoles", schema: "tms");
        migrationBuilder.DropTable(name: "RolePermissions", schema: "tms");
        migrationBuilder.DropTable(name: "UserPermissionOverrides", schema: "tms");
        migrationBuilder.DropTable(name: "CompanyMemberships", schema: "tms");
        migrationBuilder.DropTable(name: "Roles", schema: "tms");
        migrationBuilder.DropTable(name: "Teams", schema: "tms");
    }
}

using Microsoft.EntityFrameworkCore;

namespace Platform.Modules.Teams.Persistence;

/// <summary>
/// Idempotent SQL Server Row-Level Security (RLS) policy for the Teams &amp; Permissions module (schema [tms]).
/// Isolates Teams, CompanyMemberships, Invitations, Roles, RolePermissions, MembershipRoles,
/// and UserPermissionOverrides at the SQL Server engine level.
/// </summary>
public static class TeamsSqlServerRlsScripts
{
    public static readonly string[] TeamsSecurityBatches =
    [
        """
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'sec') EXEC(N'CREATE SCHEMA [sec]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'tms') EXEC(N'CREATE SCHEMA [tms]');
        """,
        """
        IF EXISTS (SELECT 1 FROM sys.security_policies WHERE name = N'TeamsIsolationPolicy' AND schema_id = SCHEMA_ID(N'sec'))
        BEGIN
            DROP SECURITY POLICY [sec].[TeamsIsolationPolicy];
        END
        """,
        """
        CREATE OR ALTER FUNCTION [sec].[fn_TeamsTenantPredicate](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE
        WITH SCHEMABINDING
        AS
        RETURN
            SELECT 1 AS [fn_security_result]
            WHERE CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1
               OR @TenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER);
        """,
        """
        CREATE OR ALTER FUNCTION [sec].[fn_TeamsNullableTenantPredicate](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE
        WITH SCHEMABINDING
        AS
        RETURN
            SELECT 1 AS [fn_security_result]
            WHERE CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1
               OR (@TenantId IS NOT NULL AND @TenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER))
               OR (@TenantId IS NULL AND CAST(SESSION_CONTEXT(N'CompanyType') AS TINYINT) = 0);
        """,
        """
        CREATE SECURITY POLICY [sec].[TeamsIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[Teams],
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[Teams] AFTER INSERT,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[Teams] BEFORE UPDATE,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[Teams] BEFORE DELETE,
            ADD FILTER PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[CompanyMemberships],
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[CompanyMemberships] AFTER INSERT,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[CompanyMemberships] BEFORE UPDATE,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[CompanyMemberships] BEFORE DELETE,
            ADD FILTER PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[Invitations],
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[Invitations] AFTER INSERT,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[Invitations] BEFORE UPDATE,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[Invitations] BEFORE DELETE,
            ADD FILTER PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[MembershipRoles],
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[MembershipRoles] AFTER INSERT,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[MembershipRoles] BEFORE DELETE,
            ADD FILTER PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[UserPermissionOverrides],
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[UserPermissionOverrides] AFTER INSERT,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[UserPermissionOverrides] BEFORE UPDATE,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsTenantPredicate]([TenantId]) ON [tms].[UserPermissionOverrides] BEFORE DELETE,
            ADD FILTER PREDICATE [sec].[fn_TeamsNullableTenantPredicate]([TenantId]) ON [tms].[Roles],
            ADD BLOCK  PREDICATE [sec].[fn_TeamsNullableTenantPredicate]([TenantId]) ON [tms].[Roles] AFTER INSERT,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsNullableTenantPredicate]([TenantId]) ON [tms].[Roles] BEFORE UPDATE,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsNullableTenantPredicate]([TenantId]) ON [tms].[Roles] BEFORE DELETE,
            ADD FILTER PREDICATE [sec].[fn_TeamsNullableTenantPredicate]([TenantId]) ON [tms].[RolePermissions],
            ADD BLOCK  PREDICATE [sec].[fn_TeamsNullableTenantPredicate]([TenantId]) ON [tms].[RolePermissions] AFTER INSERT,
            ADD BLOCK  PREDICATE [sec].[fn_TeamsNullableTenantPredicate]([TenantId]) ON [tms].[RolePermissions] BEFORE DELETE
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    public static readonly string[] DropTeamsSecurityBatches =
    [
        """
        IF EXISTS (SELECT 1 FROM sys.security_policies WHERE name = N'TeamsIsolationPolicy' AND schema_id = SCHEMA_ID(N'sec'))
        BEGIN
            DROP SECURITY POLICY [sec].[TeamsIsolationPolicy];
        END
        """,
        """
        IF OBJECT_ID(N'[sec].[fn_TeamsTenantPredicate]', N'IF') IS NOT NULL
        BEGIN
            DROP FUNCTION [sec].[fn_TeamsTenantPredicate];
        END
        """,
        """
        IF OBJECT_ID(N'[sec].[fn_TeamsNullableTenantPredicate]', N'IF') IS NOT NULL
        BEGIN
            DROP FUNCTION [sec].[fn_TeamsNullableTenantPredicate];
        END
        """
    ];

    public static async Task ApplyTeamsRlsAsync(TeamsDbContext dbContext, CancellationToken cancellationToken = default)
    {
        if (!dbContext.Database.IsSqlServer())
        {
            return;
        }

        foreach (var batch in TeamsSecurityBatches)
        {
            await dbContext.Database.ExecuteSqlRawAsync(batch, cancellationToken);
        }
    }
}

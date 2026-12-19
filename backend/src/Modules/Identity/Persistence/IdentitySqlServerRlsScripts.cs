using Microsoft.EntityFrameworkCore;

namespace Platform.Modules.Identity.Persistence;

/// <summary>
/// Idempotent SQL Server Row-Level Security (RLS) policy for the Identity module (schema [idn]).
/// Uses a dedicated SCHEMABINDING predicate function [sec].[fn_IdentityTenantPredicate] so
/// module migrations and rollbacks remain 100% decoupled from other module policies.
/// </summary>
public static class IdentitySqlServerRlsScripts
{
    public static readonly string[] IdentitySecurityBatches =
    [
        """
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'sec') EXEC(N'CREATE SCHEMA [sec]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'idn') EXEC(N'CREATE SCHEMA [idn]');
        """,
        """
        IF EXISTS (SELECT 1 FROM sys.security_policies WHERE name = N'IdentityIsolationPolicy' AND schema_id = SCHEMA_ID(N'sec'))
        BEGIN
            DROP SECURITY POLICY [sec].[IdentityIsolationPolicy];
        END
        """,
        """
        CREATE OR ALTER FUNCTION [sec].[fn_IdentityTenantPredicate](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE
        WITH SCHEMABINDING
        AS
        RETURN
            SELECT 1 AS [fn_security_result]
            WHERE CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1
               OR @TenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER);
        """,
        """
        CREATE SECURITY POLICY [sec].[IdentityIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_IdentityTenantPredicate]([TenantId]) ON [idn].[CompanyVerificationDocuments],
            ADD BLOCK  PREDICATE [sec].[fn_IdentityTenantPredicate]([TenantId]) ON [idn].[CompanyVerificationDocuments] AFTER INSERT,
            ADD BLOCK  PREDICATE [sec].[fn_IdentityTenantPredicate]([TenantId]) ON [idn].[CompanyVerificationDocuments] BEFORE UPDATE,
            ADD BLOCK  PREDICATE [sec].[fn_IdentityTenantPredicate]([TenantId]) ON [idn].[CompanyVerificationDocuments] BEFORE DELETE
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    public static readonly string[] DropIdentitySecurityBatches =
    [
        """
        IF EXISTS (SELECT 1 FROM sys.security_policies WHERE name = N'IdentityIsolationPolicy' AND schema_id = SCHEMA_ID(N'sec'))
        BEGIN
            DROP SECURITY POLICY [sec].[IdentityIsolationPolicy];
        END
        """,
        """
        IF OBJECT_ID(N'[sec].[fn_IdentityTenantPredicate]', N'IF') IS NOT NULL
        BEGIN
            DROP FUNCTION [sec].[fn_IdentityTenantPredicate];
        END
        """
    ];

    public static async Task ApplyIdentityRlsAsync(
        IdentityDbContext dbContext,
        CancellationToken cancellationToken = default)
    {
        if (!dbContext.Database.IsSqlServer())
        {
            return;
        }

        foreach (var batch in IdentitySecurityBatches)
        {
            await dbContext.Database.ExecuteSqlRawAsync(batch, cancellationToken);
        }
    }
}

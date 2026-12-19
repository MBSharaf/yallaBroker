using Microsoft.EntityFrameworkCore;

namespace Platform.Infrastructure.Persistence;

/// <summary>
/// Idempotent T-SQL DDL for Microsoft SQL Server Schemas, Row-Level Security (RLS)
/// predicate functions/policies, and Append-Only AuditLogs protection.
/// NOTE: Platform core tables use schema [core] instead of SQL Server's reserved [sys] schema.
/// Executed automatically by EF Core migrations and SQL Server integration/security test suites.
/// </summary>
public static class SqlServerRlsScripts
{
    public static readonly string[] FoundationSecurityBatches =
    [
        """
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'sec')  EXEC(N'CREATE SCHEMA [sec]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'core') EXEC(N'CREATE SCHEMA [core]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'aud')  EXEC(N'CREATE SCHEMA [aud]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'adm')  EXEC(N'CREATE SCHEMA [adm]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'idn')  EXEC(N'CREATE SCHEMA [idn]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'tms')  EXEC(N'CREATE SCHEMA [tms]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'cat')  EXEC(N'CREATE SCHEMA [cat]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'mkt')  EXEC(N'CREATE SCHEMA [mkt]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'ntf')  EXEC(N'CREATE SCHEMA [ntf]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'cht')  EXEC(N'CREATE SCHEMA [cht]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'crm')  EXEC(N'CREATE SCHEMA [crm]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'com')  EXEC(N'CREATE SCHEMA [com]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'knw')  EXEC(N'CREATE SCHEMA [knw]');
        """,
        """
        IF EXISTS (SELECT 1 FROM sys.security_policies WHERE name = N'TenantIsolationPolicy' AND schema_id = SCHEMA_ID(N'sec'))
        BEGIN
            DROP SECURITY POLICY [sec].[TenantIsolationPolicy];
        END
        """,
        """
        CREATE OR ALTER FUNCTION [sec].[fn_SingleTenantPredicate](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE
        WITH SCHEMABINDING
        AS
        RETURN
            SELECT 1 AS [fn_security_result]
            WHERE CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1
               OR @TenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER);
        """,
        """
        CREATE SECURITY POLICY [sec].[TenantIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [core].[TenantSettings],
            ADD BLOCK  PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [core].[TenantSettings] AFTER INSERT,
            ADD BLOCK  PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [core].[TenantSettings] BEFORE UPDATE,
            ADD BLOCK  PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [core].[TenantSettings] BEFORE DELETE,
            ADD FILTER PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [aud].[ActivityLogs],
            ADD BLOCK  PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [aud].[ActivityLogs] AFTER INSERT
        WITH (STATE = ON, SCHEMABINDING = ON);
        """,
        """
        CREATE OR ALTER TRIGGER [aud].[TR_AuditLogs_PreventModification]
        ON [aud].[AuditLogs]
        INSTEAD OF UPDATE, DELETE
        AS
        BEGIN
            SET NOCOUNT ON;
            THROW 50403, N'aud.AuditLogs is strictly append-only (BR-18). Updates and deletes are prohibited.', 1;
        END;
        """
    ];

    public static readonly string[] DropFoundationSecurityBatches =
    [
        """
        IF EXISTS (SELECT 1 FROM sys.security_policies WHERE name = N'TenantIsolationPolicy' AND schema_id = SCHEMA_ID(N'sec'))
        BEGIN
            DROP SECURITY POLICY [sec].[TenantIsolationPolicy];
        END
        """,
        """
        IF OBJECT_ID(N'[sec].[fn_SingleTenantPredicate]', N'IF') IS NOT NULL
        BEGIN
            DROP FUNCTION [sec].[fn_SingleTenantPredicate];
        END
        """,
        """
        IF OBJECT_ID(N'[aud].[TR_AuditLogs_PreventModification]', N'TR') IS NOT NULL
        BEGIN
            DROP TRIGGER [aud].[TR_AuditLogs_PreventModification];
        END
        """
    ];

    public static async Task ApplyFoundationRlsAsync(
        PlatformDbContext dbContext,
        CancellationToken cancellationToken = default)
    {
        if (!dbContext.Database.IsSqlServer())
        {
            return;
        }

        foreach (var batch in FoundationSecurityBatches)
        {
            await dbContext.Database.ExecuteSqlRawAsync(batch, cancellationToken);
        }
    }
}

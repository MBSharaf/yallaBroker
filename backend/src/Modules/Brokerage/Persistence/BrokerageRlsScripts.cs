namespace Platform.Modules.Brokerage.Persistence;

/// <summary>
/// Real Microsoft SQL Server Row-Level Security for schema [brk].
/// Enforces hard tenant isolation on [brk].[BrokerageProfiles] across brokerage companies
/// even if EF Core query filters are bypassed or raw SQL is executed.
/// </summary>
public static class BrokerageRlsScripts
{
    private const string Tenant = "TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)";
    private const string Owner = $"(CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1 OR @TenantId = {Tenant})";

    public static readonly string[] Up =
    [
        "IF SCHEMA_ID(N'brk') IS NULL EXEC(N'CREATE SCHEMA [brk]');",
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_BrokerageTenantOwner](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok] WHERE {Owner};
        """,
        """
        CREATE SECURITY POLICY [sec].[BrokerageIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_BrokerageTenantOwner]([TenantId]) ON [brk].[BrokerageProfiles],
            ADD BLOCK PREDICATE [sec].[fn_BrokerageTenantOwner]([TenantId]) ON [brk].[BrokerageProfiles] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_BrokerageTenantOwner]([TenantId]) ON [brk].[BrokerageProfiles] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_BrokerageTenantOwner]([TenantId]) ON [brk].[BrokerageProfiles] BEFORE UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_BrokerageTenantOwner]([TenantId]) ON [brk].[BrokerageProfiles] BEFORE DELETE
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    public static readonly string[] Down =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[BrokerageIsolationPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_BrokerageTenantOwner];"
    ];
}

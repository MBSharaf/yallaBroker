namespace Platform.Modules.Marketplace.Persistence;

/// <summary>
/// Row-Level Security for schema [mkt].
/// Isolates [mkt].[SavedItems] strictly per Brokerage TenantId even if EF Core query filters are bypassed.
/// </summary>
public static class MarketplaceRlsScripts
{
    private const string Tenant = "TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)";
    private const string Owner = $"(CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1 OR @TenantId = {Tenant})";

    public static readonly string[] Up =
    [
        "IF SCHEMA_ID(N'mkt') IS NULL EXEC(N'CREATE SCHEMA [mkt]');",
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_MarketplaceSavedOwner](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok] WHERE {Owner};
        """,
        """
        CREATE SECURITY POLICY [sec].[MarketplaceIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_MarketplaceSavedOwner]([TenantId]) ON [mkt].[SavedItems],
            ADD BLOCK PREDICATE [sec].[fn_MarketplaceSavedOwner]([TenantId]) ON [mkt].[SavedItems] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_MarketplaceSavedOwner]([TenantId]) ON [mkt].[SavedItems] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_MarketplaceSavedOwner]([TenantId]) ON [mkt].[SavedItems] BEFORE UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_MarketplaceSavedOwner]([TenantId]) ON [mkt].[SavedItems] BEFORE DELETE
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    public static readonly string[] Down =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[MarketplaceIsolationPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_MarketplaceSavedOwner];"
    ];
}

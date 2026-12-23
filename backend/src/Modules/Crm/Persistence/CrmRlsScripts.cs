namespace Platform.Modules.Crm.Persistence;

/// <summary>
/// Real Microsoft SQL Server 2022 Row-Level Security for schema [crm] (DOC-08 Section 3.2):
///   1. Bilateral tenant isolation on Leads, LeadHistory, Deals, DealHistory.
///   2. Military-grade InternalNotes &amp; InternalDocuments double-lock:
///      sec.fn_CrmNoteVisibilityPredicate blocks Brokerages (CompanyType = 2) from reading
///      OR inserting/modifying any row with IsInternal = 1 on LeadNotes, DealNotes, and DealDocuments!
/// </summary>
public static class CrmRlsScripts
{
    private const string Tenant = "TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)";
    private const string Bypass = "CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1";

    private static readonly string[] BilateralTables =
    [
        "Leads",
        "LeadHistory",
        "Deals",
        "DealHistory"
    ];

    private static readonly string[] InternalProtectedTables =
    [
        "LeadNotes",
        "DealNotes",
        "DealDocuments"
    ];

    private static readonly string[] BlockMoments =
    [
        "AFTER INSERT",
        "AFTER UPDATE",
        "BEFORE UPDATE",
        "BEFORE DELETE"
    ];

    public static readonly string[] Up =
    [
        """
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'crm') EXEC(N'CREATE SCHEMA [crm]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'sec') EXEC(N'CREATE SCHEMA [sec]');
        """,
        "DROP SECURITY POLICY IF EXISTS [sec].[CrmIsolationPolicy];",
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_CrmBilateralPredicate](
            @DeveloperTenantId UNIQUEIDENTIFIER,
            @BrokerageTenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE {Bypass}
           OR @DeveloperTenantId = {Tenant}
           OR @BrokerageTenantId = {Tenant};
        """,
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_CrmNoteVisibilityPredicate](
            @DeveloperTenantId UNIQUEIDENTIFIER,
            @BrokerageTenantId UNIQUEIDENTIFIER,
            @IsInternal BIT)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE {Bypass}
           OR @DeveloperTenantId = {Tenant}
           OR (@BrokerageTenantId = {Tenant} AND @IsInternal = 0);
        """,
        $"""
        CREATE SECURITY POLICY [sec].[CrmIsolationPolicy]
            {string.Join(",\n    ", BilateralTables.Select(t => $"ADD FILTER PREDICATE [sec].[fn_CrmBilateralPredicate]([DeveloperTenantId], [BrokerageTenantId]) ON [crm].[{t}]"))},
            {string.Join(",\n    ", BilateralTables.SelectMany(t => BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_CrmBilateralPredicate]([DeveloperTenantId], [BrokerageTenantId]) ON [crm].[{t}] {m}")))},
            {string.Join(",\n    ", InternalProtectedTables.Select(t => $"ADD FILTER PREDICATE [sec].[fn_CrmNoteVisibilityPredicate]([DeveloperTenantId], [BrokerageTenantId], [IsInternal]) ON [crm].[{t}]"))},
            {string.Join(",\n    ", InternalProtectedTables.SelectMany(t => BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_CrmNoteVisibilityPredicate]([DeveloperTenantId], [BrokerageTenantId], [IsInternal]) ON [crm].[{t}] {m}")))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    /// <summary>The tables that came later have a policy of their own, so the first one stays as it was applied.</summary>
    public static readonly string ControlTablesUp = $"""
        CREATE SECURITY POLICY [sec].[CrmControlIsolationPolicy]
        {string.Join(",\n", new[] { "ClientProtections", "UnitHolds" }.SelectMany(t => Predicates(t, "[sec].[fn_CrmBilateralPredicate]([DeveloperTenantId], [BrokerageTenantId])"))
            .Concat(new[] { "ClientRules", "LeadFollowUps" }.SelectMany(t => Predicates(t, "[sec].[fn_SingleTenantPredicate]([TenantId])"))))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """;

    public const string ControlTablesDown = "DROP SECURITY POLICY IF EXISTS [sec].[CrmControlIsolationPolicy];";

    public static readonly string SalesTargetsUp = $"""
        CREATE SECURITY POLICY [sec].[SalesTargetsPolicy]
        {string.Join(",\n", Predicates("SalesTargets", "[sec].[fn_SingleTenantPredicate]([TenantId])"))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """;

    public const string SalesTargetsDown = "DROP SECURITY POLICY IF EXISTS [sec].[SalesTargetsPolicy];";

    private static IEnumerable<string> Predicates(string table, string predicate)
        => BlockMoments.Select(moment => $"ADD BLOCK PREDICATE {predicate} ON [crm].[{table}] {moment}")
            .Prepend($"ADD FILTER PREDICATE {predicate} ON [crm].[{table}]");

    public static readonly string[] Down =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[CrmIsolationPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_CrmNoteVisibilityPredicate], [sec].[fn_CrmBilateralPredicate];"
    ];
}

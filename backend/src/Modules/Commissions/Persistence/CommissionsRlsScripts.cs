namespace Platform.Modules.Commissions.Persistence;

/// <summary>
/// Real Microsoft SQL Server 2022 Row-Level Security for schema [com] (FR-26 + BR-06 + DOC-08):
///   1. CommissionPlans &amp; CommissionRules: STRICTLY Developer-only (CompanyType = 1, TenantId = TenantId).
///      Brokerages and Platform Admins see 0 rows and CANNOT write even via raw SQL!
///   2. CommissionRecords &amp; CommissionPayments:
///      - FILTER: Developer sees all own rows; Brokerage sees ONLY its own rows with IsDisclosedToBrokerage = 1.
///      - BLOCK (INSERT/UPDATE/DELETE): STRICTLY Developer-only (CompanyType = 1, DeveloperTenantId = TenantId)
///        so neither Brokerages nor Platform Admins can EVER mutate a Developer's commission record or payout!
///   3. CommissionHistory:
///      - FILTER: Developer sees all; Brokerage sees only rows with IsInternalOnly = 0.
///      - BLOCK: STRICTLY Developer-only!
/// </summary>
public static class CommissionsRlsScripts
{
    private const string Tenant = "TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)";
    private const string CompanyType = "TRY_CAST(SESSION_CONTEXT(N'CompanyType') AS TINYINT)";
    private const string Bypass = "CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1";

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
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'com') EXEC(N'CREATE SCHEMA [com]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'sec') EXEC(N'CREATE SCHEMA [sec]');
        """,
        "DROP SECURITY POLICY IF EXISTS [sec].[CommissionsIsolationPolicy];",
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_CommissionsDeveloperOnlyPredicate](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE {Bypass}
           OR ({CompanyType} = 1 AND @TenantId = {Tenant});
        """,
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_CommissionsRecordReadPredicate](
            @DeveloperTenantId UNIQUEIDENTIFIER,
            @BrokerageTenantId UNIQUEIDENTIFIER,
            @IsDisclosedToBrokerage BIT)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE {Bypass}
           OR ({CompanyType} = 1 AND @DeveloperTenantId = {Tenant})
           OR ({CompanyType} = 2 AND @BrokerageTenantId = {Tenant} AND @IsDisclosedToBrokerage = 1);
        """,
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_CommissionsHistoryReadPredicate](
            @DeveloperTenantId UNIQUEIDENTIFIER,
            @BrokerageTenantId UNIQUEIDENTIFIER,
            @IsInternalOnly BIT)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE {Bypass}
           OR ({CompanyType} = 1 AND @DeveloperTenantId = {Tenant})
           OR ({CompanyType} = 2 AND @BrokerageTenantId = {Tenant} AND @IsInternalOnly = 0);
        """,
        $"""
        CREATE SECURITY POLICY [sec].[CommissionsIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_CommissionsDeveloperOnlyPredicate]([TenantId]) ON [com].[CommissionPlans],
            {string.Join(",\n    ", BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_CommissionsDeveloperOnlyPredicate]([TenantId]) ON [com].[CommissionPlans] {m}"))},
            ADD FILTER PREDICATE [sec].[fn_CommissionsDeveloperOnlyPredicate]([TenantId]) ON [com].[CommissionRules],
            {string.Join(",\n    ", BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_CommissionsDeveloperOnlyPredicate]([TenantId]) ON [com].[CommissionRules] {m}"))},
            ADD FILTER PREDICATE [sec].[fn_CommissionsRecordReadPredicate]([DeveloperTenantId], [BrokerageTenantId], [IsDisclosedToBrokerage]) ON [com].[CommissionRecords],
            {string.Join(",\n    ", BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_CommissionsDeveloperOnlyPredicate]([DeveloperTenantId]) ON [com].[CommissionRecords] {m}"))},
            ADD FILTER PREDICATE [sec].[fn_CommissionsRecordReadPredicate]([DeveloperTenantId], [BrokerageTenantId], [IsDisclosedToBrokerage]) ON [com].[CommissionPayments],
            {string.Join(",\n    ", BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_CommissionsDeveloperOnlyPredicate]([DeveloperTenantId]) ON [com].[CommissionPayments] {m}"))},
            ADD FILTER PREDICATE [sec].[fn_CommissionsHistoryReadPredicate]([DeveloperTenantId], [BrokerageTenantId], [IsInternalOnly]) ON [com].[CommissionHistory],
            {string.Join(",\n    ", BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_CommissionsDeveloperOnlyPredicate]([DeveloperTenantId]) ON [com].[CommissionHistory] {m}"))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    /// <summary>Both sides read and write an objection, so it has a policy of its own.</summary>
    public static readonly string[] ObjectionsUp =
    [
        """
        CREATE OR ALTER FUNCTION [sec].[fn_CommissionObjectionPredicate](@DeveloperTenantId UNIQUEIDENTIFIER, @BrokerageTenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1
           OR TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER) IN (@DeveloperTenantId, @BrokerageTenantId);
        """,
        $"""
        CREATE SECURITY POLICY [sec].[CommissionObjectionsPolicy]
            ADD FILTER PREDICATE [sec].[fn_CommissionObjectionPredicate]([DeveloperTenantId], [BrokerageTenantId]) ON [com].[CommissionObjections],
            {string.Join(",\n    ", BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_CommissionObjectionPredicate]([DeveloperTenantId], [BrokerageTenantId]) ON [com].[CommissionObjections] {m}"))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    public const string ObjectionsDown = "DROP SECURITY POLICY IF EXISTS [sec].[CommissionObjectionsPolicy]; DROP FUNCTION IF EXISTS [sec].[fn_CommissionObjectionPredicate];";

    public static readonly string[] Down =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[CommissionsIsolationPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_CommissionsHistoryReadPredicate], [sec].[fn_CommissionsRecordReadPredicate], [sec].[fn_CommissionsDeveloperOnlyPredicate];"
    ];
}

namespace Platform.Modules.Knowledge.Persistence;

/// <summary>
/// Real Microsoft SQL Server 2022 Row-Level Security for schema [knw] (FR-27 + Dual-VIP + AI Isolation):
///   1. KnowledgeDocuments:
///      - Developer (CompanyType = 1): full read/write on its own TenantId only.
///      - Brokerage (CompanyType = 2): read-only on Active, non-deleted docs where:
///          * VisibilityMode = 2 (PublicApprovedBrokerages), OR
///          * VisibilityMode = 3 (MyVipPartnersOnly) AND Brokerage is in cat.DeveloperPrivateVipPartners, OR
///          * VisibilityMode = 4 (PlatformVipOnly) AND SESSION_CONTEXT('IsPlatformVip') = 1.
///        VisibilityMode = 1 (InternalOnly) is STRICTLY invisible to Brokerages even via raw SQL!
///      - BLOCK PREDICATE: STRICTLY Developer-only on ALL knw.* tables (neither Brokerages nor Platform Admins can write!).
///   2. KnowledgeDocumentVersions: inherits visibility strictly from parent KnowledgeDocument; BLOCK is Developer-only.
///   3. WhatsAppLinkEvents: STRICTLY Developer-only FILTER &amp; BLOCK.
/// </summary>
public static class KnowledgeRlsScripts
{
    private const string Tenant = "TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)";
    private const string CompanyType = "TRY_CAST(SESSION_CONTEXT(N'CompanyType') AS TINYINT)";
    private const string Bypass = "CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1";
    private const string IsPlatformVip = "TRY_CAST(SESSION_CONTEXT(N'IsPlatformVip') AS BIT) = 1";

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
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'knw') EXEC(N'CREATE SCHEMA [knw]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'sec') EXEC(N'CREATE SCHEMA [sec]');
        """,
        "DROP SECURITY POLICY IF EXISTS [sec].[KnowledgeIsolationPolicy];",
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_KnowledgeDeveloperOnlyPredicate](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE {Bypass}
           OR ({CompanyType} = 1 AND @TenantId = {Tenant});
        """,
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_KnowledgeDocumentReadPredicate](
            @TenantId UNIQUEIDENTIFIER,
            @Status TINYINT,
            @IsDeleted BIT,
            @VisibilityMode TINYINT)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE {Bypass}
           OR ({CompanyType} = 1 AND @TenantId = {Tenant})
           OR ({CompanyType} = 2
               AND @Status = 2
               AND @IsDeleted = 0
               AND (
                   @VisibilityMode = 2
                   OR (@VisibilityMode = 3 AND EXISTS (
                       SELECT 1 FROM [cat].[DeveloperPrivateVipPartners] v
                       WHERE v.[TenantId] = @TenantId
                         AND v.[BrokerageTenantId] = {Tenant}))
                   OR (@VisibilityMode = 4 AND {IsPlatformVip})
               ));
        """,
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_KnowledgeVersionReadPredicate](
            @TenantId UNIQUEIDENTIFIER,
            @KnowledgeDocumentId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE {Bypass}
           OR ({CompanyType} = 1 AND @TenantId = {Tenant})
           OR ({CompanyType} = 2 AND EXISTS (
               SELECT 1 FROM [knw].[KnowledgeDocuments] d
               WHERE d.[Id] = @KnowledgeDocumentId
                 AND d.[TenantId] = @TenantId
                 AND d.[Status] = 2
                 AND d.[IsDeleted] = 0
                 AND (
                     d.[VisibilityMode] = 2
                     OR (d.[VisibilityMode] = 3 AND EXISTS (
                         SELECT 1 FROM [cat].[DeveloperPrivateVipPartners] v
                         WHERE v.[TenantId] = d.[TenantId]
                           AND v.[BrokerageTenantId] = {Tenant}))
                     OR (d.[VisibilityMode] = 4 AND {IsPlatformVip})
                 )
           ));
        """,
        $"""
        CREATE SECURITY POLICY [sec].[KnowledgeIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_KnowledgeDocumentReadPredicate]([TenantId], [Status], [IsDeleted], [VisibilityMode]) ON [knw].[KnowledgeDocuments],
            {string.Join(",\n    ", BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_KnowledgeDeveloperOnlyPredicate]([TenantId]) ON [knw].[KnowledgeDocuments] {m}"))},
            ADD FILTER PREDICATE [sec].[fn_KnowledgeVersionReadPredicate]([TenantId], [KnowledgeDocumentId]) ON [knw].[KnowledgeDocumentVersions],
            {string.Join(",\n    ", BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_KnowledgeDeveloperOnlyPredicate]([TenantId]) ON [knw].[KnowledgeDocumentVersions] {m}"))},
            ADD FILTER PREDICATE [sec].[fn_KnowledgeDeveloperOnlyPredicate]([TenantId]) ON [knw].[WhatsAppLinkEvents],
            {string.Join(",\n    ", BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_KnowledgeDeveloperOnlyPredicate]([TenantId]) ON [knw].[WhatsAppLinkEvents] {m}"))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    public static readonly string[] Down =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[KnowledgeIsolationPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_KnowledgeVersionReadPredicate], [sec].[fn_KnowledgeDocumentReadPredicate], [sec].[fn_KnowledgeDeveloperOnlyPredicate];"
    ];
}

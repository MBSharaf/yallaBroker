namespace Platform.Modules.Chat.Persistence;

/// <summary>
/// Real Microsoft SQL Server Row-Level Security (RLS) for schema [cht] (DOC-08 + PART 13).
/// - Bilateral tables (Conversations, TakeoverLogs, ChatMessages, ChatMessageAttachments) are isolated
///   strictly to either the owning DeveloperTenantId or BrokerageTenantId.
/// - Developer-only AI/Webhook tables (AiAgentConfigurations, WebhookEvents, WebhookDeliveries)
///   are isolated strictly to the owning Developer TenantId.
/// </summary>
public static class ChatRlsScripts
{
    private const string Tenant = "TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)";
    private const string Bypass = "CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1";

    private static readonly string[] BilateralTables =
    [
        "Conversations",
        "ConversationTakeoverLogs",
        "ChatMessages",
        "ChatMessageAttachments"
    ];

    private static readonly string[] DeveloperOwnerTables =
    [
        "AiAgentConfigurations",
        "WebhookEvents",
        "WebhookDeliveries"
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
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'cht') EXEC(N'CREATE SCHEMA [cht]');
        IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'sec') EXEC(N'CREATE SCHEMA [sec]');
        """,
        "DROP SECURITY POLICY IF EXISTS [sec].[ChatIsolationPolicy];",
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_ChatBilateralPredicate](
            @DeveloperTenantId UNIQUEIDENTIFIER,
            @BrokerageTenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE {Bypass}
           OR @DeveloperTenantId = {Tenant}
           OR @BrokerageTenantId = {Tenant};
        """,
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_ChatDeveloperOwnerPredicate](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING
        AS RETURN SELECT 1 AS [ok]
        WHERE {Bypass}
           OR @TenantId = {Tenant};
        """,
        $"""
        CREATE SECURITY POLICY [sec].[ChatIsolationPolicy]
            {string.Join(",\n    ", BilateralTables.Select(t => $"ADD FILTER PREDICATE [sec].[fn_ChatBilateralPredicate]([DeveloperTenantId], [BrokerageTenantId]) ON [cht].[{t}]"))},
            {string.Join(",\n    ", BilateralTables.SelectMany(t => BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_ChatBilateralPredicate]([DeveloperTenantId], [BrokerageTenantId]) ON [cht].[{t}] {m}")))},
            {string.Join(",\n    ", DeveloperOwnerTables.Select(t => $"ADD FILTER PREDICATE [sec].[fn_ChatDeveloperOwnerPredicate]([TenantId]) ON [cht].[{t}]"))},
            {string.Join(",\n    ", DeveloperOwnerTables.SelectMany(t => BlockMoments.Select(m => $"ADD BLOCK PREDICATE [sec].[fn_ChatDeveloperOwnerPredicate]([TenantId]) ON [cht].[{t}] {m}")))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    public static readonly string[] Down =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[ChatIsolationPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_ChatBilateralPredicate], [sec].[fn_ChatDeveloperOwnerPredicate];"
    ];
}

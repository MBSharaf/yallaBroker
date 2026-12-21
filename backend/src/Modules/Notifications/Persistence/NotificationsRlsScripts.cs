namespace Platform.Modules.Notifications.Persistence;

/// <summary>
/// Real Microsoft SQL Server Row-Level Security for schema [ntf].
/// Enforces strict per-UserId + per-TenantId isolation across Notifications, DeveloperFollows,
/// UserNotificationPreferences, and PushDeviceTokens even if EF Core query filters are bypassed
/// or raw SQL is executed directly against SQL Server.
/// </summary>
public static class NotificationsRlsScripts
{
    private const string Tenant = "TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)";
    private const string User = "TRY_CAST(SESSION_CONTEXT(N'UserId') AS UNIQUEIDENTIFIER)";

    private const string OwnerPredicate = $"""
        CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1
        OR (
            @UserId = {User}
            AND (
                (@TenantId IS NULL AND {Tenant} IS NULL)
                OR @TenantId = {Tenant}
            )
        )
        """;

    public static readonly string[] Up =
    [
        "IF SCHEMA_ID(N'ntf') IS NULL EXEC(N'CREATE SCHEMA [ntf]');",
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_NotificationUserOwner](
            @TenantId UNIQUEIDENTIFIER,
            @UserId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING AS
        RETURN SELECT 1 AS [ok] WHERE {OwnerPredicate};
        """,
        """
        CREATE SECURITY POLICY [sec].[NotificationsIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[DeveloperFollows],
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[DeveloperFollows] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[DeveloperFollows] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[DeveloperFollows] BEFORE UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[DeveloperFollows] BEFORE DELETE,

            ADD FILTER PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [RecipientUserId]) ON [ntf].[Notifications],
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [RecipientUserId]) ON [ntf].[Notifications] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [RecipientUserId]) ON [ntf].[Notifications] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [RecipientUserId]) ON [ntf].[Notifications] BEFORE UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [RecipientUserId]) ON [ntf].[Notifications] BEFORE DELETE,

            ADD FILTER PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[UserNotificationPreferences],
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[UserNotificationPreferences] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[UserNotificationPreferences] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[UserNotificationPreferences] BEFORE UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[UserNotificationPreferences] BEFORE DELETE,

            ADD FILTER PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[PushDeviceTokens],
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[PushDeviceTokens] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[PushDeviceTokens] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[PushDeviceTokens] BEFORE UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_NotificationUserOwner]([TenantId], [UserId]) ON [ntf].[PushDeviceTokens] BEFORE DELETE
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    public static readonly string[] Down =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[NotificationsIsolationPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_NotificationUserOwner];"
    ];
}

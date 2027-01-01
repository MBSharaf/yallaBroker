namespace Platform.Modules.Catalog.Persistence;

/// <summary>
/// Row-Level Security of schema [cat]. A developer sees only its own rows. A brokerage sees published,
/// non-deleted, non-suspended projects, units, posts, offers and media that Dual VIP rules
/// (DeveloperPrivateVipPartners + per-item InventoryVisibilityGrants + PlatformVipEarlyAccess) open to it,
/// even if the application forgets to filter. Only the owner can write.
/// </summary>
public static class CatalogRlsScripts
{
    private const string Tenant = "TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)";
    private const string Owner = $"(CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1 OR @TenantId = {Tenant})";
    private const string IsBrokerage = "TRY_CAST(SESSION_CONTEXT(N'CompanyType') AS TINYINT) = 2";

    // 1 = Public, 2 = SummaryOnly, 3 = MyVipPartnersOnly, 4 = PlatformVipEarlyAccess
    private static string Opens(string mode, string endsAt, byte? targetKind = null, string? targetIdExpr = null)
    {
        var grantClause = targetKind.HasValue && targetIdExpr is not null
            ? $"""
               OR EXISTS (
                   SELECT 1 FROM [cat].[InventoryVisibilityGrants] g
                   WHERE g.[TenantId] = @TenantId AND g.[TargetKind] = {targetKind.Value} AND g.[TargetId] = {targetIdExpr} AND g.[BrokerageTenantId] = {Tenant})
               """
            : string.Empty;

        return $"""
            ({mode} IN (1, 2)
              OR ({mode} = 3 AND (
                    EXISTS (
                        SELECT 1 FROM [cat].[DeveloperPrivateVipPartners] v
                        WHERE v.[TenantId] = @TenantId AND v.[BrokerageTenantId] = {Tenant})
                    {grantClause}))
              OR ({mode} = 4 AND (TRY_CAST(SESSION_CONTEXT(N'IsPlatformVip') AS BIT) = 1 OR {endsAt} <= SYSUTCDATETIME())))
            """;
    }

    private static readonly string[] OwnerOnlyTables =
        ["CompanyProfiles", "UnitPriceHistory", "UnitStatusHistory", "PriceSheetImportBatches", "PriceSheetImportRows"];

    private static readonly string[] SharedTables =
        ["Projects", "Units", "DeveloperPrivateVipPartners", "InventoryVisibilityGrants", "Posts", "UnitOffers", "CatalogAssets"];

    /// <summary>V1 scripts kept for the initial migration 20261220174414_CatalogSchemaAndRls.</summary>
    public static readonly string[] Up =
    [
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_CatalogOwner](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok] WHERE {Owner};
        """,
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_CatalogVipPartner](@TenantId UNIQUEIDENTIFIER, @BrokerageTenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok] WHERE {Owner} OR @BrokerageTenantId = {Tenant};
        """,
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_CatalogProject](@TenantId UNIQUEIDENTIFIER, @Status TINYINT, @Mode TINYINT, @EndsAt DATETIME2(3))
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok]
        WHERE {Owner} OR ({IsBrokerage} AND @Status = 2 AND {Opens("@Mode", "@EndsAt")});
        """,
        $"""
        CREATE OR ALTER FUNCTION [sec].[fn_CatalogUnit](@TenantId UNIQUEIDENTIFIER, @ProjectId UNIQUEIDENTIFIER, @Mode TINYINT, @EndsAt DATETIME2(3))
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok]
        WHERE {Owner} OR ({IsBrokerage} AND {Opens("@Mode", "@EndsAt")} AND EXISTS (
            SELECT 1 FROM [cat].[Projects] p
            WHERE p.[Id] = @ProjectId AND p.[Status] = 2 AND p.[IsDeleted] = 0
              AND {Opens("p.[VisibilityMode]", "p.[EarlyAccessEndsAtUtc]")}));
        """,
        $"""
        CREATE SECURITY POLICY [sec].[CatalogIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_CatalogProject]([TenantId], [Status], [VisibilityMode], [EarlyAccessEndsAtUtc]) ON [cat].[Projects],
            ADD FILTER PREDICATE [sec].[fn_CatalogUnit]([TenantId], [ProjectId], [VisibilityMode], [EarlyAccessEndsAtUtc]) ON [cat].[Units],
            ADD FILTER PREDICATE [sec].[fn_CatalogVipPartner]([TenantId], [BrokerageTenantId]) ON [cat].[DeveloperPrivateVipPartners],
            {string.Join(",\n    ", OwnerOnlyTables.Select(t => $"ADD FILTER PREDICATE [sec].[fn_CatalogOwner]([TenantId]) ON [cat].[{t}]"))},
            {string.Join(",\n    ", OwnerOnlyTables.Concat(["Projects", "Units", "DeveloperPrivateVipPartners"]).SelectMany(t => new[] { "AFTER INSERT", "AFTER UPDATE", "BEFORE UPDATE", "BEFORE DELETE" }
                .Select(moment => $"ADD BLOCK PREDICATE [sec].[fn_CatalogOwner]([TenantId]) ON [cat].[{t}] {moment}")))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    public static readonly string[] Down =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[CatalogIsolationPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_CatalogUnit], [sec].[fn_CatalogProject], [sec].[fn_CatalogVipPartner], [sec].[fn_CatalogOwner];"
    ];

    /// <summary>V2 hardened scripts for Phase 8 Part 2 migration: enforces IsDeleted=0, Unit.Status<>4, Grants, Posts, Offers, Assets.</summary>
    public static readonly string[] UpV2 =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[CatalogIsolationPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_CatalogAsset], [sec].[fn_CatalogOffer], [sec].[fn_CatalogPost], [sec].[fn_CatalogUnit], [sec].[fn_CatalogProject], [sec].[fn_CatalogVipPartner], [sec].[fn_CatalogOwner];",
        $"""
        CREATE FUNCTION [sec].[fn_CatalogOwner](@TenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok] WHERE {Owner};
        """,
        $"""
        CREATE FUNCTION [sec].[fn_CatalogVipPartner](@TenantId UNIQUEIDENTIFIER, @BrokerageTenantId UNIQUEIDENTIFIER)
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok] WHERE {Owner} OR @BrokerageTenantId = {Tenant};
        """,
        $"""
        CREATE FUNCTION [sec].[fn_CatalogProject](@Id UNIQUEIDENTIFIER, @TenantId UNIQUEIDENTIFIER, @Status TINYINT, @IsDeleted BIT, @Mode TINYINT, @EndsAt DATETIME2(3))
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok]
        WHERE {Owner} OR ({IsBrokerage} AND @Status = 2 AND @IsDeleted = 0 AND {Opens("@Mode", "@EndsAt", 1, "@Id")});
        """,
        $"""
        CREATE FUNCTION [sec].[fn_CatalogUnit](@Id UNIQUEIDENTIFIER, @TenantId UNIQUEIDENTIFIER, @ProjectId UNIQUEIDENTIFIER, @Status TINYINT, @IsDeleted BIT, @Mode TINYINT, @EndsAt DATETIME2(3))
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok]
        WHERE {Owner} OR ({IsBrokerage} AND @Status <> 4 AND @IsDeleted = 0 AND {Opens("@Mode", "@EndsAt", 2, "@Id")} AND EXISTS (
            SELECT 1 FROM [cat].[Projects] p
            WHERE p.[Id] = @ProjectId AND p.[Status] = 2 AND p.[IsDeleted] = 0
              AND {Opens("p.[VisibilityMode]", "p.[EarlyAccessEndsAtUtc]", 1, "p.[Id]")}));
        """,
        $"""
        CREATE FUNCTION [sec].[fn_CatalogPost](@TenantId UNIQUEIDENTIFIER, @Status TINYINT, @IsDeleted BIT, @Mode TINYINT, @EndsAt DATETIME2(3))
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok]
        WHERE {Owner} OR ({IsBrokerage} AND @Status = 2 AND @IsDeleted = 0 AND {Opens("@Mode", "@EndsAt")});
        """,
        $"""
        CREATE FUNCTION [sec].[fn_CatalogOffer](@TenantId UNIQUEIDENTIFIER, @ProjectId UNIQUEIDENTIFIER, @UnitId UNIQUEIDENTIFIER, @IsActive BIT, @IsDeleted BIT)
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok]
        WHERE {Owner} OR ({IsBrokerage} AND @IsActive = 1 AND @IsDeleted = 0
            AND EXISTS (
                SELECT 1 FROM [cat].[Projects] p
                WHERE p.[Id] = @ProjectId AND p.[Status] = 2 AND p.[IsDeleted] = 0
                  AND {Opens("p.[VisibilityMode]", "p.[EarlyAccessEndsAtUtc]", 1, "p.[Id]")})
            AND (@UnitId IS NULL OR EXISTS (
                SELECT 1 FROM [cat].[Units] u
                WHERE u.[Id] = @UnitId AND u.[Status] <> 4 AND u.[IsDeleted] = 0
                  AND {Opens("u.[VisibilityMode]", "u.[EarlyAccessEndsAtUtc]", 2, "u.[Id]")})));
        """,
        $"""
        CREATE FUNCTION [sec].[fn_CatalogAsset](@TenantId UNIQUEIDENTIFIER, @OwnerKind TINYINT, @OwnerId UNIQUEIDENTIFIER, @IsDeleted BIT)
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok]
        WHERE {Owner} OR ({IsBrokerage} AND @IsDeleted = 0 AND (
            @OwnerKind = 1
            OR (@OwnerKind = 2 AND EXISTS (
                SELECT 1 FROM [cat].[Projects] p
                WHERE p.[Id] = @OwnerId AND p.[Status] = 2 AND p.[IsDeleted] = 0
                  AND {Opens("p.[VisibilityMode]", "p.[EarlyAccessEndsAtUtc]", 1, "p.[Id]")}))
            OR (@OwnerKind = 3 AND EXISTS (
                SELECT 1 FROM [cat].[Units] u
                JOIN [cat].[Projects] p ON p.[Id] = u.[ProjectId]
                WHERE u.[Id] = @OwnerId AND u.[Status] <> 4 AND u.[IsDeleted] = 0
                  AND p.[Status] = 2 AND p.[IsDeleted] = 0
                  AND {Opens("u.[VisibilityMode]", "u.[EarlyAccessEndsAtUtc]", 2, "u.[Id]")}
                  AND {Opens("p.[VisibilityMode]", "p.[EarlyAccessEndsAtUtc]", 1, "p.[Id]")}))
            OR (@OwnerKind = 4 AND EXISTS (
                SELECT 1 FROM [cat].[Posts] po
                WHERE po.[Id] = @OwnerId AND po.[Status] = 2 AND po.[IsDeleted] = 0
                  AND {Opens("po.[VisibilityMode]", "po.[EarlyAccessEndsAtUtc]")}))))
        """,
        $"""
        CREATE SECURITY POLICY [sec].[CatalogIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_CatalogProject]([Id], [TenantId], [Status], [IsDeleted], [VisibilityMode], [EarlyAccessEndsAtUtc]) ON [cat].[Projects],
            ADD FILTER PREDICATE [sec].[fn_CatalogUnit]([Id], [TenantId], [ProjectId], [Status], [IsDeleted], [VisibilityMode], [EarlyAccessEndsAtUtc]) ON [cat].[Units],
            ADD FILTER PREDICATE [sec].[fn_CatalogVipPartner]([TenantId], [BrokerageTenantId]) ON [cat].[DeveloperPrivateVipPartners],
            ADD FILTER PREDICATE [sec].[fn_CatalogVipPartner]([TenantId], [BrokerageTenantId]) ON [cat].[InventoryVisibilityGrants],
            ADD FILTER PREDICATE [sec].[fn_CatalogPost]([TenantId], [Status], [IsDeleted], [VisibilityMode], [EarlyAccessEndsAtUtc]) ON [cat].[Posts],
            ADD FILTER PREDICATE [sec].[fn_CatalogOffer]([TenantId], [ProjectId], [UnitId], [IsActive], [IsDeleted]) ON [cat].[UnitOffers],
            ADD FILTER PREDICATE [sec].[fn_CatalogAsset]([TenantId], [OwnerKind], [OwnerId], [IsDeleted]) ON [cat].[CatalogAssets],
            {string.Join(",\n    ", OwnerOnlyTables.Select(t => $"ADD FILTER PREDICATE [sec].[fn_CatalogOwner]([TenantId]) ON [cat].[{t}]"))},
            {string.Join(",\n    ", OwnerOnlyTables.Concat(SharedTables).SelectMany(t => new[] { "AFTER INSERT", "AFTER UPDATE", "BEFORE UPDATE", "BEFORE DELETE" }
                .Select(moment => $"ADD BLOCK PREDICATE [sec].[fn_CatalogOwner]([TenantId]) ON [cat].[{t}] {moment}")))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    private static readonly string[] PriceApprovalTables = ["PriceRules", "PriceApprovals"];

    public static readonly string PriceApprovalsUp = $"""
        CREATE SECURITY POLICY [sec].[PriceApprovalsPolicy]
            {string.Join(",\n    ", PriceApprovalTables.Select(t => $"ADD FILTER PREDICATE [sec].[fn_CatalogOwner]([TenantId]) ON [cat].[{t}]"))},
            {string.Join(",\n    ", PriceApprovalTables.SelectMany(t => new[] { "AFTER INSERT", "AFTER UPDATE", "BEFORE UPDATE", "BEFORE DELETE" }
                .Select(moment => $"ADD BLOCK PREDICATE [sec].[fn_CatalogOwner]([TenantId]) ON [cat].[{t}] {moment}")))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """;

    public const string PriceApprovalsDown = "DROP SECURITY POLICY IF EXISTS [sec].[PriceApprovalsPolicy];";

    /// <summary>Pages of a project's PDF follow the project: a brokerage that may see the project may read them. The application gives each unit only its own drawing.</summary>
    public static readonly string[] DrawingPagesUp =
    [
        $"""
        CREATE FUNCTION [sec].[fn_CatalogDrawingPage](@TenantId UNIQUEIDENTIFIER, @ProjectId UNIQUEIDENTIFIER, @IsDeleted BIT)
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok]
        WHERE {Owner} OR ({IsBrokerage} AND @IsDeleted = 0 AND EXISTS (
            SELECT 1 FROM [cat].[Projects] p
            WHERE p.[Id] = @ProjectId AND p.[Status] = 2 AND p.[IsDeleted] = 0
              AND {Opens("p.[VisibilityMode]", "p.[EarlyAccessEndsAtUtc]", 1, "p.[Id]")}));
        """,
        $"""
        CREATE SECURITY POLICY [sec].[DrawingPagesPolicy]
            ADD FILTER PREDICATE [sec].[fn_CatalogDrawingPage]([TenantId], [ProjectId], [IsDeleted]) ON [cat].[DrawingPages],
            {string.Join(",\n    ", new[] { "AFTER INSERT", "AFTER UPDATE", "BEFORE UPDATE", "BEFORE DELETE" }
                .Select(moment => $"ADD BLOCK PREDICATE [sec].[fn_CatalogOwner]([TenantId]) ON [cat].[DrawingPages] {moment}"))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """
    ];

    public static readonly string[] DrawingPagesDown =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[DrawingPagesPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_CatalogDrawingPage];"
    ];

    public static readonly string[] DownV2 =
    [
        "DROP SECURITY POLICY IF EXISTS [sec].[CatalogIsolationPolicy];",
        "DROP FUNCTION IF EXISTS [sec].[fn_CatalogAsset], [sec].[fn_CatalogOffer], [sec].[fn_CatalogPost], [sec].[fn_CatalogUnit], [sec].[fn_CatalogProject], [sec].[fn_CatalogVipPartner], [sec].[fn_CatalogOwner];",
        .. Up
    ];

    private const string UnitParameters =
        "(@Id UNIQUEIDENTIFIER, @TenantId UNIQUEIDENTIFIER, @ProjectId UNIQUEIDENTIFIER, @Status TINYINT, @IsDeleted BIT, @Mode TINYINT, @EndsAt DATETIME2(3))";

    private static string FilterUnitsBy(string function) => $"""
        ALTER SECURITY POLICY [sec].[CatalogIsolationPolicy]
            ALTER FILTER PREDICATE [sec].[{function}]([Id], [TenantId], [ProjectId], [Status], [IsDeleted], [VisibilityMode], [EarlyAccessEndsAtUtc]) ON [cat].[Units];
        """;

    /// <summary>
    /// V3 has exactly the conditions of V2, but joins the unit's project instead of looking it up inside the OR.
    /// SQL Server can then share the work between processors: counting 50,000 units took 415 ms and now takes 53 ms.
    /// The join is skipped for a developer, who needs only the owner test.
    /// The policy is altered, not dropped, so isolation is never off.
    /// </summary>
    public static readonly string[] UpV3 =
    [
        $"""
        CREATE FUNCTION [sec].[fn_CatalogUnitOfProject]{UnitParameters}
        RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS [ok]
        FROM (SELECT 1 AS [one]) x
        LEFT JOIN [cat].[Projects] p ON p.[Id] = @ProjectId AND {IsBrokerage}
        WHERE {Owner} OR ({IsBrokerage}
            AND @Status <> 4 AND @IsDeleted = 0 AND {Opens("@Mode", "@EndsAt", 2, "@Id")}
            AND p.[Status] = 2 AND p.[IsDeleted] = 0 AND {Opens("p.[VisibilityMode]", "p.[EarlyAccessEndsAtUtc]", 1, "p.[Id]")});
        """,
        FilterUnitsBy("fn_CatalogUnitOfProject"),
        "DROP FUNCTION [sec].[fn_CatalogUnit];"
    ];

    public static readonly string[] DownV3 =
    [
        UpV2.Single(script => script.Contains("CREATE FUNCTION [sec].[fn_CatalogUnit](", StringComparison.Ordinal)),
        FilterUnitsBy("fn_CatalogUnit"),
        "DROP FUNCTION [sec].[fn_CatalogUnitOfProject];"
    ];
}

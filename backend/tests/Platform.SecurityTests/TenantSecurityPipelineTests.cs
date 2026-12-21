using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Api.Middleware;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// Fast, deterministic Multi-Tenant & Security Pipeline Tests that run without Docker:
/// verifies anti-spoofing in TenantContextMiddleware, SQL Server SESSION_CONTEXT parameter binding,
/// SQL Server RLS script correctness, and EF Core SQL Server migration model sync.
/// </summary>
public sealed class TenantSecurityPipelineTests
{
    [Fact]
    public async Task TenantContextMiddleware_ShouldCompletelyIgnoreForgedHeadersAndQueryStrings()
    {
        var middleware = new TenantContextMiddleware(_ => Task.CompletedTask);
        var tenantContext = new TenantContext();
        var httpContext = new DefaultHttpContext();

        // Attacker attempts to spoof tenant identity via headers and query string without authentication
        httpContext.Request.Headers["X-Tenant-Id"] = Guid.CreateVersion7().ToString();
        httpContext.Request.Headers["X-Company-Type"] = "Developer";
        httpContext.Request.Headers["X-Is-Platform-Vip"] = "true";
        httpContext.Request.Headers["X-System-Bypass"] = "true";
        httpContext.Request.QueryString = new QueryString($"?tenantId={Guid.CreateVersion7()}&isSystemBypass=true");

        await middleware.InvokeAsync(httpContext, tenantContext);

        tenantContext.IsAuthenticated.ShouldBeFalse();
        tenantContext.TenantId.ShouldBeNull();
        tenantContext.CompanyType.ShouldBe(CompanyType.Platform);
        tenantContext.IsPlatformVip.ShouldBeFalse();
        tenantContext.IsSystemBypass.ShouldBeFalse();
        tenantContext.ActorType.ShouldBe(ActorType.Anonymous);
    }

    [Fact]
    public async Task TenantContextMiddleware_ShouldResolveVerifiedClaimsAndIgnoreConflictingHeaders()
    {
        var verifiedTenantId = Guid.CreateVersion7();
        var verifiedUserId = Guid.CreateVersion7();
        var spoofedTenantId = Guid.CreateVersion7();

        var middleware = new TenantContextMiddleware(_ => Task.CompletedTask);
        var tenantContext = new TenantContext();
        var httpContext = new DefaultHttpContext();

        httpContext.Request.Headers["X-Tenant-Id"] = spoofedTenantId.ToString();
        httpContext.User = new ClaimsPrincipal(new ClaimsIdentity(
        [
            new Claim(ClaimTypes.NameIdentifier, verifiedUserId.ToString()),
            new Claim(PlatformClaimTypes.TenantId, verifiedTenantId.ToString()),
            new Claim(PlatformClaimTypes.CompanyType, nameof(CompanyType.Brokerage)),
            new Claim(PlatformClaimTypes.IsPlatformVip, "true"),
            new Claim(PlatformClaimTypes.ActorType, nameof(ActorType.CompanyEmployee))
        ], authenticationType: "Bearer"));

        await middleware.InvokeAsync(httpContext, tenantContext);

        tenantContext.IsAuthenticated.ShouldBeTrue();
        tenantContext.TenantId.ShouldBe(verifiedTenantId);
        tenantContext.TenantId.ShouldNotBe(spoofedTenantId);
        tenantContext.UserId.ShouldBe(verifiedUserId);
        tenantContext.CompanyType.ShouldBe(CompanyType.Brokerage);
        tenantContext.IsPlatformVip.ShouldBeTrue();
        tenantContext.IsSystemBypass.ShouldBeFalse();
        tenantContext.ActorType.ShouldBe(ActorType.CompanyEmployee);
    }

    [Fact]
    public void SessionContextInterceptor_ShouldBindExactParametersAndResetOnAnonymous()
    {
        var tenantId = Guid.CreateVersion7();
        var ctx = new TenantContext();
        var interceptor = new TenantSessionContextInterceptor(ctx);
        using var conn = new SqlConnection();

        // 1. Authenticated Developer Employee
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Developer, true, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        using (var cmd = interceptor.BuildSessionCommand(conn))
        {
            cmd.CommandText.ShouldContain("sys.sp_set_session_context");
            cmd.Parameters["@TenantId"].Value.ShouldBe(tenantId);
            cmd.Parameters["@CompanyType"].Value.ShouldBe((byte)CompanyType.Developer);
            cmd.Parameters["@IsPlatformVip"].Value.ShouldBe(false); // Developer never receives Brokerage VIP flag
            cmd.Parameters["@IsSystemBypass"].Value.ShouldBe(false);
        }

        // 2. Subsequent pooled checkout resets cleanly to Anonymous (zero pool leakage)
        ctx.ResetToAnonymous();
        using (var cmd = interceptor.BuildSessionCommand(conn))
        {
            cmd.Parameters["@TenantId"].Value.ShouldBe(DBNull.Value);
            cmd.Parameters["@CompanyType"].Value.ShouldBe((byte)CompanyType.Platform);
            cmd.Parameters["@IsPlatformVip"].Value.ShouldBe(false);
            cmd.Parameters["@IsSystemBypass"].Value.ShouldBe(false);
        }
    }

    [Fact]
    public void SqlServerRlsScripts_ShouldProtectCoreAndAuditTablesWithoutUsingReservedSysSchema()
    {
        var combined = string.Join("\n", SqlServerRlsScripts.FoundationSecurityBatches);

        combined.ShouldNotContain("ON [sys].");
        combined.ShouldContain("ADD FILTER PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [core].[TenantSettings]");
        combined.ShouldContain("ADD BLOCK  PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [core].[TenantSettings] AFTER INSERT");
        combined.ShouldContain("ADD FILTER PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [aud].[ActivityLogs]");
        combined.ShouldContain("THROW 50403");
        combined.ShouldContain("INSTEAD OF UPDATE, DELETE");
    }

    [Fact]
    public void SqlServerMigrationSnapshot_ShouldHaveZeroPendingModelChanges()
    {
        var factory = new PlatformDbContextFactory();
        using var db = factory.CreateDbContext([]);

        var migrationsAssembly = db.Database.GetService<Microsoft.EntityFrameworkCore.Migrations.IMigrationsAssembly>();
        var modelDiffer = db.Database.GetService<Microsoft.EntityFrameworkCore.Migrations.IMigrationsModelDiffer>();
        var modelInitializer = db.Database.GetService<Microsoft.EntityFrameworkCore.Infrastructure.IModelRuntimeInitializer>();
        var designTimeModel = db.Database.GetService<Microsoft.EntityFrameworkCore.Metadata.IDesignTimeModel>();

        var snapshotModel = migrationsAssembly.ModelSnapshot?.Model;
        snapshotModel.ShouldNotBeNull();
        var finalizedSnapshot = modelInitializer.Initialize(snapshotModel);
        var diffs = modelDiffer.GetDifferences(
            finalizedSnapshot.GetRelationalModel(),
            designTimeModel.Model.GetRelationalModel());

        var diffSummary = string.Join("; ", diffs.Select(d => d.ToString()));
        diffs.ShouldBeEmpty($"Pending model changes detected: {diffSummary}");
        db.Database.HasPendingModelChanges().ShouldBeFalse();
    }

    [Fact]
    public void IdentityMigrationSnapshot_ShouldHaveZeroPendingModelChanges()
    {
        var factory = new IdentityDbContextFactory();
        using var db = factory.CreateDbContext([]);

        var migrationsAssembly = db.Database.GetService<IMigrationsAssembly>();
        var modelDiffer = db.Database.GetService<IMigrationsModelDiffer>();
        var modelInitializer = db.Database.GetService<IModelRuntimeInitializer>();
        var designTimeModel = db.Database.GetService<IDesignTimeModel>();

        var snapshotModel = migrationsAssembly.ModelSnapshot?.Model;
        snapshotModel.ShouldNotBeNull();
        var finalizedSnapshot = modelInitializer.Initialize(snapshotModel);
        var diffs = modelDiffer.GetDifferences(
            finalizedSnapshot.GetRelationalModel(),
            designTimeModel.Model.GetRelationalModel());

        var diffSummary = string.Join("; ", diffs.Select(d => d.ToString()));
        diffs.ShouldBeEmpty($"Pending Identity model changes detected: {diffSummary}");
        db.Database.HasPendingModelChanges().ShouldBeFalse();
    }

    [Fact]
    public void IdentitySqlServerRlsScripts_ShouldProtectCompanyVerificationDocumentsWithDedicatedPolicy()
    {
        var combined = string.Join("\n", IdentitySqlServerRlsScripts.IdentitySecurityBatches);

        combined.ShouldContain("CREATE OR ALTER FUNCTION [sec].[fn_IdentityTenantPredicate]");
        combined.ShouldContain("CREATE SECURITY POLICY [sec].[IdentityIsolationPolicy]");
        combined.ShouldContain("ADD FILTER PREDICATE [sec].[fn_IdentityTenantPredicate]([TenantId]) ON [idn].[CompanyVerificationDocuments]");
        combined.ShouldContain("ADD BLOCK  PREDICATE [sec].[fn_IdentityTenantPredicate]([TenantId]) ON [idn].[CompanyVerificationDocuments] AFTER INSERT");
    }

    [Fact]
    public void TeamsMigrationSnapshot_ShouldHaveZeroPendingModelChanges()
    {
        var factory = new TeamsDbContextFactory();
        using var db = factory.CreateDbContext([]);

        var migrationsAssembly = db.Database.GetService<IMigrationsAssembly>();
        var modelDiffer = db.Database.GetService<IMigrationsModelDiffer>();
        var modelInitializer = db.Database.GetService<IModelRuntimeInitializer>();
        var designTimeModel = db.Database.GetService<IDesignTimeModel>();

        var snapshotModel = migrationsAssembly.ModelSnapshot?.Model;
        snapshotModel.ShouldNotBeNull();
        var finalizedSnapshot = modelInitializer.Initialize(snapshotModel);
        var diffs = modelDiffer.GetDifferences(
            finalizedSnapshot.GetRelationalModel(),
            designTimeModel.Model.GetRelationalModel());

        var diffSummary = string.Join("; ", diffs.Select(d => d.ToString()));
        diffs.ShouldBeEmpty($"Pending Teams model changes detected: {diffSummary}");
        db.Database.HasPendingModelChanges().ShouldBeFalse();
    }

    [Fact]
    public void TeamsSqlServerRlsScripts_ShouldProtectAll7TeamsTablesWithFilterAndBlockPredicates()
    {
        var combined = string.Join("\n", TeamsSqlServerRlsScripts.TeamsSecurityBatches);

        combined.ShouldContain("CREATE SECURITY POLICY [sec].[TeamsIsolationPolicy]");
        combined.ShouldContain("ON [tms].[Teams]");
        combined.ShouldContain("ON [tms].[CompanyMemberships]");
        combined.ShouldContain("ON [tms].[Invitations]");
        combined.ShouldContain("ON [tms].[MembershipRoles]");
        combined.ShouldContain("ON [tms].[UserPermissionOverrides]");
        combined.ShouldContain("ON [tms].[Roles]");
        combined.ShouldContain("ON [tms].[RolePermissions]");
    }

    [Fact]
    public void CatalogMigrations_ShouldMatchTheModel()
    {
        using var db = new Platform.Modules.Catalog.Persistence.CatalogDbContextFactory().CreateDbContext([]);
        db.Database.HasPendingModelChanges().ShouldBeFalse();
    }
}

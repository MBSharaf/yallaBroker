using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Infrastructure.Services;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Shouldly;

namespace Platform.UnitTests;

public sealed class EfCoreFoundationTests : IAsyncDisposable
{
    private readonly SqliteConnection _connection;

    public EfCoreFoundationTests()
    {
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();
    }

    private PlatformDbContext CreateContext(TenantContext tenantContext)
    {
        var clock = new SystemDateTimeProvider(TimeProvider.System);
        var options = new DbContextOptionsBuilder<PlatformDbContext>()
            .UseSqlite(_connection)
            .AddInterceptors(new AuditAndSoftDeleteInterceptor(tenantContext, clock))
            .Options;

        var db = new PlatformDbContext(options, tenantContext);
        db.Database.EnsureCreated();
        return db;
    }

    [Fact]
    public async Task GlobalQueryFilter_ShouldIsolateTenantSettingsBetweenTenants()
    {
        var tenantA = Guid.CreateVersion7();
        var tenantB = Guid.CreateVersion7();

        var ctxA = new TenantContext();
        ctxA.SetAuthenticatedContext(tenantA, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        await using (var dbA = CreateContext(ctxA))
        {
            dbA.TenantSettings.Add(TenantSetting.Create(tenantA, "Branding.Tagline", "Developer A Secret"));
            await dbA.SaveChangesAsync();
        }

        var ctxB = new TenantContext();
        ctxB.SetAuthenticatedContext(tenantB, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        await using (var dbB = CreateContext(ctxB))
        {
            dbB.TenantSettings.Add(TenantSetting.Create(tenantB, "Branding.Tagline", "Developer B Secret"));
            await dbB.SaveChangesAsync();

            var visibleToB = await dbB.TenantSettings.ToListAsync();
            visibleToB.Count.ShouldBe(1);
            visibleToB[0].TenantId.ShouldBe(tenantB);
            visibleToB[0].Value.ShouldBe("Developer B Secret");
        }
    }

    [Fact]
    public async Task SoftDeleteInterceptor_ShouldMarkDeletedAndPreserveHistoricalRow()
    {
        var tenantA = Guid.CreateVersion7();
        var userA = Guid.CreateVersion7();
        var ctxA = new TenantContext();
        ctxA.SetAuthenticatedContext(tenantA, CompanyType.Developer, false, userA, ActorType.CompanyEmployee);

        Guid settingId;
        await using (var db = CreateContext(ctxA))
        {
            var setting = TenantSetting.Create(tenantA, "TempKey", "Val");
            db.TenantSettings.Add(setting);
            await db.SaveChangesAsync();
            settingId = setting.Id;

            db.TenantSettings.Remove(setting);
            await db.SaveChangesAsync();
        }

        await using (var dbVerify = CreateContext(ctxA))
        {
            var active = await dbVerify.TenantSettings.FirstOrDefaultAsync(x => x.Id == settingId);
            active.ShouldBeNull();

            var raw = await dbVerify.TenantSettings.IgnoreQueryFilters().FirstOrDefaultAsync(x => x.Id == settingId);
            raw.ShouldNotBeNull();
            raw.IsDeleted.ShouldBeTrue();
            raw.DeletedByUserId.ShouldBe(userA);
            raw.DeletedAtUtc.ShouldNotBeNull();
        }
    }

    [Fact]
    public async Task AuditLogs_ShouldBlockUpdateAndDeleteAtInterceptorLayer()
    {
        var tenantA = Guid.CreateVersion7();
        var userA = Guid.CreateVersion7();
        var ctxA = new TenantContext();
        ctxA.SetAuthenticatedContext(tenantA, CompanyType.Developer, false, userA, ActorType.CompanyEmployee);

        await using var db = CreateContext(ctxA);
        var writer = new AuditWriter(db, ctxA, new SystemDateTimeProvider(TimeProvider.System));
        await writer.WriteAsync(new AuditEntry("UNIT_PRICE_UPDATED", "Unit", "U-101", "{\"price\":100}", "{\"price\":120}"));
        await db.SaveChangesAsync();

        var savedLog = await db.AuditLogs.SingleAsync();
        db.AuditLogs.Remove(savedLog);

        await Should.ThrowAsync<InvalidOperationException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task ConcurrentUpdates_ShouldTriggerOptimisticConcurrencyConflict()
    {
        var tenantA = Guid.CreateVersion7();
        var ctxA = new TenantContext();
        ctxA.SetAuthenticatedContext(tenantA, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);

        Guid id;
        await using (var seedDb = CreateContext(ctxA))
        {
            var setting = TenantSetting.Create(tenantA, "ConcurrencyKey", "v1");
            seedDb.TenantSettings.Add(setting);
            await seedDb.SaveChangesAsync();
            id = setting.Id;
        }

        await using var db1 = CreateContext(ctxA);
        await using var db2 = CreateContext(ctxA);

        var copy1 = await db1.TenantSettings.SingleAsync(x => x.Id == id);
        var copy2 = await db2.TenantSettings.SingleAsync(x => x.Id == id);

        copy1.UpdateValue("v2-winner");
        await db1.SaveChangesAsync();

        copy2.UpdateValue("v2-loser");
        await Should.ThrowAsync<DbUpdateConcurrencyException>(() => db2.SaveChangesAsync());
    }

    [Fact]
    public async Task OutboxPublisher_ShouldPersistDomainEventWithCorrelationId()
    {
        var tenantA = Guid.CreateVersion7();
        var ctxA = new TenantContext();
        ctxA.SetCorrelationId("corr-outbox-test");
        ctxA.SetAuthenticatedContext(tenantA, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);

        await using var db = CreateContext(ctxA);
        var publisher = new OutboxPublisher(db, ctxA);
        var evt = new SampleDomainEvent(Guid.CreateVersion7(), "test.event", DateTime.UtcNow, "hello");

        await publisher.EnqueueAsync(evt);
        await db.SaveChangesAsync();

        var stored = await db.OutboxMessages.SingleAsync();
        stored.EventType.ShouldBe("test.event");
        stored.TenantId.ShouldBe(tenantA);
        stored.CorrelationId.ShouldBe("corr-outbox-test");
        stored.Status.ShouldBe(OutboxMessageStatus.Pending);
    }

    public async ValueTask DisposeAsync()
    {
        await _connection.DisposeAsync();
    }

    private sealed record SampleDomainEvent(Guid EventId, string EventType, DateTime OccurredAtUtc, string Note) : IDomainEvent;
}

using System.Net;
using System.Text;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Pricing.GeoIp;
using Platform.Infrastructure.Pricing.Services;
using Platform.Infrastructure.Services;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Pricing;
using Platform.Shared.Primitives;
using Shouldly;

namespace Platform.UnitTests;

public sealed class PricingServiceTests : IAsyncDisposable
{
    private readonly SqliteConnection _connection;

    public PricingServiceTests()
    {
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();
    }

    private (PlatformDbContext Db, PricingService Service, UserLocationContext Location, TenantContext Tenant, FakeAuditWriter Audit, FakeCompanyDirectory Companies, MemoryCache Cache) CreateHarness()
    {
        var tenant = new TenantContext();
        var location = new UserLocationContext();
        var options = new DbContextOptionsBuilder<PlatformDbContext>()
            .UseSqlite(_connection)
            .Options;

        var db = new PlatformDbContext(options, tenant);
        db.Database.EnsureCreated();

        var cache = new MemoryCache(new MemoryCacheOptions());
        var cacheVersion = new PricingCacheVersion();
        var audit = new FakeAuditWriter();
        var companies = new FakeCompanyDirectory();
        var geoOptions = Options.Create(new GeoIpOptions());
        var clock = new SystemDateTimeProvider(TimeProvider.System);

        var service = new PricingService(
            db,
            location,
            companies,
            tenant,
            audit,
            clock,
            cache,
            cacheVersion,
            geoOptions,
            NullLogger<PricingService>.Instance);

        return (db, service, location, tenant, audit, companies, cache);
    }

    [Fact]
    public async Task GetCatalogForCurrentLocationAsync_WhenEgypt_ReturnsOfficialEgpPrices()
    {
        var (db, service, location, _, _, _, cache) = CreateHarness();
        await using var _ = db;
        using var __ = cache;

        location.SetLocation("EG", LocationDetectionSource.CdnHeader);

        var result = await service.GetCatalogForCurrentLocationAsync(CompanyType.Developer, CancellationToken.None);

        result.DetectedCountryCode.ShouldBe("EG");
        result.ResolvedCountryCode.ShouldBe("EG");
        result.Currency.ShouldBe("EGP");
        result.IsFallbackToDefault.ShouldBeFalse();
        result.Plans.Count.ShouldBe(3);

        var starter = result.Plans.Single(p => p.PlanCode == "starter");
        starter.Amount.ShouldBe(8550m);
        starter.RegularAmount.ShouldBe(11400m);
        starter.Currency.ShouldBe("EGP");
        starter.IsFallbackPrice.ShouldBeFalse();
    }

    [Fact]
    public async Task GetCatalogForCurrentLocationAsync_WhenSaudiArabia_ReturnsSarPrices()
    {
        var (db, service, location, _, _, _, cache) = CreateHarness();
        await using var _ = db;
        using var __ = cache;

        location.SetLocation("sa", LocationDetectionSource.CdnHeader);

        var result = await service.GetCatalogForCurrentLocationAsync(audience: null, CancellationToken.None);

        result.DetectedCountryCode.ShouldBe("SA");
        result.ResolvedCountryCode.ShouldBe("SA");
        result.Currency.ShouldBe("SAR");
        result.IsFallbackToDefault.ShouldBeFalse();
        result.Plans.Count.ShouldBe(7);
        result.Plans.Single(p => p.PlanCode == "starter").Amount.ShouldBe(900m);
        result.Plans.Single(p => p.PlanCode == "vip").Amount.ShouldBe(900m);
    }

    [Fact]
    public async Task GetCatalogForCurrentLocationAsync_WhenCountryNotConfigured_FallsBackToDefaultUsd()
    {
        var (db, service, location, _, _, _, cache) = CreateHarness();
        await using var _ = db;
        using var __ = cache;

        location.SetLocation("FR", LocationDetectionSource.GeoIpLookup);

        var result = await service.GetCatalogForCurrentLocationAsync(CompanyType.Developer, CancellationToken.None);

        result.DetectedCountryCode.ShouldBe("FR");
        result.ResolvedCountryCode.ShouldBe(PricingConstants.DefaultCountryCode);
        result.Currency.ShouldBe("USD");
        result.IsFallbackToDefault.ShouldBeTrue();
        result.Plans.ShouldAllBe(p => p.Currency == "USD" && p.IsFallbackPrice);
        result.Plans.Single(p => p.PlanCode == "starter").Amount.ShouldBe(240m);
    }

    [Fact]
    public async Task GetCatalogForCurrentLocationAsync_WhenNoHeaderProvided_ReturnsDefaultUsd()
    {
        var (db, service, location, _, _, _, cache) = CreateHarness();
        await using var _ = db;
        using var __ = cache;

        location.ResetToDefault();

        var result = await service.GetCatalogForCurrentLocationAsync(CompanyType.Brokerage, CancellationToken.None);

        result.DetectedCountryCode.ShouldBe(PricingConstants.DefaultCountryCode);
        result.ResolvedCountryCode.ShouldBe(PricingConstants.DefaultCountryCode);
        result.Currency.ShouldBe("USD");
        result.IsFallbackToDefault.ShouldBeTrue();
        result.Plans.Count.ShouldBe(4);
        result.Plans.Single(p => p.PlanCode == "free").Amount.ShouldBe(0m);
        result.Plans.Single(p => p.PlanCode == "vip").Amount.ShouldBe(240m);
    }

    [Fact]
    public async Task UpsertPlanPriceAsync_ShouldInvalidateCacheAndWriteAuditLog()
    {
        var (db, service, location, tenant, audit, _, cache) = CreateHarness();
        await using var _ = db;
        using var __ = cache;

        tenant.SetAuthenticatedContext(null, CompanyType.Platform, false, Guid.CreateVersion7(), ActorType.PlatformAdmin);
        location.SetLocation("SA", LocationDetectionSource.CdnHeader);

        // Prime cache
        var before = await service.GetCatalogForCurrentLocationAsync(CompanyType.Developer, CancellationToken.None);
        before.Plans.Single(p => p.PlanCode == "starter").Amount.ShouldBe(900m);

        // Admin mutates SA starter price
        var update = await service.UpsertPlanPriceAsync(
            "starter",
            "SA",
            new UpsertPlanPriceRequest("SAR", 975m, 1300m, IsActive: true),
            CancellationToken.None);

        update.IsSuccess.ShouldBeTrue();
        update.Value.Amount.ShouldBe(975m);
        audit.Entries.Count.ShouldBe(1);
        audit.Entries[0].Action.ShouldBe("PlanPrice.Updated");

        // Next read MUST reflect the invalidated cache immediately
        var after = await service.GetCatalogForCurrentLocationAsync(CompanyType.Developer, CancellationToken.None);
        after.Plans.Single(p => p.PlanCode == "starter").Amount.ShouldBe(975m);
    }

    [Fact]
    public async Task GetAuthoritativeCheckoutQuoteAsync_IgnoresVpnGeoIpAndUsesRegisteredCompanyCountry()
    {
        var (db, service, location, tenant, _, companies, cache) = CreateHarness();
        await using var _ = db;
        using var __ = cache;

        var saudiCompanyId = Guid.CreateVersion7();
        companies.Countries[saudiCompanyId] = "SA";
        tenant.SetAuthenticatedContext(saudiCompanyId, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);

        // User turns on an Egyptian VPN hoping for cheaper EGP pricing
        location.SetLocation("EG", LocationDetectionSource.CdnHeader);

        var quote = await service.GetAuthoritativeCheckoutQuoteAsync(
            new CheckoutQuoteRequest("starter", PaymentBillingCountryCode: null),
            CancellationToken.None);

        quote.IsSuccess.ShouldBeTrue();
        quote.Value.AuthoritativeCountryCode.ShouldBe("SA");
        quote.Value.Currency.ShouldBe("SAR");
        quote.Value.Amount.ShouldBe(900m);
        quote.Value.PricingSource.ShouldBe(PricingSources.RegisteredCompanyCountry);
    }

    [Fact]
    public async Task GetAuthoritativeCheckoutQuoteAsync_WhenPaymentCountryConflictsWithRegisteredCountry_BlocksWithConflict()
    {
        var (db, service, _, tenant, _, companies, cache) = CreateHarness();
        await using var _ = db;
        using var __ = cache;

        var saudiCompanyId = Guid.CreateVersion7();
        companies.Countries[saudiCompanyId] = "SA";
        tenant.SetAuthenticatedContext(saudiCompanyId, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);

        var conflict = await service.GetAuthoritativeCheckoutQuoteAsync(
            new CheckoutQuoteRequest("growth", PaymentBillingCountryCode: "EG"),
            CancellationToken.None);

        conflict.IsFailure.ShouldBeTrue();
        conflict.Error.Type.ShouldBe(ErrorType.Conflict);
        conflict.Error.Code.ShouldBe("BILLING_COUNTRY_MISMATCH");

        var matching = await service.GetAuthoritativeCheckoutQuoteAsync(
            new CheckoutQuoteRequest("growth", PaymentBillingCountryCode: "SA"),
            CancellationToken.None);

        matching.IsSuccess.ShouldBeTrue();
        matching.Value.Currency.ShouldBe("SAR");
        matching.Value.Amount.ShouldBe(1800m);
        matching.Value.PricingSource.ShouldBe(PricingSources.VerifiedCompanyAndPaymentCountry);
    }

    [Fact]
    public async Task HttpGeoIpResolver_CachesPublicIpAndSkipsPrivateAddresses()
    {
        var calls = 0;
        var handler = new StubHttpMessageHandler(_ =>
        {
            calls++;
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"country\":\"AE\"}", Encoding.UTF8, "application/json")
            };
        });

        using var httpClient = new HttpClient(handler);
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var factory = new StubHttpClientFactory(httpClient);
        var options = Options.Create(new GeoIpOptions
        {
            EnableExternalLookup = true,
            LookupUrlTemplate = "https://geo.local/{ip}"
        });

        var resolver = new HttpGeoIpResolver(factory, cache, options, NullLogger<HttpGeoIpResolver>.Instance);

        // Private / loopback IPs never trigger HTTP lookups
        (await resolver.ResolveCountryCodeAsync("127.0.0.1")).ShouldBeNull();
        (await resolver.ResolveCountryCodeAsync("192.168.1.42")).ShouldBeNull();
        (await resolver.ResolveCountryCodeAsync("::1")).ShouldBeNull();
        calls.ShouldBe(0);

        // First public IP lookup hits HTTP once; second call is served from IMemoryCache
        (await resolver.ResolveCountryCodeAsync("198.51.100.25")).ShouldBe("AE");
        (await resolver.ResolveCountryCodeAsync("198.51.100.25")).ShouldBe("AE");
        calls.ShouldBe(1);
    }

    public async ValueTask DisposeAsync()
    {
        await _connection.DisposeAsync();
    }

    private sealed class FakeAuditWriter : IAuditWriter
    {
        public List<AuditEntry> Entries { get; } = [];
        public Task WriteAsync(AuditEntry entry, CancellationToken cancellationToken = default)
        {
            Entries.Add(entry);
            return Task.CompletedTask;
        }
    }

    private sealed class FakeCompanyDirectory : ICompanyDirectory
    {
        public Task<IReadOnlyDictionary<Guid, string>> GetNamesAsync(IReadOnlyCollection<Guid> companyIds, CancellationToken cancellationToken = default)
            => throw new NotSupportedException();

        public Dictionary<Guid, string> Countries { get; } = [];
        public Task<string?> GetNameAsync(Guid companyId, CancellationToken cancellationToken = default)
            => Task.FromResult<string?>("Test Company");
        public Task<string?> GetCountryCodeAsync(Guid companyId, CancellationToken cancellationToken = default)
            => Task.FromResult(Countries.TryGetValue(companyId, out var code) ? code : null);
        public Task<IReadOnlyList<CompanyListing>> GetBrokeragesAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken = default)
            => Task.FromResult<IReadOnlyList<CompanyListing>>([]);
        public Task<IReadOnlyList<CompanyListing>> SearchBrokeragesAsync(string namePart, int take, CancellationToken cancellationToken = default)
            => Task.FromResult<IReadOnlyList<CompanyListing>>([]);
        public Task<IReadOnlyList<ApprovedDeveloperSummary>> ListApprovedDevelopersAsync(string? search, CancellationToken cancellationToken = default)
            => Task.FromResult<IReadOnlyList<ApprovedDeveloperSummary>>([]);
        public Task<ApprovedDeveloperSummary?> GetApprovedDeveloperAsync(Guid companyId, CancellationToken cancellationToken = default)
            => Task.FromResult<ApprovedDeveloperSummary?>(null);
    }

    private sealed class StubHttpClientFactory(HttpClient client) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => client;
    }

    private sealed class StubHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => Task.FromResult(responder(request));
    }
}

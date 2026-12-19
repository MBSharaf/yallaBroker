using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.UnitTests;

public sealed class TenantContextTests
{
    [Fact]
    public void DefaultContext_ShouldBeAnonymousWithoutBypass()
    {
        var ctx = new TenantContext();

        ctx.TenantId.ShouldBeNull();
        ctx.UserId.ShouldBeNull();
        ctx.ActorType.ShouldBe(ActorType.Anonymous);
        ctx.CompanyType.ShouldBe(CompanyType.Platform);
        ctx.IsPlatformVip.ShouldBeFalse();
        ctx.IsSystemBypass.ShouldBeFalse();
        ctx.IsAuthenticated.ShouldBeFalse();
        ctx.CorrelationId.ShouldNotBeNullOrWhiteSpace();
    }

    [Fact]
    public void CompanyEmployee_WithoutTenantId_ShouldThrow()
    {
        var ctx = new TenantContext();

        Should.Throw<InvalidOperationException>(() =>
            ctx.SetAuthenticatedContext(
                tenantId: null,
                CompanyType.Developer,
                isPlatformVip: false,
                userId: Guid.CreateVersion7(),
                ActorType.CompanyEmployee));
    }

    [Fact]
    public void PlatformAdmin_WithCompanyTenantId_ShouldThrow()
    {
        var ctx = new TenantContext();

        Should.Throw<InvalidOperationException>(() =>
            ctx.SetAuthenticatedContext(
                tenantId: Guid.CreateVersion7(),
                CompanyType.Platform,
                isPlatformVip: false,
                userId: Guid.CreateVersion7(),
                ActorType.PlatformAdmin));
    }

    [Fact]
    public void IsPlatformVip_ShouldOnlyBeTrueForBrokerageCompanies()
    {
        var ctx = new TenantContext();

        ctx.SetAuthenticatedContext(Guid.CreateVersion7(), CompanyType.Developer, isPlatformVip: true, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        ctx.IsPlatformVip.ShouldBeFalse();

        ctx.SetAuthenticatedContext(Guid.CreateVersion7(), CompanyType.Brokerage, isPlatformVip: true, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        ctx.IsPlatformVip.ShouldBeTrue();
    }

    [Fact]
    public void ResetToAnonymous_ShouldClearAllPrivilegedFields()
    {
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("corr-1");
        ctx.IsSystemBypass.ShouldBeTrue();

        ctx.ResetToAnonymous();

        ctx.TenantId.ShouldBeNull();
        ctx.UserId.ShouldBeNull();
        ctx.IsSystemBypass.ShouldBeFalse();
        ctx.IsPlatformVip.ShouldBeFalse();
        ctx.ActorType.ShouldBe(ActorType.Anonymous);
    }
}

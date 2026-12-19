using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Primitives;
using Shouldly;

namespace Platform.UnitTests;

public sealed class ResultAndEntityTests
{
    [Fact]
    public void Result_SuccessAndFailureInvariants_ShouldHold()
    {
        Result<int> ok = 42;
        ok.IsSuccess.ShouldBeTrue();
        ok.Value.ShouldBe(42);

        Result<int> fail = Error.Conflict("UNIT_CONFLICT", "Unit already reserved.");
        fail.IsFailure.ShouldBeTrue();
        fail.Error.Type.ShouldBe(ErrorType.Conflict);
        Should.Throw<InvalidOperationException>(() => _ = fail.Value);
    }

    [Fact]
    public void BaseEntity_ShouldGenerateNonEmptyVersion7Guids()
    {
        var tenantId = Guid.CreateVersion7();
        var e1 = TenantSetting.Create(tenantId, "k1", "v1");
        var e2 = TenantSetting.Create(tenantId, "k2", "v2");

        e1.Id.ShouldNotBe(Guid.Empty);
        e2.Id.ShouldNotBe(Guid.Empty);
        e1.Id.ShouldNotBe(e2.Id);
        e1.Id.Version.ShouldBe(7);
    }
}

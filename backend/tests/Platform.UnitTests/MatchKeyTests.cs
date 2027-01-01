using Platform.Modules.Catalog.Domain;
using Shouldly;

namespace Platform.UnitTests;

public sealed class MatchKeyTests
{
    /// <summary>The same list is in clients/packages/core/src/unitMedia.test.ts.</summary>
    [Theory]
    [InlineData("A 1", "a-1")]
    [InlineData(" a_1 ", "a-1")]
    [InlineData("B1/101", "b1-101")]
    [InlineData("A--1.", "a-1")]
    [InlineData("نموذج أ ١", "نموذج-ا-1")]
    [InlineData("شقة", "شقه")]
    [InlineData("A1", "a1")]
    [InlineData(null, "")]
    [InlineData(" - ", "")]
    public void Of_ShouldGiveOneSpelling(string? text, string expected) => MatchKey.Of(text).ShouldBe(expected);
}

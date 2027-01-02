using Platform.Shared.Security;
using Shouldly;

namespace Platform.UnitTests;

public sealed class FailedSignInsTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2027, 1, 2, 9, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public void AnOfficeThatSignsInRight_IsNeverStopped()
    {
        var signIns = new FailedSignIns(3, new Clock());
        for (var i = 0; i < 500; i++)
        {
            signIns.Begin("office", out _).ShouldNotBeNull()(true);
        }
    }

    [Fact]
    public void WrongTries_StopTheAddressForTheRestOfTheMinute_AndNoOneElse()
    {
        var clock = new Clock();
        var signIns = new FailedSignIns(3, clock);
        for (var i = 0; i < 3; i++)
        {
            signIns.Begin("guesser", out _).ShouldNotBeNull()(false);
        }

        clock.Now += TimeSpan.FromSeconds(20);
        signIns.Begin("guesser", out var wait).ShouldBeNull();
        wait.ShouldBe(TimeSpan.FromSeconds(40));
        signIns.Begin("office", out _).ShouldNotBeNull();

        clock.Now += TimeSpan.FromSeconds(40);
        signIns.Begin("guesser", out _).ShouldNotBeNull();
    }

    [Fact]
    public void TriesAtTheSameMoment_CountBeforeTheirAnswerIsKnown()
    {
        var signIns = new FailedSignIns(3, new Clock());
        var open = Enumerable.Range(0, 10).Select(_ => signIns.Begin("guesser", out var _)).ToList();
        open.Count(finish => finish is not null).ShouldBe(3);
    }
}

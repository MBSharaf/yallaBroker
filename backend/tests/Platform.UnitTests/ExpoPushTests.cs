using System.Net;
using System.Text.Json;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.Notifications.Push;
using Shouldly;

namespace Platform.UnitTests;

/// <summary>Messages to phones: what Expo gets, what is tried again, and that no failure stays silent.</summary>
public sealed class ExpoPushTests
{
    private const string Ok = """{"data":[{"status":"ok","id":"t-1"}]}""";

    private static string Token(string name) => $"ExponentPushToken[{name}-abcdefghijkl]";

    private static PushPayload Message(
        string token = "phone",
        NotificationType type = NotificationType.NewChatMessage,
        NotificationPriority priority = NotificationPriority.Normal,
        string body = "Hello",
        PushPlatform platform = PushPlatform.Android)
        => new(Token(token), platform, "Title", body, "/portal/chat/1", type, priority, Guid.CreateVersion7());

    [Fact]
    public async Task Send_WhenChatMessage_AsksForTheChannelOfTheAppAndWakesThePhone()
    {
        var expo = new FakeExpo().Answers(Ok);
        var message = Message();

        var summary = await expo.Sender().SendBatchAsync([message]);

        summary.DeliveredCount.ShouldBe(1);
        expo.Names.ShouldBe([ExpoPushClient.HttpClientName]);
        var sent = expo.Requests.Single().Body[0];
        sent.GetProperty("to").GetString().ShouldBe(message.Token);
        sent.GetProperty("channelId").GetString().ShouldBe("yallabroker-alerts-v1");
        sent.GetProperty("priority").GetString().ShouldBe("high");
        sent.GetProperty("ttl").GetInt32().ShouldBe(86_400);
        sent.GetProperty("data").GetProperty("deepLink").GetString().ShouldBe("/portal/chat/1");
        sent.GetProperty("data").GetProperty("notificationId").GetGuid().ShouldBe(message.NotificationId);
        sent.TryGetProperty("collapseId", out _).ShouldBeFalse();
    }

    [Theory]
    [InlineData(NotificationType.HumanReply, NotificationPriority.Normal, "high")]
    [InlineData(NotificationType.LeadUpdated, NotificationPriority.Normal, "high")]
    [InlineData(NotificationType.DealStatusChanged, NotificationPriority.Normal, "high")]
    [InlineData(NotificationType.NewDeveloperPost, NotificationPriority.Normal, "default")]
    [InlineData(NotificationType.VipEarlyAccess, NotificationPriority.High, "high")]
    public async Task Send_GivesEveryTypeItsPriority(NotificationType type, NotificationPriority priority, string expected)
    {
        var expo = new FakeExpo().Answers(Ok);

        await expo.Sender().SendBatchAsync([Message(type: type, priority: priority)]);

        expo.Requests.Single().Body[0].GetProperty("priority").GetString().ShouldBe(expected);
    }

    [Fact]
    public async Task Send_WhenTextIsLong_StaysUnderTheLimitOfGoogleAndApple()
    {
        var expo = new FakeExpo().Answers(Ok);

        await expo.Sender().SendBatchAsync([Message(body: new string('م', 499) + "🏠" + new string('م', 2000), platform: PushPlatform.Ios)]);

        var body = expo.Requests.Single().Body[0].GetProperty("body").GetString()!;
        body.ShouldBe(new string('م', 499) + "…");
        expo.Requests.Single().Body[0].GetProperty("collapseId").GetString().ShouldNotBeNullOrEmpty();
    }

    [Fact]
    public async Task Send_WhenTicketsFail_LogsEachOneWithoutTheTokenAndForgetsOnlyTheDeviceThatIsGone()
    {
        var (gone, badKey) = (Message("gone"), Message("badkey"));
        var expo = new FakeExpo().Answers(JsonSerializer.Serialize(new
        {
            data = new object[]
            {
                new { status = "error", message = $"\"{gone.Token}\" is not a registered push notification recipient", details = new { error = "DeviceNotRegistered" } },
                new { status = "error", message = "Unable to retrieve the FCM server key", details = new { error = "InvalidCredentials" } }
            }
        }));

        var summary = await expo.Sender().SendBatchAsync([gone, badKey]);

        summary.DeliveredCount.ShouldBe(0);
        summary.InvalidTokens.ShouldBe([gone.Token]);
        expo.Log.All.ShouldContain("DeviceNotRegistered");
        expo.Log.All.ShouldContain("InvalidCredentials Unable to retrieve the FCM server key");
        AssertNoSecrets(expo, gone, badKey);
    }

    [Fact]
    public async Task Send_WhenExpoFailsTwice_TriesAgainAndSendsOnce()
    {
        // A timeout of HttpClient is a TaskCanceledException. It used to leave the sender and stop the outbox worker.
        var expo = new FakeExpo().Fails(new TaskCanceledException("timeout")).Answers("<html>", HttpStatusCode.BadGateway).Answers(Ok);

        var summary = await expo.Sender().SendBatchAsync([Message()]);

        summary.DeliveredCount.ShouldBe(1);
        expo.Requests.Count.ShouldBe(3);
        // The phone replaces a repeat that carries the same tag.
        expo.Requests.Select(r => r.Body[0].GetProperty("tag").GetString()).Distinct().Count().ShouldBe(1);
    }

    [Fact]
    public async Task Send_WhenExpoIsOutOfReach_GivesUpAfterTwoRetriesAndSkipsTheOtherChunks()
    {
        var expo = new FakeExpo();
        for (var i = 0; i < 3; i++)
        {
            expo.Fails(new HttpRequestException("no network"));
        }

        var summary = await expo.Sender().SendBatchAsync(Enumerable.Range(0, 150).Select(i => Message($"p{i}")).ToList());

        summary.DeliveredCount.ShouldBe(0);
        summary.InvalidTokens.ShouldBeEmpty();
        expo.Requests.Count.ShouldBe(3);
        expo.Log.All.ShouldContain("50 push message(s) were not tried");
    }

    [Fact]
    public async Task Send_WhenOneMessageIsOverTheRate_RepeatsOnlyThatOne()
    {
        var (accepted, late) = (Message("first"), Message("second"));
        var expo = new FakeExpo()
            .Answers("""{"data":[{"status":"ok","id":"t-1"},{"status":"error","message":"slow down","details":{"error":"MessageRateExceeded"}}]}""")
            .Answers(Ok);

        var summary = await expo.Sender().SendBatchAsync([accepted, late]);

        summary.DeliveredCount.ShouldBe(2);
        expo.Requests[1].Body.EnumerateArray().Select(m => m.GetProperty("to").GetString()).ShouldBe([late.Token]);
    }

    [Fact]
    public async Task Send_WhenRequestIsWrong_DoesNotRepeatItAndLogsTheReason()
    {
        var expo = new FakeExpo().Answers(
            """{"errors":[{"code":"PUSH_TOO_MANY_EXPERIENCE_IDS","message":"All push notification messages in the same request must be for the same project"}]}""",
            HttpStatusCode.BadRequest);

        await expo.Sender().SendBatchAsync([Message()]);

        expo.Requests.Count.ShouldBe(1);
        expo.Log.All.ShouldContain("PUSH_TOO_MANY_EXPERIENCE_IDS");
    }

    [Fact]
    public async Task Send_WhenServerStops_LeavesAtOnce()
    {
        var expo = new FakeExpo();
        using var stopped = new CancellationTokenSource();
        await stopped.CancelAsync();

        await Should.ThrowAsync<OperationCanceledException>(() => expo.Sender().SendBatchAsync([Message()], stopped.Token));
    }

    [Fact]
    public async Task Receipts_AreReadAfterFifteenMinutesAndForgetOnlyTheDeviceThatIsGone()
    {
        var (fine, gone, badSender) = (Message("fine"), Message("gone"), Message("sender"));
        var expo = new FakeExpo()
            .Answers("""{"data":[{"status":"ok","id":"t-1"},{"status":"ok","id":"t-2"},{"status":"ok","id":"t-3"}]}""")
            .Answers("""
                {"data":{
                  "t-1":{"status":"ok"},
                  "t-2":{"status":"error","message":"gone","details":{"error":"DeviceNotRegistered"}},
                  "t-3":{"status":"error","message":"wrong sender","details":{"error":"MismatchSenderId"}}}}
                """);
        await expo.Sender().SendBatchAsync([fine, gone, badSender]);

        expo.UtcNow = expo.UtcNow.AddMinutes(14);
        await expo.Checker().CheckDueAsync();
        expo.Requests.Count.ShouldBe(1);

        expo.UtcNow = expo.UtcNow.AddMinutes(1);
        await expo.Checker().CheckDueAsync();

        expo.Requests[1].Address.AbsoluteUri.ShouldBe("https://exp.host/--/api/v2/push/getReceipts");
        expo.Requests[1].Body.GetProperty("ids").EnumerateArray().Select(id => id.GetString()).ShouldBe(["t-1", "t-2", "t-3"]);
        expo.RemovedTokens.ShouldBe([gone.Token]);
        expo.Log.All.ShouldContain("MismatchSenderId wrong sender");
        AssertNoSecrets(expo, fine, gone, badSender);
    }

    [Fact]
    public async Task Receipts_WhenExpoHasNoneYet_AreAskedForThreeTimesAtMost()
    {
        var expo = new FakeExpo().Answers(Ok).Fails(new HttpRequestException("no network")).Answers("""{"data":{}}""").Answers("""{"data":{}}""");
        await expo.Sender().SendBatchAsync([Message()]);

        for (var i = 0; i < 5; i++)
        {
            expo.UtcNow = expo.UtcNow.AddMinutes(15);
            await expo.Checker().CheckDueAsync();
        }

        expo.Requests.Count.ShouldBe(4);
        expo.RemovedTokens.ShouldBeEmpty();
        expo.Log.All.ShouldContain("no receipt for 1");
    }

    [Fact]
    public async Task Receipts_WhenQueueIsFull_StillSendTheMessage()
    {
        var expo = new FakeExpo { Queue = new PushReceiptQueue(capacity: 1) }.Answers("""{"data":[{"status":"ok","id":"t-1"},{"status":"ok","id":"t-2"}]}""");

        var summary = await expo.Sender().SendBatchAsync([Message("a"), Message("b")]);

        summary.DeliveredCount.ShouldBe(2);
        expo.Log.All.ShouldContain("queue is full. 1 ");
    }

    private static void AssertNoSecrets(FakeExpo expo, params PushPayload[] messages)
    {
        expo.Log.All.ShouldNotContain("secret-access-token");
        foreach (var message in messages)
        {
            expo.Log.All.ShouldNotContain(message.Token);
        }
    }
}

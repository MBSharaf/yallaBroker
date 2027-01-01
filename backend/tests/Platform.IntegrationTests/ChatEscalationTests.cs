using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Chat.Application;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>A broker needs a person. Every employee who may answer has to hear about it, on the phone too.</summary>
public sealed class ChatEscalationTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task Escalate_WhenBrokerAsks_ReachesThePhoneOfEveryPermittedEmployeeOnce()
    {
        var chat = await OpenChatAsync();

        var asked = await EscalateAsync(chat, "Payment plan");
        asked.State.ShouldBe(ConversationState.WaitingForHuman);
        await Factory.DeliverOutboxAsync();
        PushedTo(chat).ShouldBe([chat.OwnerPhone, chat.AgentPhone], ignoreOrder: true);
        (await InboxAsync(chat.Agent)).ShouldContain(n => n.DeepLink == $"/portal/chat/{chat.Id}");
        (await InboxAsync(chat.Accountant)).ShouldNotContain(n => n.DeepLink == $"/portal/chat/{chat.Id}");

        // A second tap says nothing new, and keeps the reason.
        (await EscalateAsync(chat, null)).EscalationReason.ShouldBe("Payment plan");
        await Factory.DeliverOutboxAsync();
        PushedTo(chat).Count.ShouldBe(2);
        (await NoticesAsync(chat)).ShouldBe(1);

        // A broker who still waits later may remind them.
        await MakeNoticesOlderAsync(chat);
        (await EscalateAsync(chat, null)).EscalationReason.ShouldBe("Payment plan");
        await Factory.DeliverOutboxAsync();
        PushedTo(chat).Count.ShouldBe(4);
        (await NoticesAsync(chat)).ShouldBe(2);
    }

    [Fact]
    public async Task Escalate_WhenAssistantHandsOver_ReachesThePhoneOfEveryPermittedEmployeeOnce()
    {
        var chat = await OpenChatAsync();
        var keys = (await (await chat.Owner.PostAsync("/api/v1/chat/agent-config/rotate-credentials", null)).Content.ReadFromJsonAsync<RotateAiAgentCredentialsResponse>(Json))!;

        (await HandOverAsync(chat, keys, "handover-1")).Status.ShouldBe("delivered_and_escalated");
        (await HandOverAsync(chat, keys, "handover-2")).Status.ShouldBe("delivered");
        await Factory.DeliverOutboxAsync();

        PushedTo(chat).ShouldBe([chat.OwnerPhone, chat.AgentPhone], ignoreOrder: true);
    }

    private sealed record Chat(Guid Id, HttpClient Broker, HttpClient Owner, HttpClient Agent, HttpClient Accountant, string OwnerPhone, string AgentPhone);

    private async Task<Chat> OpenChatAsync()
    {
        var developer = await CreateApprovedCompanyAsync(CompanyType.Developer);
        var brokerage = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var (_, agent) = await AddEmployeeAsync(developer.Owner, "Sales Agent", "Agent");
        var (_, accountant) = await AddEmployeeAsync(developer.Owner, "Finance / Commission Manager", "Accountant");
        var started = await brokerage.Owner.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(developer.CompanyId));
        started.IsSuccessStatusCode.ShouldBeTrue(await started.Content.ReadAsStringAsync());
        var detail = (await started.Content.ReadFromJsonAsync<ConversationDetailDto>(Json))!;
        var chat = new Chat(detail.Summary.Id, brokerage.Owner, developer.Owner, agent, accountant, await PhoneAsync(developer.Owner), await PhoneAsync(agent));
        await PhoneAsync(accountant);
        return chat;
    }

    private static async Task<string> PhoneAsync(HttpClient client)
    {
        var token = $"ExponentPushToken[{Guid.NewGuid():N}]";
        (await client.PostAsJsonAsync("/api/v1/notifications/devices", new RegisterPushDeviceRequest(PushPlatform.Android, token, token))).EnsureSuccessStatusCode();
        return token;
    }

    /// <summary>Every phone that got a push about this chat. The broker of these tests has none.</summary>
    private List<string> PushedTo(Chat chat)
        => Factory.Pushes.Sent.Where(p => p.DeepLink == $"/portal/chat/{chat.Id}").Select(p => p.Token).ToList();

    private static async Task<ConversationSummaryDto> EscalateAsync(Chat chat, string? reason)
    {
        var response = await chat.Broker.PostAsJsonAsync($"/api/v1/chat/conversations/{chat.Id}/escalate", new EscalateConversationRequest(reason));
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<ConversationSummaryDto>(Json))!;
    }

    private async Task<InboundAiWebhookResult> HandOverAsync(Chat chat, RotateAiAgentCredentialsResponse keys, string idempotencyKey)
    {
        var body = JsonSerializer.Serialize(new InboundAiMessageWebhookRequest("ai.message.reply", chat.Id, TextContent: "A colleague will answer you.", RequestHumanEscalation: true), Json);
        var time = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/webhooks/ai/messages") { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        request.Headers.Add(ChatWebhookHeaders.AgentKey, keys.AgentKeyId);
        request.Headers.Add(ChatWebhookHeaders.Timestamp, time.ToString(CultureInfo.InvariantCulture));
        request.Headers.Add(ChatWebhookHeaders.Signature, new WebhookSignatureService().ComputeSignature(keys.WebhookHmacSecretOnce, time, body));
        request.Headers.Add(ChatWebhookHeaders.IdempotencyKey, idempotencyKey);
        var response = await Factory.CreateClient().SendAsync(request);
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<InboundAiWebhookResult>(Json))!;
    }

    private static async Task<IReadOnlyList<NotificationDto>> InboxAsync(HttpClient client)
        => (await client.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<NotificationDto>>("/api/v1/notifications", Json))!.Items;

    private Task<int> NoticesAsync(Chat chat) => WithMessagesAsync(chat, notices => notices.CountAsync());

    private Task MakeNoticesOlderAsync(Chat chat)
        => WithMessagesAsync(chat, notices => notices.ExecuteUpdateAsync(set => set.SetProperty(m => m.CreatedAtUtc, m => m.CreatedAtUtc.AddMinutes(-5))));

    private async Task<int> WithMessagesAsync(Chat chat, Func<IQueryable<ChatMessage>, Task<int>> work)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
        var db = scope.ServiceProvider.GetRequiredService<ChatDbContext>();
        return await work(db.ChatMessages.IgnoreQueryFilters().Where(m => m.ConversationId == chat.Id && m.SenderType == ChatSenderType.System));
    }
}

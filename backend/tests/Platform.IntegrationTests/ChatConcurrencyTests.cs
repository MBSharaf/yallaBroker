using System.Net.Http.Json;
using System.Text.Json;
using Platform.Modules.Chat.Application;
using Platform.Modules.Chat.Domain;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>Both companies write in one chat at the same moment. No message may be refused or go uncounted.</summary>
public sealed class ChatConcurrencyTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    [Fact]
    public async Task SendMessage_WhileTheOtherSideWritesAndReads_AcceptsEveryMessage()
    {
        const int messagesEach = 6;
        var developer = await CreateApprovedCompanyAsync(CompanyType.Developer);
        var brokerage = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var started = await brokerage.Owner.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(developer.CompanyId));
        var chat = $"/api/v1/chat/conversations/{await IdAsync(started)}";
        (await developer.Owner.PostAsJsonAsync($"{chat}/takeover", new { })).IsSuccessStatusCode.ShouldBeTrue();
        (await developer.Owner.PostAsync($"{chat}/read", null)).IsSuccessStatusCode.ShouldBeTrue();

        async Task<string> SendAsync(HttpClient sender, string text)
        {
            var response = await sender.PostAsJsonAsync($"{chat}/messages", new SendChatMessageRequest(ChatMessageType.Text, text));
            return response.IsSuccessStatusCode ? "accepted" : await response.Content.ReadAsStringAsync();
        }

        var results = await Task.WhenAll(Enumerable.Range(0, messagesEach).SelectMany(n => new[]
        {
            SendAsync(brokerage.Owner, $"broker {n}"),
            SendAsync(developer.Owner, $"developer {n}"),
            brokerage.Owner.PostAsync($"{chat}/read", null).ContinueWith(
                read => read.Result.IsSuccessStatusCode ? "accepted" : read.Result.StatusCode.ToString(), TaskScheduler.Default)
        }));

        results.Where(result => result != "accepted").ShouldBeEmpty();
        using var list = JsonDocument.Parse(await developer.Owner.GetStringAsync("/api/v1/chat/conversations"));
        list.RootElement.GetProperty("items")[0].GetProperty("unreadCount").GetInt32().ShouldBe(messagesEach);
    }

    private static async Task<Guid> IdAsync(HttpResponseMessage started)
    {
        using var json = JsonDocument.Parse(await started.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("summary").GetProperty("id").GetGuid();
    }
}

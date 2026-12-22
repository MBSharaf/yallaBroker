using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Platform.Modules.Chat.Application;
using Platform.Modules.Identity.Application;
using Platform.Modules.Teams.Application;
using Platform.Shared.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>Live channels must follow the same rules as the API: company, permission, data scope and a session that ends.</summary>
public sealed class LiveChatAccessTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    [Fact]
    public async Task JoinConversation_WhenCallerMayNotReadTheChat_IsRefused()
    {
        var developer = await CreateApprovedCompanyAsync(CompanyType.Developer);
        var brokerage = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var stranger = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var accountant = await AddEmployeeAsync(developer.CompanyId, developer.Owner, "Finance / Commission Manager", DataScope.Company);
        var otherBroker = await AddEmployeeAsync(brokerage.CompanyId, brokerage.Owner, "Broker", DataScope.Own);

        var started = await brokerage.Owner.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(developer.CompanyId));
        started.IsSuccessStatusCode.ShouldBeTrue(await started.Content.ReadAsStringAsync());
        var conversationId = await ConversationIdAsync(started);

        await JoinAsync(developer.Owner, conversationId);
        await JoinAsync(brokerage.Owner, conversationId);
        foreach (var refused in new[] { stranger.Owner, accountant, otherBroker })
        {
            (await refused.GetAsync($"/api/v1/chat/conversations/{conversationId}")).IsSuccessStatusCode.ShouldBeFalse();
            await Should.ThrowAsync<HubException>(() => JoinAsync(refused, conversationId));
        }
    }

    [Theory]
    [InlineData("hubs/chat")]
    [InlineData("hubs/notifications")]
    public async Task Connection_WhenTheSessionExpires_IsClosed(string hub)
    {
        var brokerage = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var token = ExpiringIn(TimeSpan.FromSeconds(6), brokerage.Owner.DefaultRequestHeaders.Authorization!.Parameter!);
        await using var connection = Connect(hub, token);
        var closed = new TaskCompletionSource();
        connection.Closed += _ =>
        {
            closed.TrySetResult();
            return Task.CompletedTask;
        };

        await connection.StartAsync();

        await closed.Task.WaitAsync(TimeSpan.FromSeconds(20));
    }

    /// <summary>The same session with less time left, so that the test does not wait a quarter of an hour.</summary>
    private static string ExpiringIn(TimeSpan time, string token)
    {
        var claims = new JwtSecurityTokenHandler().ReadJwtToken(token);
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(FoundationWebApplicationFactory.TestSigningKey));
        var payload = claims.Payload;
        payload["exp"] = DateTimeOffset.UtcNow.Add(time).ToUnixTimeSeconds();
        return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(
            new JwtHeader(new SigningCredentials(key, claims.SignatureAlgorithm)),
            payload));
    }

    private static async Task<Guid> ConversationIdAsync(HttpResponseMessage started)
    {
        using var json = System.Text.Json.JsonDocument.Parse(await started.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("summary").GetProperty("id").GetGuid();
    }

    private async Task JoinAsync(HttpClient caller, Guid conversationId)
    {
        await using var connection = Connect("hubs/chat", caller.DefaultRequestHeaders.Authorization!.Parameter!);
        await connection.StartAsync();
        await connection.InvokeAsync("JoinConversation", conversationId);
    }

    private HubConnection Connect(string hub, string token) => new HubConnectionBuilder()
        .WithUrl(new Uri(Factory.Server.BaseAddress, hub), options =>
        {
            options.Transports = HttpTransportType.LongPolling;
            options.HttpMessageHandlerFactory = _ => Factory.Server.CreateHandler();
            options.AccessTokenProvider = () => Task.FromResult<string?>(token);
        })
        .Build();

    private async Task<HttpClient> AddEmployeeAsync(Guid companyId, HttpClient owner, string roleName, DataScope scope)
    {
        var role = await RoleAsync(owner, roleName);
        var me = (await owner.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!;
        var email = NewEmail();
        string token;
        using (var services = Factory.Services.CreateScope())
        {
            services.ServiceProvider.GetRequiredService<TenantContext>()
                .SetAuthenticatedContext(companyId, me.CompanyType, me.IsPlatformVip, me.UserId, ActorType.CompanyEmployee);
            var sent = await services.ServiceProvider.GetRequiredService<ITeamManagementService>()
                .SendInvitationAsync(new SendInvitationRequest(email, "Employee", roleName, role.Id, null, scope), "127.0.0.1");
            sent.IsSuccess.ShouldBeTrue(sent.IsFailure ? sent.Error.Message : string.Empty);
            token = sent.Value.RawToken;
        }

        var accepted = await Factory.CreateClient().PostAsJsonAsync("/api/v1/team/invitations/accept", new AcceptInvitationRequest(token, Password));
        accepted.IsSuccessStatusCode.ShouldBeTrue(await accepted.Content.ReadAsStringAsync());
        return await LoginAsync(email);
    }
}

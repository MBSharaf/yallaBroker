using System.Net;
using System.Net.Http.Json;
using Platform.Modules.Identity.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>Sign-ins of one account at the same moment, from several devices or from someone who guesses.</summary>
public sealed class SignInConcurrencyTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    private const int AttemptsBeforeLockout = 5;

    [Fact]
    public async Task Login_FromSeveralDevicesAtOnce_SucceedsOnEach()
    {
        var email = await OwnerEmailAsync();

        var answers = await Task.WhenAll(Enumerable.Range(0, 6).Select(device => LoginAsync(email, Password, $"device-{device}")));

        answers.ShouldAllBe(answer => answer.StatusCode == HttpStatusCode.OK);
    }

    [Fact]
    public async Task Login_TwiceAtOnceFromANewDevice_SucceedsBothTimes()
    {
        var email = await OwnerEmailAsync();

        // Both register the device. Several rounds, because the two must meet at the same moment.
        for (var round = 0; round < 5; round++)
        {
            var answers = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => LoginAsync(email, Password, $"new-phone-{round}")));

            answers.ShouldAllBe(answer => answer.StatusCode == HttpStatusCode.OK);
        }
    }

    [Fact]
    public async Task Login_WithWrongPasswordsAtOnce_CountsEveryAttempt()
    {
        var email = await OwnerEmailAsync();

        var guesses = await Task.WhenAll(Enumerable.Range(0, AttemptsBeforeLockout).Select(n => LoginAsync(email, $"Wrong-Passw0rd-{n}", "guesser")));

        guesses.ShouldAllBe(answer => answer.StatusCode == HttpStatusCode.Unauthorized);
        var afterwards = await LoginAsync(email, Password, "owner");
        (await afterwards.Content.ReadAsStringAsync()).ShouldContain("ACCOUNT_LOCKED");
    }

    private async Task<string> OwnerEmailAsync()
    {
        var company = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        return (await company.Owner.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!.Email;
    }

    private Task<HttpResponseMessage> LoginAsync(string email, string password, string device)
    {
        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.ClientPlatform, "ios");
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.DeviceId, device);
        return client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password));
    }
}

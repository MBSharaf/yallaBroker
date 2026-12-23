using Microsoft.Extensions.Configuration;
using Platform.Api.Startup;
using Shouldly;

namespace Platform.UnitTests;

/// <summary>The server must not start for real users with the example or test settings.</summary>
public sealed class ProductionSettingsGuardTests
{
    private static readonly Dictionary<string, string?> SafeSettings = new()
    {
        ["AllowedHosts"] = "api.example.com",
        ["WEB_APP_BASE_URL"] = "https://example.com",
        ["CONTACT_EMAIL"] = "hello@example.com",
        ["JWT_SIGNING_KEY"] = "k7Qz2mVx9RtB4nLp8WsD1fGh6JcY3aEu0oIi5XvN",
        ["SQL_SERVER_CONNECTION_STRING"] = "Server=db;Database=app;User Id=yallabroker_app;Password=p9Xw2LmQ7;Encrypt=True",
    };

    [Fact]
    public void EnsureSafe_WhenSettingsAreReal_Starts()
        => Should.NotThrow(() => ProductionSettingsGuard.EnsureSafe(Settings(), isDevelopment: false));

    [Theory]
    [InlineData("JWT_SIGNING_KEY", "Change_This_Example_Key_Before_You_Deploy_It_To_Anyone_123456")]
    [InlineData("STORAGE_SECRET_KEY", "ChangeThisExample1")]
    [InlineData("STORAGE_ACCESS_KEY", "minioadmin")]
    [InlineData("AI_WEBHOOK_MASTER_ENCRYPTION_KEY", "change-this-example")]
    [InlineData("PLATFORM_ADMIN_PASSWORD", "ChangeThisExample1!")]
    [InlineData("SQL_SERVER_CONNECTION_STRING", "Server=db;Database=app;User Id=sa;Password=p9Xw2LmQ7;Encrypt=True")]
    [InlineData("SQL_SERVER_CONNECTION_STRING", "Server=db;Database=app;User Id=app;Password=ChangeThis1;Encrypt=True")]
    [InlineData("AllowedHosts", "*")]
    [InlineData("AllowedHosts", null)]
    [InlineData("WEB_APP_BASE_URL", "http://example.com")]
    [InlineData("CONTACT_EMAIL", null)]
    [InlineData("Auth:RequireHttpsCookies", "false")]
    [InlineData("Auth:RequireAdminMfa", "false")]
    [InlineData("Testing:UseSqlite", "true")]
    public void EnsureSafe_WhenSettingIsUnsafe_RefusesAndNamesItWithoutItsValue(string name, string? value)
    {
        var error = Should.Throw<InvalidOperationException>(
            () => ProductionSettingsGuard.EnsureSafe(Settings(name, value), isDevelopment: false));

        error.Message.ShouldContain(name);
        if (value is { Length: > 5 })
        {
            error.Message.ShouldNotContain(value);
        }

        Should.NotThrow(() => ProductionSettingsGuard.EnsureSafe(Settings(name, value), isDevelopment: true));
    }

    private static IConfiguration Settings(string? name = null, string? value = null)
    {
        var settings = new Dictionary<string, string?>(SafeSettings);
        if (name is not null)
        {
            settings[name] = value;
        }

        return new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
    }
}

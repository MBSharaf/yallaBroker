using Microsoft.Data.SqlClient;
using Platform.Infrastructure;
using Platform.Modules.PlatformAdmin.Application;

namespace Platform.Api.Startup;

/// <summary>
/// Outside development the server refuses to start with the example secrets from .env.example or with a
/// setting that switches a protection off. The message names the settings and never shows their values.
/// </summary>
public static class ProductionSettingsGuard
{
    private const string ExampleMarker = "change";
    private const string ExampleStorageUser = "minioadmin";

    private static readonly string[] SecretNames =
    [
        "JWT_SIGNING_KEY", "Auth:SigningKey", "STORAGE_ACCESS_KEY", "STORAGE_SECRET_KEY",
        "AI_WEBHOOK_MASTER_ENCRYPTION_KEY", "AI_DRAWINGS_HMAC_SECRET", "PLATFORM_ADMIN_PASSWORD", "SMTP_PASSWORD",
    ];

    public static void EnsureSafe(IConfiguration configuration, bool isDevelopment)
    {
        if (isDevelopment)
        {
            return;
        }

        var problems = FindProblems(configuration).ToList();
        if (problems.Count > 0)
        {
            throw new InvalidOperationException($"Unsafe settings outside Development: {string.Join("; ", problems)}.");
        }
    }

    private static IEnumerable<string> FindProblems(IConfiguration configuration)
    {
        foreach (var name in SecretNames.Where(name => IsExample(configuration[name])))
        {
            yield return $"{name} still has its example value";
        }

        var database = new SqlConnectionStringBuilder(configuration.GetSqlServerConnectionString());
        if (IsExample(database.Password))
        {
            yield return "SQL_SERVER_CONNECTION_STRING still has its example password";
        }

        if (string.Equals(database.UserID, "sa", StringComparison.OrdinalIgnoreCase))
        {
            yield return "SQL_SERVER_CONNECTION_STRING signs in as sa; use a login with only the rights the app needs";
        }

        if (configuration["AllowedHosts"] is not { Length: > 0 } hosts || hosts.Split(';').Contains("*"))
        {
            yield return "AllowedHosts must list the API's host names";
        }

        if (configuration["WEB_APP_BASE_URL"]?.StartsWith("https://", StringComparison.OrdinalIgnoreCase) != true)
        {
            yield return "WEB_APP_BASE_URL must start with https";
        }

        if (ContactMessageEmailHandler.InboxOf(configuration) is null)
        {
            yield return "CONTACT_EMAIL must be set, or messages from the contact page reach nobody";
        }

        if (!configuration.GetValue("Auth:RequireHttpsCookies", defaultValue: true))
        {
            yield return "Auth:RequireHttpsCookies must stay on";
        }

        if (!configuration.GetValue("Auth:RequireAdminMfa", defaultValue: true))
        {
            yield return "Auth:RequireAdminMfa must stay on";
        }

        if (configuration.GetValue<bool>("Testing:UseSqlite"))
        {
            yield return "Testing:UseSqlite is only for tests";
        }
    }

    private static bool IsExample(string? value)
        => value is not null
            && (value.Contains(ExampleMarker, StringComparison.OrdinalIgnoreCase)
                || string.Equals(value, ExampleStorageUser, StringComparison.OrdinalIgnoreCase));
}

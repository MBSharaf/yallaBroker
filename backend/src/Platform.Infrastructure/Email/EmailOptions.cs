using Microsoft.Extensions.Configuration;

namespace Platform.Infrastructure.Email;

public sealed class EmailOptions
{
    public string From { get; init; } = "no-reply@yallabroker.local";
    public string? SmtpHost { get; init; }
    public int SmtpPort { get; init; } = 587;
    public string? SmtpUser { get; init; }
    public string? SmtpPassword { get; init; }

    /// <summary>Without an SMTP host, Development writes each email here as an .html file.</summary>
    public string DropFolder { get; init; } = Path.Combine("App_Data", "emails");

    public static EmailOptions FromConfiguration(IConfiguration configuration) => new()
    {
        From = configuration["EMAIL_FROM"] ?? "no-reply@yallabroker.local",
        SmtpHost = string.IsNullOrWhiteSpace(configuration["SMTP_HOST"]) ? null : configuration["SMTP_HOST"],
        SmtpPort = configuration.GetValue("SMTP_PORT", 587),
        SmtpUser = configuration["SMTP_USER"],
        SmtpPassword = configuration["SMTP_PASSWORD"],
        DropFolder = configuration["EMAIL_DROP_FOLDER"] ?? Path.Combine("App_Data", "emails")
    };
}

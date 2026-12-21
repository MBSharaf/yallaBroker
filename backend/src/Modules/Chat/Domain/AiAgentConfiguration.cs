using Platform.Shared.Entities;

namespace Platform.Modules.Chat.Domain;

/// <summary>
/// Developer-isolated AI Agent credentials &amp; webhook integration settings (PART 10.5 + DOC-10).
/// Every developer owns a completely independent AgentKeyId and encrypted 256-bit HMAC secret.
/// </summary>
public sealed class AiAgentConfiguration : BaseEntity, ITenantOwned
{
    public const int DefaultTimeoutSeconds = 10;
    public const int DefaultMaxRetryAttempts = 5;
    public const string DefaultEscalationKeywords = "human,agent,sales,manager,discount,negotiate,موظف,بشري,مبيعات,تفاوض,خصم,حجز";

    public Guid TenantId { get; set; }
    public string AssistantDisplayNameEn { get; private set; } = "Developer AI Assistant";
    public string AssistantDisplayNameAr { get; private set; } = "المساعد الذكي للمطور";
    public bool IsEnabled { get; private set; } = true;
    public bool UseBuiltInSandbox { get; private set; } = true;
    public string AgentKeyId { get; private set; } = string.Empty;
    public string WebhookHmacSecretProtected { get; private set; } = string.Empty;
    public string? OutboundWebhookUrl { get; private set; }
    public int TimeoutSeconds { get; private set; } = DefaultTimeoutSeconds;
    public int MaxRetryAttempts { get; private set; } = DefaultMaxRetryAttempts;
    public string EscalationKeywordsCsv { get; private set; } = DefaultEscalationKeywords;
    public DateTime CredentialsRotatedAtUtc { get; private set; }
    public byte[] RowVersion { get; private set; } = [];

    private AiAgentConfiguration() { }

    public static AiAgentConfiguration CreateDefault(
        Guid developerTenantId,
        string developerName,
        string agentKeyId,
        string protectedHmacSecret,
        DateTime utcNow)
    {
        var cleanDev = developerName.Trim();
        return new AiAgentConfiguration
        {
            TenantId = developerTenantId,
            AssistantDisplayNameEn = $"{cleanDev} AI Assistant"[..Math.Min(cleanDev.Length + 13, 140)],
            AssistantDisplayNameAr = $"مساعد {cleanDev} الذكي"[..Math.Min(cleanDev.Length + 12, 140)],
            IsEnabled = true,
            UseBuiltInSandbox = true,
            AgentKeyId = agentKeyId,
            WebhookHmacSecretProtected = protectedHmacSecret,
            OutboundWebhookUrl = null,
            TimeoutSeconds = DefaultTimeoutSeconds,
            MaxRetryAttempts = DefaultMaxRetryAttempts,
            EscalationKeywordsCsv = DefaultEscalationKeywords,
            CredentialsRotatedAtUtc = utcNow,
            CreatedAtUtc = utcNow
        };
    }

    public void UpdateSettings(
        string assistantDisplayNameEn,
        string assistantDisplayNameAr,
        bool isEnabled,
        bool useBuiltInSandbox,
        string? outboundWebhookUrl,
        int timeoutSeconds,
        int maxRetryAttempts,
        string? escalationKeywordsCsv,
        DateTime utcNow)
    {
        AssistantDisplayNameEn = assistantDisplayNameEn.Trim()[..Math.Min(assistantDisplayNameEn.Trim().Length, 140)];
        AssistantDisplayNameAr = assistantDisplayNameAr.Trim()[..Math.Min(assistantDisplayNameAr.Trim().Length, 140)];
        IsEnabled = isEnabled;
        UseBuiltInSandbox = useBuiltInSandbox;
        OutboundWebhookUrl = string.IsNullOrWhiteSpace(outboundWebhookUrl) ? null : outboundWebhookUrl.Trim();
        TimeoutSeconds = Math.Clamp(timeoutSeconds, 3, 45);
        MaxRetryAttempts = Math.Clamp(maxRetryAttempts, 1, 8);
        EscalationKeywordsCsv = string.IsNullOrWhiteSpace(escalationKeywordsCsv)
            ? DefaultEscalationKeywords
            : escalationKeywordsCsv.Trim()[..Math.Min(escalationKeywordsCsv.Trim().Length, 600)];
        UpdatedAtUtc = utcNow;
    }

    public void RotateCredentials(string newAgentKeyId, string newProtectedHmacSecret, DateTime utcNow)
    {
        AgentKeyId = newAgentKeyId;
        WebhookHmacSecretProtected = newProtectedHmacSecret;
        CredentialsRotatedAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }
}

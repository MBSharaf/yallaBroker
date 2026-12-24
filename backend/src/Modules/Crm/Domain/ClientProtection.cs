using System.Globalization;
using System.Text;
using Platform.Shared.Entities;

namespace Platform.Modules.Crm.Domain;

/// <summary>
/// Holds a client for the company that registered them first. One row per developer, project and phone number, so the
/// unique index settles two registrations that arrive at the same moment. The row is deleted when the hold ends.
/// </summary>
public sealed class ClientProtection : IBilateralTenantOwned
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public Guid ProjectId { get; private set; }
    public string PhoneKey { get; private set; } = string.Empty;
    public Guid LeadId { get; private set; }

    /// <summary>Null while the client has an open or sold deal: the hold then has no end date.</summary>
    public DateTime? EndsAtUtc { get; private set; }

    private ClientProtection() { }

    public static ClientProtection For(Lead lead, DateTime? endsAtUtc) => new()
    {
        DeveloperTenantId = lead.DeveloperTenantId,
        BrokerageTenantId = lead.BrokerageTenantId,
        ProjectId = lead.ProjectId,
        PhoneKey = ClientPhone.KeyOf(lead.CustomerPhone),
        LeadId = lead.Id,
        EndsAtUtc = endsAtUtc
    };

    public void KeepOpen() => EndsAtUtc = null;
}

/// <summary>What a developer decides about registered clients. A developer without a row uses the defaults.</summary>
public sealed class ClientRules : ITenantOwned
{
    public const int DefaultProtectionDays = 90;
    public const int DefaultResponseHours = 24;

    /// <summary>A developer may promise a faster answer, never a slower one.</summary>
    public const int MaxResponseHours = 24;

    public Guid TenantId { get; set; }
    public int ProtectionDays { get; private set; } = DefaultProtectionDays;
    public int ResponseHours { get; private set; } = DefaultResponseHours;
    public DateTime UpdatedAtUtc { get; private set; }

    private ClientRules() { }

    public static ClientRules For(Guid tenantId) => new() { TenantId = tenantId };

    public void Change(int protectionDays, int responseHours, DateTime utcNow)
    {
        ProtectionDays = protectionDays;
        ResponseHours = responseHours;
        UpdatedAtUtc = utcNow;
    }
}

public static class ClientPhone
{
    private const string Egypt = "20";
    private const int EgyptianMobileLength = 10;

    /// <summary>One form for the ways people write the same number: 010…, +20 10…, 0020 010… and Arabic digits.</summary>
    public static string KeyOf(string phone)
    {
        var digits = new StringBuilder(phone.Length);
        foreach (var character in phone)
        {
            if (char.IsDigit(character))
            {
                digits.Append(CharUnicodeInfo.GetDecimalDigitValue(character));
            }
        }

        var number = digits.ToString();
        if (number.StartsWith("00", StringComparison.Ordinal))
        {
            number = number[2..];
        }

        var local = number.StartsWith(Egypt, StringComparison.Ordinal) ? number[Egypt.Length..] : number;
        local = local.TrimStart('0');
        return local.Length == EgyptianMobileLength && local[0] == '1' ? Egypt + local : number;
    }
}

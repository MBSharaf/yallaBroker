using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;

namespace Platform.Modules.Identity.Security;

public interface ITotpMfaService
{
    string GenerateBase32Secret();
    string ProtectSecret(string base32Secret);
    string UnprotectSecret(string protectedSecret);
    string BuildProvisioningUri(string issuer, string accountEmail, string base32Secret);
    string ComputeCode(string base32Secret, DateTime utcNow);
    bool VerifyCode(string base32Secret, string submittedCode, DateTime utcNow, int allowedStepDrift = 1);
}

/// <summary>
/// RFC 6238 TOTP (HMAC-SHA1, 6 digits, 30-second window) with DataProtection encryption at rest.
/// </summary>
public sealed class TotpMfaService(IDataProtectionProvider dataProtectionProvider) : ITotpMfaService
{
    private const string Base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private const int StepSeconds = 30;
    private readonly IDataProtector _protector = dataProtectionProvider.CreateProtector("RealEstateB2B.Identity.MfaSecret.v1");

    public string GenerateBase32Secret()
    {
        var raw = RandomNumberGenerator.GetBytes(20);
        return EncodeBase32(raw);
    }

    public string ProtectSecret(string base32Secret) => _protector.Protect(base32Secret);

    public string UnprotectSecret(string protectedSecret) => _protector.Unprotect(protectedSecret);

    public string BuildProvisioningUri(string issuer, string accountEmail, string base32Secret)
    {
        var escapedIssuer = Uri.EscapeDataString(issuer);
        var escapedAccount = Uri.EscapeDataString(accountEmail);
        return $"otpauth://totp/{escapedIssuer}:{escapedAccount}?secret={base32Secret}&issuer={escapedIssuer}&digits=6&period=30";
    }

    public string ComputeCode(string base32Secret, DateTime utcNow)
    {
        var counter = new DateTimeOffset(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc)).ToUnixTimeSeconds() / StepSeconds;
        return ComputeCodeForCounter(DecodeBase32(base32Secret), counter);
    }

    public bool VerifyCode(string base32Secret, string submittedCode, DateTime utcNow, int allowedStepDrift = 1)
    {
        if (string.IsNullOrWhiteSpace(submittedCode))
        {
            return false;
        }

        var cleaned = submittedCode.Trim().Replace(" ", string.Empty, StringComparison.Ordinal);
        if (cleaned.Length != 6 || !cleaned.All(char.IsAsciiDigit))
        {
            return false;
        }

        byte[] keyBytes;
        try
        {
            keyBytes = DecodeBase32(base32Secret);
        }
        catch (FormatException)
        {
            return false;
        }

        var currentCounter = new DateTimeOffset(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc)).ToUnixTimeSeconds() / StepSeconds;
        var submittedBytes = Encoding.ASCII.GetBytes(cleaned);

        for (var offset = -allowedStepDrift; offset <= allowedStepDrift; offset++)
        {
            var expected = ComputeCodeForCounter(keyBytes, currentCounter + offset);
            if (CryptographicOperations.FixedTimeEquals(submittedBytes, Encoding.ASCII.GetBytes(expected)))
            {
                return true;
            }
        }

        return false;
    }

    private static string ComputeCodeForCounter(byte[] key, long counter)
    {
        Span<byte> counterBytes = stackalloc byte[8];
        BinaryPrimitives.WriteInt64BigEndian(counterBytes, counter);

        var hash = HMACSHA1.HashData(key, counterBytes);
        var offset = hash[^1] & 0x0F;
        var binaryCode = ((hash[offset] & 0x7F) << 24)
            | ((hash[offset + 1] & 0xFF) << 16)
            | ((hash[offset + 2] & 0xFF) << 8)
            | (hash[offset + 3] & 0xFF);

        var otp = binaryCode % 1_000_000;
        return otp.ToString("D6", System.Globalization.CultureInfo.InvariantCulture);
    }

    private static string EncodeBase32(ReadOnlySpan<byte> data)
    {
        var sb = new StringBuilder((data.Length * 8 + 4) / 5);
        var buffer = 0;
        var bitsLeft = 0;

        foreach (var b in data)
        {
            buffer = (buffer << 8) | b;
            bitsLeft += 8;
            while (bitsLeft >= 5)
            {
                sb.Append(Base32Alphabet[(buffer >> (bitsLeft - 5)) & 31]);
                bitsLeft -= 5;
            }
        }

        if (bitsLeft > 0)
        {
            sb.Append(Base32Alphabet[(buffer << (5 - bitsLeft)) & 31]);
        }

        return sb.ToString();
    }

    private static byte[] DecodeBase32(string base32)
    {
        var cleaned = base32.Trim().TrimEnd('=').ToUpperInvariant();
        var output = new List<byte>(cleaned.Length * 5 / 8);
        var buffer = 0;
        var bitsLeft = 0;

        foreach (var c in cleaned)
        {
            var val = Base32Alphabet.IndexOf(c, StringComparison.Ordinal);
            if (val < 0)
            {
                throw new FormatException("Invalid Base32 character.");
            }

            buffer = (buffer << 5) | val;
            bitsLeft += 5;

            if (bitsLeft >= 8)
            {
                output.Add((byte)((buffer >> (bitsLeft - 8)) & 0xFF));
                bitsLeft -= 8;
            }
        }

        return [.. output];
    }
}

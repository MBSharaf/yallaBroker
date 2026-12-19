using System.Security.Cryptography;
using System.Text;

namespace Platform.Modules.Identity.Security;

public interface IPasswordHashingService
{
    string HashPassword(string plainPassword);
    bool VerifyPassword(string plainPassword, string storedHash);
    string GenerateOpaqueToken(int byteLength = 48);
    string ComputeSha256Hex(string rawValue);
}

/// <summary>
/// OWASP-compliant PBKDF2-HMAC-SHA512 password hashing (210,000 iterations)
/// and constant-time comparison using .NET 10 BCL cryptography.
/// </summary>
public sealed class PasswordHashingService : IPasswordHashingService
{
    private const int SaltSize = 16;
    private const int KeySize = 32;
    private const int Iterations = 210_000;
    private const string Prefix = "v1$pbkdf2-sha512";

    public string HashPassword(string plainPassword)
    {
        ArgumentException.ThrowIfNullOrEmpty(plainPassword);
        var salt = RandomNumberGenerator.GetBytes(SaltSize);
        var hash = Rfc2898DeriveBytes.Pbkdf2(
            plainPassword,
            salt,
            Iterations,
            HashAlgorithmName.SHA512,
            KeySize);

        return $"{Prefix}${Iterations}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }

    public bool VerifyPassword(string plainPassword, string storedHash)
    {
        if (string.IsNullOrEmpty(plainPassword) || string.IsNullOrWhiteSpace(storedHash))
        {
            return false;
        }

        var parts = storedHash.Split('$');
        if (parts.Length != 5 || $"{parts[0]}${parts[1]}" != Prefix)
        {
            return false;
        }

        if (!int.TryParse(parts[2], out var iterations) || iterations < 10_000)
        {
            return false;
        }

        try
        {
            var salt = Convert.FromBase64String(parts[3]);
            var expectedHash = Convert.FromBase64String(parts[4]);
            var actualHash = Rfc2898DeriveBytes.Pbkdf2(
                plainPassword,
                salt,
                iterations,
                HashAlgorithmName.SHA512,
                expectedHash.Length);

            return CryptographicOperations.FixedTimeEquals(actualHash, expectedHash);
        }
        catch (FormatException)
        {
            return false;
        }
    }

    public string GenerateOpaqueToken(int byteLength = 48)
    {
        var bytes = RandomNumberGenerator.GetBytes(byteLength);
        return Convert.ToBase64String(bytes)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
    }

    public string ComputeSha256Hex(string rawValue)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawValue));
        return Convert.ToHexStringLower(bytes);
    }
}

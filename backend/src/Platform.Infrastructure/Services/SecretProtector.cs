using Microsoft.AspNetCore.DataProtection;
using Platform.Shared.Contracts;

namespace Platform.Infrastructure.Services;

public sealed class SecretProtector(IDataProtectionProvider provider) : ISecretProtector
{
    private readonly IDataProtector _protector = provider.CreateProtector("Platform.Outbox.OneTimeTokens.v1");

    public string Protect(string secret) => _protector.Protect(secret);
    public string Unprotect(string protectedSecret) => _protector.Unprotect(protectedSecret);
}

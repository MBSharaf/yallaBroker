using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Platform.Modules.Identity.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;

namespace Platform.Modules.Identity.Security;

public sealed record IssuedAccessToken(string Token, DateTime ExpiresAtUtc);

public interface IJwtTokenService
{
    IssuedAccessToken IssueAccessToken(User user, Company? company, UserDevice device, DateTime utcNow);
    IssuedAccessToken IssueMfaChallengeToken(Guid userId, string deviceIdentifier, string clientPlatform, DateTime utcNow);
    (Guid UserId, string DeviceIdentifier, string ClientPlatform)? ValidateMfaChallengeToken(string token);
    TokenValidationParameters BuildValidationParameters();
}

public sealed class JwtTokenService(IOptions<AuthOptions> options) : IJwtTokenService
{
    private const string MfaChallengePurpose = "mfa_challenge";
    private const string AccessTokenPurpose = "access_token";

    private readonly AuthOptions _options = options.Value;
    private readonly JwtSecurityTokenHandler _handler = new() { MapInboundClaims = false };

    public IssuedAccessToken IssueAccessToken(User user, Company? company, UserDevice device, DateTime utcNow)
    {
        var actorType = user.IsPlatformUser ? ActorType.PlatformAdmin : ActorType.CompanyEmployee;
        var companyType = user.IsPlatformUser
            ? CompanyType.Platform
            : company?.CompanyType ?? CompanyType.Platform;
        var isPlatformVip = !user.IsPlatformUser && company is { CompanyType: CompanyType.Brokerage, IsPlatformVip: true };

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new(JwtRegisteredClaimNames.Name, user.FullName),
            new(JwtRegisteredClaimNames.Jti, Guid.CreateVersion7().ToString("N")),
            new("token_use", AccessTokenPurpose),
            new(PlatformClaimTypes.ActorType, actorType.ToString()),
            new(PlatformClaimTypes.CompanyType, companyType.ToString()),
            new(PlatformClaimTypes.IsPlatformVip, isPlatformVip ? "true" : "false"),
            new(PlatformClaimTypes.SecurityStamp, user.SecurityStamp),
            new(PlatformClaimTypes.SessionId, device.Id.ToString()),
            new(PlatformClaimTypes.DeviceId, device.DeviceIdentifier),
            new(PlatformClaimTypes.IsCompanyOwner, user.IsCompanyOwner ? "true" : "false")
        };

        if (!user.IsPlatformUser && user.CompanyId.HasValue)
        {
            claims.Add(new Claim(PlatformClaimTypes.TenantId, user.CompanyId.Value.ToString()));
        }

        if (company is not null)
        {
            claims.Add(new Claim(PlatformClaimTypes.CompanyStatus, company.Status.ToString()));
        }

        if (user.IsPlatformUser && !string.IsNullOrWhiteSpace(user.PlatformRole))
        {
            claims.Add(new Claim(ClaimTypes.Role, user.PlatformRole));
        }

        var expires = utcNow.AddMinutes(_options.AccessTokenMinutes);
        var token = SignToken(claims, utcNow, expires);
        return new IssuedAccessToken(token, expires);
    }

    public IssuedAccessToken IssueMfaChallengeToken(Guid userId, string deviceIdentifier, string clientPlatform, DateTime utcNow)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, userId.ToString()),
            new("token_use", MfaChallengePurpose),
            new(PlatformClaimTypes.DeviceId, deviceIdentifier),
            new("client_platform", UserDevice.NormalizePlatform(clientPlatform)),
            new(JwtRegisteredClaimNames.Jti, Guid.CreateVersion7().ToString("N"))
        };

        var expires = utcNow.AddMinutes(_options.MfaChallengeMinutes);
        var token = SignToken(claims, utcNow, expires);
        return new IssuedAccessToken(token, expires);
    }

    public (Guid UserId, string DeviceIdentifier, string ClientPlatform)? ValidateMfaChallengeToken(string token)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return null;
        }

        try
        {
            var parameters = BuildValidationParameters();
            var principal = _handler.ValidateToken(token, parameters, out _);
            if (principal.FindFirstValue("token_use") != MfaChallengePurpose)
            {
                return null;
            }

            var sub = principal.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? principal.FindFirstValue(ClaimTypes.NameIdentifier);
            var deviceId = principal.FindFirstValue(PlatformClaimTypes.DeviceId);
            var platform = principal.FindFirstValue("client_platform") ?? "web";

            if (!Guid.TryParse(sub, out var userId) || string.IsNullOrWhiteSpace(deviceId))
            {
                return null;
            }

            return (userId, deviceId, platform);
        }
        catch (SecurityTokenException)
        {
            return null;
        }
        catch (ArgumentException)
        {
            return null;
        }
    }

    public TokenValidationParameters BuildValidationParameters()
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_options.SigningKey));
        return new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = _options.Issuer,
            ValidateAudience = true,
            ValidAudience = _options.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = key,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(15),
            NameClaimType = JwtRegisteredClaimNames.Name,
            RoleClaimType = ClaimTypes.Role
        };
    }

    private string SignToken(IEnumerable<Claim> claims, DateTime notBeforeUtc, DateTime expiresUtc)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_options.SigningKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var descriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),
            Issuer = _options.Issuer,
            Audience = _options.Audience,
            NotBefore = notBeforeUtc,
            Expires = expiresUtc,
            SigningCredentials = creds
        };

        var securityToken = _handler.CreateToken(descriptor);
        return _handler.WriteToken(securityToken);
    }
}

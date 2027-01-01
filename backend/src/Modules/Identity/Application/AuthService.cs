using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Identity.Application;

public sealed record AuthServiceResult(
    bool RequiresMfa,
    string? MfaChallengeToken,
    DateTime? MfaChallengeExpiresAtUtc,
    string ClientPlatform,
    AuthTokensPayload? Tokens);

public interface IAuthService
{
    Task<Result<AuthServiceResult>> LoginAsync(
        LoginRequest request,
        string clientPlatform,
        string? deviceIdentifier,
        string? ipAddress,
        string? userAgent,
        CancellationToken cancellationToken = default);

    Task<Result<AuthServiceResult>> CompleteMfaChallengeAsync(
        MfaChallengeRequest request,
        string? ipAddress,
        string? userAgent,
        CancellationToken cancellationToken = default);

    Task<Result<AuthTokensPayload>> RefreshAsync(
        string rawRefreshToken,
        string clientPlatform,
        string? ipAddress,
        CancellationToken cancellationToken = default);

    Task<Result> LogoutAsync(
        Guid userId,
        Guid sessionDeviceId,
        string? ipAddress,
        CancellationToken cancellationToken = default);

    Task<Result<MfaSetupResponse>> BeginMfaSetupAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<Result> VerifyAndEnableMfaAsync(Guid userId, string code, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> DisableMfaAsync(Guid userId, MfaDisableRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> VerifyEmailAsync(string rawToken, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> ResendEmailVerificationAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<Result<string?>> ForgotPasswordAsync(string email, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> ResetPasswordAsync(ResetPasswordRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result<IReadOnlyList<ActiveSessionDto>>> GetActiveSessionsAsync(Guid userId, Guid currentDeviceId, CancellationToken cancellationToken = default);
    Task<Result> RevokeSessionAsync(Guid userId, Guid targetDeviceId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result<IReadOnlyList<LoginActivityDto>>> GetLoginActivityAsync(Guid userId, int limit, CancellationToken cancellationToken = default);
    Task<Result<CurrentUserDto>> GetCurrentUserAsync(Guid userId, CancellationToken cancellationToken = default);
}

public sealed class AuthService(
    IdentityDbContext db,
    IPasswordHashingService passwordHasher,
    IJwtTokenService jwtService,
    ITotpMfaService totpService,
    ISecretProtector secretProtector,
    IDateTimeProvider clock,
    IOptions<AuthOptions> authOptions,
    IPushDeviceRevoker? pushRevoker = null) : IAuthService
{
    private const int MaxActiveSessions = 50;
    private const string TotpIssuer = "RealEstateB2B";
    private readonly AuthOptions _options = authOptions.Value;

    public Task<Result<AuthServiceResult>> LoginAsync(
        LoginRequest request,
        string clientPlatform,
        string? deviceIdentifier,
        string? ipAddress,
        string? userAgent,
        CancellationToken cancellationToken = default)
        => db.RetryOnConflictAsync(() => TryLoginAsync(request, clientPlatform, deviceIdentifier, ipAddress, userAgent, cancellationToken), cancellationToken, IdentityDbContext.UserDeviceIndex);

    private async Task<Result<AuthServiceResult>> TryLoginAsync(
        LoginRequest request,
        string clientPlatform,
        string? deviceIdentifier,
        string? ipAddress,
        string? userAgent,
        CancellationToken cancellationToken)
    {
        var utcNow = clock.UtcNow;
        var platform = UserDevice.NormalizePlatform(clientPlatform);
        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        var effectiveDeviceId = ResolveDeviceIdentifier(platform, deviceIdentifier);

        var user = await db.Users
            .Include(u => u.Company)
            .FirstOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail, cancellationToken);

        if (user is null)
        {
            db.LoginActivities.Add(LoginActivity.Record(null, null, request.Email, platform, effectiveDeviceId, ipAddress, userAgent, LoginOutcome.UserNotFound, utcNow));
            await db.SaveChangesAsync(cancellationToken);
            return Result<AuthServiceResult>.Failure(Error.Unauthorized("INVALID_CREDENTIALS", "Invalid email or password."));
        }

        if (user.Status != UserStatus.Active)
        {
            db.LoginActivities.Add(LoginActivity.Record(user.Id, user.CompanyId, request.Email, platform, effectiveDeviceId, ipAddress, userAgent, LoginOutcome.AccountDisabled, utcNow));
            await db.SaveChangesAsync(cancellationToken);
            return Result<AuthServiceResult>.Failure(Error.Forbidden("ACCOUNT_DISABLED", "This user account has been deactivated."));
        }

        if (user.Company is { Status: CompanyStatus.Suspended })
        {
            db.LoginActivities.Add(LoginActivity.Record(user.Id, user.CompanyId, request.Email, platform, effectiveDeviceId, ipAddress, userAgent, LoginOutcome.CompanySuspended, utcNow));
            await db.SaveChangesAsync(cancellationToken);
            return Result<AuthServiceResult>.Failure(Error.Forbidden("COMPANY_SUSPENDED", "This company account is currently suspended."));
        }

        if (user.IsLockedOut(utcNow))
        {
            db.LoginActivities.Add(LoginActivity.Record(user.Id, user.CompanyId, request.Email, platform, effectiveDeviceId, ipAddress, userAgent, LoginOutcome.AccountLocked, utcNow));
            db.AddAuditEntry(clock, new AuditEntry("AUTH_LOGIN_BLOCKED_LOCKED", "User", user.Id.ToString(), null, null, AuditOperationResult.Denied, ipAddress, user.CompanyId, ResolveActorType(user)), user.Id);
            await db.SaveChangesAsync(cancellationToken);
            return Result<AuthServiceResult>.Failure(Error.Unauthorized("ACCOUNT_LOCKED", "Account is temporarily locked due to repeated failed login attempts. Please try again later."));
        }

        if (!passwordHasher.VerifyPassword(request.Password, user.PasswordHash))
        {
            var justLocked = user.RecordFailedLogin(utcNow, _options.MaxFailedLoginAttempts, _options.LockoutMinutes);
            var outcome = justLocked ? LoginOutcome.AccountLocked : LoginOutcome.InvalidCredentials;
            db.LoginActivities.Add(LoginActivity.Record(user.Id, user.CompanyId, request.Email, platform, effectiveDeviceId, ipAddress, userAgent, outcome, utcNow));
            if (justLocked)
            {
                db.AddAuditEntry(clock, new AuditEntry("AUTH_ACCOUNT_LOCKED", "User", user.Id.ToString(), null, AuditJson.Serialize(new { failedCount = user.FailedLoginCount, lockoutEndUtc = user.LockoutEndUtc }), AuditOperationResult.Denied, ipAddress, user.CompanyId, ResolveActorType(user)), user.Id);
            }

            await db.SaveChangesAsync(cancellationToken);
            var errCode = justLocked ? "ACCOUNT_LOCKED" : "INVALID_CREDENTIALS";
            var errMsg = justLocked
                ? "Account has been temporarily locked due to too many failed login attempts."
                : "Invalid email or password.";
            return Result<AuthServiceResult>.Failure(Error.Unauthorized(errCode, errMsg));
        }

        // MFA Enforcement
        if (user.MfaEnabled && !string.IsNullOrWhiteSpace(user.MfaSecretProtected))
        {
            if (string.IsNullOrWhiteSpace(request.MfaCode))
            {
                var challenge = jwtService.IssueMfaChallengeToken(user.Id, effectiveDeviceId, platform, utcNow);
                db.LoginActivities.Add(LoginActivity.Record(user.Id, user.CompanyId, request.Email, platform, effectiveDeviceId, ipAddress, userAgent, LoginOutcome.MfaRequired, utcNow));
                await db.SaveChangesAsync(cancellationToken);
                return Result<AuthServiceResult>.Success(new AuthServiceResult(
                    RequiresMfa: true,
                    MfaChallengeToken: challenge.Token,
                    MfaChallengeExpiresAtUtc: challenge.ExpiresAtUtc,
                    ClientPlatform: platform,
                    Tokens: null));
            }

            var secret = totpService.UnprotectSecret(user.MfaSecretProtected);
            if (!totpService.VerifyCode(secret, request.MfaCode, utcNow))
            {
                return await RejectMfaCodeAsync(user, platform, effectiveDeviceId, ipAddress, userAgent, utcNow, cancellationToken);
            }
        }

        var payload = await IssueNewSessionAsync(user, platform, effectiveDeviceId, request.DeviceName, ipAddress, userAgent, utcNow, cancellationToken);
        return Result<AuthServiceResult>.Success(new AuthServiceResult(false, null, null, platform, payload));
    }

    public Task<Result<AuthServiceResult>> CompleteMfaChallengeAsync(
        MfaChallengeRequest request,
        string? ipAddress,
        string? userAgent,
        CancellationToken cancellationToken = default)
        => db.RetryOnConflictAsync(() => TryCompleteMfaChallengeAsync(request, ipAddress, userAgent, cancellationToken), cancellationToken, IdentityDbContext.UserDeviceIndex);

    private async Task<Result<AuthServiceResult>> TryCompleteMfaChallengeAsync(
        MfaChallengeRequest request,
        string? ipAddress,
        string? userAgent,
        CancellationToken cancellationToken)
    {
        var utcNow = clock.UtcNow;
        var parsed = jwtService.ValidateMfaChallengeToken(request.MfaChallengeToken);
        if (parsed is null)
        {
            return Result<AuthServiceResult>.Failure(Error.Unauthorized("MFA_CHALLENGE_INVALID", "Invalid or expired MFA challenge token."));
        }

        var (userId, deviceIdentifier, platform) = parsed.Value;
        var user = await db.Users.Include(u => u.Company).FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null || user.Status != UserStatus.Active || !user.MfaEnabled || string.IsNullOrWhiteSpace(user.MfaSecretProtected))
        {
            return Result<AuthServiceResult>.Failure(Error.Unauthorized("MFA_CHALLENGE_INVALID", "Invalid MFA session state."));
        }

        if (user.Company is { Status: CompanyStatus.Suspended })
        {
            return Result<AuthServiceResult>.Failure(Error.Forbidden("COMPANY_SUSPENDED", "This company account is currently suspended."));
        }

        if (user.IsLockedOut(utcNow))
        {
            return Result<AuthServiceResult>.Failure(Error.Unauthorized("ACCOUNT_LOCKED", "Account is temporarily locked due to repeated failed login attempts. Please try again later."));
        }

        var secret = totpService.UnprotectSecret(user.MfaSecretProtected);
        if (!totpService.VerifyCode(secret, request.MfaCode, utcNow))
        {
            return await RejectMfaCodeAsync(user, platform, deviceIdentifier, ipAddress, userAgent, utcNow, cancellationToken);
        }

        var payload = await IssueNewSessionAsync(user, platform, deviceIdentifier, request.DeviceName, ipAddress, userAgent, utcNow, cancellationToken);
        return Result<AuthServiceResult>.Success(new AuthServiceResult(false, null, null, platform, payload));
    }

    /// <summary>Wrong codes count toward the same lockout as wrong passwords, so codes cannot be guessed.</summary>
    private async Task<Result<AuthServiceResult>> RejectMfaCodeAsync(
        User user,
        string platform,
        string deviceIdentifier,
        string? ipAddress,
        string? userAgent,
        DateTime utcNow,
        CancellationToken cancellationToken)
    {
        var justLocked = user.RecordFailedLogin(utcNow, _options.MaxFailedLoginAttempts, _options.LockoutMinutes);
        db.LoginActivities.Add(LoginActivity.Record(user.Id, user.CompanyId, user.Email, platform, deviceIdentifier, ipAddress, userAgent, justLocked ? LoginOutcome.AccountLocked : LoginOutcome.MfaFailed, utcNow));
        if (justLocked)
        {
            db.AddAuditEntry(clock, new AuditEntry("AUTH_ACCOUNT_LOCKED", "User", user.Id.ToString(), null, AuditJson.Serialize(new { reason = "MFA_FAILURES" }), AuditOperationResult.Denied, ipAddress, user.CompanyId, ResolveActorType(user)), user.Id);
        }

        await db.SaveChangesAsync(cancellationToken);
        return Result<AuthServiceResult>.Failure(justLocked
            ? Error.Unauthorized("ACCOUNT_LOCKED", "Account has been temporarily locked due to too many failed login attempts.")
            : Error.Unauthorized("MFA_INVALID_CODE", "Invalid authenticator verification code."));
    }

    public Task<Result<AuthTokensPayload>> RefreshAsync(
        string rawRefreshToken,
        string clientPlatform,
        string? ipAddress,
        CancellationToken cancellationToken = default)
        => db.RetryOnConflictAsync(() => TryRefreshAsync(rawRefreshToken, clientPlatform, ipAddress, cancellationToken), cancellationToken);

    /// <summary>A phone whose session ended must not go on receiving the notifications of that account.</summary>
    private Task StopPushesAsync(Guid userId, UserDevice device, CancellationToken cancellationToken)
        => pushRevoker?.RevokeForUserDeviceAsync(userId, device.DeviceIdentifier, cancellationToken) ?? Task.CompletedTask;

    private async Task<Result<AuthTokensPayload>> TryRefreshAsync(
        string rawRefreshToken,
        string clientPlatform,
        string? ipAddress,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken))
        {
            return Result<AuthTokensPayload>.Failure(Error.Unauthorized("REFRESH_TOKEN_MISSING", "Refresh token is required."));
        }

        var utcNow = clock.UtcNow;
        var tokenHash = passwordHasher.ComputeSha256Hex(rawRefreshToken.Trim());

        var existingToken = await db.RefreshTokens
            .Include(rt => rt.User)
            .ThenInclude(u => u!.Company)
            .Include(rt => rt.Device)
            .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);

        if (existingToken is null || existingToken.User is null || existingToken.Device is null)
        {
            return Result<AuthTokensPayload>.Failure(Error.Unauthorized("REFRESH_TOKEN_INVALID", "Invalid refresh token."));
        }

        var user = existingToken.User;
        var device = existingToken.Device;

        // REFRESH TOKEN REUSE DETECTION (Compromised/Stolen Token Replay Protection)
        if (existingToken.IsRevoked)
        {
            var familyTokens = await db.RefreshTokens
                .Where(rt => rt.TokenFamilyId == existingToken.TokenFamilyId && rt.RevokedAtUtc == null)
                .ToListAsync(cancellationToken);

            foreach (var ft in familyTokens)
            {
                ft.Revoke(utcNow, "REFRESH_TOKEN_REUSE_DETECTED");
            }

            device.Revoke(utcNow);
            user.RotateSecurityStamp();

            db.AddAuditEntry(
                clock,
                new AuditEntry(
                    "SECURITY_REFRESH_TOKEN_REUSE_DETECTED",
                    "RefreshToken",
                    existingToken.Id.ToString(),
                    null,
                    AuditJson.Serialize(new { tokenFamilyId = existingToken.TokenFamilyId, deviceId = device.Id }),
                    AuditOperationResult.Denied,
                    ipAddress,
                    user.CompanyId,
                    ResolveActorType(user)),
                user.Id);

            await db.SaveChangesAsync(cancellationToken);
            await StopPushesAsync(user.Id, device, cancellationToken);
            return Result<AuthTokensPayload>.Failure(Error.Unauthorized("REFRESH_TOKEN_REUSE_DETECTED", "Session compromised. All tokens in this session family have been revoked."));
        }

        if (existingToken.IsExpired(utcNow) || device.IsRevoked || user.Status != UserStatus.Active || user.Company is { Status: CompanyStatus.Suspended })
        {
            existingToken.Revoke(utcNow, "SESSION_EXPIRED_OR_INVALID");
            await db.SaveChangesAsync(cancellationToken);
            await StopPushesAsync(user.Id, device, cancellationToken);
            return Result<AuthTokensPayload>.Failure(Error.Unauthorized("SESSION_EXPIRED", "Session has expired or been revoked."));
        }

        // Rotate refresh token within the same family
        var platform = UserDevice.NormalizePlatform(string.IsNullOrWhiteSpace(clientPlatform) ? device.ClientPlatform : clientPlatform);
        var refreshDays = platform == "web" ? _options.WebRefreshTokenDays : _options.MobileRefreshTokenDays;
        var newRawRefresh = passwordHasher.GenerateOpaqueToken(48);
        var newRefreshHash = passwordHasher.ComputeSha256Hex(newRawRefresh);
        var newRefreshExpires = utcNow.AddDays(refreshDays);

        var replacement = RefreshToken.Create(
            user.Id,
            user.CompanyId,
            device.Id,
            existingToken.TokenFamilyId,
            newRefreshHash,
            utcNow,
            newRefreshExpires,
            ipAddress);

        existingToken.Revoke(utcNow, "ROTATED", replacement.Id);
        device.Touch(null, device.UserAgent, ipAddress, utcNow);
        db.RefreshTokens.Add(replacement);

        var access = jwtService.IssueAccessToken(user, user.Company, device, utcNow);
        var csrfToken = passwordHasher.GenerateOpaqueToken(24);
        await db.SaveChangesAsync(cancellationToken);

        return Result<AuthTokensPayload>.Success(new AuthTokensPayload(
            access.Token,
            access.ExpiresAtUtc,
            newRawRefresh,
            newRefreshExpires,
            csrfToken,
            device.Id,
            MapCurrentUser(user)));
    }

    public async Task<Result> LogoutAsync(
        Guid userId,
        Guid sessionDeviceId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var utcNow = clock.UtcNow;
        var device = await db.UserDevices.FirstOrDefaultAsync(d => d.Id == sessionDeviceId && d.UserId == userId, cancellationToken);
        if (device is not null)
        {
            device.Revoke(utcNow);
            var activeTokens = await db.RefreshTokens
                .Where(rt => rt.DeviceId == device.Id && rt.RevokedAtUtc == null)
                .ToListAsync(cancellationToken);
            foreach (var rt in activeTokens)
            {
                rt.Revoke(utcNow, "USER_LOGOUT");
            }

            db.AddAuditEntry(clock, new AuditEntry("AUTH_LOGOUT", "UserDevice", device.Id.ToString(), null, null, AuditOperationResult.Success, ipAddress, device.TenantId), userId);
            await db.SaveChangesAsync(cancellationToken);
            if (pushRevoker is not null)
            {
                await pushRevoker.RevokeForUserDeviceAsync(userId, device.DeviceIdentifier, cancellationToken);
            }
        }

        return Result.Success();
    }

    public async Task<Result<MfaSetupResponse>> BeginMfaSetupAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null)
        {
            return Result<MfaSetupResponse>.Failure(Error.NotFound("USER_NOT_FOUND", "User not found."));
        }

        var secret = totpService.GenerateBase32Secret();
        user.BeginMfaSetup(totpService.ProtectSecret(secret));
        await db.SaveChangesAsync(cancellationToken);

        var uri = totpService.BuildProvisioningUri(TotpIssuer, user.Email, secret);
        return Result<MfaSetupResponse>.Success(new MfaSetupResponse(secret, uri));
    }

    public async Task<Result> VerifyAndEnableMfaAsync(Guid userId, string code, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null)
        {
            return Result.Failure(Error.NotFound("USER_NOT_FOUND", "User not found."));
        }

        if (string.IsNullOrWhiteSpace(user.MfaPendingSecretProtected))
        {
            return Result.Failure(Error.Validation("MFA_NOT_INITIALIZED", "Start MFA setup before verifying a code."));
        }

        var pendingSecret = totpService.UnprotectSecret(user.MfaPendingSecretProtected);
        if (!totpService.VerifyCode(pendingSecret, code, clock.UtcNow))
        {
            return Result.Failure(Error.Validation("MFA_INVALID_CODE", "Invalid TOTP verification code."));
        }

        user.ConfirmMfaSetup();
        db.AddAuditEntry(clock, new AuditEntry("AUTH_MFA_ENABLED", "User", user.Id.ToString(), null, AuditJson.Serialize(new { mfaEnabled = true }), AuditOperationResult.Success, ipAddress, user.CompanyId, ResolveActorType(user)), user.Id);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> DisableMfaAsync(Guid userId, MfaDisableRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null)
        {
            return Result.Failure(Error.NotFound("USER_NOT_FOUND", "User not found."));
        }

        if (user.IsPlatformUser && _options.RequireAdminMfa)
        {
            return Result.Failure(Error.Conflict("MFA_REQUIRED_FOR_ADMINS", "Two-step sign-in is required for platform admins and cannot be turned off."));
        }

        if (!passwordHasher.VerifyPassword(request.CurrentPassword, user.PasswordHash))
        {
            return Result.Failure(Error.Unauthorized("INVALID_CREDENTIALS", "Current password is incorrect."));
        }

        if (user.MfaEnabled && !string.IsNullOrWhiteSpace(user.MfaSecretProtected))
        {
            var secret = totpService.UnprotectSecret(user.MfaSecretProtected);
            if (!totpService.VerifyCode(secret, request.Code, clock.UtcNow))
            {
                return Result.Failure(Error.Validation("MFA_INVALID_CODE", "Invalid TOTP verification code."));
            }
        }

        user.DisableMfa();
        db.AddAuditEntry(clock, new AuditEntry("AUTH_MFA_DISABLED", "User", user.Id.ToString(), AuditJson.Serialize(new { mfaEnabled = true }), AuditJson.Serialize(new { mfaEnabled = false }), AuditOperationResult.Success, ipAddress, user.CompanyId, ResolveActorType(user)), user.Id);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> VerifyEmailAsync(string rawToken, string? ipAddress, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(rawToken))
        {
            return Result.Failure(Error.Validation("TOKEN_REQUIRED", "Verification token is required."));
        }

        var utcNow = clock.UtcNow;
        var hash = passwordHasher.ComputeSha256Hex(rawToken.Trim());
        var token = await db.UserActionTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == hash && t.Purpose == UserActionTokenPurpose.EmailVerification, cancellationToken);

        if (token is null || token.User is null || !token.IsUsable(utcNow))
        {
            return Result.Failure(Error.Validation("EMAIL_TOKEN_INVALID", "Email verification link is invalid or expired."));
        }

        token.MarkConsumed(utcNow);
        token.User.ConfirmEmail();
        db.AddAuditEntry(clock, new AuditEntry("AUTH_EMAIL_VERIFIED", "User", token.User.Id.ToString(), null, AuditJson.Serialize(new { emailConfirmed = true }), AuditOperationResult.Success, ipAddress, token.User.CompanyId, ResolveActorType(token.User)), token.User.Id);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ResendEmailVerificationAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null)
        {
            return Result.Failure(Error.NotFound("USER_NOT_FOUND", "User not found."));
        }

        if (user.EmailConfirmed)
        {
            return Result.Failure(Error.Conflict("EMAIL_ALREADY_CONFIRMED", "This email is already confirmed."));
        }

        var utcNow = clock.UtcNow;
        var rawToken = passwordHasher.GenerateOpaqueToken(32);
        var token = UserActionToken.Create(
            user.Id,
            user.CompanyId,
            UserActionTokenPurpose.EmailVerification,
            passwordHasher.ComputeSha256Hex(rawToken),
            utcNow,
            utcNow.AddHours(_options.EmailVerificationHours));

        db.UserActionTokens.Add(token);
        db.AddOutboxEvent(new EmailVerificationRequestedDomainEvent(Guid.CreateVersion7(), user.Id, user.Email, token.Id, secretProtector.Protect(rawToken), token.ExpiresAtUtc, utcNow), user.CompanyId);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result<string?>> ForgotPasswordAsync(string email, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var utcNow = clock.UtcNow;
        var normalized = email.Trim().ToUpperInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalized && u.Status == UserStatus.Active, cancellationToken);
        if (user is null)
        {
            return Result<string?>.Success(null);
        }

        var rawToken = passwordHasher.GenerateOpaqueToken(32);
        var token = UserActionToken.Create(
            user.Id,
            user.CompanyId,
            UserActionTokenPurpose.PasswordReset,
            passwordHasher.ComputeSha256Hex(rawToken),
            utcNow,
            utcNow.AddMinutes(_options.PasswordResetMinutes));

        db.UserActionTokens.Add(token);
        db.AddOutboxEvent(new PasswordResetRequestedDomainEvent(Guid.CreateVersion7(), user.Id, user.Email, token.Id, secretProtector.Protect(rawToken), token.ExpiresAtUtc, utcNow), user.CompanyId);
        db.AddAuditEntry(clock, new AuditEntry("AUTH_PASSWORD_RESET_REQUESTED", "User", user.Id.ToString(), null, null, AuditOperationResult.Success, ipAddress, user.CompanyId, ResolveActorType(user)), user.Id);
        await db.SaveChangesAsync(cancellationToken);

        return Result<string?>.Success(rawToken);
    }

    public async Task<Result> ResetPasswordAsync(ResetPasswordRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var utcNow = clock.UtcNow;
        var hash = passwordHasher.ComputeSha256Hex(request.Token.Trim());
        var token = await db.UserActionTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == hash && t.Purpose == UserActionTokenPurpose.PasswordReset, cancellationToken);

        if (token is null || token.User is null || !token.IsUsable(utcNow))
        {
            return Result.Failure(Error.Validation("RESET_TOKEN_INVALID", "Password reset token is invalid or expired."));
        }

        var user = token.User;
        token.MarkConsumed(utcNow);
        user.ChangePassword(passwordHasher.HashPassword(request.NewPassword));

        // Revoke ALL active devices and refresh tokens across Web & Mobile
        var activeTokens = await db.RefreshTokens.Where(rt => rt.UserId == user.Id && rt.RevokedAtUtc == null).ToListAsync(cancellationToken);
        foreach (var rt in activeTokens)
        {
            rt.Revoke(utcNow, "PASSWORD_RESET");
        }

        var activeDevices = await db.UserDevices.Where(d => d.UserId == user.Id && !d.IsRevoked).ToListAsync(cancellationToken);
        foreach (var d in activeDevices)
        {
            d.Revoke(utcNow);
        }

        db.AddAuditEntry(clock, new AuditEntry("AUTH_PASSWORD_RESET_COMPLETED", "User", user.Id.ToString(), null, AuditJson.Serialize(new { allSessionsRevoked = true }), AuditOperationResult.Success, ipAddress, user.CompanyId, ResolveActorType(user)), user.Id);
        await db.SaveChangesAsync(cancellationToken);
        if (pushRevoker is not null)
        {
            await pushRevoker.RevokeAllForUserAsync(user.Id, cancellationToken);
        }

        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<ActiveSessionDto>>> GetActiveSessionsAsync(Guid userId, Guid currentDeviceId, CancellationToken cancellationToken = default)
    {
        var devices = await db.UserDevices
            .AsNoTracking()
            .Where(d => d.UserId == userId && !d.IsRevoked)
            .OrderByDescending(d => d.LastSeenAtUtc)
            .Take(MaxActiveSessions)
            .Select(d => new ActiveSessionDto(
                d.Id,
                d.DeviceIdentifier,
                d.ClientPlatform,
                d.DeviceName,
                d.LastIpAddress,
                d.LastSeenAtUtc,
                d.Id == currentDeviceId))
            .ToListAsync(cancellationToken);

        return Result<IReadOnlyList<ActiveSessionDto>>.Success(devices);
    }

    public async Task<Result> RevokeSessionAsync(Guid userId, Guid targetDeviceId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var utcNow = clock.UtcNow;
        var device = await db.UserDevices.FirstOrDefaultAsync(d => d.Id == targetDeviceId && d.UserId == userId, cancellationToken);
        if (device is null)
        {
            return Result.Failure(Error.NotFound("SESSION_NOT_FOUND", "Active session not found."));
        }

        device.Revoke(utcNow);
        var activeTokens = await db.RefreshTokens
            .Where(rt => rt.DeviceId == device.Id && rt.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var rt in activeTokens)
        {
            rt.Revoke(utcNow, "REMOTE_SESSION_REVOKED");
        }

        db.AddAuditEntry(clock, new AuditEntry("AUTH_SESSION_REVOKED", "UserDevice", device.Id.ToString(), null, AuditJson.Serialize(new { platform = device.ClientPlatform }), AuditOperationResult.Success, ipAddress, device.TenantId), userId);
        await db.SaveChangesAsync(cancellationToken);
        if (pushRevoker is not null)
        {
            await pushRevoker.RevokeForUserDeviceAsync(userId, device.DeviceIdentifier, cancellationToken);
        }

        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<LoginActivityDto>>> GetLoginActivityAsync(Guid userId, int limit, CancellationToken cancellationToken = default)
    {
        var safeLimit = Math.Clamp(limit, 1, 100);
        var items = await db.LoginActivities
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .OrderByDescending(a => a.OccurredAtUtc)
            .Take(safeLimit)
            .Select(a => new LoginActivityDto(
                a.Id,
                a.ClientPlatform,
                a.DeviceIdentifier,
                a.IpAddress,
                a.Outcome,
                a.OccurredAtUtc))
            .ToListAsync(cancellationToken);

        return Result<IReadOnlyList<LoginActivityDto>>.Success(items);
    }

    public async Task<Result<CurrentUserDto>> GetCurrentUserAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var currentUser = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new CurrentUserDto(
                u.Id,
                u.Email,
                u.FullName,
                u.IsPlatformUser ? ActorType.PlatformAdmin : ActorType.CompanyEmployee,
                u.CompanyId,
                u.Company != null ? u.Company.Name : null,
                u.IsPlatformUser
                    ? CompanyType.Platform
                    : (u.Company != null ? u.Company.CompanyType : CompanyType.Platform),
                u.Company != null ? (CompanyStatus?)u.Company.Status : null,
                u.IsCompanyOwner,
                !u.IsPlatformUser && u.Company != null && u.Company.CompanyType == CompanyType.Brokerage && u.Company.IsPlatformVip,
                u.PlatformRole,
                u.EmailConfirmed,
                u.MfaEnabled,
                _options.RequireAdminMfa && u.IsPlatformUser && !u.MfaEnabled))
            .FirstOrDefaultAsync(cancellationToken);

        if (currentUser is null)
        {
            return Result<CurrentUserDto>.Failure(Error.NotFound("USER_NOT_FOUND", "User not found."));
        }

        return Result<CurrentUserDto>.Success(currentUser);
    }

    private async Task<AuthTokensPayload> IssueNewSessionAsync(
        User user,
        string platform,
        string effectiveDeviceId,
        string? deviceName,
        string? ipAddress,
        string? userAgent,
        DateTime utcNow,
        CancellationToken cancellationToken)
    {
        user.RecordSuccessfulLogin(utcNow);

        var device = await db.UserDevices
            .FirstOrDefaultAsync(d => d.UserId == user.Id && d.DeviceIdentifier == effectiveDeviceId, cancellationToken);

        if (device is null)
        {
            device = UserDevice.Create(user.Id, user.CompanyId, effectiveDeviceId, platform, deviceName ?? platform, userAgent, ipAddress, utcNow);
            db.UserDevices.Add(device);
        }
        else
        {
            device.Touch(deviceName, userAgent, ipAddress, utcNow);
        }

        var refreshDays = platform == "web" ? _options.WebRefreshTokenDays : _options.MobileRefreshTokenDays;
        var rawRefresh = passwordHasher.GenerateOpaqueToken(48);
        var refreshHash = passwordHasher.ComputeSha256Hex(rawRefresh);
        var refreshExpires = utcNow.AddDays(refreshDays);

        var refreshToken = RefreshToken.Create(
            user.Id,
            user.CompanyId,
            device.Id,
            Guid.CreateVersion7(),
            refreshHash,
            utcNow,
            refreshExpires,
            ipAddress);

        db.RefreshTokens.Add(refreshToken);
        db.LoginActivities.Add(LoginActivity.Record(user.Id, user.CompanyId, user.Email, platform, effectiveDeviceId, ipAddress, userAgent, LoginOutcome.Success, utcNow));
        db.AddAuditEntry(clock, new AuditEntry("AUTH_LOGIN_SUCCESS", "UserDevice", device.Id.ToString(), null, AuditJson.Serialize(new { platform }), AuditOperationResult.Success, ipAddress, user.CompanyId, ResolveActorType(user)), user.Id);

        var access = jwtService.IssueAccessToken(user, user.Company, device, utcNow);
        var csrfToken = passwordHasher.GenerateOpaqueToken(24);
        await db.SaveChangesAsync(cancellationToken);

        return new AuthTokensPayload(
            access.Token,
            access.ExpiresAtUtc,
            rawRefresh,
            refreshExpires,
            csrfToken,
            device.Id,
            MapCurrentUser(user));
    }

    private static string ResolveDeviceIdentifier(string platform, string? headerDeviceId)
    {
        if (!string.IsNullOrWhiteSpace(headerDeviceId))
        {
            return headerDeviceId.Trim().Length <= 128 ? headerDeviceId.Trim() : headerDeviceId.Trim()[..128];
        }

        return $"{platform}-{Guid.CreateVersion7():N}";
    }

    private static ActorType ResolveActorType(User user)
        => user.IsPlatformUser ? ActorType.PlatformAdmin : ActorType.CompanyEmployee;

    internal static CurrentUserDto MapCurrentUser(User user) => new(
        user.Id,
        user.Email,
        user.FullName,
        ResolveActorType(user),
        user.CompanyId,
        user.Company?.Name,
        user.IsPlatformUser ? CompanyType.Platform : user.Company?.CompanyType ?? CompanyType.Platform,
        user.Company?.Status,
        user.IsCompanyOwner,
        !user.IsPlatformUser && user.Company is { CompanyType: CompanyType.Brokerage, IsPlatformVip: true },
        user.PlatformRole,
        user.EmailConfirmed,
        user.MfaEnabled);
}

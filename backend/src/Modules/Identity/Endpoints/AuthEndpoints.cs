using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Options;
using Platform.Infrastructure.Http;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;

namespace Platform.Modules.Identity.Endpoints;

internal static class AuthEndpoints
{
    public static RouteGroupBuilder MapAuthEndpoints(this RouteGroupBuilder group)
    {
        var auth = group.MapGroup("/auth").WithTags("Dual Authentication & Sessions");

        auth.MapPost("/login", async (
            LoginRequest request,
            IAuthService authService,
            IOptions<AuthOptions> authOptions,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var platform = EndpointHelpers.GetClientPlatform(httpContext);
            var result = await authService.LoginAsync(
                request,
                platform,
                EndpointHelpers.GetDeviceIdentifier(httpContext),
                httpContext.GetClientIp(),
                httpContext.Request.Headers.UserAgent.FirstOrDefault(),
                cancellationToken);

            return result.IsFailure
                ? result.Error.ToProblemResult(httpContext)
                : BuildDualAuthResponse(result.Value!, httpContext, authOptions.Value);
        })
        .ValidateRequest<LoginRequest>()
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("Login");

        auth.MapPost("/mfa/challenge", async (
            MfaChallengeRequest request,
            IAuthService authService,
            IOptions<AuthOptions> authOptions,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await authService.CompleteMfaChallengeAsync(
                request,
                httpContext.GetClientIp(),
                httpContext.Request.Headers.UserAgent.FirstOrDefault(),
                cancellationToken);

            return result.IsFailure
                ? result.Error.ToProblemResult(httpContext)
                : BuildDualAuthResponse(result.Value!, httpContext, authOptions.Value);
        })
        .ValidateRequest<MfaChallengeRequest>()
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("CompleteMfaChallenge");

        auth.MapPost("/refresh", async (
            RefreshTokenRequest? body,
            IAuthService authService,
            IOptions<AuthOptions> authOptions,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var platform = EndpointHelpers.GetClientPlatform(httpContext);
            var rawRefresh = !string.IsNullOrWhiteSpace(body?.RefreshToken)
                ? body.RefreshToken
                : httpContext.Request.Cookies[PlatformCookieNames.RefreshToken] ?? string.Empty;

            var result = await authService.RefreshAsync(
                rawRefresh,
                platform,
                httpContext.GetClientIp(),
                cancellationToken);

            if (result.IsFailure)
            {
                return result.Error.ToProblemResult(httpContext);
            }

            return BuildTokenResponse(result.Value!, platform, httpContext, authOptions.Value);
        })
        .AllowAnonymous()
        .WithName("RefreshToken");

        auth.MapPost("/logout", async (
            IAuthService authService,
            IOptions<AuthOptions> authOptions,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var sessionDeviceId = EndpointHelpers.GetSessionDeviceId(httpContext.User);
            if (tenantContext.UserId.HasValue && sessionDeviceId.HasValue)
            {
                await authService.LogoutAsync(tenantContext.UserId.Value, sessionDeviceId.Value, httpContext.GetClientIp(), cancellationToken);
            }

            EndpointHelpers.ClearWebAuthCookies(httpContext, authOptions.Value);
            return Results.NoContent();
        })
        .RequireAuthorization()
        .WithName("Logout");

        auth.MapGet("/me", async (
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var result = await authService.GetCurrentUserAsync(tenantContext.UserId.Value, cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .RequireAuthorization()
        .WithName("GetCurrentUser");

        auth.MapPost("/mfa/setup", async (
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var result = await authService.BeginMfaSetupAsync(tenantContext.UserId.Value, cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .RequireAuthorization()
        .WithName("BeginMfaSetup");

        auth.MapPost("/mfa/verify", async (
            MfaVerifyRequest request,
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var result = await authService.VerifyAndEnableMfaAsync(tenantContext.UserId.Value, request.Code, httpContext.GetClientIp(), cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .ValidateRequest<MfaVerifyRequest>()
        .RequireAuthorization()
        .WithName("VerifyAndEnableMfa");

        auth.MapPost("/mfa/disable", async (
            MfaDisableRequest request,
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var result = await authService.DisableMfaAsync(tenantContext.UserId.Value, request, httpContext.GetClientIp(), cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .ValidateRequest<MfaDisableRequest>()
        .RequireAuthorization()
        .WithName("DisableMfa");

        auth.MapPost("/email/verify", async (
            VerifyEmailRequest request,
            IAuthService authService,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await authService.VerifyEmailAsync(request.Token, httpContext.GetClientIp(), cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("VerifyEmail");

        auth.MapPost("/email/resend", async (
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var result = await authService.ResendEmailVerificationAsync(tenantContext.UserId.Value, cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .RequireAuthorization()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("ResendEmailVerification");

        auth.MapPost("/password/forgot", async (
            ForgotPasswordRequest request,
            IAuthService authService,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            await authService.ForgotPasswordAsync(request.Email, httpContext.GetClientIp(), cancellationToken);
            return Results.Accepted(value: new { message = "If an account exists for that email, a password reset link has been scheduled." });
        })
        .ValidateRequest<ForgotPasswordRequest>()
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("ForgotPassword");

        auth.MapPost("/password/reset", async (
            ResetPasswordRequest request,
            IAuthService authService,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await authService.ResetPasswordAsync(request, httpContext.GetClientIp(), cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .ValidateRequest<ResetPasswordRequest>()
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("ResetPassword");

        auth.MapGet("/sessions", async (
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var currentDeviceId = EndpointHelpers.GetSessionDeviceId(httpContext.User) ?? Guid.Empty;
            var result = await authService.GetActiveSessionsAsync(tenantContext.UserId.Value, currentDeviceId, cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .RequireAuthorization()
        .WithName("GetActiveSessions");

        auth.MapDelete("/sessions/{deviceId:guid}", async (
            Guid deviceId,
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var result = await authService.RevokeSessionAsync(tenantContext.UserId.Value, deviceId, httpContext.GetClientIp(), cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .RequireAuthorization()
        .WithName("RevokeSession");

        auth.MapGet("/login-activity", async (
            int? limit,
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var result = await authService.GetLoginActivityAsync(tenantContext.UserId.Value, limit ?? 25, cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .RequireAuthorization()
        .WithName("GetLoginActivity");

        // Guarded operational access probe proving ApprovedCompany policy blocks Pending/Rejected/Suspended companies
        group.MapGet("/workspace/access-check", (ITenantContext tenantContext) => Results.Ok(new
        {
            tenantId = tenantContext.TenantId,
            companyType = tenantContext.CompanyType.ToString(),
            isPlatformVip = tenantContext.IsPlatformVip,
            workspaceUnlocked = true
        }))
        .RequireAuthorization(IdentityAuthPolicies.ApprovedCompanyOnly)
        .WithTags("Workspace Access")
        .WithName("WorkspaceAccessCheck");

        return group;
    }

    private static IResult BuildDualAuthResponse(AuthServiceResult outcome, HttpContext httpContext, AuthOptions options)
    {
        if (outcome.RequiresMfa)
        {
            return Results.Ok(new LoginOutcomeResponse(
                RequiresMfa: true,
                MfaChallengeToken: outcome.MfaChallengeToken,
                MfaChallengeExpiresAtUtc: outcome.MfaChallengeExpiresAtUtc,
                ClientPlatform: outcome.ClientPlatform,
                SessionDeviceId: null,
                AccessTokenExpiresAtUtc: null,
                AccessToken: null,
                RefreshToken: null,
                RefreshTokenExpiresAtUtc: null,
                User: null));
        }

        return BuildTokenResponse(outcome.Tokens!, outcome.ClientPlatform, httpContext, options);
    }

    private static IResult BuildTokenResponse(
        AuthTokensPayload tokens,
        string clientPlatform,
        HttpContext httpContext,
        AuthOptions options)
    {
        var isWeb = string.Equals(clientPlatform, "web", StringComparison.OrdinalIgnoreCase);
        if (isWeb)
        {
            EndpointHelpers.WriteWebAuthCookies(httpContext, tokens, options);
            return Results.Ok(new LoginOutcomeResponse(
                RequiresMfa: false,
                MfaChallengeToken: null,
                MfaChallengeExpiresAtUtc: null,
                ClientPlatform: "web",
                SessionDeviceId: tokens.SessionDeviceId,
                AccessTokenExpiresAtUtc: tokens.AccessTokenExpiresAtUtc,
                AccessToken: null,
                RefreshToken: null,
                RefreshTokenExpiresAtUtc: null,
                User: tokens.User));
        }

        return Results.Ok(new LoginOutcomeResponse(
            RequiresMfa: false,
            MfaChallengeToken: null,
            MfaChallengeExpiresAtUtc: null,
            ClientPlatform: clientPlatform,
            SessionDeviceId: tokens.SessionDeviceId,
            AccessTokenExpiresAtUtc: tokens.AccessTokenExpiresAtUtc,
            AccessToken: tokens.AccessToken,
            RefreshToken: tokens.RefreshToken,
            RefreshTokenExpiresAtUtc: tokens.RefreshTokenExpiresAtUtc,
            User: tokens.User));
    }
}

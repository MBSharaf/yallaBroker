using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Options;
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
            IValidator<LoginRequest> validator,
            IAuthService authService,
            IOptions<AuthOptions> authOptions,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            var platform = EndpointHelpers.GetClientPlatform(httpContext);
            var result = await authService.LoginAsync(
                request,
                platform,
                EndpointHelpers.GetDeviceIdentifier(httpContext),
                EndpointHelpers.GetClientIp(httpContext),
                httpContext.Request.Headers.UserAgent.FirstOrDefault(),
                cancellationToken);

            if (result.IsFailure)
            {
                return result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
            }

            return BuildDualAuthResponse(result.Value!, httpContext, authOptions.Value);
        })
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("Login");

        auth.MapPost("/mfa/challenge", async (
            MfaChallengeRequest request,
            IValidator<MfaChallengeRequest> validator,
            IAuthService authService,
            IOptions<AuthOptions> authOptions,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            var result = await authService.CompleteMfaChallengeAsync(
                request,
                EndpointHelpers.GetClientIp(httpContext),
                httpContext.Request.Headers.UserAgent.FirstOrDefault(),
                cancellationToken);

            if (result.IsFailure)
            {
                return result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
            }

            return BuildDualAuthResponse(result.Value!, httpContext, authOptions.Value);
        })
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("CompleteMfaChallenge");

        auth.MapPost("/refresh", async (
            RefreshTokenRequest? body,
            IAuthService authService,
            IOptions<AuthOptions> authOptions,
            ITenantContext tenantContext,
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
                EndpointHelpers.GetClientIp(httpContext),
                cancellationToken);

            if (result.IsFailure)
            {
                return result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
            }

            var tokens = result.Value!;
            var isWeb = string.Equals(platform, "web", StringComparison.OrdinalIgnoreCase);
            if (isWeb)
            {
                EndpointHelpers.WriteWebAuthCookies(httpContext, tokens, authOptions.Value);
                return Results.Ok(new LoginOutcomeResponse(
                    false, null, null, "web", tokens.SessionDeviceId, tokens.AccessTokenExpiresAtUtc, null, null, null, tokens.User));
            }

            return Results.Ok(new LoginOutcomeResponse(
                false, null, null, platform, tokens.SessionDeviceId, tokens.AccessTokenExpiresAtUtc, tokens.AccessToken, tokens.RefreshToken, tokens.RefreshTokenExpiresAtUtc, tokens.User));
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
                await authService.LogoutAsync(tenantContext.UserId.Value, sessionDeviceId.Value, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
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
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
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
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization()
        .WithName("BeginMfaSetup");

        auth.MapPost("/mfa/verify", async (
            MfaVerifyRequest request,
            IValidator<MfaVerifyRequest> validator,
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var result = await authService.VerifyAndEnableMfaAsync(tenantContext.UserId.Value, request.Code, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization()
        .WithName("VerifyAndEnableMfa");

        auth.MapPost("/mfa/disable", async (
            MfaDisableRequest request,
            IValidator<MfaDisableRequest> validator,
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var result = await authService.DisableMfaAsync(tenantContext.UserId.Value, request, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization()
        .WithName("DisableMfa");

        auth.MapPost("/email/verify", async (
            VerifyEmailRequest request,
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await authService.VerifyEmailAsync(request.Token, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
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
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("ResendEmailVerification");

        auth.MapPost("/password/forgot", async (
            ForgotPasswordRequest request,
            IValidator<ForgotPasswordRequest> validator,
            ITenantContext tenantContext,
            IAuthService authService,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            await authService.ForgotPasswordAsync(request.Email, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return Results.Accepted(value: new { message = "If an account exists for that email, a password reset link has been scheduled." });
        })
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("ForgotPassword");

        auth.MapPost("/password/reset", async (
            ResetPasswordRequest request,
            IValidator<ResetPasswordRequest> validator,
            IAuthService authService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            var result = await authService.ResetPasswordAsync(request, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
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
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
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

            var result = await authService.RevokeSessionAsync(tenantContext.UserId.Value, deviceId, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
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
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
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

        var tokens = outcome.Tokens!;
        var isWeb = string.Equals(outcome.ClientPlatform, "web", StringComparison.OrdinalIgnoreCase);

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
            ClientPlatform: outcome.ClientPlatform,
            SessionDeviceId: tokens.SessionDeviceId,
            AccessTokenExpiresAtUtc: tokens.AccessTokenExpiresAtUtc,
            AccessToken: tokens.AccessToken,
            RefreshToken: tokens.RefreshToken,
            RefreshTokenExpiresAtUtc: tokens.RefreshTokenExpiresAtUtc,
            User: tokens.User));
    }
}

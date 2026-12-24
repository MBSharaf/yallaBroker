using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using FluentValidation;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Endpoints;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.Identity;

public static class IdentityAuthPolicies
{
    public const string PlatformAdminOnly = "PlatformAdminOnly";
    public const string CompanyUserOnly = "CompanyUserOnly";
    public const string ApprovedCompanyOnly = "ApprovedCompanyOnly";
    public const string DeveloperOnly = "DeveloperOnly";
    public const string BrokerageOnly = "BrokerageOnly";
}

public static class IdentityModuleRegistration
{
    public static IServiceCollection AddIdentityModule(
        this IServiceCollection services,
        IConfiguration configuration,
        IWebHostEnvironment environment)
    {
        var authOptions = new AuthOptions();
        configuration.GetSection(AuthOptions.SectionName).Bind(authOptions);

        // Support flat environment variables from .env.example seamlessly
        authOptions.Issuer = configuration["JWT_ISSUER"] ?? authOptions.Issuer;
        authOptions.Audience = configuration["JWT_AUDIENCE"] ?? authOptions.Audience;
        authOptions.SigningKey = configuration["JWT_SIGNING_KEY"] ?? authOptions.SigningKey;
        authOptions.StorageEndpoint = configuration["STORAGE_ENDPOINT"] ?? authOptions.StorageEndpoint;
        authOptions.StorageBucket = configuration["STORAGE_BUCKET"] ?? authOptions.StorageBucket;
        authOptions.StorageAccessKey = configuration["STORAGE_ACCESS_KEY"] ?? authOptions.StorageAccessKey;
        authOptions.StorageSecretKey = configuration["STORAGE_SECRET_KEY"] ?? authOptions.StorageSecretKey;
        authOptions.StorageRegion = configuration["STORAGE_REGION"] ?? authOptions.StorageRegion;

        if (string.IsNullOrWhiteSpace(authOptions.SigningKey) || authOptions.SigningKey.Length < 32)
        {
            if (!environment.IsDevelopment())
            {
                throw new InvalidOperationException(
                    "JWT_SIGNING_KEY (or Auth:SigningKey) must be configured with at least 32 characters in non-Development environments.");
            }

            // Ephemeral runtime key in Development when user hasn't set JWT_SIGNING_KEY yet (zero hardcoded secrets!)
            authOptions.SigningKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(48));
            authOptions.RequireHttpsCookies = false;
        }

        services.AddSingleton(Options.Create(authOptions));

        var useSqlite = configuration.GetValue<bool>("Testing:UseSqlite");
        if (!useSqlite)
        {
            var connectionString = configuration.GetSqlServerConnectionString();

            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException(
                    "SQL Server connection string is missing for IdentityDbContext.");
            }

            services.AddDbContext<IdentityDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(IdentityDbContext).Assembly.FullName);
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", "idn");
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        services.AddSingleton<IPasswordHashingService, PasswordHashingService>();
        services.AddSingleton<ITotpMfaService, TotpMfaService>();
        services.AddSingleton<IJwtTokenService, JwtTokenService>();
        AddDocumentStorage(services, configuration, environment);

        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IOnboardingService, OnboardingService>();
        services.AddScoped<IVerificationAdminService, VerificationAdminService>();
        services.AddScoped<ICompanyUsersAdminService, CompanyUsersAdminService>();
        services.AddScoped<IValidator<BlockUserRequest>, BlockUserRequestValidator>();
        services.AddScoped<IUserAccountBridge, UserAccountBridge>();
        services.AddScoped<ICompanyDirectory, CompanyDirectory>();
        services.AddScoped<ICompanyBillingProfileReader, CompanyBillingProfileReader>();
        services.AddScoped<INotificationAudienceDirectory, NotificationAudienceDirectory>();
        services.AddScoped<IBrokerageCompanyReader, BrokerageCompanyReader>();
        services.AddScoped<IPlatformAdminStaffBridge, PlatformAdminStaffBridge>();
        services.AddScoped<ICompanyVipActivationBridge, CompanyVipActivationBridge>();
        services.AddScoped<FirstPlatformAdmin>();

        services.AddScoped<IOutboxEventHandler, EmailVerificationEmailHandler>();
        services.AddScoped<IOutboxEventHandler, PasswordResetEmailHandler>();
        services.AddScoped<IOutboxEventHandler, CompanyStatusEmailHandler>();

        services.AddValidatorsFromAssemblyContaining<RegisterCompanyRequestValidator>();

        var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(authOptions.SigningKey));
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.MapInboundClaims = false;
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = authOptions.Issuer,
                    ValidateAudience = true,
                    ValidAudience = authOptions.Audience,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = signingKey,
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromSeconds(15),
                    NameClaimType = "name",
                    RoleClaimType = ClaimTypes.Role
                };

                options.Events = new JwtBearerEvents
                {
                    OnMessageReceived = context =>
                    {
                        // Dual Auth: prefer Authorization Bearer (Mobile), then SignalR WebSocket query token on /hubs,
                        // and fall back to HttpOnly Cookie (Web).
                        if (string.IsNullOrEmpty(context.Token)
                            && context.HttpContext.Request.Path.StartsWithSegments("/hubs")
                            && context.Request.Query.TryGetValue("access_token", out var hubToken)
                            && !string.IsNullOrWhiteSpace(hubToken))
                        {
                            context.Token = hubToken.ToString();
                        }

                        if (string.IsNullOrEmpty(context.Token) &&
                            context.Request.Cookies.TryGetValue(PlatformCookieNames.AccessToken, out var cookieToken) &&
                            !string.IsNullOrWhiteSpace(cookieToken))
                        {
                            context.Token = cookieToken;
                        }

                        return Task.CompletedTask;
                    },
                    OnTokenValidated = async context =>
                    {
                        var principal = context.Principal;
                        if (principal?.FindFirstValue("token_use") != "access_token")
                        {
                            context.Fail("Invalid token purpose.");
                            return;
                        }

                        var sub = principal.FindFirstValue("sub") ?? principal.FindFirstValue(ClaimTypes.NameIdentifier);
                        var stamp = principal.FindFirstValue(PlatformClaimTypes.SecurityStamp);
                        var sidRaw = principal.FindFirstValue(PlatformClaimTypes.SessionId);

                        if (!Guid.TryParse(sub, out var userId) ||
                            string.IsNullOrWhiteSpace(stamp) ||
                            !Guid.TryParse(sidRaw, out var sessionDeviceId))
                        {
                            context.Fail("Malformed token claims.");
                            return;
                        }

                        var db = context.HttpContext.RequestServices.GetRequiredService<IdentityDbContext>();
                        var user = await db.Users
                            .AsNoTracking()
                            .Include(u => u.Company)
                            .FirstOrDefaultAsync(u => u.Id == userId, context.HttpContext.RequestAborted);

                        if (user is null || user.Status != UserStatus.Active || !string.Equals(user.SecurityStamp, stamp, StringComparison.Ordinal))
                        {
                            context.Fail("Session invalidated.");
                            return;
                        }

                        if (user.Company is { Status: CompanyStatus.Suspended })
                        {
                            context.Fail("Company suspended.");
                            return;
                        }

                        var deviceRevoked = await db.UserDevices
                            .AsNoTracking()
                            .Where(d => d.Id == sessionDeviceId && d.UserId == userId)
                            .Select(d => (bool?)d.IsRevoked)
                            .FirstOrDefaultAsync(context.HttpContext.RequestAborted);

                        if (deviceRevoked is null or true)
                        {
                            context.Fail("Device session revoked.");
                            return;
                        }

                        var options = context.HttpContext.RequestServices.GetRequiredService<IOptions<AuthOptions>>().Value;
                        if (options.RequireAdminMfa && user is { IsPlatformUser: true, MfaEnabled: false })
                        {
                            (principal.Identity as ClaimsIdentity)?.AddClaim(new Claim(PlatformClaimTypes.AdminMfaMissing, "true"));
                        }

                        // Refresh live company status and Platform VIP claims from DB so approvals/VIP toggles apply immediately
                        if (principal.Identity is ClaimsIdentity identity && user.Company is not null)
                        {
                            var oldStatus = identity.FindFirst(PlatformClaimTypes.CompanyStatus);
                            if (oldStatus is not null)
                            {
                                identity.RemoveClaim(oldStatus);
                            }

                            identity.AddClaim(new Claim(PlatformClaimTypes.CompanyStatus, user.Company.Status.ToString()));

                            var oldVip = identity.FindFirst(PlatformClaimTypes.IsPlatformVip);
                            if (oldVip is not null)
                            {
                                identity.RemoveClaim(oldVip);
                            }

                            var liveVip = user.Company.CompanyType == CompanyType.Brokerage && user.Company.IsPlatformVip;
                            identity.AddClaim(new Claim(PlatformClaimTypes.IsPlatformVip, liveVip ? "true" : "false"));
                        }
                    }
                };
            });

        services.AddAuthorizationBuilder()
            .AddPolicy(IdentityAuthPolicies.PlatformAdminOnly, policy => policy
                .RequireAuthenticatedUser()
                .RequireClaim(PlatformClaimTypes.ActorType, nameof(ActorType.PlatformAdmin))
                .RequireAssertion(context => !context.User.HasClaim(claim => claim.Type == PlatformClaimTypes.AdminMfaMissing)))
            .AddPolicy(IdentityAuthPolicies.CompanyUserOnly, policy => policy
                .RequireAuthenticatedUser()
                .RequireClaim(PlatformClaimTypes.ActorType, nameof(ActorType.CompanyEmployee)))
            .AddPolicy(IdentityAuthPolicies.ApprovedCompanyOnly, policy => policy
                .RequireAuthenticatedUser()
                .RequireClaim(PlatformClaimTypes.ActorType, nameof(ActorType.CompanyEmployee))
                .RequireClaim(PlatformClaimTypes.CompanyStatus, nameof(CompanyStatus.Approved)))
            .AddPolicy(IdentityAuthPolicies.DeveloperOnly, policy => policy
                .RequireAuthenticatedUser()
                .RequireClaim(PlatformClaimTypes.ActorType, nameof(ActorType.CompanyEmployee))
                .RequireClaim(PlatformClaimTypes.CompanyType, nameof(CompanyType.Developer))
                .RequireClaim(PlatformClaimTypes.CompanyStatus, nameof(CompanyStatus.Approved)))
            .AddPolicy(IdentityAuthPolicies.BrokerageOnly, policy => policy
                .RequireAuthenticatedUser()
                .RequireClaim(PlatformClaimTypes.ActorType, nameof(ActorType.CompanyEmployee))
                .RequireClaim(PlatformClaimTypes.CompanyType, nameof(CompanyType.Brokerage))
                .RequireClaim(PlatformClaimTypes.CompanyStatus, nameof(CompanyStatus.Approved)));

        return services;
    }

    private static void AddDocumentStorage(IServiceCollection services, IConfiguration configuration, IWebHostEnvironment environment)
    {
        var provider = configuration["STORAGE_PROVIDER"] ?? (environment.IsDevelopment() ? "Local" : "S3");
        if (string.Equals(provider, "S3", StringComparison.OrdinalIgnoreCase))
        {
            services.AddSingleton<IDocumentStorage, S3DocumentStorage>();
            services.AddSingleton<IObjectStorage>(sp => sp.GetRequiredService<IDocumentStorage>());
            return;
        }

        // A one-server trial ("Staging") may keep files on its own disk; real customers need durable storage.
        if (environment.IsProduction())
        {
            throw new InvalidOperationException("STORAGE_PROVIDER must be S3 in Production.");
        }

        services.AddSingleton<IDocumentStorage, LocalDocumentStorage>();
        services.AddSingleton<IObjectStorage>(sp => sp.GetRequiredService<IDocumentStorage>());
    }

    public static RouteGroupBuilder MapIdentityEndpoints(this RouteGroupBuilder v1Group)
    {
        v1Group.MapOnboardingEndpoints();
        v1Group.MapAuthEndpoints();
        v1Group.MapAdminVerificationEndpoints();
        v1Group.MapLocalStorageEndpoints();
        return v1Group;
    }
}

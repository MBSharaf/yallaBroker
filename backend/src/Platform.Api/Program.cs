using Platform.Api.Endpoints;
using Platform.Api.Middleware;
using Platform.Api.Startup;
using Platform.Infrastructure;
using Platform.Modules.Billing;
using Platform.Modules.Brokerage;
using Platform.Modules.Catalog;
using Platform.Modules.Chat;
using Platform.Modules.Commissions;
using Platform.Modules.Crm;
using Platform.Modules.Identity;
using Platform.Modules.Identity.Security;
using Platform.Modules.Knowledge;
using Platform.Modules.Marketplace;
using Platform.Modules.Notifications;
using Platform.Modules.PlatformAdmin;
using Platform.Modules.Teams;
using Scalar.AspNetCore;
using Serilog;

var builder = WebApplication.CreateBuilder(args);
ProductionSettingsGuard.EnsureSafe(builder.Configuration, builder.Environment.IsDevelopment());

builder.Host.UseSerilog((ctx, services, cfg) => cfg
    .ReadFrom.Configuration(ctx.Configuration)
    .Enrich.FromLogContext()
    .WriteTo.Console());

builder.Services.AddPlatformApiCore(builder.Configuration);
builder.Services.AddPlatformInfrastructure(builder.Configuration, builder.Environment);
builder.Services.AddIdentityModule(builder.Configuration, builder.Environment);
builder.Services.AddTeamsModule(builder.Configuration);
builder.Services.AddCatalogModule(builder.Configuration);
builder.Services.AddMarketplaceModule(builder.Configuration);
builder.Services.AddNotificationsModule(builder.Configuration);
builder.Services.AddBrokerageModule(builder.Configuration);
builder.Services.AddChatModule(builder.Configuration);
builder.Services.AddCrmModule(builder.Configuration);
builder.Services.AddCommissionsModule(builder.Configuration);
builder.Services.AddKnowledgeModule(builder.Configuration);
builder.Services.AddPlatformAdminModule(builder.Configuration);
builder.Services.AddBillingModule(builder.Configuration, builder.Environment);

var app = builder.Build();

app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseMiddleware<SecurityHeadersMiddleware>();
app.UseMiddleware<CorrelationIdMiddleware>();
app.UseMiddleware<GeoLocationMiddleware>();

if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
}

app.UseWebAppFiles();
app.UseSerilogRequestLogging();
app.UseCors(ApiCompositionExtensions.CorsPolicyName);
app.UseAuthentication();
app.UseMiddleware<TenantContextMiddleware>();
app.UseRateLimiter();
app.UseMiddleware<CsrfProtectionMiddleware>();
app.UseAuthorization();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference("/docs");
}

app.MapPlatformHealthEndpoints();

var v1 = app.MapPlatformApiV1Group();
v1.MapSystemEndpoints();
v1.MapIdentityEndpoints();
v1.MapTeamsEndpoints();
v1.MapCatalogEndpoints();
v1.MapMarketplaceEndpoints();
v1.MapNotificationsEndpoints();
v1.MapBrokerageEndpoints();
v1.MapChatEndpoints();
v1.MapCrmEndpoints();
v1.MapCommissionsEndpoints();
v1.MapKnowledgeEndpoints();
v1.MapPlatformAdminEndpoints();
v1.MapBillingEndpoints();
app.MapNotificationsHub();
app.MapChatHub();
app.MapControllers();
app.MapWebAppPages();

await app.PrepareDatabaseAsync();
if (args.Contains(DatabaseStartup.MigrateOnlyArgument))
{
    // The upgrade job: the running API signs in with a login that may not change the schema.
    await app.DisposeAsync();
    return;
}

await app.RunAsync();

public partial class Program;

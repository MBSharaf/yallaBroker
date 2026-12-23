using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
using Platform.Infrastructure.Spreadsheets;
using Platform.Modules.Crm.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Crm.Endpoints;

/// <summary>Client protection, moving clients between employees, follow-up reminders and unit holds.</summary>
public static class ClientControlEndpoints
{
    public static RouteGroupBuilder MapClientControlEndpoints(this RouteGroupBuilder v1Group)
    {
        var crm = v1Group.MapGroup("/crm").WithTags("CRM — Client Control").RequireAuthorization("ApprovedCompanyOnly");

        crm.MapGet("/client-rules", async (IClientControlService svc, CancellationToken ct) => Results.Ok(await svc.GetRulesAsync(ct)))
            .Needs(P.Leads.View);
        crm.MapPut("/client-rules", async (ClientRulesDto request, IClientControlService svc, HttpContext http, CancellationToken ct)
            => (await svc.SaveRulesAsync(request, ct)).ToHttpResult(http)).ValidateRequest<ClientRulesDto>().Needs(P.Leads.RulesManage);
        crm.MapPost("/clients/move", async (MoveClientsRequest request, IClientControlService svc, HttpContext http, CancellationToken ct)
            => (await svc.MoveClientsAsync(request, ct)).ToHttpResult(http)).ValidateRequest<MoveClientsRequest>().Needs(P.Pipeline.ClientsMove);

        // The service checks which clients the caller may see, for both kinds of company.
        crm.MapGet("/follow-ups", async (Guid? leadId, IFollowUpService svc, HttpContext http, CancellationToken ct)
            => (await svc.ListAsync(leadId, ct)).ToHttpResult(http));
        crm.MapPost("/leads/{leadId:guid}/follow-ups", async (Guid leadId, PlanFollowUpRequest request, IFollowUpService svc, HttpContext http, CancellationToken ct)
            => (await svc.PlanAsync(leadId, request, ct)).ToHttpResult(http, created: true)).ValidateRequest<PlanFollowUpRequest>();
        crm.MapPost("/follow-ups/{followUpId:guid}/done", async (Guid followUpId, IFollowUpService svc, HttpContext http, CancellationToken ct)
            => (await svc.CompleteAsync(followUpId, ct)).ToHttpResult(http));
        crm.MapDelete("/follow-ups/{followUpId:guid}", async (Guid followUpId, IFollowUpService svc, HttpContext http, CancellationToken ct)
            => (await svc.RemoveAsync(followUpId, ct)).ToHttpResult(http));

        crm.MapGet("/leads/export", async (string? lang, LeadExport export, HttpContext http, CancellationToken ct) =>
        {
            var file = await export.WriteAsync(lang != "en", ct);
            return file.IsSuccess ? Results.File(file.Value, Workbook.ContentType, "clients.xlsx") : file.Error.ToProblemResult(http);
        }).Needs(P.Reports.Export);

        var targets = crm.MapGroup("/targets");
        targets.MapGet("/", async (DateOnly month, ISalesTargetService svc, HttpContext http, CancellationToken ct)
            => (await svc.ListAsync(month, ct)).ToHttpResult(http)).Needs(P.Reports.View);
        targets.MapPut("/", async (SaveSalesTargetRequest request, ISalesTargetService svc, HttpContext http, CancellationToken ct)
            => (await svc.SaveAsync(request, ct)).ToHttpResult(http)).ValidateRequest<SaveSalesTargetRequest>().Needs(P.Team.Edit);
        targets.MapDelete("/{id:guid}", async (Guid id, ISalesTargetService svc, HttpContext http, CancellationToken ct)
            => (await svc.RemoveAsync(id, ct)).ToHttpResult(http)).Needs(P.Team.Edit);

        var holds = crm.MapGroup("/unit-holds");
        holds.MapGet("/", async (bool? openOnly, IUnitHoldService svc, HttpContext http, CancellationToken ct)
            => (await svc.ListAsync(openOnly ?? false, ct)).ToHttpResult(http)).AddEndpointFilter(NeedsEither(P.Units.View, P.Pipeline.LeadsView));
        holds.MapPost("/", async (RequestUnitHoldRequest request, IUnitHoldService svc, HttpContext http, CancellationToken ct)
            => (await svc.RequestAsync(request, ct)).ToHttpResult(http, created: true)).ValidateRequest<RequestUnitHoldRequest>().Needs(P.Pipeline.LeadsCreate);
        holds.MapPost("/{holdId:guid}/decision", async (Guid holdId, DecideUnitHoldRequest request, IUnitHoldService svc, HttpContext http, CancellationToken ct)
            => (await svc.DecideAsync(holdId, request, ct)).ToHttpResult(http)).ValidateRequest<DecideUnitHoldRequest>().Needs(P.Units.StatusEdit);
        holds.MapPost("/{holdId:guid}/release", async (Guid holdId, IUnitHoldService svc, HttpContext http, CancellationToken ct)
            => (await svc.ReleaseAsync(holdId, ct)).ToHttpResult(http)).AddEndpointFilter(NeedsEither(P.Units.StatusEdit, P.Pipeline.LeadsCreate));
        return v1Group;
    }

    private static RouteHandlerBuilder Needs(this RouteHandlerBuilder route, string permission) => route.RequireAuthorization(P.PolicyNameFor(permission));

    private static Func<EndpointFilterInvocationContext, EndpointFilterDelegate, ValueTask<object?>> NeedsEither(string developer, string brokerage)
        => async (context, next) =>
        {
            var services = context.HttpContext.RequestServices;
            var tenant = (ITenantContext)services.GetService(typeof(ITenantContext))!;
            var permissions = (IPermissionEvaluator)services.GetService(typeof(IPermissionEvaluator))!;
            var required = tenant.CompanyType == CompanyType.Developer ? developer : brokerage;
            return await permissions.HasPermissionAsync(tenant, required, context.HttpContext.RequestAborted)
                ? await next(context)
                : Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(context.HttpContext);
        };
}

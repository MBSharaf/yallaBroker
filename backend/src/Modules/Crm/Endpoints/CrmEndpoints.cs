using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
using Platform.Modules.Crm.Application;
using Platform.Modules.Crm.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Crm.Endpoints;

/// <summary>
/// Thin Minimal API endpoints for Phase 13 Leads (CIL), Deals Management, and Brokerage My Business Pipeline.
/// All authorization and DataScope checks execute strictly in the Backend.
/// </summary>
public static class CrmEndpoints
{
    public static RouteGroupBuilder MapCrmModuleEndpoints(this RouteGroupBuilder v1Group)
    {
        var crm = v1Group.MapGroup("/crm")
            .WithTags("CRM — Leads, Deals & Pipeline")
            .RequireAuthorization();

        // ===== LEADS (CIL) =====
        crm.MapPost("/leads", async (
            RegisterLeadRequest request,
            ILeadService svc,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var required = tenant.CompanyType == CompanyType.Developer ? P.Leads.Create : P.Pipeline.LeadsCreate;
            if (!await HasPermissionAsync(permissions, tenant, required, ct))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(http);
            }

            return (await svc.RegisterLeadAsync(request, ct)).ToHttpResult(http, created: true);
        }).ValidateRequest<RegisterLeadRequest>();

        crm.MapGet("/leads", async (
            Guid? developerId,
            Guid? brokerageId,
            Guid? projectId,
            Guid? unitId,
            LeadStatus? status,
            Guid? assignedEmployeeId,
            DateTime? submittedFromUtc,
            DateTime? submittedToUtc,
            string? search,
            int? page,
            int? pageSize,
            ILeadService svc,
            HttpContext http,
            CancellationToken ct) =>
        {
            var filter = new LeadFilter(developerId, brokerageId, projectId, unitId, status, assignedEmployeeId, submittedFromUtc, submittedToUtc, search, page ?? 1, pageSize ?? 25);
            return (await svc.ListLeadsAsync(filter, ct)).ToHttpResult(http);
        });

        crm.MapGet("/leads/{leadId:guid}", async (
            Guid leadId,
            ILeadService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.GetLeadDetailAsync(leadId, ct)).ToHttpResult(http));

        crm.MapPut("/leads/{leadId:guid}/broker-update", async (
            Guid leadId,
            UpdateLeadByBrokerRequest request,
            ILeadService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.UpdateLeadByBrokerAsync(leadId, request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateLeadByBrokerRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Pipeline.LeadsEditAllowed));

        crm.MapPut("/leads/{leadId:guid}", async (
            Guid leadId,
            UpdateLeadByDeveloperRequest request,
            ILeadService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.UpdateLeadByDeveloperAsync(leadId, request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateLeadByDeveloperRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Leads.Edit));

        crm.MapPost("/leads/{leadId:guid}/review", async (
            Guid leadId,
            ReviewLeadRequest request,
            ILeadService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.ReviewLeadAsync(leadId, request, ct)).ToHttpResult(http))
            .ValidateRequest<ReviewLeadRequest>();

        crm.MapPost("/leads/{leadId:guid}/assign", async (
            Guid leadId,
            AssignEmployeeRequest request,
            ILeadService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.AssignEmployeeAsync(leadId, request, ct)).ToHttpResult(http))
            .ValidateRequest<AssignEmployeeRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Leads.Assign));

        crm.MapPost("/leads/{leadId:guid}/notes", async (
            Guid leadId,
            AddCrmNoteRequest request,
            ILeadService svc,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var required = tenant.CompanyType == CompanyType.Developer ? P.Leads.Edit : P.Pipeline.LeadsNotesAdd;
            if (!await HasPermissionAsync(permissions, tenant, required, ct))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(http);
            }

            return (await svc.AddNoteAsync(leadId, request, ct)).ToHttpResult(http, created: true);
        }).ValidateRequest<AddCrmNoteRequest>();

        crm.MapDelete("/leads/{leadId:guid}", async (
            Guid leadId,
            ILeadService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.ArchiveLeadAsync(leadId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Leads.Delete));

        crm.MapPost("/leads/{leadId:guid}/convert", async (
            Guid leadId,
            ConvertLeadToDealRequest request,
            IDealService deals,
            HttpContext http,
            CancellationToken ct) =>
            (await deals.ConvertLeadToDealAsync(leadId, request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<ConvertLeadToDealRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Deals.Create));

        // ===== DEALS =====
        crm.MapPost("/deals", async (
            CreateDealRequest request,
            IDealService deals,
            HttpContext http,
            CancellationToken ct) =>
            (await deals.CreateDealAsync(request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<CreateDealRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Deals.Create));

        crm.MapGet("/deals", async (
            Guid? developerId,
            Guid? brokerageId,
            Guid? projectId,
            Guid? unitId,
            DealStatus? status,
            Guid? responsibleEmployeeId,
            decimal? minValue,
            decimal? maxValue,
            DateTime? createdFromUtc,
            DateTime? createdToUtc,
            string? search,
            int? page,
            int? pageSize,
            IDealService deals,
            HttpContext http,
            CancellationToken ct) =>
        {
            var filter = new DealFilter(developerId, brokerageId, projectId, unitId, status, responsibleEmployeeId, minValue, maxValue, createdFromUtc, createdToUtc, search, page ?? 1, pageSize ?? 25);
            return (await deals.ListDealsAsync(filter, ct)).ToHttpResult(http);
        });

        crm.MapGet("/deals/{dealId:guid}", async (
            Guid dealId,
            IDealService deals,
            HttpContext http,
            CancellationToken ct) =>
            (await deals.GetDealDetailAsync(dealId, ct)).ToHttpResult(http));

        crm.MapPut("/deals/{dealId:guid}", async (
            Guid dealId,
            UpdateDealRequest request,
            IDealService deals,
            HttpContext http,
            CancellationToken ct) =>
            (await deals.UpdateDealAsync(dealId, request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateDealRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Deals.Edit));

        crm.MapPost("/deals/{dealId:guid}/status", async (
            Guid dealId,
            TransitionDealStatusRequest request,
            IDealService deals,
            HttpContext http,
            CancellationToken ct) =>
            (await deals.TransitionStatusAsync(dealId, request, ct)).ToHttpResult(http))
            .ValidateRequest<TransitionDealStatusRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Deals.StatusManage));

        crm.MapPost("/deals/{dealId:guid}/notes", async (
            Guid dealId,
            AddCrmNoteRequest request,
            IDealService deals,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var required = tenant.CompanyType == CompanyType.Developer ? P.Deals.Edit : P.Pipeline.LeadsNotesAdd;
            if (!await HasPermissionAsync(permissions, tenant, required, ct))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(http);
            }

            return (await deals.AddNoteAsync(dealId, request, ct)).ToHttpResult(http, created: true);
        }).ValidateRequest<AddCrmNoteRequest>();

        crm.MapPost("/deals/{dealId:guid}/documents/prepare", async (
            Guid dealId,
            PrepareDealDocumentRequest request,
            IDealService deals,
            HttpContext http,
            CancellationToken ct) =>
            (await deals.PrepareDocumentUploadAsync(dealId, request, ct)).ToHttpResult(http))
            .ValidateRequest<PrepareDealDocumentRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Deals.DocumentsManage));

        crm.MapPost("/deals/{dealId:guid}/documents/{documentId:guid}/confirm", async (
            Guid dealId,
            Guid documentId,
            IDealService deals,
            HttpContext http,
            CancellationToken ct) =>
            (await deals.ConfirmDocumentUploadAsync(dealId, documentId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Deals.DocumentsManage));

        // ===== BROKERAGE MY BUSINESS PIPELINE =====
        crm.MapGet("/pipeline", async (
            Guid? developerId,
            Guid? projectId,
            Guid? unitId,
            LeadStatus? leadStatus,
            DealStatus? dealStatus,
            Guid? assignedEmployeeId,
            DateTime? fromUtc,
            DateTime? toUtc,
            decimal? minDealValue,
            decimal? maxDealValue,
            string? search,
            int? page,
            int? pageSize,
            IDealService deals,
            HttpContext http,
            CancellationToken ct) =>
        {
            var lf = new LeadFilter(developerId, null, projectId, unitId, leadStatus, assignedEmployeeId, fromUtc, toUtc, search, page ?? 1, pageSize ?? 25);
            var df = new DealFilter(developerId, null, projectId, unitId, dealStatus, assignedEmployeeId, minDealValue, maxDealValue, fromUtc, toUtc, search, page ?? 1, pageSize ?? 25);
            return (await deals.GetMyBusinessPipelineAsync(lf, df, ct)).ToHttpResult(http);
        });

        return v1Group;
    }

    private static async Task<bool> HasPermissionAsync(
        IPermissionEvaluator evaluator,
        ITenantContext tenant,
        string permissionKey,
        CancellationToken ct)
    {
        if (!tenant.UserId.HasValue) return false;
        var effective = await evaluator.GetEffectivePermissionsAsync(
            tenant.UserId.Value, tenant.TenantId, tenant.ActorType, tenant.CompanyType, ct);
        return effective is not null && effective.Permissions.Contains(permissionKey);
    }
}

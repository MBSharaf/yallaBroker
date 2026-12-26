using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
using Platform.Modules.Commissions.Application;
using Platform.Modules.Commissions.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Commissions.Endpoints;

/// <summary>
/// Thin Minimal API endpoints for Phase 14 Commission Management Engine (FR-26 + BR-06 + BR-13).
/// Developer retains 100% write sovereignty (0% platform cut). Platform Admin &amp; Brokerage mutations return 403.
/// </summary>
public static class CommissionEndpoints
{
    public static RouteGroupBuilder MapCommissionsModuleEndpoints(this RouteGroupBuilder v1Group)
    {
        var group = v1Group.MapGroup("/commissions")
            .WithTags("Commissions — Plans, Rules, Records & Payouts")
            .RequireAuthorization("ApprovedCompanyOnly")
            .RequirePlanFeature(PlanFeatures.Commissions);

        // ===== PLANS & RULES (Developer Only) =====
        group.MapGet("/plans", async (
            ICommissionPlanService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.ListPlansAsync(ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.View));

        group.MapGet("/plans/{planId:guid}", async (
            Guid planId,
            ICommissionPlanService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.GetPlanAsync(planId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.View));

        group.MapPost("/plans", async (
            CreateCommissionPlanRequest request,
            ICommissionPlanService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.CreatePlanAsync(request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<CreateCommissionPlanRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.PlansManage));

        group.MapPut("/plans/{planId:guid}", async (
            Guid planId,
            UpdateCommissionPlanRequest request,
            ICommissionPlanService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.UpdatePlanAsync(planId, request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateCommissionPlanRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.PlansManage));

        group.MapDelete("/plans/{planId:guid}", async (
            Guid planId,
            ICommissionPlanService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.DeletePlanAsync(planId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.PlansManage));

        group.MapPost("/plans/{planId:guid}/rules", async (
            Guid planId,
            CreateCommissionRuleRequest request,
            ICommissionPlanService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.CreateRuleAsync(planId, request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<CreateCommissionRuleRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.PlansManage));

        group.MapPut("/rules/{ruleId:guid}", async (
            Guid ruleId,
            UpdateCommissionRuleRequest request,
            ICommissionPlanService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.UpdateRuleAsync(ruleId, request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateCommissionRuleRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.PlansManage));

        group.MapDelete("/rules/{ruleId:guid}", async (
            Guid ruleId,
            ICommissionPlanService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.DeleteRuleAsync(ruleId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.PlansManage));

        group.MapPost("/preview", async (
            PreviewCommissionRequest request,
            ICommissionPlanService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.PreviewForDealAsync(request, ct)).ToHttpResult(http))
            .ValidateRequest<PreviewCommissionRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.View));

        // ===== RECORDS, SUMMARY, PAYOUTS & EXPORT =====
        group.MapGet("/summary", async (
            ICommissionRecordService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.GetSummaryAsync(ct)).ToHttpResult(http));

        group.MapGet("/records", async (
            Guid? developerId,
            Guid? brokerageId,
            Guid? projectId,
            Guid? dealId,
            CommissionStatus? status,
            string? search,
            int? page,
            int? pageSize,
            ICommissionRecordService svc,
            HttpContext http,
            CancellationToken ct) =>
        {
            var filter = new CommissionRecordFilter(developerId, brokerageId, projectId, dealId, status, search, page ?? 1, pageSize ?? 25);
            return (await svc.ListRecordsAsync(filter, ct)).ToHttpResult(http);
        });

        group.MapGet("/records/export", async (
            Guid? brokerageId,
            Guid? projectId,
            CommissionStatus? status,
            string? search,
            ICommissionRecordService svc,
            HttpContext http,
            CancellationToken ct) =>
        {
            var res = await svc.ExportCsvAsync(new CommissionRecordFilter(null, brokerageId, projectId, null, status, search), ct);
            if (res.IsFailure) return res.Error.ToProblemResult(http);
            return Results.File(Encoding.UTF8.GetBytes(res.Value!), "text/csv; charset=utf-8", "commissions-export.csv");
        }).RequireAuthorization(P.PolicyNameFor(P.Commissions.Export));

        group.MapGet("/records/{recordId:guid}", async (
            Guid recordId,
            ICommissionRecordService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.GetRecordDetailAsync(recordId, ct)).ToHttpResult(http));

        // The service applies the same scope as the list, for both kinds of company.
        group.MapGet("/records/{recordId:guid}/objections", async (Guid recordId, ICommissionObjectionService svc, HttpContext http, CancellationToken ct)
            => (await svc.ListAsync(recordId, ct)).ToHttpResult(http));
        group.MapPost("/records/{recordId:guid}/objections", async (Guid recordId, ObjectionTextRequest request, ICommissionObjectionService svc, HttpContext http, CancellationToken ct)
            => (await svc.OpenAsync(recordId, request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<ObjectionTextRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Pipeline.CommissionsView));
        group.MapPost("/objections/{objectionId:guid}/answer", async (Guid objectionId, ObjectionTextRequest request, ICommissionObjectionService svc, HttpContext http, CancellationToken ct)
            => (await svc.AnswerAsync(objectionId, request, ct)).ToHttpResult(http))
            .ValidateRequest<ObjectionTextRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.Approve));

        group.MapPost("/records", async (
            CreateCommissionRecordRequest request,
            ICommissionRecordService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.CreateRecordAsync(request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<CreateCommissionRecordRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.RecordsCreate));

        group.MapPut("/records/{recordId:guid}", async (
            Guid recordId,
            UpdateCommissionRecordRequest request,
            ICommissionRecordService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.UpdateRecordAsync(recordId, request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateCommissionRecordRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.RecordsCreate));

        group.MapPost("/records/{recordId:guid}/status", async (
            Guid recordId,
            TransitionCommissionStatusRequest request,
            ICommissionRecordService svc,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var canAct = await HasAnyPermissionAsync(permissions, tenant, ct, P.Commissions.Approve, P.Commissions.RecordsCreate);
            if (!canAct)
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", "Missing required commission approval or record permission.").ToProblemResult(http);
            }

            return (await svc.TransitionStatusAsync(recordId, request, ct)).ToHttpResult(http);
        }).ValidateRequest<TransitionCommissionStatusRequest>();

        group.MapPost("/records/{recordId:guid}/payments", async (
            Guid recordId,
            RecordCommissionPaymentRequest request,
            ICommissionRecordService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.RecordPaymentAsync(recordId, request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<RecordCommissionPaymentRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Commissions.PaymentsManage));

        return v1Group;
    }

    private static async Task<bool> HasAnyPermissionAsync(
        IPermissionEvaluator evaluator,
        ITenantContext tenant,
        CancellationToken ct,
        params string[] keys)
    {
        if (!tenant.UserId.HasValue) return false;
        var effective = await evaluator.GetEffectivePermissionsAsync(
            tenant.UserId.Value, tenant.TenantId, tenant.ActorType, tenant.CompanyType, ct);
        return effective is not null && keys.Any(k => effective.Permissions.Contains(k));
    }
}

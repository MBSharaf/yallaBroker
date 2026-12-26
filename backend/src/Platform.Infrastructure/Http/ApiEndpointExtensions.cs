using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Infrastructure.Http;

public static class ApiEndpointExtensions
{
    private const string ErrorTypeBaseUri = "https://api.realestate-b2b.local/errors/";

    public static RouteHandlerBuilder ValidateRequest<T>(this RouteHandlerBuilder route) where T : class
        => route.AddEndpointFilter(async (context, next) =>
        {
            var validator = context.HttpContext.RequestServices.GetRequiredService<IValidator<T>>();
            var request = context.Arguments.OfType<T>().FirstOrDefault();
            if (request is null)
            {
                return Error.Validation("VALIDATION_FAILED", "Request payload is required.")
                    .ToProblemResult(context.HttpContext);
            }

            var validation = await validator.ValidateAsync(request, context.HttpContext.RequestAborted);
            if (validation.IsValid)
            {
                return await next(context);
            }

            var errors = validation.Errors
                .GroupBy(e => e.PropertyName.TrimStart('.'))
                .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).Distinct().ToArray());

            return Error.Validation("VALIDATION_FAILED", "One or more validation errors occurred.", errors)
                .ToProblemResult(context.HttpContext);
        });

    /// <summary>Refuses companies whose plan does not include the feature. Works on one route or on a group.</summary>
    public static TBuilder RequirePlanFeature<TBuilder>(this TBuilder endpoints, string feature) where TBuilder : IEndpointConventionBuilder
        => endpoints.AddEndpointFilter(async (context, next) =>
        {
            var http = context.HttpContext;
            var services = http.RequestServices;
            return services.GetRequiredService<ITenantContext>().TenantId is { } companyId
                && await services.GetRequiredService<ICompanyEntitlementReader>().FindLockAsync(companyId, feature, http.RequestAborted) is { } locked
                    ? locked.ToProblemResult(http)
                    : await next(context);
        });

    public static ProblemDetails CreateProblemDetails(this Error error, HttpContext httpContext, string? correlationId = null)
    {
        var (status, title) = error.Type switch
        {
            ErrorType.Validation => (StatusCodes.Status400BadRequest, "Validation error"),
            ErrorType.NotFound => (StatusCodes.Status404NotFound, "Resource not found"),
            ErrorType.Conflict => (StatusCodes.Status409Conflict, "Conflict"),
            ErrorType.Unauthorized => (StatusCodes.Status401Unauthorized, "Unauthorized"),
            ErrorType.Forbidden => (StatusCodes.Status403Forbidden, "Forbidden"),
            _ => (StatusCodes.Status500InternalServerError, "Server error")
        };

        var problem = new ProblemDetails
        {
            Type = $"{ErrorTypeBaseUri}{error.Code.ToLowerInvariant().Replace('_', '-')}",
            Title = title,
            Status = status,
            Detail = error.Message,
            Instance = httpContext.Request.Path
        };
        problem.Extensions["errorCode"] = error.Code;
        problem.Extensions["correlationId"] = correlationId ?? httpContext.TraceIdentifier;
        if (error.ValidationErrors is not null)
        {
            problem.Extensions["errors"] = error.ValidationErrors;
        }

        return problem;
    }

    public static IResult ToProblemResult(this Error error, HttpContext httpContext, string? correlationId = null)
        => Results.Problem(error.CreateProblemDetails(httpContext, correlationId));

    public static ObjectResult ToActionProblemResult(this Error error, HttpContext httpContext, string? correlationId = null)
    {
        var problem = error.CreateProblemDetails(httpContext, correlationId);
        return new ObjectResult(problem)
        {
            StatusCode = problem.Status,
            ContentTypes = { "application/problem+json" }
        };
    }

    public static IResult ToHttpResult(this Result result, HttpContext httpContext, string? correlationId = null)
        => result.IsSuccess
            ? Results.NoContent()
            : result.Error.ToProblemResult(httpContext, correlationId);

    public static IResult ToHttpResult<T>(
        this Result<T> result,
        HttpContext httpContext,
        bool created = false,
        string? createdLocation = null,
        string? correlationId = null)
    {
        if (result.IsFailure)
        {
            return result.Error.ToProblemResult(httpContext, correlationId);
        }

        return created
            ? Results.Created(createdLocation, result.Value)
            : Results.Ok(result.Value);
    }

    public static IResult ToCreatedResult<T>(
        this Result<T> result,
        Func<T, string> locationFactory,
        HttpContext httpContext,
        string? correlationId = null)
    {
        if (result.IsFailure)
        {
            return result.Error.ToProblemResult(httpContext, correlationId);
        }

        return Results.Created(locationFactory(result.Value!), result.Value);
    }

    public static string? GetClientIp(this HttpContext httpContext)
        => httpContext.Connection.RemoteIpAddress?.ToString();
}

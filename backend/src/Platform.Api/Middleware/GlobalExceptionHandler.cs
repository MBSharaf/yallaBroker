using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Platform.Shared.Abstractions;

namespace Platform.Api.Middleware;

public sealed class GlobalExceptionHandler(
    ILogger<GlobalExceptionHandler> logger,
    IHostEnvironment environment) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var tenantContext = httpContext.RequestServices.GetService<ITenantContext>();
        var correlationId = tenantContext?.CorrelationId ?? httpContext.TraceIdentifier;

        var (status, title, errorCode, detail) = exception switch
        {
            DbUpdateConcurrencyException => (
                StatusCodes.Status409Conflict,
                "Concurrency conflict",
                "CONCURRENCY_CONFLICT",
                "The resource was modified by another request. Please refresh and retry."),
            UnauthorizedAccessException => (
                StatusCodes.Status403Forbidden,
                "Access forbidden",
                "ACCESS_FORBIDDEN",
                "You do not have permission to perform this action."),
            ArgumentException argEx => (
                StatusCodes.Status400BadRequest,
                "Invalid request",
                "INVALID_ARGUMENT",
                argEx.Message),
            _ => (
                StatusCodes.Status500InternalServerError,
                "An unexpected error occurred",
                "INTERNAL_SERVER_ERROR",
                environment.IsDevelopment()
                    ? exception.Message
                    : "An internal error occurred while processing your request.")
        };

        if (status >= 500)
        {
            logger.LogError(exception, "Unhandled exception (CorrelationId: {CorrelationId})", correlationId);
        }
        else
        {
            logger.LogWarning(exception, "Handled domain/protocol exception {ErrorCode} (CorrelationId: {CorrelationId})", errorCode, correlationId);
        }

        var problem = new ProblemDetails
        {
            Type = $"https://api.realestate-b2b.local/errors/{errorCode.ToLowerInvariant().Replace('_', '-')}",
            Title = title,
            Status = status,
            Detail = detail,
            Instance = httpContext.Request.Path
        };
        problem.Extensions["errorCode"] = errorCode;
        problem.Extensions["correlationId"] = correlationId;

        httpContext.Response.StatusCode = status;
        httpContext.Response.ContentType = "application/problem+json";
        await httpContext.Response.WriteAsJsonAsync(problem, cancellationToken);
        return true;
    }
}

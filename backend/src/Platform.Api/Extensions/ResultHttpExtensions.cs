using Microsoft.AspNetCore.Mvc;
using Platform.Shared.Primitives;

namespace Platform.Api.Extensions;

public static class ResultHttpExtensions
{
    public static IResult ToProblemResult(this Error error, HttpContext httpContext, string correlationId)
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
            Type = $"https://api.realestate-b2b.local/errors/{error.Code.ToLowerInvariant().Replace('_', '-')}",
            Title = title,
            Status = status,
            Detail = error.Message,
            Instance = httpContext.Request.Path
        };
        problem.Extensions["errorCode"] = error.Code;
        problem.Extensions["correlationId"] = correlationId;
        if (error.ValidationErrors is not null)
        {
            problem.Extensions["errors"] = error.ValidationErrors;
        }

        return Results.Problem(problem);
    }
}

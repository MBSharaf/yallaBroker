using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Platform.Modules.Catalog.Persistence;

/// <summary>
/// For a short page out of very many matches. The isolation rules make SQL Server expect almost no match, so it may read and sort the
/// whole market for 20 rows. This hint keeps the order of the index, and the query stops as soon as the page is full.
/// </summary>
public sealed class FirstRowsHint : DbCommandInterceptor
{
    private const string Tag = "first-rows";
    private const string Hint = "\nOPTION (LOOP JOIN, MAXDOP 1)";

    public static IQueryable<T> Apply<T>(IQueryable<T> query) => query.TagWith(Tag);

    public override InterceptionResult<DbDataReader> ReaderExecuting(DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result)
    {
        AddHint(command);
        return result;
    }

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
        DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        AddHint(command);
        return ValueTask.FromResult(result);
    }

    private static void AddHint(DbCommand command)
    {
        if (command.CommandText.Contains($"-- {Tag}", StringComparison.Ordinal))
        {
            command.CommandText += Hint;
        }
    }
}

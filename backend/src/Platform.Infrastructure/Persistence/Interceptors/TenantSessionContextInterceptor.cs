using System.Data;
using System.Data.Common;
using System.Runtime.CompilerServices;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;

namespace Platform.Infrastructure.Persistence.Interceptors;

/// <summary>
/// Tells SQL Server who is asking, so its RLS policies isolate the companies without leakage through pooled connections.
/// The pool clears the session context each time it hands out a connection, so the first command after every open carries it:
/// queries and saves in the same round trip, everything else in a command of its own just before.
/// A command that goes around EF Core (plain ADO.NET) has no context, and the policies then show it no rows at all.
/// </summary>
public sealed class TenantSessionContextInterceptor(ITenantContext tenantContext) : DbConnectionInterceptor, IDbCommandInterceptor
{
    private const string SetContextSql = """
        EXEC sys.sp_set_session_context @key = N'TenantId',       @value = @TenantId,       @read_only = 0;
        EXEC sys.sp_set_session_context @key = N'UserId',         @value = @UserId,         @read_only = 0;
        EXEC sys.sp_set_session_context @key = N'CompanyType',    @value = @CompanyType,    @read_only = 0;
        EXEC sys.sp_set_session_context @key = N'IsPlatformVip',  @value = @IsPlatformVip,  @read_only = 0;
        EXEC sys.sp_set_session_context @key = N'IsSystemBypass', @value = @IsSystemBypass, @read_only = 0;
        """;

    /// <summary>Names that no query uses. SQL Server does not tell "@TenantId" from a "@tenantId" of a query.</summary>
    private const string InlinePrefix = "@yb_session_";
    private static readonly string InlineContextSql = SetContextSql.Replace("@value = @", $"@value = {InlinePrefix}", StringComparison.Ordinal) + Environment.NewLine;

    /// <summary>SQL Server takes at most 2,100 parameters, and large saves of EF Core come close to it.</summary>
    private const int MaxParametersToJoin = 2_000;

    /// <summary>The connections that were opened and have not been told yet.</summary>
    private readonly ConditionalWeakTable<DbConnection, object> _untold = [];

    public override Task ConnectionOpenedAsync(DbConnection connection, ConnectionEndEventData eventData, CancellationToken cancellationToken = default)
    {
        ConnectionOpened(connection, eventData);
        return Task.CompletedTask;
    }

    public override void ConnectionOpened(DbConnection connection, ConnectionEndEventData eventData)
    {
        if (connection is SqlConnection)
        {
            _untold.AddOrUpdate(connection, this);
        }
    }

    public InterceptionResult<DbDataReader> ReaderExecuting(DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result)
    {
        Tell(command, eventData.CommandSource);
        return result;
    }

    public InterceptionResult<object> ScalarExecuting(DbCommand command, CommandEventData eventData, InterceptionResult<object> result)
    {
        Tell(command, eventData.CommandSource);
        return result;
    }

    public InterceptionResult<int> NonQueryExecuting(DbCommand command, CommandEventData eventData, InterceptionResult<int> result)
    {
        Tell(command, eventData.CommandSource);
        return result;
    }

    public async ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
        DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        await TellAsync(command, eventData.CommandSource, cancellationToken);
        return result;
    }

    public async ValueTask<InterceptionResult<object>> ScalarExecutingAsync(
        DbCommand command, CommandEventData eventData, InterceptionResult<object> result, CancellationToken cancellationToken = default)
    {
        await TellAsync(command, eventData.CommandSource, cancellationToken);
        return result;
    }

    public async ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(
        DbCommand command, CommandEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        await TellAsync(command, eventData.CommandSource, cancellationToken);
        return result;
    }

    private void Tell(DbCommand command, CommandSource source)
    {
        if (!IsUntold(command, out var connection) || TryJoin(command, source))
        {
            return;
        }

        using var session = BuildSessionCommand(connection);
        session.Transaction = (SqlTransaction?)command.Transaction;
        session.ExecuteNonQuery();
        _untold.Remove(connection);
    }

    private async ValueTask TellAsync(DbCommand command, CommandSource source, CancellationToken cancellationToken)
    {
        if (!IsUntold(command, out var connection) || TryJoin(command, source))
        {
            return;
        }

        await using var session = BuildSessionCommand(connection);
        session.Transaction = (SqlTransaction?)command.Transaction;
        await session.ExecuteNonQueryAsync(cancellationToken);
        _untold.Remove(connection);
    }

    private bool IsUntold(DbCommand command, out SqlConnection connection)
    {
        connection = (command.Connection as SqlConnection)!;
        return connection is not null && _untold.TryGetValue(connection, out _);
    }

    /// <summary>Only for SQL that EF Core wrote. Hand-written SQL and migrations may have to be the first of their batch.</summary>
    private bool TryJoin(DbCommand command, CommandSource source)
    {
        if (source is not (CommandSource.LinqQuery or CommandSource.SaveChanges or CommandSource.ExecuteUpdate or CommandSource.ExecuteDelete)
            || command.Parameters.Count > MaxParametersToJoin)
        {
            return false;
        }

        command.CommandText = InlineContextSql + command.CommandText;
        foreach (var parameter in BuildParameters(InlinePrefix))
        {
            command.Parameters.Add(parameter);
        }

        _untold.Remove(command.Connection!);
        return true;
    }

    public SqlCommand BuildSessionCommand(SqlConnection sqlConnection)
    {
        var command = sqlConnection.CreateCommand();
        command.CommandText = SetContextSql;
        command.CommandType = CommandType.Text;
        command.Parameters.AddRange(BuildParameters("@"));
        _ = SqlSessionContextKeys.TenantId;
        return command;
    }

    /// <summary>A bypass sees every row, so the policies need not join other tables to learn what a brokerage may see.</summary>
    private byte SessionCompanyType => tenantContext.IsSystemBypass ? (byte)0 : (byte)tenantContext.CompanyType;

    private SqlParameter[] BuildParameters(string prefix) =>
    [
        new($"{prefix}TenantId", SqlDbType.UniqueIdentifier) { Value = tenantContext.TenantId.HasValue ? tenantContext.TenantId.Value : DBNull.Value },
        new($"{prefix}UserId", SqlDbType.UniqueIdentifier) { Value = tenantContext.UserId.HasValue ? tenantContext.UserId.Value : DBNull.Value },
        new($"{prefix}CompanyType", SqlDbType.TinyInt) { Value = SessionCompanyType },
        new($"{prefix}IsPlatformVip", SqlDbType.Bit) { Value = tenantContext.IsPlatformVip },
        new($"{prefix}IsSystemBypass", SqlDbType.Bit) { Value = tenantContext.IsSystemBypass }
    ];
}

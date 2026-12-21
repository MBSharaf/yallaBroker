using System.Data;
using System.Data.Common;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;

namespace Platform.Infrastructure.Persistence.Interceptors;

/// <summary>
/// Injects verified tenant session context into Microsoft SQL Server on EVERY pooled
/// connection checkout (ConnectionOpened / ConnectionOpenedAsync) so SQL Server RLS
/// policies enforce hard database-level isolation without cross-request pool leakage.
/// </summary>
public sealed class TenantSessionContextInterceptor(ITenantContext tenantContext) : DbConnectionInterceptor
{
    private const string SetContextSql = """
        EXEC sys.sp_set_session_context @key = N'TenantId',       @value = @TenantId,       @read_only = 0;
        EXEC sys.sp_set_session_context @key = N'UserId',         @value = @UserId,         @read_only = 0;
        EXEC sys.sp_set_session_context @key = N'CompanyType',    @value = @CompanyType,    @read_only = 0;
        EXEC sys.sp_set_session_context @key = N'IsPlatformVip',  @value = @IsPlatformVip,  @read_only = 0;
        EXEC sys.sp_set_session_context @key = N'IsSystemBypass', @value = @IsSystemBypass, @read_only = 0;
        """;

    public override async Task ConnectionOpenedAsync(
        DbConnection connection,
        ConnectionEndEventData eventData,
        CancellationToken cancellationToken = default)
    {
        await base.ConnectionOpenedAsync(connection, eventData, cancellationToken);
        await ApplySessionContextAsync(connection, cancellationToken);
    }

    public override void ConnectionOpened(DbConnection connection, ConnectionEndEventData eventData)
    {
        base.ConnectionOpened(connection, eventData);
        ApplySessionContextSync(connection);
    }

    private async Task ApplySessionContextAsync(DbConnection connection, CancellationToken cancellationToken)
    {
        if (connection is not SqlConnection sqlConnection)
        {
            return;
        }

        await using var command = BuildSessionCommand(sqlConnection);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private void ApplySessionContextSync(DbConnection connection)
    {
        if (connection is not SqlConnection sqlConnection)
        {
            return;
        }

        using var command = BuildSessionCommand(sqlConnection);
        command.ExecuteNonQuery();
    }

    public SqlCommand BuildSessionCommand(SqlConnection sqlConnection)
    {
        var command = sqlConnection.CreateCommand();
        command.CommandText = SetContextSql;
        command.CommandType = CommandType.Text;

        command.Parameters.Add(new SqlParameter("@TenantId", SqlDbType.UniqueIdentifier)
        {
            Value = tenantContext.TenantId.HasValue ? tenantContext.TenantId.Value : DBNull.Value
        });
        command.Parameters.Add(new SqlParameter("@UserId", SqlDbType.UniqueIdentifier)
        {
            Value = tenantContext.UserId.HasValue ? tenantContext.UserId.Value : DBNull.Value
        });
        command.Parameters.Add(new SqlParameter("@CompanyType", SqlDbType.TinyInt)
        {
            Value = (byte)tenantContext.CompanyType
        });
        command.Parameters.Add(new SqlParameter("@IsPlatformVip", SqlDbType.Bit)
        {
            Value = tenantContext.IsPlatformVip
        });
        command.Parameters.Add(new SqlParameter("@IsSystemBypass", SqlDbType.Bit)
        {
            Value = tenantContext.IsSystemBypass
        });

        _ = SqlSessionContextKeys.TenantId;
        return command;
    }
}

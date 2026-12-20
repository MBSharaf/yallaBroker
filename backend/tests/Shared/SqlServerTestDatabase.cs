using Microsoft.Data.SqlClient;
using Testcontainers.MsSql;

namespace Platform.TestSupport;

/// <summary>
/// A throwaway SQL Server database. Uses the server in TEST_SQLSERVER when it is set (for example
/// LocalDB, so no Docker is needed) and a Testcontainers instance otherwise, as in CI.
/// </summary>
public sealed class SqlServerTestDatabase : IAsyncDisposable
{
    public const string ServerVariable = "TEST_SQLSERVER";

    private readonly MsSqlContainer? _container;
    private readonly string _databaseName = $"YB_Test_{Guid.NewGuid():N}";

    public static string? ConfiguredServer => Environment.GetEnvironmentVariable(ServerVariable);

    public string ConnectionString { get; private set; } = string.Empty;

    public SqlServerTestDatabase()
    {
        if (string.IsNullOrWhiteSpace(ConfiguredServer))
        {
            _container = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2022-latest").Build();
        }
    }

    public async Task StartAsync()
    {
        if (_container is not null)
        {
            await _container.StartAsync();
        }

        ConnectionString = new SqlConnectionStringBuilder(_container?.GetConnectionString() ?? ConfiguredServer)
        {
            InitialCatalog = _databaseName
        }.ConnectionString;
    }

    public async ValueTask DisposeAsync()
    {
        if (_container is not null)
        {
            await _container.DisposeAsync();
            return;
        }

        SqlConnection.ClearAllPools();
        await using var connection = new SqlConnection(ConfiguredServer);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"""
            IF DB_ID(N'{_databaseName}') IS NOT NULL
            BEGIN
                ALTER DATABASE [{_databaseName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
                DROP DATABASE [{_databaseName}];
            END
            """;
        await command.ExecuteNonQueryAsync();
    }
}

using Microsoft.Data.SqlClient;
using Testcontainers.MsSql;

namespace Platform.TestSupport;

/// <summary>
/// A throwaway SQL Server database. Uses the server in TEST_SQLSERVER when it is set (for example
/// LocalDB, so no Docker is needed) and otherwise one Testcontainers server that the whole test run
/// shares, as in CI. A server per test class would start a dozen of them at once.
/// </summary>
public sealed class SqlServerTestDatabase : IAsyncDisposable
{
    public const string ServerVariable = "TEST_SQLSERVER";

    // Testcontainers removes the container when the test process ends.
    private static readonly Lazy<Task<string>> SharedServer = new(async () =>
    {
        var container = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2022-latest").Build();
        await container.StartAsync();
        return container.GetConnectionString();
    });

    private readonly string _databaseName = $"YB_Test_{Guid.NewGuid():N}";

    private string? _server;

    public static string? ConfiguredServer => Environment.GetEnvironmentVariable(ServerVariable);

    public string ConnectionString { get; private set; } = string.Empty;

    public async Task StartAsync()
    {
        _server = string.IsNullOrWhiteSpace(ConfiguredServer) ? await SharedServer.Value : ConfiguredServer;
        ConnectionString = new SqlConnectionStringBuilder(_server)
        {
            InitialCatalog = _databaseName
        }.ConnectionString;
    }

    public async ValueTask DisposeAsync()
    {
        if (_server is null)
        {
            return;
        }

        SqlConnection.ClearAllPools();
        await using var connection = new SqlConnection(_server);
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

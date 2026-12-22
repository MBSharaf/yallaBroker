using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Platform.Infrastructure.Persistence;

public static class CompanyLock
{
    private const int WaitMs = 10_000;

    /// <summary>
    /// Lets one request at a time work on a company's <paramref name="purpose"/>, so that "count, then insert" can not pass
    /// a plan's limit when requests arrive together. Hold it from the count until the save.
    /// SQL Server frees the lock by itself when the connection closes.
    /// </summary>
    public static async Task<IAsyncDisposable> LockCompanyAsync(this DbContext db, Guid tenantId, string purpose, CancellationToken ct)
    {
        if (!db.Database.IsSqlServer())
        {
            return new Releaser(null, string.Empty);
        }

        var resource = $"{purpose}:{tenantId:N}";
        // The lock belongs to the connection, so this one stays open until the lock is released.
        await db.Database.OpenConnectionAsync(ct);
        try
        {
            var result = new SqlParameter("@result", SqlDbType.Int) { Direction = ParameterDirection.Output };
            await db.Database.ExecuteSqlRawAsync(
                "EXEC @result = sp_getapplock @Resource = @resource, @LockMode = 'Exclusive', @LockOwner = 'Session', @LockTimeout = @wait;",
                [result, new SqlParameter("@resource", resource), new SqlParameter("@wait", WaitMs)],
                ct);
            if ((int)result.Value < 0)
            {
                throw new DbUpdateConcurrencyException($"Another request is still changing '{purpose}' of this company.");
            }

            return new Releaser(db, resource);
        }
        catch
        {
            await db.Database.CloseConnectionAsync();
            throw;
        }
    }

    private sealed class Releaser(DbContext? db, string resource) : IAsyncDisposable
    {
        public async ValueTask DisposeAsync()
        {
            if (db is null)
            {
                return;
            }

            try
            {
                await db.Database.ExecuteSqlRawAsync(
                    "EXEC sp_releaseapplock @Resource = @resource, @LockOwner = 'Session';", new SqlParameter("@resource", resource));
            }
            finally
            {
                await db.Database.CloseConnectionAsync();
            }
        }
    }
}

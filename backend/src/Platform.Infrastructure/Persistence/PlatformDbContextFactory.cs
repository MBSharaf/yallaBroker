using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Platform.Shared.Abstractions;

namespace Platform.Infrastructure.Persistence;

/// <summary>
/// Design-time factory for `dotnet ef migrations add / script` without requiring live runtime config.
/// </summary>
public sealed class PlatformDbContextFactory : IDesignTimeDbContextFactory<PlatformDbContext>
{
    public PlatformDbContext CreateDbContext(string[] args)
    {
        var connectionString = Environment.GetEnvironmentVariable("SQL_SERVER_CONNECTION_STRING")
            ?? "Server=(localdb)\\mssqllocaldb;Database=RealEstateB2B_DesignTime;Trusted_Connection=True;TrustServerCertificate=True;";

        var optionsBuilder = new DbContextOptionsBuilder<PlatformDbContext>();
        optionsBuilder.UseSqlServer(connectionString, sql =>
            sql.MigrationsAssembly(typeof(PlatformDbContext).Assembly.FullName));

        var systemTenantContext = new TenantContext();
        systemTenantContext.SetSystemWorkerContext("design-time");
        return new PlatformDbContext(optionsBuilder.Options, systemTenantContext);
    }
}

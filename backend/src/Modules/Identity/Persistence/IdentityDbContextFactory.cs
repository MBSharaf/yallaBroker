using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Identity.Persistence;

public sealed class IdentityDbContextFactory : IDesignTimeDbContextFactory<IdentityDbContext>
{
    public IdentityDbContext CreateDbContext(string[] args)
    {
        var connectionString = Environment.GetEnvironmentVariable("SQL_SERVER_CONNECTION_STRING")
            ?? "Server=(localdb)\\mssqllocaldb;Database=RealEstateB2B_DesignTime;Trusted_Connection=True;TrustServerCertificate=True;";

        var optionsBuilder = new DbContextOptionsBuilder<IdentityDbContext>();
        optionsBuilder.UseSqlServer(connectionString, sql =>
        {
            sql.MigrationsAssembly(typeof(IdentityDbContext).Assembly.FullName);
            sql.MigrationsHistoryTable("__EFMigrationsHistory", "idn");
        });

        var systemTenantContext = new TenantContext();
        systemTenantContext.SetSystemWorkerContext("identity-design-time");
        return new IdentityDbContext(optionsBuilder.Options, systemTenantContext);
    }
}

using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Teams.Persistence;

public sealed class TeamsDbContextFactory : IDesignTimeDbContextFactory<TeamsDbContext>
{
    public TeamsDbContext CreateDbContext(string[] args)
    {
        var connectionString = Environment.GetEnvironmentVariable("SQL_SERVER_CONNECTION_STRING")
            ?? "Server=(localdb)\\mssqllocaldb;Database=RealEstateB2B_DesignTime;Trusted_Connection=True;TrustServerCertificate=True;";

        var optionsBuilder = new DbContextOptionsBuilder<TeamsDbContext>();
        optionsBuilder.UseSqlServer(connectionString, sql =>
        {
            sql.MigrationsAssembly(typeof(TeamsDbContext).Assembly.FullName);
            sql.MigrationsHistoryTable("__EFMigrationsHistory", "tms");
        });

        var systemTenantContext = new TenantContext();
        systemTenantContext.SetSystemWorkerContext("teams-design-time");
        return new TeamsDbContext(optionsBuilder.Options, systemTenantContext);
    }
}

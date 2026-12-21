using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Crm.Persistence;

public sealed class CrmDbContextFactory : IDesignTimeDbContextFactory<CrmDbContext>
{
    public CrmDbContext CreateDbContext(string[] args)
    {
        var cs = Environment.GetEnvironmentVariable("SQL_SERVER_CONNECTION_STRING")
            ?? "Server=localhost,1433;Database=RealEstatePlatform_Dev;User Id=sa;Password=DesignTimeOnly!2026;TrustServerCertificate=True;";
        var options = new DbContextOptionsBuilder<CrmDbContext>()
            .UseSqlServer(cs, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "crm"))
            .Options;
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("ef-design-time");
        return new CrmDbContext(options, ctx);
    }
}

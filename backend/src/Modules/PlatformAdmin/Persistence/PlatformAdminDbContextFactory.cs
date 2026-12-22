using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Platform.Shared.Abstractions;

namespace Platform.Modules.PlatformAdmin.Persistence;

public sealed class PlatformAdminDbContextFactory : IDesignTimeDbContextFactory<PlatformAdminDbContext>
{
    public PlatformAdminDbContext CreateDbContext(string[] args)
    {
        var cs = Environment.GetEnvironmentVariable("SQL_SERVER_CONNECTION_STRING")
            ?? "Server=localhost,1433;Database=YallaBrokerDesign;User Id=sa;Password=DesignTimeOnly_NotUsed!1;TrustServerCertificate=True;";

        var options = new DbContextOptionsBuilder<PlatformAdminDbContext>()
            .UseSqlServer(cs, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", PlatformAdminDbContext.Schema))
            .Options;

        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("ef-design-time");
        return new PlatformAdminDbContext(options, ctx);
    }
}

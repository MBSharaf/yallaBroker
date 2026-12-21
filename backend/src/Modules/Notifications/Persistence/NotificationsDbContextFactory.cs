using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Notifications.Persistence;

public sealed class NotificationsDbContextFactory : IDesignTimeDbContextFactory<NotificationsDbContext>
{
    public NotificationsDbContext CreateDbContext(string[] args)
    {
        var cs = Environment.GetEnvironmentVariable("SQL_SERVER_CONNECTION_STRING")
            ?? "Server=localhost,1433;Database=RealEstatePlatform_Dev;User Id=sa;Password=DesignTimeOnly!2026;TrustServerCertificate=True;";
        var options = new DbContextOptionsBuilder<NotificationsDbContext>()
            .UseSqlServer(cs, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "ntf"))
            .Options;
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("ef-design-time");
        return new NotificationsDbContext(options, ctx);
    }
}

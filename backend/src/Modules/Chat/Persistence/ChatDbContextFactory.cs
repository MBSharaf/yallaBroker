using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Chat.Persistence;

public sealed class ChatDbContextFactory : IDesignTimeDbContextFactory<ChatDbContext>
{
    public ChatDbContext CreateDbContext(string[] args)
    {
        var cs = Environment.GetEnvironmentVariable("SQL_SERVER_CONNECTION_STRING")
            ?? "Server=localhost,1433;Database=RealEstatePlatform_Dev;User Id=sa;Password=DesignTimeOnly!2026;TrustServerCertificate=True;";
        var options = new DbContextOptionsBuilder<ChatDbContext>()
            .UseSqlServer(cs, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "cht"))
            .Options;
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("ef-design-time");
        return new ChatDbContext(options, ctx);
    }
}

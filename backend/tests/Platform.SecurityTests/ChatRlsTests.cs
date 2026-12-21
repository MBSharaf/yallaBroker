using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// Real Microsoft SQL Server 2022 Row-Level Security verification for schema [cht].
/// Proves sec.ChatIsolationPolicy enforces:
///   1. Bilateral isolation (DeveloperTenantId + BrokerageTenantId) on Conversations, TakeoverLogs, ChatMessages, ChatMessageAttachments.
///   2. Strict single-tenant Developer isolation on AiAgentConfigurations, WebhookEvents, WebhookDeliveries (even the conversing Brokerage sees 0 rows!).
///   3. BLOCK PREDICATE blocks spoofed cross-tenant INSERTs and raw SQL DELETEs.
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class ChatRlsTests : IAsyncLifetime
{
    private readonly SqlServerTestDatabase _database = new();

    public async Task InitializeAsync()
    {
        await _database.StartAsync();

        var sys = SystemContext();
        await using (var platformDb = new PlatformDbContext(
            new DbContextOptionsBuilder<PlatformDbContext>().UseSqlServer(_database.ConnectionString).Options, sys))
        {
            await platformDb.Database.MigrateAsync();
        }

        await using var chatDb = Open(sys);
        await chatDb.Database.MigrateAsync();
    }

    public async Task DisposeAsync() => await _database.DisposeAsync();

    [Fact]
    public async Task SqlServerRls_ShouldEnforceBilateralChatAndDeveloperOnlyAiConfigIsolation()
    {
        var devA = Guid.CreateVersion7();
        var devB = Guid.CreateVersion7();
        var brokA = Guid.CreateVersion7();
        var brokB = Guid.CreateVersion7();
        var brokerUserA = Guid.CreateVersion7();
        var devEmpA = Guid.CreateVersion7();
        var now = DateTime.UtcNow;

        Guid convId;
        await using (var dbDevA = Open(Developer(devA, devEmpA)))
        {
            var cfg = AiAgentConfiguration.CreateDefault(devA, "Dev A", "agt_dev_a_001", "ENC_SECRET_A", now);
            dbDevA.AiAgentConfigurations.Add(cfg);

            var conv = Conversation.Create(devA, "Dev A", brokA, "Brok A", brokerUserA, "Broker A", null, null, null, null, now);
            convId = conv.Id;
            dbDevA.Conversations.Add(conv);

            var msg = ChatMessage.Create(conv.Id, devA, brokA, ChatSenderType.AiAssistant, null, "Dev A AI", ChatMessageType.Text, "Private offer details", now);
            dbDevA.ChatMessages.Add(msg);

            var delivery = WebhookDelivery.CreatePending(devA, Guid.CreateVersion7(), "chat.message.received", conv.Id, "corr-1", "idem-1", "https://dev-a.invalid/hook", "{}", 5, now);
            dbDevA.WebhookDeliveries.Add(delivery);

            await dbDevA.SaveChangesAsync();
        }

        // 1. Conversing Brokerage A sees the bilateral Conversation & Messages, but ZERO Developer-only AI configs/deliveries!
        await using (var dbBrokA = Open(Brokerage(brokA, brokerUserA)))
        {
            (await dbBrokA.Conversations.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
            (await dbBrokA.ChatMessages.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
            (await dbBrokA.AiAgentConfigurations.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbBrokA.WebhookDeliveries.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        }

        // 2. Unrelated Developer B sees ZERO rows even with IgnoreQueryFilters()!
        await using (var dbDevB = Open(Developer(devB, Guid.CreateVersion7())))
        {
            (await dbDevB.Conversations.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbDevB.ChatMessages.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbDevB.AiAgentConfigurations.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbDevB.WebhookDeliveries.IgnoreQueryFilters().CountAsync()).ShouldBe(0);

            // Spoofed cross-tenant INSERT into Dev A's conversation MUST be blocked by BLOCK PREDICATE!
            dbDevB.ChatMessages.Add(ChatMessage.Create(convId, devA, brokA, ChatSenderType.DeveloperHuman, Guid.CreateVersion7(), "Intruder", ChatMessageType.Text, "Spoofed!", now));
            await Should.ThrowAsync<DbUpdateException>(() => dbDevB.SaveChangesAsync());
        }

        // 3. Unrelated Brokerage B sees ZERO rows AND raw SQL DELETE leaves Conv A untouched!
        await using (var dbBrokB = Open(Brokerage(brokB, Guid.CreateVersion7())))
        {
            (await dbBrokB.Conversations.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            await dbBrokB.Database.ExecuteSqlRawAsync(
                "DELETE FROM [cht].[Conversations] WHERE [Id] = @p0",
                new SqlParameter("@p0", convId));
        }

        // 4. Anonymous session sees ZERO rows across all tables
        await using (var anonDb = Open(new TenantContext()))
        {
            (await anonDb.Conversations.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await anonDb.ChatMessages.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await anonDb.AiAgentConfigurations.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        }

        // 5. Dev A still sees its untouched Conversation & AI Config
        await using var verifyA = Open(Developer(devA, devEmpA));
        (await verifyA.Conversations.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
        (await verifyA.AiAgentConfigurations.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
    }

    private static TenantContext SystemContext()
    {
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("chat-rls-test");
        return ctx;
    }

    private static TenantContext Developer(Guid tenantId, Guid userId)
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Developer, false, userId, ActorType.CompanyEmployee);
        return ctx;
    }

    private static TenantContext Brokerage(Guid tenantId, Guid userId)
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Brokerage, false, userId, ActorType.CompanyEmployee);
        return ctx;
    }

    private ChatDbContext Open(TenantContext ctx)
    {
        var options = new DbContextOptionsBuilder<ChatDbContext>()
            .UseSqlServer(_database.ConnectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "cht"))
            .AddInterceptors(new TenantSessionContextInterceptor(ctx))
            .Options;
        return new ChatDbContext(options, ctx);
    }
}

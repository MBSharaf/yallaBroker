using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Chat.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Chat.Persistence;

public sealed class ChatDbContext(
    DbContextOptions<ChatDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public DbSet<Conversation> Conversations => Set<Conversation>();
    public DbSet<ConversationTakeoverLog> ConversationTakeoverLogs => Set<ConversationTakeoverLog>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
    public DbSet<ChatMessageAttachment> ChatMessageAttachments => Set<ChatMessageAttachment>();
    public DbSet<AiAgentConfiguration> AiAgentConfigurations => Set<AiAgentConfiguration>();
    public DbSet<WebhookEvent> WebhookEvents => Set<WebhookEvent>();
    public DbSet<WebhookDelivery> WebhookDeliveries => Set<WebhookDelivery>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        var sql = Database.IsSqlServer();
        var schema = sql ? "cht" : null;
        var dt = sql ? "datetime2(3)" : "TEXT";

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);

        modelBuilder.Entity<Conversation>(entity =>
        {
            entity.ToTable("Conversations", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.BrokerDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.BrokerageName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.DeveloperName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.ContextProjectName).HasMaxLength(200);
            entity.Property(x => x.ContextUnitCode).HasMaxLength(80);
            entity.Property(x => x.ActiveHumanDisplayName).HasMaxLength(160);
            entity.Property(x => x.EscalationReason).HasMaxLength(400);
            entity.Property(x => x.LastMessagePreview).HasMaxLength(240);
            entity.Property(x => x.LastMessageAtUtc).HasColumnType(dt);
            entity.Property(x => x.TakeoverStartedAtUtc).HasColumnType(dt);
            entity.Property(x => x.TakeoverEndedAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql)
            {
                entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            }
            else
            {
                entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });
            }

            entity.HasIndex(x => new { x.DeveloperTenantId, x.State, x.LastMessageAtUtc })
                .HasDatabaseName("IX_Conversations_Dev_State_LastMsgAt");
            // The chat lists of a whole company, the newest first.
            // They hold what the isolation rules and the total ask for, so only the rows of the page are read.
            var ofDeveloper = entity.HasIndex(x => new { x.DeveloperTenantId, x.LastMessageAtUtc })
                .HasDatabaseName("IX_Conversations_Dev_LastMsgAt");
            var ofBrokerage = entity.HasIndex(x => new { x.BrokerageTenantId, x.LastMessageAtUtc })
                .HasDatabaseName("IX_Conversations_Brok_LastMsgAt");
            if (sql)
            {
                ofDeveloper.IncludeProperties(x => new { x.BrokerageTenantId, x.State, x.ActiveHumanEmployeeId, x.IsDeleted });
                ofBrokerage.IncludeProperties(x => new { x.DeveloperTenantId, x.State, x.BrokerUserId, x.IsDeleted });
            }
            entity.HasIndex(x => new { x.BrokerageTenantId, x.BrokerUserId, x.LastMessageAtUtc })
                .HasDatabaseName("IX_Conversations_Brok_Broker_LastMsgAt");
            entity.HasIndex(x => new { x.DeveloperTenantId, x.BrokerageTenantId, x.BrokerUserId, x.ContextProjectId })
                .HasDatabaseName("IX_Conversations_Lookup");
        });

        modelBuilder.Entity<ConversationTakeoverLog>(entity =>
        {
            entity.ToTable("ConversationTakeoverLogs", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.EmployeeDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.HandbackReason).HasMaxLength(400);
            entity.Property(x => x.StartedAtUtc).HasColumnType(dt);
            entity.Property(x => x.EndedAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.Conversation)
                .WithMany(c => c.TakeoverLogs)
                .HasForeignKey(x => x.ConversationId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.ConversationId, x.StartedAtUtc })
                .HasDatabaseName("IX_ConversationTakeoverLogs_ConvId_StartedAt");
        });

        modelBuilder.Entity<ChatMessage>(entity =>
        {
            entity.ToTable("ChatMessages", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.SenderDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.TextContent).HasMaxLength(4000);
            entity.Property(x => x.ClientMessageId).HasMaxLength(100);
            entity.Property(x => x.ReferencedUnitIdsJson).HasMaxLength(2000);
            entity.Property(x => x.MetadataJson).HasMaxLength(4000);
            entity.Property(x => x.ReadByBrokerAtUtc).HasColumnType(dt);
            entity.Property(x => x.ReadByDeveloperAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.Conversation)
                .WithMany(c => c.Messages)
                .HasForeignKey(x => x.ConversationId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.ConversationId, x.CreatedAtUtc })
                .HasDatabaseName("IX_ChatMessages_ConvId_CreatedAt");

            var clientIdIdx = entity.HasIndex(x => new { x.ConversationId, x.ClientMessageId })
                .IsUnique()
                .HasDatabaseName("UQ_ChatMessages_ConvId_ClientMessageId");
            clientIdIdx.HasFilter(sql ? "[ClientMessageId] IS NOT NULL AND [IsDeleted] = 0" : "\"ClientMessageId\" IS NOT NULL AND \"IsDeleted\" = 0");
        });

        modelBuilder.Entity<ChatMessageAttachment>(entity =>
        {
            entity.ToTable("ChatMessageAttachments", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.StorageKey).HasMaxLength(400).IsRequired();
            entity.Property(x => x.FileName).HasMaxLength(240).IsRequired();
            entity.Property(x => x.ContentType).HasMaxLength(120).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.Message)
                .WithMany(m => m.Attachments)
                .HasForeignKey(x => x.MessageId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasIndex(x => new { x.ConversationId, x.MessageId })
                .HasDatabaseName("IX_ChatMessageAttachments_ConvId_MsgId");
        });

        modelBuilder.Entity<AiAgentConfiguration>(entity =>
        {
            entity.ToTable("AiAgentConfigurations", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.AssistantDisplayNameEn).HasMaxLength(140).IsRequired();
            entity.Property(x => x.AssistantDisplayNameAr).HasMaxLength(140).IsRequired();
            entity.Property(x => x.AgentKeyId).HasMaxLength(80).IsRequired();
            entity.Property(x => x.WebhookHmacSecretProtected).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.OutboundWebhookUrl).HasMaxLength(500);
            entity.Property(x => x.EscalationKeywordsCsv).HasMaxLength(600).IsRequired();
            entity.Property(x => x.CredentialsRotatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql)
            {
                entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            }
            else
            {
                entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });
            }

            var tenantUq = entity.HasIndex(x => x.TenantId)
                .IsUnique()
                .HasDatabaseName("UQ_AiAgentConfigurations_TenantId");
            tenantUq.HasFilter(sql ? "[IsDeleted] = 0" : "\"IsDeleted\" = 0");

            var keyUq = entity.HasIndex(x => x.AgentKeyId)
                .IsUnique()
                .HasDatabaseName("UQ_AiAgentConfigurations_AgentKeyId");
            keyUq.HasFilter(sql ? "[IsDeleted] = 0" : "\"IsDeleted\" = 0");
        });

        modelBuilder.Entity<WebhookEvent>(entity =>
        {
            entity.ToTable("WebhookEvents", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.EventType).HasMaxLength(120).IsRequired();
            entity.Property(x => x.IdempotencyKey).HasMaxLength(160).IsRequired();
            entity.Property(x => x.CorrelationId).HasMaxLength(100).IsRequired();
            entity.Property(x => x.Outcome).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ReceivedAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasIndex(x => new { x.TenantId, x.Direction, x.IdempotencyKey })
                .IsUnique()
                .HasDatabaseName("UQ_WebhookEvents_Tenant_Direction_IdempotencyKey");
        });

        modelBuilder.Entity<WebhookDelivery>(entity =>
        {
            entity.ToTable("WebhookDeliveries", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.EventType).HasMaxLength(120).IsRequired();
            entity.Property(x => x.CorrelationId).HasMaxLength(100).IsRequired();
            entity.Property(x => x.IdempotencyKey).HasMaxLength(160).IsRequired();
            entity.Property(x => x.TargetUrl).HasMaxLength(500).IsRequired();
            entity.Property(x => x.PayloadJson).IsRequired();
            entity.Property(x => x.LastError).HasMaxLength(1000);
            entity.Property(x => x.NextRetryAtUtc).HasColumnType(dt);
            entity.Property(x => x.LastAttemptAtUtc).HasColumnType(dt);
            entity.Property(x => x.CompletedAtUtc).HasColumnType(dt);
            entity.Property(x => x.ClaimedUntilUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            var byStatus = entity.HasIndex(x => new { x.Status, x.NextRetryAtUtc })
                .HasDatabaseName("IX_WebhookDeliveries_Status_NextRetryAt");
            if (sql)
            {
                // Counting by status reads only the index, not the saved messages.
                byStatus.IncludeProperties(x => new { x.IsDeleted });
            }

            entity.HasIndex(x => new { x.TenantId, x.CreatedAtUtc })
                .HasDatabaseName("IX_WebhookDeliveries_TenantId_CreatedAt");
        });

        ApplyGlobalFilters(modelBuilder);
    }
}

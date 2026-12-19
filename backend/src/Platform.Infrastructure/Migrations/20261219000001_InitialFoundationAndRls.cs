using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Infrastructure.Persistence;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Platform.Infrastructure.Migrations;

/// <summary>
/// Phase 5 Initial Foundation Migration for Microsoft SQL Server:
/// Creates core/aud/adm schemas & tables, seeds default PlatformSettings,
/// and deploys SQL Server Row-Level Security (sec.TenantIsolationPolicy)
/// plus the aud.TR_AuditLogs_PreventModification append-only trigger.
/// </summary>
public partial class InitialFoundationAndRls : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.EnsureSchema(name: "adm");
        migrationBuilder.EnsureSchema(name: "aud");
        migrationBuilder.EnsureSchema(name: "core");

        migrationBuilder.CreateTable(
            name: "ActivityLogs",
            schema: "aud",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                ActorType = table.Column<byte>(type: "tinyint", nullable: false),
                ActivityType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                EntityType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                EntityId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                Summary = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                MetadataJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                OccurredAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ActivityLogs", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "AuditLogs",
            schema: "aud",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                ActorType = table.Column<byte>(type: "tinyint", nullable: false),
                Action = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                EntityType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                EntityId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                PreviousValuesJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                NewValuesJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                TimestampUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                IpAddress = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                CorrelationId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                OperationResult = table.Column<byte>(type: "tinyint", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AuditLogs", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "OutboxMessages",
            schema: "core",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                EventType = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                PayloadJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                CorrelationId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                OccurredAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                ProcessedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                RetryCount = table.Column<int>(type: "int", nullable: false),
                NextRetryAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                LastError = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                Status = table.Column<byte>(type: "tinyint", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_OutboxMessages", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "PlatformSettings",
            schema: "adm",
            columns: table => new
            {
                Key = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                Value = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                UpdatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PlatformSettings", x => x.Key);
            });

        migrationBuilder.CreateTable(
            name: "TenantSettings",
            schema: "core",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                Key = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                Value = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                UpdatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                DeletedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                DeletedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TenantSettings", x => x.Id);
            });

        migrationBuilder.InsertData(
            schema: "adm",
            table: "PlatformSettings",
            columns: ["Key", "Description", "UpdatedAtUtc", "UpdatedByUserId", "Value"],
            values: new object[,]
            {
                {
                    "DualVip.DefaultEarlyAccessHours",
                    "Default duration in hours for Platform VIP Early Access exclusivity before automatic Public transition.",
                    new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc),
                    null,
                    "48"
                },
                {
                    "LaunchBoost.DailySponsoredPushLimit",
                    "Maximum Sponsored Launch Boost push notifications allowed platform-wide per UTC day (Anti-Spam).",
                    new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc),
                    null,
                    "1"
                }
            });

        migrationBuilder.CreateIndex(
            name: "IX_ActivityLogs_TenantId_OccurredAtUtc",
            schema: "aud",
            table: "ActivityLogs",
            columns: ["TenantId", "OccurredAtUtc"]);

        migrationBuilder.CreateIndex(
            name: "IX_AuditLogs_CorrelationId",
            schema: "aud",
            table: "AuditLogs",
            column: "CorrelationId");

        migrationBuilder.CreateIndex(
            name: "IX_AuditLogs_TenantId_TimestampUtc",
            schema: "aud",
            table: "AuditLogs",
            columns: ["TenantId", "TimestampUtc"]);

        migrationBuilder.CreateIndex(
            name: "IX_OutboxMessages_Status_NextRetry_OccurredAt",
            schema: "core",
            table: "OutboxMessages",
            columns: ["Status", "NextRetryAtUtc", "OccurredAtUtc"]);

        migrationBuilder.CreateIndex(
            name: "UQ_TenantSettings_TenantId_Key",
            schema: "core",
            table: "TenantSettings",
            columns: ["TenantId", "Key"],
            unique: true,
            filter: "[IsDeleted] = 0");

        foreach (var batch in SqlServerRlsScripts.FoundationSecurityBatches)
        {
            migrationBuilder.Sql(batch);
        }
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        foreach (var batch in SqlServerRlsScripts.DropFoundationSecurityBatches)
        {
            migrationBuilder.Sql(batch);
        }

        migrationBuilder.DropTable(name: "ActivityLogs", schema: "aud");
        migrationBuilder.DropTable(name: "AuditLogs", schema: "aud");
        migrationBuilder.DropTable(name: "OutboxMessages", schema: "core");
        migrationBuilder.DropTable(name: "PlatformSettings", schema: "adm");
        migrationBuilder.DropTable(name: "TenantSettings", schema: "core");
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Knowledge.Persistence;

#nullable disable

namespace Platform.Modules.Knowledge.Migrations
{
    /// <inheritdoc />
    public partial class KnowledgeSchemaAndRls : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "knw");

            migrationBuilder.CreateTable(
                name: "KnowledgeDocuments",
                schema: "knw",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeveloperName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(220)", maxLength: 220, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    Category = table.Column<byte>(type: "tinyint", nullable: false),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ProjectName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    UnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UnitCode = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    VisibilityMode = table.Column<byte>(type: "tinyint", nullable: false),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    IsAiSourceEnabled = table.Column<bool>(type: "bit", nullable: false),
                    LanguageCode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    TagsCsv = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: true),
                    FaqQuestion = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    FaqAnswer = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    CurrentVersionNumber = table.Column<int>(type: "int", nullable: false),
                    CurrentStorageKey = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CurrentFileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: true),
                    CurrentContentType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    CurrentFileSizeBytes = table.Column<long>(type: "bigint", nullable: true),
                    CurrentFileVerified = table.Column<bool>(type: "bit", nullable: false),
                    PublishedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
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
                    table.PrimaryKey("PK_KnowledgeDocuments", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WhatsAppLinkEvents",
                schema: "knw",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ProjectName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    EventKind = table.Column<byte>(type: "tinyint", nullable: false),
                    LanguageCode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    OccurredAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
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
                    table.PrimaryKey("PK_WhatsAppLinkEvents", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "KnowledgeDocumentVersions",
                schema: "knw",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    KnowledgeDocumentId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    VersionNumber = table.Column<int>(type: "int", nullable: false),
                    ChangeNote = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: false),
                    StorageKey = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    FileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: true),
                    ContentType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    FileSizeBytes = table.Column<long>(type: "bigint", nullable: true),
                    IsFileVerified = table.Column<bool>(type: "bit", nullable: false),
                    TextContentSnapshot = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    UploadedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UploadedByDisplayName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    PublishedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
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
                    table.PrimaryKey("PK_KnowledgeDocumentVersions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_KnowledgeDocumentVersions_KnowledgeDocuments_KnowledgeDocumentId",
                        column: x => x.KnowledgeDocumentId,
                        principalSchema: "knw",
                        principalTable: "KnowledgeDocuments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_KnowledgeDocs_Dev_AiSource_Visibility",
                schema: "knw",
                table: "KnowledgeDocuments",
                columns: new[] { "TenantId", "IsAiSourceEnabled", "Status", "VisibilityMode" });

            migrationBuilder.CreateIndex(
                name: "IX_KnowledgeDocs_Dev_Category_Status",
                schema: "knw",
                table: "KnowledgeDocuments",
                columns: new[] { "TenantId", "Category", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_KnowledgeDocs_Dev_Project",
                schema: "knw",
                table: "KnowledgeDocuments",
                columns: new[] { "TenantId", "ProjectId" });

            migrationBuilder.CreateIndex(
                name: "UQ_KnowledgeDocVersions_Doc_Ver",
                schema: "knw",
                table: "KnowledgeDocumentVersions",
                columns: new[] { "KnowledgeDocumentId", "VersionNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WhatsAppLinkEvents_Dev_Occurred_Kind",
                schema: "knw",
                table: "WhatsAppLinkEvents",
                columns: new[] { "TenantId", "OccurredAtUtc", "EventKind" });

            migrationBuilder.CreateIndex(
                name: "IX_WhatsAppLinkEvents_Dev_Project",
                schema: "knw",
                table: "WhatsAppLinkEvents",
                columns: new[] { "TenantId", "ProjectId" });

            foreach (var sql in KnowledgeRlsScripts.Up)
            {
                migrationBuilder.Sql(sql);
            }
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var sql in KnowledgeRlsScripts.Down)
            {
                migrationBuilder.Sql(sql);
            }

            migrationBuilder.DropTable(
                name: "KnowledgeDocumentVersions",
                schema: "knw");

            migrationBuilder.DropTable(
                name: "WhatsAppLinkEvents",
                schema: "knw");

            migrationBuilder.DropTable(
                name: "KnowledgeDocuments",
                schema: "knw");
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Catalog.Persistence;

#nullable disable

namespace Platform.Modules.Catalog.Migrations
{
    /// <inheritdoc />
    public partial class DrawingPages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "DrawingPages",
                schema: "cat",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    JobId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    FileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: false),
                    PageNumber = table.Column<int>(type: "int", nullable: false),
                    PageCount = table.Column<int>(type: "int", nullable: false),
                    StorageKey = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    WidthPx = table.Column<int>(type: "int", nullable: false),
                    HeightPx = table.Column<int>(type: "int", nullable: false),
                    PageText = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    Attempts = table.Column<int>(type: "int", nullable: false),
                    SentAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    ReadAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    ResultJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Error = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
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
                    table.PrimaryKey("PK_DrawingPages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DrawingPages_Projects_ProjectId",
                        column: x => x.ProjectId,
                        principalSchema: "cat",
                        principalTable: "Projects",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateIndex(
                name: "IX_DrawingPages_JobId",
                schema: "cat",
                table: "DrawingPages",
                column: "JobId");

            migrationBuilder.CreateIndex(
                name: "IX_DrawingPages_Open",
                schema: "cat",
                table: "DrawingPages",
                columns: new[] { "CreatedAtUtc", "PageNumber" },
                filter: "[Status] IN (2, 3) AND [IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_DrawingPages_ProjectId_Status",
                schema: "cat",
                table: "DrawingPages",
                columns: new[] { "ProjectId", "Status" },
                filter: "[IsDeleted] = 0");

            foreach (var batch in CatalogRlsScripts.DrawingPagesUp)
            {
                migrationBuilder.Sql(batch);
            }
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var batch in CatalogRlsScripts.DrawingPagesDown)
            {
                migrationBuilder.Sql(batch);
            }

            migrationBuilder.DropTable(
                name: "DrawingPages",
                schema: "cat");
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Catalog.Persistence;

#nullable disable

namespace Platform.Modules.Catalog.Migrations
{
    /// <inheritdoc />
    public partial class CatalogMediaPostsOffersAndRlsHardening : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CatalogAssets",
                schema: "cat",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OwnerKind = table.Column<byte>(type: "tinyint", nullable: false),
                    OwnerId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Role = table.Column<byte>(type: "tinyint", nullable: false),
                    FileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: false),
                    StorageKey = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    ContentType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    SizeBytes = table.Column<long>(type: "bigint", nullable: false),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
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
                    table.PrimaryKey("PK_CatalogAssets", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "InventoryVisibilityGrants",
                schema: "cat",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TargetKind = table.Column<byte>(type: "tinyint", nullable: false),
                    TargetId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrokerageTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    GrantedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_InventoryVisibilityGrants", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Posts",
                schema: "cat",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Body = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    Type = table.Column<byte>(type: "tinyint", nullable: false),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    VisibilityMode = table.Column<byte>(type: "tinyint", nullable: false),
                    EarlyAccessEndsAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ScheduledForUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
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
                    table.PrimaryKey("PK_Posts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Posts_Projects_ProjectId",
                        column: x => x.ProjectId,
                        principalSchema: "cat",
                        principalTable: "Projects",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_Posts_Units_UnitId",
                        column: x => x.UnitId,
                        principalSchema: "cat",
                        principalTable: "Units",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "UnitOffers",
                schema: "cat",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    DiscountPercent = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: true),
                    DiscountAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    OfferPrice = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    StartsAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: false),
                    EndsAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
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
                    table.PrimaryKey("PK_UnitOffers", x => x.Id);
                    table.ForeignKey(
                        name: "FK_UnitOffers_Projects_ProjectId",
                        column: x => x.ProjectId,
                        principalSchema: "cat",
                        principalTable: "Projects",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_UnitOffers_Units_UnitId",
                        column: x => x.UnitId,
                        principalSchema: "cat",
                        principalTable: "Units",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateIndex(
                name: "IX_CatalogAssets_StorageKey",
                schema: "cat",
                table: "CatalogAssets",
                column: "StorageKey",
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_CatalogAssets_TenantId_OwnerKind_OwnerId_SortOrder",
                schema: "cat",
                table: "CatalogAssets",
                columns: new[] { "TenantId", "OwnerKind", "OwnerId", "SortOrder" });

            migrationBuilder.CreateIndex(
                name: "IX_InventoryVisibilityGrants_TenantId_BrokerageTenantId",
                schema: "cat",
                table: "InventoryVisibilityGrants",
                columns: new[] { "TenantId", "BrokerageTenantId" });

            migrationBuilder.CreateIndex(
                name: "UQ_InventoryVisibilityGrants",
                schema: "cat",
                table: "InventoryVisibilityGrants",
                columns: new[] { "TenantId", "TargetKind", "TargetId", "BrokerageTenantId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Posts_ProjectId",
                schema: "cat",
                table: "Posts",
                column: "ProjectId");

            migrationBuilder.CreateIndex(
                name: "IX_Posts_Scheduled",
                schema: "cat",
                table: "Posts",
                column: "ScheduledForUtc",
                filter: "[Status] = 3");

            migrationBuilder.CreateIndex(
                name: "IX_Posts_TenantId_Status_CreatedAtUtc",
                schema: "cat",
                table: "Posts",
                columns: new[] { "TenantId", "Status", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_Posts_UnitId",
                schema: "cat",
                table: "Posts",
                column: "UnitId");

            migrationBuilder.CreateIndex(
                name: "IX_UnitOffers_ProjectId",
                schema: "cat",
                table: "UnitOffers",
                column: "ProjectId");

            migrationBuilder.CreateIndex(
                name: "IX_UnitOffers_TenantId_ProjectId_IsActive",
                schema: "cat",
                table: "UnitOffers",
                columns: new[] { "TenantId", "ProjectId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_UnitOffers_TenantId_UnitId_IsActive",
                schema: "cat",
                table: "UnitOffers",
                columns: new[] { "TenantId", "UnitId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_UnitOffers_UnitId",
                schema: "cat",
                table: "UnitOffers",
                column: "UnitId");

            foreach (var batch in CatalogRlsScripts.UpV2)
            {
                migrationBuilder.Sql(batch);
            }
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var batch in CatalogRlsScripts.DownV2)
            {
                migrationBuilder.Sql(batch);
            }

            migrationBuilder.DropTable(
                name: "CatalogAssets",
                schema: "cat");

            migrationBuilder.DropTable(
                name: "InventoryVisibilityGrants",
                schema: "cat");

            migrationBuilder.DropTable(
                name: "Posts",
                schema: "cat");

            migrationBuilder.DropTable(
                name: "UnitOffers",
                schema: "cat");
        }
    }
}

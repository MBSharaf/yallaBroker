using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Commissions.Persistence;

#nullable disable

namespace Platform.Modules.Commissions.Migrations
{
    /// <inheritdoc />
    public partial class CommissionObjections : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CommissionObjections",
                schema: "com",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CommissionRecordId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeveloperTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrokerageTenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OpenedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OpenedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Message = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    Reply = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    RepliedByName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    RepliedAtUtc = table.Column<DateTime>(type: "datetime2(3)", nullable: true),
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
                    table.PrimaryKey("PK_CommissionObjections", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CommissionObjections_CommissionRecords_CommissionRecordId",
                        column: x => x.CommissionRecordId,
                        principalSchema: "com",
                        principalTable: "CommissionRecords",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "UQ_CommissionObjections_OneOpenPerRecord",
                schema: "com",
                table: "CommissionObjections",
                column: "CommissionRecordId",
                unique: true,
                filter: "[Reply] IS NULL");

            foreach (var sql in CommissionsRlsScripts.ObjectionsUp)
            {
                migrationBuilder.Sql(sql);
            }
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(CommissionsRlsScripts.ObjectionsDown);

            migrationBuilder.DropTable(
                name: "CommissionObjections",
                schema: "com");
        }
    }
}

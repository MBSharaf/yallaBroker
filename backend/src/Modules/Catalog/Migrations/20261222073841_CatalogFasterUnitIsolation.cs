using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Modules.Catalog.Persistence;

#nullable disable

namespace Platform.Modules.Catalog.Migrations
{
    /// <inheritdoc />
    public partial class CatalogFasterUnitIsolation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            foreach (var batch in CatalogRlsScripts.UpV3)
            {
                migrationBuilder.Sql(batch);
            }
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var batch in CatalogRlsScripts.DownV3)
            {
                migrationBuilder.Sql(batch);
            }
        }
    }
}

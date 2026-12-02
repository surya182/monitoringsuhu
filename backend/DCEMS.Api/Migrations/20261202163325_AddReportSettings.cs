using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace DCEMS.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddReportSettings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ReportSettings",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    DocumentNumber = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    EffectiveDate = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    Revision = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    PageLabel = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    FormLabel = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    DocumentTitle = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    FooterTagline = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    LogoDataUrl = table.Column<string>(type: "text", nullable: true),
                    LeftSignatoryTitle = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    LeftSignatoryName = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    LeftSignatorySignatureDataUrl = table.Column<string>(type: "text", nullable: true),
                    RightSignatoryTitle = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    RightSignatoryName = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    RightSignatorySignatureDataUrl = table.Column<string>(type: "text", nullable: true),
                    TimezoneOffsetHours = table.Column<int>(type: "integer", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ReportSettings", x => x.Id);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ReportSettings");
        }
    }
}

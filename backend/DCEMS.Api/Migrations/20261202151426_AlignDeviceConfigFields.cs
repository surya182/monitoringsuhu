using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DCEMS.Api.Migrations
{
    /// <inheritdoc />
    public partial class AlignDeviceConfigFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "SerialPort",
                table: "Sensors",
                type: "character varying(50)",
                maxLength: 50,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(10)",
                oldMaxLength: 10);

            migrationBuilder.AlterColumn<string>(
                name: "PortName",
                table: "DeviceConfigs",
                type: "character varying(50)",
                maxLength: 50,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(10)",
                oldMaxLength: 10);

            migrationBuilder.AddColumn<int>(
                name: "DataBits",
                table: "DeviceConfigs",
                type: "integer",
                nullable: false,
                defaultValue: 8);

            migrationBuilder.AddColumn<int>(
                name: "Parity",
                table: "DeviceConfigs",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "StopBits",
                table: "DeviceConfigs",
                type: "integer",
                nullable: false,
                defaultValue: 1);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DataBits",
                table: "DeviceConfigs");

            migrationBuilder.DropColumn(
                name: "Parity",
                table: "DeviceConfigs");

            migrationBuilder.DropColumn(
                name: "StopBits",
                table: "DeviceConfigs");

            migrationBuilder.AlterColumn<string>(
                name: "SerialPort",
                table: "Sensors",
                type: "character varying(10)",
                maxLength: 10,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(50)",
                oldMaxLength: 50);

            migrationBuilder.AlterColumn<string>(
                name: "PortName",
                table: "DeviceConfigs",
                type: "character varying(10)",
                maxLength: 10,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(50)",
                oldMaxLength: 50);
        }
    }
}

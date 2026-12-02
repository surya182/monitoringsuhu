using Microsoft.EntityFrameworkCore;
using DCEMS.Shared.Entities;

namespace DCEMS.Shared;

public class ApplicationDbContext : DbContext
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    public DbSet<Sensor> Sensors { get; set; } = null!;
    public DbSet<SensorReading> SensorReadings { get; set; } = null!;
    public DbSet<AlertLog> AlertLogs { get; set; } = null!;
    public DbSet<DeviceConfig> DeviceConfigs { get; set; } = null!;
    public DbSet<EmailSettings> EmailSettings { get; set; } = null!;
    public DbSet<EmailRecipient> EmailRecipients { get; set; } = null!;
    public DbSet<ReportSettings> ReportSettings { get; set; } = null!;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Configure SensorReading table with BIGSERIAL for Id
        modelBuilder.Entity<SensorReading>()
            .Property(s => s.Id)
            .UseIdentityByDefaultColumn();

        modelBuilder.Entity<EmailRecipient>()
            .HasIndex(r => r.Email)
            .IsUnique();
    }
}

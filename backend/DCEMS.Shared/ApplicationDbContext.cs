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

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Configure SensorReading table with BIGSERIAL for Id
        modelBuilder.Entity<SensorReading>()
            .Property(s => s.Id)
            .UseIdentityColumn();

        // Seed logic or other specific configurations can go here
    }
}

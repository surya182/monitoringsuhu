namespace DCEMS.Shared.Entities;

using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

public class Sensor
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();
    
    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;
    
    [Required]
    [MaxLength(10)]
    public string SerialPort { get; set; } = string.Empty;
    
    public int BaudRate { get; set; } = 9600;
    
    public string? Location { get; set; }
    
    public double? TempThreshold { get; set; }
    
    public double? HumidityThreshold { get; set; }
    
    public bool IsActive { get; set; } = true;
    
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public virtual ICollection<SensorReading> Readings { get; set; } = new List<SensorReading>();
    public virtual ICollection<AlertLog> AlertLogs { get; set; } = new List<AlertLog>();
}

public class SensorReading
{
    [Key]
    public long Id { get; set; }
    
    [Required]
    public Guid SensorId { get; set; }
    
    [Required]
    public double Temperature { get; set; }
    
    [Required]
    public double Humidity { get; set; }
    
    public DateTime Timestamp { get; set; } = DateTime.UtcNow;

    [ForeignKey("SensorId")]
    public virtual Sensor? Sensor { get; set; }
}

public class AlertLog
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();
    
    [Required]
    public Guid SensorId { get; set; }
    
    [Required]
    [MaxLength(20)]
    public string AlertType { get; set; } = string.Empty; // "TEMPERATURE" or "HUMIDITY"
    
    [Required]
    public double Value { get; set; }
    
    public string? Severity { get; set; }
    
    public bool NotificationSent { get; set; } = false;
    
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("SensorId")]
    public virtual Sensor? Sensor { get; set; }
}

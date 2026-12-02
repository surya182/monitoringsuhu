using System.ComponentModel.DataAnnotations;

namespace DCEMS.Shared.Entities;

public class DeviceConfig
{
    [Key]
    public int Id { get; set; }
    
    [Required]
    [MaxLength(100)]
    public string DeviceName { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string PortName { get; set; } = string.Empty; // Contoh: "COM1"

    public int BaudRate { get; set; } = 9600;

    public int DataBits { get; set; } = 8;

    public int Parity { get; set; } = 0; // 0 = None, 1 = Odd, 2 = Even

    public int StopBits { get; set; } = 1; // 1 = One, 2 = Two
    
    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

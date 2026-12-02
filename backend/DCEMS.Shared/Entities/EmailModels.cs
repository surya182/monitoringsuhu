using System.ComponentModel.DataAnnotations;

namespace DCEMS.Shared.Entities;

public class EmailSettings
{
    [Key]
    public int Id { get; set; }

    public bool IsEnabled { get; set; } = false;

    [MaxLength(255)]
    public string SmtpHost { get; set; } = string.Empty;

    public int SmtpPort { get; set; } = 25;

    public bool UseSsl { get; set; } = false;

    public bool UseAuthentication { get; set; } = false;

    [MaxLength(255)]
    public string? SmtpUsername { get; set; }

    [MaxLength(500)]
    public string? SmtpPassword { get; set; }

    [MaxLength(255)]
    public string SenderEmail { get; set; } = string.Empty;

    [MaxLength(150)]
    public string SenderName { get; set; } = "DCEMS Monitoring System";

    public int CooldownMinutes { get; set; } = 15;

    public bool NotifyOnWarning { get; set; } = true;

    public bool NotifyOnCritical { get; set; } = true;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class EmailRecipient
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    [MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [Required]
    [MaxLength(255)]
    public string Email { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

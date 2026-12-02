using System.ComponentModel.DataAnnotations;

namespace DCEMS.Shared.Entities;

public class ReportSettings
{
    [Key]
    public int Id { get; set; }

    [MaxLength(100)]
    public string DocumentNumber { get; set; } = "TAS/STI/FK/05/03";

    [MaxLength(50)]
    public string EffectiveDate { get; set; } = "09-05-2022";

    [MaxLength(20)]
    public string Revision { get; set; } = "6";

    [MaxLength(50)]
    public string PageLabel { get; set; } = "1 dari 1";

    [MaxLength(100)]
    public string FormLabel { get; set; } = "FORMULIR KERJA";

    [MaxLength(200)]
    public string DocumentTitle { get; set; } = "MONITORING SUHU RUANGAN SERVER";

    [MaxLength(120)]
    public string FooterTagline { get; set; } = "Andal Melayani";

    /// <summary>
    /// Base64 data URL (data:image/...) for custom company logo. Null uses the built-in dummy logo.
    /// </summary>
    public string? LogoDataUrl { get; set; }

    [MaxLength(150)]
    public string LeftSignatoryTitle { get; set; } = "Junior System Administrator,";

    [MaxLength(150)]
    public string LeftSignatoryName { get; set; } = "I GST. NGR. SURYA ADIPUTRA";

    public string? LeftSignatorySignatureDataUrl { get; set; }

    [MaxLength(150)]
    public string RightSignatoryTitle { get; set; } = "Data Center Infrastructure Sub Dept. Head,";

    [MaxLength(150)]
    public string RightSignatoryName { get; set; } = "BAGUS NUGROHO SAPUTRO";

    public string? RightSignatorySignatureDataUrl { get; set; }

    /// <summary>
    /// Timezone offset in hours from UTC (default +8 for WITA / Asia/Makassar).
    /// </summary>
    public int TimezoneOffsetHours { get; set; } = 8;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

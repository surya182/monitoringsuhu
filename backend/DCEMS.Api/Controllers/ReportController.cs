using System.Globalization;
using DCEMS.Shared;
using DCEMS.Shared.Entities;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DCEMS.Api.Controllers;

public record UpdateReportSettingsRequest(
    string DocumentNumber,
    string EffectiveDate,
    string Revision,
    string PageLabel,
    string FormLabel,
    string DocumentTitle,
    string FooterTagline,
    string? LogoDataUrl,
    bool ClearLogo,
    string LeftSignatoryTitle,
    string LeftSignatoryName,
    string? LeftSignatorySignatureDataUrl,
    bool ClearLeftSignature,
    string RightSignatoryTitle,
    string RightSignatoryName,
    string? RightSignatorySignatureDataUrl,
    bool ClearRightSignature,
    int TimezoneOffsetHours = 8);

public record MonthlyReportRowDto(
    int No,
    int Day,
    string DateIso,
    string DateFormatted,
    string TimeFormatted,
    double? Temperature,
    double? Humidity,
    bool HasData,
    int ReadingCount);

public record MonthlyReportSummaryDto(
    int DaysWithData,
    int TotalRawReadings,
    double? AvgTemp,
    double? MinTemp,
    double? MaxTemp,
    double? AvgHumidity,
    double? MinHumidity,
    double? MaxHumidity);

public record MonthlyReportResponse(
    int Year,
    int Month,
    int DaysInMonth,
    Guid? SensorId,
    string SensorName,
    string SensorLocation,
    string Mode,
    string TargetTime,
    int TimezoneOffsetHours,
    MonthlyReportSummaryDto Summary,
    IReadOnlyList<MonthlyReportRowDto> Rows);

[ApiController]
[Route("api/[controller]")]
public class ReportController(ApplicationDbContext dbContext) : ControllerBase
{
    private const int MaxImageDataUrlLength = 2_000_000; // ~1.5 MB base64 image

    // GET: api/report/settings
    [HttpGet("settings")]
    public async Task<ActionResult<ReportSettings>> GetSettings(CancellationToken cancellationToken)
    {
        var settings = await dbContext.ReportSettings
            .AsNoTracking()
            .OrderBy(s => s.Id)
            .FirstOrDefaultAsync(cancellationToken);

        return Ok(settings ?? new ReportSettings());
    }

    // PUT: api/report/settings
    [HttpPut("settings")]
    public async Task<ActionResult<ReportSettings>> UpdateSettings(
        UpdateReportSettingsRequest request,
        CancellationToken cancellationToken)
    {
        if (request.TimezoneOffsetHours is < -12 or > 14)
        {
            return BadRequest("Timezone offset harus berada di antara -12 sampai +14 jam.");
        }

        if (!IsValidOptionalImageDataUrl(request.LogoDataUrl, out var logoError))
        {
            return BadRequest($"Logo tidak valid: {logoError}");
        }

        if (!IsValidOptionalImageDataUrl(request.LeftSignatorySignatureDataUrl, out var leftSigError))
        {
            return BadRequest($"Tanda tangan penandatangan kiri tidak valid: {leftSigError}");
        }

        if (!IsValidOptionalImageDataUrl(request.RightSignatorySignatureDataUrl, out var rightSigError))
        {
            return BadRequest($"Tanda tangan penandatangan kanan tidak valid: {rightSigError}");
        }

        var settings = await dbContext.ReportSettings
            .OrderBy(s => s.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (settings == null)
        {
            settings = new ReportSettings();
            dbContext.ReportSettings.Add(settings);
        }

        settings.DocumentNumber = FallbackOrTrim(request.DocumentNumber, "TAS/STI/FK/05/03");
        settings.EffectiveDate = FallbackOrTrim(request.EffectiveDate, "09-05-2022");
        settings.Revision = FallbackOrTrim(request.Revision, "6");
        settings.PageLabel = FallbackOrTrim(request.PageLabel, "1 dari 1");
        settings.FormLabel = FallbackOrTrim(request.FormLabel, "FORMULIR KERJA");
        settings.DocumentTitle = FallbackOrTrim(request.DocumentTitle, "MONITORING SUHU RUANGAN SERVER");
        settings.FooterTagline = (request.FooterTagline ?? string.Empty).Trim();

        if (request.ClearLogo)
        {
            settings.LogoDataUrl = null;
        }
        else if (!string.IsNullOrWhiteSpace(request.LogoDataUrl))
        {
            settings.LogoDataUrl = request.LogoDataUrl.Trim();
        }

        settings.LeftSignatoryTitle = FallbackOrTrim(request.LeftSignatoryTitle, "Junior System Administrator,");
        settings.LeftSignatoryName = FallbackOrTrim(request.LeftSignatoryName, "I GST. NGR. SURYA ADIPUTRA");

        if (request.ClearLeftSignature)
        {
            settings.LeftSignatorySignatureDataUrl = null;
        }
        else if (!string.IsNullOrWhiteSpace(request.LeftSignatorySignatureDataUrl))
        {
            settings.LeftSignatorySignatureDataUrl = request.LeftSignatorySignatureDataUrl.Trim();
        }

        settings.RightSignatoryTitle = FallbackOrTrim(request.RightSignatoryTitle, "Data Center Infrastructure Sub Dept. Head,");
        settings.RightSignatoryName = FallbackOrTrim(request.RightSignatoryName, "BAGUS NUGROHO SAPUTRO");

        if (request.ClearRightSignature)
        {
            settings.RightSignatorySignatureDataUrl = null;
        }
        else if (!string.IsNullOrWhiteSpace(request.RightSignatorySignatureDataUrl))
        {
            settings.RightSignatorySignatureDataUrl = request.RightSignatorySignatureDataUrl.Trim();
        }

        settings.TimezoneOffsetHours = request.TimezoneOffsetHours;
        settings.UpdatedAt = DateTime.UtcNow;

        await dbContext.SaveChangesAsync(cancellationToken);
        return Ok(settings);
    }

    // GET: api/report/monthly
    [HttpGet("monthly")]
    public async Task<ActionResult<MonthlyReportResponse>> GetMonthlyReport(
        [FromQuery] int? year,
        [FromQuery] int? month,
        [FromQuery] Guid? sensorId,
        [FromQuery] string? mode = "first",
        [FromQuery] int targetHour = 9,
        [FromQuery] int targetMinute = 0,
        [FromQuery] bool includeEmptyDays = false,
        CancellationToken cancellationToken = default)
    {
        var settings = await dbContext.ReportSettings
            .AsNoTracking()
            .OrderBy(s => s.Id)
            .FirstOrDefaultAsync(cancellationToken);

        var offsetHours = settings?.TimezoneOffsetHours ?? 8;
        var offset = TimeSpan.FromHours(offsetHours);
        var nowLocal = DateTime.UtcNow.Add(offset);

        var resolvedYear = year ?? nowLocal.Year;
        var resolvedMonth = month ?? nowLocal.Month;

        if (resolvedYear is < 2000 or > 2100)
        {
            return BadRequest("Tahun laporan harus berada di antara 2000 dan 2100.");
        }

        if (resolvedMonth is < 1 or > 12)
        {
            return BadRequest("Bulan laporan harus berada di antara 1 dan 12.");
        }

        var normalizedMode = (mode ?? "first").Trim().ToLowerInvariant();
        if (normalizedMode is not ("first" or "target" or "latest" or "average"))
        {
            normalizedMode = "first";
        }

        targetHour = Math.Clamp(targetHour, 0, 23);
        targetMinute = Math.Clamp(targetMinute, 0, 59);
        var targetTimeSpan = new TimeSpan(targetHour, targetMinute, 0);

        Sensor? selectedSensor = null;
        if (sensorId.HasValue)
        {
            selectedSensor = await dbContext.Sensors
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.Id == sensorId.Value, cancellationToken);
        }
        else
        {
            selectedSensor = await dbContext.Sensors
                .AsNoTracking()
                .OrderByDescending(s => s.IsActive)
                .ThenBy(s => s.CreatedAt)
                .FirstOrDefaultAsync(cancellationToken);
        }

        var daysInMonth = DateTime.DaysInMonth(resolvedYear, resolvedMonth);
        var monthStartLocal = new DateTime(resolvedYear, resolvedMonth, 1, 0, 0, 0, DateTimeKind.Unspecified);
        var nextMonthStartLocal = monthStartLocal.AddMonths(1);

        var startUtc = DateTime.SpecifyKind(monthStartLocal - offset, DateTimeKind.Utc);
        var endUtc = DateTime.SpecifyKind(nextMonthStartLocal - offset, DateTimeKind.Utc);

        var readingsQuery = dbContext.SensorReadings
            .AsNoTracking()
            .Where(r => r.Timestamp >= startUtc && r.Timestamp < endUtc);

        if (selectedSensor != null)
        {
            readingsQuery = readingsQuery.Where(r => r.SensorId == selectedSensor.Id);
        }
        else if (sensorId.HasValue)
        {
            readingsQuery = readingsQuery.Where(r => r.SensorId == sensorId.Value);
        }

        var rawReadings = await readingsQuery
            .OrderBy(r => r.Timestamp)
            .Select(r => new
            {
                r.Timestamp,
                r.Temperature,
                r.Humidity
            })
            .ToListAsync(cancellationToken);

        var groupedByDay = rawReadings
            .Select(r => new
            {
                LocalTimestamp = DateTime.SpecifyKind(r.Timestamp, DateTimeKind.Utc).Add(offset),
                r.Temperature,
                r.Humidity
            })
            .Where(r => r.LocalTimestamp.Year == resolvedYear && r.LocalTimestamp.Month == resolvedMonth)
            .GroupBy(r => r.LocalTimestamp.Day)
            .ToDictionary(g => g.Key, g => g.OrderBy(x => x.LocalTimestamp).ToList());

        var rows = new List<MonthlyReportRowDto>();
        var temps = new List<double>();
        var hums = new List<double>();
        var rowNumber = 1;

        for (var day = 1; day <= daysInMonth; day++)
        {
            var dayDate = new DateTime(resolvedYear, resolvedMonth, day);
            var dateIso = dayDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            var dateFormatted = dayDate.ToString("dd-MMM-yy", CultureInfo.InvariantCulture);

            if (groupedByDay.TryGetValue(day, out var dayReadings) && dayReadings.Count > 0)
            {
                double temp;
                double hum;
                string timeFormatted;

                if (normalizedMode == "average")
                {
                    temp = Math.Round(dayReadings.Average(x => x.Temperature), 2);
                    hum = Math.Round(dayReadings.Average(x => x.Humidity), 2);
                    timeFormatted = "Rata-rata";
                }
                else
                {
                    var picked = normalizedMode switch
                    {
                        "latest" => dayReadings[^1],
                        "target" => dayReadings
                            .OrderBy(x => Math.Abs((x.LocalTimestamp.TimeOfDay - targetTimeSpan).TotalSeconds))
                            .First(),
                        _ => dayReadings[0]
                    };

                    temp = Math.Round(picked.Temperature, 2);
                    hum = Math.Round(picked.Humidity, 2);
                    timeFormatted = picked.LocalTimestamp.ToString("HH:mm:ss", CultureInfo.InvariantCulture);
                }

                temps.Add(temp);
                hums.Add(hum);

                rows.Add(new MonthlyReportRowDto(
                    rowNumber++,
                    day,
                    dateIso,
                    dateFormatted,
                    timeFormatted,
                    temp,
                    hum,
                    true,
                    dayReadings.Count));
            }
            else if (includeEmptyDays)
            {
                rows.Add(new MonthlyReportRowDto(
                    rowNumber++,
                    day,
                    dateIso,
                    dateFormatted,
                    "-",
                    null,
                    null,
                    false,
                    0));
            }
        }

        var summary = new MonthlyReportSummaryDto(
            DaysWithData: temps.Count,
            TotalRawReadings: rawReadings.Count,
            AvgTemp: temps.Count > 0 ? Math.Round(temps.Average(), 2) : null,
            MinTemp: temps.Count > 0 ? Math.Round(temps.Min(), 2) : null,
            MaxTemp: temps.Count > 0 ? Math.Round(temps.Max(), 2) : null,
            AvgHumidity: hums.Count > 0 ? Math.Round(hums.Average(), 2) : null,
            MinHumidity: hums.Count > 0 ? Math.Round(hums.Min(), 2) : null,
            MaxHumidity: hums.Count > 0 ? Math.Round(hums.Max(), 2) : null);

        return Ok(new MonthlyReportResponse(
            Year: resolvedYear,
            Month: resolvedMonth,
            DaysInMonth: daysInMonth,
            SensorId: selectedSensor?.Id ?? sensorId,
            SensorName: selectedSensor?.Name ?? "Semua Sensor",
            SensorLocation: selectedSensor?.Location ?? "DRC Server Room",
            Mode: normalizedMode,
            TargetTime: $"{targetHour:D2}:{targetMinute:D2}",
            TimezoneOffsetHours: offsetHours,
            Summary: summary,
            Rows: rows));
    }

    private static string FallbackOrTrim(string? value, string fallback) =>
        string.IsNullOrWhiteSpace(value) ? fallback : value.Trim();

    private static bool IsValidOptionalImageDataUrl(string? dataUrl, out string? error)
    {
        error = null;
        if (string.IsNullOrWhiteSpace(dataUrl))
        {
            return true;
        }

        var trimmed = dataUrl.Trim();
        if (trimmed.Length > MaxImageDataUrlLength)
        {
            error = "Ukuran gambar terlalu besar (maksimal ~1.5 MB).";
            return false;
        }

        if (!trimmed.StartsWith("data:image/", StringComparison.OrdinalIgnoreCase))
        {
            error = "Format gambar harus berupa data URL gambar (PNG/JPG/SVG/WebP).";
            return false;
        }

        return true;
    }
}

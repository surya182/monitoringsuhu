using System.Globalization;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using DCEMS.Shared.Entities;
using DCEMS.Shared;

namespace DCEMS.Api.Controllers;

public record DailyReadingRowDto(
    long Id,
    DateTime TimestampUtc,
    string DateFormatted,
    string TimeFormatted,
    double Temperature,
    double Humidity,
    bool IsTempAlert,
    bool IsHumidityAlert,
    string Status);

public record DailyChartPointDto(
    string TimeFormatted,
    double Temp,
    double Hum);

public record DailyReadingSummaryDto(
    int TotalReadings,
    int AlertReadingsCount,
    double? LatestTemp,
    double? LatestHumidity,
    string? LatestTimeFormatted,
    string? FirstTimeFormatted,
    double? AvgTemp,
    double? MinTemp,
    double? MaxTemp,
    double? AvgHumidity,
    double? MinHumidity,
    double? MaxHumidity);

public record DailySensorDataResponse(
    Guid SensorId,
    string SensorName,
    string SerialPort,
    string Location,
    double? TempThreshold,
    double? HumidityThreshold,
    string Date,
    string DateFormatted,
    bool IsToday,
    int TimezoneOffsetHours,
    DailyReadingSummaryDto Summary,
    IReadOnlyList<DailyChartPointDto> ChartPoints,
    int Page,
    int PageSize,
    int TotalFilteredCount,
    int TotalPages,
    IReadOnlyList<DailyReadingRowDto> Items);

[ApiController]
[Route("api/[controller]")]
public class SensorController(ApplicationDbContext dbContext) : ControllerBase
{
    private const int MaxPageSize = 500;
    private const int MaxChartPoints = 240;

    [HttpGet]
    public async Task<ActionResult<IEnumerable<Sensor>>> GetSensors()
    {
        return await dbContext.Sensors.ToListAsync();
    }

    [HttpPost]
    public async Task<ActionResult<Sensor>> CreateSensor(Sensor sensor)
    {
        sensor.CreatedAt = NormalizeToUtc(sensor.CreatedAt);
        dbContext.Sensors.Add(sensor);
        await dbContext.SaveChangesAsync();
        return CreatedAtAction(nameof(GetSensors), new { id = sensor.Id }, sensor);
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<Sensor>> UpdateSensor(Guid id, Sensor sensor)
    {
        if (id != sensor.Id) return BadRequest("ID mismatch");

        sensor.CreatedAt = NormalizeToUtc(sensor.CreatedAt);
        dbContext.Sensors.Update(sensor);

        try
        {
            await dbContext.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            if (!await dbContext.Sensors.AnyAsync(s => s.Id == id))
            {
                return NotFound();
            }

            throw;
        }

        return Ok(sensor);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteSensor(Guid id)
    {
        var sensor = await dbContext.Sensors.FindAsync(id);
        if (sensor == null) return NotFound();

        dbContext.Sensors.Remove(sensor);
        await dbContext.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("{id}/history")]
    public async Task<ActionResult<IEnumerable<SensorReading>>> GetSensorHistory(
        Guid id,
        [FromQuery] DateTime? start_time,
        [FromQuery] DateTime? end_time,
        [FromQuery] int? limit = null,
        [FromQuery] string? sort = "asc",
        CancellationToken cancellationToken = default)
    {
        var query = dbContext.SensorReadings
            .AsNoTracking()
            .Where(r => r.SensorId == id);

        if (start_time.HasValue)
        {
            var startUtc = NormalizeToUtc(start_time.Value);
            query = query.Where(r => r.Timestamp >= startUtc);
        }

        if (end_time.HasValue)
        {
            var endUtc = NormalizeToUtc(end_time.Value);
            query = query.Where(r => r.Timestamp <= endUtc);
        }

        var isDesc = string.Equals(sort, "desc", StringComparison.OrdinalIgnoreCase);
        query = isDesc
            ? query.OrderByDescending(r => r.Timestamp)
            : query.OrderBy(r => r.Timestamp);

        if (limit.HasValue && limit.Value > 0)
        {
            query = query.Take(Math.Min(limit.Value, 5000));
        }

        var readings = await query.ToListAsync(cancellationToken);
        return Ok(readings);
    }

    // GET: api/sensor/{id}/daily
    [HttpGet("{id:guid}/daily")]
    public async Task<ActionResult<DailySensorDataResponse>> GetDailyReadings(
        Guid id,
        [FromQuery] string? date = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        [FromQuery] string? sort = "desc",
        [FromQuery] string? startTime = null,
        [FromQuery] string? endTime = null,
        [FromQuery] string? status = "all",
        [FromQuery] bool includeChart = true,
        CancellationToken cancellationToken = default)
    {
        var sensor = await dbContext.Sensors
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == id, cancellationToken);

        if (sensor == null)
        {
            return NotFound("Sensor tidak ditemukan.");
        }

        var offsetHours = await GetTimezoneOffsetHoursAsync(cancellationToken);
        var offset = TimeSpan.FromHours(offsetHours);
        var todayLocal = DateOnly.FromDateTime(DateTime.UtcNow.Add(offset));

        DateOnly targetDate;
        if (string.IsNullOrWhiteSpace(date))
        {
            targetDate = todayLocal;
        }
        else if (!DateOnly.TryParseExact(date.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out targetDate))
        {
            return BadRequest("Format tanggal tidak valid. Gunakan yyyy-MM-dd.");
        }

        if (!TryParseOptionalTime(startTime, out var parsedStartTime))
        {
            return BadRequest("Format startTime tidak valid. Gunakan HH:mm.");
        }

        if (!TryParseOptionalTime(endTime, out var parsedEndTime))
        {
            return BadRequest("Format endTime tidak valid. Gunakan HH:mm.");
        }

        if (parsedStartTime.HasValue && parsedEndTime.HasValue && parsedStartTime.Value > parsedEndTime.Value)
        {
            return BadRequest("Jam awal tidak boleh lebih besar dari jam akhir.");
        }

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 10, MaxPageSize);
        var isDesc = !string.Equals(sort, "asc", StringComparison.OrdinalIgnoreCase);
        var normalizedStatus = (status ?? "all").Trim().ToLowerInvariant();

        var dayStartLocal = new DateTime(targetDate.Year, targetDate.Month, targetDate.Day, 0, 0, 0, DateTimeKind.Unspecified);
        var dayEndLocal = dayStartLocal.AddDays(1);
        var dayStartUtc = DateTime.SpecifyKind(dayStartLocal - offset, DateTimeKind.Utc);
        var dayEndUtc = DateTime.SpecifyKind(dayEndLocal - offset, DateTimeKind.Utc);

        var dayBaseQuery = dbContext.SensorReadings
            .AsNoTracking()
            .Where(r => r.SensorId == id && r.Timestamp >= dayStartUtc && r.Timestamp < dayEndUtc);

        // Compute full-day summary stats efficiently in SQL
        var totalDayReadings = await dayBaseQuery.CountAsync(cancellationToken);

        var hasTempTh = sensor.TempThreshold.HasValue;
        var tempTh = sensor.TempThreshold ?? double.MaxValue;
        var hasHumTh = sensor.HumidityThreshold.HasValue;
        var humTh = sensor.HumidityThreshold ?? double.MaxValue;

        DailyReadingSummaryDto summary;
        if (totalDayReadings == 0)
        {
            summary = new DailyReadingSummaryDto(
                TotalReadings: 0,
                AlertReadingsCount: 0,
                LatestTemp: null,
                LatestHumidity: null,
                LatestTimeFormatted: null,
                FirstTimeFormatted: null,
                AvgTemp: null,
                MinTemp: null,
                MaxTemp: null,
                AvgHumidity: null,
                MinHumidity: null,
                MaxHumidity: null);
        }
        else
        {
            var agg = await dayBaseQuery
                .GroupBy(_ => 1)
                .Select(g => new
                {
                    AvgTemp = g.Average(x => x.Temperature),
                    MinTemp = g.Min(x => x.Temperature),
                    MaxTemp = g.Max(x => x.Temperature),
                    AvgHum = g.Average(x => x.Humidity),
                    MinHum = g.Min(x => x.Humidity),
                    MaxHum = g.Max(x => x.Humidity),
                    AlertCount = g.Count(x =>
                        (hasTempTh && x.Temperature >= tempTh) ||
                        (hasHumTh && x.Humidity >= humTh))
                })
                .FirstAsync(cancellationToken);

            var firstReading = await dayBaseQuery
                .OrderBy(r => r.Timestamp)
                .Select(r => new { r.Timestamp })
                .FirstOrDefaultAsync(cancellationToken);

            var latestReading = await dayBaseQuery
                .OrderByDescending(r => r.Timestamp)
                .Select(r => new { r.Timestamp, r.Temperature, r.Humidity })
                .FirstOrDefaultAsync(cancellationToken);

            summary = new DailyReadingSummaryDto(
                TotalReadings: totalDayReadings,
                AlertReadingsCount: agg.AlertCount,
                LatestTemp: latestReading != null ? Math.Round(latestReading.Temperature, 2) : null,
                LatestHumidity: latestReading != null ? Math.Round(latestReading.Humidity, 2) : null,
                LatestTimeFormatted: latestReading != null
                    ? DateTime.SpecifyKind(latestReading.Timestamp, DateTimeKind.Utc).Add(offset).ToString("HH:mm:ss", CultureInfo.InvariantCulture)
                    : null,
                FirstTimeFormatted: firstReading != null
                    ? DateTime.SpecifyKind(firstReading.Timestamp, DateTimeKind.Utc).Add(offset).ToString("HH:mm:ss", CultureInfo.InvariantCulture)
                    : null,
                AvgTemp: Math.Round(agg.AvgTemp, 2),
                MinTemp: Math.Round(agg.MinTemp, 2),
                MaxTemp: Math.Round(agg.MaxTemp, 2),
                AvgHumidity: Math.Round(agg.AvgHum, 2),
                MinHumidity: Math.Round(agg.MinHum, 2),
                MaxHumidity: Math.Round(agg.MaxHum, 2));
        }

        // Apply optional time window & threshold status filters for paginated table
        var filteredQuery = BuildFilteredDayQuery(
            dayBaseQuery,
            dayStartLocal,
            offset,
            parsedStartTime,
            parsedEndTime,
            normalizedStatus,
            hasTempTh,
            tempTh,
            hasHumTh,
            humTh);

        var totalFilteredCount = await filteredQuery.CountAsync(cancellationToken);
        var totalPages = totalFilteredCount == 0
            ? 1
            : (int)Math.Ceiling((double)totalFilteredCount / pageSize);
        if (page > totalPages)
        {
            page = totalPages;
        }

        var orderedFiltered = isDesc
            ? filteredQuery.OrderByDescending(r => r.Timestamp).ThenByDescending(r => r.Id)
            : filteredQuery.OrderBy(r => r.Timestamp).ThenBy(r => r.Id);

        var pageRows = await orderedFiltered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new { r.Id, r.Timestamp, r.Temperature, r.Humidity })
            .ToListAsync(cancellationToken);

        var dateFormatted = targetDate.ToString("dd-MMM-yy", CultureInfo.InvariantCulture);
        var items = pageRows
            .Select(r =>
            {
                var utcTs = DateTime.SpecifyKind(r.Timestamp, DateTimeKind.Utc);
                var localTs = utcTs.Add(offset);
                var isTempAlert = hasTempTh && r.Temperature >= tempTh;
                var isHumAlert = hasHumTh && r.Humidity >= humTh;
                var rowStatus = ResolveRowStatus(r.Temperature, r.Humidity, sensor.TempThreshold, sensor.HumidityThreshold);

                return new DailyReadingRowDto(
                    Id: r.Id,
                    TimestampUtc: utcTs,
                    DateFormatted: localTs.ToString("dd-MMM-yy", CultureInfo.InvariantCulture),
                    TimeFormatted: localTs.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
                    Temperature: Math.Round(r.Temperature, 2),
                    Humidity: Math.Round(r.Humidity, 2),
                    IsTempAlert: isTempAlert,
                    IsHumidityAlert: isHumAlert,
                    Status: rowStatus);
            })
            .ToList();

        // Downsampled daily chart points (optional so paging stays ultra-fast)
        var chartPoints = new List<DailyChartPointDto>();
        if (includeChart && totalDayReadings > 0)
        {
            var rawChartSeries = await dayBaseQuery
                .OrderBy(r => r.Timestamp)
                .Select(r => new { r.Timestamp, r.Temperature, r.Humidity })
                .ToListAsync(cancellationToken);

            if (rawChartSeries.Count <= MaxChartPoints)
            {
                foreach (var pt in rawChartSeries)
                {
                    var localTs = DateTime.SpecifyKind(pt.Timestamp, DateTimeKind.Utc).Add(offset);
                    chartPoints.Add(new DailyChartPointDto(
                        localTs.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
                        Math.Round(pt.Temperature, 2),
                        Math.Round(pt.Humidity, 2)));
                }
            }
            else
            {
                var step = (double)(rawChartSeries.Count - 1) / (MaxChartPoints - 1);
                for (var i = 0; i < MaxChartPoints; i++)
                {
                    var idx = Math.Min(rawChartSeries.Count - 1, (int)Math.Round(i * step));
                    var pt = rawChartSeries[idx];
                    var localTs = DateTime.SpecifyKind(pt.Timestamp, DateTimeKind.Utc).Add(offset);
                    chartPoints.Add(new DailyChartPointDto(
                        localTs.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
                        Math.Round(pt.Temperature, 2),
                        Math.Round(pt.Humidity, 2)));
                }
            }
        }

        return Ok(new DailySensorDataResponse(
            SensorId: sensor.Id,
            SensorName: sensor.Name,
            SerialPort: sensor.SerialPort,
            Location: sensor.Location ?? "DRC Server Room",
            TempThreshold: sensor.TempThreshold,
            HumidityThreshold: sensor.HumidityThreshold,
            Date: targetDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            DateFormatted: dateFormatted,
            IsToday: targetDate == todayLocal,
            TimezoneOffsetHours: offsetHours,
            Summary: summary,
            ChartPoints: chartPoints,
            Page: page,
            PageSize: pageSize,
            TotalFilteredCount: totalFilteredCount,
            TotalPages: totalPages,
            Items: items));
    }

    // GET: api/sensor/{id}/daily/csv
    [HttpGet("{id:guid}/daily/csv")]
    public async Task<IActionResult> ExportDailyReadingsCsv(
        Guid id,
        [FromQuery] string? date = null,
        [FromQuery] string? startTime = null,
        [FromQuery] string? endTime = null,
        [FromQuery] string? status = "all",
        CancellationToken cancellationToken = default)
    {
        var sensor = await dbContext.Sensors
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == id, cancellationToken);

        if (sensor == null)
        {
            return NotFound("Sensor tidak ditemukan.");
        }

        var offsetHours = await GetTimezoneOffsetHoursAsync(cancellationToken);
        var offset = TimeSpan.FromHours(offsetHours);
        var todayLocal = DateOnly.FromDateTime(DateTime.UtcNow.Add(offset));

        DateOnly targetDate;
        if (string.IsNullOrWhiteSpace(date))
        {
            targetDate = todayLocal;
        }
        else if (!DateOnly.TryParseExact(date.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out targetDate))
        {
            return BadRequest("Format tanggal tidak valid. Gunakan yyyy-MM-dd.");
        }

        if (!TryParseOptionalTime(startTime, out var parsedStartTime) ||
            !TryParseOptionalTime(endTime, out var parsedEndTime))
        {
            return BadRequest("Format jam tidak valid. Gunakan HH:mm.");
        }

        var dayStartLocal = new DateTime(targetDate.Year, targetDate.Month, targetDate.Day, 0, 0, 0, DateTimeKind.Unspecified);
        var dayEndLocal = dayStartLocal.AddDays(1);
        var dayStartUtc = DateTime.SpecifyKind(dayStartLocal - offset, DateTimeKind.Utc);
        var dayEndUtc = DateTime.SpecifyKind(dayEndLocal - offset, DateTimeKind.Utc);

        var dayBaseQuery = dbContext.SensorReadings
            .AsNoTracking()
            .Where(r => r.SensorId == id && r.Timestamp >= dayStartUtc && r.Timestamp < dayEndUtc);

        var hasTempTh = sensor.TempThreshold.HasValue;
        var tempTh = sensor.TempThreshold ?? double.MaxValue;
        var hasHumTh = sensor.HumidityThreshold.HasValue;
        var humTh = sensor.HumidityThreshold ?? double.MaxValue;

        var filteredQuery = BuildFilteredDayQuery(
            dayBaseQuery,
            dayStartLocal,
            offset,
            parsedStartTime,
            parsedEndTime,
            (status ?? "all").Trim().ToLowerInvariant(),
            hasTempTh,
            tempTh,
            hasHumTh,
            humTh);

        var rows = await filteredQuery
            .OrderBy(r => r.Timestamp)
            .Select(r => new { r.Timestamp, r.Temperature, r.Humidity })
            .ToListAsync(cancellationToken);

        var sb = new StringBuilder();
        sb.AppendLine("No,Tanggal,Jam,Suhu_C,Kelembapan_RH,Status");
        for (var i = 0; i < rows.Count; i++)
        {
            var r = rows[i];
            var localTs = DateTime.SpecifyKind(r.Timestamp, DateTimeKind.Utc).Add(offset);
            var rowStatus = ResolveRowStatus(r.Temperature, r.Humidity, sensor.TempThreshold, sensor.HumidityThreshold);
            sb.Append(i + 1)
              .Append(',')
              .Append(localTs.ToString("dd-MMM-yy", CultureInfo.InvariantCulture))
              .Append(',')
              .Append(localTs.ToString("HH:mm:ss", CultureInfo.InvariantCulture))
              .Append(',')
              .Append(r.Temperature.ToString("F2", CultureInfo.InvariantCulture))
              .Append(',')
              .Append(r.Humidity.ToString("F2", CultureInfo.InvariantCulture))
              .Append(',')
              .AppendLine(rowStatus);
        }

        var fileName = $"data-sensor-{targetDate:yyyy-MM-dd}.csv";
        var bytes = Encoding.UTF8.GetBytes(sb.ToString());
        return File(bytes, "text/csv; charset=utf-8", fileName);
    }

    [HttpGet("alerts")]
    public async Task<ActionResult<IEnumerable<object>>> GetAlerts([FromQuery] string? severity)
    {
        var query = dbContext.AlertLogs
            .AsNoTracking()
            .Include(a => a.Sensor)
            .AsQueryable();

        if (!string.IsNullOrEmpty(severity))
        {
            var normalizedSeverity = severity.ToLower();
            query = query.Where(a => a.Severity != null && a.Severity.ToLower() == normalizedSeverity);
        }

        var alerts = await query
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new
            {
                a.Id,
                a.SensorId,
                SensorName = a.Sensor != null ? a.Sensor.Name : null,
                a.AlertType,
                a.Value,
                a.Severity,
                a.NotificationSent,
                a.CreatedAt
            })
            .ToListAsync();

        return Ok(alerts);
    }

    private async Task<int> GetTimezoneOffsetHoursAsync(CancellationToken cancellationToken)
    {
        var settings = await dbContext.ReportSettings
            .AsNoTracking()
            .OrderBy(s => s.Id)
            .FirstOrDefaultAsync(cancellationToken);

        return settings?.TimezoneOffsetHours ?? 8;
    }

    private static IQueryable<SensorReading> BuildFilteredDayQuery(
        IQueryable<SensorReading> dayBaseQuery,
        DateTime dayStartLocal,
        TimeSpan offset,
        TimeSpan? startTime,
        TimeSpan? endTime,
        string normalizedStatus,
        bool hasTempTh,
        double tempTh,
        bool hasHumTh,
        double humTh)
    {
        var query = dayBaseQuery;

        if (startTime.HasValue)
        {
            var windowStartUtc = DateTime.SpecifyKind(dayStartLocal.Add(startTime.Value) - offset, DateTimeKind.Utc);
            query = query.Where(r => r.Timestamp >= windowStartUtc);
        }

        if (endTime.HasValue)
        {
            // Include full minute (e.g. 14:30 includes 14:30:59.999)
            var windowEndExclusiveUtc = DateTime.SpecifyKind(
                dayStartLocal.Add(endTime.Value).AddMinutes(1) - offset,
                DateTimeKind.Utc);
            query = query.Where(r => r.Timestamp < windowEndExclusiveUtc);
        }

        if (normalizedStatus == "alert")
        {
            if (hasTempTh && hasHumTh)
            {
                query = query.Where(r => r.Temperature >= tempTh || r.Humidity >= humTh);
            }
            else if (hasTempTh)
            {
                query = query.Where(r => r.Temperature >= tempTh);
            }
            else if (hasHumTh)
            {
                query = query.Where(r => r.Humidity >= humTh);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        else if (normalizedStatus == "normal")
        {
            if (hasTempTh)
            {
                query = query.Where(r => r.Temperature < tempTh);
            }
            if (hasHumTh)
            {
                query = query.Where(r => r.Humidity < humTh);
            }
        }

        return query;
    }

    private static string ResolveRowStatus(
        double temperature,
        double humidity,
        double? tempThreshold,
        double? humidityThreshold)
    {
        var tempCritical = tempThreshold.HasValue && temperature >= tempThreshold.Value + 2.0;
        var humCritical = humidityThreshold.HasValue && humidity >= humidityThreshold.Value + 5.0;
        if (tempCritical || humCritical)
        {
            return "CRITICAL";
        }

        var tempWarn = tempThreshold.HasValue && temperature >= tempThreshold.Value;
        var humWarn = humidityThreshold.HasValue && humidity >= humidityThreshold.Value;
        if (tempWarn || humWarn)
        {
            return "WARNING";
        }

        return "NORMAL";
    }

    private static bool TryParseOptionalTime(string? value, out TimeSpan? result)
    {
        result = null;
        if (string.IsNullOrWhiteSpace(value))
        {
            return true;
        }

        if (TimeSpan.TryParseExact(value.Trim(), @"hh\:mm", CultureInfo.InvariantCulture, out var parsed) ||
            TimeSpan.TryParseExact(value.Trim(), @"hh\:mm\:ss", CultureInfo.InvariantCulture, out parsed))
        {
            result = parsed;
            return true;
        }

        return false;
    }

    private static DateTime NormalizeToUtc(DateTime value) => value.Kind switch
    {
        DateTimeKind.Utc => value,
        DateTimeKind.Local => value.ToUniversalTime(),
        _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
    };
}

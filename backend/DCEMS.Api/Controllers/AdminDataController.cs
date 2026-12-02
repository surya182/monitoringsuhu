using System.Globalization;
using DCEMS.Shared;
using DCEMS.Shared.Entities;
using DCEMS.Shared.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DCEMS.Api.Controllers;

public record AdminDailyAuditRowDto(
    string DateIso,
    string DateFormatted,
    string Status,
    int ReadingCount,
    int OutOfThresholdCount,
    long? FirstReadingId,
    string FirstTimeFormatted,
    double? FirstTemperature,
    double? FirstHumidity,
    bool FirstTempOutOfRange,
    bool FirstHumidityOutOfRange,
    double? MinTemp,
    double? MaxTemp,
    double? MinHumidity,
    double? MaxHumidity);

public record AdminAnomalyRowDto(
    long Id,
    string DateIso,
    string DateFormatted,
    string TimeFormatted,
    double Temperature,
    double Humidity,
    bool TempOutOfRange,
    bool HumidityOutOfRange,
    string Reason);

public record AdminAuditSummaryDto(
    int TotalDays,
    int DaysWithData,
    int MissingDaysCount,
    int TotalReadings,
    int OutOfThresholdReadingsCount,
    int DaysWithOutOfThresholdCount,
    int OutOfRangeTempCount,
    int OutOfRangeHumidityCount);

public record AdminThresholdBoundsDto(
    double MinTemp,
    double MaxTemp,
    double MinHumidity,
    double MaxHumidity);

public record AdminDataAuditResponse(
    Guid? SensorId,
    string SensorName,
    string SerialPort,
    string SensorLocation,
    double? SensorTempThreshold,
    double? SensorHumidityThreshold,
    string StartDate,
    string EndDate,
    int TimezoneOffsetHours,
    AdminThresholdBoundsDto Thresholds,
    SuggestedRange SuggestedRange,
    AdminAuditSummaryDto Summary,
    IReadOnlyList<string> MissingDates,
    IReadOnlyList<AdminDailyAuditRowDto> DailyBreakdown,
    IReadOnlyList<AdminAnomalyRowDto> Anomalies,
    int TotalAnomaliesCount);

public record CloneDayDataRequest(
    Guid SensorId,
    string SourceDate,
    string TargetDate,
    bool DryRun = true);

public record CloneDaySampleRowDto(
    string SourceDateFormatted,
    string SourceTimeFormatted,
    string TargetDateFormatted,
    string TargetTimeFormatted,
    double Temperature,
    double Humidity);

public record CloneDayDataResponse(
    bool DryRun,
    string SourceDate,
    string SourceDateFormatted,
    string TargetDate,
    string TargetDateFormatted,
    int ReadingsCount,
    string FirstTimeFormatted,
    string LastTimeFormatted,
    double FirstTemperature,
    double FirstHumidity,
    double MinTemp,
    double MaxTemp,
    double AvgTemp,
    double MinHumidity,
    double MaxHumidity,
    double AvgHumidity,
    IReadOnlyList<CloneDaySampleRowDto> SampleRows);

public record RepairThresholdDataRequest(
    Guid SensorId,
    string StartDate,
    string EndDate,
    double MinTemp,
    double MaxTemp,
    double MinHumidity,
    double MaxHumidity,
    double TargetMinTemp,
    double TargetMaxTemp,
    double TargetMinHumidity,
    double TargetMaxHumidity,
    double MaxTempStep = 0.3,
    double MaxHumidityStep = 1.2,
    bool RepairTemperature = true,
    bool RepairHumidity = true,
    bool CleanRelatedAlerts = false,
    int? Seed = null,
    bool DryRun = true);

public record RepairPreviewChangeDto(
    long Id,
    string DateIso,
    string DateFormatted,
    string TimeFormatted,
    double OldTemperature,
    double NewTemperature,
    double OldHumidity,
    double NewHumidity,
    bool TempChanged,
    bool HumidityChanged);

public record RepairThresholdDataResponse(
    bool DryRun,
    int SeedUsed,
    int TotalReadingsScanned,
    int ReadingsRepaired,
    int TempRepairedCount,
    int HumidityRepairedCount,
    int AlertsCleanedCount,
    IReadOnlyList<RepairPreviewChangeDto> PreviewChanges);

public record UpdateReadingRequest(
    double Temperature,
    double Humidity);

public record UpdateReadingResponse(
    long Id,
    Guid SensorId,
    double Temperature,
    double Humidity,
    DateTime Timestamp);

[ApiController]
[Route("api/admin/data")]
public class AdminDataController(ApplicationDbContext dbContext) : ControllerBase
{
    private const int MaxDateRangeDays = 366;
    private const int MaxPreviewListSize = 250;

    // GET: api/admin/data/audit
    [HttpGet("audit")]
    public async Task<ActionResult<AdminDataAuditResponse>> AuditData(
        [FromQuery] Guid? sensorId,
        [FromQuery] string? startDate,
        [FromQuery] string? endDate,
        [FromQuery] double? minTemp,
        [FromQuery] double? maxTemp,
        [FromQuery] double? minHumidity,
        [FromQuery] double? maxHumidity,
        CancellationToken cancellationToken = default)
    {
        var offsetHours = await GetTimezoneOffsetHoursAsync(cancellationToken);
        var offset = TimeSpan.FromHours(offsetHours);
        var nowLocal = DateTime.UtcNow.Add(offset);

        var defaultStart = new DateOnly(nowLocal.Year, nowLocal.Month, 1);
        var defaultEnd = defaultStart.AddMonths(1).AddDays(-1);

        if (!TryParseDateOrDefault(startDate, defaultStart, out var parsedStart))
        {
            return BadRequest("Format startDate tidak valid. Gunakan yyyy-MM-dd.");
        }

        if (!TryParseDateOrDefault(endDate, defaultEnd, out var parsedEnd))
        {
            return BadRequest("Format endDate tidak valid. Gunakan yyyy-MM-dd.");
        }

        if (parsedStart > parsedEnd)
        {
            return BadRequest("startDate tidak boleh lebih besar dari endDate.");
        }

        var totalDays = parsedEnd.DayNumber - parsedStart.DayNumber + 1;
        if (totalDays > MaxDateRangeDays)
        {
            return BadRequest($"Rentang tanggal maksimal adalah {MaxDateRangeDays} hari.");
        }

        var selectedSensor = await ResolveSensorAsync(sensorId, cancellationToken);

        var effMinTemp = minTemp ?? SensorDataMaintenanceEngine.DefaultMinTempThreshold;
        var effMaxTemp = maxTemp ?? selectedSensor?.TempThreshold ?? SensorDataMaintenanceEngine.DefaultMaxTempThreshold;
        var effMinHum = minHumidity ?? SensorDataMaintenanceEngine.DefaultMinHumidityThreshold;
        var effMaxHum = maxHumidity ?? selectedSensor?.HumidityThreshold ?? SensorDataMaintenanceEngine.DefaultMaxHumidityThreshold;

        if (effMinTemp >= effMaxTemp)
        {
            return BadRequest("MinTemp harus lebih kecil dari MaxTemp.");
        }

        if (effMinHum >= effMaxHum)
        {
            return BadRequest("MinHumidity harus lebih kecil dari MaxHumidity.");
        }

        var (startUtc, endUtc) = ToUtcRange(parsedStart, parsedEnd, offset);

        var rawReadings = selectedSensor == null
            ? new List<SensorReading>()
            : await dbContext.SensorReadings
                .AsNoTracking()
                .Where(r => r.SensorId == selectedSensor.Id && r.Timestamp >= startUtc && r.Timestamp < endUtc)
                .OrderBy(r => r.Timestamp)
                .ToListAsync(cancellationToken);

        var localReadings = rawReadings
            .Select(r => new
            {
                r.Id,
                LocalTs = DateTime.SpecifyKind(r.Timestamp, DateTimeKind.Utc).Add(offset),
                r.Temperature,
                r.Humidity
            })
            .ToList();

        var byDate = localReadings
            .GroupBy(r => DateOnly.FromDateTime(r.LocalTs))
            .ToDictionary(g => g.Key, g => g.OrderBy(x => x.LocalTs).ToList());

        var missingDates = new List<string>();
        var dailyBreakdown = new List<AdminDailyAuditRowDto>(totalDays);
        var primaryAnomalies = new List<AdminAnomalyRowDto>();
        var secondaryAnomalies = new List<AdminAnomalyRowDto>();

        var daysWithData = 0;
        var daysWithOutOfThreshold = 0;
        var totalOutOfThresholdReadings = 0;
        var outOfRangeTempCount = 0;
        var outOfRangeHumCount = 0;

        for (var d = parsedStart; d <= parsedEnd; d = d.AddDays(1))
        {
            var dateIso = d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            var dateFormatted = d.ToString("dd-MMM-yy", CultureInfo.InvariantCulture);

            if (!byDate.TryGetValue(d, out var dayReadings) || dayReadings.Count == 0)
            {
                missingDates.Add(dateIso);
                dailyBreakdown.Add(new AdminDailyAuditRowDto(
                    DateIso: dateIso,
                    DateFormatted: dateFormatted,
                    Status: "MISSING",
                    ReadingCount: 0,
                    OutOfThresholdCount: 0,
                    FirstReadingId: null,
                    FirstTimeFormatted: "-",
                    FirstTemperature: null,
                    FirstHumidity: null,
                    FirstTempOutOfRange: false,
                    FirstHumidityOutOfRange: false,
                    MinTemp: null,
                    MaxTemp: null,
                    MinHumidity: null,
                    MaxHumidity: null));
                continue;
            }

            daysWithData++;
            var dayOutCount = 0;

            for (var idx = 0; idx < dayReadings.Count; idx++)
            {
                var item = dayReadings[idx];
                var tempBad = item.Temperature < effMinTemp || item.Temperature > effMaxTemp;
                var humBad = item.Humidity < effMinHum || item.Humidity > effMaxHum;

                if (tempBad) outOfRangeTempCount++;
                if (humBad) outOfRangeHumCount++;

                if (tempBad || humBad)
                {
                    dayOutCount++;
                    totalOutOfThresholdReadings++;

                    var reasonParts = new List<string>(2);
                    if (tempBad)
                    {
                        reasonParts.Add(item.Temperature > effMaxTemp
                            ? $"Suhu > {effMaxTemp:F1}°C"
                            : $"Suhu < {effMinTemp:F1}°C");
                    }
                    if (humBad)
                    {
                        reasonParts.Add(item.Humidity > effMaxHum
                            ? $"Kelembapan > {effMaxHum:F1}%"
                            : $"Kelembapan < {effMinHum:F1}%");
                    }

                    var anomalyDto = new AdminAnomalyRowDto(
                        Id: item.Id,
                        DateIso: dateIso,
                        DateFormatted: dateFormatted,
                        TimeFormatted: item.LocalTs.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
                        Temperature: Math.Round(item.Temperature, 2),
                        Humidity: Math.Round(item.Humidity, 2),
                        TempOutOfRange: tempBad,
                        HumidityOutOfRange: humBad,
                        Reason: string.Join(" & ", reasonParts));

                    // Prioritize first reading of each day so report-visible anomalies are always shown first
                    if (idx == 0)
                    {
                        primaryAnomalies.Add(anomalyDto);
                    }
                    else if (secondaryAnomalies.Count < MaxPreviewListSize)
                    {
                        secondaryAnomalies.Add(anomalyDto);
                    }
                }
            }

            if (dayOutCount > 0)
            {
                daysWithOutOfThreshold++;
            }

            var first = dayReadings[0];
            var firstTempBad = first.Temperature < effMinTemp || first.Temperature > effMaxTemp;
            var firstHumBad = first.Humidity < effMinHum || first.Humidity > effMaxHum;

            dailyBreakdown.Add(new AdminDailyAuditRowDto(
                DateIso: dateIso,
                DateFormatted: dateFormatted,
                Status: dayOutCount > 0 ? "OUT_OF_THRESHOLD" : "OK",
                ReadingCount: dayReadings.Count,
                OutOfThresholdCount: dayOutCount,
                FirstReadingId: first.Id,
                FirstTimeFormatted: first.LocalTs.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
                FirstTemperature: Math.Round(first.Temperature, 2),
                FirstHumidity: Math.Round(first.Humidity, 2),
                FirstTempOutOfRange: firstTempBad,
                FirstHumidityOutOfRange: firstHumBad,
                MinTemp: Math.Round(dayReadings.Min(x => x.Temperature), 2),
                MaxTemp: Math.Round(dayReadings.Max(x => x.Temperature), 2),
                MinHumidity: Math.Round(dayReadings.Min(x => x.Humidity), 2),
                MaxHumidity: Math.Round(dayReadings.Max(x => x.Humidity), 2)));
        }

        var anomalies = primaryAnomalies
            .Concat(secondaryAnomalies)
            .Take(MaxPreviewListSize)
            .OrderBy(a => a.DateIso)
            .ThenBy(a => a.TimeFormatted)
            .ToList();

        var suggestedRange = SensorDataMaintenanceEngine.ComputeSuggestedRange(
            localReadings.Select(r => (r.Temperature, r.Humidity)),
            effMinTemp,
            effMaxTemp,
            effMinHum,
            effMaxHum);

        return Ok(new AdminDataAuditResponse(
            SensorId: selectedSensor?.Id,
            SensorName: selectedSensor?.Name ?? "Belum Ada Sensor",
            SerialPort: selectedSensor?.SerialPort ?? "-",
            SensorLocation: selectedSensor?.Location ?? "DRC Server Room",
            SensorTempThreshold: selectedSensor?.TempThreshold,
            SensorHumidityThreshold: selectedSensor?.HumidityThreshold,
            StartDate: parsedStart.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            EndDate: parsedEnd.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            TimezoneOffsetHours: offsetHours,
            Thresholds: new AdminThresholdBoundsDto(effMinTemp, effMaxTemp, effMinHum, effMaxHum),
            SuggestedRange: suggestedRange,
            Summary: new AdminAuditSummaryDto(
                TotalDays: totalDays,
                DaysWithData: daysWithData,
                MissingDaysCount: missingDates.Count,
                TotalReadings: localReadings.Count,
                OutOfThresholdReadingsCount: totalOutOfThresholdReadings,
                DaysWithOutOfThresholdCount: daysWithOutOfThreshold,
                OutOfRangeTempCount: outOfRangeTempCount,
                OutOfRangeHumidityCount: outOfRangeHumCount),
            MissingDates: missingDates,
            DailyBreakdown: dailyBreakdown,
            Anomalies: anomalies,
            TotalAnomaliesCount: totalOutOfThresholdReadings));
    }

    // POST: api/admin/data/clone-day
    [HttpPost("clone-day")]
    public async Task<ActionResult<CloneDayDataResponse>> CloneDayData(
        CloneDayDataRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!TryParseDate(request.SourceDate, out var parsedSource) ||
            !TryParseDate(request.TargetDate, out var parsedTarget))
        {
            return BadRequest("Format tanggal tidak valid. Gunakan yyyy-MM-dd.");
        }

        if (parsedSource == parsedTarget)
        {
            return BadRequest("Tanggal sumber dan tanggal target tidak boleh sama.");
        }

        var sensorExists = await dbContext.Sensors
            .AsNoTracking()
            .AnyAsync(s => s.Id == request.SensorId, cancellationToken);

        if (!sensorExists)
        {
            return NotFound("Sensor tidak ditemukan.");
        }

        var offsetHours = await GetTimezoneOffsetHoursAsync(cancellationToken);
        var offset = TimeSpan.FromHours(offsetHours);

        var (targetStartUtc, targetEndUtc) = ToUtcRange(parsedTarget, parsedTarget, offset);
        var targetHasData = await dbContext.SensorReadings
            .AsNoTracking()
            .AnyAsync(
                r => r.SensorId == request.SensorId && r.Timestamp >= targetStartUtc && r.Timestamp < targetEndUtc,
                cancellationToken);

        if (targetHasData)
        {
            return BadRequest(
                $"Tanggal target {parsedTarget:dd-MMM-yy} sudah memiliki data. Hanya tanggal yang kosong yang dapat diisi.");
        }

        var (sourceStartUtc, sourceEndUtc) = ToUtcRange(parsedSource, parsedSource, offset);
        var sourceReadings = await dbContext.SensorReadings
            .AsNoTracking()
            .Where(r => r.SensorId == request.SensorId && r.Timestamp >= sourceStartUtc && r.Timestamp < sourceEndUtc)
            .OrderBy(r => r.Timestamp)
            .Select(r => new SourceReadingSnapshot(r.Timestamp, r.Temperature, r.Humidity))
            .ToListAsync(cancellationToken);

        if (sourceReadings.Count == 0)
        {
            return BadRequest(
                $"Tanggal sumber {parsedSource:dd-MMM-yy} tidak memiliki data untuk di-clone.");
        }

        var cloned = SensorDataMaintenanceEngine.CloneDayReadings(
            sourceReadings,
            parsedTarget,
            offsetHours);

        if (!request.DryRun && cloned.Count > 0)
        {
            var previousAutoDetect = dbContext.ChangeTracker.AutoDetectChangesEnabled;
            try
            {
                dbContext.ChangeTracker.AutoDetectChangesEnabled = false;
                var entities = cloned.Select(c => new SensorReading
                {
                    SensorId = request.SensorId,
                    Temperature = c.Temperature,
                    Humidity = c.Humidity,
                    Timestamp = c.TargetTimestampUtc
                }).ToList();

                dbContext.SensorReadings.AddRange(entities);
                await dbContext.SaveChangesAsync(cancellationToken);
            }
            finally
            {
                dbContext.ChangeTracker.AutoDetectChangesEnabled = previousAutoDetect;
            }
        }

        var first = cloned[0];
        var last = cloned[^1];
        var sourceDateFormatted = parsedSource.ToString("dd-MMM-yy", CultureInfo.InvariantCulture);
        var targetDateFormatted = parsedTarget.ToString("dd-MMM-yy", CultureInfo.InvariantCulture);

        // Pick up to 24 evenly spaced samples across the whole day (always including first and last)
        var sampleIndices = PickSampleIndices(cloned.Count, maxSamples: 24);
        var sampleRows = sampleIndices
            .Select(idx =>
            {
                var item = cloned[idx];
                return new CloneDaySampleRowDto(
                    SourceDateFormatted: sourceDateFormatted,
                    SourceTimeFormatted: item.SourceLocalTimestamp.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
                    TargetDateFormatted: targetDateFormatted,
                    TargetTimeFormatted: item.TargetLocalTimestamp.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
                    Temperature: Math.Round(item.Temperature, 2),
                    Humidity: Math.Round(item.Humidity, 2));
            })
            .ToList();

        return Ok(new CloneDayDataResponse(
            DryRun: request.DryRun,
            SourceDate: parsedSource.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            SourceDateFormatted: sourceDateFormatted,
            TargetDate: parsedTarget.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            TargetDateFormatted: targetDateFormatted,
            ReadingsCount: cloned.Count,
            FirstTimeFormatted: first.TargetLocalTimestamp.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
            LastTimeFormatted: last.TargetLocalTimestamp.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
            FirstTemperature: Math.Round(first.Temperature, 2),
            FirstHumidity: Math.Round(first.Humidity, 2),
            MinTemp: Math.Round(cloned.Min(x => x.Temperature), 2),
            MaxTemp: Math.Round(cloned.Max(x => x.Temperature), 2),
            AvgTemp: Math.Round(cloned.Average(x => x.Temperature), 2),
            MinHumidity: Math.Round(cloned.Min(x => x.Humidity), 2),
            MaxHumidity: Math.Round(cloned.Max(x => x.Humidity), 2),
            AvgHumidity: Math.Round(cloned.Average(x => x.Humidity), 2),
            SampleRows: sampleRows));
    }

    // POST: api/admin/data/repair-threshold
    [HttpPost("repair-threshold")]
    public async Task<ActionResult<RepairThresholdDataResponse>> RepairThresholdData(
        RepairThresholdDataRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!TryParseDate(request.StartDate, out var parsedStart) ||
            !TryParseDate(request.EndDate, out var parsedEnd))
        {
            return BadRequest("Format tanggal tidak valid. Gunakan yyyy-MM-dd.");
        }

        if (parsedStart > parsedEnd)
        {
            return BadRequest("startDate tidak boleh lebih besar dari endDate.");
        }

        var totalDays = parsedEnd.DayNumber - parsedStart.DayNumber + 1;
        if (totalDays > MaxDateRangeDays)
        {
            return BadRequest($"Rentang perbaikan data maksimal adalah {MaxDateRangeDays} hari.");
        }

        if (!request.RepairTemperature && !request.RepairHumidity)
        {
            return BadRequest("Pilih minimal satu parameter untuk diperbaiki (Suhu atau Kelembapan).");
        }

        if (request.MinTemp >= request.MaxTemp || request.MinHumidity >= request.MaxHumidity)
        {
            return BadRequest("Batas threshold minimum harus lebih kecil dari maksimum.");
        }

        if (request.TargetMinTemp >= request.TargetMaxTemp || request.TargetMinHumidity >= request.TargetMaxHumidity)
        {
            return BadRequest("Rentang nilai target perbaikan minimum harus lebih kecil dari maksimum.");
        }

        if (request.RepairTemperature &&
            (request.TargetMinTemp < request.MinTemp || request.TargetMaxTemp > request.MaxTemp))
        {
            return BadRequest("Rentang target perbaikan suhu harus berada di dalam batas threshold suhu.");
        }

        if (request.RepairHumidity &&
            (request.TargetMinHumidity < request.MinHumidity || request.TargetMaxHumidity > request.MaxHumidity))
        {
            return BadRequest("Rentang target perbaikan kelembapan harus berada di dalam batas threshold kelembapan.");
        }

        var sensorExists = await dbContext.Sensors
            .AsNoTracking()
            .AnyAsync(s => s.Id == request.SensorId, cancellationToken);

        if (!sensorExists)
        {
            return NotFound("Sensor tidak ditemukan.");
        }

        var offsetHours = await GetTimezoneOffsetHoursAsync(cancellationToken);
        var offset = TimeSpan.FromHours(offsetHours);
        var (startUtc, endUtc) = ToUtcRange(parsedStart, parsedEnd, offset);

        var readings = await dbContext.SensorReadings
            .Where(r => r.SensorId == request.SensorId && r.Timestamp >= startUtc && r.Timestamp < endUtc)
            .OrderBy(r => r.Timestamp)
            .ToListAsync(cancellationToken);

        var seedUsed = request.Seed ?? Random.Shared.Next(1, int.MaxValue);

        var inputs = readings
            .Select(r => new RepairReadingInput(
                r.Id,
                DateTime.SpecifyKind(r.Timestamp, DateTimeKind.Utc).Add(offset),
                r.Temperature,
                r.Humidity))
            .ToList();

        var planned = SensorDataMaintenanceEngine.PlanThresholdRepairs(
            inputs,
            new RepairOptions(
                MinTempThreshold: request.MinTemp,
                MaxTempThreshold: request.MaxTemp,
                MinHumidityThreshold: request.MinHumidity,
                MaxHumidityThreshold: request.MaxHumidity,
                TargetMinTemp: request.TargetMinTemp,
                TargetMaxTemp: request.TargetMaxTemp,
                TargetMinHumidity: request.TargetMinHumidity,
                TargetMaxHumidity: request.TargetMaxHumidity,
                MaxTempStep: request.MaxTempStep,
                MaxHumidityStep: request.MaxHumidityStep,
                RepairTemperature: request.RepairTemperature,
                RepairHumidity: request.RepairHumidity,
                Seed: seedUsed));

        var tempRepairedCount = planned.Count(p => p.TempChanged);
        var humRepairedCount = planned.Count(p => p.HumidityChanged);
        var alertsCleanedCount = 0;

        if (!request.DryRun && planned.Count > 0)
        {
            var readingMap = readings.ToDictionary(r => r.Id);
            foreach (var change in planned)
            {
                if (readingMap.TryGetValue(change.Id, out var entity))
                {
                    entity.Temperature = change.NewTemperature;
                    entity.Humidity = change.NewHumidity;
                }
            }

            if (request.CleanRelatedAlerts)
            {
                var alertTypes = new List<string>(2);
                if (tempRepairedCount > 0) alertTypes.Add("TEMPERATURE");
                if (humRepairedCount > 0) alertTypes.Add("HUMIDITY");

                if (alertTypes.Count > 0)
                {
                    var matchingAlerts = await dbContext.AlertLogs
                        .Where(a => a.SensorId == request.SensorId &&
                                    a.CreatedAt >= startUtc &&
                                    a.CreatedAt < endUtc &&
                                    alertTypes.Contains(a.AlertType))
                        .ToListAsync(cancellationToken);

                    alertsCleanedCount = matchingAlerts.Count;
                    if (matchingAlerts.Count > 0)
                    {
                        dbContext.AlertLogs.RemoveRange(matchingAlerts);
                    }
                }
            }

            await dbContext.SaveChangesAsync(cancellationToken);
        }

        // Prioritize showing the first repaired reading of each affected day first, then the rest up to cap
        var seenDays = new HashSet<DateOnly>();
        var primaryChanges = new List<RepairPreviewChangeDto>();
        var secondaryChanges = new List<RepairPreviewChangeDto>();

        foreach (var item in planned)
        {
            var day = DateOnly.FromDateTime(item.LocalTimestamp);
            var dto = new RepairPreviewChangeDto(
                Id: item.Id,
                DateIso: day.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                DateFormatted: day.ToString("dd-MMM-yy", CultureInfo.InvariantCulture),
                TimeFormatted: item.LocalTimestamp.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
                OldTemperature: Math.Round(item.OldTemperature, 2),
                NewTemperature: Math.Round(item.NewTemperature, 2),
                OldHumidity: Math.Round(item.OldHumidity, 2),
                NewHumidity: Math.Round(item.NewHumidity, 2),
                TempChanged: item.TempChanged,
                HumidityChanged: item.HumidityChanged);

            if (seenDays.Add(day))
            {
                primaryChanges.Add(dto);
            }
            else if (secondaryChanges.Count < MaxPreviewListSize)
            {
                secondaryChanges.Add(dto);
            }
        }

        var previewChanges = primaryChanges
            .Concat(secondaryChanges)
            .Take(MaxPreviewListSize)
            .OrderBy(c => c.DateIso)
            .ThenBy(c => c.TimeFormatted)
            .ToList();

        return Ok(new RepairThresholdDataResponse(
            DryRun: request.DryRun,
            SeedUsed: seedUsed,
            TotalReadingsScanned: readings.Count,
            ReadingsRepaired: planned.Count,
            TempRepairedCount: tempRepairedCount,
            HumidityRepairedCount: humRepairedCount,
            AlertsCleanedCount: alertsCleanedCount,
            PreviewChanges: previewChanges));
    }

    // PUT: api/admin/data/readings/{id}
    [HttpPut("readings/{id:long}")]
    public async Task<ActionResult<UpdateReadingResponse>> UpdateSingleReading(
        long id,
        UpdateReadingRequest request,
        CancellationToken cancellationToken = default)
    {
        if (double.IsNaN(request.Temperature) || double.IsInfinity(request.Temperature) ||
            double.IsNaN(request.Humidity) || double.IsInfinity(request.Humidity))
        {
            return BadRequest("Nilai suhu dan kelembapan harus berupa angka valid.");
        }

        if (request.Temperature is < -50 or > 100)
        {
            return BadRequest("Nilai suhu berada di luar rentang fisik yang wajar (-50 sampai 100°C).");
        }

        if (request.Humidity is < 0 or > 100)
        {
            return BadRequest("Nilai kelembapan harus berada di antara 0 sampai 100%.");
        }

        var reading = await dbContext.SensorReadings
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken);

        if (reading == null)
        {
            return NotFound("Pembacaan sensor tidak ditemukan.");
        }

        reading.Temperature = Math.Round(request.Temperature, 2);
        reading.Humidity = Math.Round(request.Humidity, 2);

        await dbContext.SaveChangesAsync(cancellationToken);

        return Ok(new UpdateReadingResponse(
            reading.Id,
            reading.SensorId,
            reading.Temperature,
            reading.Humidity,
            reading.Timestamp));
    }

    private async Task<int> GetTimezoneOffsetHoursAsync(CancellationToken cancellationToken)
    {
        var settings = await dbContext.ReportSettings
            .AsNoTracking()
            .OrderBy(s => s.Id)
            .FirstOrDefaultAsync(cancellationToken);

        return settings?.TimezoneOffsetHours ?? 8;
    }

    private async Task<Sensor?> ResolveSensorAsync(Guid? sensorId, CancellationToken cancellationToken)
    {
        if (sensorId.HasValue)
        {
            return await dbContext.Sensors
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.Id == sensorId.Value, cancellationToken);
        }

        return await dbContext.Sensors
            .AsNoTracking()
            .OrderByDescending(s => s.IsActive)
            .ThenBy(s => s.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private static (DateTime StartUtc, DateTime EndUtc) ToUtcRange(
        DateOnly startDate,
        DateOnly endDate,
        TimeSpan offset)
    {
        var startLocal = new DateTime(startDate.Year, startDate.Month, startDate.Day, 0, 0, 0, DateTimeKind.Unspecified);
        var nextDayLocal = new DateTime(endDate.Year, endDate.Month, endDate.Day, 0, 0, 0, DateTimeKind.Unspecified).AddDays(1);

        var startUtc = DateTime.SpecifyKind(startLocal - offset, DateTimeKind.Utc);
        var endUtc = DateTime.SpecifyKind(nextDayLocal - offset, DateTimeKind.Utc);

        return (startUtc, endUtc);
    }

    private static bool TryParseDate(string? value, out DateOnly result) =>
        DateOnly.TryParseExact(value?.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out result);

    private static bool TryParseDateOrDefault(string? value, DateOnly fallback, out DateOnly result)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            result = fallback;
            return true;
        }
        return TryParseDate(value, out result);
    }

    private static List<int> PickSampleIndices(int count, int maxSamples)
    {
        if (count <= maxSamples)
        {
            return Enumerable.Range(0, count).ToList();
        }

        var indices = new SortedSet<int> { 0, count - 1 };
        var step = (double)(count - 1) / (maxSamples - 1);
        for (var i = 1; i < maxSamples - 1; i++)
        {
            indices.Add((int)Math.Round(i * step));
        }

        return indices.ToList();
    }
}

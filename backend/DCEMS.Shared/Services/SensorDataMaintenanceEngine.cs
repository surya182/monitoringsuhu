namespace DCEMS.Shared.Services;

public record SuggestedRange(
    double TempMin,
    double TempMax,
    double HumidityMin,
    double HumidityMax,
    bool BasedOnExistingData);

public record SourceReadingSnapshot(
    DateTime TimestampUtc,
    double Temperature,
    double Humidity);

public record ClonedReadingPoint(
    DateTime SourceLocalTimestamp,
    DateTime TargetLocalTimestamp,
    DateTime TargetTimestampUtc,
    double Temperature,
    double Humidity);

public record RepairReadingInput(
    long Id,
    DateTime LocalTimestamp,
    double Temperature,
    double Humidity);

public record RepairReadingOutcome(
    long Id,
    DateTime LocalTimestamp,
    double OldTemperature,
    double NewTemperature,
    double OldHumidity,
    double NewHumidity,
    bool TempChanged,
    bool HumidityChanged);

public record RepairOptions(
    double MinTempThreshold,
    double MaxTempThreshold,
    double MinHumidityThreshold,
    double MaxHumidityThreshold,
    double TargetMinTemp,
    double TargetMaxTemp,
    double TargetMinHumidity,
    double TargetMaxHumidity,
    double MaxTempStep,
    double MaxHumidityStep,
    bool RepairTemperature,
    bool RepairHumidity,
    int Seed);

public static class SensorDataMaintenanceEngine
{
    public const double DefaultMinTempThreshold = 16.0;
    public const double DefaultMaxTempThreshold = 27.0;
    public const double DefaultMinHumidityThreshold = 35.0;
    public const double DefaultMaxHumidityThreshold = 60.0;

    /// <summary>
    /// Computes a realistic target fluctuation band strictly inside [minThreshold, maxThreshold],
    /// anchored to existing valid readings when available so generated/repaired data blends naturally.
    /// </summary>
    public static SuggestedRange ComputeSuggestedRange(
        IEnumerable<(double Temperature, double Humidity)> readings,
        double minTempThreshold,
        double maxTempThreshold,
        double minHumidityThreshold,
        double maxHumidityThreshold)
    {
        var tempMargin = Math.Min(0.5, Math.Max(0.1, (maxTempThreshold - minTempThreshold) * 0.08));
        var humMargin = Math.Min(0.5, Math.Max(0.2, (maxHumidityThreshold - minHumidityThreshold) * 0.05));

        var safeTempLow = minTempThreshold + tempMargin * 0.5;
        var safeTempHigh = maxTempThreshold - tempMargin;
        if (safeTempLow >= safeTempHigh)
        {
            safeTempLow = minTempThreshold;
            safeTempHigh = maxTempThreshold;
        }

        var safeHumLow = minHumidityThreshold + humMargin * 0.5;
        var safeHumHigh = maxHumidityThreshold - humMargin;
        if (safeHumLow >= safeHumHigh)
        {
            safeHumLow = minHumidityThreshold;
            safeHumHigh = maxHumidityThreshold;
        }

        var validTemps = new List<double>();
        var validHums = new List<double>();

        foreach (var (temp, hum) in readings)
        {
            if (temp >= minTempThreshold && temp <= maxTempThreshold)
            {
                validTemps.Add(temp);
            }
            if (hum >= minHumidityThreshold && hum <= maxHumidityThreshold)
            {
                validHums.Add(hum);
            }
        }

        var basedOnExisting = validTemps.Count > 0 || validHums.Count > 0;

        double targetTempMin;
        double targetTempMax;
        if (validTemps.Count > 0)
        {
            var avgT = validTemps.Average();
            var minT = validTemps.Min();
            var maxT = validTemps.Max();
            var halfSpread = Math.Clamp((maxT - minT) * 0.5, 0.4, 1.2);
            targetTempMin = Math.Clamp(avgT - halfSpread, safeTempLow, safeTempHigh);
            targetTempMax = Math.Clamp(avgT + halfSpread, safeTempLow, safeTempHigh);
            if (targetTempMax - targetTempMin < 0.4)
            {
                targetTempMin = Math.Clamp(targetTempMin - 0.2, minTempThreshold, safeTempHigh);
                targetTempMax = Math.Clamp(targetTempMax + 0.2, targetTempMin + 0.2, maxTempThreshold);
            }
        }
        else
        {
            targetTempMin = Math.Clamp(18.0, safeTempLow, safeTempHigh);
            targetTempMax = Math.Clamp(20.0, targetTempMin, safeTempHigh);
            if (targetTempMax <= targetTempMin)
            {
                targetTempMin = safeTempLow;
                targetTempMax = safeTempHigh;
            }
        }

        double targetHumMin;
        double targetHumMax;
        if (validHums.Count > 0)
        {
            var avgH = validHums.Average();
            var minH = validHums.Min();
            var maxH = validHums.Max();
            var halfSpread = Math.Clamp((maxH - minH) * 0.5, 1.5, 3.5);
            targetHumMax = Math.Clamp(avgH + halfSpread, safeHumLow, safeHumHigh);
            targetHumMin = Math.Clamp(targetHumMax - (halfSpread * 2.0), safeHumLow, targetHumMax);
            if (targetHumMax - targetHumMin < 2.0)
            {
                targetHumMin = Math.Clamp(targetHumMax - 3.0, safeHumLow, targetHumMax);
            }
        }
        else
        {
            targetHumMin = Math.Clamp(52.0, safeHumLow, safeHumHigh);
            targetHumMax = Math.Clamp(58.5, targetHumMin, safeHumHigh);
            if (targetHumMax <= targetHumMin)
            {
                targetHumMin = safeHumLow;
                targetHumMax = safeHumHigh;
            }
        }

        targetTempMin = Math.Round(targetTempMin, 1);
        targetTempMax = Math.Round(Math.Max(targetTempMax, targetTempMin + 0.2), 1);
        targetTempMax = Math.Min(targetTempMax, Math.Round(maxTempThreshold, 1));
        if (targetTempMin > targetTempMax) targetTempMin = Math.Round(minTempThreshold, 1);

        targetHumMin = Math.Round(targetHumMin, 1);
        targetHumMax = Math.Round(Math.Max(targetHumMax, targetHumMin + 0.5), 1);
        targetHumMax = Math.Min(targetHumMax, Math.Round(maxHumidityThreshold, 1));
        if (targetHumMin > targetHumMax) targetHumMin = Math.Round(minHumidityThreshold, 1);

        return new SuggestedRange(
            targetTempMin,
            targetTempMax,
            targetHumMin,
            targetHumMax,
            basedOnExisting);
    }

    /// <summary>
    /// Clones a full day of real source readings onto a single target date verbatim:
    /// preserves every reading's exact local time-of-day, temperature, and humidity without
    /// adding fluctuation or any other modification.
    /// </summary>
    public static List<ClonedReadingPoint> CloneDayReadings(
        IReadOnlyList<SourceReadingSnapshot> sourceReadings,
        DateOnly targetDate,
        int timezoneOffsetHours)
    {
        var results = new List<ClonedReadingPoint>(sourceReadings.Count);
        if (sourceReadings.Count == 0)
        {
            return results;
        }

        var offset = TimeSpan.FromHours(timezoneOffsetHours);
        var targetMidnightLocal = new DateTime(
            targetDate.Year,
            targetDate.Month,
            targetDate.Day,
            0,
            0,
            0,
            DateTimeKind.Unspecified);

        foreach (var source in sourceReadings)
        {
            var sourceUtc = DateTime.SpecifyKind(source.TimestampUtc, DateTimeKind.Utc);
            var sourceLocal = sourceUtc.Add(offset);
            var targetLocal = targetMidnightLocal.Add(sourceLocal.TimeOfDay);
            var targetUtc = DateTime.SpecifyKind(targetLocal - offset, DateTimeKind.Utc);

            results.Add(new ClonedReadingPoint(
                SourceLocalTimestamp: sourceLocal,
                TargetLocalTimestamp: targetLocal,
                TargetTimestampUtc: targetUtc,
                Temperature: source.Temperature,
                Humidity: source.Humidity));
        }

        return results;
    }

    /// <summary>
    /// Evaluates readings in chronological order and repairs only the values (Temperature and/or Humidity)
    /// that breach [MinThreshold, MaxThreshold], replacing them with smooth, realistic values inside
    /// [TargetMin, TargetMax] while preserving valid fields untouched.
    /// </summary>
    public static List<RepairReadingOutcome> PlanThresholdRepairs(
        IReadOnlyList<RepairReadingInput> orderedReadings,
        RepairOptions options)
    {
        var outcomes = new List<RepairReadingOutcome>();
        if (orderedReadings.Count == 0)
        {
            return outcomes;
        }

        var rng = new Random(options.Seed);

        var tMin = Math.Min(options.TargetMinTemp, options.TargetMaxTemp);
        var tMax = Math.Max(options.TargetMinTemp, options.TargetMaxTemp);
        var hMin = Math.Min(options.TargetMinHumidity, options.TargetMaxHumidity);
        var hMax = Math.Max(options.TargetMinHumidity, options.TargetMaxHumidity);

        var tMid = (tMin + tMax) / 2.0;
        var hMid = (hMin + hMax) / 2.0;
        var maxStepT = Math.Max(0.05, options.MaxTempStep);
        var maxStepH = Math.Max(0.1, options.MaxHumidityStep);

        // Track last known good/repaired values so consecutive repaired points fluctuate smoothly
        double? lastGoodTemp = null;
        double? lastGoodHum = null;

        // Precompute next valid reading for smooth bridging across spike clusters
        var nextValidTemp = new double?[orderedReadings.Count];
        var nextValidHum = new double?[orderedReadings.Count];
        double? seenTemp = null;
        double? seenHum = null;
        for (var i = orderedReadings.Count - 1; i >= 0; i--)
        {
            var r = orderedReadings[i];
            if (r.Temperature >= options.MinTempThreshold && r.Temperature <= options.MaxTempThreshold)
            {
                seenTemp = r.Temperature;
            }
            if (r.Humidity >= options.MinHumidityThreshold && r.Humidity <= options.MaxHumidityThreshold)
            {
                seenHum = r.Humidity;
            }
            nextValidTemp[i] = seenTemp;
            nextValidHum[i] = seenHum;
        }

        for (var i = 0; i < orderedReadings.Count; i++)
        {
            var r = orderedReadings[i];
            var tempViolation = r.Temperature < options.MinTempThreshold || r.Temperature > options.MaxTempThreshold;
            var humViolation = r.Humidity < options.MinHumidityThreshold || r.Humidity > options.MaxHumidityThreshold;

            var fixTemp = options.RepairTemperature && tempViolation;
            var fixHum = options.RepairHumidity && humViolation;

            var newTemp = r.Temperature;
            var newHum = r.Humidity;

            if (fixTemp)
            {
                var anchor = ResolveRepairAnchor(lastGoodTemp, nextValidTemp[i], tMid, tMin, tMax);
                var effStepT = Math.Min(maxStepT, Math.Max(0.1, (tMax - tMin) * 0.4));
                var candidate = ReflectIntoBounds(anchor + NextSigned(rng) * effStepT, tMin, tMax);
                newTemp = RoundWithinBounds(candidate, tMin, tMax);
                lastGoodTemp = newTemp;
            }
            else if (!tempViolation)
            {
                lastGoodTemp = r.Temperature;
            }

            if (fixHum)
            {
                var anchor = ResolveRepairAnchor(lastGoodHum, nextValidHum[i], hMid, hMin, hMax);
                var effStepH = Math.Min(maxStepH, Math.Max(0.2, (hMax - hMin) * 0.4));
                var candidate = ReflectIntoBounds(anchor + NextSigned(rng) * effStepH, hMin, hMax);
                newHum = RoundWithinBounds(candidate, hMin, hMax);
                lastGoodHum = newHum;
            }
            else if (!humViolation)
            {
                lastGoodHum = r.Humidity;
            }

            if (fixTemp || fixHum)
            {
                outcomes.Add(new RepairReadingOutcome(
                    r.Id,
                    r.LocalTimestamp,
                    r.Temperature,
                    newTemp,
                    r.Humidity,
                    newHum,
                    fixTemp,
                    fixHum));
            }
        }

        return outcomes;
    }

    private static double ResolveRepairAnchor(
        double? prevValid,
        double? nextValid,
        double midpoint,
        double targetMin,
        double targetMax)
    {
        if (prevValid.HasValue && nextValid.HasValue)
        {
            var blended = (prevValid.Value * 0.65) + (nextValid.Value * 0.35);
            return Math.Clamp(blended, targetMin, targetMax);
        }

        if (prevValid.HasValue)
        {
            var pulled = prevValid.Value * 0.75 + midpoint * 0.25;
            return Math.Clamp(pulled, targetMin, targetMax);
        }

        if (nextValid.HasValue)
        {
            var pulled = nextValid.Value * 0.75 + midpoint * 0.25;
            return Math.Clamp(pulled, targetMin, targetMax);
        }

        return midpoint;
    }

    private static double RoundWithinBounds(double value, double min, double max)
    {
        var rounded = Math.Round(value, 1);
        if (rounded >= min && rounded <= max)
        {
            return rounded;
        }
        return Math.Round(Math.Clamp(value, min, max), 2);
    }

    private static double ReflectIntoBounds(double value, double min, double max)
    {
        if (max <= min) return min;
        if (value < min)
        {
            value = min + (min - value);
        }
        else if (value > max)
        {
            value = max - (value - max);
        }
        return Math.Clamp(value, min, max);
    }

    private static double NextSigned(Random rng) => (rng.NextDouble() * 2.0) - 1.0;
}

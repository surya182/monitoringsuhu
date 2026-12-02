using System.Globalization;
using System.IO.Ports;
using System.Text.Json;
using System.Text.RegularExpressions;
using DCEMS.Shared;
using DCEMS.Shared.Entities;
using DCEMS.Shared.Services;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace DCEMS.Worker;

public class Worker(
    ILogger<Worker> logger,
    IServiceScopeFactory scopeFactory,
    IConfiguration configuration,
    IEmailNotificationService emailService) : BackgroundService
{
    private SerialPort? _serialPort;
    private string? _currentPortName;
    private int? _currentBaudRate;
    private int? _currentDataBits;
    private int? _currentParity;
    private int? _currentStopBits;
    private HubConnection? _hubConnection;
    private DateTime _lastPortReportUtc = DateTime.MinValue;
    private string _serialBuffer = string.Empty;
    private double? _lastTemperature;
    private double? _lastHumidity;
    private readonly Dictionary<(Guid SensorId, string AlertType), (DateTime SentAtUtc, string Severity)> _lastEmailSent = new();

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var hubUrl = configuration["ApiSettings:HubUrl"] ?? "http://localhost:5028/sensorHub";
        logger.LogInformation("Worker started. SignalR target: {HubUrl}", hubUrl);

        _hubConnection = new HubConnectionBuilder()
            .WithUrl(hubUrl)
            .WithAutomaticReconnect()
            .Build();

        _hubConnection.Reconnecting += error =>
        {
            logger.LogWarning(error, "SignalR connection lost. Reconnecting to {HubUrl}...", hubUrl);
            return Task.CompletedTask;
        };

        _hubConnection.Reconnected += connectionId =>
        {
            logger.LogInformation("Reconnected to SignalR hub ({ConnectionId}).", connectionId);
            return Task.CompletedTask;
        };

        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    await EnsureHubConnectedAsync(stoppingToken);
                    await ReportAvailablePortsIfDueAsync(stoppingToken);

                    using var scope = scopeFactory.CreateScope();
                    var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

                    // Fetch the active configuration from the database
                    var config = await dbContext.DeviceConfigs
                        .AsNoTracking()
                        .FirstOrDefaultAsync(c => c.IsActive, stoppingToken);

                    if (config != null)
                    {
                        var configChanged =
                            !string.Equals(_currentPortName, config.PortName, StringComparison.OrdinalIgnoreCase) ||
                            _currentBaudRate != config.BaudRate ||
                            _currentDataBits != config.DataBits ||
                            _currentParity != config.Parity ||
                            _currentStopBits != config.StopBits ||
                            _serialPort == null ||
                            !_serialPort.IsOpen;

                        if (configChanged)
                        {
                            logger.LogInformation(
                                "Applying serial config: {Port} ({Baud} baud, {DataBits} data bits, parity={Parity}, stopBits={StopBits})",
                                config.PortName, config.BaudRate, config.DataBits, config.Parity, config.StopBits);

                            CloseAndDisposeSerialPort();

                            _serialPort = new SerialPort
                            {
                                PortName = config.PortName,
                                BaudRate = config.BaudRate > 0 ? config.BaudRate : 9600,
                                DataBits = config.DataBits is 7 or 8 ? config.DataBits : 8,
                                Parity = config.Parity switch
                                {
                                    1 => Parity.Odd,
                                    2 => Parity.Even,
                                    _ => Parity.None
                                },
                                StopBits = config.StopBits == 2 ? StopBits.Two : StopBits.One
                            };

                            try
                            {
                                _serialPort.Open();
                                _currentPortName = config.PortName;
                                _currentBaudRate = config.BaudRate;
                                _currentDataBits = config.DataBits;
                                _currentParity = config.Parity;
                                _currentStopBits = config.StopBits;
                                logger.LogInformation("Successfully opened port: {Port} at {BaudRate} baud.", _currentPortName, config.BaudRate);
                            }
                            catch (Exception ex)
                            {
                                logger.LogError(ex, "Failed to open port: {Port}. Ensure it's available and not in use.", config.PortName);
                                CloseAndDisposeSerialPort();
                            }
                        }

                        // Read and process incoming serial data
                        if (_serialPort != null && _serialPort.IsOpen && _serialPort.BytesToRead > 0)
                        {
                            string? rawData = _serialPort.ReadExisting();
                            if (!string.IsNullOrWhiteSpace(rawData))
                            {
                                logger.LogInformation("Received data from {Port}: {Data}", config.PortName, rawData.Trim());

                                var parsed = ParseSensorData(rawData);
                                if (parsed.HasValue)
                                {
                                    await HandleReadingAsync(dbContext, config, parsed.Value.Temperature, parsed.Value.Humidity, rawData.Trim(), stoppingToken);
                                }
                                else
                                {
                                    logger.LogWarning("Could not parse sensor data from {Port}: {Data}", config.PortName, rawData.Trim());
                                }
                            }
                        }
                    }
                    else
                    {
                        CloseAndDisposeSerialPort();
                        logger.LogWarning("No active DeviceConfig found in database.");
                    }
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception ex)
                {
                    logger.LogError(ex, "Error in Worker main loop.");
                }

                await Task.Delay(2000, stoppingToken);
            }
        }
        finally
        {
            CloseAndDisposeSerialPort();

            if (_hubConnection != null)
            {
                await _hubConnection.DisposeAsync();
                _hubConnection = null;
            }
        }
    }

    private async Task EnsureHubConnectedAsync(CancellationToken stoppingToken)
    {
        if (_hubConnection == null || _hubConnection.State != HubConnectionState.Disconnected)
        {
            return;
        }

        try
        {
            await _hubConnection.StartAsync(stoppingToken);
            logger.LogInformation("Connected to DCEMS.Api SignalR hub.");
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogWarning("Unable to connect to SignalR hub yet: {Message}", ex.Message);
        }
    }

    private async Task ReportAvailablePortsIfDueAsync(CancellationToken stoppingToken)
    {
        if (_hubConnection?.State != HubConnectionState.Connected)
        {
            return;
        }

        if ((DateTime.UtcNow - _lastPortReportUtc) < TimeSpan.FromSeconds(10))
        {
            return;
        }

        try
        {
            var ports = SerialPort.GetPortNames()
                .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
                .ToArray();

            await _hubConnection.InvokeAsync("ReportAvailablePorts", ports, stoppingToken);
            _lastPortReportUtc = DateTime.UtcNow;
        }
        catch (Exception ex)
        {
            logger.LogWarning("Failed to report available serial ports: {Message}", ex.Message);
        }
    }

    private async Task HandleReadingAsync(
        ApplicationDbContext dbContext,
        DeviceConfig config,
        double temperature,
        double humidity,
        string rawData,
        CancellationToken stoppingToken)
    {
        var now = DateTime.UtcNow;
        var normalizedPort = config.PortName.Trim().ToLower();

        // Resolve matching sensor (by SerialPort or single active sensor), or auto-create one so readings always persist
        var sensor = await dbContext.Sensors
            .FirstOrDefaultAsync(s => s.SerialPort.ToLower() == normalizedPort, stoppingToken)
            ?? await dbContext.Sensors.FirstOrDefaultAsync(s => s.IsActive, stoppingToken);

        if (sensor == null)
        {
            sensor = new Sensor
            {
                Id = Guid.NewGuid(),
                Name = string.IsNullOrWhiteSpace(config.DeviceName)
                    ? $"Data Center Sensor ({config.PortName})"
                    : config.DeviceName,
                SerialPort = config.PortName.Trim(),
                BaudRate = config.BaudRate > 0 ? config.BaudRate : 9600,
                Location = "DRC Server Room",
                TempThreshold = 27.0,
                HumidityThreshold = 60.0,
                IsActive = true,
                CreatedAt = now
            };
            dbContext.Sensors.Add(sensor);
            logger.LogInformation("Auto-created Sensor '{Name}' for port {Port} so readings can be saved to DB.", sensor.Name, sensor.SerialPort);
        }

        var generatedAlerts = new List<(AlertLog Alert, double Threshold)>();

        dbContext.SensorReadings.Add(new SensorReading
        {
            SensorId = sensor.Id,
            Temperature = temperature,
            Humidity = humidity,
            Timestamp = now
        });

        if (sensor.TempThreshold.HasValue && temperature >= sensor.TempThreshold.Value)
        {
            var tempAlert = new AlertLog
            {
                SensorId = sensor.Id,
                AlertType = "TEMPERATURE",
                Value = temperature,
                Severity = temperature >= sensor.TempThreshold.Value + 2 ? "CRITICAL" : "WARNING",
                NotificationSent = false,
                CreatedAt = now
            };
            dbContext.AlertLogs.Add(tempAlert);
            generatedAlerts.Add((tempAlert, sensor.TempThreshold.Value));
        }

        if (sensor.HumidityThreshold.HasValue && humidity >= sensor.HumidityThreshold.Value)
        {
            var humAlert = new AlertLog
            {
                SensorId = sensor.Id,
                AlertType = "HUMIDITY",
                Value = humidity,
                Severity = humidity >= sensor.HumidityThreshold.Value + 5 ? "CRITICAL" : "WARNING",
                NotificationSent = false,
                CreatedAt = now
            };
            dbContext.AlertLogs.Add(humAlert);
            generatedAlerts.Add((humAlert, sensor.HumidityThreshold.Value));
        }

        if (generatedAlerts.Count > 0)
        {
            await TrySendAlertEmailsAsync(dbContext, sensor, generatedAlerts, temperature, humidity, now, stoppingToken);
        }

        await dbContext.SaveChangesAsync(stoppingToken);
        logger.LogInformation(
            "Saved reading to DB: Sensor={SensorName} ({Port}), Temp={Temp:F1}°C, Hum={Hum:F1}%",
            sensor.Name, config.PortName, temperature, humidity);

        if (_hubConnection?.State == HubConnectionState.Connected)
        {
            await _hubConnection.InvokeAsync("BroadcastSensorData", new
            {
                sensorId = sensor.Id.ToString(),
                portName = config.PortName,
                deviceName = config.DeviceName,
                temperature,
                humidity,
                timestamp = now,
                message = $"Data received: {rawData}"
            }, stoppingToken);

            foreach (var (generatedAlert, threshold) in generatedAlerts)
            {
                await _hubConnection.InvokeAsync("BroadcastAlert", new
                {
                    id = generatedAlert.Id,
                    sensorId = sensor.Id,
                    sensorName = sensor.Name,
                    alertType = generatedAlert.AlertType,
                    value = generatedAlert.Value,
                    severity = generatedAlert.Severity,
                    notificationSent = generatedAlert.NotificationSent,
                    createdAt = generatedAlert.CreatedAt,
                    message = generatedAlert.AlertType == "TEMPERATURE"
                        ? $"Suhu mencapai {temperature:F1}°C (batas {threshold:F1}°C)"
                        : $"Kelembapan mencapai {humidity:F1}% RH (batas {threshold:F1}%)"
                }, stoppingToken);
            }
        }
    }

    private async Task TrySendAlertEmailsAsync(
        ApplicationDbContext dbContext,
        Sensor sensor,
        List<(AlertLog Alert, double Threshold)> triggeredAlerts,
        double currentTemperature,
        double currentHumidity,
        DateTime nowUtc,
        CancellationToken stoppingToken)
    {
        try
        {
            var emailSettings = await dbContext.EmailSettings
                .AsNoTracking()
                .OrderBy(s => s.Id)
                .FirstOrDefaultAsync(stoppingToken);

            if (emailSettings is not { IsEnabled: true })
            {
                return;
            }

            var activeRecipients = await dbContext.EmailRecipients
                .AsNoTracking()
                .Where(r => r.IsActive)
                .ToListAsync(stoppingToken);

            if (activeRecipients.Count == 0)
            {
                logger.LogWarning("Email alerts enabled, but no active email recipients are registered.");
                return;
            }

            foreach (var (alert, threshold) in triggeredAlerts)
            {
                var key = (sensor.Id, alert.AlertType);
                DateTime? lastSentUtc = null;
                string? lastSentSeverity = null;

                if (_lastEmailSent.TryGetValue(key, out var cached))
                {
                    lastSentUtc = cached.SentAtUtc;
                    lastSentSeverity = cached.Severity;
                }
                else
                {
                    var lastPersisted = await dbContext.AlertLogs
                        .AsNoTracking()
                        .Where(a => a.SensorId == sensor.Id && a.AlertType == alert.AlertType && a.NotificationSent)
                        .OrderByDescending(a => a.CreatedAt)
                        .Select(a => new { a.CreatedAt, a.Severity })
                        .FirstOrDefaultAsync(stoppingToken);

                    if (lastPersisted != null)
                    {
                        lastSentUtc = lastPersisted.CreatedAt;
                        lastSentSeverity = lastPersisted.Severity;
                        _lastEmailSent[key] = (lastPersisted.CreatedAt, lastPersisted.Severity ?? "WARNING");
                    }
                }

                var severity = alert.Severity ?? "WARNING";
                if (!AlertNotificationPolicy.ShouldSendEmail(emailSettings, severity, nowUtc, lastSentUtc, lastSentSeverity))
                {
                    logger.LogDebug(
                        "Skipping email for Sensor={Sensor} Type={AlertType} Severity={Severity} (cooldown or severity filter).",
                        sensor.Name, alert.AlertType, severity);
                    continue;
                }

                var payload = new AlertEmailPayload(
                    SensorName: sensor.Name,
                    Location: sensor.Location ?? "DRC Server Room",
                    SerialPort: sensor.SerialPort,
                    AlertType: alert.AlertType,
                    Severity: severity,
                    Value: alert.Value,
                    Threshold: threshold,
                    CurrentTemperature: currentTemperature,
                    CurrentHumidity: currentHumidity,
                    TimestampUtc: nowUtc);

                var result = await emailService.SendAlertEmailAsync(emailSettings, activeRecipients, payload, stoppingToken);
                alert.NotificationSent = result.Success;

                if (result.Success)
                {
                    _lastEmailSent[key] = (nowUtc, severity);
                    logger.LogInformation(
                        "Alert email sent for Sensor={Sensor} Type={AlertType} Value={Value:F1} (Threshold={Threshold:F1}) to {Count} recipient(s).",
                        sensor.Name, alert.AlertType, alert.Value, threshold, result.RecipientCount);
                }
                else
                {
                    logger.LogWarning(
                        "Failed to send alert email for Sensor={Sensor} Type={AlertType}: {Message}",
                        sensor.Name, alert.AlertType, result.Message);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Unexpected error while evaluating/sending threshold alert emails.");
        }
    }

    private void CloseAndDisposeSerialPort()
    {
        if (_serialPort != null)
        {
            if (_serialPort.IsOpen)
            {
                _serialPort.Close();
                logger.LogInformation("Closed existing port: {OldPort}", _currentPortName);
            }

            _serialPort.Dispose();
            _serialPort = null;
        }

        _currentPortName = null;
        _currentBaudRate = null;
        _currentDataBits = null;
        _currentParity = null;
        _currentStopBits = null;
        _serialBuffer = string.Empty;
        _lastTemperature = null;
        _lastHumidity = null;
    }

    private (double Temperature, double Humidity)? ParseSensorData(string rawData)
    {
        try
        {
            // 0. Framed serial protocol: *A<temp>#*B<humidity># (e.g. *A21.50#*B58.32#*A21.59#*B58.43#)
            if (rawData.Contains('*') || _serialBuffer.Length > 0)
            {
                _serialBuffer += rawData;

                // Guard against unbounded buffer growth if noise arrives without '#'
                if (_serialBuffer.Length > 1024)
                {
                    _serialBuffer = _serialBuffer[^256..];
                }

                var tempFrames = Regex.Matches(_serialBuffer, @"\*A\s*(-?\d+(?:\.\d+)?)\s*#", RegexOptions.IgnoreCase);
                var humFrames = Regex.Matches(_serialBuffer, @"\*B\s*(-?\d+(?:\.\d+)?)\s*#", RegexOptions.IgnoreCase);

                bool updated = false;

                if (tempFrames.Count > 0 &&
                    double.TryParse(tempFrames[^1].Groups[1].Value, NumberStyles.Float | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out double frameTemp))
                {
                    _lastTemperature = frameTemp;
                    updated = true;
                }

                if (humFrames.Count > 0 &&
                    double.TryParse(humFrames[^1].Groups[1].Value, NumberStyles.Float | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out double frameHum))
                {
                    _lastHumidity = frameHum;
                    updated = true;
                }

                // Keep only any incomplete trailing fragment after the last '#'
                int lastDelimiter = _serialBuffer.LastIndexOf('#');
                if (lastDelimiter >= 0)
                {
                    _serialBuffer = _serialBuffer[(lastDelimiter + 1)..];
                }

                if (updated && _lastTemperature.HasValue)
                {
                    return (_lastTemperature.Value, _lastHumidity ?? 0);
                }

                // Wait for the rest of a split '*' frame before falling back
                if (_serialBuffer.Contains('*'))
                {
                    return null;
                }
            }

            // Process the most recent non-empty line if multiple lines arrived in one buffer
            var lines = rawData.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            for (int i = lines.Length - 1; i >= 0; i--)
            {
                var line = lines[i];

                // 1. JSON format: {"temperature": 24.5, "humidity": 52.0} or {"temp": 24.5, "hum": 52.0}
                if (line.StartsWith('{') && line.EndsWith('}'))
                {
                    try
                    {
                        using var doc = JsonDocument.Parse(line);
                        var root = doc.RootElement;
                        double? temp = TryReadJsonDouble(root, "temperature", "temp", "Temperature", "Temp");
                        double? hum = TryReadJsonDouble(root, "humidity", "hum", "Humidity", "Hum");
                        if (temp.HasValue)
                        {
                            return (temp.Value, hum ?? 0);
                        }
                    }
                    catch
                    {
                        // Fall through to text parsing
                    }
                }

                // 2. Labeled format: "Temp: 25.5, Hum: 48.2", "Suhu: 25.5, Kelembapan: 48.2", or "T:25.5 H:48.2"
                var tempMatch = Regex.Match(line, @"(?:temp(?:erature)?|suhu|t)\s*[:=\s]\s*(-?\d+(?:\.\d+)?)", RegexOptions.IgnoreCase);
                var humMatch = Regex.Match(line, @"(?:hum(?:idity)?|kelembapan|kelembaban|rh|h)\s*[:=\s]\s*(-?\d+(?:\.\d+)?)", RegexOptions.IgnoreCase);
                if (tempMatch.Success &&
                    double.TryParse(tempMatch.Groups[1].Value, NumberStyles.Float | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out double labeledTemp))
                {
                    double labeledHum = 0;
                    if (humMatch.Success &&
                        double.TryParse(humMatch.Groups[1].Value, NumberStyles.Float | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out double parsedHum))
                    {
                        labeledHum = parsedHum;
                    }
                    return (labeledTemp, labeledHum);
                }

                // 3. CSV two-number format: "25.5,48.2" or "25.5;48.2"
                var parts = line.Split([',', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
                if (parts.Length >= 2 &&
                    double.TryParse(parts[0], NumberStyles.Float | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out double csvTemp) &&
                    double.TryParse(parts[1], NumberStyles.Float | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out double csvHum))
                {
                    return (csvTemp, csvHum);
                }

                // 4. Plain single temperature value (with optional unit like "25.5" or "25.5 C" or "25.5°C")
                var plainMatch = Regex.Match(line, @"^(-?\d+(?:\.\d+)?)(?:\s*(?:°?c|°?f))?$", RegexOptions.IgnoreCase);
                if (plainMatch.Success &&
                    double.TryParse(plainMatch.Groups[1].Value, NumberStyles.Float | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out double singleTemp))
                {
                    return (singleTemp, 0);
                }
            }
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error parsing sensor data: {Data}", rawData);
        }

        return null;
    }

    private static double? TryReadJsonDouble(JsonElement root, params string[] names)
    {
        foreach (var name in names)
        {
            if (root.TryGetProperty(name, out var prop) && prop.ValueKind == JsonValueKind.Number && prop.TryGetDouble(out double value))
            {
                return value;
            }
        }

        return null;
    }
}

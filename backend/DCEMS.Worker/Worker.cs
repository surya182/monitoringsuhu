using System.IO.Ports;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using DCEMS.Api.Hubs;
using Microsoft.AspNetCore.SignalR;

namespace DCEMS.Worker;

public class Worker(ILogger<Worker> logger, IHubContext<SensorHub> hubContext) : BackgroundService
{
    private SerialPort? _serialPort;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        logger.LogInformation("Worker started. Scanning for available COM ports...");

        var availablePorts = GetAvailablePorts();
        logger.LogInformation("Available COM ports: {Ports}", string.Join(", ", availablePorts));

        if (availablePorts.Any())
        {
            // In a production scenario, we'd fetch the active port from the database or configuration.
            // For this implementation, we'll try to open the first available port.
            _serialPort = new SerialPort
            {
                PortName = availablePorts.First(),
                BaudRate = 9600,
                DataBits = 8,
                Parity = Parity.None,
                StopBits = StopBits.One
            };

            try
            {
                _serialPort.Open();
                logger.LogInformation("Successfully opened port: {Port}", _serialPort.PortName);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Failed to open port: {Port}", _serialPort.PortName);
            }
        }
        else
        {
            logger.LogWarning("No COM ports detected. Worker will wait for port discovery.");
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            if (_serialPort != null && _serialPort.IsOpen)
            {
                try
                {
                    if (_serialPort.BytesToRead > 0)
                    {
                        string? data = _serialPort.ReadExisting();
                        if (!string.IsNullOrEmpty(data))
                        {
                            logger.LogInformation("Received data: {Data}", data);
                            
                            // Simulation: Extract a numeric value (e.g., "Temp: 25.5")
                            var numericValue = ParseTemperature(data);
                            if (numericValue.HasValue)
                            {
                                // Broadcast to all connected clients
                                await hubContext.Clients.All.SendAsync("ReceiveSensorData", new
                                {
                                    Timestamp = DateTime.UtcNow,
                                    Value = numericValue.Value,
                                    Message = $"Data received: {data}"
                                }, stoppingToken);
                            }
                        }
                    }
                }
                catch (Exception ex)
                {
                    logger.LogError(ex, "Error reading from serial port.");
                    _serialPort?.Close();
                    logger.LogWarning("Port closed due to error. Retrying in 5 seconds...");
                    await Task.Delay(5000, stoppingToken);
                    
                    var ports = GetAvailablePorts();
                    if (ports.Any())
                    {
                        _serialPort = new SerialPort { PortName = ports.First(), BaudRate = 9600, DataBits = 8, Parity = Parity.None, StopBits = StopBits.One };
                        _serialPort.Open();
                    }
                }
            }
            else
            {
                logger.LogDebug("Waiting for available serial port...");
            }

            await Task.Delay(1000, stoppingToken);
        }
    }

    private double? ParseTemperature(string data)
    {
        var match = System.Text.RegularExpressions.Regex.Match(data, @"\d+(\.\d+)?");
        if (match.Success && double.TryParse(match.Value, out double result))
        {
            return result;
        }
        return null;
    }

    private List<string> GetAvailablePorts()
    {
        var ports = new List<string>();
        string[] portNames = SerialPort.GetPortNames();
        foreach (var name in portNames)
        {
            if (name.StartsWith("COM", StringComparison.OrdinalIgnoreCase))
            {
                ports.Add(name);
            }
        }
        return ports;
    }
}
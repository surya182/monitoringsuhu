using Microsoft.Win32;

namespace DCEMS.Api.Services;

public class SerialPortRegistry
{
    private readonly object _lock = new();
    private string[] _workerPorts = [];
    private DateTime? _lastWorkerHeartbeatUtc;

    public void UpdateWorkerPorts(IEnumerable<string> ports)
    {
        var cleaned = ports
            .Where(p => !string.IsNullOrWhiteSpace(p))
            .Select(p => p.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();

        lock (_lock)
        {
            _workerPorts = cleaned;
            _lastWorkerHeartbeatUtc = DateTime.UtcNow;
        }
    }

    public bool IsWorkerConnected
    {
        get
        {
            lock (_lock)
            {
                return _lastWorkerHeartbeatUtc.HasValue &&
                       (DateTime.UtcNow - _lastWorkerHeartbeatUtc.Value) < TimeSpan.FromSeconds(30);
            }
        }
    }

    public IReadOnlyList<string> GetAvailablePorts()
    {
        var combined = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var port in DetectLocalOsPorts())
        {
            combined.Add(port);
        }

        lock (_lock)
        {
            foreach (var port in _workerPorts)
            {
                combined.Add(port);
            }
        }

        return combined
            .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
            .ToArray();
    }

    private static IEnumerable<string> DetectLocalOsPorts()
    {
        if (OperatingSystem.IsWindows())
        {
            var ports = new List<string>();
            try
            {
                using var key = Registry.LocalMachine.OpenSubKey(@"HARDWARE\DEVICEMAP\SERIALCOMM");
                if (key != null)
                {
                    foreach (var valueName in key.GetValueNames())
                    {
                        if (key.GetValue(valueName) is string portName && !string.IsNullOrWhiteSpace(portName))
                        {
                            ports.Add(portName.Trim());
                        }
                    }
                }
            }
            catch
            {
                // Ignore registry read failures on restricted environments
            }

            return ports;
        }

        if (OperatingSystem.IsLinux() || OperatingSystem.IsMacOS())
        {
            var ports = new List<string>();
            try
            {
                if (Directory.Exists("/dev"))
                {
                    var patterns = OperatingSystem.IsMacOS()
                        ? new[] { "cu.*", "tty.*" }
                        : new[] { "ttyUSB*", "ttyACM*", "ttyAMA*" };

                    foreach (var pattern in patterns)
                    {
                        ports.AddRange(Directory.GetFiles("/dev", pattern));
                    }
                }
            }
            catch
            {
                // Ignore filesystem enumeration errors
            }

            return ports;
        }

        return [];
    }
}

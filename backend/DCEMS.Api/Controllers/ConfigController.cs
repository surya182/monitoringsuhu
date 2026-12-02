using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using DCEMS.Api.Services;
using DCEMS.Shared;
using DCEMS.Shared.Entities;

namespace DCEMS.Api.Controllers;

public record SelectPortRequest(
    string PortName,
    string? DeviceName = null,
    int? BaudRate = null,
    int? DataBits = null,
    int? Parity = null,
    int? StopBits = null);

public record AvailablePortsResponse(
    IReadOnlyList<string> Ports,
    DeviceConfig? ActiveConfig,
    bool WorkerConnected);

[ApiController]
[Route("api/[controller]")]
public class ConfigController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly SerialPortRegistry _portRegistry;

    public ConfigController(ApplicationDbContext context, SerialPortRegistry portRegistry)
    {
        _context = context;
        _portRegistry = portRegistry;
    }

    // GET: api/config
    [HttpGet]
    public async Task<ActionResult<IEnumerable<DeviceConfig>>> GetConfigs()
    {
        return await _context.DeviceConfigs
            .OrderByDescending(c => c.IsActive)
            .ThenBy(c => c.Id)
            .ToListAsync();
    }

    // GET: api/config/ports
    [HttpGet("ports")]
    public async Task<ActionResult<AvailablePortsResponse>> GetAvailablePorts()
    {
        var activeConfig = await _context.DeviceConfigs
            .FirstOrDefaultAsync(c => c.IsActive);

        var ports = _portRegistry.GetAvailablePorts();
        return Ok(new AvailablePortsResponse(ports, activeConfig, _portRegistry.IsWorkerConnected));
    }

    // POST: api/config/select-port
    [HttpPost("select-port")]
    public async Task<ActionResult<DeviceConfig>> SelectActivePort(SelectPortRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PortName))
        {
            return BadRequest("PortName is required.");
        }

        var portName = request.PortName.Trim();
        var existingConfigs = await _context.DeviceConfigs.ToListAsync();

        foreach (var item in existingConfigs)
        {
            item.IsActive = false;
        }

        var target = existingConfigs.FirstOrDefault(
            c => string.Equals(c.PortName, portName, StringComparison.OrdinalIgnoreCase));

        if (target == null)
        {
            target = new DeviceConfig
            {
                DeviceName = string.IsNullOrWhiteSpace(request.DeviceName)
                    ? $"Data Center Sensor ({portName})"
                    : request.DeviceName.Trim(),
                PortName = portName,
                BaudRate = request.BaudRate is > 0 ? request.BaudRate.Value : 9600,
                DataBits = request.DataBits is 7 or 8 ? request.DataBits.Value : 8,
                Parity = request.Parity is >= 0 and <= 2 ? request.Parity.Value : 0,
                StopBits = request.StopBits is 1 or 2 ? request.StopBits.Value : 1,
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };
            _context.DeviceConfigs.Add(target);
        }
        else
        {
            target.PortName = portName;
            if (!string.IsNullOrWhiteSpace(request.DeviceName))
            {
                target.DeviceName = request.DeviceName.Trim();
            }
            if (request.BaudRate is > 0) target.BaudRate = request.BaudRate.Value;
            if (request.DataBits is 7 or 8) target.DataBits = request.DataBits.Value;
            if (request.Parity is >= 0 and <= 2) target.Parity = request.Parity.Value;
            if (request.StopBits is 1 or 2) target.StopBits = request.StopBits.Value;
            target.IsActive = true;
        }

        // Ensure a corresponding Sensor record exists so SensorReadings can always be saved for this port
        var normalizedPort = portName.ToLower();
        var matchingSensor = await _context.Sensors
            .FirstOrDefaultAsync(s => s.SerialPort.ToLower() == normalizedPort);

        if (matchingSensor == null)
        {
            _context.Sensors.Add(new Sensor
            {
                Id = Guid.NewGuid(),
                Name = target.DeviceName,
                SerialPort = target.PortName,
                BaudRate = target.BaudRate,
                Location = "DRC Server Room",
                TempThreshold = 27.0,
                HumidityThreshold = 60.0,
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            });
        }
        else
        {
            matchingSensor.BaudRate = target.BaudRate;
            matchingSensor.IsActive = true;
        }

        await _context.SaveChangesAsync();
        return Ok(target);
    }

    // POST: api/config
    [HttpPost]
    public async Task<ActionResult<DeviceConfig>> CreateConfig(DeviceConfig config)
    {
        NormalizeConfig(config);

        if (config.IsActive)
        {
            await DeactivateOtherConfigsAsync(null);
        }

        _context.DeviceConfigs.Add(config);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetConfigs), new { id = config.Id }, config);
    }

    // PUT: api/config/{id}
    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateConfig(int id, DeviceConfig config)
    {
        if (id != config.Id)
        {
            return BadRequest("ID mismatch");
        }

        NormalizeConfig(config);

        if (config.IsActive)
        {
            await DeactivateOtherConfigsAsync(id);
        }

        _context.Entry(config).State = EntityState.Modified;

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            if (!await DeviceConfigExistsAsync(id))
            {
                return NotFound();
            }
            else
            {
                throw;
            }
        }

        return NoContent();
    }

    private async Task DeactivateOtherConfigsAsync(int? exceptId)
    {
        var others = await _context.DeviceConfigs
            .Where(c => c.IsActive && (!exceptId.HasValue || c.Id != exceptId.Value))
            .ToListAsync();

        foreach (var item in others)
        {
            item.IsActive = false;
        }
    }

    private static void NormalizeConfig(DeviceConfig config)
    {
        config.PortName = config.PortName.Trim();
        config.DeviceName = config.DeviceName.Trim();
        if (config.BaudRate <= 0) config.BaudRate = 9600;
        if (config.DataBits is not (7 or 8)) config.DataBits = 8;
        if (config.Parity is < 0 or > 2) config.Parity = 0;
        if (config.StopBits is not (1 or 2)) config.StopBits = 1;
        config.CreatedAt = NormalizeToUtc(config.CreatedAt);
    }

    private Task<bool> DeviceConfigExistsAsync(int id)
    {
        return _context.DeviceConfigs.AnyAsync(e => e.Id == id);
    }

    private static DateTime NormalizeToUtc(DateTime value) => value.Kind switch
    {
        DateTimeKind.Utc => value,
        DateTimeKind.Local => value.ToUniversalTime(),
        _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
    };
}

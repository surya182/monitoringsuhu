using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using DCEMS.Shared.Entities;
using DCEMS.Shared;

namespace DCEMS.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SensorController(ApplicationDbContext dbContext) : ControllerBase
{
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
    public async Task<ActionResult<IEnumerable<SensorReading>>> GetSensorHistory(Guid id, [FromQuery] DateTime? start_time, [FromQuery] DateTime? end_time)
    {
        var query = dbContext.SensorReadings.Where(r => r.SensorId == id);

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

        var readings = await query.OrderBy(r => r.Timestamp).ToListAsync();
        return Ok(readings);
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

    private static DateTime NormalizeToUtc(DateTime value) => value.Kind switch
    {
        DateTimeKind.Utc => value,
        DateTimeKind.Local => value.ToUniversalTime(),
        _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
    };
}
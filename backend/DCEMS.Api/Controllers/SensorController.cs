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
        dbContext.Sensors.Add(sensor);
        await dbContext.SaveChangesAsync();
        return CreatedAtAction(nameof(GetSensors), new { id = sensor.Id }, sensor);
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<Sensor>> UpdateSensor(Guid id, Sensor sensor)
    {
        if (id != sensor.Id) return BadRequest("ID mismatch");
        
        dbContext.Sensors.Update(sensor);
        await dbContext.SaveChangesAsync();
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
            query = query.Where(r => r.Timestamp >= start_time.Value);
        }

        if (end_time.HasValue)
        {
            query = query.Where(r => r.Timestamp <= end_time.Value);
        }

        var readings = await query.OrderBy(r => r.Timestamp).ToListAsync();
        return Ok(readings);
    }

    [HttpGet("alerts")]
    public async Task<ActionResult<IEnumerable<AlertLog>>> GetAlerts([FromQuery] string? severity)
    {
        var query = dbContext.AlertLogs.AsQueryable();

        if (!string.IsNullOrEmpty(severity))
        {
            query = query.Where(a => a.Severity.Equals(severity, StringComparison.OrdinalIgnoreCase));
        }

        return Ok(await query.OrderByDescending(a => a.CreatedAt).ToListAsync());
    }
}
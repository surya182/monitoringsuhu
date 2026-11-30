using Microsoft.AspNetCore.SignalR;

namespace DCEMS.Api.Hubs;

public class SensorHub : Hub
{
    // Hub for broadcasting real-time sensor readings
    public async Task JoinSensorGroup(string sensorId)
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, sensorId);
    }

    public async Task LeaveSensorGroup(string sensorId)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, sensorId);
    }
}
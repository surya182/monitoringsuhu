using DCEMS.Api.Services;
using Microsoft.AspNetCore.SignalR;

namespace DCEMS.Api.Hubs;

public class SensorHub(SerialPortRegistry portRegistry) : Hub
{
    // Hub for broadcasting real-time sensor readings and worker status
    public async Task JoinSensorGroup(string sensorId)
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, sensorId);
    }

    public async Task LeaveSensorGroup(string sensorId)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, sensorId);
    }

    public async Task BroadcastSensorData(object data)
    {
        await Clients.All.SendAsync("ReceiveSensorData", data);
    }

    public async Task BroadcastAlert(object alert)
    {
        await Clients.All.SendAsync("ReceiveAlert", alert);
    }

    public async Task ReportAvailablePorts(string[] ports)
    {
        portRegistry.UpdateWorkerPorts(ports);
        await Clients.All.SendAsync("ReceiveAvailablePorts", portRegistry.GetAvailablePorts());
    }
}
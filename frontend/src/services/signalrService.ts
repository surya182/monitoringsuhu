import * as signalR from '@microsoft/signalr';

// Mengambil URL dari environment variable atau default ke localhost
const HUB_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

class SignalRService {
  private sensorConn: signalR.HubConnection | null = null;
  private alertConn: signalR.HubConnection | null = null;

  // Koneksi untuk Data Sensor (Real-time Dashboard)
  public async connectSensorHub(onDataReceived: (data: any) => void) {
    this.sensorConn = new signalR.HubConnectionBuilder()
      .withUrl(`${HUB_URL}/hubs/sensors`)
      .withAutomaticReconnect()
      .build();

    try {
      await this.sensorConn.start();
      console.log('SignalR: Connected to SensorHub');

      this.sensorConn.on('ReceiveSensorData', (data) => {
        onDataReceived(data);
      });
    } catch (err) {
      console.error('SignalR: Error connecting to SensorHub:', err);
    }
  }

  // Koneksi untuk Alert Logs (Real-time Alert)
  public async connectAlertHub(onAlertReceived: (alert: any) => void) {
    this.alertConn = new signalR.HubConnectionBuilder()
      .withUrl(`${HUB_URL}/hubs/alerts`)
      .withAutomaticReconnect()
      .build();

    try {
      await this.alertConn.start();
      console.log('SignalR: Connected to AlertHub');

      this.alertConn.on('ReceiveAlert', (alert) => {
        onAlertReceived(alert);
      });
    } catch (err) {
      console.error('SignalR: Error connecting to AlertHub:', err);
    }
  }

  public async disconnectAll() {
    if (this.sensorConn) await this.sensorConn.stop();
    if (this.alertConn) await this.alertConn.stop();
  }
}

export const signalrService = new SignalRService();

import * as signalR from '@microsoft/signalr';
import type { AlertLog, ReadingUpdate } from '../types';

const HUB_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5028';

type ReadingListener = (update: ReadingUpdate) => void;
type AlertListener = (alert: AlertLog) => void;
type StatusListener = (connected: boolean) => void;
type PortsListener = (ports: string[]) => void;

class SignalRService {
  private connection: signalR.HubConnection | null = null;
  private readingListeners = new Set<ReadingListener>();
  private alertListeners = new Set<AlertListener>();
  private statusListeners = new Set<StatusListener>();
  private portsListeners = new Set<PortsListener>();
  private connected = false;
  private startPromise: Promise<void> | null = null;

  public isConnected(): boolean {
    return this.connected;
  }

  private setConnected(value: boolean) {
    this.connected = value;
    this.statusListeners.forEach((cb) => cb(value));
  }

  public async connect(): Promise<void> {
    if (this.connection && this.connected) return;
    if (this.startPromise) return this.startPromise;

    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(`${HUB_BASE_URL}/sensorHub`)
      .withAutomaticReconnect([2000, 5000, 15000, 30000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    this.connection.on('ReceiveSensorData', (raw: Record<string, unknown>) => {
      const update: ReadingUpdate = {
        sensorId: String(raw.sensorId ?? raw.SensorId ?? ''),
        portName: raw.portName || raw.PortName ? String(raw.portName ?? raw.PortName) : undefined,
        deviceName:
          raw.deviceName || raw.DeviceName ? String(raw.deviceName ?? raw.DeviceName) : undefined,
        temperature: Number(
          raw.temperature ?? raw.temp ?? raw.Temperature ?? raw.value ?? raw.Value ?? 0
        ),
        humidity: Number(raw.humidity ?? raw.hum ?? raw.Humidity ?? 0),
        timestamp: String(raw.timestamp ?? raw.Timestamp ?? new Date().toISOString()),
      };
      this.readingListeners.forEach((cb) => cb(update));
    });

    this.connection.on('ReceiveAlert', (raw: Record<string, unknown>) => {
      const alert: AlertLog = {
        id: String(raw.id ?? raw.Id ?? crypto.randomUUID()),
        sensorId: String(raw.sensorId ?? raw.SensorId ?? ''),
        sensorName: String(raw.sensorName ?? raw.SensorName ?? 'Data Center Sensor'),
        alertType: String(raw.alertType ?? raw.AlertType ?? 'TEMPERATURE').toUpperCase() as AlertLog['alertType'],
        message: String(raw.message ?? raw.Message ?? 'Peringatan sensor diterima'),
        value: Number(raw.value ?? raw.Value ?? 0),
        severity: String(raw.severity ?? raw.Severity ?? 'WARNING').toUpperCase() as AlertLog['severity'],
        notificationSent: Boolean(raw.notificationSent ?? raw.NotificationSent ?? true),
        timestamp: String(
          raw.timestamp ?? raw.createdAt ?? raw.CreatedAt ?? new Date().toISOString()
        ),
      };
      this.alertListeners.forEach((cb) => cb(alert));
    });

    this.connection.on('ReceiveAvailablePorts', (ports: unknown) => {
      if (Array.isArray(ports)) {
        const list = ports.map((p) => String(p));
        this.portsListeners.forEach((cb) => cb(list));
      }
    });

    this.connection.onreconnecting(() => this.setConnected(false));
    this.connection.onreconnected(() => this.setConnected(true));
    this.connection.onclose(() => this.setConnected(false));

    this.startPromise = this.connection
      .start()
      .then(() => {
        this.setConnected(true);
      })
      .catch(() => {
        this.setConnected(false);
      })
      .finally(() => {
        this.startPromise = null;
      });

    return this.startPromise;
  }

  public subscribeReadings(listener: ReadingListener): () => void {
    this.readingListeners.add(listener);
    return () => {
      this.readingListeners.delete(listener);
    };
  }

  public subscribeAlerts(listener: AlertListener): () => void {
    this.alertListeners.add(listener);
    return () => {
      this.alertListeners.delete(listener);
    };
  }

  public subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.connected);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public subscribePorts(listener: PortsListener): () => void {
    this.portsListeners.add(listener);
    return () => {
      this.portsListeners.delete(listener);
    };
  }

  public async disconnect(): Promise<void> {
    if (this.connection) {
      await this.connection.stop().catch(() => undefined);
      this.connection = null;
      this.setConnected(false);
    }
  }
}

export const signalrService = new SignalRService();

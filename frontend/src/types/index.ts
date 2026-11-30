// types/index.ts
export interface Sensor {
  id: string;
  name: string;
  serialPort: string;
  baudRate: number;
  location: string;
  tempThreshold: number;
  humidityThreshold: number;
  isActive: boolean;
  createdAt?: string;
}

export interface Reading {
  timestamp: string;
  temperature: number;
  humidity: number;
}

export interface Alert {
  id: string;
  sensorId: string;
  alertType: 'TEMPERATURE' | 'HUMIDITY' | 'CONNECTION';
  value: number;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  notificationSent: boolean;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user?: {
    id: string;
    username: string;
    role: string;
  };
}

export interface LoginRequest {
  username: string;
  password: string;
}

// SignalR Payload Types
export interface ReadingUpdate {
  sensorId: string;
  temp: number;
  hum: number;
}

export interface AlertNotification {
  alertId: string;
  type: 'INFO' | 'WARNING' | 'CRITICAL';
  message: string;
}

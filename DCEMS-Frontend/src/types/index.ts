export type RoutePath = '/' | '/sensors' | '/alerts' | '/reports' | '/settings';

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
  currentTemp?: number;
  currentHumidity?: number;
  lastUpdated?: string;
}

export interface Reading {
  id?: number;
  sensorId?: string;
  timestamp: string;
  temperature: number;
  humidity: number;
}

export interface TelemetryPoint {
  timestamp: string;
  temp: number;
  hum: number;
}

export type AlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';
export type AlertType = 'TEMPERATURE' | 'HUMIDITY' | 'CONNECTION';

export interface AlertLog {
  id: string;
  sensorId: string;
  sensorName: string;
  alertType: AlertType;
  message: string;
  value: number;
  severity: AlertSeverity;
  notificationSent: boolean;
  timestamp: string;
}

export interface DeviceConfig {
  id?: number;
  deviceName: string;
  portName: string;
  baudRate: number;
  dataBits?: number;
  parity?: number; // 0 = None, 1 = Odd, 2 = Even
  stopBits?: number; // 1 = One, 2 = Two
  isActive: boolean;
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  user?: {
    id: string;
    username: string;
    role: string;
  };
}

export interface ReadingUpdate {
  sensorId: string;
  portName?: string;
  deviceName?: string;
  temperature: number;
  humidity: number;
  timestamp?: string;
}

export interface AvailablePortsResponse {
  ports: string[];
  activeConfig: DeviceConfig | null;
  workerConnected: boolean;
}

export interface EmailSettings {
  id: number;
  isEnabled: boolean;
  smtpHost: string;
  smtpPort: number;
  useSsl: boolean;
  useAuthentication: boolean;
  smtpUsername?: string | null;
  hasPassword: boolean;
  senderEmail: string;
  senderName: string;
  cooldownMinutes: number;
  notifyOnWarning: boolean;
  notifyOnCritical: boolean;
  updatedAt?: string;
}

export interface UpdateEmailSettingsPayload {
  isEnabled: boolean;
  smtpHost: string;
  smtpPort: number;
  useSsl: boolean;
  useAuthentication: boolean;
  smtpUsername?: string | null;
  smtpPassword?: string | null;
  clearPassword: boolean;
  senderEmail: string;
  senderName: string;
  cooldownMinutes: number;
  notifyOnWarning: boolean;
  notifyOnCritical: boolean;
}

export interface EmailRecipient {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  createdAt?: string;
}

export interface SendTestEmailPayload {
  testRecipient?: string;
  smtpHost?: string;
  smtpPort?: number;
  useSsl?: boolean;
  useAuthentication?: boolean;
  smtpUsername?: string | null;
  smtpPassword?: string | null;
  senderEmail?: string;
  senderName?: string;
}

export interface EmailSendResult {
  success: boolean;
  recipientCount: number;
  message: string;
}

export type ReportSnapshotMode = 'first' | 'target' | 'latest' | 'average';

export interface ReportSettings {
  id: number;
  documentNumber: string;
  effectiveDate: string;
  revision: string;
  pageLabel: string;
  formLabel: string;
  documentTitle: string;
  footerTagline: string;
  logoDataUrl: string | null;
  leftSignatoryTitle: string;
  leftSignatoryName: string;
  leftSignatorySignatureDataUrl: string | null;
  rightSignatoryTitle: string;
  rightSignatoryName: string;
  rightSignatorySignatureDataUrl: string | null;
  timezoneOffsetHours: number;
  updatedAt?: string;
}

export interface UpdateReportSettingsPayload {
  documentNumber: string;
  effectiveDate: string;
  revision: string;
  pageLabel: string;
  formLabel: string;
  documentTitle: string;
  footerTagline: string;
  logoDataUrl: string | null;
  clearLogo: boolean;
  leftSignatoryTitle: string;
  leftSignatoryName: string;
  leftSignatorySignatureDataUrl: string | null;
  clearLeftSignature: boolean;
  rightSignatoryTitle: string;
  rightSignatoryName: string;
  rightSignatorySignatureDataUrl: string | null;
  clearRightSignature: boolean;
  timezoneOffsetHours: number;
}

export interface MonthlyReportRow {
  no: number;
  day: number;
  dateIso: string;
  dateFormatted: string;
  timeFormatted: string;
  temperature: number | null;
  humidity: number | null;
  hasData: boolean;
  readingCount: number;
}

export interface MonthlyReportSummary {
  daysWithData: number;
  totalRawReadings: number;
  avgTemp: number | null;
  minTemp: number | null;
  maxTemp: number | null;
  avgHumidity: number | null;
  minHumidity: number | null;
  maxHumidity: number | null;
}

export interface MonthlyReportResponse {
  year: number;
  month: number;
  daysInMonth: number;
  sensorId: string | null;
  sensorName: string;
  sensorLocation: string;
  mode: ReportSnapshotMode;
  targetTime: string;
  timezoneOffsetHours: number;
  summary: MonthlyReportSummary;
  rows: MonthlyReportRow[];
}

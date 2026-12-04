export type RoutePath = '/' | '/sensor-data' | '/sensors' | '/alerts' | '/reports' | '/admin' | '/settings';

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

export type DailyReadingStatus = 'NORMAL' | 'WARNING' | 'CRITICAL';

export interface DailyReadingRow {
  id: number;
  timestampUtc: string;
  dateFormatted: string;
  timeFormatted: string;
  temperature: number;
  humidity: number;
  isTempAlert: boolean;
  isHumidityAlert: boolean;
  status: DailyReadingStatus;
  isLiveNew?: boolean;
}

export interface DailyChartPoint {
  timeFormatted: string;
  temp: number;
  hum: number;
}

export interface DailyReadingSummary {
  totalReadings: number;
  alertReadingsCount: number;
  latestTemp: number | null;
  latestHumidity: number | null;
  latestTimeFormatted: string | null;
  firstTimeFormatted: string | null;
  avgTemp: number | null;
  minTemp: number | null;
  maxTemp: number | null;
  avgHumidity: number | null;
  minHumidity: number | null;
  maxHumidity: number | null;
}

export interface DailySensorDataResponse {
  sensorId: string;
  sensorName: string;
  serialPort: string;
  location: string;
  tempThreshold: number | null;
  humidityThreshold: number | null;
  date: string;
  dateFormatted: string;
  isToday: boolean;
  timezoneOffsetHours: number;
  summary: DailyReadingSummary;
  chartPoints: DailyChartPoint[];
  page: number;
  pageSize: number;
  totalFilteredCount: number;
  totalPages: number;
  items: DailyReadingRow[];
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

export type AdminDayStatus = 'OK' | 'MISSING' | 'OUT_OF_THRESHOLD';

export interface AdminThresholdBounds {
  minTemp: number;
  maxTemp: number;
  minHumidity: number;
  maxHumidity: number;
}

export interface AdminSuggestedRange {
  tempMin: number;
  tempMax: number;
  humidityMin: number;
  humidityMax: number;
  basedOnExistingData: boolean;
}

export interface AdminAuditSummary {
  totalDays: number;
  daysWithData: number;
  missingDaysCount: number;
  totalReadings: number;
  outOfThresholdReadingsCount: number;
  daysWithOutOfThresholdCount: number;
  outOfRangeTempCount: number;
  outOfRangeHumidityCount: number;
}

export interface AdminDailyAuditRow {
  dateIso: string;
  dateFormatted: string;
  status: AdminDayStatus;
  readingCount: number;
  outOfThresholdCount: number;
  firstReadingId: number | null;
  firstTimeFormatted: string;
  firstTemperature: number | null;
  firstHumidity: number | null;
  firstTempOutOfRange: boolean;
  firstHumidityOutOfRange: boolean;
  minTemp: number | null;
  maxTemp: number | null;
  minHumidity: number | null;
  maxHumidity: number | null;
}

export interface AdminAnomalyRow {
  id: number;
  dateIso: string;
  dateFormatted: string;
  timeFormatted: string;
  temperature: number;
  humidity: number;
  tempOutOfRange: boolean;
  humidityOutOfRange: boolean;
  reason: string;
}

export interface AdminDataAuditResponse {
  sensorId: string | null;
  sensorName: string;
  serialPort: string;
  sensorLocation: string;
  sensorTempThreshold: number | null;
  sensorHumidityThreshold: number | null;
  startDate: string;
  endDate: string;
  timezoneOffsetHours: number;
  thresholds: AdminThresholdBounds;
  suggestedRange: AdminSuggestedRange;
  summary: AdminAuditSummary;
  missingDates: string[];
  dailyBreakdown: AdminDailyAuditRow[];
  anomalies: AdminAnomalyRow[];
  totalAnomaliesCount: number;
}

export interface CloneDayDataPayload {
  sensorId: string;
  sourceDate: string;
  targetDate: string;
  dryRun: boolean;
}

export interface CloneDaySampleRow {
  sourceDateFormatted: string;
  sourceTimeFormatted: string;
  targetDateFormatted: string;
  targetTimeFormatted: string;
  temperature: number;
  humidity: number;
}

export interface CloneDayDataResponse {
  dryRun: boolean;
  sourceDate: string;
  sourceDateFormatted: string;
  targetDate: string;
  targetDateFormatted: string;
  readingsCount: number;
  firstTimeFormatted: string;
  lastTimeFormatted: string;
  firstTemperature: number;
  firstHumidity: number;
  minTemp: number;
  maxTemp: number;
  avgTemp: number;
  minHumidity: number;
  maxHumidity: number;
  avgHumidity: number;
  sampleRows: CloneDaySampleRow[];
}

export interface RepairThresholdDataPayload {
  sensorId: string;
  startDate: string;
  endDate: string;
  minTemp: number;
  maxTemp: number;
  minHumidity: number;
  maxHumidity: number;
  targetMinTemp: number;
  targetMaxTemp: number;
  targetMinHumidity: number;
  targetMaxHumidity: number;
  maxTempStep: number;
  maxHumidityStep: number;
  repairTemperature: boolean;
  repairHumidity: boolean;
  cleanRelatedAlerts: boolean;
  seed?: number;
  dryRun: boolean;
}

export interface RepairPreviewChange {
  id: number;
  dateIso: string;
  dateFormatted: string;
  timeFormatted: string;
  oldTemperature: number;
  newTemperature: number;
  oldHumidity: number;
  newHumidity: number;
  tempChanged: boolean;
  humidityChanged: boolean;
}

export interface RepairThresholdDataResponse {
  dryRun: boolean;
  seedUsed: number;
  totalReadingsScanned: number;
  readingsRepaired: number;
  tempRepairedCount: number;
  humidityRepairedCount: number;
  alertsCleanedCount: number;
  previewChanges: RepairPreviewChange[];
}

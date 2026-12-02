import api from './api';
import type { AlertLog, AlertSeverity, AlertType } from '../types';
import type { ServiceResult } from './sensorService';

interface BackendAlertDto {
  id: string;
  sensorId: string;
  sensorName?: string;
  sensor?: { name?: string };
  alertType: string;
  message?: string;
  value: number;
  severity?: string;
  notificationSent: boolean;
  createdAt?: string;
  timestamp?: string;
}

const DEMO_ALERTS: AlertLog[] = [
  {
    id: 'alert-001',
    sensorId: 'a1b2c3d4-0002-4000-8000-000000000002',
    sensorName: 'Rack Core B2 — Hot Aisle',
    alertType: 'TEMPERATURE',
    message: 'Suhu mendekati ambang batas maksimum (30.0°C)',
    value: 29.4,
    severity: 'WARNING',
    notificationSent: true,
    timestamp: new Date(Date.now() - 1000 * 60 * 7).toISOString(),
  },
  {
    id: 'alert-002',
    sensorId: 'a1b2c3d4-0002-4000-8000-000000000002',
    sensorName: 'Rack Core B2 — Hot Aisle',
    alertType: 'TEMPERATURE',
    message: 'Lonjakan suhu kritis terdeteksi melebihi threshold 30.0°C',
    value: 31.8,
    severity: 'CRITICAL',
    notificationSent: true,
    timestamp: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
  },
  {
    id: 'alert-003',
    sensorId: 'a1b2c3d4-0003-4000-8000-000000000003',
    sensorName: 'UPS & Battery Vault',
    alertType: 'HUMIDITY',
    message: 'Kelembapan ruangan meningkat di atas batas ideal 55% RH',
    value: 58.2,
    severity: 'WARNING',
    notificationSent: true,
    timestamp: new Date(Date.now() - 1000 * 60 * 115).toISOString(),
  },
  {
    id: 'alert-004',
    sensorId: 'a1b2c3d4-0004-4000-8000-000000000004',
    sensorName: 'Network Distribution NOC',
    alertType: 'CONNECTION',
    message: 'Sensor serial COM4 tidak merespons heartbeat selama 60 detik',
    value: 0,
    severity: 'CRITICAL',
    notificationSent: true,
    timestamp: new Date(Date.now() - 1000 * 60 * 210).toISOString(),
  },
  {
    id: 'alert-005',
    sensorId: 'a1b2c3d4-0001-4000-8000-000000000001',
    sensorName: 'Rack Core A1 — Cold Aisle',
    alertType: 'TEMPERATURE',
    message: 'Kalibrasi harian selesai — pembacaan stabil dalam rentang normal',
    value: 22.1,
    severity: 'INFO',
    notificationSent: false,
    timestamp: new Date(Date.now() - 1000 * 60 * 360).toISOString(),
  },
];

function normalizeAlert(item: BackendAlertDto): AlertLog {
  const severity = (item.severity?.toUpperCase() || 'WARNING') as AlertSeverity;
  const alertType = (item.alertType?.toUpperCase() || 'TEMPERATURE') as AlertType;
  const unit = alertType === 'TEMPERATURE' ? '°C' : alertType === 'HUMIDITY' ? '% RH' : '';

  return {
    id: item.id,
    sensorId: item.sensorId,
    sensorName: item.sensorName || item.sensor?.name || `Sensor ${item.sensorId.slice(0, 6)}`,
    alertType,
    message:
      item.message ||
      `Anomali ${alertType.toLowerCase()} terdeteksi dengan nilai ${item.value}${unit}`,
    value: item.value,
    severity,
    notificationSent: Boolean(item.notificationSent),
    timestamp: item.timestamp || item.createdAt || new Date().toISOString(),
  };
}

export const alertService = {
  getAlertLogs: async (severity?: string): Promise<ServiceResult<AlertLog[]>> => {
    try {
      const query = severity ? `?severity=${encodeURIComponent(severity)}` : '';
      const raw = await api.get<BackendAlertDto[]>(`/sensor/alerts${query}`);
      return {
        data: raw.map(normalizeAlert),
        isDemo: false,
      };
    } catch {
      const filtered = severity
        ? DEMO_ALERTS.filter((a) => a.severity === severity.toUpperCase())
        : DEMO_ALERTS;
      return { data: filtered, isDemo: true };
    }
  },
};

import api from './api';
import type { Reading, Sensor } from '../types';

export const DEMO_SENSORS: Sensor[] = [
  {
    id: 'a1b2c3d4-0001-4000-8000-000000000001',
    name: 'Data Center Environmental Sensor',
    serialPort: 'COM1',
    baudRate: 9600,
    location: 'DRC Server Room • Main Hall',
    tempThreshold: 27,
    humidityThreshold: 60,
    isActive: true,
    currentTemp: 22.8,
    currentHumidity: 47.2,
    createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
  },
];

export interface ServiceResult<T> {
  data: T;
  isDemo: boolean;
}

export const sensorService = {
  getSensors: async (): Promise<ServiceResult<Sensor[]>> => {
    try {
      const data = await api.get<Sensor[]>('/sensor');
      return {
        data: data.map((s) => ({
          ...s,
          location: s.location || 'Unassigned Zone',
          tempThreshold: s.tempThreshold ?? 30,
          humidityThreshold: s.humidityThreshold ?? 65,
        })),
        isDemo: false,
      };
    } catch {
      return { data: DEMO_SENSORS, isDemo: true };
    }
  },

  createSensor: async (
    sensorData: Omit<Sensor, 'id' | 'createdAt'>
  ): Promise<ServiceResult<Sensor>> => {
    try {
      const created = await api.post<Sensor>('/sensor', sensorData);
      return { data: created, isDemo: false };
    } catch {
      return {
        data: {
          ...sensorData,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          currentTemp: 23.5,
          currentHumidity: 48.0,
        },
        isDemo: true,
      };
    }
  },

  updateSensor: async (
    id: string,
    sensorData: Omit<Sensor, 'id' | 'createdAt'>
  ): Promise<ServiceResult<Sensor>> => {
    try {
      const updated = await api.put<Sensor>(`/sensor/${id}`, {
        id,
        ...sensorData,
      });
      return { data: updated, isDemo: false };
    } catch {
      return {
        data: { id, ...sensorData },
        isDemo: true,
      };
    }
  },

  deleteSensor: async (id: string): Promise<{ isDemo: boolean }> => {
    try {
      await api.delete(`/sensor/${id}`);
      return { isDemo: false };
    } catch {
      return { isDemo: true };
    }
  },

  getSensorHistory: async (
    id: string,
    startTime?: string,
    endTime?: string
  ): Promise<Reading[]> => {
    let url = `/sensor/${id}/history`;
    if (startTime && endTime) {
      url += `?start_time=${encodeURIComponent(startTime)}&end_time=${encodeURIComponent(endTime)}`;
    }
    return api.get<Reading[]>(url);
  },
};

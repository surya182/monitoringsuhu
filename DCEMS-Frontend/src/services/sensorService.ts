import api from './api';
import type { DailySensorDataResponse, Reading, Sensor } from '../types';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5028/api';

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
    options?: {
      startTime?: string;
      endTime?: string;
      limit?: number;
      sort?: 'asc' | 'desc';
    }
  ): Promise<Reading[]> => {
    const params = new URLSearchParams();
    if (options?.startTime) params.set('start_time', options.startTime);
    if (options?.endTime) params.set('end_time', options.endTime);
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.sort) params.set('sort', options.sort);
    const qs = params.toString();
    return api.get<Reading[]>(`/sensor/${id}/history${qs ? `?${qs}` : ''}`, 10000);
  },

  getDailyReadings: async (
    sensorId: string,
    query: {
      date?: string;
      page?: number;
      pageSize?: number;
      sort?: 'asc' | 'desc';
      startTime?: string;
      endTime?: string;
      status?: 'all' | 'normal' | 'alert';
      includeChart?: boolean;
    } = {}
  ): Promise<DailySensorDataResponse> => {
    const params = new URLSearchParams();
    if (query.date) params.set('date', query.date);
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    if (query.sort) params.set('sort', query.sort);
    if (query.startTime) params.set('startTime', query.startTime);
    if (query.endTime) params.set('endTime', query.endTime);
    if (query.status) params.set('status', query.status);
    if (query.includeChart !== undefined) {
      params.set('includeChart', String(query.includeChart));
    }

    return api.get<DailySensorDataResponse>(
      `/sensor/${sensorId}/daily?${params.toString()}`,
      15000
    );
  },

  getDailyCsvUrl: (
    sensorId: string,
    query: {
      date?: string;
      startTime?: string;
      endTime?: string;
      status?: 'all' | 'normal' | 'alert';
    } = {}
  ): string => {
    const params = new URLSearchParams();
    if (query.date) params.set('date', query.date);
    if (query.startTime) params.set('startTime', query.startTime);
    if (query.endTime) params.set('endTime', query.endTime);
    if (query.status) params.set('status', query.status);
    return `${API_BASE_URL}/sensor/${sensorId}/daily/csv?${params.toString()}`;
  },
};

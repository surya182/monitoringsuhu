import api from './api';
import type {
  AdminDataAuditResponse,
  CloneDayDataPayload,
  CloneDayDataResponse,
  RepairThresholdDataPayload,
  RepairThresholdDataResponse,
} from '../types';

export interface AdminAuditQuery {
  sensorId?: string;
  startDate: string;
  endDate: string;
  minTemp?: number;
  maxTemp?: number;
  minHumidity?: number;
  maxHumidity?: number;
}

export const adminDataService = {
  getAudit: async (query: AdminAuditQuery): Promise<AdminDataAuditResponse> => {
    const params = new URLSearchParams({
      startDate: query.startDate,
      endDate: query.endDate,
    });

    if (query.sensorId) params.set('sensorId', query.sensorId);
    if (query.minTemp !== undefined && !Number.isNaN(query.minTemp)) {
      params.set('minTemp', String(query.minTemp));
    }
    if (query.maxTemp !== undefined && !Number.isNaN(query.maxTemp)) {
      params.set('maxTemp', String(query.maxTemp));
    }
    if (query.minHumidity !== undefined && !Number.isNaN(query.minHumidity)) {
      params.set('minHumidity', String(query.minHumidity));
    }
    if (query.maxHumidity !== undefined && !Number.isNaN(query.maxHumidity)) {
      params.set('maxHumidity', String(query.maxHumidity));
    }

    return api.get<AdminDataAuditResponse>(`/admin/data/audit?${params.toString()}`, 15000);
  },

  cloneDay: async (payload: CloneDayDataPayload): Promise<CloneDayDataResponse> => {
    return api.post<CloneDayDataResponse>('/admin/data/clone-day', payload, 60000);
  },

  repairThreshold: async (
    payload: RepairThresholdDataPayload
  ): Promise<RepairThresholdDataResponse> => {
    return api.post<RepairThresholdDataResponse>(
      '/admin/data/repair-threshold',
      payload,
      30000
    );
  },

  updateSingleReading: async (
    id: number,
    temperature: number,
    humidity: number
  ): Promise<{ id: number; sensorId: string; temperature: number; humidity: number; timestamp: string }> => {
    return api.put(`/admin/data/readings/${id}`, { temperature, humidity }, 10000);
  },
};

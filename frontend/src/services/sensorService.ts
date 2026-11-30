import api from './api';
import { Sensor, Alert } from '../types';

export const sensorService = {
  /**
   * Mengambil semua sensor yang terdaftar
   */
  getSensors: async (): Promise<Sensor[]> => {
    const response = await api.get('/sensors');
    return response.data;
  },

  /**
   * Mendaftarkan sensor baru
   */
  createSensor: async (sensorData: Omit<Sensor, 'id' | 'createdAt'>): Promise<Sensor> => {
    const response = await api.post('/sensors', sensorData);
    return response.data;
  },

  /**
   * Memperbarui konfigurasi sensor
   */
  updateSensor: async (id: string, sensorData: Omit<Sensor, 'id' | 'createdAt'>): Promise<Sensor> => {
    const response = await api.put(`/sensors/${id}`, sensorData);
    return response.data;
  },

  /**
   * Menghapus sensor
   */
  deleteSensor: async (id: string): Promise<void> => {
    await api.delete(`/sensors/${id}`);
  },

  /**
   * Mengambil riwayat data sensor tertentu
   */
  getSensorHistory: async (id: string, startTime?: string, endTime?: string): Promise<Reading[]> => {
    let url = `/sensors/${id}/history`;
    if (startTime && endTime) {
      url += `?start_time=${startTime}&end_time=${endTime}`;
    }
    const response = await api.get(url);
    return response.data;
  },

  /**
   * Mengambil daftar alert terbaru
   */
  getAlerts: async (severity?: string): Promise<Alert[]> => {
    let url = '/alerts';
    if (severity) {
      url += `?severity=${severity}`;
    }
    const response = await api.get(url);
    return response.data;
  },
};

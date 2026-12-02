import api from './api';
import type { AvailablePortsResponse, DeviceConfig } from '../types';
import type { ServiceResult } from './sensorService';

const DEMO_CONFIGS: DeviceConfig[] = [
  {
    id: 1,
    deviceName: 'Data Center Primary Sensor',
    portName: 'COM1',
    baudRate: 9600,
    dataBits: 8,
    parity: 0,
    stopBits: 1,
    isActive: true,
    createdAt: new Date(Date.now() - 86400000 * 30).toISOString(),
  },
];

export const ConfigService = {
  getConfigs: async (): Promise<ServiceResult<DeviceConfig[]>> => {
    try {
      const data = await api.get<DeviceConfig[]>('/config');
      return {
        data: data.map((c) => ({
          dataBits: 8,
          parity: 0,
          stopBits: 1,
          ...c,
          deviceName: c.deviceName || `Data Center Sensor (${c.portName})`,
        })),
        isDemo: false,
      };
    } catch {
      return { data: DEMO_CONFIGS, isDemo: true };
    }
  },

  getAvailablePorts: async (): Promise<ServiceResult<AvailablePortsResponse>> => {
    try {
      const data = await api.get<AvailablePortsResponse>('/config/ports');
      return {
        data: {
          ports: Array.isArray(data.ports) ? data.ports : [],
          activeConfig: data.activeConfig
            ? {
                dataBits: 8,
                parity: 0,
                stopBits: 1,
                ...data.activeConfig,
              }
            : null,
          workerConnected: Boolean(data.workerConnected),
        },
        isDemo: false,
      };
    } catch {
      return {
        data: {
          ports: [],
          activeConfig: DEMO_CONFIGS[0],
          workerConnected: false,
        },
        isDemo: true,
      };
    }
  },

  selectActivePort: async (
    portName: string,
    options?: Partial<Pick<DeviceConfig, 'deviceName' | 'baudRate' | 'dataBits' | 'parity' | 'stopBits'>>
  ): Promise<ServiceResult<DeviceConfig>> => {
    try {
      const activated = await api.post<DeviceConfig>('/config/select-port', {
        portName,
        ...options,
      });
      return { data: activated, isDemo: false };
    } catch {
      return {
        data: {
          id: 1,
          deviceName: options?.deviceName || `Data Center Sensor (${portName})`,
          portName,
          baudRate: options?.baudRate ?? 9600,
          dataBits: options?.dataBits ?? 8,
          parity: options?.parity ?? 0,
          stopBits: options?.stopBits ?? 1,
          isActive: true,
          createdAt: new Date().toISOString(),
        },
        isDemo: true,
      };
    }
  },

  saveConfig: async (config: DeviceConfig): Promise<ServiceResult<DeviceConfig>> => {
    try {
      if (config.id) {
        await api.put<void>(`/config/${config.id}`, config);
        return { data: config, isDemo: false };
      }
      const created = await api.post<DeviceConfig>('/config', config);
      return { data: created, isDemo: false };
    } catch {
      return {
        data: {
          ...config,
          id: config.id ?? Math.floor(Date.now() % 100000),
          createdAt: config.createdAt ?? new Date().toISOString(),
        },
        isDemo: true,
      };
    }
  },
};

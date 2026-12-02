import api, { ApiError } from './api';
import type {
  EmailRecipient,
  EmailSendResult,
  EmailSettings,
  SendTestEmailPayload,
  UpdateEmailSettingsPayload,
} from '../types';
import type { ServiceResult } from './sensorService';

const DEFAULT_EMAIL_SETTINGS: EmailSettings = {
  id: 0,
  isEnabled: false,
  smtpHost: '',
  smtpPort: 25,
  useSsl: false,
  useAuthentication: false,
  smtpUsername: '',
  hasPassword: false,
  senderEmail: '',
  senderName: 'DCEMS Monitoring System',
  cooldownMinutes: 15,
  notifyOnWarning: true,
  notifyOnCritical: true,
};

export const emailService = {
  getSettings: async (): Promise<ServiceResult<EmailSettings>> => {
    try {
      const data = await api.get<EmailSettings>('/email/settings');
      return {
        data: {
          ...DEFAULT_EMAIL_SETTINGS,
          ...data,
        },
        isDemo: false,
      };
    } catch {
      return { data: DEFAULT_EMAIL_SETTINGS, isDemo: true };
    }
  },

  saveSettings: async (
    payload: UpdateEmailSettingsPayload
  ): Promise<EmailSettings> => {
    return api.put<EmailSettings>('/email/settings', payload);
  },

  sendTestEmail: async (
    payload: SendTestEmailPayload
  ): Promise<EmailSendResult> => {
    try {
      return await api.post<EmailSendResult>('/email/test', payload, 20000);
    } catch (err) {
      if (err instanceof ApiError) {
        return {
          success: false,
          recipientCount: 0,
          message: err.message,
        };
      }
      return {
        success: false,
        recipientCount: 0,
        message: 'Tidak dapat terhubung ke backend DCEMS untuk mengirim email uji.',
      };
    }
  },

  getRecipients: async (): Promise<ServiceResult<EmailRecipient[]>> => {
    try {
      const data = await api.get<EmailRecipient[]>('/email/recipients');
      return { data, isDemo: false };
    } catch {
      return { data: [], isDemo: true };
    }
  },

  addRecipient: async (payload: {
    name: string;
    email: string;
    isActive?: boolean;
  }): Promise<EmailRecipient> => {
    return api.post<EmailRecipient>('/email/recipients', {
      name: payload.name,
      email: payload.email,
      isActive: payload.isActive ?? true,
    });
  },

  updateRecipient: async (
    id: string,
    payload: { name: string; email: string; isActive: boolean }
  ): Promise<EmailRecipient> => {
    return api.put<EmailRecipient>(`/email/recipients/${id}`, payload);
  },

  deleteRecipient: async (id: string): Promise<void> => {
    return api.delete(`/email/recipients/${id}`);
  },
};

import api from './api';
import type { ServiceResult } from './sensorService';
import type {
  MonthlyReportResponse,
  MonthlyReportRow,
  ReportSettings,
  ReportSnapshotMode,
  UpdateReportSettingsPayload,
} from '../types';

const STORAGE_KEY = 'dcems_report_settings_v1';

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const DEFAULT_REPORT_SETTINGS: ReportSettings = {
  id: 0,
  documentNumber: 'TAS/STI/FK/05/03',
  effectiveDate: '09-05-2022',
  revision: '6',
  pageLabel: '1 dari 1',
  formLabel: 'FORMULIR KERJA',
  documentTitle: 'MONITORING SUHU RUANGAN SERVER',
  footerTagline: 'Andal Melayani',
  logoDataUrl: null,
  leftSignatoryTitle: 'Junior System Administrator,',
  leftSignatoryName: 'I GST. NGR. SURYA ADIPUTRA',
  leftSignatorySignatureDataUrl: null,
  rightSignatoryTitle: 'Data Center Infrastructure Sub Dept. Head,',
  rightSignatoryName: 'BAGUS NUGROHO SAPUTRO',
  rightSignatorySignatureDataUrl: null,
  timezoneOffsetHours: 8,
};

function readLocalSettings(): ReportSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_REPORT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ReportSettings>;
    return {
      ...DEFAULT_REPORT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_REPORT_SETTINGS };
  }
}

function writeLocalSettings(settings: ReportSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatReportDate(year: number, month: number, day: number): string {
  const dd = String(day).padStart(2, '0');
  const mmm = SHORT_MONTHS[month - 1] ?? 'Jan';
  const yy = String(year).slice(-2);
  return `${dd}-${mmm}-${yy}`;
}

export function generateSampleMonthlyReport(
  year: number,
  month: number,
  sensorName = 'Data Center Environmental Sensor',
  sensorLocation = 'DRC Server Room',
  mode: ReportSnapshotMode = 'first',
  targetTime = '09:00'
): MonthlyReportResponse {
  const daysInMonth = new Date(year, month, 0).getDate();
  const sampleTemps = [
    18.0, 17.7, 17.7, 17.9, 17.7, 17.8, 17.9, 17.7, 17.6, 17.7,
    18.8, 18.0, 16.5, 16.4, 20.9, 18.0, 20.3, 20.3, 20.2, 20.1,
    20.2, 20.2, 20.5, 18.5, 18.2, 18.1, 18.0, 18.8, 17.8, 17.7,
    17.9,
  ];
  const sampleHums = [
    57.5, 59.4, 50.3, 59.8, 50.0, 59.0, 58.6, 57.3, 59.5, 57.5,
    56.2, 55.1, 54.3, 56.8, 56.1, 54.7, 55.8, 56.0, 56.2, 56.3,
    56.3, 56.3, 55.8, 47.5, 50.2, 50.6, 50.7, 50.5, 50.0, 50.2,
    51.1,
  ];
  const sampleSeconds = [
    2, 6, 0, 4, 4, 4, 5, 4, 2, 4,
    2, 3, 0, 3, 0, 0, 0, 2, 6, 12,
    6, 5, 4, 4, 5, 6, 4, 4, 5, 6,
    3,
  ];

  const rows: MonthlyReportRow[] = [];
  const temps: number[] = [];
  const hums: number[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const idx = (day - 1) % sampleTemps.length;
    const temp = sampleTemps[idx];
    const hum = sampleHums[idx];
    const sec = String(sampleSeconds[idx]).padStart(2, '0');

    let timeFormatted = `00:00:${sec}`;
    if (mode === 'average') {
      timeFormatted = 'Rata-rata';
    } else if (mode === 'target') {
      timeFormatted = `${targetTime}:${sec}`;
    } else if (mode === 'latest') {
      timeFormatted = `23:59:${sec}`;
    } else if (day === 2) {
      timeFormatted = '11:14:06';
    }

    temps.push(temp);
    hums.push(hum);

    rows.push({
      no: day,
      day,
      dateIso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      dateFormatted: formatReportDate(year, month, day),
      timeFormatted,
      temperature: temp,
      humidity: hum,
      hasData: true,
      readingCount: 144,
    });
  }

  const avg = (arr: number[]) =>
    Number((arr.reduce((sum, n) => sum + n, 0) / arr.length).toFixed(2));

  return {
    year,
    month,
    daysInMonth,
    sensorId: null,
    sensorName,
    sensorLocation,
    mode,
    targetTime,
    timezoneOffsetHours: 8,
    summary: {
      daysWithData: rows.length,
      totalRawReadings: rows.length * 144,
      avgTemp: avg(temps),
      minTemp: Math.min(...temps),
      maxTemp: Math.max(...temps),
      avgHumidity: avg(hums),
      minHumidity: Math.min(...hums),
      maxHumidity: Math.max(...hums),
    },
    rows,
  };
}

export interface MonthlyReportQuery {
  year: number;
  month: number;
  sensorId?: string;
  mode?: ReportSnapshotMode;
  targetHour?: number;
  targetMinute?: number;
  includeEmptyDays?: boolean;
}

export const reportService = {
  getSettings: async (): Promise<ServiceResult<ReportSettings>> => {
    try {
      const data = await api.get<ReportSettings>('/report/settings');
      const merged: ReportSettings = {
        ...DEFAULT_REPORT_SETTINGS,
        ...data,
      };
      writeLocalSettings(merged);
      return { data: merged, isDemo: false };
    } catch {
      return { data: readLocalSettings(), isDemo: true };
    }
  },

  saveSettings: async (
    payload: UpdateReportSettingsPayload
  ): Promise<ServiceResult<ReportSettings>> => {
    try {
      const saved = await api.put<ReportSettings>('/report/settings', payload);
      const merged: ReportSettings = {
        ...DEFAULT_REPORT_SETTINGS,
        ...saved,
      };
      writeLocalSettings(merged);
      return { data: merged, isDemo: false };
    } catch {
      const current = readLocalSettings();
      const localSaved: ReportSettings = {
        ...current,
        documentNumber: payload.documentNumber.trim() || DEFAULT_REPORT_SETTINGS.documentNumber,
        effectiveDate: payload.effectiveDate.trim() || DEFAULT_REPORT_SETTINGS.effectiveDate,
        revision: payload.revision.trim() || DEFAULT_REPORT_SETTINGS.revision,
        pageLabel: payload.pageLabel.trim() || DEFAULT_REPORT_SETTINGS.pageLabel,
        formLabel: payload.formLabel.trim() || DEFAULT_REPORT_SETTINGS.formLabel,
        documentTitle: payload.documentTitle.trim() || DEFAULT_REPORT_SETTINGS.documentTitle,
        footerTagline: payload.footerTagline.trim(),
        logoDataUrl: payload.clearLogo
          ? null
          : payload.logoDataUrl ?? current.logoDataUrl,
        leftSignatoryTitle:
          payload.leftSignatoryTitle.trim() || DEFAULT_REPORT_SETTINGS.leftSignatoryTitle,
        leftSignatoryName:
          payload.leftSignatoryName.trim() || DEFAULT_REPORT_SETTINGS.leftSignatoryName,
        leftSignatorySignatureDataUrl: payload.clearLeftSignature
          ? null
          : payload.leftSignatorySignatureDataUrl ?? current.leftSignatorySignatureDataUrl,
        rightSignatoryTitle:
          payload.rightSignatoryTitle.trim() || DEFAULT_REPORT_SETTINGS.rightSignatoryTitle,
        rightSignatoryName:
          payload.rightSignatoryName.trim() || DEFAULT_REPORT_SETTINGS.rightSignatoryName,
        rightSignatorySignatureDataUrl: payload.clearRightSignature
          ? null
          : payload.rightSignatorySignatureDataUrl ?? current.rightSignatorySignatureDataUrl,
        timezoneOffsetHours: payload.timezoneOffsetHours,
        updatedAt: new Date().toISOString(),
      };
      writeLocalSettings(localSaved);
      return { data: localSaved, isDemo: true };
    }
  },

  getMonthlyReport: async (
    query: MonthlyReportQuery
  ): Promise<ServiceResult<MonthlyReportResponse>> => {
    const params = new URLSearchParams({
      year: String(query.year),
      month: String(query.month),
      mode: query.mode ?? 'first',
      targetHour: String(query.targetHour ?? 9),
      targetMinute: String(query.targetMinute ?? 0),
      includeEmptyDays: String(query.includeEmptyDays ?? false),
    });
    if (query.sensorId) {
      params.set('sensorId', query.sensorId);
    }

    try {
      const data = await api.get<MonthlyReportResponse>(
        `/report/monthly?${params.toString()}`,
        10000
      );
      return { data, isDemo: false };
    } catch {
      const targetTime = `${String(query.targetHour ?? 9).padStart(2, '0')}:${String(
        query.targetMinute ?? 0
      ).padStart(2, '0')}`;
      return {
        data: generateSampleMonthlyReport(
          query.year,
          query.month,
          'Data Center Environmental Sensor',
          'DRC Server Room',
          query.mode ?? 'first',
          targetTime
        ),
        isDemo: true,
      };
    }
  },
};

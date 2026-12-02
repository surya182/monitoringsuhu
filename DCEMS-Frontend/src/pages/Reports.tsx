import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  DatabaseZap,
  Download,
  Droplets,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  Settings2,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import ReportDocument from '../components/reports/ReportDocument';
import { useToast } from '../context/ToastContext';
import {
  DEFAULT_REPORT_SETTINGS,
  generateSampleMonthlyReport,
  reportService,
} from '../services/reportService';
import { sensorService } from '../services/sensorService';
import type {
  MonthlyReportResponse,
  ReportSettings,
  ReportSnapshotMode,
  Sensor,
} from '../types';

interface ReportsProps {
  onOpenReportSettings: () => void;
  onOpenAdminData: () => void;
}

const MONTH_OPTIONS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' },
];

const SNAPSHOT_MODE_OPTIONS: Array<{ value: ReportSnapshotMode; label: string }> = [
  { value: 'first', label: 'Pembacaan Pertama Harian' },
  { value: 'target', label: 'Snapshot Jam Target' },
  { value: 'latest', label: 'Pembacaan Terakhir Harian' },
  { value: 'average', label: 'Rata-rata Harian' },
];

const Reports: React.FC<ReportsProps> = ({ onOpenReportSettings, onOpenAdminData }) => {
  const { pushToast } = useToast();

  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [selectedSensorId, setSelectedSensorId] = useState<string>('');
  const [year, setYear] = useState<number>(() => new Date().getFullYear());
  const [month, setMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [yearOptions] = useState<number[]>(() => {
    const base = new Date().getFullYear();
    return [base - 2, base - 1, base, base + 1];
  });
  const [mode, setMode] = useState<ReportSnapshotMode>('first');
  const [targetTime, setTargetTime] = useState<string>('09:00');
  const [includeEmptyDays, setIncludeEmptyDays] = useState<boolean>(false);
  const [useSamplePreview, setUseSamplePreview] = useState<boolean>(false);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const [settings, setSettings] = useState<ReportSettings>(DEFAULT_REPORT_SETTINGS);
  const [report, setReport] = useState<MonthlyReportResponse | null>(null);
  const [isBackendOffline, setIsBackendOffline] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load sensors & report template settings once
  useEffect(() => {
    let active = true;
    void Promise.all([
      sensorService.getSensors(),
      reportService.getSettings(),
    ]).then(([sensorsRes, settingsRes]) => {
      if (!active) return;
      setSensors(sensorsRes.data);
      if (sensorsRes.data.length > 0) {
        const activeSensor =
          sensorsRes.data.find((s) => s.isActive) ?? sensorsRes.data[0];
        setSelectedSensorId(activeSensor.id);
      }
      setSettings(settingsRes.data);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const [hourStr, minStr] = targetTime.split(':');
    const targetHour = Number(hourStr) || 0;
    const targetMinute = Number(minStr) || 0;

    void Promise.all([
      reportService.getMonthlyReport({
        year,
        month,
        sensorId: selectedSensorId || undefined,
        mode,
        targetHour,
        targetMinute,
        includeEmptyDays,
      }),
      reportService.getSettings(),
    ]).then(([reportRes, settingsRes]) => {
      if (!active) return;
      setReport(reportRes.data);
      setIsBackendOffline(reportRes.isDemo);
      setSettings(settingsRes.data);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [year, month, selectedSensorId, mode, targetTime, includeEmptyDays, refreshTick]);

  const handleRefresh = () => {
    setLoading(true);
    setRefreshTick((prev) => prev + 1);
  };

  const activeReport = useMemo(() => {
    if (useSamplePreview) {
      const selectedSensor = sensors.find((s) => s.id === selectedSensorId);
      return generateSampleMonthlyReport(
        year,
        month,
        selectedSensor?.name ?? 'Data Center Environmental Sensor',
        selectedSensor?.location ?? 'DRC Server Room',
        mode,
        targetTime
      );
    }
    return report;
  }, [useSamplePreview, report, sensors, selectedSensorId, year, month, mode, targetTime]);

  const monthLabel =
    MONTH_OPTIONS.find((m) => m.value === month)?.label ?? String(month);

  const handlePrintPdf = () => {
    const previousTitle = document.title;
    const safeMonth = monthLabel.replace(/\s+/g, '_');
    document.title = `Laporan_Monitoring_Suhu_${safeMonth}_${year}`;
    window.print();
    window.setTimeout(() => {
      document.title = previousTitle;
    }, 500);
  };

  const handleExportCsv = () => {
    if (!activeReport || activeReport.rows.length === 0) {
      pushToast({
        variant: 'warning',
        title: 'Tidak ada data untuk diekspor',
        description: 'Pilih periode lain atau aktifkan pratinjau data contoh.',
      });
      return;
    }

    const header = ['No', 'Tanggal', 'Jam', 'Suhu', 'Kelembaban'];
    const lines = [
      header.join(','),
      ...activeReport.rows.map((r) =>
        [
          r.no,
          r.dateFormatted,
          r.timeFormatted,
          r.temperature !== null ? r.temperature.toFixed(2) : '',
          r.humidity !== null ? r.humidity.toFixed(2) : '',
        ].join(',')
      ),
    ];

    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `monitoring-suhu-${year}-${String(month).padStart(2, '0')}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    pushToast({
      variant: 'success',
      title: 'CSV berhasil diunduh',
      description: `Data laporan ${monthLabel} ${year} (${activeReport.rows.length} baris).`,
    });
  };

  const hasEmptyRealData =
    !loading && !isBackendOffline && !useSamplePreview && (report?.rows.length ?? 0) === 0;

  return (
    <div className="space-y-6">
      {/* Control Toolbar (Hidden on Print) */}
      <section className="no-print rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Formulir Laporan Bulanan
                </h3>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  1 Halaman A4
                </span>
                {(isBackendOffline || useSamplePreview) && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
                    {useSamplePreview ? 'Pratinjau Data Contoh' : 'Mode Simulasi (Offline)'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Sesuai template {settings.documentNumber} · Font tabel otomatis disesuaikan agar
                tetap 1 halaman A4.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenAdminData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs font-semibold text-amber-800 transition hover:border-amber-300 hover:bg-amber-100/70"
            >
              <DatabaseZap className="h-3.5 w-3.5 text-amber-600" />
              Perbaiki / Isi Data
            </button>

            <button
              type="button"
              onClick={onOpenReportSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/40 hover:text-indigo-700"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Atur Logo & Signatory
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-blue-500"
            >
              <Printer className="h-4 w-4" />
              Cetak / Simpan PDF
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 gap-3.5 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Sensor
            </label>
            <select
              value={selectedSensorId}
              onChange={(e) => setSelectedSensorId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
            >
              <option value="">Sensor Aktif Utama</option>
              {sensors.map((sensor) => (
                <option key={sensor.id} value={sensor.id}>
                  {sensor.name} ({sensor.serialPort})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Bulan
            </label>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Tahun
            </label>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className={mode === 'target' ? 'lg:col-span-3' : 'lg:col-span-4'}>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Pengambilan Data Harian
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ReportSnapshotMode)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
            >
              {SNAPSHOT_MODE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {mode === 'target' && (
            <div className="lg:col-span-1">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Jam
              </label>
              <input
                type="time"
                value={targetTime}
                onChange={(e) => setTargetTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono text-slate-800 outline-none focus:border-indigo-400"
              />
            </div>
          )}

          <div className="flex items-end lg:col-span-1">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
              title="Muat ulang data laporan"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="lg:hidden">Muat Ulang</span>
            </button>
          </div>
        </div>

        {/* Options Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeEmptyDays}
                onChange={(e) => setIncludeEmptyDays(e.target.checked)}
                disabled={useSamplePreview}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Tampilkan tanggal tanpa data (`-`)</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={useSamplePreview}
                onChange={(e) => setUseSamplePreview(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Pratinjau data contoh (1 bulan penuh)</span>
            </label>
          </div>

          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <Download className="h-3.5 w-3.5" />
            Tip: Pada dialog cetak, pilih &ldquo;Save as PDF&rdquo; dengan skala 100% dan tanpa
            margin tambahan.
          </span>
        </div>

        {hasEmptyRealData && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/60 px-4 py-3 text-xs text-indigo-900">
            <span>
              Belum ada pembacaan sensor tersimpan di database untuk periode{' '}
              <strong>
                {monthLabel} {year}
              </strong>
              . Anda dapat mengaktifkan pratinjau data contoh untuk memeriksa hasil template 1
              halaman.
            </span>
            <button
              type="button"
              onClick={() => setUseSamplePreview(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Lihat Data Contoh ({activeReport?.daysInMonth ?? 30} Hari)
            </button>
          </div>
        )}
      </section>

      {/* Summary KPI Cards (Hidden on Print) */}
      {activeReport && (
        <section className="no-print grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Periode Terdata</span>
              <Calendar className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {activeReport.summary.daysWithData}{' '}
              <span className="text-xs font-medium text-slate-400">
                / {activeReport.daysInMonth} hari
              </span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {monthLabel} {year} · UTC+{activeReport.timezoneOffsetHours}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Rata-rata Suhu</span>
              <Thermometer className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {activeReport.summary.avgTemp !== null
                ? `${activeReport.summary.avgTemp.toFixed(2)} °C`
                : '—'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              Min {activeReport.summary.minTemp?.toFixed(2) ?? '-'} · Max{' '}
              {activeReport.summary.maxTemp?.toFixed(2) ?? '-'} °C
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Rata-rata Kelembapan</span>
              <Droplets className="h-4 w-4 text-sky-500" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {activeReport.summary.avgHumidity !== null
                ? `${activeReport.summary.avgHumidity.toFixed(2)} %`
                : '—'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              Min {activeReport.summary.minHumidity?.toFixed(2) ?? '-'} · Max{' '}
              {activeReport.summary.maxHumidity?.toFixed(2) ?? '-'} %
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Sumber Sensor</span>
              <FileText className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-1.5 truncate text-sm font-bold text-slate-900">
              {activeReport.sensorName}
            </p>
            <p className="mt-1 text-[11px] text-slate-400 truncate">
              {activeReport.summary.totalRawReadings.toLocaleString('id-ID')} sampel mentah
            </p>
          </div>
        </section>
      )}

      {/* A4 Single-Page Document Preview (Printed directly via @media print) */}
      <section className="report-preview-viewport flex justify-center overflow-x-auto rounded-3xl border border-slate-200/80 bg-slate-200/70 p-4 sm:p-8">
        <div className="report-preview-scale shadow-2xl shadow-slate-900/15 ring-1 ring-slate-300/80">
          <ReportDocument
            settings={settings}
            rows={activeReport?.rows ?? []}
          />
        </div>
      </section>
    </div>
  );
};

export default Reports;

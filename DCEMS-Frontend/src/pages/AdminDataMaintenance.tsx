import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Copy,
  DatabaseZap,
  Droplets,
  Eye,
  FileText,
  Pencil,
  RefreshCw,
  Save,
  ShieldAlert,
  Shuffle,
  Sparkles,
  Thermometer,
  Wrench,
  X,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { adminDataService } from '../services/adminDataService';
import { sensorService } from '../services/sensorService';
import type {
  AdminDailyAuditRow,
  AdminDataAuditResponse,
  CloneDayDataResponse,
  RepairThresholdDataResponse,
  Sensor,
} from '../types';

interface AdminDataMaintenanceProps {
  onOpenReports: () => void;
}

type AdminTab = 'clone' | 'repair' | 'audit';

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

function formatDateIso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getMonthBounds(year: number, month: number): { start: string; end: string } {
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: formatDateIso(year, month, 1),
    end: formatDateIso(year, month, lastDay),
  };
}

const AdminDataMaintenance: React.FC<AdminDataMaintenanceProps> = ({ onOpenReports }) => {
  const { pushToast } = useToast();

  // Sensors & period scope
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [selectedSensorId, setSelectedSensorId] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [yearOptions] = useState<number[]>(() => {
    const base = new Date().getFullYear();
    return [base - 2, base - 1, base, base + 1];
  });

  const [startDate, setStartDate] = useState<string>(() => {
    const now = new Date();
    return getMonthBounds(now.getFullYear(), now.getMonth() + 1).start;
  });
  const [endDate, setEndDate] = useState<string>(() => {
    const now = new Date();
    return getMonthBounds(now.getFullYear(), now.getMonth() + 1).end;
  });

  // Threshold bounds used for audit & repair
  const [minTempThreshold, setMinTempThreshold] = useState<number>(16.0);
  const [maxTempThreshold, setMaxTempThreshold] = useState<number>(27.0);
  const [minHumThreshold, setMinHumThreshold] = useState<number>(35.0);
  const [maxHumThreshold, setMaxHumThreshold] = useState<number>(60.0);

  // Audit state
  const [audit, setAudit] = useState<AdminDataAuditResponse | null>(null);
  const [auditLoading, setAuditLoading] = useState<boolean>(true);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('clone');

  // Day-by-day exact whole-day clone state
  const [cloneTargetDate, setCloneTargetDate] = useState<string>('');
  const [cloneSourceDate, setCloneSourceDate] = useState<string>('');
  const [clonePreview, setClonePreview] = useState<CloneDayDataResponse | null>(null);
  const [cloneBusy, setCloneBusy] = useState<boolean>(false);

  // Repair out-of-threshold state
  const [repTargetMinTemp, setRepTargetMinTemp] = useState<number>(18.0);
  const [repTargetMaxTemp, setRepTargetMaxTemp] = useState<number>(19.5);
  const [repTargetMinHum, setRepTargetMinHum] = useState<number>(55.0);
  const [repTargetMaxHum, setRepTargetMaxHum] = useState<number>(59.5);
  const [repMaxTempStep, setRepMaxTempStep] = useState<number>(0.3);
  const [repMaxHumStep, setRepMaxHumStep] = useState<number>(1.2);
  const [repairTempEnabled, setRepairTempEnabled] = useState<boolean>(true);
  const [repairHumEnabled, setRepairHumEnabled] = useState<boolean>(true);
  const [cleanRelatedAlerts, setCleanRelatedAlerts] = useState<boolean>(false);
  const [repPreview, setRepPreview] = useState<RepairThresholdDataResponse | null>(null);
  const [repBusy, setRepBusy] = useState<boolean>(false);

  // Daily audit table filter & manual single-reading edit modal
  const [dayFilter, setDayFilter] = useState<'ALL' | 'MISSING' | 'OUT_OF_THRESHOLD' | 'OK'>('ALL');
  const [editingRow, setEditingRow] = useState<AdminDailyAuditRow | null>(null);
  const [editTemp, setEditTemp] = useState<string>('');
  const [editHum, setEditHum] = useState<string>('');
  const [editSaving, setEditSaving] = useState<boolean>(false);

  // Load sensors on mount
  useEffect(() => {
    let active = true;
    void sensorService.getSensors().then((res) => {
      if (!active) return;
      setSensors(res.data);
      if (res.data.length > 0) {
        const primary = res.data.find((s) => s.isActive) ?? res.data[0];
        setSelectedSensorId(primary.id);
        setMaxTempThreshold(primary.tempThreshold ?? 27.0);
        setMaxHumThreshold(primary.humidityThreshold ?? 60.0);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectSensor = (sensorId: string) => {
    setSelectedSensorId(sensorId);
    const found = sensors.find((s) => s.id === sensorId);
    if (found) {
      setMaxTempThreshold(found.tempThreshold ?? 27.0);
      setMaxHumThreshold(found.humidityThreshold ?? 60.0);
    }
    setClonePreview(null);
    setRepPreview(null);
  };

  const handleMonthYearChange = (nextYear: number, nextMonth: number) => {
    setSelectedYear(nextYear);
    setSelectedMonth(nextMonth);
    const bounds = getMonthBounds(nextYear, nextMonth);
    setStartDate(bounds.start);
    setEndDate(bounds.end);
    setCloneTargetDate('');
    setCloneSourceDate('');
    setClonePreview(null);
    setRepPreview(null);
  };

  const applySuggestedRangeToRepair = useCallback((range: AdminDataAuditResponse['suggestedRange']) => {
    setRepTargetMinTemp(range.tempMin);
    setRepTargetMaxTemp(range.tempMax);
    setRepTargetMinHum(range.humidityMin);
    setRepTargetMaxHum(range.humidityMax);
  }, []);

  const syncCloneDefaultsFromAudit = useCallback((res: AdminDataAuditResponse) => {
    setCloneTargetDate((prev) => {
      if (prev && res.missingDates.includes(prev)) return prev;
      return res.missingDates[0] ?? '';
    });

    const availableSourceDays = res.dailyBreakdown.filter((d) => d.readingCount > 0);
    setCloneSourceDate((prev) => {
      if (prev && availableSourceDays.some((d) => d.dateIso === prev)) return prev;
      const preferredOk =
        availableSourceDays.find((d) => d.status === 'OK') ?? availableSourceDays[0];
      return preferredOk?.dateIso ?? prev;
    });
  }, []);

  const loadAudit = useCallback(
    async (autoSyncSuggested = false) => {
      if (!startDate || !endDate) return;
      setAuditLoading(true);
      setAuditError(null);
      try {
        const res = await adminDataService.getAudit({
          sensorId: selectedSensorId || undefined,
          startDate,
          endDate,
          minTemp: minTempThreshold,
          maxTemp: maxTempThreshold,
          minHumidity: minHumThreshold,
          maxHumidity: maxHumThreshold,
        });
        setAudit(res);
        if (!selectedSensorId && res.sensorId) {
          setSelectedSensorId(res.sensorId);
        }
        syncCloneDefaultsFromAudit(res);
        if (autoSyncSuggested) {
          applySuggestedRangeToRepair(res.suggestedRange);
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Gagal menghubungi server API DCEMS.';
        setAuditError(message);
      } finally {
        setAuditLoading(false);
      }
    },
    [
      selectedSensorId,
      startDate,
      endDate,
      minTempThreshold,
      maxTempThreshold,
      minHumThreshold,
      maxHumThreshold,
      applySuggestedRangeToRepair,
      syncCloneDefaultsFromAudit,
    ]
  );

  // Trigger audit reload when scope changes
  useEffect(() => {
    if (!startDate || !endDate) return;
    let active = true;

    void adminDataService
      .getAudit({
        sensorId: selectedSensorId || undefined,
        startDate,
        endDate,
        minTemp: minTempThreshold,
        maxTemp: maxTempThreshold,
        minHumidity: minHumThreshold,
        maxHumidity: maxHumThreshold,
      })
      .then((res) => {
        if (!active) return;
        setAudit(res);
        setAuditError(null);
        if (!selectedSensorId && res.sensorId) {
          setSelectedSensorId(res.sensorId);
        }
        syncCloneDefaultsFromAudit(res);
        applySuggestedRangeToRepair(res.suggestedRange);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err instanceof Error ? err.message : 'Gagal menghubungi server API DCEMS.';
        setAuditError(message);
      })
      .finally(() => {
        if (active) setAuditLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    selectedSensorId,
    startDate,
    endDate,
    minTempThreshold,
    maxTempThreshold,
    minHumThreshold,
    maxHumThreshold,
    applySuggestedRangeToRepair,
    syncCloneDefaultsFromAudit,
  ]);

  const effectiveSensorId = selectedSensorId || audit?.sensorId || '';

  const availableSourceDays = useMemo(() => {
    if (!audit) return [];
    return audit.dailyBreakdown.filter((d) => d.readingCount > 0);
  }, [audit]);

  const selectedSourceDayInfo = useMemo(() => {
    return availableSourceDays.find((d) => d.dateIso === cloneSourceDate) ?? null;
  }, [availableSourceDays, cloneSourceDate]);

  const repairExceedsThreshold =
    (repairTempEnabled &&
      (repTargetMinTemp < minTempThreshold || repTargetMaxTemp > maxTempThreshold)) ||
    (repairHumEnabled &&
      (repTargetMinHum < minHumThreshold || repTargetMaxHum > maxHumThreshold));

  const handleRunCloneDay = async (dryRun: boolean) => {
    if (!effectiveSensorId) {
      pushToast({
        variant: 'error',
        title: 'Sensor belum dipilih',
        description: 'Pastikan minimal satu sensor sudah terdaftar di sistem.',
      });
      return;
    }

    if (!cloneTargetDate) {
      pushToast({
        variant: 'warning',
        title: 'Tanggal target belum dipilih',
        description: 'Pilih 1 tanggal yang hilang terlebih dahulu.',
      });
      return;
    }

    if (!cloneSourceDate) {
      pushToast({
        variant: 'warning',
        title: 'Tanggal sumber belum dipilih',
        description: 'Pilih 1 tanggal yang sudah memiliki data 1 hari penuh untuk di-clone.',
      });
      return;
    }

    if (cloneSourceDate === cloneTargetDate) {
      pushToast({
        variant: 'error',
        title: 'Tanggal sama',
        description: 'Tanggal sumber dan tanggal target tidak boleh sama.',
      });
      return;
    }

    if (
      !dryRun &&
      !window.confirm(
        `Clone seluruh ${clonePreview?.readingsCount.toLocaleString('id-ID') ?? ''} data dari tanggal ${clonePreview?.sourceDateFormatted ?? cloneSourceDate} ke tanggal ${clonePreview?.targetDateFormatted ?? cloneTargetDate} (persis tanpa perubahan)?`
      )
    ) {
      return;
    }

    setCloneBusy(true);
    try {
      const result = await adminDataService.cloneDay({
        sensorId: effectiveSensorId,
        sourceDate: cloneSourceDate,
        targetDate: cloneTargetDate,
        dryRun,
      });

      if (dryRun) {
        setClonePreview(result);
        pushToast({
          variant: 'info',
          title: 'Pratinjau clone 1 hari siap',
          description: `${result.readingsCount.toLocaleString('id-ID')} sampel dari ${result.sourceDateFormatted} siap di-clone ke ${result.targetDateFormatted}.`,
        });
      } else {
        setClonePreview(null);
        pushToast({
          variant: 'success',
          title: '1 hari berhasil di-clone',
          description: `${result.readingsCount.toLocaleString('id-ID')} sampel dari ${result.sourceDateFormatted} berhasil disalin ke ${result.targetDateFormatted}.`,
        });
        await loadAudit(false);
      }
    } catch (err) {
      pushToast({
        variant: 'error',
        title: dryRun ? 'Gagal membuat pratinjau clone' : 'Gagal menyimpan clone data',
        description:
          err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses clone data.',
      });
    } finally {
      setCloneBusy(false);
    }
  };

  const handleRunRepair = async (dryRun: boolean, reuseSeed?: number) => {
    if (!effectiveSensorId) {
      pushToast({
        variant: 'error',
        title: 'Sensor belum dipilih',
        description: 'Pastikan minimal satu sensor sudah terdaftar di sistem.',
      });
      return;
    }

    if (!repairTempEnabled && !repairHumEnabled) {
      pushToast({
        variant: 'warning',
        title: 'Pilih parameter perbaikan',
        description: 'Aktifkan perbaikan Suhu, Kelembapan, atau keduanya.',
      });
      return;
    }

    if (repairExceedsThreshold) {
      pushToast({
        variant: 'error',
        title: 'Target di luar threshold',
        description: 'Rentang nilai target perbaikan harus berada di dalam batas threshold.',
      });
      return;
    }

    if (
      !dryRun &&
      !window.confirm(
        `Terapkan perbaikan untuk ${repPreview?.readingsRepaired ?? 'seluruh'} pembacaan di luar threshold pada rentang ${startDate} s/d ${endDate}?`
      )
    ) {
      return;
    }

    setRepBusy(true);
    try {
      const result = await adminDataService.repairThreshold({
        sensorId: effectiveSensorId,
        startDate,
        endDate,
        minTemp: minTempThreshold,
        maxTemp: maxTempThreshold,
        minHumidity: minHumThreshold,
        maxHumidity: maxHumThreshold,
        targetMinTemp: repTargetMinTemp,
        targetMaxTemp: repTargetMaxTemp,
        targetMinHumidity: repTargetMinHum,
        targetMaxHumidity: repTargetMaxHum,
        maxTempStep: repMaxTempStep,
        maxHumidityStep: repMaxHumStep,
        repairTemperature: repairTempEnabled,
        repairHumidity: repairHumEnabled,
        cleanRelatedAlerts,
        seed: reuseSeed,
        dryRun,
      });

      if (dryRun) {
        setRepPreview(result);
        pushToast({
          variant: 'info',
          title: 'Pratinjau perbaikan siap',
          description:
            result.readingsRepaired > 0
              ? `${result.readingsRepaired} pembacaan akan dinormalisasi (${result.tempRepairedCount} suhu, ${result.humidityRepairedCount} kelembapan).`
              : 'Semua pembacaan pada rentang ini sudah berada dalam batas threshold.',
        });
      } else {
        setRepPreview(null);
        const alertNote =
          result.alertsCleanedCount > 0
            ? ` · ${result.alertsCleanedCount} log alert dibersihkan.`
            : '';
        pushToast({
          variant: 'success',
          title: 'Data berhasil diperbaiki',
          description: `${result.readingsRepaired} pembacaan telah dinormalisasi ke dalam batas threshold${alertNote}`,
        });
        await loadAudit(false);
      }
    } catch (err) {
      pushToast({
        variant: 'error',
        title: dryRun ? 'Gagal membuat pratinjau perbaikan' : 'Gagal memperbaiki data',
        description:
          err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses permintaan.',
      });
    } finally {
      setRepBusy(false);
    }
  };

  const openEditModal = (row: AdminDailyAuditRow) => {
    if (!row.firstReadingId) return;
    setEditingRow(row);
    setEditTemp(row.firstTemperature !== null ? row.firstTemperature.toFixed(2) : '');
    setEditHum(row.firstHumidity !== null ? row.firstHumidity.toFixed(2) : '');
  };

  const handleSaveSingleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow?.firstReadingId) return;

    const parsedTemp = Number(editTemp);
    const parsedHum = Number(editHum);
    if (Number.isNaN(parsedTemp) || Number.isNaN(parsedHum)) {
      pushToast({
        variant: 'error',
        title: 'Input tidak valid',
        description: 'Masukkan angka yang valid untuk suhu dan kelembapan.',
      });
      return;
    }

    setEditSaving(true);
    try {
      await adminDataService.updateSingleReading(
        editingRow.firstReadingId,
        parsedTemp,
        parsedHum
      );
      pushToast({
        variant: 'success',
        title: 'Data diperbarui',
        description: `Pembacaan ${editingRow.dateFormatted} berhasil diubah ke ${parsedTemp.toFixed(2)}°C / ${parsedHum.toFixed(2)}%.`,
      });
      setEditingRow(null);
      await loadAudit(false);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Gagal menyimpan perubahan',
        description:
          err instanceof Error ? err.message : 'Terjadi kesalahan saat memperbarui data.',
      });
    } finally {
      setEditSaving(false);
    }
  };

  const filteredDailyRows = useMemo(() => {
    if (!audit) return [];
    if (dayFilter === 'ALL') return audit.dailyBreakdown;
    return audit.dailyBreakdown.filter((d) => d.status === dayFilter);
  }, [audit, dayFilter]);

  const missingRangeSummary = useMemo(() => {
    if (!audit || audit.missingDates.length === 0) return 'Tidak ada tanggal hilang';
    const first = audit.missingDates[0];
    const last = audit.missingDates[audit.missingDates.length - 1];
    return first === last ? first : `${first} s/d ${last}`;
  }, [audit]);

  const clonePreviewMatchesSelection =
    clonePreview !== null &&
    clonePreview.sourceDate === cloneSourceDate &&
    clonePreview.targetDate === cloneTargetDate;

  return (
    <div className="space-y-6">
      {/* Top Scope & Threshold Control Card */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <DatabaseZap className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Admin Pemeliharaan & Perbaikan Data
                </h3>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                  Day-by-Day Clone &amp; Repair
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                  Hidden Route: /admin
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Isi hari yang hilang satu per satu dengan meng-clone 1 hari penuh dari tanggal
                pilihan, serta perbaiki pembacaan yang berada di luar batas threshold.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadAudit(false)}
              disabled={auditLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
              Audit Ulang
            </button>
            <button
              type="button"
              onClick={onOpenReports}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <FileText className="h-3.5 w-3.5" />
              Lihat Laporan PDF
            </button>
          </div>
        </div>

        {/* Period & Sensor Filter Grid */}
        <div className="grid grid-cols-1 gap-3.5 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Sensor
            </label>
            <select
              value={selectedSensorId}
              onChange={(e) => handleSelectSensor(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
            >
              {sensors.length === 0 && <option value="">Sensor Aktif Utama</option>}
              {sensors.map((sensor) => (
                <option key={sensor.id} value={sensor.id}>
                  {sensor.name} ({sensor.serialPort})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Pilih Cepat Bulan
            </label>
            <select
              value={selectedMonth}
              onChange={(e) => handleMonthYearChange(selectedYear, Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-1">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Tahun
            </label>
            <select
              value={selectedYear}
              onChange={(e) => handleMonthYearChange(Number(e.target.value), selectedMonth)}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Dari Tanggal
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setClonePreview(null);
                setRepPreview(null);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 outline-none focus:border-indigo-400"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Sampai Tanggal
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setClonePreview(null);
                setRepPreview(null);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 outline-none focus:border-indigo-400"
            />
          </div>
        </div>

        {/* Threshold Bounds Bar */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">
              Batas Threshold Valid (Acuan Deteksi Anomali & Repair)
            </span>
            {audit && (
              <span className="text-[11px] text-slate-500">
                Threshold Sensor DB: Suhu ≤{' '}
                <strong className="font-mono text-slate-700">
                  {audit.sensorTempThreshold ?? 27}°C
                </strong>{' '}
                · Kelembapan ≤{' '}
                <strong className="font-mono text-slate-700">
                  {audit.sensorHumidityThreshold ?? 60}%
                </strong>{' '}
                · Zona Waktu UTC+{audit.timezoneOffsetHours}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Min Suhu (°C)
              </label>
              <input
                type="number"
                step="0.5"
                value={minTempThreshold}
                onChange={(e) => {
                  setMinTempThreshold(Number(e.target.value));
                  setRepPreview(null);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-800 outline-none focus:border-indigo-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Max Suhu (°C)
              </label>
              <input
                type="number"
                step="0.5"
                value={maxTempThreshold}
                onChange={(e) => {
                  setMaxTempThreshold(Number(e.target.value));
                  setRepPreview(null);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-800 outline-none focus:border-indigo-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Min Kelembapan (%)
              </label>
              <input
                type="number"
                step="1"
                value={minHumThreshold}
                onChange={(e) => {
                  setMinHumThreshold(Number(e.target.value));
                  setRepPreview(null);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-800 outline-none focus:border-indigo-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Max Kelembapan (%)
              </label>
              <input
                type="number"
                step="1"
                value={maxHumThreshold}
                onChange={(e) => {
                  setMaxHumThreshold(Number(e.target.value));
                  setRepPreview(null);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-800 outline-none focus:border-indigo-400"
              />
            </div>
          </div>
        </div>

        {auditError && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">Gagal memuat hasil audit dari server</p>
              <p className="mt-0.5 text-rose-700">{auditError}</p>
            </div>
          </div>
        )}
      </section>

      {/* Diagnostic KPI Summary Cards */}
      {audit && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Cakupan Data Harian</span>
              <CalendarDays className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
              {audit.summary.daysWithData}{' '}
              <span className="text-xs font-medium text-slate-400">
                / {audit.summary.totalDays} hari
              </span>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Total {audit.summary.totalReadings.toLocaleString('id-ID')} pembacaan mentah
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('clone')}
            className="rounded-2xl border border-amber-200/90 bg-amber-50/40 p-4 text-left shadow-xs transition hover:border-amber-300 hover:bg-amber-50/80"
          >
            <div className="flex items-center justify-between text-xs text-amber-800">
              <span className="font-semibold">Hari Data Hilang</span>
              <Copy className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-amber-950 tabular-nums">
              {audit.summary.missingDaysCount}{' '}
              <span className="text-xs font-medium text-amber-700">hari</span>
            </p>
            <p className="mt-1 truncate font-mono text-[11px] text-amber-700">
              {missingRangeSummary}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('repair')}
            className={`rounded-2xl border p-4 text-left shadow-xs transition ${
              audit.summary.outOfThresholdReadingsCount > 0
                ? 'border-rose-200/90 bg-rose-50/40 hover:border-rose-300 hover:bg-rose-50/80'
                : 'border-emerald-200/90 bg-emerald-50/40 hover:border-emerald-300'
            }`}
          >
            <div
              className={`flex items-center justify-between text-xs ${
                audit.summary.outOfThresholdReadingsCount > 0
                  ? 'text-rose-800'
                  : 'text-emerald-800'
              }`}
            >
              <span className="font-semibold">Di Luar Threshold</span>
              {audit.summary.outOfThresholdReadingsCount > 0 ? (
                <ShieldAlert className="h-4 w-4 text-rose-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
            </div>
            <p
              className={`mt-1.5 text-2xl font-bold tabular-nums ${
                audit.summary.outOfThresholdReadingsCount > 0
                  ? 'text-rose-950'
                  : 'text-emerald-950'
              }`}
            >
              {audit.summary.outOfThresholdReadingsCount.toLocaleString('id-ID')}{' '}
              <span className="text-xs font-medium opacity-75">
                sampel ({audit.summary.daysWithOutOfThresholdCount} hari)
              </span>
            </p>
            <p className="mt-1 text-[11px] opacity-80">
              Suhu: {audit.summary.outOfRangeTempCount} · Kelembapan:{' '}
              {audit.summary.outOfRangeHumidityCount}
            </p>
          </button>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Rentang Repair Disarankan</span>
              <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                {audit.suggestedRange.basedOnExistingData ? 'Data Valid' : 'Default'}
              </span>
            </div>
            <div className="mt-2 space-y-1 font-mono text-xs font-semibold">
              <p className="flex items-center gap-1.5 text-rose-700">
                <Thermometer className="h-3.5 w-3.5" />
                {audit.suggestedRange.tempMin.toFixed(1)} – {audit.suggestedRange.tempMax.toFixed(1)} °C
              </p>
              <p className="flex items-center gap-1.5 text-sky-700">
                <Droplets className="h-3.5 w-3.5" />
                {audit.suggestedRange.humidityMin.toFixed(1)} – {audit.suggestedRange.humidityMax.toFixed(1)} %
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Operational Tabs */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('clone')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
            activeTab === 'clone'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Copy className="h-4 w-4" />
          Isi Data Hilang (Clone 1 Hari)
          {audit && audit.summary.missingDaysCount > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                activeTab === 'clone'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {audit.summary.missingDaysCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('repair')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
            activeTab === 'repair'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Wrench className="h-4 w-4" />
          Perbaiki Data Out-of-Threshold
          {audit && audit.summary.outOfThresholdReadingsCount > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                activeTab === 'repair'
                  ? 'bg-white/20 text-white'
                  : 'bg-rose-100 text-rose-800'
              }`}
            >
              {audit.summary.outOfThresholdReadingsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
            activeTab === 'audit'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          Audit Harian & Edit Manual
        </button>
      </div>

      {/* TAB 1: CLONE 1 WHOLE DAY (DAY PER DAY) */}
      {activeTab === 'clone' && (
        <section className="space-y-6">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div>
              <h4 className="text-base font-bold text-slate-900">
                Isi Data Hilang — Clone 1 Hari Penuh (Per Hari)
              </h4>
              <p className="text-xs text-slate-500">
                Pilih <strong>1 tanggal yang hilang</strong> lalu pilih{' '}
                <strong>1 tanggal sumber</strong> yang sudah memiliki data. Seluruh pembacaan pada
                hari sumber (jam, suhu, dan kelembapan) akan disalin persis apa adanya tanpa
                fluktuasi atau modifikasi tambahan.
              </p>
            </div>

            {/* Step 1: Missing Dates Quick Selector */}
            {audit && (
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    1. Pilih 1 Tanggal Hilang yang Ingin Diisi ({audit.missingDates.length} hari
                    hilang tersisa · 1 proses = 1 hari)
                  </span>
                  {cloneTargetDate && (
                    <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-800">
                      Target aktif: {cloneTargetDate}
                    </span>
                  )}
                </div>

                {audit.missingDates.length === 0 ? (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Semua tanggal pada rentang {startDate} s/d {endDate} sudah terisi!
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {audit.missingDates.map((dateIso) => {
                      const isSelected = cloneTargetDate === dateIso;
                      return (
                        <button
                          key={dateIso}
                          type="button"
                          onClick={() => {
                            setCloneTargetDate(dateIso);
                            setClonePreview(null);
                          }}
                          className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                            isSelected
                              ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                              : 'border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-400 hover:bg-amber-100'
                          }`}
                        >
                          {dateIso}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Step 2: Target Date & Source Day Picker */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tanggal Target (1 Hari Hilang)
                </label>
                <input
                  type="date"
                  value={cloneTargetDate}
                  onChange={(e) => {
                    setCloneTargetDate(e.target.value);
                    setClonePreview(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-800 outline-none focus:border-indigo-400"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Hanya 1 hari kosong yang diisi setiap kali eksekusi.
                </p>
              </div>

              <div className="lg:col-span-5">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Pilih Hari Sumber (Dari Periode Audit)
                </label>
                <select
                  value={
                    availableSourceDays.some((d) => d.dateIso === cloneSourceDate)
                      ? cloneSourceDate
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) {
                      setCloneSourceDate(e.target.value);
                      setClonePreview(null);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
                >
                  <option value="">
                    {availableSourceDays.length === 0
                      ? 'Belum ada hari berdata di periode ini — pilih tanggal manual →'
                      : '-- Pilih tanggal sumber --'}
                  </option>
                  {availableSourceDays.map((day) => (
                    <option key={day.dateIso} value={day.dateIso}>
                      {day.dateFormatted} · {day.readingCount.toLocaleString('id-ID')} sampel ·{' '}
                      {day.firstTemperature?.toFixed(2)}°C / {day.firstHumidity?.toFixed(2)}% (
                      {day.status === 'OK' ? 'Normal' : `${day.outOfThresholdCount} anomali`})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-400">
                  Disarankan memilih hari dengan status <strong>Normal</strong> &amp; data lengkap 1
                  hari.
                </p>
              </div>

              <div className="lg:col-span-3">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Atau Tanggal Sumber Lain
                </label>
                <input
                  type="date"
                  value={cloneSourceDate}
                  onChange={(e) => {
                    setCloneSourceDate(e.target.value);
                    setClonePreview(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm font-semibold text-slate-800 outline-none focus:border-indigo-400"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Bisa memilih tanggal dari bulan lain.
                </p>
              </div>
            </div>

            {/* Selected Source Day Summary Banner */}
            {selectedSourceDayInfo && (
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
                  selectedSourceDayInfo.status === 'OUT_OF_THRESHOLD'
                    ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                    : 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                }`}
              >
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    Ringkasan Hari Sumber ({selectedSourceDayInfo.dateFormatted}):{' '}
                    <span className="font-mono">
                      {selectedSourceDayInfo.readingCount.toLocaleString('id-ID')} sampel
                    </span>{' '}
                    · Mulai jam{' '}
                    <span className="font-mono">{selectedSourceDayInfo.firstTimeFormatted}</span>
                  </p>
                  <p className="font-mono text-[11px] opacity-85">
                    Suhu: {selectedSourceDayInfo.minTemp?.toFixed(2)} –{' '}
                    {selectedSourceDayInfo.maxTemp?.toFixed(2)}°C · Kelembapan:{' '}
                    {selectedSourceDayInfo.minHumidity?.toFixed(2)} –{' '}
                    {selectedSourceDayInfo.maxHumidity?.toFixed(2)}%
                  </p>
                </div>
                {selectedSourceDayInfo.status === 'OUT_OF_THRESHOLD' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Hari sumber ini memiliki {selectedSourceDayInfo.outOfThresholdCount} anomali
                    threshold
                  </span>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                Clone persis 1:1 — tidak menambahkan fluktuasi, jitter, atau nilai buatan.
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={
                    cloneBusy || !effectiveSensorId || !cloneTargetDate || !cloneSourceDate
                  }
                  onClick={() => void handleRunCloneDay(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Eye className="h-4 w-4" />
                  {cloneBusy ? 'Memuat...' : 'Pratinjau Clone (Dry Run)'}
                </button>

                <button
                  type="button"
                  disabled={cloneBusy || !clonePreviewMatchesSelection}
                  onClick={() => void handleRunCloneDay(false)}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {cloneBusy
                    ? 'Menyimpan Clone...'
                    : clonePreviewMatchesSelection
                    ? `Clone & Simpan ke ${clonePreview.targetDateFormatted} (${clonePreview.readingsCount.toLocaleString('id-ID')} sampel)`
                    : 'Clone & Simpan 1 Hari'}
                </button>
              </div>
            </div>
          </div>

          {/* Clone Dry-Run Preview Panel */}
          {clonePreview && clonePreviewMatchesSelection && (
            <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-6 py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h5 className="text-sm font-bold text-slate-900">
                      Pratinjau Clone 1 Hari Penuh:{' '}
                      <span className="font-mono text-indigo-700">
                        {clonePreview.sourceDateFormatted}
                      </span>{' '}
                      →{' '}
                      <span className="font-mono text-emerald-700">
                        {clonePreview.targetDateFormatted}
                      </span>
                    </h5>
                    <p className="text-xs text-slate-500">
                      Total{' '}
                      <strong>{clonePreview.readingsCount.toLocaleString('id-ID')} sampel</strong>{' '}
                      (jam {clonePreview.firstTimeFormatted} s/d {clonePreview.lastTimeFormatted})
                      akan disalin persis tanpa perubahan.
                    </p>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                    Menampilkan {clonePreview.sampleRows.length} contoh dari{' '}
                    {clonePreview.readingsCount.toLocaleString('id-ID')} baris
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-xs">
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <span className="block font-sans text-[10px] font-semibold uppercase text-slate-400">
                      Sampel Pertama (Laporan)
                    </span>
                    <span className="font-bold text-slate-800">
                      {clonePreview.firstTimeFormatted} · {clonePreview.firstTemperature.toFixed(2)}
                      °C · {clonePreview.firstHumidity.toFixed(2)}%
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <span className="block font-sans text-[10px] font-semibold uppercase text-slate-400">
                      Rentang Waktu
                    </span>
                    <span className="font-bold text-slate-800">
                      {clonePreview.firstTimeFormatted} – {clonePreview.lastTimeFormatted}
                    </span>
                  </div>
                  <div className="rounded-xl bg-rose-50/70 px-3 py-2">
                    <span className="block font-sans text-[10px] font-semibold uppercase text-rose-500">
                      Suhu (Min / Avg / Max)
                    </span>
                    <span className="font-bold text-rose-800">
                      {clonePreview.minTemp.toFixed(2)} / {clonePreview.avgTemp.toFixed(2)} /{' '}
                      {clonePreview.maxTemp.toFixed(2)} °C
                    </span>
                  </div>
                  <div className="rounded-xl bg-sky-50/70 px-3 py-2">
                    <span className="block font-sans text-[10px] font-semibold uppercase text-sky-600">
                      Kelembapan (Min / Avg / Max)
                    </span>
                    <span className="font-bold text-sky-800">
                      {clonePreview.minHumidity.toFixed(2)} / {clonePreview.avgHumidity.toFixed(2)}{' '}
                      / {clonePreview.maxHumidity.toFixed(2)} %
                    </span>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr className="border-b border-slate-200">
                      <th className="px-5 py-3">Sumber</th>
                      <th className="px-5 py-3">Target</th>
                      <th className="px-5 py-3">Suhu (°C)</th>
                      <th className="px-5 py-3">Kelembapan (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {clonePreview.sampleRows.map((row, idx) => (
                      <tr key={`${row.targetTimeFormatted}-${idx}`} className="hover:bg-indigo-50/30">
                        <td className="px-5 py-2.5 text-slate-600">
                          {row.sourceDateFormatted} {row.sourceTimeFormatted}
                        </td>
                        <td className="px-5 py-2.5">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-700">
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                            {row.targetDateFormatted} {row.targetTimeFormatted}
                          </span>
                        </td>
                        <td className="px-5 py-2.5 font-semibold text-rose-700">
                          {row.temperature.toFixed(2)}
                        </td>
                        <td className="px-5 py-2.5 font-semibold text-sky-700">
                          {row.humidity.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: REPAIR OUT-OF-THRESHOLD DATA */}
      {activeTab === 'repair' && (
        <section className="space-y-6">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  Perbaiki Data di Luar Batas Threshold
                </h4>
                <p className="text-xs text-slate-500">
                  Mendeteksi seluruh pembacaan yang melampaui threshold (mis. lonjakan kelembapan
                  92.60% atau 68.40%) dan mengganti hanya nilai yang menyimpang dengan nilai wajar
                  yang berfluktuasi alami — kolom yang valid tetap dipertahankan.
                </p>
              </div>
              {audit && (
                <button
                  type="button"
                  onClick={() => {
                    applySuggestedRangeToRepair(audit.suggestedRange);
                    setRepPreview(null);
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100/70"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Gunakan Rentang Disarankan
                </button>
              )}
            </div>

            {/* Repair Target Band */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Target Perbaikan Min Suhu (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={repTargetMinTemp}
                  disabled={!repairTempEnabled}
                  onChange={(e) => {
                    setRepTargetMinTemp(Number(e.target.value));
                    setRepPreview(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-800 outline-none focus:border-indigo-400 disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Target Perbaikan Max Suhu (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={repTargetMaxTemp}
                  disabled={!repairTempEnabled}
                  onChange={(e) => {
                    setRepTargetMaxTemp(Number(e.target.value));
                    setRepPreview(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-800 outline-none focus:border-indigo-400 disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Target Perbaikan Min Kelembapan (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={repTargetMinHum}
                  disabled={!repairHumEnabled}
                  onChange={(e) => {
                    setRepTargetMinHum(Number(e.target.value));
                    setRepPreview(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-800 outline-none focus:border-indigo-400 disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Target Perbaikan Max Kelembapan (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={repTargetMaxHum}
                  disabled={!repairHumEnabled}
                  onChange={(e) => {
                    setRepTargetMaxHum(Number(e.target.value));
                    setRepPreview(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-800 outline-none focus:border-indigo-400 disabled:bg-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Variasi Acak Suhu (±°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="2"
                  value={repMaxTempStep}
                  onChange={(e) => {
                    setRepMaxTempStep(Number(e.target.value));
                    setRepPreview(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-800 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Variasi Acak Kelembapan (±%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="5"
                  value={repMaxHumStep}
                  onChange={(e) => {
                    setRepMaxHumStep(Number(e.target.value));
                    setRepPreview(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-800 outline-none focus:border-indigo-400"
                />
              </div>

              <div className="sm:col-span-2 flex flex-col justify-center gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-700">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={repairTempEnabled}
                    onChange={(e) => {
                      setRepairTempEnabled(e.target.checked);
                      setRepPreview(null);
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    Perbaiki Suhu di luar {minTempThreshold}–{maxTempThreshold}°C (
                    <strong>{audit?.summary.outOfRangeTempCount ?? 0}</strong> sampel)
                  </span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={repairHumEnabled}
                    onChange={(e) => {
                      setRepairHumEnabled(e.target.checked);
                      setRepPreview(null);
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    Perbaiki Kelembapan di luar {minHumThreshold}–{maxHumThreshold}% (
                    <strong>{audit?.summary.outOfRangeHumidityCount ?? 0}</strong> sampel)
                  </span>
                </label>
              </div>
            </div>

            {repairExceedsThreshold && (
              <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  Rentang target perbaikan harus berada di dalam batas threshold ({minTempThreshold}
                  –{maxTempThreshold}°C / {minHumThreshold}–{maxHumThreshold}%).
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={cleanRelatedAlerts}
                  onChange={(e) => setCleanRelatedAlerts(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Hapus juga log alert terkait pada rentang tanggal yang diperbaiki</span>
              </label>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={repBusy || !effectiveSensorId || repairExceedsThreshold}
                  onClick={() => void handleRunRepair(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                >
                  {repPreview ? (
                    <>
                      <Shuffle className="h-4 w-4" />
                      Acak Ulang Pratinjau
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" />
                      Pratinjau Perbaikan (Dry Run)
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={
                    repBusy ||
                    !repPreview ||
                    repPreview.readingsRepaired === 0 ||
                    repairExceedsThreshold
                  }
                  onClick={() => void handleRunRepair(false, repPreview?.seedUsed)}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-rose-500/20 transition hover:from-rose-500 hover:to-orange-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Wrench className="h-4 w-4" />
                  {repBusy
                    ? 'Memperbaiki...'
                    : `Terapkan Perbaikan (${repPreview?.readingsRepaired ?? 0} sampel)`}
                </button>
              </div>
            </div>
          </div>

          {/* Repair Before -> After Diff Table OR Current Anomalies Table */}
          {repPreview ? (
            <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
                <div>
                  <h5 className="text-sm font-bold text-slate-900">
                    Pratinjau Perubahan (Sebelum → Sesudah)
                  </h5>
                  <p className="text-xs text-slate-500">
                    Dipindai {repPreview.totalReadingsScanned.toLocaleString('id-ID')} sampel ·{' '}
                    <strong>{repPreview.readingsRepaired.toLocaleString('id-ID')}</strong> akan
                    diperbaiki ({repPreview.tempRepairedCount} suhu,{' '}
                    {repPreview.humidityRepairedCount} kelembapan) · Seed #{repPreview.seedUsed}
                  </p>
                </div>
                {repPreview.readingsRepaired > repPreview.previewChanges.length && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                    Menampilkan {repPreview.previewChanges.length} dari{' '}
                    {repPreview.readingsRepaired.toLocaleString('id-ID')} perubahan
                  </span>
                )}
              </div>

              {repPreview.previewChanges.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    Tidak ada data di luar threshold
                  </p>
                  <p className="text-xs text-slate-400">
                    Seluruh pembacaan pada rentang ini sudah valid.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto max-h-96 overflow-y-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr className="border-b border-slate-200">
                        <th className="px-5 py-3">Tanggal</th>
                        <th className="px-5 py-3">Jam</th>
                        <th className="px-5 py-3">Suhu (°C)</th>
                        <th className="px-5 py-3">Kelembapan (%)</th>
                        <th className="px-5 py-3">Perubahan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {repPreview.previewChanges.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-2.5 font-semibold text-slate-800">
                            {item.dateFormatted}
                          </td>
                          <td className="px-5 py-2.5 text-slate-600">{item.timeFormatted}</td>
                          <td className="px-5 py-2.5">
                            {item.tempChanged ? (
                              <span className="inline-flex items-center gap-1.5">
                                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-rose-700 line-through">
                                  {item.oldTemperature.toFixed(2)}
                                </span>
                                <ArrowRight className="h-3 w-3 text-slate-400" />
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-800">
                                  {item.newTemperature.toFixed(2)}
                                </span>
                              </span>
                            ) : (
                              <span className="text-slate-600">
                                {item.oldTemperature.toFixed(2)}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-2.5">
                            {item.humidityChanged ? (
                              <span className="inline-flex items-center gap-1.5">
                                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-rose-700 line-through">
                                  {item.oldHumidity.toFixed(2)}
                                </span>
                                <ArrowRight className="h-3 w-3 text-slate-400" />
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-800">
                                  {item.newHumidity.toFixed(2)}
                                </span>
                              </span>
                            ) : (
                              <span className="text-slate-600">
                                {item.oldHumidity.toFixed(2)}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-2.5 font-sans">
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                              {item.tempChanged && item.humidityChanged
                                ? 'Suhu & Kelembapan'
                                : item.tempChanged
                                ? 'Hanya Suhu'
                                : 'Hanya Kelembapan'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
                <div>
                  <h5 className="text-sm font-bold text-slate-900">
                    Daftar Pembacaan di Luar Threshold Saat Ini
                  </h5>
                  <p className="text-xs text-slate-500">
                    Klik &ldquo;Pratinjau Perbaikan (Dry Run)&rdquo; untuk melihat nilai pengganti
                    sebelum disimpan ke database.
                  </p>
                </div>
                {audit && audit.totalAnomaliesCount > audit.anomalies.length && (
                  <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
                    Menampilkan {audit.anomalies.length} dari{' '}
                    {audit.totalAnomaliesCount.toLocaleString('id-ID')} anomali
                  </span>
                )}
              </div>

              {!audit || audit.anomalies.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    Semua data berada di dalam batas threshold
                  </p>
                  <p className="text-xs text-slate-400">
                    Tidak ada anomali terdeteksi pada rentang {startDate} s/d {endDate}.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto max-h-96 overflow-y-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr className="border-b border-slate-200">
                        <th className="px-5 py-3">Tanggal</th>
                        <th className="px-5 py-3">Jam</th>
                        <th className="px-5 py-3">Suhu (°C)</th>
                        <th className="px-5 py-3">Kelembapan (%)</th>
                        <th className="px-5 py-3">Keterangan Pelanggaran</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {audit.anomalies.map((row) => (
                        <tr key={row.id} className="hover:bg-rose-50/30">
                          <td className="px-5 py-2.5 font-semibold text-slate-800">
                            {row.dateFormatted}
                          </td>
                          <td className="px-5 py-2.5 text-slate-600">{row.timeFormatted}</td>
                          <td className="px-5 py-2.5">
                            <span
                              className={
                                row.tempOutOfRange
                                  ? 'rounded bg-rose-100 px-2 py-0.5 font-bold text-rose-700'
                                  : 'text-slate-700'
                              }
                            >
                              {row.temperature.toFixed(2)}
                            </span>
                          </td>
                          <td className="px-5 py-2.5">
                            <span
                              className={
                                row.humidityOutOfRange
                                  ? 'rounded bg-rose-100 px-2 py-0.5 font-bold text-rose-700'
                                  : 'text-slate-700'
                              }
                            >
                              {row.humidity.toFixed(2)}
                            </span>
                          </td>
                          <td className="px-5 py-2.5 font-sans">
                            <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">
                              {row.reason}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: DAILY AUDIT TABLE & INLINE EDIT */}
      {activeTab === 'audit' && (
        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Audit Kalender Harian ({startDate} s/d {endDate})
              </h4>
              <p className="text-xs text-slate-500">
                Menampilkan sampel pertama setiap hari (sesuai baris laporan bulanan) beserta status
                threshold dan opsi edit manual.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
              {(
                [
                  { key: 'ALL', label: 'Semua' },
                  { key: 'MISSING', label: 'Hilang' },
                  { key: 'OUT_OF_THRESHOLD', label: 'Anomali' },
                  { key: 'OK', label: 'Normal' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setDayFilter(tab.key)}
                  className={`rounded-lg px-3 py-1 font-semibold transition ${
                    dayFilter === tab.key
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Tanggal</th>
                  <th className="px-5 py-3">Jam</th>
                  <th className="px-5 py-3">Suhu (°C)</th>
                  <th className="px-5 py-3">Kelembapan (%)</th>
                  <th className="px-5 py-3">Sampel</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLoading ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-slate-400">
                      Memuat hasil audit...
                    </td>
                  </tr>
                ) : filteredDailyRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-slate-400">
                      Tidak ada baris yang cocok dengan filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredDailyRows.map((row) => (
                    <tr
                      key={row.dateIso}
                      className={
                        row.status === 'MISSING'
                          ? 'bg-amber-50/35 hover:bg-amber-50/70'
                          : row.status === 'OUT_OF_THRESHOLD'
                          ? 'bg-rose-50/35 hover:bg-rose-50/70'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="px-5 py-3 font-mono font-semibold text-slate-800">
                        {row.dateFormatted}
                      </td>
                      <td className="px-5 py-3 font-mono text-slate-600">
                        {row.firstTimeFormatted}
                      </td>
                      <td className="px-5 py-3 font-mono">
                        {row.firstTemperature !== null ? (
                          <span
                            className={
                              row.firstTempOutOfRange
                                ? 'rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-700'
                                : 'text-slate-800'
                            }
                          >
                            {row.firstTemperature.toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 font-mono">
                        {row.firstHumidity !== null ? (
                          <span
                            className={
                              row.firstHumidityOutOfRange
                                ? 'rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-700'
                                : 'text-slate-800'
                            }
                          >
                            {row.firstHumidity.toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 font-mono text-slate-600">
                        {row.readingCount.toLocaleString('id-ID')}
                        {row.outOfThresholdCount > 0 && (
                          <span className="ml-1.5 text-[11px] font-semibold text-rose-600">
                            ({row.outOfThresholdCount} anomali)
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        {row.status === 'MISSING' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                            Data Hilang
                          </span>
                        )}
                        {row.status === 'OUT_OF_THRESHOLD' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                            Di Luar Threshold
                          </span>
                        )}
                        {row.status === 'OK' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            Normal
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {row.firstReadingId ? (
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setCloneTargetDate(row.dateIso);
                              setClonePreview(null);
                              setActiveTab('clone');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100"
                          >
                            <Copy className="h-3 w-3" />
                            Clone Hari Ini
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Manual Single-Reading Edit Modal */}
      {editingRow && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Edit Pembacaan {editingRow.dateFormatted}
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  Jam {editingRow.firstTimeFormatted} · ID #{editingRow.firstReadingId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSingleEdit} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Suhu (°C) — Threshold {minTempThreshold}–{maxTempThreshold}°C
                </label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={editTemp}
                  onChange={(e) => setEditTemp(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Kelembapan (%) — Threshold {minHumThreshold}–{maxHumThreshold}%
                </label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={editHum}
                  onChange={(e) => setEditHum(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-indigo-400"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  {editSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDataMaintenance;

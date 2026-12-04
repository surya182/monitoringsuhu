import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  FileSpreadsheet,
  Pause,
  Play,
  Radio,
  RefreshCw,
  TableProperties,
  Thermometer,
} from 'lucide-react';
import RealtimeChart from '../components/dashboard/RealtimeChart';
import { useToast } from '../context/ToastContext';
import { sensorService } from '../services/sensorService';
import { signalrService } from '../services/signalrService';
import type {
  DailyChartPoint,
  DailyReadingRow,
  DailyReadingStatus,
  DailyReadingSummary,
  DailySensorDataResponse,
  Sensor,
  TelemetryPoint,
} from '../types';

interface SensorDataProps {
  isLiveConnected: boolean;
}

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

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDateIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function formatWithOffset(
  isoUtc: string,
  offsetHours: number
): { dateFormatted: string; timeFormatted: string; hhmm: string } {
  const utcMs = Date.parse(isoUtc);
  const baseMs = Number.isNaN(utcMs) ? Date.now() : utcMs;
  const shifted = new Date(baseMs + offsetHours * 3600_000);

  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  const mmm = SHORT_MONTHS[shifted.getUTCMonth()] ?? 'Jan';
  const yy = String(shifted.getUTCFullYear()).slice(-2);

  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  const ss = String(shifted.getUTCSeconds()).padStart(2, '0');

  return {
    dateFormatted: `${dd}-${mmm}-${yy}`,
    timeFormatted: `${hh}:${mm}:${ss}`,
    hhmm: `${hh}:${mm}`,
  };
}

function resolveStatus(
  temperature: number,
  humidity: number,
  tempThreshold: number | null,
  humidityThreshold: number | null
): { isTempAlert: boolean; isHumidityAlert: boolean; status: DailyReadingStatus } {
  const isTempAlert = tempThreshold !== null && temperature >= tempThreshold;
  const isHumidityAlert = humidityThreshold !== null && humidity >= humidityThreshold;

  const isCritical =
    (tempThreshold !== null && temperature >= tempThreshold + 2) ||
    (humidityThreshold !== null && humidity >= humidityThreshold + 5);

  if (isCritical) {
    return { isTempAlert, isHumidityAlert, status: 'CRITICAL' };
  }
  if (isTempAlert || isHumidityAlert) {
    return { isTempAlert, isHumidityAlert, status: 'WARNING' };
  }
  return { isTempAlert, isHumidityAlert, status: 'NORMAL' };
}

const SensorData: React.FC<SensorDataProps> = ({ isLiveConnected }) => {
  const { pushToast } = useToast();

  const [todayIso] = useState<string>(() => getLocalTodayIso());
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [selectedSensorId, setSelectedSensorId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalTodayIso());

  // Query filters & pagination
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [sort, setSort] = useState<'desc' | 'asc'>('desc');
  const [statusFilter, setStatusFilter] = useState<'all' | 'normal' | 'alert'>('all');
  const [startTime, setStartTime] = useState<string>('');
  const [endTime, setEndTime] = useState<string>('');
  const [refreshTick, setRefreshTick] = useState<number>(0);

  // Live streaming controls (active only when Today is selected)
  const [livePaused, setLivePaused] = useState<boolean>(false);
  const [pendingLiveCount, setPendingLiveCount] = useState<number>(0);

  // Loaded daily data
  const [meta, setMeta] = useState<Omit<
    DailySensorDataResponse,
    'summary' | 'chartPoints' | 'items'
  > | null>(null);
  const [summary, setSummary] = useState<DailyReadingSummary | null>(null);
  const [chartPoints, setChartPoints] = useState<DailyChartPoint[]>([]);
  const [items, setItems] = useState<DailyReadingRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadedChartKeyRef = useRef<string>('');
  const liveRowCounterRef = useRef<number>(-1);

  // Load sensor list on mount
  useEffect(() => {
    let active = true;
    void sensorService.getSensors().then((res) => {
      if (!active) return;
      setSensors(res.data);
      if (res.data.length > 0) {
        const primary = res.data.find((s) => s.isActive) ?? res.data[0];
        setSelectedSensorId(primary.id);
      } else {
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedSensor = useMemo(
    () => sensors.find((s) => s.id === selectedSensorId) ?? null,
    [sensors, selectedSensorId]
  );

  // Fetch selected day's readings (with chart caching across page changes)
  useEffect(() => {
    if (!selectedSensorId || !selectedDate) return;
    let active = true;
    const chartKey = `${selectedSensorId}|${selectedDate}|${refreshTick}`;
    const shouldFetchChart = loadedChartKeyRef.current !== chartKey;

    void sensorService
      .getDailyReadings(selectedSensorId, {
        date: selectedDate,
        page,
        pageSize,
        sort,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
        status: statusFilter,
        includeChart: shouldFetchChart,
      })
      .then((res) => {
        if (!active) return;
        const {
          summary: nextSummary,
          chartPoints: nextChart,
          items: nextItems,
          ...restMeta
        } = res;
        setMeta(restMeta);
        setSummary(nextSummary);
        setItems(nextItems);
        if (shouldFetchChart) {
          setChartPoints(nextChart);
          loadedChartKeyRef.current = chartKey;
        }
        setPendingLiveCount(0);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'Gagal memuat data sensor harian dari server.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    selectedSensorId,
    selectedDate,
    page,
    pageSize,
    sort,
    startTime,
    endTime,
    statusFilter,
    refreshTick,
  ]);

  const isViewingToday = meta?.isToday ?? selectedDate === todayIso;

  // Live SignalR updates ONLY when Today is selected
  useEffect(() => {
    if (!isViewingToday || !selectedSensorId) return;

    return signalrService.subscribeReadings((update) => {
      const matchesSensorId =
        update.sensorId &&
        update.sensorId.toLowerCase() === selectedSensorId.toLowerCase();
      const matchesPort =
        selectedSensor?.serialPort &&
        update.portName &&
        update.portName.toLowerCase() === selectedSensor.serialPort.toLowerCase();

      if (!matchesSensorId && !matchesPort) {
        return;
      }

      const offsetHours = meta?.timezoneOffsetHours ?? 8;
      const tempThreshold = meta?.tempThreshold ?? selectedSensor?.tempThreshold ?? null;
      const humThreshold = meta?.humidityThreshold ?? selectedSensor?.humidityThreshold ?? null;

      const tsIso = update.timestamp || new Date().toISOString();
      const { dateFormatted, timeFormatted, hhmm } = formatWithOffset(tsIso, offsetHours);
      const temp = Number(update.temperature.toFixed(2));
      const hum = Number(update.humidity.toFixed(2));
      const { isTempAlert, isHumidityAlert, status } = resolveStatus(
        temp,
        hum,
        tempThreshold,
        humThreshold
      );

      // Always keep daily KPI summary & daily trend chart live
      setSummary((prev) => {
        if (!prev) {
          return {
            totalReadings: 1,
            alertReadingsCount: status === 'NORMAL' ? 0 : 1,
            latestTemp: temp,
            latestHumidity: hum,
            latestTimeFormatted: timeFormatted,
            firstTimeFormatted: timeFormatted,
            avgTemp: temp,
            minTemp: temp,
            maxTemp: temp,
            avgHumidity: hum,
            minHumidity: hum,
            maxHumidity: hum,
          };
        }

        const nextTotal = prev.totalReadings + 1;
        const nextAvgTemp =
          prev.avgTemp !== null
            ? Number(((prev.avgTemp * prev.totalReadings + temp) / nextTotal).toFixed(2))
            : temp;
        const nextAvgHum =
          prev.avgHumidity !== null
            ? Number(((prev.avgHumidity * prev.totalReadings + hum) / nextTotal).toFixed(2))
            : hum;

        return {
          totalReadings: nextTotal,
          alertReadingsCount: prev.alertReadingsCount + (status === 'NORMAL' ? 0 : 1),
          latestTemp: temp,
          latestHumidity: hum,
          latestTimeFormatted: timeFormatted,
          firstTimeFormatted: prev.firstTimeFormatted ?? timeFormatted,
          avgTemp: nextAvgTemp,
          minTemp: prev.minTemp !== null ? Math.min(prev.minTemp, temp) : temp,
          maxTemp: prev.maxTemp !== null ? Math.max(prev.maxTemp, temp) : temp,
          avgHumidity: nextAvgHum,
          minHumidity: prev.minHumidity !== null ? Math.min(prev.minHumidity, hum) : hum,
          maxHumidity: prev.maxHumidity !== null ? Math.max(prev.maxHumidity, hum) : hum,
        };
      });

      setChartPoints((prev) => [...prev, { timeFormatted, temp, hum }].slice(-300));

      // Respect active filters before updating table rows
      if (startTime && hhmm < startTime) return;
      if (endTime && hhmm > endTime) return;
      if (statusFilter === 'alert' && status === 'NORMAL') return;
      if (statusFilter === 'normal' && status !== 'NORMAL') return;

      if (!livePaused && page === 1 && sort === 'desc') {
        const liveRow: DailyReadingRow = {
          id: liveRowCounterRef.current--,
          timestampUtc: tsIso,
          dateFormatted,
          timeFormatted,
          temperature: temp,
          humidity: hum,
          isTempAlert,
          isHumidityAlert,
          status,
          isLiveNew: true,
        };

        setItems((prev) => [liveRow, ...prev].slice(0, pageSize));
        setMeta((prev) => {
          if (!prev) return prev;
          const nextFiltered = prev.totalFilteredCount + 1;
          return {
            ...prev,
            totalFilteredCount: nextFiltered,
            totalPages: Math.max(1, Math.ceil(nextFiltered / prev.pageSize)),
          };
        });
      } else {
        setPendingLiveCount((prev) => prev + 1);
      }
    });
  }, [
    isViewingToday,
    selectedSensorId,
    selectedSensor,
    meta?.timezoneOffsetHours,
    meta?.tempThreshold,
    meta?.humidityThreshold,
    startTime,
    endTime,
    statusFilter,
    livePaused,
    page,
    pageSize,
    sort,
  ]);

  const handleChangeDate = (nextDate: string) => {
    if (!nextDate) return;
    setLoading(true);
    setSelectedDate(nextDate);
    setPage(1);
    setPendingLiveCount(0);
  };

  const handleRefresh = () => {
    setLoading(true);
    setPendingLiveCount(0);
    setRefreshTick((prev) => prev + 1);
  };

  const handleShowPendingLive = () => {
    setLivePaused(false);
    setSort('desc');
    setPage(1);
    setLoading(true);
    setPendingLiveCount(0);
    setRefreshTick((prev) => prev + 1);
  };

  const handleExportCsv = () => {
    if (!selectedSensorId) return;
    const url = sensorService.getDailyCsvUrl(selectedSensorId, {
      date: selectedDate,
      startTime: startTime || undefined,
      endTime: endTime || undefined,
      status: statusFilter,
    });
    const link = document.createElement('a');
    link.href = url;
    link.download = `data-sensor-${selectedDate}.csv`;
    link.click();

    pushToast({
      variant: 'success',
      title: 'Mengunduh CSV',
      description: `Mengekspor data sensor tanggal ${selectedDate}.`,
    });
  };

  const chartSeries = useMemo<TelemetryPoint[]>(
    () =>
      chartPoints.map((pt) => ({
        timestamp: pt.timeFormatted,
        temp: pt.temp,
        hum: pt.hum,
      })),
    [chartPoints]
  );

  const isNextDayDisabled = selectedDate >= todayIso;
  const totalPages = meta?.totalPages ?? 1;
  const totalFilteredCount = meta?.totalFilteredCount ?? items.length;
  const startRowNumber = totalFilteredCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRowNumber = Math.min(page * pageSize, totalFilteredCount);

  return (
    <div className="space-y-6">
      {/* Top Filter & Date Navigation Toolbar */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <TableProperties className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Data Sensor Per Hari
                </h3>
                {isViewingToday ? (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                      isLiveConnected && !livePaused
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                        : 'bg-amber-50 text-amber-700 ring-amber-200'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isLiveConnected && !livePaused
                          ? 'bg-emerald-500 animate-ping'
                          : 'bg-amber-500'
                      }`}
                    />
                    {livePaused
                      ? 'Live Dijeda'
                      : isLiveConnected
                        ? 'LIVE REALTIME (Hari Ini)'
                        : 'Hari Ini (SignalR Offline)'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                    <Calendar className="h-3 w-3" />
                    Data Historis ({meta?.dateFormatted ?? selectedDate})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {isViewingToday
                  ? 'Menampilkan pembacaan hari ini dan otomatis memperbarui secara real-time saat data baru masuk.'
                  : 'Menampilkan seluruh arsip pembacaan sensor untuk tanggal yang dipilih.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isViewingToday && (
              <button
                type="button"
                onClick={() => setLivePaused((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                {livePaused ? (
                  <>
                    <Play className="h-3.5 w-3.5 text-emerald-600" />
                    Lanjutkan Live
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5 text-amber-600" />
                    Jeda Live
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!selectedSensorId}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
          </div>
        </div>

        {/* Date Picker & Filter Controls */}
        <div className="grid grid-cols-1 gap-3.5 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Sensor
            </label>
            <select
              value={selectedSensorId}
              onChange={(e) => {
                setLoading(true);
                setSelectedSensorId(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
            >
              {sensors.length === 0 && <option value="">Belum ada sensor</option>}
              {sensors.map((sensor) => (
                <option key={sensor.id} value={sensor.id}>
                  {sensor.name} ({sensor.serialPort})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-4">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Pilih Tanggal
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleChangeDate(shiftDateIso(selectedDate, -1))}
                className="inline-flex h-[34px] w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
                title="Hari sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="date"
                max={todayIso}
                value={selectedDate}
                onChange={(e) => handleChangeDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-800 outline-none focus:border-indigo-400"
              />
              <button
                type="button"
                disabled={isNextDayDisabled}
                onClick={() => handleChangeDate(shiftDateIso(selectedDate, 1))}
                className="inline-flex h-[34px] w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                title="Hari berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={selectedDate === todayIso}
                onClick={() => handleChangeDate(todayIso)}
                className="inline-flex h-[34px] shrink-0 items-center rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Hari Ini
              </button>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Rentang Jam
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="time"
                value={startTime}
                onChange={(e) => {
                  setLoading(true);
                  setStartTime(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-800 outline-none focus:border-indigo-400"
                title="Dari jam"
              />
              <span className="text-slate-400">-</span>
              <input
                type="time"
                value={endTime}
                onChange={(e) => {
                  setLoading(true);
                  setEndTime(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-800 outline-none focus:border-indigo-400"
                title="Sampai jam"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Status Threshold
            </label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setLoading(true);
                setStatusFilter(e.target.value as 'all' | 'normal' | 'alert');
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
            >
              <option value="all">Semua Status</option>
              <option value="normal">Normal</option>
              <option value="alert">Melebihi Threshold</option>
            </select>
          </div>

          <div className="lg:col-span-1">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Urutan
            </label>
            <select
              value={sort}
              onChange={(e) => {
                setLoading(true);
                setSort(e.target.value as 'desc' | 'asc');
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-400"
            >
              <option value="desc">Terbaru</option>
              <option value="asc">Terlama</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Daily Summary KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Pembacaan ({meta?.dateFormatted ?? selectedDate})</span>
            <Activity className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {(summary?.totalReadings ?? 0).toLocaleString('id-ID')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {summary && summary.alertReadingsCount > 0 ? (
              <span className="font-semibold text-rose-600">
                {summary.alertReadingsCount.toLocaleString('id-ID')} pembacaan melebihi threshold
              </span>
            ) : (
              <span className="text-emerald-600">Semua pembacaan dalam batas normal</span>
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{isViewingToday ? 'Suhu Terbaru / Rata-rata' : 'Rata-rata Suhu Harian'}</span>
            <Thermometer className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {isViewingToday
                ? summary?.latestTemp !== null && summary?.latestTemp !== undefined
                  ? `${summary.latestTemp.toFixed(2)}°C`
                  : '—'
                : summary?.avgTemp !== null && summary?.avgTemp !== undefined
                  ? `${summary.avgTemp.toFixed(2)}°C`
                  : '—'}
            </span>
            {isViewingToday && summary?.avgTemp !== null && summary?.avgTemp !== undefined && (
              <span className="text-xs text-slate-400">avg {summary.avgTemp.toFixed(2)}°</span>
            )}
          </div>
          <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
            Min {summary?.minTemp?.toFixed(2) ?? '-'} · Max {summary?.maxTemp?.toFixed(2) ?? '-'} °C
            {meta?.tempThreshold ? ` · Batas ≤ ${meta.tempThreshold}°C` : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              {isViewingToday ? 'Kelembapan Terbaru / Rata-rata' : 'Rata-rata Kelembapan Harian'}
            </span>
            <Droplets className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {isViewingToday
                ? summary?.latestHumidity !== null && summary?.latestHumidity !== undefined
                  ? `${summary.latestHumidity.toFixed(2)}%`
                  : '—'
                : summary?.avgHumidity !== null && summary?.avgHumidity !== undefined
                  ? `${summary.avgHumidity.toFixed(2)}%`
                  : '—'}
            </span>
            {isViewingToday &&
              summary?.avgHumidity !== null &&
              summary?.avgHumidity !== undefined && (
                <span className="text-xs text-slate-400">
                  avg {summary.avgHumidity.toFixed(2)}%
                </span>
              )}
          </div>
          <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
            Min {summary?.minHumidity?.toFixed(2) ?? '-'} · Max{' '}
            {summary?.maxHumidity?.toFixed(2) ?? '-'} %
            {meta?.humidityThreshold ? ` · Batas ≤ ${meta.humidityThreshold}%` : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Rentang Waktu Terekam</span>
            <Clock className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
            {summary?.firstTimeFormatted && summary?.latestTimeFormatted
              ? `${summary.firstTimeFormatted} – ${summary.latestTimeFormatted}`
              : 'Belum ada data'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {meta?.sensorName ?? selectedSensor?.name ?? 'Sensor'} · UTC+
            {meta?.timezoneOffsetHours ?? 8}
          </p>
        </div>
      </section>

      {/* Daily Trend Chart */}
      {chartSeries.length > 0 && (
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Grafik Suhu &amp; Kelembapan — {meta?.dateFormatted ?? selectedDate}
              </h4>
              <p className="text-xs text-slate-500">
                {isViewingToday
                  ? 'Tren harian hari ini dengan pembaruan real-time otomatis.'
                  : `Ringkasan kurva pembacaan sepanjang hari (${chartSeries.length} titik sampel).`}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                Suhu (°C)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                Kelembapan (% RH)
              </span>
            </div>
          </div>
          <RealtimeChart
            data={chartSeries}
            tempThreshold={meta?.tempThreshold ?? selectedSensor?.tempThreshold}
          />
        </section>
      )}

      {/* Per-Day Paginated Readings Table */}
      <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-slate-900">
                Tabel Pembacaan Sensor ({meta?.dateFormatted ?? selectedDate})
              </h4>
              {isViewingToday && isLiveConnected && !livePaused && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  <Radio className="h-3 w-3" />
                  AUTO-UPDATE
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Menampilkan{' '}
              <strong className="font-mono text-slate-700">
                {startRowNumber.toLocaleString('id-ID')}–{endRowNumber.toLocaleString('id-ID')}
              </strong>{' '}
              dari{' '}
              <strong className="font-mono text-slate-700">
                {totalFilteredCount.toLocaleString('id-ID')}
              </strong>{' '}
              pembacaan.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="text-slate-500">Baris/halaman:</label>
            <select
              value={pageSize}
              onChange={(e) => {
                setLoading(true);
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-700 outline-none focus:border-indigo-400"
            >
              {[25, 50, 100, 200].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Pending Live Data Notification Bar (shown when on page 2+ or paused) */}
        {isViewingToday && pendingLiveCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50/80 px-6 py-2.5 text-xs text-emerald-900">
            <span className="font-medium">
              <strong>+{pendingLiveCount}</strong> data real-time baru masuk sejak halaman ini dimuat.
            </span>
            <button
              type="button"
              onClick={handleShowPendingLive}
              className="rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-500"
            >
              Tampilkan Data Terbaru
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">No</th>
                <th className="px-5 py-3">Tanggal</th>
                <th className="px-5 py-3">Jam</th>
                <th className="px-5 py-3">Suhu (°C)</th>
                <th className="px-5 py-3">Kelembapan (% RH)</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center font-sans text-slate-400">
                    Memuat data sensor tanggal {selectedDate}...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center font-sans">
                    <TableProperties className="mx-auto h-9 w-9 text-slate-300" />
                    <p className="mt-2 font-semibold text-slate-600">
                      Tidak ada pembacaan sensor pada tanggal {meta?.dateFormatted ?? selectedDate}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {isViewingToday
                        ? 'Menunggu data real-time dari sensor...'
                        : 'Coba pilih tanggal lain atau ubah filter jam/status.'}
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((row, index) => (
                  <tr
                    key={`${row.id}-${row.timeFormatted}-${index}`}
                    className={`transition-colors ${
                      row.isLiveNew && index === 0
                        ? 'bg-emerald-50/70'
                        : row.status === 'CRITICAL'
                          ? 'bg-rose-50/40 hover:bg-rose-50/70'
                          : row.status === 'WARNING'
                            ? 'bg-amber-50/35 hover:bg-amber-50/65'
                            : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="px-5 py-2.5 text-slate-400">
                      {startRowNumber + index}
                    </td>
                    <td className="px-5 py-2.5 font-semibold text-slate-700">
                      {row.dateFormatted}
                    </td>
                    <td className="px-5 py-2.5 text-slate-700">
                      <span className="inline-flex items-center gap-1.5">
                        {row.timeFormatted}
                        {row.isLiveNew && index === 0 && (
                          <span className="rounded bg-emerald-600 px-1.5 py-0.5 font-sans text-[9px] font-bold uppercase tracking-wider text-white">
                            LIVE
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-5 py-2.5">
                      <span
                        className={
                          row.isTempAlert
                            ? 'rounded bg-rose-100 px-2 py-0.5 font-bold text-rose-700'
                            : 'font-semibold text-slate-900'
                        }
                      >
                        {row.temperature.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-5 py-2.5">
                      <span
                        className={
                          row.isHumidityAlert
                            ? 'rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-800'
                            : 'font-semibold text-slate-900'
                        }
                      >
                        {row.humidity.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 font-sans">
                      {row.status === 'CRITICAL' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                          Kritis
                        </span>
                      ) : row.status === 'WARNING' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          Waspada
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Normal
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-6 py-3.5 text-xs">
          <span className="text-slate-500">
            Halaman <strong className="font-mono text-slate-800">{page}</strong> dari{' '}
            <strong className="font-mono text-slate-800">{totalPages}</strong>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => {
                setLoading(true);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Awal
            </button>
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.max(1, p - 1));
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.min(totalPages, p + 1));
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => {
                setLoading(true);
                setPage(totalPages);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Akhir
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default SensorData;

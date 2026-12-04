import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Cable,
  CheckCircle2,
  Droplets,
  MapPin,
  Pause,
  Play,
  Radio,
  RefreshCw,
  TableProperties,
  Thermometer,
  Usb,
  WifiOff,
} from 'lucide-react';
import RealtimeChart from '../components/dashboard/RealtimeChart';
import { useToast } from '../context/ToastContext';
import { ConfigService } from '../services/ConfigService';
import { sensorService } from '../services/sensorService';
import { signalrService } from '../services/signalrService';
import type { DeviceConfig, RoutePath, Sensor, TelemetryPoint } from '../types';

interface DashboardProps {
  alertCount: number;
  isLiveConnected: boolean;
  onNavigate: (path: RoutePath) => void;
}

interface RealtimeFeedRow {
  id: string;
  timestamp: string;
  portName: string;
  sensorName: string;
  temp: number;
  hum: number;
  isLive: boolean;
}

const DEFAULT_SENSOR: Sensor = {
  id: 'dc-main-sensor',
  name: 'Data Center Environmental Sensor',
  serialPort: 'COM1',
  baudRate: 9600,
  location: 'DRC Server Room • Main Hall',
  tempThreshold: 27,
  humidityThreshold: 60,
  isActive: true,
  currentTemp: 22.8,
  currentHumidity: 47.2,
};

function formatTime(date: Date): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatFraming(config: DeviceConfig | null): string {
  const dataBits = config?.dataBits ?? 8;
  const parityChar = config?.parity === 1 ? 'O' : config?.parity === 2 ? 'E' : 'N';
  const stopBits = config?.stopBits ?? 1;
  return `${dataBits}${parityChar}${stopBits}`;
}

function generateInitialSeries(baseTemp: number, baseHum: number): TelemetryPoint[] {
  const points: TelemetryPoint[] = [];
  const now = Date.now();
  let t = baseTemp;
  let h = baseHum;

  for (let i = 14; i >= 0; i--) {
    t = Number((t + (Math.random() - 0.5) * 0.4).toFixed(1));
    h = Number((h + (Math.random() - 0.5) * 0.8).toFixed(1));
    points.push({
      timestamp: formatTime(new Date(now - i * 3000)),
      temp: t,
      hum: h,
    });
  }
  return points;
}

const Dashboard: React.FC<DashboardProps> = ({
  alertCount,
  isLiveConnected,
  onNavigate,
}) => {
  const { pushToast } = useToast();
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [availablePorts, setAvailablePorts] = useState<string[]>([]);
  const [activeConfig, setActiveConfig] = useState<DeviceConfig | null>(null);
  const [workerConnected, setWorkerConnected] = useState(false);
  const [selectingPort, setSelectingPort] = useState<string | null>(null);
  const [scanningPorts, setScanningPorts] = useState(false);

  const [series, setSeries] = useState<TelemetryPoint[]>([]);
  const [realtimeFeed, setRealtimeFeed] = useState<RealtimeFeedRow[]>([]);
  const feedIdCounterRef = useRef<number>(1);
  const [liveReading, setLiveReading] = useState<{
    temp: number;
    hum: number;
    lastUpdated: string;
    hasReceivedLive: boolean;
  }>({
    temp: 22.8,
    hum: 47.2,
    lastUpdated: '',
    hasReceivedLive: false,
  });

  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [isStreaming, setIsStreaming] = useState(true);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    const [sensorsRes, portsRes] = await Promise.all([
      sensorService.getSensors(),
      ConfigService.getAvailablePorts(),
    ]);

    setSensors(sensorsRes.data);
    setAvailablePorts(portsRes.data.ports);
    setActiveConfig(portsRes.data.activeConfig);
    setWorkerConnected(portsRes.data.workerConnected);
    setIsDemoMode(sensorsRes.isDemo && portsRes.isDemo);

    const activePort = portsRes.data.activeConfig?.portName;
    const primary =
      (activePort
        ? sensorsRes.data.find(
            (s) => s.serialPort.toLowerCase() === activePort.toLowerCase()
          )
        : undefined) ??
      sensorsRes.data.find((s) => s.isActive) ??
      sensorsRes.data[0] ??
      DEFAULT_SENSOR;

    const baseTemp = primary.currentTemp ?? 22.8;
    const baseHum = primary.currentHumidity ?? 47.2;

    if (!sensorsRes.isDemo && primary.id && primary.id !== DEFAULT_SENSOR.id) {
      try {
        const recentDesc = await sensorService.getSensorHistory(primary.id, {
          limit: 50,
          sort: 'desc',
        });
        if (recentDesc.length > 0) {
          const recentAsc = [...recentDesc].reverse();
          const chartSlice = recentAsc.slice(-25);
          setSeries(
            chartSlice.map((r) => ({
              timestamp: formatTime(new Date(r.timestamp)),
              temp: Number(r.temperature.toFixed(1)),
              hum: Number(r.humidity.toFixed(1)),
            }))
          );
          setRealtimeFeed(
            recentDesc.map((r, idx) => ({
              id: String(r.id ?? `hist-${idx}`),
              timestamp: formatTime(new Date(r.timestamp)),
              portName: primary.serialPort,
              sensorName: primary.name,
              temp: Number(r.temperature.toFixed(2)),
              hum: Number(r.humidity.toFixed(2)),
              isLive: false,
            }))
          );
          const latest = recentDesc[0];
          setLiveReading({
            temp: Number(latest.temperature.toFixed(1)),
            hum: Number(latest.humidity.toFixed(1)),
            lastUpdated: formatTime(new Date(latest.timestamp)),
            hasReceivedLive: true,
          });
          setLoading(false);
          return;
        }
      } catch {
        // Ignore history fetch errors and fall back to current state
      }
    }

    const fallbackSeries = generateInitialSeries(baseTemp, baseHum);
    setSeries((prev) => (prev.length > 0 ? prev : fallbackSeries));
    setRealtimeFeed((prev) =>
      prev.length > 0
        ? prev
        : [...fallbackSeries].reverse().map((pt, idx) => ({
            id: `sim-init-${idx}`,
            timestamp: pt.timestamp,
            portName: primary.serialPort,
            sensorName: primary.name,
            temp: pt.temp,
            hum: pt.hum,
            isLive: false,
          }))
    );
    setLiveReading((prev) =>
      prev.hasReceivedLive
        ? prev
        : {
            temp: baseTemp,
            hum: baseHum,
            lastUpdated: formatTime(new Date()),
            hasReceivedLive: false,
          }
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const handleScanPorts = useCallback(async () => {
    setScanningPorts(true);
    try {
      const { data, isDemo } = await ConfigService.getAvailablePorts();
      setAvailablePorts(data.ports);
      setActiveConfig(data.activeConfig);
      setWorkerConnected(data.workerConnected);
      pushToast({
        variant: 'info',
        title: 'Pemindaian port selesai',
        description: isDemo
          ? 'Backend offline — tidak dapat memindai port serial host.'
          : data.ports.length > 0
            ? `${data.ports.length} port aktif terdeteksi: ${data.ports.join(', ')}`
            : 'Tidak ada port serial aktif yang terdeteksi saat ini.',
      });
    } finally {
      setScanningPorts(false);
    }
  }, [pushToast]);

  const handleSelectPort = async (portName: string) => {
    setSelectingPort(portName);
    try {
      const matchedSensor = sensors.find(
        (s) => s.serialPort.toLowerCase() === portName.toLowerCase()
      );
      const { data, isDemo } = await ConfigService.selectActivePort(portName, {
        deviceName: matchedSensor?.name || `Data Center Sensor (${portName})`,
        baudRate: matchedSensor?.baudRate ?? activeConfig?.baudRate ?? 9600,
        dataBits: activeConfig?.dataBits ?? 8,
        parity: activeConfig?.parity ?? 0,
        stopBits: activeConfig?.stopBits ?? 1,
      });

      setActiveConfig(data);
      setSeries([]);
      setRealtimeFeed([]);
      setLiveReading((prev) => ({ ...prev, hasReceivedLive: false }));

      pushToast({
        variant: 'success',
        title: `Port ${portName} dipilih`,
        description: isDemo
          ? `Memantau ${portName} pada mode lokal.`
          : `DCEMS Worker diarahkan untuk memantau sensor pada port ${portName}.`,
      });
    } finally {
      setSelectingPort(null);
    }
  };

  // Resolve the single Data Center sensor to display
  const activeSensor = useMemo<Sensor>(() => {
    const port = activeConfig?.portName;
    const matched =
      (port
        ? sensors.find((s) => s.serialPort.toLowerCase() === port.toLowerCase())
        : undefined) ??
      sensors.find((s) => s.isActive) ??
      sensors[0];

    if (matched) {
      return {
        ...matched,
        serialPort: port || matched.serialPort,
        baudRate: activeConfig?.baudRate ?? matched.baudRate,
        currentTemp: liveReading.temp,
        currentHumidity: liveReading.hum,
        lastUpdated: liveReading.lastUpdated,
      };
    }

    return {
      ...DEFAULT_SENSOR,
      name: activeConfig?.deviceName || DEFAULT_SENSOR.name,
      serialPort: port || DEFAULT_SENSOR.serialPort,
      baudRate: activeConfig?.baudRate ?? DEFAULT_SENSOR.baudRate,
      currentTemp: liveReading.temp,
      currentHumidity: liveReading.hum,
      lastUpdated: liveReading.lastUpdated,
    };
  }, [sensors, activeConfig, liveReading]);

  // Listen to real SignalR sensor readings
  useEffect(() => {
    return signalrService.subscribeReadings((update) => {
      const targetPort = activeConfig?.portName;
      if (
        targetPort &&
        update.portName &&
        update.portName.toLowerCase() !== targetPort.toLowerCase()
      ) {
        return;
      }

      const ts = formatTime(new Date(update.timestamp || Date.now()));
      const temp = Number(update.temperature.toFixed(1));
      const hum = Number(update.humidity.toFixed(1));
      const exactTemp = Number(update.temperature.toFixed(2));
      const exactHum = Number(update.humidity.toFixed(2));

      setLiveReading({
        temp,
        hum,
        lastUpdated: ts,
        hasReceivedLive: true,
      });

      setSeries((prev) => [...prev, { timestamp: ts, temp, hum }].slice(-25));
      setRealtimeFeed((prev) =>
        [
          {
            id: `live-${Date.now()}-${feedIdCounterRef.current++}`,
            timestamp: ts,
            portName: update.portName || targetPort || activeConfig?.portName || 'COM1',
            sensorName: update.deviceName || activeConfig?.deviceName || 'Data Center Sensor',
            temp: exactTemp,
            hum: exactHum,
            isLive: true,
          },
          ...prev,
        ].slice(0, 50)
      );
    });
  }, [activeConfig?.portName, activeConfig?.deviceName]);

  // Listen to live port list broadcasts from Worker via SignalR
  useEffect(() => {
    return signalrService.subscribePorts((ports) => {
      setAvailablePorts(ports);
      setWorkerConnected(true);
    });
  }, []);

  // Gentle live telemetry simulation ONLY when backend SignalR is offline
  useEffect(() => {
    if (isLiveConnected || !isStreaming || loading) return;

    const timer = window.setInterval(() => {
      const ts = formatTime(new Date());
      setLiveReading((prev) => {
        const nextT = Number(
          Math.max(17, Math.min(35, prev.temp + (Math.random() - 0.49) * 0.35)).toFixed(1)
        );
        const nextH = Number(
          Math.max(32, Math.min(72, prev.hum + (Math.random() - 0.5) * 0.7)).toFixed(1)
        );

        setSeries((prevSeries) =>
          [...prevSeries, { timestamp: ts, temp: nextT, hum: nextH }].slice(-25)
        );
        setRealtimeFeed((prevFeed) =>
          [
            {
              id: `sim-${Date.now()}-${feedIdCounterRef.current++}`,
              timestamp: ts,
              portName: activeSensor.serialPort,
              sensorName: activeSensor.name,
              temp: nextT,
              hum: nextH,
              isLive: true,
            },
            ...prevFeed,
          ].slice(0, 50)
        );

        return {
          temp: nextT,
          hum: nextH,
          lastUpdated: ts,
          hasReceivedLive: false,
        };
      });
    }, 2800);

    return () => window.clearInterval(timer);
  }, [isLiveConnected, isStreaming, loading, activeSensor.serialPort, activeSensor.name]);

  const tempRange = useMemo(() => {
    if (series.length === 0) {
      return { min: liveReading.temp, max: liveReading.temp };
    }
    const vals = series.map((p) => p.temp);
    return {
      min: Math.min(...vals),
      max: Math.max(...vals),
    };
  }, [series, liveReading.temp]);

  const displayedPorts = useMemo(() => {
    const map = new Map<string, { port: string; detected: boolean; sensorName?: string }>();
    availablePorts.forEach((port) => {
      const matched = sensors.find(
        (s) => s.serialPort.toLowerCase() === port.toLowerCase()
      );
      map.set(port.toUpperCase(), {
        port,
        detected: true,
        sensorName: matched?.name,
      });
    });

    if (activeConfig?.portName && !map.has(activeConfig.portName.toUpperCase())) {
      const matched = sensors.find(
        (s) => s.serialPort.toLowerCase() === activeConfig.portName.toLowerCase()
      );
      map.set(activeConfig.portName.toUpperCase(), {
        port: activeConfig.portName,
        detected: false,
        sensorName: matched?.name || activeConfig.deviceName,
      });
    }

    return Array.from(map.values());
  }, [availablePorts, activeConfig, sensors]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 rounded-2xl bg-white border border-slate-200/70" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-white border border-slate-200/70" />
          ))}
        </div>
        <div className="h-[460px] rounded-3xl bg-white border border-slate-200/70" />
      </div>
    );
  }

  const temp = activeSensor.currentTemp ?? 22.8;
  const hum = activeSensor.currentHumidity ?? 47.2;
  const tempRatio = Math.min(100, Math.round((temp / activeSensor.tempThreshold) * 100));
  const humRatio = Math.min(100, Math.round((hum / activeSensor.humidityThreshold) * 100));
  const isTempWarning = activeSensor.isActive && temp >= activeSensor.tempThreshold * 0.92;
  const isTempCritical = activeSensor.isActive && temp >= activeSensor.tempThreshold;
  const isHumHigh = activeSensor.isActive && hum >= activeSensor.humidityThreshold;

  return (
    <div className="space-y-6">
      {/* Active Serial Port Selector */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <Usb className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Pilih Port Serial Aktif untuk Monitoring
                </h3>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    workerConnected
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : isLiveConnected
                        ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Radio className="h-3 w-3" />
                  {workerConnected
                    ? 'Worker Terhubung'
                    : isLiveConnected
                      ? 'API Terhubung'
                      : 'Mode Offline'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Pilih port COM/serial yang terdeteksi untuk menentukan sensor data center yang dipantau.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleScanPorts()}
              disabled={scanningPorts}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-200 hover:text-indigo-600 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${scanningPorts ? 'animate-spin' : ''}`} />
              {scanningPorts ? 'Memindai...' : 'Scan Port'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/settings')}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
            >
              Pengaturan <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-4">
          {displayedPorts.length > 0 ? (
            <div className="flex flex-wrap gap-2.5">
              {displayedPorts.map(({ port, detected, sensorName }) => {
                const isSelected =
                  activeConfig?.portName?.toLowerCase() === port.toLowerCase();
                const isBusy = selectingPort === port;

                return (
                  <button
                    key={port}
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSelectPort(port)}
                    className={`group flex items-center gap-3 rounded-2xl border px-4 py-2.5 text-left transition-all ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/70 ring-4 ring-indigo-500/10'
                        : 'border-slate-200/90 bg-slate-50/60 hover:border-indigo-300 hover:bg-white'
                    }`}
                  >
                    <span
                      className={`flex h-2.5 w-2.5 rounded-full ${
                        detected
                          ? isSelected
                            ? 'bg-emerald-500 animate-pulse'
                            : 'bg-emerald-500'
                          : 'bg-amber-400'
                      }`}
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {port}
                        </span>
                        {isSelected ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                            <CheckCircle2 className="h-3 w-3" />
                            Dipantau
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            {isBusy ? 'Mengaktifkan...' : detected ? 'Aktif' : 'Terkonfigurasi'}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {sensorName || (detected ? 'Port serial terdeteksi' : 'Tersimpan di konfigurasi')}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
              <div className="flex items-center gap-2.5">
                <Cable className="h-4 w-4 text-slate-400" />
                <span>
                  Belum ada port serial aktif yang terdeteksi di perangkat. Sambungkan sensor serial lalu klik{' '}
                  <strong className="text-slate-700">Scan Port</strong>.
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* KPI Overview Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Temperature */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition duration-200 hover:border-rose-200 hover:shadow-md hover:shadow-rose-500/5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Suhu Data Center
              </p>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {temp.toFixed(1)}
                </span>
                <span className="text-sm font-semibold text-slate-400">°C</span>
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-500 ring-1 ring-rose-100">
              <Thermometer className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <span>
              Rentang:{' '}
              <strong className="font-mono text-slate-700">
                {tempRange.min.toFixed(1)}° – {tempRange.max.toFixed(1)}°
              </strong>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                isTempCritical
                  ? 'bg-rose-50 text-rose-700'
                  : isTempWarning
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isTempCritical ? 'Kritis' : isTempWarning ? 'Waspada' : 'Optimal'}
            </span>
          </div>
        </div>

        {/* Humidity */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition duration-200 hover:border-sky-200 hover:shadow-md hover:shadow-sky-500/5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Kelembapan Relatif
              </p>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {hum.toFixed(1)}
                </span>
                <span className="text-sm font-semibold text-slate-400">% RH</span>
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-500 ring-1 ring-sky-100">
              <Droplets className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <span>Target ideal: 40% – 55%</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                isHumHigh ? 'bg-amber-50 text-amber-700' : 'bg-sky-50 text-sky-700'
              }`}
            >
              {isHumHigh ? 'Tinggi' : 'Stabil'}
            </span>
          </div>
        </div>

        {/* Active Port */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition duration-200 hover:border-indigo-200 hover:shadow-md hover:shadow-indigo-500/5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Port Serial Dipantau
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-bold tracking-tight text-slate-900">
                  {activeSensor.serialPort}
                </span>
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-600">
                  {formatFraming(activeConfig)}
                </span>
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <Cable className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono">{activeSensor.baudRate} bps</span>
            <button
              type="button"
              onClick={() => onNavigate('/settings')}
              className="inline-flex items-center gap-0.5 font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Konfigurasi <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Alerts */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition duration-200 hover:border-amber-200 hover:shadow-md hover:shadow-amber-500/5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Peringatan Tercatat
              </p>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {alertCount}
                </span>
                <span className="text-sm font-semibold text-slate-400">alert</span>
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-500 ring-1 ring-amber-100">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <span>Monitor ambang batas</span>
            <button
              type="button"
              onClick={() => onNavigate('/alerts')}
              className="inline-flex items-center gap-0.5 font-semibold text-amber-600 hover:text-amber-700"
            >
              Lihat log <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Single Data Center Sensor Telemetry Card */}
      <article className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-7 shadow-xs">
        {/* Card Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-xl font-bold tracking-tight text-slate-900">
                {activeSensor.name}
              </h3>
              {!activeSensor.isActive ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  <WifiOff className="h-3.5 w-3.5" />
                  Offline
                </span>
              ) : isTempCritical ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                  <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
                  Critical
                </span>
              ) : isTempWarning ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  Warning
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  {isLiveConnected ? 'Live Telemetry' : 'Online'}
                </span>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {activeSensor.location}
              </span>
              <span className="text-slate-300">•</span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                {activeSensor.serialPort} · {activeSensor.baudRate} bps · {formatFraming(activeConfig)}
              </span>
              {activeSensor.lastUpdated && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Update: {activeSensor.lastUpdated}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDemoMode && !isLiveConnected && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200/70 bg-indigo-50/70 px-3 py-1.5 text-xs font-medium text-indigo-700">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                Mode Simulasi
              </span>
            )}
            {!isLiveConnected && (
              <button
                type="button"
                onClick={() => setIsStreaming((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
              >
                {isStreaming ? (
                  <>
                    <Pause className="h-3.5 w-3.5 text-slate-500" />
                    Jeda Feed
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-emerald-600" />
                    Lanjutkan Feed
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadDashboardData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-200 hover:text-indigo-600"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* Dual Live Metric Tiles */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Temperature */}
          <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                Suhu Ruangan
              </span>
              <span className="font-mono text-xs text-slate-400">
                Threshold ≤ {activeSensor.tempThreshold}°C
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span
                className={`font-mono text-4xl font-bold tabular-nums ${
                  !activeSensor.isActive
                    ? 'text-slate-400'
                    : isTempCritical
                      ? 'text-rose-600'
                      : isTempWarning
                        ? 'text-amber-600'
                        : 'text-slate-900'
                }`}
              >
                {activeSensor.isActive ? temp.toFixed(1) : '--.-'}
              </span>
              <span className="text-sm font-semibold text-slate-400">°C</span>
            </div>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  !activeSensor.isActive
                    ? 'bg-slate-300'
                    : isTempCritical
                      ? 'bg-rose-500'
                      : isTempWarning
                        ? 'bg-amber-500'
                        : 'bg-gradient-to-r from-rose-400 to-rose-500'
                }`}
                style={{ width: activeSensor.isActive ? `${tempRatio}%` : '0%' }}
              />
            </div>
          </div>

          {/* Humidity */}
          <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                Kelembapan Ruangan
              </span>
              <span className="font-mono text-xs text-slate-400">
                Threshold ≤ {activeSensor.humidityThreshold}% RH
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span
                className={`font-mono text-4xl font-bold tabular-nums ${
                  !activeSensor.isActive ? 'text-slate-400' : 'text-slate-900'
                }`}
              >
                {activeSensor.isActive ? hum.toFixed(1) : '--.-'}
              </span>
              <span className="text-sm font-semibold text-slate-400">% RH</span>
            </div>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  !activeSensor.isActive
                    ? 'bg-slate-300'
                    : isHumHigh
                      ? 'bg-amber-500'
                      : 'bg-gradient-to-r from-sky-400 to-cyan-500'
                }`}
                style={{ width: activeSensor.isActive ? `${humRatio}%` : '0%' }}
              />
            </div>
          </div>
        </div>

        {/* Live Chart Area */}
        <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50/40 px-4 pt-4 pb-3">
          <div className="mb-3 flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Grafik Telemetry Suhu & Kelembapan Data Center (Real-Time)
            </span>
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
          <RealtimeChart data={series} tempThreshold={activeSensor.tempThreshold} />
        </div>

        {/* Real-Time Sensor Data Table Below Graph */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                <TableProperties className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-slate-900">
                    Data Sensor Real-Time
                  </h4>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isLiveConnected
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                        : 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isLiveConnected ? 'bg-emerald-500 animate-ping' : 'bg-sky-500'
                      }`}
                    />
                    {isLiveConnected ? 'LIVE' : 'SIMULASI'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Menampilkan {realtimeFeed.length} pembacaan terbaru secara real-time (terbaru di
                  atas).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/sensor-data')}
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              Lihat Data Per Hari
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="max-h-80 overflow-x-auto overflow-y-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-5 py-2.5">Waktu</th>
                  <th className="px-5 py-2.5">Sensor / Port</th>
                  <th className="px-5 py-2.5">Suhu (°C)</th>
                  <th className="px-5 py-2.5">Kelembapan (% RH)</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {realtimeFeed.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-8 text-center font-sans text-xs text-slate-400"
                    >
                      Menunggu data real-time dari sensor...
                    </td>
                  </tr>
                ) : (
                  realtimeFeed.map((row, idx) => {
                    const rowTempCrit = row.temp >= activeSensor.tempThreshold + 2;
                    const rowHumCrit = row.hum >= activeSensor.humidityThreshold + 5;
                    const rowTempWarn = row.temp >= activeSensor.tempThreshold;
                    const rowHumWarn = row.hum >= activeSensor.humidityThreshold;
                    const isCritical = rowTempCrit || rowHumCrit;
                    const isWarning = !isCritical && (rowTempWarn || rowHumWarn);

                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors ${
                          idx === 0 && row.isLive
                            ? 'bg-emerald-50/65'
                            : isCritical
                              ? 'bg-rose-50/35 hover:bg-rose-50/60'
                              : isWarning
                                ? 'bg-amber-50/35 hover:bg-amber-50/60'
                                : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="px-5 py-2.5 font-semibold text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            {row.timestamp}
                            {idx === 0 && row.isLive && (
                              <span className="rounded bg-emerald-600 px-1.5 py-0.5 font-sans text-[9px] font-bold uppercase tracking-wider text-white">
                                BARU
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-5 py-2.5 font-sans text-slate-600">
                          <span className="font-medium text-slate-800">{row.sensorName}</span>
                          <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                            {row.portName}
                          </span>
                        </td>
                        <td className="px-5 py-2.5">
                          <span
                            className={
                              rowTempWarn
                                ? 'rounded bg-rose-100 px-2 py-0.5 font-bold text-rose-700'
                                : 'font-semibold text-slate-900'
                            }
                          >
                            {row.temp.toFixed(2)}
                          </span>
                        </td>
                        <td className="px-5 py-2.5">
                          <span
                            className={
                              rowHumWarn
                                ? 'rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-800'
                                : 'font-semibold text-slate-900'
                            }
                          >
                            {row.hum.toFixed(2)}
                          </span>
                        </td>
                        <td className="px-5 py-2.5 font-sans">
                          {isCritical ? (
                            <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                              Kritis
                            </span>
                          ) : isWarning ? (
                            <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              Waspada
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                              Normal
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </article>
    </div>
  );
};

export default Dashboard;

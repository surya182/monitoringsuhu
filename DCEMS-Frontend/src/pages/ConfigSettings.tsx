import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cable,
  CheckCircle2,
  FileText,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Server,
  SlidersHorizontal,
} from 'lucide-react';
import EmailSettingsSection from '../components/settings/EmailSettingsSection';
import ReportSettingsSection from '../components/settings/ReportSettingsSection';
import { useToast } from '../context/ToastContext';
import { ConfigService } from '../services/ConfigService';
import { signalrService } from '../services/signalrService';
import type { DeviceConfig } from '../types';

const FALLBACK_PORTS = ['COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', '/dev/ttyUSB0'];
const BAUD_OPTIONS = [4800, 9600, 19200, 38400, 57600, 115200];

export type SettingsTab = 'serial' | 'email' | 'report';

interface ConfigSettingsProps {
  initialTab?: SettingsTab;
}

const ConfigSettings: React.FC<ConfigSettingsProps> = ({ initialTab = 'serial' }) => {
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [configs, setConfigs] = useState<DeviceConfig[]>([]);
  const [detectedPorts, setDetectedPorts] = useState<string[]>([]);
  const [selected, setSelected] = useState<DeviceConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  const loadConfigs = useCallback(async () => {
    setLoading(true);
    const [configsRes, portsRes] = await Promise.all([
      ConfigService.getConfigs(),
      ConfigService.getAvailablePorts(),
    ]);
    setConfigs(configsRes.data);
    setDetectedPorts(portsRes.data.ports);
    setSelected(
      (prev) => prev ?? configsRes.data.find((c) => c.isActive) ?? configsRes.data[0] ?? null
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadConfigs();
  }, [loadConfigs]);

  useEffect(() => {
    return signalrService.subscribePorts((ports) => {
      setDetectedPorts(ports);
    });
  }, []);

  const portOptions = useMemo(() => {
    const merged = new Set<string>([...detectedPorts, ...FALLBACK_PORTS]);
    if (selected?.portName) {
      merged.add(selected.portName);
    }
    return Array.from(merged);
  }, [detectedPorts, selected?.portName]);

  const handleScanPorts = async () => {
    setIsScanning(true);
    try {
      const { data } = await ConfigService.getAvailablePorts();
      setDetectedPorts(data.ports);
      pushToast({
        variant: 'info',
        title: 'Pemindaian port selesai',
        description:
          data.ports.length > 0
            ? `Port aktif terdeteksi: ${data.ports.join(', ')}`
            : 'Tidak ada port serial aktif terdeteksi.',
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleCreateNew = () => {
    setSelected({
      deviceName: 'Data Center Serial Sensor',
      portName: detectedPorts[0] || 'COM1',
      baudRate: 9600,
      dataBits: 8,
      parity: 0,
      stopBits: 1,
      isActive: true,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setIsSaving(true);
    try {
      const { data, isDemo } = await ConfigService.saveConfig(selected);
      setConfigs((prev) => {
        const exists = prev.some((c) => c.id === data.id);
        const updated = exists
          ? prev.map((c) => (c.id === data.id ? data : c))
          : [...prev, data];
        return data.isActive
          ? updated.map((c) => (c.id === data.id ? c : { ...c, isActive: false }))
          : updated;
      });
      setSelected(data);
      pushToast({
        variant: 'success',
        title: 'Konfigurasi tersimpan',
        description: isDemo
          ? `${data.deviceName} (${data.portName}) diperbarui pada sesi lokal.`
          : `${data.deviceName} (${data.portName}) berhasil disimpan ke backend.`,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const tabBar = (
    <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs">
      <button
        type="button"
        onClick={() => setActiveTab('serial')}
        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
          activeTab === 'serial'
            ? 'bg-slate-900 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        <Cable className="h-3.5 w-3.5" />
        Gateway Serial (COM)
      </button>
      <button
        type="button"
        onClick={() => setActiveTab('email')}
        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
          activeTab === 'email'
            ? 'bg-slate-900 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        <Mail className="h-3.5 w-3.5" />
        Notifikasi Email (SMTP)
      </button>
      <button
        type="button"
        onClick={() => setActiveTab('report')}
        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
          activeTab === 'report'
            ? 'bg-slate-900 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        <FileText className="h-3.5 w-3.5" />
        Template Laporan
      </button>
    </div>
  );

  if (activeTab === 'email') {
    return (
      <div className="space-y-6">
        {tabBar}
        <EmailSettingsSection />
      </div>
    );
  }

  if (activeTab === 'report') {
    return (
      <div className="space-y-6">
        {tabBar}
        <ReportSettingsSection />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        {tabBar}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 animate-pulse">
          <div className="lg:col-span-5 h-72 rounded-3xl bg-white border border-slate-200/80" />
          <div className="lg:col-span-7 h-96 rounded-3xl bg-white border border-slate-200/80" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {tabBar}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Device Profiles List */}
      <section className="space-y-4 lg:col-span-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Profil Gateway Serial</h3>
            <p className="text-xs text-slate-500">
              Pilih profil perangkat untuk mengubah parameter koneksi.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Profil Baru
          </button>
        </div>

        <div className="space-y-3">
          {configs.map((config) => {
            const isSelected = selected?.id !== undefined && selected.id === config.id;
            return (
              <button
                key={config.id ?? config.portName}
                type="button"
                onClick={() => setSelected(config)}
                className={`w-full rounded-2xl border p-4 text-left transition-all ${
                  isSelected
                    ? 'border-indigo-400 bg-indigo-50/40 ring-4 ring-indigo-500/10'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        config.isActive
                          ? 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Server className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {config.deviceName}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        {config.portName} · {config.baudRate} bps
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      config.isActive
                        ? 'bg-emerald-100/80 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {config.isActive ? 'Aktif' : 'Standby'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Configuration Editor */}
      <section className="lg:col-span-7">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-7 shadow-xs">
          {selected ? (
            <form onSubmit={handleSave} className="space-y-5">
              <div className="flex items-start justify-between border-b border-slate-100 pb-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                    <SlidersHorizontal className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {selected.id ? 'Edit Konfigurasi Perangkat' : 'Buat Profil Gateway Baru'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Parameter komunikasi RS-485 / Modbus RTU ke DCEMS Worker.
                    </p>
                  </div>
                </div>
                {selected.isActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Primary Active
                  </span>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Nama Perangkat / Gateway
                </label>
                <input
                  required
                  type="text"
                  value={selected.deviceName}
                  onChange={(e) =>
                    setSelected({ ...selected, deviceName: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Port Serial (COM)
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleScanPorts()}
                      disabled={isScanning}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3 w-3 ${isScanning ? 'animate-spin' : ''}`} />
                      Scan Port
                    </button>
                  </div>
                  <select
                    value={selected.portName}
                    onChange={(e) =>
                      setSelected({ ...selected, portName: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  >
                    {portOptions.map((p) => {
                      const isDetected = detectedPorts.some(
                        (dp) => dp.toLowerCase() === p.toLowerCase()
                      );
                      return (
                        <option key={p} value={p}>
                          {isDetected ? `${p} (Aktif / Terdeteksi)` : p}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Baud Rate
                  </label>
                  <select
                    value={selected.baudRate}
                    onChange={(e) =>
                      setSelected({ ...selected, baudRate: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  >
                    {BAUD_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b} bps
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Data Bits
                  </label>
                  <select
                    value={selected.dataBits ?? 8}
                    onChange={(e) =>
                      setSelected({ ...selected, dataBits: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm outline-none focus:border-indigo-400"
                  >
                    <option value={7}>7 bit</option>
                    <option value={8}>8 bit</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Parity
                  </label>
                  <select
                    value={selected.parity ?? 0}
                    onChange={(e) =>
                      setSelected({ ...selected, parity: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                  >
                    <option value={0}>None</option>
                    <option value={1}>Odd</option>
                    <option value={2}>Even</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Stop Bits
                  </label>
                  <select
                    value={selected.stopBits ?? 1}
                    onChange={(e) =>
                      setSelected({ ...selected, stopBits: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm outline-none focus:border-indigo-400"
                  >
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Cable className="h-5 w-5 text-indigo-500" />
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Jadikan Gateway Aktif
                    </p>
                    <p className="text-xs text-slate-500">
                      Worker akan memprioritaskan port ini saat polling sensor.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={selected.isActive}
                  onClick={() =>
                    setSelected({ ...selected, isActive: !selected.isActive })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                    selected.isActive ? 'bg-indigo-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none mt-0.5 inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                      selected.isActive ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-blue-500 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {isSaving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
                </button>
              </div>
            </form>
          ) : (
            <div className="py-14 text-center text-sm text-slate-400">
              Pilih profil perangkat di sebelah kiri untuk mengedit.
            </div>
          )}
        </div>
      </section>
      </div>
    </div>
  );
};

export default ConfigSettings;

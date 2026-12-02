import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  Droplets,
  MapPin,
  Pencil,
  Plus,
  Search,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { ConfigService } from '../services/ConfigService';
import { sensorService } from '../services/sensorService';
import type { Sensor } from '../types';

type SensorFormState = Omit<Sensor, 'id' | 'createdAt'> & { id?: string };

const EMPTY_FORM: SensorFormState = {
  name: '',
  serialPort: 'COM1',
  baudRate: 9600,
  location: '',
  tempThreshold: 28,
  humidityThreshold: 60,
  isActive: true,
};

const FALLBACK_PORTS = ['COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', '/dev/ttyUSB0'];
const BAUD_RATES = [4800, 9600, 19200, 38400, 57600, 115200];

const SensorManagement: React.FC = () => {
  const { pushToast } = useToast();
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [detectedPorts, setDetectedPorts] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState<SensorFormState>(EMPTY_FORM);

  const loadSensors = useCallback(async () => {
    setLoading(true);
    const [sensorsRes, portsRes] = await Promise.all([
      sensorService.getSensors(),
      ConfigService.getAvailablePorts(),
    ]);
    setSensors(sensorsRes.data);
    setDetectedPorts(portsRes.data.ports);
    setLoading(false);
  }, []);

  const availablePorts = useMemo(() => {
    const merged = new Set<string>([...detectedPorts, ...FALLBACK_PORTS]);
    if (form.serialPort) merged.add(form.serialPort);
    return Array.from(merged);
  }, [detectedPorts, form.serialPort]);

  useEffect(() => {
    void loadSensors();
  }, [loadSensors]);

  const filteredSensors = useMemo(() => {
    return sensors.filter((s) => {
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q) ||
        s.serialPort.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ONLINE' && s.isActive) ||
        (statusFilter === 'OFFLINE' && !s.isActive);
      return matchesQuery && matchesStatus;
    });
  }, [sensors, search, statusFilter]);

  const openCreateModal = () => {
    setForm({
      ...EMPTY_FORM,
      serialPort: detectedPorts[0] || 'COM1',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (sensor: Sensor) => {
    setForm({
      id: sensor.id,
      name: sensor.name,
      serialPort: sensor.serialPort,
      baudRate: sensor.baudRate,
      location: sensor.location,
      tempThreshold: sensor.tempThreshold,
      humidityThreshold: sensor.humidityThreshold,
      isActive: sensor.isActive,
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const { id, ...payload } = form;
      if (id) {
        const { data, isDemo } = await sensorService.updateSensor(id, payload);
        setSensors((prev) => prev.map((s) => (s.id === id ? { ...s, ...data } : s)));
        pushToast({
          variant: 'success',
          title: 'Sensor diperbarui',
          description: isDemo
            ? `${payload.name} diperbarui pada sesi lokal.`
            : `${payload.name} berhasil disimpan ke server.`,
        });
      } else {
        const { data, isDemo } = await sensorService.createSensor(payload);
        setSensors((prev) => [data, ...prev]);
        pushToast({
          variant: 'success',
          title: 'Sensor ditambahkan',
          description: isDemo
            ? `${payload.name} ditambahkan pada sesi lokal.`
            : `${payload.name} berhasil didaftarkan.`,
        });
      }
      setIsModalOpen(false);
      setForm(EMPTY_FORM);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (sensor: Sensor) => {
    if (!window.confirm(`Hapus sensor "${sensor.name}" dari sistem?`)) return;
    await sensorService.deleteSensor(sensor.id);
    setSensors((prev) => prev.filter((s) => s.id !== sensor.id));
    pushToast({
      variant: 'info',
      title: 'Sensor dihapus',
      description: `${sensor.name} telah dihapus dari daftar monitoring.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, lokasi, atau port..."
              className="w-full rounded-xl border border-slate-200/90 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-800 shadow-2xs outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
            />
          </div>

          <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-2xs">
            {(
              [
                { key: 'ALL', label: 'Semua' },
                { key: 'ONLINE', label: 'Online' },
                { key: 'OFFLINE', label: 'Offline' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === tab.key
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-blue-500 active:scale-[0.99]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Tambah Sensor
        </button>
      </div>

      {/* Table Container */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-4">Perangkat Sensor</th>
                <th className="px-6 py-4">Port & Baud</th>
                <th className="px-6 py-4">Batas Threshold</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                    Memuat daftar sensor...
                  </td>
                </tr>
              ) : filteredSensors.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-14 text-center">
                    <Cpu className="mx-auto h-9 w-9 text-slate-300" />
                    <p className="mt-2 font-semibold text-slate-600">
                      Tidak ada sensor ditemukan
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Coba kata kunci lain atau tambahkan sensor baru.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredSensors.map((sensor) => (
                  <tr
                    key={sensor.id}
                    className="group transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3.5">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            sensor.isActive
                              ? 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          <Cpu className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">{sensor.name}</p>
                          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                            <MapPin className="h-3 w-3 text-slate-400" />
                            {sensor.location}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
                        <span>{sensor.serialPort}</span>
                        <span className="text-slate-300">|</span>
                        <span className="text-slate-500">{sensor.baudRate}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 font-mono text-xs font-semibold text-rose-700">
                          <Thermometer className="h-3.5 w-3.5" />
                          ≤ {sensor.tempThreshold}°C
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 font-mono text-xs font-semibold text-sky-700">
                          <Droplets className="h-3.5 w-3.5" />
                          ≤ {sensor.humidityThreshold}%
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                          sensor.isActive
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            sensor.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {sensor.isActive ? 'Online' : 'Offline'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(sensor)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(sensor)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:border-rose-200 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Sensor Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {form.id ? 'Edit Perangkat Sensor' : 'Tambah Sensor Baru'}
                </h3>
                <p className="text-xs text-slate-500">
                  Atur identitas node, komunikasi serial, dan batas peringatan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Nama Sensor
                </label>
                <input
                  required
                  type="text"
                  placeholder="Contoh: Rack Core A1 — Cold Aisle"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Lokasi Ruangan / Zona
                </label>
                <input
                  required
                  type="text"
                  placeholder="Contoh: DRC Server Room • Zone A"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Port Serial
                  </label>
                  <select
                    required
                    value={form.serialPort}
                    onChange={(e) => setForm({ ...form, serialPort: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  >
                    {availablePorts.map((port) => {
                      const isDetected = detectedPorts.some(
                        (dp) => dp.toLowerCase() === port.toLowerCase()
                      );
                      return (
                        <option key={port} value={port}>
                          {isDetected ? `${port} (Aktif / Terdeteksi)` : port}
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
                    value={form.baudRate}
                    onChange={(e) =>
                      setForm({ ...form, baudRate: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  >
                    {BAUD_RATES.map((rate) => (
                      <option key={rate} value={rate}>
                        {rate} bps
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Threshold Suhu (°C)
                  </label>
                  <input
                    required
                    type="number"
                    step="0.5"
                    value={form.tempThreshold}
                    onChange={(e) =>
                      setForm({ ...form, tempThreshold: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Threshold Kelembapan (%)
                  </label>
                  <input
                    required
                    type="number"
                    step="1"
                    value={form.humidityThreshold}
                    onChange={(e) =>
                      setForm({ ...form, humidityThreshold: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">Status Sensor Aktif</p>
                  <p className="text-xs text-slate-500">
                    Aktifkan pembacaan telemetry real-time untuk node ini.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.isActive}
                  onClick={() => setForm({ ...form, isActive: !form.isActive })}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                    form.isActive ? 'bg-indigo-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none mt-0.5 inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                      form.isActive ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-blue-500 disabled:opacity-60"
                >
                  {isSaving ? 'Menyimpan...' : 'Simpan Sensor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SensorManagement;

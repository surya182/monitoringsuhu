import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Droplets,
  Info,
  RefreshCw,
  Search,
  Thermometer,
  WifiOff,
} from 'lucide-react';
import type { AlertLog, AlertSeverity } from '../types';

interface AlertLogsProps {
  alerts: AlertLog[];
  loading: boolean;
  onRefresh: () => void;
}

const SEVERITY_BADGE: Record<
  AlertSeverity,
  { classes: string; Icon: React.FC<{ className?: string }> }
> = {
  CRITICAL: {
    classes: 'border-rose-200 bg-rose-50 text-rose-700',
    Icon: AlertOctagon,
  },
  WARNING: {
    classes: 'border-amber-200 bg-amber-50 text-amber-700',
    Icon: AlertTriangle,
  },
  INFO: {
    classes: 'border-sky-200 bg-sky-50 text-sky-700',
    Icon: Info,
  },
};

const AlertLogs: React.FC<AlertLogsProps> = ({ alerts, loading, onRefresh }) => {
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | AlertSeverity>('ALL');

  const counts = useMemo(
    () => ({
      ALL: alerts.length,
      CRITICAL: alerts.filter((a) => a.severity === 'CRITICAL').length,
      WARNING: alerts.filter((a) => a.severity === 'WARNING').length,
      INFO: alerts.filter((a) => a.severity === 'INFO').length,
    }),
    [alerts]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter((log) => {
      const matchesSeverity =
        severityFilter === 'ALL' || log.severity === severityFilter;
      const matchesSearch =
        !q ||
        log.sensorName.toLowerCase().includes(q) ||
        log.message.toLowerCase().includes(q) ||
        log.alertType.toLowerCase().includes(q);
      return matchesSeverity && matchesSearch;
    });
  }, [alerts, search, severityFilter]);

  return (
    <div className="space-y-6">
      {/* Clickable Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {(
          [
            {
              key: 'ALL',
              label: 'Total Log',
              accent: 'text-slate-900',
              ring: 'ring-slate-900/15 border-slate-300',
              dot: 'bg-slate-500',
            },
            {
              key: 'CRITICAL',
              label: 'Critical',
              accent: 'text-rose-600',
              ring: 'ring-rose-500/20 border-rose-300',
              dot: 'bg-rose-500',
            },
            {
              key: 'WARNING',
              label: 'Warning',
              accent: 'text-amber-600',
              ring: 'ring-amber-500/20 border-amber-300',
              dot: 'bg-amber-500',
            },
            {
              key: 'INFO',
              label: 'Informasi',
              accent: 'text-sky-600',
              ring: 'ring-sky-500/20 border-sky-300',
              dot: 'bg-sky-500',
            },
          ] as const
        ).map((card) => {
          const active = severityFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setSeverityFilter(card.key)}
              className={`rounded-2xl border bg-white p-4 text-left shadow-xs transition ${
                active
                  ? `ring-2 ${card.ring}`
                  : 'border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {card.label}
                </span>
                <span className={`h-2.5 w-2.5 rounded-full ${card.dot}`} />
              </div>
              <p className={`mt-2 font-mono text-2xl font-bold tabular-nums ${card.accent}`}>
                {counts[card.key]}
              </p>
            </button>
          );
        })}
      </div>

      {/* Search & Refresh */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari berdasarkan sensor, tipe, atau pesan alert..."
            className="w-full rounded-xl border border-slate-200/90 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-800 shadow-2xs outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
          />
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-200 hover:text-indigo-600"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Muat Ulang Log
        </button>
      </div>

      {/* Alert Logs Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-4">Waktu</th>
                <th className="px-6 py-4">Sensor & Tipe</th>
                <th className="px-6 py-4">Pesan Peringatan</th>
                <th className="px-6 py-4">Severity</th>
                <th className="px-6 py-4 text-right">Nilai</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                    Memuat riwayat alert...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-14 text-center">
                    <BellRing className="mx-auto h-9 w-9 text-slate-300" />
                    <p className="mt-2 font-semibold text-slate-600">
                      Tidak ada log alert ditemukan
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Semua parameter lingkungan berada dalam batas aman.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((log) => {
                  const badge = SEVERITY_BADGE[log.severity] || SEVERITY_BADGE.WARNING;
                  const BadgeIcon = badge.Icon;
                  const unit =
                    log.alertType === 'TEMPERATURE'
                      ? '°C'
                      : log.alertType === 'HUMIDITY'
                        ? '% RH'
                        : '';

                  return (
                    <tr key={log.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-6 py-4 font-mono text-xs text-slate-500">
                        {new Date(log.timestamp).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-900">{log.sensorName}</p>
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                          {log.alertType === 'TEMPERATURE' ? (
                            <Thermometer className="h-3 w-3 text-rose-500" />
                          ) : log.alertType === 'HUMIDITY' ? (
                            <Droplets className="h-3 w-3 text-sky-500" />
                          ) : (
                            <WifiOff className="h-3 w-3 text-slate-500" />
                          )}
                          <span>{log.alertType}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="max-w-md text-slate-700 leading-relaxed">
                          {log.message}
                        </p>
                        {log.notificationSent && (
                          <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                            <CheckCircle2 className="h-3 w-3" />
                            Email notifikasi terkirim
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${badge.classes}`}
                        >
                          <BadgeIcon className="h-3.5 w-3.5" />
                          {log.severity}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-right font-mono text-sm font-bold text-slate-800 tabular-nums">
                        {log.alertType === 'CONNECTION'
                          ? 'TIMEOUT'
                          : `${log.value.toFixed(1)}${unit}`}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AlertLogs;

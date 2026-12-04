import React, { useEffect, useState } from 'react';
import { Bell, Clock, Menu, ShieldCheck } from 'lucide-react';
import type { RoutePath } from '../../types';

interface NavbarProps {
  currentPath: RoutePath;
  alertCount: number;
  isLiveConnected: boolean;
  onNavigate: (path: RoutePath) => void;
  onOpenMobileMenu: () => void;
}

const PAGE_META: Record<RoutePath, { title: string; subtitle: string }> = {
  '/': {
    title: 'Monitoring Dashboard',
    subtitle: 'Pantauan suhu & kelembapan ruang data center secara real-time',
  },
  '/sensor-data': {
    title: 'Data Sensor Harian',
    subtitle: 'Riwayat pembacaan sensor per hari & pembaruan real-time untuk hari ini',
  },
  '/sensors': {
    title: 'Manajemen Sensor',
    subtitle: 'Registrasi perangkat, port serial, dan batas threshold',
  },
  '/alerts': {
    title: 'Log Alert',
    subtitle: 'Riwayat peringatan kritis, warning, dan status notifikasi',
  },
  '/reports': {
    title: 'Laporan Monitoring',
    subtitle: 'Pratinjau & cetak formulir laporan suhu ruangan server (1 halaman A4)',
  },
  '/admin': {
    title: 'Admin Pemeliharaan Data',
    subtitle: 'Isi data harian yang hilang & perbaiki pembacaan di luar batas threshold',
  },
  '/settings': {
    title: 'Pengaturan Sistem',
    subtitle: 'Konfigurasi gateway serial COM, email SMTP, & template laporan',
  },
};

const Navbar: React.FC<NavbarProps> = ({
  currentPath,
  alertCount,
  isLiveConnected,
  onNavigate,
  onOpenMobileMenu,
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const meta = PAGE_META[currentPath];

  return (
    <header className="no-print sticky top-0 z-30 flex h-[74px] items-center justify-between border-b border-slate-200/80 bg-white/80 px-4 sm:px-6 lg:px-8 backdrop-blur-xl">
      <div className="flex items-center gap-3.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs hover:bg-slate-50 lg:hidden"
          aria-label="Buka navigasi"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <h2 className="truncate text-base sm:text-lg font-bold tracking-tight text-slate-900">
            {meta.title}
          </h2>
          <p className="hidden sm:block truncate text-xs text-slate-500">
            {meta.subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-4">
        {/* Live Clock */}
        <div className="hidden xl:flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3 py-1.5 text-xs font-medium text-slate-600">
          <Clock className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-mono tabular-nums">
            {now.toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </span>
        </div>

        {/* System Status Pill */}
        <div
          className={`hidden md:flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
            isLiveConnected
              ? 'border-emerald-200/80 bg-emerald-50/80 text-emerald-700'
              : 'border-indigo-200/80 bg-indigo-50/80 text-indigo-700'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full animate-pulse ${
              isLiveConnected ? 'bg-emerald-500' : 'bg-indigo-500'
            }`}
          />
          <span>{isLiveConnected ? 'Live SignalR' : 'System Active'}</span>
        </div>

        {/* Alert Bell */}
        <button
          type="button"
          onClick={() => onNavigate('/alerts')}
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-600"
          title="Lihat Log Alert"
        >
          <Bell className="h-[18px] w-[18px]" />
          {alertCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
              {alertCount > 9 ? '9+' : alertCount}
            </span>
          )}
        </button>

        <div className="hidden sm:block h-7 w-px bg-slate-200" />

        {/* Profile Pill */}
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50/70 py-1.5 pl-2.5 pr-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-xs font-bold text-white shadow-sm">
            AU
          </div>
          <div className="hidden sm:block leading-tight">
            <p className="text-xs font-bold text-slate-800">Admin User</p>
            <p className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
              <ShieldCheck className="h-3 w-3 text-emerald-500" />
              DRC Operator
            </p>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;

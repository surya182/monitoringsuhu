import React from 'react';
import {
  Activity,
  BellRing,
  Cpu,
  FileText,
  LayoutDashboard,
  Radio,
  SlidersHorizontal,
  TableProperties,
  X,
} from 'lucide-react';
import type { RoutePath } from '../../types';

interface SidebarProps {
  currentPath: RoutePath;
  onNavigate: (path: RoutePath) => void;
  alertCount: number;
  isLiveConnected: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

const MENU_ITEMS: Array<{
  name: string;
  description: string;
  path: RoutePath;
  Icon: React.FC<{ className?: string }>;
}> = [
  {
    name: 'Dashboard',
    description: 'Live telemetry',
    path: '/',
    Icon: LayoutDashboard,
  },
  {
    name: 'Data Sensor',
    description: 'Data harian & real-time',
    path: '/sensor-data',
    Icon: TableProperties,
  },
  {
    name: 'Manajemen Sensor',
    description: 'Node & threshold',
    path: '/sensors',
    Icon: Cpu,
  },
  {
    name: 'Log Alert',
    description: 'Riwayat anomali',
    path: '/alerts',
    Icon: BellRing,
  },
  {
    name: 'Laporan',
    description: 'Formulir PDF bulanan',
    path: '/reports',
    Icon: FileText,
  },
  {
    name: 'Pengaturan',
    description: 'Serial, Email & Laporan',
    path: '/settings',
    Icon: SlidersHorizontal,
  },
];

const Sidebar: React.FC<SidebarProps> = ({
  currentPath,
  onNavigate,
  alertCount,
  isLiveConnected,
  isOpenMobile,
  onCloseMobile,
}) => {
  const handleSelect = (path: RoutePath) => {
    onNavigate(path);
    onCloseMobile();
  };

  const sidebarContent = (
    <aside className="flex h-full w-68 flex-col bg-[#0b1120] text-slate-300 border-r border-slate-800/80 select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-6 pt-7 pb-6">
        <button
          type="button"
          onClick={() => handleSelect('/')}
          className="flex items-center gap-3.5 text-left group"
        >
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 shadow-lg shadow-indigo-500/25 ring-1 ring-white/15 transition-transform duration-200 group-hover:scale-105">
            <Activity className="h-5 w-5 text-white stroke-[2.4]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-white">DCEMS</span>
              <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-300 ring-1 ring-indigo-400/20">
                DRC
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-400">
              Environmental Monitoring
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Tutup menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <div className="px-4 pt-2 flex-1 overflow-y-auto">
        <p className="px-3 pb-2.5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
          Navigasi Utama
        </p>
        <nav aria-label="Navigasi utama">
          <ul className="space-y-1.5">
            {MENU_ITEMS.map((item) => {
              const isActive = currentPath === item.path;
              const Icon = item.Icon;
              return (
                <li key={item.path}>
                  <button
                    type="button"
                    onClick={() => handleSelect(item.path)}
                    className={`group relative flex w-full items-center gap-3.5 rounded-xl px-3.5 py-3 text-left transition-all duration-200 ${
                      isActive
                        ? 'bg-gradient-to-r from-indigo-600/25 via-indigo-500/15 to-transparent text-white ring-1 ring-indigo-400/25 shadow-sm'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-gradient-to-b from-indigo-400 to-cyan-400" />
                    )}
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                        isActive
                          ? 'bg-indigo-500/20 text-indigo-300'
                          : 'bg-slate-900/70 text-slate-400 group-hover:bg-slate-800 group-hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold leading-tight">
                        {item.name}
                      </p>
                      <p
                        className={`truncate text-[11px] mt-0.5 ${
                          isActive ? 'text-indigo-200/80' : 'text-slate-500'
                        }`}
                      >
                        {item.description}
                      </p>
                    </div>
                    {item.path === '/alerts' && alertCount > 0 && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500/20 px-1.5 text-[11px] font-bold text-rose-300 ring-1 ring-rose-500/30">
                        {alertCount}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {/* Telemetry Status Card & Version */}
      <div className="p-4 mt-auto">
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                  isLiveConnected ? 'bg-emerald-400' : 'bg-sky-400'
                }`}
              />
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                  isLiveConnected ? 'bg-emerald-500' : 'bg-sky-500'
                }`}
              />
            </span>
            <span className="text-xs font-semibold text-slate-200">
              {isLiveConnected ? 'SignalR Connected' : 'Telemetry Simulation'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
            {isLiveConnected
              ? 'Menerima aliran data real-time dari server DCEMS.'
              : 'Backend offline — menampilkan simulasi sensor real-time.'}
          </p>
          <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Radio className="h-3 w-3 text-indigo-400" />
              v1.0.0 Stable
            </span>
            <span>ASHRAE TC 9.9</span>
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <div className="no-print hidden lg:block lg:shrink-0">{sidebarContent}</div>

      {/* Mobile Drawer */}
      {isOpenMobile && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 flex h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};

export default Sidebar;

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  MailCheck,
  Plus,
  Save,
  Send,
  Server,
  Shield,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { ApiError } from '../../services/api';
import { emailService } from '../../services/emailService';
import type { EmailRecipient, EmailSendResult, EmailSettings } from '../../types';

const SMTP_PORT_PRESETS = [
  { port: 25, label: '25 · Local Relay', ssl: false },
  { port: 587, label: '587 · STARTTLS', ssl: true },
  { port: 465, label: '465 · SSL/TLS', ssl: true },
];

const EmailSettingsSection: React.FC = () => {
  const { pushToast } = useToast();
  const [settings, setSettings] = useState<EmailSettings | null>(null);
  const [recipients, setRecipients] = useState<EmailRecipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);

  // SMTP form state
  const [smtpPassword, setSmtpPassword] = useState('');
  const [clearPassword, setClearPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Recipient form state
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [isAddingRecipient, setIsAddingRecipient] = useState(false);
  const [busyRecipientId, setBusyRecipientId] = useState<string | null>(null);

  // Test email state
  const [testRecipient, setTestRecipient] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<EmailSendResult | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      emailService.getSettings(),
      emailService.getRecipients(),
    ]).then(([settingsRes, recipientsRes]) => {
      if (!active) return;
      setSettings(settingsRes.data);
      setRecipients(recipientsRes.data);
      setIsOffline(settingsRes.isDemo || recipientsRes.isDemo);
      setSmtpPassword('');
      setClearPassword(false);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeRecipientCount = recipients.filter((r) => r.isActive).length;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;

    setIsSaving(true);
    try {
      const updated = await emailService.saveSettings({
        isEnabled: settings.isEnabled,
        smtpHost: settings.smtpHost,
        smtpPort: settings.smtpPort,
        useSsl: settings.useSsl,
        useAuthentication: settings.useAuthentication,
        smtpUsername: settings.smtpUsername || null,
        smtpPassword: smtpPassword || null,
        clearPassword,
        senderEmail: settings.senderEmail,
        senderName: settings.senderName,
        cooldownMinutes: settings.cooldownMinutes,
        notifyOnWarning: settings.notifyOnWarning,
        notifyOnCritical: settings.notifyOnCritical,
      });

      setSettings(updated);
      setSmtpPassword('');
      setClearPassword(false);
      setIsOffline(false);

      pushToast({
        variant: 'success',
        title: 'Pengaturan email tersimpan',
        description: updated.isEnabled
          ? `Notifikasi SMTP aktif melalui ${updated.smtpHost}:${updated.smtpPort}.`
          : 'Pengaturan SMTP disimpan (notifikasi email dalam status nonaktif).',
      });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Gagal menyimpan pengaturan email. Pastikan backend DCEMS aktif.';
      pushToast({
        variant: 'error',
        title: 'Gagal menyimpan pengaturan email',
        description: message,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = newEmail.trim();
    if (!email) return;

    setIsAddingRecipient(true);
    try {
      const created = await emailService.addRecipient({
        name: newName.trim(),
        email,
        isActive: true,
      });
      setRecipients((prev) => [created, ...prev]);
      setNewName('');
      setNewEmail('');
      setIsOffline(false);
      pushToast({
        variant: 'success',
        title: 'Email penerima terdaftar',
        description: `${created.email} akan menerima notifikasi saat threshold tercapai.`,
      });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Gagal mendaftarkan email penerima. Pastikan backend DCEMS aktif.';
      pushToast({
        variant: 'error',
        title: 'Gagal menambah penerima',
        description: message,
      });
    } finally {
      setIsAddingRecipient(false);
    }
  };

  const handleToggleRecipient = async (recipient: EmailRecipient) => {
    setBusyRecipientId(recipient.id);
    try {
      const updated = await emailService.updateRecipient(recipient.id, {
        name: recipient.name,
        email: recipient.email,
        isActive: !recipient.isActive,
      });
      setRecipients((prev) =>
        prev.map((r) => (r.id === recipient.id ? updated : r))
      );
      pushToast({
        variant: 'info',
        title: updated.isActive ? 'Penerima diaktifkan' : 'Penerima dinonaktifkan',
        description: updated.email,
      });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Gagal memperbarui status penerima.';
      pushToast({
        variant: 'error',
        title: 'Gagal memperbarui penerima',
        description: message,
      });
    } finally {
      setBusyRecipientId(null);
    }
  };

  const handleDeleteRecipient = async (recipient: EmailRecipient) => {
    setBusyRecipientId(recipient.id);
    try {
      await emailService.deleteRecipient(recipient.id);
      setRecipients((prev) => prev.filter((r) => r.id !== recipient.id));
      pushToast({
        variant: 'info',
        title: 'Penerima dihapus',
        description: `${recipient.email} telah dihapus dari daftar notifikasi.`,
      });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Gagal menghapus penerima email.';
      pushToast({
        variant: 'error',
        title: 'Gagal menghapus penerima',
        description: message,
      });
    } finally {
      setBusyRecipientId(null);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;

    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await emailService.sendTestEmail({
        testRecipient: testRecipient.trim() || undefined,
        smtpHost: settings.smtpHost,
        smtpPort: settings.smtpPort,
        useSsl: settings.useSsl,
        useAuthentication: settings.useAuthentication,
        smtpUsername: settings.smtpUsername || null,
        smtpPassword: smtpPassword || null,
        senderEmail: settings.senderEmail,
        senderName: settings.senderName,
      });

      setTestResult(result);
      pushToast({
        variant: result.success ? 'success' : 'error',
        title: result.success ? 'Email uji berhasil dikirim' : 'Gagal mengirim email uji',
        description: result.message,
      });
    } finally {
      setIsTesting(false);
    }
  };

  if (loading || !settings) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 animate-pulse">
        <div className="lg:col-span-7 h-[520px] rounded-3xl bg-white border border-slate-200/80" />
        <div className="lg:col-span-5 h-[520px] rounded-3xl bg-white border border-slate-200/80" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isOffline && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Backend DCEMS tidak terhubung</p>
            <p className="mt-0.5 text-amber-700">
              Menampilkan konfigurasi default. Pastikan layanan <span className="font-mono">DCEMS.Api</span> berjalan dan migrasi database sudah diterapkan agar pengaturan email dapat disimpan.
            </p>
          </div>
        </div>
      )}

      {/* Status Overview Banner */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Status Notifikasi
            </span>
            <MailCheck
              className={`h-4 w-4 ${settings.isEnabled ? 'text-emerald-500' : 'text-slate-400'}`}
            />
          </div>
          <p
            className={`mt-1.5 text-lg font-bold ${
              settings.isEnabled ? 'text-emerald-600' : 'text-slate-500'
            }`}
          >
            {settings.isEnabled ? 'Aktif (Local SMTP)' : 'Nonaktif'}
          </p>
          <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
            {settings.smtpHost
              ? `${settings.smtpHost}:${settings.smtpPort}`
              : 'Server SMTP belum diatur'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Penerima Terdaftar
            </span>
            <Users className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-1.5 font-mono text-lg font-bold text-slate-900">
            {activeRecipientCount}{' '}
            <span className="text-xs font-sans font-medium text-slate-500">
              aktif dari {recipients.length} terdaftar
            </span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Menerima alert saat threshold tercapai
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Interval Cooldown
            </span>
            <Clock className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-1.5 font-mono text-lg font-bold text-slate-900">
            {settings.cooldownMinutes}{' '}
            <span className="text-xs font-sans font-medium text-slate-500">menit</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Anti-spam per sensor (eskalasi CRITICAL langsung kirim)
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Local SMTP Settings Form */}
        <section className="lg:col-span-7">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-7 shadow-xs">
            <form onSubmit={handleSaveSettings} className="space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                    <Server className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      Konfigurasi Local SMTP Kantor
                    </h3>
                    <p className="text-xs text-slate-500">
                      Hubungkan DCEMS ke layanan SMTP relay lokal untuk pengiriman alert otomatis.
                    </p>
                  </div>
                </div>
                {settings.isEnabled && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Aktif
                  </span>
                )}
              </div>

              {/* Master Toggle */}
              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <BellRing className="h-5 w-5 text-indigo-500" />
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Aktifkan Notifikasi Email Threshold
                    </p>
                    <p className="text-xs text-slate-500">
                      Kirim email otomatis ke seluruh penerima aktif saat suhu atau kelembapan mencapai ambang batas.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.isEnabled}
                  onClick={() =>
                    setSettings({ ...settings, isEnabled: !settings.isEnabled })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                    settings.isEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none mt-0.5 inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                      settings.isEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* SMTP Host & Port */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    SMTP Host / IP Server Lokal
                  </label>
                  <input
                    type="text"
                    required={settings.isEnabled}
                    placeholder="contoh: 192.168.1.10 atau smtp.kantor.local"
                    value={settings.smtpHost}
                    onChange={(e) =>
                      setSettings({ ...settings, smtpHost: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    SMTP Port
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    required
                    value={settings.smtpPort}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        smtpPort: Number(e.target.value) || 25,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>
              </div>

              {/* Quick Port Presets */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-400">
                  Preset Umum:
                </span>
                {SMTP_PORT_PRESETS.map((preset) => (
                  <button
                    key={preset.port}
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        smtpPort: preset.port,
                        useSsl: preset.ssl,
                      })
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      settings.smtpPort === preset.port
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Sender Info */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Email Pengirim (From)
                  </label>
                  <input
                    type="email"
                    required={settings.isEnabled}
                    placeholder="dcems-alert@kantor.local"
                    value={settings.senderEmail}
                    onChange={(e) =>
                      setSettings({ ...settings, senderEmail: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Nama Pengirim
                  </label>
                  <input
                    type="text"
                    placeholder="DCEMS Monitoring System"
                    value={settings.senderName}
                    onChange={(e) =>
                      setSettings({ ...settings, senderName: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>
              </div>

              {/* Security & Auth Toggles */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Shield className="h-4 w-4 text-slate-500" />
                    <div>
                      <p className="text-xs font-semibold text-slate-800">
                        Gunakan TLS / SSL
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Matikan untuk relay LAN port 25
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.useSsl}
                    onChange={(e) =>
                      setSettings({ ...settings, useSsl: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Lock className="h-4 w-4 text-slate-500" />
                    <div>
                      <p className="text-xs font-semibold text-slate-800">
                        Autentikasi SMTP
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Aktifkan jika relay perlu login
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.useAuthentication}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        useAuthentication: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>
              </div>

              {/* Conditional Credentials */}
              {settings.useAuthentication && (
                <div className="grid grid-cols-1 gap-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                      SMTP Username
                    </label>
                    <input
                      type="text"
                      placeholder="user@kantor.local"
                      value={settings.smtpUsername ?? ''}
                      onChange={(e) =>
                        setSettings({ ...settings, smtpUsername: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                        SMTP Password
                      </label>
                      {settings.hasPassword && !clearPassword && (
                        <button
                          type="button"
                          onClick={() => {
                            setClearPassword(true);
                            setSmtpPassword('');
                          }}
                          className="text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                        >
                          Hapus tersimpan
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      placeholder={
                        settings.hasPassword && !clearPassword
                          ? '•••••••• (tersimpan — kosongkan jika tetap)'
                          : 'Masukkan password SMTP'
                      }
                      value={smtpPassword}
                      onChange={(e) => {
                        setSmtpPassword(e.target.value);
                        if (e.target.value) setClearPassword(false);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                    />
                  </div>
                </div>
              )}

              {/* Alert Trigger Rules */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Aturan Pemicu Email Alert
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Cooldown (menit)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={1440}
                      value={settings.cooldownMinutes}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          cooldownMinutes: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm outline-none focus:border-indigo-400"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5">
                    <input
                      type="checkbox"
                      checked={settings.notifyOnWarning}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          notifyOnWarning: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span className="text-xs font-semibold text-amber-800">
                      Kirim WARNING
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3.5 py-2.5">
                    <input
                      type="checkbox"
                      checked={settings.notifyOnCritical}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          notifyOnCritical: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                    />
                    <span className="text-xs font-semibold text-rose-800">
                      Kirim CRITICAL
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-blue-500 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan Email'}
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Right: Registered Recipients + Test Email */}
        <section className="space-y-6 lg:col-span-5">
          {/* Registered Recipients Card */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                <UserPlus className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Alamat Email Terdaftar
                </h3>
                <p className="text-xs text-slate-500">
                  Daftar penerima notifikasi ketika ambang batas sensor tercapai.
                </p>
              </div>
            </div>

            {settings.isEnabled && activeRecipientCount === 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Notifikasi email aktif, tetapi belum ada penerima aktif. Tambahkan minimal satu alamat email di bawah.
                </span>
              </div>
            )}

            {/* Add Recipient Form */}
            <form onSubmit={handleAddRecipient} className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Nama / Tim (opsional)"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
                <input
                  type="email"
                  required
                  placeholder="admin-drc@kantor.local"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
              <button
                type="submit"
                disabled={isAddingRecipient}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {isAddingRecipient ? 'Mendaftarkan...' : 'Daftarkan Email Penerima'}
              </button>
            </form>

            {/* Recipients List */}
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {recipients.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-8 text-center">
                  <Mail className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-xs font-semibold text-slate-600">
                    Belum ada email terdaftar
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Tambahkan alamat email admin atau tim IT DRC.
                  </p>
                </div>
              ) : (
                recipients.map((recipient) => {
                  const isBusy = busyRecipientId === recipient.id;
                  return (
                    <div
                      key={recipient.id}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                        recipient.isActive
                          ? 'border-slate-200/90 bg-white'
                          : 'border-slate-200/60 bg-slate-50/70 opacity-75'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {recipient.name}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              recipient.isActive
                                ? 'bg-emerald-100/80 text-emerald-700'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {recipient.isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                          {recipient.email}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={recipient.isActive}
                          disabled={isBusy}
                          onClick={() => void handleToggleRecipient(recipient)}
                          title={recipient.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          className={`relative inline-flex h-5 w-9 cursor-pointer rounded-full transition-colors disabled:opacity-50 ${
                            recipient.isActive ? 'bg-indigo-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`pointer-events-none mt-0.5 inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                              recipient.isActive ? 'translate-x-4.5' : 'translate-x-0.5'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteRecipient(recipient)}
                          title="Hapus penerima"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Test SMTP Card */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <Send className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Uji Kirim Email (Test SMTP)
                </h3>
                <p className="text-xs text-slate-500">
                  Verifikasi koneksi server SMTP lokal dengan pengaturan pada form.
                </p>
              </div>
            </div>

            <form onSubmit={handleSendTest} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Email Tujuan Uji (Opsional)
                </label>
                <input
                  type="email"
                  placeholder="Kosongkan untuk kirim ke semua penerima aktif"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <button
                type="submit"
                disabled={isTesting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                {isTesting ? 'Mengirim Email Uji...' : 'Kirim Email Uji Sekarang'}
              </button>
            </form>

            {testResult && (
              <div
                className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs ${
                  testResult.success
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {testResult.success ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <p className="leading-relaxed">{testResult.message}</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default EmailSettingsSection;

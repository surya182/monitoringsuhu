import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  PenLine,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_REPORT_SETTINGS,
  reportService,
} from '../../services/reportService';
import type { ReportSettings } from '../../types';
import DummyReportLogo from '../reports/DummyReportLogo';

const MAX_IMAGE_BYTES = 1024 * 1024; // 1 MB

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File harus berupa gambar (PNG, JPG, SVG, atau WebP).'));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      reject(new Error('Ukuran file gambar maksimal 1 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

const ReportSettingsSection: React.FC = () => {
  const { pushToast } = useToast();
  const [settings, setSettings] = useState<ReportSettings>(DEFAULT_REPORT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const leftSigInputRef = useRef<HTMLInputElement | null>(null);
  const rightSigInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    void reportService.getSettings().then(({ data, isDemo }) => {
      if (!active) return;
      setSettings(data);
      setIsOffline(isDemo);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoDataUrl' | 'leftSignatorySignatureDataUrl' | 'rightSignatorySignatureDataUrl'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const dataUrl = await readImageAsDataUrl(file);
      setSettings((prev) => ({ ...prev, [field]: dataUrl }));
      pushToast({
        variant: 'info',
        title: 'Gambar dimuat',
        description: 'Klik "Simpan Pengaturan Laporan" untuk menerapkan perubahan.',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Upload gambar gagal',
        description: err instanceof Error ? err.message : 'Format gambar tidak valid.',
      });
    }
  };

  const handleResetDefaults = () => {
    setSettings({
      ...DEFAULT_REPORT_SETTINGS,
      id: settings.id,
    });
    pushToast({
      variant: 'info',
      title: 'Form dikembalikan ke default',
      description: 'Klik "Simpan Pengaturan Laporan" untuk menyimpan perubahan.',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const { data, isDemo } = await reportService.saveSettings({
        documentNumber: settings.documentNumber,
        effectiveDate: settings.effectiveDate,
        revision: settings.revision,
        pageLabel: settings.pageLabel,
        formLabel: settings.formLabel,
        documentTitle: settings.documentTitle,
        footerTagline: settings.footerTagline,
        logoDataUrl: settings.logoDataUrl,
        clearLogo: settings.logoDataUrl === null,
        leftSignatoryTitle: settings.leftSignatoryTitle,
        leftSignatoryName: settings.leftSignatoryName,
        leftSignatorySignatureDataUrl: settings.leftSignatorySignatureDataUrl,
        clearLeftSignature: settings.leftSignatorySignatureDataUrl === null,
        rightSignatoryTitle: settings.rightSignatoryTitle,
        rightSignatoryName: settings.rightSignatoryName,
        rightSignatorySignatureDataUrl: settings.rightSignatorySignatureDataUrl,
        clearRightSignature: settings.rightSignatorySignatureDataUrl === null,
        timezoneOffsetHours: settings.timezoneOffsetHours,
      });

      setSettings(data);
      setIsOffline(isDemo);
      pushToast({
        variant: 'success',
        title: 'Pengaturan laporan tersimpan',
        description: isDemo
          ? 'Disimpan ke penyimpanan lokal browser (backend offline).'
          : 'Template laporan, logo, dan penandatangan berhasil disimpan ke database.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 animate-pulse">
        <div className="lg:col-span-5 h-80 rounded-3xl bg-white border border-slate-200/80" />
        <div className="lg:col-span-7 h-96 rounded-3xl bg-white border border-slate-200/80" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {isOffline && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-800">
          Backend DCEMS tidak terhubung — perubahan template laporan akan disimpan sementara di
          browser lokal sampai backend aktif.
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Logo & Document Metadata */}
        <div className="space-y-6 lg:col-span-5">
          {/* Logo Card */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                  <ImageIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Logo Formulir Laporan</h3>
                  <p className="text-xs text-slate-500">
                    Default menggunakan logo dummy, dapat diganti kapan saja.
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  settings.logoDataUrl
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {settings.logoDataUrl ? 'Logo Kustom' : 'Logo Dummy'}
              </span>
            </div>

            <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-5">
              {settings.logoDataUrl ? (
                <img
                  src={settings.logoDataUrl}
                  alt="Preview Logo Laporan"
                  className="max-h-20 max-w-[200px] object-contain"
                />
              ) : (
                <DummyReportLogo className="h-16 w-44" />
              )}
              <p className="mt-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                {settings.formLabel || 'FORMULIR KERJA'}
              </p>
            </div>

            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/svg+xml,image/webp"
              onChange={(e) => void handleImageUpload(e, 'logoDataUrl')}
              className="hidden"
            />

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5" />
                Unggah Logo Baru
              </button>

              {settings.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, logoDataUrl: null }))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Pakai Logo Dummy
                </button>
              )}
            </div>
            <p className="mt-2.5 text-[11px] text-slate-400">
              Format: PNG (disarankan latar transparan), JPG, SVG, atau WebP. Maksimal 1 MB.
            </p>
          </section>

          {/* Header & Footer Metadata Card */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Metadata Formulir</h3>
                <p className="text-xs text-slate-500">
                  Isi kotak header dan footer pada dokumen PDF.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  No. Dokumen
                </label>
                <input
                  type="text"
                  required
                  value={settings.documentNumber}
                  onChange={(e) =>
                    setSettings({ ...settings, documentNumber: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Tgl Efektif
                </label>
                <input
                  type="text"
                  required
                  value={settings.effectiveDate}
                  onChange={(e) =>
                    setSettings({ ...settings, effectiveDate: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Revisi
                </label>
                <input
                  type="text"
                  required
                  value={settings.revision}
                  onChange={(e) => setSettings({ ...settings, revision: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Halaman
                </label>
                <input
                  type="text"
                  required
                  value={settings.pageLabel}
                  onChange={(e) => setSettings({ ...settings, pageLabel: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Label Bawah Logo
              </label>
              <input
                type="text"
                required
                value={settings.formLabel}
                onChange={(e) => setSettings({ ...settings, formLabel: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Judul Dokumen
              </label>
              <input
                type="text"
                required
                value={settings.documentTitle}
                onChange={(e) => setSettings({ ...settings, documentTitle: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Tagline Footer
                </label>
                <input
                  type="text"
                  value={settings.footerTagline}
                  onChange={(e) =>
                    setSettings({ ...settings, footerTagline: e.target.value })
                  }
                  placeholder="Andal Melayani"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Zona Waktu Laporan
                </label>
                <select
                  value={settings.timezoneOffsetHours}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      timezoneOffsetHours: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                >
                  <option value={7}>WIB (UTC+7)</option>
                  <option value={8}>WITA (UTC+8)</option>
                  <option value={9}>WIT (UTC+9)</option>
                  <option value={0}>UTC (UTC+0)</option>
                </select>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Two Signatories */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-7 shadow-xs space-y-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Konfigurasi Penandatangan Laporan
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dua kolom penandatangan (kiri & kanan) dengan nilai awal statis yang dapat
                    diubah sewaktu-waktu.
                  </p>
                </div>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-100">
                <CheckCircle2 className="h-3.5 w-3.5" />
                2 Signatory
              </span>
            </div>

            {/* Signatory 1 (Left) */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <PenLine className="h-3.5 w-3.5 text-indigo-500" />
                  Penandatangan 1 (Kiri)
                </span>
                <span className="text-[11px] text-slate-400">Posisi kiri bawah formulir</span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Jabatan / Role
                  </label>
                  <input
                    type="text"
                    required
                    value={settings.leftSignatoryTitle}
                    onChange={(e) =>
                      setSettings({ ...settings, leftSignatoryTitle: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={settings.leftSignatoryName}
                    onChange={(e) =>
                      setSettings({ ...settings, leftSignatoryName: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm uppercase outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  {settings.leftSignatorySignatureDataUrl ? (
                    <img
                      src={settings.leftSignatorySignatureDataUrl}
                      alt="Tanda tangan kiri"
                      className="h-10 max-w-[110px] object-contain"
                    />
                  ) : (
                    <div className="flex h-10 w-24 items-center justify-center rounded-lg border border-dashed border-slate-200 text-[10px] text-slate-400">
                      Kosong (TTD basah)
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-700">
                      Gambar Tanda Tangan (Opsional)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Kosongkan jika ingin ditandatangani secara manual setelah dicetak.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={leftSigInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    onChange={(e) => void handleImageUpload(e, 'leftSignatorySignatureDataUrl')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => leftSigInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Unggah
                  </button>
                  {settings.leftSignatorySignatureDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          leftSignatorySignatureDataUrl: null,
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Signatory 2 (Right) */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <PenLine className="h-3.5 w-3.5 text-emerald-500" />
                  Penandatangan 2 (Kanan)
                </span>
                <span className="text-[11px] text-slate-400">Posisi kanan bawah formulir</span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Jabatan / Role
                  </label>
                  <input
                    type="text"
                    required
                    value={settings.rightSignatoryTitle}
                    onChange={(e) =>
                      setSettings({ ...settings, rightSignatoryTitle: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={settings.rightSignatoryName}
                    onChange={(e) =>
                      setSettings({ ...settings, rightSignatoryName: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm uppercase outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  {settings.rightSignatorySignatureDataUrl ? (
                    <img
                      src={settings.rightSignatorySignatureDataUrl}
                      alt="Tanda tangan kanan"
                      className="h-10 max-w-[110px] object-contain"
                    />
                  ) : (
                    <div className="flex h-10 w-24 items-center justify-center rounded-lg border border-dashed border-slate-200 text-[10px] text-slate-400">
                      Kosong (TTD basah)
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-700">
                      Gambar Tanda Tangan (Opsional)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Kosongkan jika ingin ditandatangani secara manual setelah dicetak.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={rightSigInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    onChange={(e) => void handleImageUpload(e, 'rightSignatorySignatureDataUrl')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => rightSigInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Unggah
                  </button>
                  {settings.rightSignatorySignatureDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          rightSignatorySignatureDataUrl: null,
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Save Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Default
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-blue-500 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan Laporan'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </form>
  );
};

export default ReportSettingsSection;

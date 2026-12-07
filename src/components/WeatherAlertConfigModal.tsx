import React, { useState, useEffect } from 'react';
import { X, ShieldCheck, AlertTriangle, Save, Lock } from 'lucide-react';
import { WeatherAlertThresholdConfig } from '../types';
import { createAdminThresholdDraftTemplate } from '../utils/weatherWiii';

interface WeatherAlertConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  adminEmail: string;
  currentConfig: WeatherAlertThresholdConfig | null | undefined;
  onSaveConfig: (config: WeatherAlertThresholdConfig) => Promise<void> | void;
}

export const WeatherAlertConfigModal: React.FC<WeatherAlertConfigModalProps> = ({
  isOpen,
  onClose,
  isAdmin,
  adminEmail,
  currentConfig,
  onSaveConfig,
}) => {
  const [form, setForm] = useState<WeatherAlertThresholdConfig>(() =>
    currentConfig ? { ...currentConfig } : createAdminThresholdDraftTemplate(adminEmail)
  );
  const [confirmValidated, setConfirmValidated] = useState<boolean>(
    Boolean(currentConfig?.isValidated)
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setForm(
        currentConfig
          ? { ...currentConfig }
          : createAdminThresholdDraftTemplate(adminEmail)
      );
      setConfirmValidated(Boolean(currentConfig?.isValidated));
      setErrorMsg(null);
    }
  }, [isOpen, currentConfig, adminEmail]);

  if (!isOpen) return null;

  const handleNumberChange = (field: keyof WeatherAlertThresholdConfig, val: string) => {
    const num = Number(val);
    setForm((prev) => ({
      ...prev,
      [field]: Number.isFinite(num) ? num : 0,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isAdmin) {
      setErrorMsg('Akses ditolak: hanya Administrator yang dapat menyimpan threshold operasional.');
      return;
    }

    if (form.windSpeedWarningKt > form.windSpeedAlertKt) {
      setErrorMsg('Wind Speed Warning tidak boleh lebih besar dari Wind Speed Alert.');
      return;
    }
    if (form.windGustWarningKt > form.windGustAlertKt) {
      setErrorMsg('Wind Gust Warning tidak boleh lebih besar dari Wind Gust Alert.');
      return;
    }
    if (form.rainfallWarningMm > form.rainfallAlertMm) {
      setErrorMsg('Curah Hujan Warning tidak boleh lebih besar dari Curah Hujan Alert.');
      return;
    }
    if (form.visibilityAlertM > form.visibilityWarningM) {
      setErrorMsg('Visibility Alert (batas lebih kritis/rendah) harus <= Visibility Warning.');
      return;
    }
    if (form.tempHighWarningC > form.tempHighAlertC) {
      setErrorMsg('Suhu Warning tidak boleh lebih besar dari Suhu Alert.');
      return;
    }
    if (!form.sopReference.trim()) {
      setErrorMsg('Referensi SOP / Dokumen Kajian Risiko wajib diisi sebelum validasi threshold.');
      return;
    }
    if (!confirmValidated) {
      setErrorMsg('Centang konfirmasi validasi Administrator untuk mengaktifkan threshold.');
      return;
    }

    const nowIso = new Date().toISOString();
    const payload: WeatherAlertThresholdConfig = {
      ...form,
      id: form.id || 'wiii_cgk_default',
      isValidated: true,
      validatedByAdmin: adminEmail,
      validatedAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      setSaving(true);
      await onSaveConfig(payload);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan konfigurasi threshold.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#263238]/50 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-[#E5E7EB] dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 bg-[#E8F7F7] dark:bg-slate-800 text-[#263238] dark:text-white flex items-center justify-between border-b-2 border-[#79CDD0]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-[#79CDD0]/50 flex items-center justify-center text-[#0E6B6E] dark:text-[#79CDD0]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#263238] dark:text-white">
                Konfigurasi Threshold Alert Cuaca–Satwa WIII
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-slate-300">
                Pengaturan ambang batas peringatan berbasis SOP Bandara Soekarno-Hatta
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#64748B] hover:text-[#263238] hover:bg-white rounded-lg cursor-pointer transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
          {!isAdmin && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <Lock className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <div>
                <strong>Mode Baca (Read-Only):</strong> Anda tidak dalam mode Administrator. Silakan aktifkan akses Admin untuk mengubah dan memvalidasi threshold.
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F9FBFC] dark:bg-slate-900/50 space-y-2">
              <div className="font-bold text-[#263238] dark:text-white">Kecepatan Angin (Knot)</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Warning (&ge;)</span>
                  <input
                    type="number"
                    step="0.5"
                    disabled={!isAdmin}
                    value={form.windSpeedWarningKt}
                    onChange={(e) => handleNumberChange('windSpeedWarningKt', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Alert (&ge;)</span>
                  <input
                    type="number"
                    step="0.5"
                    disabled={!isAdmin}
                    value={form.windSpeedAlertKt}
                    onChange={(e) => handleNumberChange('windSpeedAlertKt', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F9FBFC] dark:bg-slate-900/50 space-y-2">
              <div className="font-bold text-[#263238] dark:text-white">Wind Gust (Knot)</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Warning (&ge;)</span>
                  <input
                    type="number"
                    step="0.5"
                    disabled={!isAdmin}
                    value={form.windGustWarningKt}
                    onChange={(e) => handleNumberChange('windGustWarningKt', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Alert (&ge;)</span>
                  <input
                    type="number"
                    step="0.5"
                    disabled={!isAdmin}
                    value={form.windGustAlertKt}
                    onChange={(e) => handleNumberChange('windGustAlertKt', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F9FBFC] dark:bg-slate-900/50 space-y-2">
              <div className="font-bold text-[#263238] dark:text-white">Curah Hujan (mm)</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Warning (&ge;)</span>
                  <input
                    type="number"
                    step="0.5"
                    disabled={!isAdmin}
                    value={form.rainfallWarningMm}
                    onChange={(e) => handleNumberChange('rainfallWarningMm', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Alert (&ge;)</span>
                  <input
                    type="number"
                    step="0.5"
                    disabled={!isAdmin}
                    value={form.rainfallAlertMm}
                    onChange={(e) => handleNumberChange('rainfallAlertMm', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F9FBFC] dark:bg-slate-900/50 space-y-2">
              <div className="font-bold text-[#263238] dark:text-white">Jarak Pandang / Visibility (Meter)</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Warning (&le;)</span>
                  <input
                    type="number"
                    step="100"
                    disabled={!isAdmin}
                    value={form.visibilityWarningM}
                    onChange={(e) => handleNumberChange('visibilityWarningM', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Alert (&le;)</span>
                  <input
                    type="number"
                    step="100"
                    disabled={!isAdmin}
                    value={form.visibilityAlertM}
                    onChange={(e) => handleNumberChange('visibilityAlertM', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F9FBFC] dark:bg-slate-900/50 space-y-2">
              <div className="font-bold text-[#263238] dark:text-white">Suhu Udara Tinggi (°C)</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Warning (&ge;)</span>
                  <input
                    type="number"
                    step="0.5"
                    disabled={!isAdmin}
                    value={form.tempHighWarningC}
                    onChange={(e) => handleNumberChange('tempHighWarningC', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">Alert (&ge;)</span>
                  <input
                    type="number"
                    step="0.5"
                    disabled={!isAdmin}
                    value={form.tempHighAlertC}
                    onChange={(e) => handleNumberChange('tempHighAlertC', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F9FBFC] dark:bg-slate-900/50 space-y-2">
              <div className="font-bold text-[#263238] dark:text-white">Kelembaban &amp; Badai Petir</div>
              <div className="grid grid-cols-2 gap-2 items-end">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#64748B]">RH Warning (&ge; %)</span>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    value={form.humidityHighWarningPct}
                    onChange={(e) => handleNumberChange('humidityHighWarningPct', e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-2 h-8 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={form.thunderstormAlert}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, thunderstormAlert: e.target.checked }))
                    }
                    className="rounded border-[#E5E7EB] accent-[#79CDD0]"
                  />
                  <span className="font-semibold text-[#263238] dark:text-slate-200">
                    Alert Thunderstorm
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* SOP Reference & Notes */}
          <div className="space-y-3 pt-1">
            <label className="block space-y-1">
              <span className="font-bold text-[#263238] dark:text-white">
                Referensi SOP / Dokumen Kajian Risiko <span className="text-[#B92B1C]">*</span>
              </span>
              <input
                type="text"
                disabled={!isAdmin}
                placeholder="Contoh: SOP-WHU-CGK-04 / WHMP Bab 5 Rev. 2026"
                value={form.sopReference}
                onChange={(e) => setForm((prev) => ({ ...prev, sopReference: e.target.value }))}
                className="w-full h-9 px-3 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F9FBFC] dark:bg-slate-800 text-[#263238] dark:text-white"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-bold text-[#263238] dark:text-white">Catatan Validasi Operasional</span>
              <textarea
                rows={2}
                disabled={!isAdmin}
                placeholder="Catatan penetapan batas peringatan oleh Koordinator / Admin WHU..."
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                className="w-full p-2.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F9FBFC] dark:bg-slate-800 text-[#263238] dark:text-white"
              />
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#E8F7F7]/80 dark:bg-slate-800/70 border border-[#79CDD0]/50 dark:border-slate-700 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={confirmValidated}
                onChange={(e) => setConfirmValidated(e.target.checked)}
                className="mt-0.5 rounded border-[#E5E7EB]"
              />
              <span className="text-[11px] text-[#263238] dark:text-slate-200 leading-relaxed">
                Saya menyatakan ambang batas peringatan cuaca–satwa di atas telah diverifikasi sesuai kondisi operasional Bandar Udara Soekarno-Hatta (WIII) oleh Administrator (<strong>{adminEmail}</strong>).
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E7EB] dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-[#64748B] dark:text-slate-300 font-semibold hover:bg-[#F5F7F9] dark:hover:bg-slate-800 cursor-pointer"
            >
              Tutup
            </button>
            {isAdmin && (
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#79CDD0] hover:bg-[#62BFC3] text-[#263238] font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Menyimpan...' : 'Validasi & Simpan Threshold'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

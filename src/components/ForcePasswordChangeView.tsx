import React, { useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle2,
  XCircle,
  LogOut,
  AlertTriangle,
} from 'lucide-react';
import {
  DEFAULT_AUTH_POLICY,
  changePasswordOnServer,
  maskNik,
  validateStrongPassword,
} from '../firebase/authAccountService';
import { AuthPolicySettings, UserAccountProfile } from '../types';

interface ForcePasswordChangeViewProps {
  profile: UserAccountProfile;
  policy?: AuthPolicySettings;
  onPasswordChanged: (updatedProfile: UserAccountProfile, policy?: AuthPolicySettings) => void;
  onLogout: () => void;
}

export const ForcePasswordChangeView: React.FC<ForcePasswordChangeViewProps> = ({
  profile,
  policy,
  onPasswordChanged,
  onLogout,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const minLength = Math.max(
    10,
    Number(policy?.min_password_length || DEFAULT_AUTH_POLICY.min_password_length)
  );

  const validation = useMemo(
    () =>
      validateStrongPassword(newPassword, {
        nik: profile.nik,
        username: profile.username,
        nama: profile.nama,
        minLength,
      }),
    [newPassword, profile.nik, profile.username, profile.nama, minLength]
  );
  const matchesConfirm = newPassword.length > 0 && newPassword === confirmPassword;
  const differsFromCurrent = newPassword.length > 0 && newPassword !== currentPassword;

  const strengthColor =
    validation.strengthScore >= 4
      ? 'bg-[#2E7D32]'
      : validation.strengthScore === 3
      ? 'bg-[#0E6B6E]'
      : validation.strengthScore === 2
      ? 'bg-[#FCB040]'
      : 'bg-[#F26657]';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!currentPassword) {
      setErrorMsg('Masukkan kata sandi saat ini (password awal / sementara).');
      return;
    }
    if (!differsFromCurrent) {
      setErrorMsg('Kata sandi baru tidak boleh sama dengan kata sandi sebelumnya.');
      return;
    }
    if (!validation.valid) {
      setErrorMsg(validation.errors[0] || 'Kata sandi baru belum memenuhi ketentuan keamanan.');
      return;
    }
    if (!matchesConfirm) {
      setErrorMsg('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await changePasswordOnServer(currentPassword, newPassword);
      if (!result.ok || !result.user) {
        setErrorMsg(
          result.details?.length ? result.details[0] : result.error || 'Gagal memperbarui kata sandi.'
        );
        return;
      }
      onPasswordChanged(result.user, result.policy);
    } catch {
      setErrorMsg('Gagal menghubungi server. Coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F7F9] text-[#263238] flex flex-col items-center justify-center px-4 py-6">
      <div className="w-full max-w-[390px] bg-white border border-[#E5E7EB] rounded-2xl shadow-[0_12px_36px_-12px_rgba(38,50,56,0.14)] overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#FCB040] via-[#79CDD0] to-[#A2C02F]" />

        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#FFF4E5] border border-[#FCB040] text-[#9A5B00] flex items-center justify-center flex-shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-[#263238] leading-tight">
                  Buat Kata Sandi Baru
                </h1>
                <p className="text-xs text-[#64748B]">
                  {profile.nama} • NIK {maskNik(profile.nik)}
                </p>
              </div>
            </div>
          </div>

          <div className="mb-4 p-3 rounded-xl bg-[#FFF4E5]/70 border border-[#FCB040]/70 text-xs text-[#7A4400] leading-relaxed">
            Demi keamanan akun operasional WHU CGK, Anda wajib mengganti kata sandi awal sebelum mengakses sistem.
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-[#FFF0EE] border border-[#F26657]/60 text-[#9F1D11] text-sm flex items-start gap-2"
            >
              <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span className="font-medium leading-snug">{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <div>
              <label
                htmlFor="pwd-current"
                className="block text-sm font-semibold text-[#263238] mb-1"
              >
                Kata Sandi Saat Ini
              </label>
              <div className="relative">
                <input
                  id="pwd-current"
                  type={showCurrent ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Kata sandi awal / sementara"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full min-h-[46px] pl-3.5 pr-12 py-2.5 text-base bg-white border border-[#CBD5E1] rounded-xl text-[#263238] focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((p) => !p)}
                  aria-label="Tampilkan atau sembunyikan sandi saat ini"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#263238] cursor-pointer"
                >
                  {showCurrent ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="pwd-new"
                className="block text-sm font-semibold text-[#263238] mb-1"
              >
                Kata Sandi Baru
              </label>
              <div className="relative">
                <input
                  id="pwd-new"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder={`Minimal ${minLength} karakter`}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full min-h-[46px] pl-3.5 pr-12 py-2.5 text-base bg-white border border-[#CBD5E1] rounded-xl text-[#263238] focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNew((p) => !p)}
                  aria-label="Tampilkan atau sembunyikan sandi baru"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#263238] cursor-pointer"
                >
                  {showNew ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              {newPassword.length > 0 && (
                <div className="mt-2">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[#64748B]">Kekuatan Sandi:</span>
                    <span className="font-bold text-[#263238]">{validation.strengthLabel}</span>
                  </div>
                  <div className="h-2 w-full bg-[#E5E7EB] rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${strengthColor}`}
                      style={{ width: `${Math.max(15, (validation.strengthScore / 4) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="pwd-confirm"
                className="block text-sm font-semibold text-[#263238] mb-1"
              >
                Konfirmasi Kata Sandi Baru
              </label>
              <div className="relative">
                <input
                  id="pwd-confirm"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Ulangi kata sandi baru"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full min-h-[46px] pl-3.5 pr-12 py-2.5 text-base bg-white border border-[#CBD5E1] rounded-xl text-[#263238] focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((p) => !p)}
                  aria-label="Tampilkan atau sembunyikan konfirmasi sandi"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#263238] cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Live Requirements Checklist */}
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E5E7EB] space-y-1.5 text-xs">
              <div className="flex items-center gap-2">
                {newPassword.length >= minLength ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2E7D32] flex-shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#94A3B8] flex-shrink-0" />
                )}
                <span>Minimal {minLength} karakter</span>
              </div>
              <div className="flex items-center gap-2">
                {newPassword.length > 0 &&
                !validation.errors.some(
                  (err) => err.includes('NIK') || err.includes('nama') || err.includes('username')
                ) ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2E7D32] flex-shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#94A3B8] flex-shrink-0" />
                )}
                <span>Tidak sama dengan/mengandung NIK, username, atau nama</span>
              </div>
              <div className="flex items-center gap-2">
                {newPassword.length >= minLength &&
                !validation.errors.some((err) => err.includes('urutan') || err.includes('umum')) ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2E7D32] flex-shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#94A3B8] flex-shrink-0" />
                )}
                <span>Bukan pola urutan sederhana / kata sandi umum</span>
              </div>
              <div className="flex items-center gap-2">
                {differsFromCurrent ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2E7D32] flex-shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#94A3B8] flex-shrink-0" />
                )}
                <span>Berbeda dari kata sandi sebelumnya</span>
              </div>
              <div className="flex items-center gap-2">
                {matchesConfirm ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2E7D32] flex-shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#94A3B8] flex-shrink-0" />
                )}
                <span>Konfirmasi kata sandi cocok</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={
                isSubmitting ||
                !validation.valid ||
                !matchesConfirm ||
                !differsFromCurrent ||
                !currentPassword
              }
              className="w-full min-h-[48px] bg-[#0E6B6E] hover:bg-[#0A5457] disabled:opacity-50 text-white font-bold text-base rounded-xl shadow-sm transition cursor-pointer"
            >
              {isSubmitting ? 'Menyimpan Kata Sandi...' : 'Simpan Kata Sandi & Aktifkan Akun'}
            </button>

            <button
              type="button"
              onClick={onLogout}
              disabled={isSubmitting}
              className="w-full min-h-[44px] bg-white hover:bg-[#F5F7F9] border border-[#CBD5E1] text-[#64748B] hover:text-[#263238] text-sm font-semibold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

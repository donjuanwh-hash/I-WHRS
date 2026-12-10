import React, { useState } from 'react';
import { Eye, EyeOff, Lock, AlertTriangle, UserCheck } from 'lucide-react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import {
  loginWithGoogleOwnerToken,
  loginWithNikAndPassword,
  normalizeNik,
} from '../firebase/authAccountService';
import { ADMIN_EMAIL, AuthPolicySettings, UserAccountProfile } from '../types';

interface LoginGateViewProps {
  externalError?: string | null;
  onAuthenticated: (user: UserAccountProfile, policy?: AuthPolicySettings) => void;
  onLoginAuditEvent?: (info: { nik?: string; success: boolean; reason?: string; uid?: string }) => void;
}

export const LoginGateView: React.FC<LoginGateViewProps> = ({
  externalError,
  onAuthenticated,
  onLoginAuditEvent,
}) => {
  const [nik, setNik] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLockedMsg, setIsLockedMsg] = useState<boolean>(false);

  const displayError = errorMsg || externalError || null;

  const handleNikLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNik = normalizeNik(nik);
    if (!cleanNik || !password) {
      setIsLockedMsg(false);
      setErrorMsg('Masukkan NIK karyawan dan kata sandi Anda.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setIsLockedMsg(false);

    try {
      const result = await loginWithNikAndPassword(cleanNik, password);
      if (!result.ok || !result.user) {
        const locked =
          result.code === 'ACCOUNT_LOCKED' ||
          result.code === 'RATE_LIMITED' ||
          result.code === 'ACTIVATION_EXPIRED' ||
          Boolean(result.lockedUntil);
        setIsLockedMsg(locked);
        setErrorMsg(result.error || 'NIK atau kata sandi salah');
        onLoginAuditEvent?.({
          nik: cleanNik,
          success: false,
          reason: result.code || 'invalid_credentials',
        });
        return;
      }

      onLoginAuditEvent?.({
        nik: cleanNik,
        success: true,
        uid: result.user.uid,
      });
      onAuthenticated(result.user, result.policy);
    } catch {
      setErrorMsg('Gagal menghubungi server autentikasi. Periksa koneksi Anda.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleOwnerSignIn = async () => {
    setIsGoogleLoading(true);
    setErrorMsg(null);
    setIsLockedMsg(false);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = cred.user.email || '';
      if (!cred.user.emailVerified || email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        await signOut(auth).catch(() => {});
        setErrorMsg('Akses ditolak: Akun Google tersebut tidak terdaftar sebagai Administrator Utama.');
        return;
      }
      const idToken = await cred.user.getIdToken();
      const result = await loginWithGoogleOwnerToken(idToken);
      if (!result.ok || !result.user) {
        await signOut(auth).catch(() => {});
        setErrorMsg(result.error || 'Gagal memverifikasi sesi Administrator Utama.');
        return;
      }
      onLoginAuditEvent?.({ nik: 'ADMINUTAMA', success: true, uid: result.user.uid });
      onAuthenticated(result.user, result.policy);
    } catch (err: any) {
      if (err?.code === 'auth/popup-blocked') {
        setErrorMsg('Popup Google diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.');
      } else if (err?.code === 'auth/unauthorized-domain') {
        setErrorMsg('Domain ini belum terdaftar pada Authorized Domains Firebase Authentication.');
      } else if (err?.code !== 'auth/popup-closed-by-user') {
        setErrorMsg(
          err?.message
            ? `Gagal masuk menggunakan akun Google Administrator (${err.code || err.message}).`
            : 'Gagal masuk menggunakan akun Google Administrator.'
        );
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F7F9] text-[#263238] flex flex-col items-center px-4 py-3 sm:py-5 overflow-y-auto">
      <div className="my-auto w-full max-w-[400px] bg-white border border-[#E5E7EB] rounded-2xl shadow-[0_12px_36px_-12px_rgba(38,50,56,0.14)] overflow-hidden">
        <div className="h-1 w-full bg-gradient-to-r from-[#79CDD0] via-[#A2C02F] to-[#FCB040]" />

        <div className="px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col items-center text-center mb-3.5">
            <img
              src="/assets/aistudio/Logo_WHMS_dengan_Siluet_Satwa_liar-dikompresi_98931e87.jpg"
              alt="Logo WHMS WHU Operational CGK"
              referrerPolicy="no-referrer"
              className="h-16 sm:h-20 w-auto max-w-full object-contain mb-1"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B6E]">
              Bandar Udara Soekarno-Hatta (CGK)
            </div>
            <h1 className="text-lg font-extrabold text-[#263238] leading-tight">
              WHU Operational System
            </h1>
            <p className="mt-1 text-xs text-[#64748B] leading-snug">
              Masuk dengan NIK karyawan terdaftar atau akun Administrator Utama.
            </p>
          </div>

          {displayError && (
            <div
              role="alert"
              className={`mb-3 p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                isLockedMsg
                  ? 'bg-[#FFF4E5] border-[#FCB040] text-[#7A4400]'
                  : 'bg-[#FFF0EE] border-[#F26657]/60 text-[#9F1D11]'
              }`}
            >
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span className="leading-snug font-medium">{displayError}</span>
            </div>
          )}

          <form onSubmit={handleNikLogin} className="space-y-3" noValidate>
            <div>
              <label
                htmlFor="whu-login-nik"
                className="block text-xs font-semibold text-[#263238] mb-1"
              >
                NIK Karyawan
              </label>
              <input
                id="whu-login-nik"
                type="text"
                inputMode="text"
                autoComplete="username"
                autoCapitalize="characters"
                placeholder="Masukkan NIK karyawan"
                value={nik}
                onChange={(e) => setNik(e.target.value)}
                disabled={isSubmitting}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl text-[#263238] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#79CDD0] focus:border-[#0E6B6E]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="whu-login-password"
                className="block text-xs font-semibold text-[#263238] mb-1"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  id="whu-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full min-h-[42px] pl-3 pr-11 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl text-[#263238] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#79CDD0] focus:border-[#0E6B6E]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#263238] hover:bg-[#F5F7F9] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || isGoogleLoading}
              className="w-full min-h-[44px] px-4 py-2 bg-[#0E6B6E] hover:bg-[#0A5457] active:scale-[0.99] disabled:opacity-60 text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>{isSubmitting ? 'Memverifikasi...' : 'Masuk'}</span>
            </button>
          </form>

          <div className="mt-3.5 pt-3 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={handleGoogleOwnerSignIn}
              disabled={isSubmitting || isGoogleLoading}
              className="w-full min-h-[42px] px-4 py-2 bg-[#F8FAFC] hover:bg-[#E8F7F7] border border-[#CBD5E1] text-[#263238] text-sm font-semibold rounded-xl transition flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-[#0E6B6E] shrink-0" />
              <span>
                {isGoogleLoading ? 'Membuka Google...' : 'Masuk Admin Utama (Google)'}
              </span>
            </button>
            <p className="mt-2 text-[11px] text-center text-[#64748B] leading-snug">
              Personel baru login dengan password awal dari Admin &amp; wajib ganti sandi pada login pertama.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

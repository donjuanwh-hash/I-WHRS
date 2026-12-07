import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, AlertTriangle, UserCheck } from 'lucide-react';
import { signInWithEmailAndPassword, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import { nikToInternalEmail, normalizeNik } from '../firebase/authAccountService';
import { ADMIN_EMAIL } from '../types';

interface LoginGateViewProps {
  externalError?: string | null;
  onLoginAuditEvent?: (info: { nik?: string; success: boolean; reason?: string; uid?: string }) => void;
}

export const LoginGateView: React.FC<LoginGateViewProps> = ({
  externalError,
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
      // 1. Pre-check lockout and device/IP rate limit on backend
      const checkResp = await fetch('/api/auth/login-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nik: cleanNik }),
      });
      const checkData = await checkResp.json().catch(() => ({}));

      if (!checkResp.ok || !checkData.ok) {
        setIsLockedMsg(Boolean(checkData.locked || checkResp.status === 423));
        setErrorMsg(
          checkData.error ||
            'Terlalu banyak percobaan login gagal. Coba beberapa saat lagi atau hubungi Administrator.'
        );
        setIsSubmitting(false);
        return;
      }

      // 2. Authenticate with Firebase Auth using internal NIK email
      const email = nikToInternalEmail(cleanNik);
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const token = await cred.user.getIdToken();

      // 3. Report login success to reset rate-limit lockout window
      await fetch('/api/auth/login-result', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ nik: cleanNik, success: true }),
      }).catch(() => {});

      onLoginAuditEvent?.({ nik: cleanNik, success: true, uid: cred.user.uid });
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Autentikasi NIK belum aktif pada proyek Firebase. Administrator harus mengaktifkan metode Email/Password di Firebase Console.'
        );
        setIsSubmitting(false);
        return;
      }

      // Record failure on server & retrieve generic or lockout message
      try {
        const resResp = await fetch('/api/auth/login-result', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nik: cleanNik, success: false }),
        });
        const resData = await resResp.json().catch(() => ({}));
        const locked = Boolean(resData.locked || resResp.status === 423);
        setIsLockedMsg(locked);
        setErrorMsg(resData.error || 'NIK atau kata sandi salah');
      } catch {
        setErrorMsg('NIK atau kata sandi salah');
      }

      onLoginAuditEvent?.({
        nik: cleanNik,
        success: false,
        reason: code || 'invalid_credentials',
      });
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
      onLoginAuditEvent?.({ nik: 'ADMINUTAMA', success: true, uid: cred.user.uid });
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setErrorMsg('Gagal masuk menggunakan akun Google Administrator.');
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F7F9] text-[#263238] flex flex-col items-center justify-center px-4 py-6">
      <div className="w-full max-w-[390px] bg-white border border-[#E5E7EB] rounded-2xl shadow-[0_12px_36px_-12px_rgba(38,50,56,0.14)] overflow-hidden">
        {/* Header Bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#79CDD0] via-[#A2C02F] to-[#FCB040]" />

        <div className="pt-2 px-5 pb-5 sm:px-6 sm:pb-6">
          <div className="flex flex-col items-center text-center mb-4">
            <img
              src="/assets/aistudio/Logo_WHMS_dengan_Siluet_Satwa_liar-dikompresi_98931e87.jpg"
              alt="Logo WHMS WHU Operational CGK"
              className="w-48 sm:w-52 max-w-full h-auto object-contain -mb-2"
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
          </div>

          <div className="mb-5 p-3 rounded-xl bg-[#E8F7F7]/70 border border-[#79CDD0]/50 flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0E6B6E] flex-shrink-0 mt-0.5" />
            <p className="text-xs text-[#263238] leading-relaxed">
              Masuk menggunakan <strong>NIK karyawan</strong> yang telah didaftarkan oleh Administrator pada Menu Pleton.
            </p>
          </div>

          {displayError && (
            <div
              role="alert"
              className={`mb-4 p-3 rounded-xl border text-sm flex items-start gap-2.5 ${
                isLockedMsg
                  ? 'bg-[#FFF4E5] border-[#FCB040] text-[#7A4400]'
                  : 'bg-[#FFF0EE] border-[#F26657]/60 text-[#9F1D11]'
              }`}
            >
              <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span className="leading-snug font-medium">{displayError}</span>
            </div>
          )}

          <form onSubmit={handleNikLogin} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="whu-login-nik"
                className="block text-sm font-semibold text-[#263238] mb-1.5"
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
                className="w-full min-h-[46px] px-3.5 py-2.5 text-base bg-white border border-[#CBD5E1] rounded-xl text-[#263238] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#79CDD0] focus:border-[#0E6B6E]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="whu-login-password"
                className="block text-sm font-semibold text-[#263238] mb-1.5"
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
                  className="w-full min-h-[46px] pl-3.5 pr-12 py-2.5 text-base bg-white border border-[#CBD5E1] rounded-xl text-[#263238] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#79CDD0] focus:border-[#0E6B6E]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#263238] hover:bg-[#F5F7F9] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || isGoogleLoading}
              className="w-full min-h-[48px] bg-[#0E6B6E] hover:bg-[#0A5457] active:scale-[0.99] disabled:opacity-60 text-white font-bold text-base rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{isSubmitting ? 'Memverifikasi...' : 'Masuk'}</span>
            </button>
          </form>

          {/* Secondary Owner Bootstrap Google Sign-In */}
          <div className="mt-5 pt-4 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={handleGoogleOwnerSignIn}
              disabled={isSubmitting || isGoogleLoading}
              className="w-full min-h-[44px] px-3 py-2 bg-[#F8FAFC] hover:bg-[#E8F7F7] border border-[#CBD5E1] text-[#263238] text-sm font-semibold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-[#0E6B6E]" />
              <span>
                {isGoogleLoading ? 'Membuka Google...' : 'Masuk Admin Utama (Google)'}
              </span>
            </button>
            <p className="mt-3 text-xs text-center text-[#64748B] leading-relaxed">
              Login pertama kali menggunakan password awal = NIK karyawan. Lupa kata sandi atau akun terkunci? Hubungi Administrator Unit WHU.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

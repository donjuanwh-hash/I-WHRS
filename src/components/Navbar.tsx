import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Sparkles,
  Database,
  Plane,
  Cloud,
  CloudOff,
  RefreshCw,
  LogIn,
  LogOut,
  ShieldCheck,
  Lock,
  Smartphone,
  TrendingUp,
  Compass,
  Download,
  Menu,
  Sun,
  Moon,
  MoreVertical,
  ChevronDown,
  CheckCircle2,
  Clock,
  Calendar,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { maskNik } from '../firebase/authAccountService';
import { DinasAktifSummary, UserAccountProfile, UserRole } from '../types';

interface NavbarProps {
  activeMonth: string;
  onMonthChange: (month: string) => void;
  onOpenAutoInput: () => void;
  onOpenTrendAnalysis?: () => void;
  onExportExcel: () => void;
  onOpenPrintReport: () => void;
  onOpenIcaoExecutive?: () => void;
  onOpenBackupModal: () => void;
  onOpenDeviceAccess?: () => void;
  onOpenAuditLog?: () => void;
  onDownloadAuditLog?: () => void;
  onOpenMonthlyReportJson?: () => void;
  cloudStatus?: 'connected' | 'syncing' | 'error' | 'offline';
  currentUser?: {
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
  } | null;
  userProfile?: UserAccountProfile | null;
  userRole?: UserRole;
  isAdmin?: boolean;
  onSignOut?: () => void;
  onToggleMobileMenu?: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onOpenKkopAdmin?: () => void;
  dinasAktif?: DinasAktifSummary | null;
  serverEpochOffsetMs?: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeMonth,
  onMonthChange,
  onOpenAutoInput,
  onOpenTrendAnalysis,
  onExportExcel,
  onOpenPrintReport,
  onOpenIcaoExecutive,
  onOpenBackupModal,
  onOpenDeviceAccess,
  onOpenAuditLog,
  onDownloadAuditLog,
  onOpenMonthlyReportJson,
  cloudStatus = 'connected',
  currentUser,
  userProfile,
  userRole,
  isAdmin = false,
  onSignOut,
  onToggleMobileMenu,
  theme = 'light',
  onToggleTheme,
  onOpenKkopAdmin,
  dinasAktif,
  serverEpochOffsetMs = 0,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Server-authoritative WIB clock (client local clock ignored via serverEpochOffsetMs)
  const [tickNowMs, setTickNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setTickNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Close dropdown menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMenuOpen]);

  const { timeWibShort, shiftLabel, pletonShort, pletonIsEmpty, fullDateTimeLabel } = useMemo(() => {
    const serverDate = new Date(tickNowMs + serverEpochOffsetMs);
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(serverDate);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
    const hhStr = get('hour') === '24' ? '00' : get('hour');
    const minStr = get('minute');
    const hour = Number(hhStr);
    const timeWibShort = `${hhStr}:${minStr} WIB`;

    const isMorning = dinasAktif ? dinasAktif.shiftAktif === 'Dinas Pagi' : hour >= 8 && hour < 20;
    const shiftLabel = isMorning ? 'Pagi' : 'Malam';
    const pletonRaw = dinasAktif?.pletonBertugas || null;
    const pletonShort = pletonRaw ? pletonRaw.replace('Pleton ', '') : 'Belum diisi';
    const pletonIsEmpty = !pletonRaw;

    const wibDateLabel = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(serverDate);

    const shiftDesc = dinasAktif?.shiftWindowLabel
      ? `${dinasAktif.shiftAktif} (${dinasAktif.shiftWindowLabel})`
      : isMorning
      ? 'Dinas Pagi (08:00–20:00 WIB)'
      : 'Dinas Malam (20:00–08:00 WIB)';

    const fullDateTimeLabel = `${wibDateLabel} · ${shiftDesc} · Pleton: ${
      pletonRaw || 'Belum diisi [VERIFIKASI]'
    }`;

    return { timeWibShort, shiftLabel, pletonShort, pletonIsEmpty, fullDateTimeLabel };
  }, [tickNowMs, serverEpochOffsetMs, dinasAktif]);

  return (
    <header
      id="main-header"
      className="sticky top-0 z-40 w-full h-14 max-h-14 bg-white dark:bg-slate-900 border-b border-[#E5E7EB] dark:border-slate-800 text-[#263238] dark:text-slate-100 px-3 sm:px-4 shadow-[0_1px_4px_rgba(38,50,56,0.04)] flex items-center justify-between gap-2 select-none flex-nowrap"
    >
      {/* LEFT: Branding + Single Live Status Dot */}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-shrink-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="md:hidden p-1.5 -ml-1 text-[#64748B] dark:text-slate-300 hover:text-[#263238] dark:hover:text-white hover:bg-[#F5F7F9] dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
            title="Buka Menu Navigasi"
            aria-label="Buka Menu Navigasi"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <img
          src="/icon.svg"
          alt="Logo WHU Operational CGK"
          className="w-8 h-8 rounded-lg object-contain shadow-xs flex-shrink-0 border border-[#E5E7EB]"
        />

        <div className="flex items-center gap-1.5 truncate">
          <div className="flex flex-col leading-none">
            <div className="flex items-center gap-1.5">
              <span className="font-heading text-sm font-bold tracking-tight text-[#263238] dark:text-white truncate">
                WHU Operational
              </span>
              <span className="text-[10px] font-bold text-[#0E6B6E] dark:text-[#79CDD0] bg-[#E8F7F7] dark:bg-slate-800 px-1.5 py-0.5 rounded-md border border-[#79CDD0]/50 dark:border-slate-700">
                CGK
              </span>
            </div>
            <span className="hidden lg:block text-[10px] font-medium text-[#64748B] dark:text-slate-400 tracking-wide mt-0.5">
              InJourney Airports · Wildlife Hazard Management
            </span>
          </div>

          {/* Single System Status Indicator with Tooltip */}
          <button
            id="cloud-status-badge"
            type="button"
            onClick={onOpenDeviceAccess}
            className="group relative flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium text-[#64748B] dark:text-slate-300 bg-[#F5F7F9] dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700 hover:bg-[#E8F7F7] transition cursor-pointer ml-1"
            title={`Status: ${cloudStatus === 'connected' ? 'Cloud Firestore Aktif' : cloudStatus === 'syncing' ? 'Menyinkronkan' : 'Offline'}. Klik untuk scan QR Code HP.`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                cloudStatus === 'connected'
                  ? 'bg-[#A2C02F]'
                  : cloudStatus === 'syncing'
                  ? 'bg-[#FCB040] animate-spin'
                  : 'bg-[#64748B]'
              }`}
            />
            <span className="text-[11px] font-semibold text-[#4A5D0E] dark:text-[#A2C02F] hidden xs:inline">
              Live
            </span>
          </button>
        </div>
      </div>

      {/* RIGHT: Clock Chip + Theme Toggle + Single Primary Button + Menu Lainnya */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
        {/* Server-Authoritative WIB Clock, Shift & Pleton Bertugas Chip */}
        <div
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F5F7F9] dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700 text-[11px] text-[#64748B] dark:text-slate-300 font-medium"
          title={fullDateTimeLabel}
        >
          <Clock className="w-3.5 h-3.5 text-[#0E6B6E] dark:text-[#79CDD0] flex-shrink-0" />
          <span className="font-semibold text-[#263238] dark:text-slate-200 tabular-nums">{timeWibShort}</span>
          <span className="text-[#E5E7EB] dark:text-slate-600">|</span>
          <span>Shift {shiftLabel}</span>
          <span className="hidden lg:inline text-[#E5E7EB] dark:text-slate-600">·</span>
          <span
            className={`hidden lg:inline ${
              pletonIsEmpty
                ? 'italic text-[#94A3B8] dark:text-slate-400'
                : 'font-bold text-[#0E6B6E] dark:text-[#79CDD0]'
            }`}
          >
            {pletonShort}
          </span>
        </div>

        {/* Hidden active-month-input to preserve ID & compatibility */}
        <input
          id="active-month-input"
          type="hidden"
          value={activeMonth}
          onChange={(e) => onMonthChange(e.target.value)}
        />

        {/* Light / Dark Mode Toggle Button */}
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#64748B] dark:text-slate-300 hover:bg-[#F5F7F9] dark:hover:bg-slate-700 hover:text-[#263238] transition cursor-pointer"
            title={theme === 'dark' ? 'Ganti ke Tema Cerah (Light Corporate)' : 'Ganti ke Tema Gelap (Dark Mode)'}
            aria-label="Toggle Dark Mode"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#FCB040]" />
            ) : (
              <Moon className="w-4 h-4 text-[#64748B]" />
            )}
          </button>
        )}

        {/* Primary Action Button (Single Primary in Header): AI Gemini */}
        <button
          id="btn-auto-input"
          onClick={onOpenAutoInput}
          className="flex items-center gap-1.5 bg-[#79CDD0] hover:bg-[#64BEC1] active:bg-[#52AFB2] text-[#263238] px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer h-8 border border-[#65BDC0]"
          title="Input Data Otomatis menggunakan Gemini AI atau Teks Lapangan"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#263238]" />
          <span className="hidden xs:inline">AI Gemini</span>
          <span className="xs:hidden">AI</span>
        </button>

        {/* DROPDOWN MENU LAINNYA */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer h-8 ${
              isMenuOpen
                ? 'bg-[#E8F7F7] dark:bg-slate-800 border-[#79CDD0] dark:border-slate-600 text-[#263238] dark:text-white'
                : 'bg-white dark:bg-slate-900 border-[#E5E7EB] dark:border-slate-700 text-[#263238] dark:text-slate-200 hover:bg-[#F5F7F9] dark:hover:bg-slate-800'
            }`}
            title="Menu Tambahan: Export Excel, Cetak PDF, Draft JSON, Admin, dsb."
            aria-expanded={isMenuOpen}
          >
            <span className="hidden sm:inline">Lainnya</span>
            <ChevronDown className={`w-3.5 h-3.5 text-[#64748B] transition-transform ${isMenuOpen ? 'rotate-180' : ''}`} />
          </button>

          {/* Dropdown Content */}
          {isMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-64 max-w-[90vw] bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 rounded-xl shadow-[0_8px_24px_-4px_rgba(38,50,56,0.12)] py-1.5 z-50 text-xs animate-in fade-in-50 zoom-in-95 duration-100">
              {/* User Identity / Verified Role Header */}
              <div className="px-3 py-2 border-b border-[#E5E7EB] dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#263238] dark:text-slate-100 truncate">
                    {userProfile?.nama || currentUser?.displayName || 'Personel WHU'}
                  </div>
                  <div className="text-[10px] text-[#64748B] dark:text-slate-400 truncate">
                    {userProfile?.nik && userProfile.nik !== 'ADMINUTAMA'
                      ? `NIK ${maskNik(userProfile.nik)} · ${userProfile.pleton}`
                      : currentUser?.email || 'Sesi Terverifikasi'}
                  </div>
                </div>
                <span
                  id="verified-role-badge"
                  className={`flex-shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    isAdmin || userRole === 'admin'
                      ? 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/60'
                      : userRole === 'department_head'
                      ? 'bg-[#EEF2FF] text-[#3730A3] border-[#818CF8]/60'
                      : userRole === 'supervisor'
                      ? 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/60'
                      : 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]/60'
                  }`}
                >
                  {isAdmin || userRole === 'admin'
                    ? 'Administrator'
                    : userRole === 'department_head'
                    ? 'Department Head'
                    : userRole === 'supervisor'
                    ? 'Supervisor'
                    : 'Petugas'}
                </span>
              </div>

              {/* Document Actions */}
              <div className="py-1">
                <button
                  id="btn-export-excel"
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onExportExcel();
                  }}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[#F5F7F9] dark:hover:bg-slate-800 text-[#263238] dark:text-slate-200 transition cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#A2C02F]" />
                  <span>Export Excel (.xlsx)</span>
                </button>

                {onOpenMonthlyReportJson && (
                  <button
                    id="btn-open-monthly-report-json"
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenMonthlyReportJson();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[#F5F7F9] dark:hover:bg-slate-800 text-[#263238] dark:text-slate-200 transition cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#0E6B6E]" />
                    <span>Draft Lapbul JSON (Word/PDF)</span>
                  </button>
                )}

                <button
                  id="btn-print-report"
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenPrintReport();
                  }}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[#F5F7F9] dark:hover:bg-slate-800 text-[#263238] dark:text-slate-200 transition cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
                  <span>Cetak Dokumen PDF</span>
                </button>

                {onOpenIcaoExecutive && (
                  <button
                    id="btn-icao-executive-nav"
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenIcaoExecutive();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[#F5F7F9] dark:hover:bg-slate-800 text-[#263238] dark:text-slate-200 transition cursor-pointer"
                  >
                    <Compass className="w-4 h-4 text-[#FCB040]" />
                    <span>Ringkasan ICAO (PDF)</span>
                  </button>
                )}

                {onOpenTrendAnalysis && (
                  <button
                    id="btn-tren-analisis-nav"
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenTrendAnalysis();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[#F5F7F9] dark:hover:bg-slate-800 text-[#263238] dark:text-slate-200 transition cursor-pointer"
                  >
                    <TrendingUp className="w-4 h-4 text-[#0E6B6E]" />
                    <span>Tren Analisis PDF</span>
                  </button>
                )}
              </div>

              {/* Tools & Device Section */}
              <div className="py-1 border-t border-[#E5E7EB] dark:border-slate-800">
                <button
                  id="btn-open-device-access"
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenDeviceAccess?.();
                  }}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[#F5F7F9] dark:hover:bg-slate-800 text-[#263238] dark:text-slate-200 transition cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
                  <span>Akses HP &amp; QR Code</span>
                </button>

                <div className="px-3 py-1">
                  <PWAInstallButton variant="full" className="!py-1.5 !text-xs !rounded-lg" />
                </div>

                {isAdmin && (
                  <button
                    id="btn-backup-data"
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenBackupModal();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[#F5F7F9] dark:hover:bg-slate-800 text-[#263238] dark:text-slate-200 transition cursor-pointer"
                  >
                    <Database className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
                    <span>Cadangkan / Pulihkan Data</span>
                  </button>
                )}
              </div>

              {/* Admin & Security Section */}
              {isAdmin && (
                <div className="py-1 border-t border-[#E5E7EB] dark:border-slate-800">
                  <button
                    id="btn-download-audit-csv-nav"
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      (onDownloadAuditLog || onOpenAuditLog)?.();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[#F2F7E8] dark:hover:bg-slate-800 text-[#4A5D0E] dark:text-[#A2C02F] font-semibold transition cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#A2C02F]" />
                    <span>Download Audit Log (.CSV)</span>
                  </button>

                  {onOpenKkopAdmin && (
                    <button
                      id="btn-open-kkop-admin-nav"
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenKkopAdmin();
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[#E8F7F7] dark:hover:bg-slate-800 text-[#0E6B6E] dark:text-[#79CDD0] font-semibold transition cursor-pointer"
                    >
                      <Compass className="w-4 h-4 text-[#FCB040]" />
                      <span>Kelola KKOP CGK (GeoJSON)</span>
                    </button>
                  )}

                  {onOpenAuditLog && (
                    <button
                      id="btn-open-audit-modal-nav"
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenAuditLog();
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[#F5F7F9] dark:hover:bg-slate-800 text-[#263238] dark:text-slate-200 transition cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
                      <span>Panel Audit Log Admin</span>
                    </button>
                  )}
                </div>
              )}

              {/* Authentication Section */}
              <div className="py-1 border-t border-[#E5E7EB] dark:border-slate-800">
                <button
                  id="btn-signout"
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onSignOut?.();
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-left flex items-center gap-2 text-[#B92B1C] hover:bg-[#FFF0EE] dark:hover:bg-red-950/40 transition cursor-pointer font-bold"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Keluar (Sign Out)</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

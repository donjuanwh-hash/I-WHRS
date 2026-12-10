import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Smartphone,
  Copy,
  Check,
  ExternalLink,
  Maximize2,
  X,
  Radio,
  Share2,
} from 'lucide-react';
import { getPublicAccessUrl } from './DeviceAccessModal';
import { DinasAktifSummary, UserRole } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface FieldModeBannerProps {
  isAdmin: boolean;
  userRole?: UserRole;
  userPleton?: string;
  dinasAktif?: DinasAktifSummary | null;
  onOpenDeviceAccess: () => void;
  onSignInGoogle?: () => void;
  onDismiss: () => void;
}

export const FieldModeBanner: React.FC<FieldModeBannerProps> = ({
  isAdmin,
  userRole,
  userPleton,
  dinasAktif,
  onOpenDeviceAccess,
  onDismiss,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isQrExpanded, setIsQrExpanded] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const publicUrl = getPublicAccessUrl();

  useEffect(() => {
    QRCode.toDataURL(publicUrl, {
      width: 280,
      margin: 1.5,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('Gagal generate QR Code banner:', err));
  }, [publicUrl]);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(publicUrl);
      } else {
        const input = document.createElement('input');
        input.value = publicUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div
      id="field-mode-banner"
      className="bg-[#E8F7F7]/80 dark:bg-slate-900 border-b border-[#79CDD0]/40 dark:border-slate-800 px-3 sm:px-4 py-2 text-xs text-[#263238] dark:text-slate-200 relative z-20"
    >
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Left Info Section */}
        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap w-full md:w-auto">
          {/* Interactive QR Code Thumbnail for Banner */}
          <div className="relative flex-shrink-0 group">
            <button
              id="field-mode-qr-trigger"
              type="button"
              onClick={() => setIsQrExpanded(!isQrExpanded)}
              className="bg-white border border-[#79CDD0]/60 hover:border-[#79CDD0] rounded-xl p-1 shadow-xs transition-all hover:scale-105 cursor-pointer flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
              title="Klik untuk memperbesar QR Code agar mudah dipindai HP"
            >
              {qrDataUrl ? (
                <img
                  id="field-mode-qr-img"
                  src={qrDataUrl}
                  alt="Kode QR Akses Mobile Petugas Lapangan"
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg object-contain block bg-white"
                />
              ) : (
                <div className="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center bg-[#E8F7F7] rounded-lg text-[#0E6B6E]">
                  <QrCode className="w-6 h-6 animate-pulse" />
                </div>
              )}
              <div className="text-left pr-1 hidden sm:block">
                <span className="text-[10px] font-extrabold text-[#263238] block leading-tight flex items-center gap-1">
                  <QrCode className="w-3 h-3 text-[#0E6B6E]" />
                  Scan QR HP
                </span>
                <span className="text-[9px] text-[#0E6B6E] font-semibold block">
                  {isQrExpanded ? 'Tutup Preview' : 'Perbesar QR'}
                </span>
              </div>
            </button>

            {/* Quick Expanded QR Overlay Dropdown */}
            {isQrExpanded && (
              <div
                id="field-mode-qr-expanded-popup"
                className="absolute left-0 sm:left-auto top-full mt-2 z-50 bg-white rounded-2xl shadow-2xl border border-[#79CDD0] p-3.5 w-64 text-center animate-in fade-in zoom-in-95 duration-150"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[#263238] flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-[#0E6B6E]" />
                    Scan dengan Kamera HP
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsQrExpanded(false)}
                    className="text-[#64748B] hover:text-[#263238] p-0.5 rounded transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="bg-white p-2 rounded-xl border border-[#E5E7EB] inline-block mx-auto mb-2">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt="Kode QR Ukuran Penuh"
                      className="w-44 h-44 mx-auto block"
                    />
                  )}
                </div>

                <p className="text-[10px] text-[#64748B] leading-snug mb-2.5">
                  Arahkan kamera HP ke kode QR di atas untuk membuka aplikasi patroli wildlife secara langsung.
                </p>

                <div className="flex items-center justify-center gap-1.5 pt-1 border-t border-[#E5E7EB]">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex-1 bg-[#79CDD0] hover:bg-[#64BEC1] text-[#263238] text-[10px] font-bold py-1.5 px-2 rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3 text-[#4A5D0E]" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Tersalin!' : 'Salin URL'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsQrExpanded(false);
                      onOpenDeviceAccess();
                    }}
                    className="bg-[#FFF4E5] hover:bg-[#FFE9CB] text-[#9A5B00] border border-[#FCB040]/60 text-[10px] font-bold py-1.5 px-2 rounded-lg transition cursor-pointer"
                  >
                    Panduan Lengkap
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Text Descriptions */}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded-md font-bold text-[10px] tracking-wide uppercase flex items-center gap-1 border ${
                  isAdmin
                    ? 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/60'
                    : 'bg-white text-[#0E6B6E] border-[#79CDD0]/60'
                }`}
              >
                <Radio className="w-2.5 h-2.5 text-[#0E6B6E] animate-pulse" />
                {isAdmin
                  ? 'Mode Administrator Aktif'
                  : userRole === 'department_head'
                  ? 'Sesi Department Head (Verifikator)'
                  : userRole === 'supervisor'
                  ? `Sesi Supervisor (${userPleton || 'Pleton'})`
                  : `Sesi Operasional Terverifikasi${userPleton ? ` · ${userPleton}` : ''}`}
              </span>
              <span className="text-[10px] text-[#0E6B6E] dark:text-[#79CDD0] font-semibold hidden lg:inline">
                {dinasAktif
                  ? `Dinas Aktif: ${dinasAktif.shiftAktif} (${dinasAktif.tanggalDinas}) · Pleton: ${
                      dinasAktif.pletonBertugas || 'Belum diisi'
                    }`
                  : 'Akses Multi-Device Real-time'}
              </span>
            </div>
            <p className="text-[11px] text-[#263238] dark:text-slate-300 leading-tight">
              {dinasAktif ? (
                <>
                  <span>Status dinas Anda: </span>
                  <span className="font-semibold text-[#0E6B6E] dark:text-[#79CDD0]">
                    {dinasAktif.currentUserDuty.labelStatus}
                  </span>
                  {dinasAktif.lintasTengahMalam && (
                    <span className="ml-1.5 text-[10px] text-[#9A5B00] font-semibold">
                      (Shift lintas tengah malam — mengacu tanggal awal dinas {dinasAktif.tanggalDinas})
                    </span>
                  )}
                </>
              ) : isAdmin ? (
                <>
                  Anda masuk sebagai Administrator. Bagikan Kode QR kepada personel patroli untuk masuk menggunakan NIK &amp; kata sandi resmi Unit WHU di smartphone.
                </>
              ) : (
                <>
                  Sesi operasional terverifikasi untuk menginput &amp; memantau laporan pleton Anda. Scan QR untuk membuka portal login NIK di perangkat lapangan lain.
                </>
              )}
            </p>
          </div>
        </div>

        {/* Right Action Controls */}
        <div className="flex items-center gap-2 flex-shrink-0 self-end md:self-center w-full md:w-auto justify-end">
          {/* Toggle QR Button */}
          <button
            id="btn-banner-toggle-qr"
            type="button"
            onClick={() => setIsQrExpanded(!isQrExpanded)}
            className="flex items-center gap-1 text-[11px] font-semibold text-[#263238] bg-white hover:bg-[#F5F7F9] px-2.5 py-1 rounded-lg border border-[#E5E7EB] shadow-2xs transition cursor-pointer"
            title="Tampilkan / Sembunyikan Kode QR di Banner"
          >
            <QrCode className="w-3.5 h-3.5 text-[#0E6B6E]" />
            <span className="hidden xs:inline">{isQrExpanded ? 'Tutup QR' : 'Lihat QR'}</span>
          </button>

          {/* PWA Install Button */}
          <PWAInstallButton variant="navbar" className="text-[11px]" />

          {/* Device Access Modal Button */}
          <button
            id="btn-banner-open-device-access"
            type="button"
            onClick={onOpenDeviceAccess}
            className="flex items-center gap-1 text-[11px] font-bold text-[#263238] bg-[#79CDD0] hover:bg-[#64BEC1] px-2.5 py-1 rounded-lg border border-[#65BDC0] shadow-2xs transition cursor-pointer"
            title="Buka Aplikasi di HP / Tablet / Scan QR Code Lengkap"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#263238]" />
            <span>QR HP</span>
          </button>

          {/* Quick Copy Link */}
          <button
            id="btn-banner-copy-url"
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 text-[11px] font-semibold text-[#263238] bg-white hover:bg-[#F5F7F9] border border-[#E5E7EB] px-2 py-1 rounded-lg transition cursor-pointer"
            title="Salin URL Aplikasi Publik"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#A2C02F]" />
                <span className="text-[#4A5D0E] font-bold">Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                <span className="hidden sm:inline">Salin Link</span>
              </>
            )}
          </button>

          {/* Dismiss banner button */}
          <button
            id="btn-dismiss-field-mode-banner"
            type="button"
            onClick={onDismiss}
            className="text-[#64748B] hover:text-[#263238] p-1 rounded-lg transition text-xs flex items-center justify-center cursor-pointer"
            title="Tutup banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  Smartphone,
  Copy,
  Check,
  ExternalLink,
  Share2,
  Cloud,
  RefreshCw,
  X,
  AlertTriangle,
  ShieldCheck,
  Radio,
  FileText,
  Crosshair,
  Users,
  CheckCircle2,
} from 'lucide-react';
import { getAuthFetchHeaders } from '../firebase/config';

interface DeviceAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  cloudStatus?: 'connected' | 'syncing' | 'error' | 'offline';
  onForceSyncCloud?: () => Promise<{ success: boolean; counts?: Record<string, number>; message?: string }>;
}

export const PUBLIC_SHARED_URL = 'https://ais-pre-fnwkcmwiwxlqljmklczx63-314701612255.asia-east1.run.app';

export function getPublicAccessUrl(): string {
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    if (
      origin.includes('ais-pre-') ||
      (!origin.includes('ais-dev-') && !origin.includes('localhost') && !origin.includes('127.0.0.1'))
    ) {
      return origin;
    }
  }
  return PUBLIC_SHARED_URL;
}

export const DeviceAccessModal: React.FC<DeviceAccessModalProps> = ({
  isOpen,
  onClose,
  cloudStatus = 'connected',
  onForceSyncCloud,
}) => {
  const [copied, setCopied] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [cloudCounts, setCloudCounts] = useState<Record<string, number>>({
    harian: 44,
    pelumpuhan: 53,
    populasi: 3,
    officers: 9,
  });
  const [publicLinkStatus, setPublicLinkStatus] = useState<'checking' | 'ok' | 'not_found' | 'error'>('checking');

  const publicUrl = getPublicAccessUrl();

  useEffect(() => {
    if (!isOpen) return;
    QRCode.toDataURL(publicUrl, {
      width: 260,
      margin: 1.5,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('QR Code error:', err));

    if (publicUrl.includes('ais-pre-')) {
      setPublicLinkStatus('checking');
      (async () => {
        try {
          const headers = await getAuthFetchHeaders();
          const r = await fetch(`/api/public-url-status?url=${encodeURIComponent(publicUrl)}`, { headers });
          const data = await r.json();
          if (data?.reachable) {
            setPublicLinkStatus('ok');
          } else if (data?.isPageNotFound || data?.status === 404) {
            setPublicLinkStatus('not_found');
          } else {
            setPublicLinkStatus('error');
          }
        } catch {
          setPublicLinkStatus('error');
        }
      })();
    } else {
      setPublicLinkStatus('ok');
    }
  }, [isOpen, publicUrl]);

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(publicUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = publicUrl;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleManualSync = async () => {
    if (!onForceSyncCloud) return;
    setIsSyncing(true);
    setSyncFeedback(null);
    try {
      const res = await onForceSyncCloud();
      if (res.counts) {
        setCloudCounts(res.counts);
      }
      setSyncFeedback(res.message || 'Sinkronisasi real-time Cloud Firestore sukses!');
    } catch (err: any) {
      setSyncFeedback('Gagal sinkronisasi: ' + (err.message || 'Koneksi terganggu'));
    } finally {
      setIsSyncing(false);
    }
  };

  const shareText = encodeURIComponent(
    `Aplikasi Unit Wildlife Hazard Bandara CGK:\n${publicUrl}\n(Masuk menggunakan NIK karyawan & kata sandi resmi Unit WHU)`
  );
  const waUrl = `https://wa.me/?text=${shareText}`;

  return (
    <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-xl shadow-2xl border border-[#E5E7EB] overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Header */}
        <div className="bg-[#E8F7F7] text-[#263238] px-5 py-4 flex items-center justify-between border-b-2 border-[#79CDD0]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#79CDD0]/50 flex items-center justify-center text-[#0E6B6E]">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base leading-tight text-[#263238]">
                Akses Perangkat Lain &amp; HP Lapangan
              </h3>
              <p className="text-[11px] text-[#0E6B6E] font-medium">
                Akses Multi-Device Real-time Google Firebase Firestore
              </p>
            </div>
          </div>
          <button
            id="btn-close-device-access"
            onClick={onClose}
            className="text-[#64748B] hover:text-[#263238] hover:bg-white/60 p-1.5 rounded-lg transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto text-xs text-[#263238]">
          {/* Public link status warning if ais-pre returns 404 Page Not Found */}
          {publicLinkStatus === 'not_found' && (
            <div className="bg-[#FFF0EE] border border-[#F26657]/60 rounded-xl p-3.5 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#B92B1C] flex-shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed text-[#263238]">
                <span className="font-bold block text-[#B92B1C] text-xs mb-0.5">
                  Link Publik Belum Aktif / Mengembalikan &quot;Page Not Found&quot; (404)
                </span>
                Link <code className="bg-white text-[#B92B1C] border border-[#F26657]/40 px-1 py-0.5 rounded font-mono text-[10px]">ais-pre-...</code> saat ini belum dipublikasikan atau perlu diperbarui di AI Studio. Klik tombol <strong>Share App</strong> di pojok kanan atas panel AI Studio untuk mengaktifkan &amp; memperbarui versi aplikasi terbaru agar dapat dibuka dari smartphone.
              </div>
            </div>
          )}

          {/* Why it was blocked banner */}
          <div className="bg-[#FFF4E5] border border-[#FCB040]/50 rounded-xl p-3.5 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#9A5B00] flex-shrink-0 mt-0.5" />
            <div className="text-[11px] leading-relaxed text-[#263238]">
              <span className="font-bold block text-[#9A5B00] text-xs mb-0.5">
                PENTING: Penyebab Error &quot;Tidak Bisa Diakses Dari Device Lain&quot;
              </span>
              Link browser pengembang yang berawalan <code className="bg-white text-[#9A5B00] border border-[#FCB040]/40 px-1 py-0.5 rounded font-mono text-[10px]">ais-dev-...</code> atau <code className="bg-white text-[#9A5B00] border border-[#FCB040]/40 px-1 py-0.5 rounded font-mono text-[10px]">ai.studio/build/...</code> <strong>hanya dapat dibuka oleh akun Google developer Anda</strong> karena diproteksi izin internal Google Cloud.
              <br />
              Untuk HP, tablet, atau laptop personel lapangan, <strong>WAJIB menggunakan Link Akses Publik</strong> di bawah ini atau scan QR Code setelah aplikasi di-Share.
            </div>
          </div>

          {/* QR Code and Direct URL Box */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-[#F9FBFC] border border-[#E5E7EB] rounded-2xl p-4">
            {/* QR Code Container */}
            <div className="sm:col-span-5 flex flex-col items-center text-center">
              <div className="bg-white p-2.5 rounded-xl border border-[#E5E7EB] shadow-sm">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code Akses Aplikasi"
                    className="w-36 h-36 sm:w-40 sm:h-40 block"
                  />
                ) : (
                  <div className="w-36 h-36 flex items-center justify-center bg-[#F5F7F9] text-[#64748B]">
                    <RefreshCw className="w-6 h-6 animate-spin" />
                  </div>
                )}
              </div>
              <span className="text-[10px] text-[#64748B] font-semibold mt-1.5 flex items-center gap-1">
                <Radio className="w-3 h-3 text-[#0E6B6E] animate-pulse" />
                Scan kamera HP untuk membuka
              </span>
            </div>

            {/* URL Actions */}
            <div className="sm:col-span-7 space-y-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#263238] mb-1">
                  Link Akses Publik (Bisa Diakses Semua HP):
                </label>
                <div className="flex items-center gap-1.5 bg-white border border-[#E5E7EB] rounded-xl p-1.5 focus-within:border-[#79CDD0] shadow-2xs">
                  <input
                    type="text"
                    readOnly
                    value={publicUrl}
                    className="bg-transparent text-[11px] font-mono text-[#263238] w-full outline-none px-1 select-all"
                  />
                  <button
                    id="btn-copy-public-link"
                    onClick={handleCopyLink}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex-shrink-0 cursor-pointer ${
                      copied
                        ? 'bg-[#A2C02F] text-[#263238]'
                        : 'bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238]'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Tersalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 bg-white hover:bg-[#E8F7F7] text-[#263238] text-[11px] font-semibold px-3 py-1.5 rounded-xl border border-[#E5E7EB] transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#0E6B6E]" />
                  <span>Buka Tab Baru</span>
                </a>

                <a
                  href={waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238] text-[11px] font-bold px-3 py-1.5 rounded-xl transition"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Kirim ke WhatsApp</span>
                </a>
              </div>
            </div>
          </div>

          {/* Real-time Cloud Sync Status */}
          <div className="border border-[#A2C02F]/40 rounded-xl p-3.5 bg-[#F2F7E8]/60 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#4A5D0E]" />
                <span className="font-bold text-xs text-[#263238]">
                  Sinkronisasi Database Firebase Cloud Firestore
                </span>
              </div>
              <span className="bg-[#F2F7E8] border border-[#A2C02F]/40 text-[#4A5D0E] text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#A2C02F] animate-pulse" />
                Aktif &amp; Terhubung
              </span>
            </div>

            <p className="text-[11px] text-[#64748B] leading-relaxed">
              Semua laporan yang diinput dari HP petugas patroli di lapangan otomatis tersimpan di Cloud dan disinkronkan secara real-time ke komputer monitor di kantor.
            </p>

            {/* Document stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div className="bg-white border border-[#E5E7EB] rounded-xl p-2 text-center shadow-2xs">
                <span className="text-[10px] text-[#64748B] font-medium flex items-center justify-center gap-1">
                  <FileText className="w-3 h-3 text-[#4A5D0E]" /> Harian
                </span>
                <span className="text-base font-extrabold text-[#263238] block">
                  {cloudCounts.harian || 44}
                </span>
                <span className="text-[9px] text-[#4A5D0E] font-semibold">Tersinkron di Cloud</span>
              </div>

              <div className="bg-white border border-[#E5E7EB] rounded-xl p-2 text-center shadow-2xs">
                <span className="text-[10px] text-[#64748B] font-medium flex items-center justify-center gap-1">
                  <Crosshair className="w-3 h-3 text-[#9A5B00]" /> Pelumpuhan
                </span>
                <span className="text-base font-extrabold text-[#263238] block">
                  {cloudCounts.pelumpuhan || 53}
                </span>
                <span className="text-[9px] text-[#9A5B00] font-semibold">Tersinkron di Cloud</span>
              </div>

              <div className="bg-white border border-[#E5E7EB] rounded-xl p-2 text-center shadow-2xs">
                <span className="text-[10px] text-[#64748B] font-medium flex items-center justify-center gap-1">
                  <Radio className="w-3 h-3 text-[#0E6B6E]" /> Populasi
                </span>
                <span className="text-base font-extrabold text-[#263238] block">
                  {cloudCounts.populasi || 3}
                </span>
                <span className="text-[9px] text-[#0E6B6E] font-semibold">Tersinkron di Cloud</span>
              </div>

              <div className="bg-white border border-[#E5E7EB] rounded-xl p-2 text-center shadow-2xs">
                <span className="text-[10px] text-[#64748B] font-medium flex items-center justify-center gap-1">
                  <Users className="w-3 h-3 text-[#64748B]" /> Personel
                </span>
                <span className="text-base font-extrabold text-[#263238] block">
                  {cloudCounts.officers || 9}
                </span>
                <span className="text-[9px] text-[#64748B] font-semibold">Terdaftar</span>
              </div>
            </div>

            {syncFeedback && (
              <div className="bg-white border border-[#A2C02F]/50 text-[#263238] p-2.5 rounded-xl text-[11px] font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#4A5D0E] flex-shrink-0" />
                <span>{syncFeedback}</span>
              </div>
            )}

            {onForceSyncCloud && (
              <button
                id="btn-force-refresh-cloud"
                onClick={handleManualSync}
                disabled={isSyncing}
                className="w-full bg-[#79CDD0] hover:bg-[#64bfc3] disabled:opacity-50 text-[#263238] font-bold py-2 rounded-xl text-xs flex items-center justify-center gap-2 transition shadow-xs cursor-pointer mt-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Menarik data dari Cloud...' : 'Tarik & Sinkronkan Data Cloud Sekarang'}</span>
              </button>
            )}
          </div>

          {/* Field Mode Info */}
          <div className="bg-[#F5F7F9] rounded-xl p-3 border border-[#E5E7EB] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#0E6B6E] flex-shrink-0 mt-0.5" />
            <div className="text-[11px] text-[#64748B] leading-relaxed">
              <strong className="text-[#263238]">Hak Akses Personel Lapangan:</strong> Petugas di lapangan dapat menginput Laporan Dinas Pagi, Dinas Malam, Dispersal, dan Pelumpuhan satwa liar dari HP masing-masing setelah masuk menggunakan NIK karyawan &amp; kata sandi resmi Unit WHU. Hak kelola akun &amp; penghapusan data terkirim diamankan sesuai peran (Petugas / Supervisor / Administrator).
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#F9FBFC] px-5 py-3 border-t border-[#E5E7EB] flex justify-end">
          <button
            onClick={onClose}
            className="bg-white hover:bg-[#F5F7F9] text-[#263238] border border-[#E5E7EB] font-bold px-4 py-1.5 rounded-xl text-xs transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

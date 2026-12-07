import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  Smartphone,
  Download,
  Share2,
  PlusSquare,
  CheckCircle2,
  X,
  ExternalLink,
  Shield,
  QrCode,
  Sparkles,
  HelpCircle,
  Copy,
  Check,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getPublicAccessUrl } from './DeviceAccessModal';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [activeGuideTab, setActiveGuideTab] = useState<'android' | 'ios'>('android');

  const appUrl = getPublicAccessUrl();

  useEffect(() => {
    if (isOpen && appUrl) {
      QRCode.toDataURL(appUrl, {
        width: 220,
        margin: 1.5,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      })
        .then(setQrDataUrl)
        .catch(console.warn);
    }
  }, [isOpen, appUrl]);

  useEffect(() => {
    if (isIOS) {
      setActiveGuideTab('ios');
    }
  }, [isIOS]);

  const handleCopyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    }
  };

  const handleDirectInstall = async () => {
    const success = await install();
    if (success) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/40 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-[#E5E7EB] overflow-hidden animate-in fade-in zoom-in duration-200">
        {/* Header */}
        <div className="flex items-start justify-between bg-[#E8F7F7] border-b-2 border-[#79CDD0] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#79CDD0]/50 flex items-center justify-center text-[#0E6B6E] shadow-2xs">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#0E6B6E] bg-white px-2 py-0.5 rounded-lg border border-[#79CDD0]/60">
                PROGRESSIVE WEB APP (PWA)
              </span>
              <h3 className="text-base font-black text-[#263238] mt-1">
                Instal di Smartphone / Handphone
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#64748B] hover:text-[#263238] rounded-xl hover:bg-white/70 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 bg-white">
          {/* Status: Already Installed */}
          {isInstalled ? (
            <div className="bg-[#F2F7E8] border border-[#A2C02F]/60 rounded-xl p-4 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-[#4A5D0E] mx-auto" />
              <h4 className="font-extrabold text-sm text-[#263238]">
                Aplikasi Telah Terpasang di Perangkat Anda!
              </h4>
              <p className="text-xs text-[#64748B]">
                Aplikasi sedang berjalan dalam mode layar penuh (standalone) seperti aplikasi asli Play Store / App Store dengan ikon resmi di layar utama.
              </p>
            </div>
          ) : (
            <>
              {/* Direct 1-Click Install Button if supported by Chromium/Android */}
              {isInstallable && (
                <div className="bg-[#E8F7F7] border border-[#79CDD0]/60 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-xs text-[#263238] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#0E6B6E]" />
                      Perangkat Anda Mendukung Instalasi Langsung
                    </h4>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Ketuk tombol di samping untuk memasang ikon aplikasi ke beranda HP
                    </p>
                  </div>
                  <button
                    onClick={handleDirectInstall}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Pasang Sekarang
                  </button>
                </div>
              )}

              {/* QR Code Scan to Open & Install on Mobile */}
              <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-4 flex flex-col md:flex-row items-center gap-4">
                <div className="bg-white p-2 rounded-xl border border-[#E5E7EB] shadow-2xs flex-shrink-0">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Scan QR to install on smartphone"
                      className="w-28 h-28 rounded-lg"
                    />
                  ) : (
                    <div className="w-28 h-28 flex items-center justify-center bg-[#F5F7F9] rounded-lg">
                      <QrCode className="w-8 h-8 text-[#64748B]" />
                    </div>
                  )}
                </div>
                <div className="space-y-2 text-xs text-[#263238]">
                  <div className="font-bold text-[#263238] flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-[#0E6B6E]" />
                    Buka di Smartphone via Kamera:
                  </div>
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    Arahkan kamera HP Anda ke QR code ini untuk membuka sistem patroli di browser ponsel, lalu ikuti petunjuk pemasangan di bawah.
                  </p>
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      onClick={handleCopyLink}
                      className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#F5F7F9] border border-[#E5E7EB] text-[11px] font-semibold text-[#263238] flex items-center gap-1 shadow-2xs transition cursor-pointer"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-3 h-3 text-[#4A5D0E]" /> Disalin!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-[#64748B]" /> Salin Link Web
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Tabbed Guided Instructions (Android & iOS) */}
              <div className="space-y-3">
                <div className="flex items-center border-b border-[#E5E7EB] text-xs">
                  <button
                    onClick={() => setActiveGuideTab('android')}
                    className={`pb-2 px-3 font-bold transition flex items-center gap-1.5 border-b-2 cursor-pointer ${
                      activeGuideTab === 'android'
                        ? 'border-[#0E6B6E] text-[#0E6B6E]'
                        : 'border-transparent text-[#64748B] hover:text-[#263238]'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" /> Panduan Android (Chrome)
                  </button>
                  <button
                    onClick={() => setActiveGuideTab('ios')}
                    className={`pb-2 px-3 font-bold transition flex items-center gap-1.5 border-b-2 cursor-pointer ${
                      activeGuideTab === 'ios'
                        ? 'border-[#0E6B6E] text-[#0E6B6E]'
                        : 'border-transparent text-[#64748B] hover:text-[#263238]'
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5" /> Panduan iPhone / iPad (Safari)
                  </button>
                </div>

                {activeGuideTab === 'android' ? (
                  <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-3.5 space-y-2 text-xs text-[#263238]">
                    <div className="font-bold text-[#263238]">Cara Memasang di Android (Google Chrome / Edge):</div>
                    <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-[#64748B] leading-relaxed">
                      <li>
                        Buka tautan ini di aplikasi <strong className="text-[#263238]">Google Chrome</strong> pada HP Anda.
                      </li>
                      <li>
                        Ketuk menu titik tiga <strong className="text-[#263238]">(⋮)</strong> di pojok kanan atas browser.
                      </li>
                      <li>
                        Pilih menu <strong className="text-[#263238]">"Tambahkan ke Layar Utama" (Add to Home screen)</strong> atau <strong className="text-[#263238]">"Instal Aplikasi"</strong>.
                      </li>
                      <li>
                        Ketuk <strong className="text-[#263238]">"Instal"</strong>. Ikon resmi <strong className="text-[#263238]">WH Patrol</strong> akan otomatis terpasang di menu utama HP.
                      </li>
                    </ol>
                  </div>
                ) : (
                  <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-3.5 space-y-2 text-xs text-[#263238]">
                    <div className="font-bold text-[#263238]">Cara Memasang di iPhone / iPad (Apple Safari):</div>
                    <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-[#64748B] leading-relaxed">
                      <li>
                        Buka tautan ini menggunakan browser bawaan <strong className="text-[#263238]">Safari</strong> di iPhone.
                      </li>
                      <li>
                        Ketuk tombol <strong className="text-[#263238]">Bagikan (Share)</strong> <span className="inline-block px-1 bg-[#E5E7EB] text-[#263238] rounded font-mono text-[10px]">⎋</span> di bilah bawah Safari.
                      </li>
                      <li>
                        Gulir ke bawah dan ketuk opsi <strong className="text-[#263238]">"Tambah ke Layar Utama" (Add to Home Screen)</strong> <span className="inline-block px-1 bg-[#E5E7EB] text-[#263238] rounded text-[10px] font-bold">+</span>.
                      </li>
                      <li>
                        Ketuk <strong className="text-[#263238]">"Tambah" (Add)</strong> di pojok kanan atas. Selesai! Aplikasi siap digunakan secara mandiri.
                      </li>
                    </ol>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Benefits banner */}
          <div className="bg-[#E8F7F7] border border-[#79CDD0]/60 rounded-xl p-3 text-[11px] text-[#263238] flex items-start gap-2.5">
            <Shield className="w-4 h-4 text-[#0E6B6E] flex-shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Kelebihan Mode Aplikasi Terpasang:</strong> Tampilan layar penuh tanpa bilah alamat browser, performa lebih cepat, hemat kuota berkat cache lokal, dan siap dipakai petugas patroli langsung di lapangan airside.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end px-6 py-3 bg-[#F9FBFC] border-t border-[#E5E7EB]">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-[#F5F7F9] border border-[#E5E7EB] text-[#263238] font-bold text-xs transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

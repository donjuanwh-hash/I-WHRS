import React, { useState } from 'react';
import { Smartphone, Download, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'navbar' | 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  variant = 'navbar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  const handleClick = async () => {
    // If browser supports direct Chromium beforeinstallprompt, try it first
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setIsModalOpen(true);
      }
    } else {
      // Otherwise open guide modal (e.g. for iOS or manual desktop/android)
      setIsModalOpen(true);
    }
  };

  return (
    <>
      {variant === 'navbar' && (
        <button
          onClick={handleClick}
          title={isInstalled ? 'Aplikasi Terpasang (PWA Standalone)' : 'Instal Aplikasi di Smartphone (PWA)'}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer ${
            isInstalled
              ? 'bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50'
              : 'bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238]'
          } ${className}`}
        >
          {isInstalled ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#4A5D0E]" />
              <span className="hidden sm:inline">Terpasang</span>
            </>
          ) : (
            <>
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Instal di HP</span>
              <span className="sm:hidden">Instal</span>
            </>
          )}
        </button>
      )}

      {variant === 'compact' && (
        <button
          onClick={handleClick}
          className={`p-2 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] transition cursor-pointer ${className}`}
          title="Instal di Smartphone"
        >
          <Smartphone className="w-4 h-4" />
        </button>
      )}

      {variant === 'full' && (
        <button
          onClick={handleClick}
          className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-xs shadow-xs transition cursor-pointer ${className}`}
        >
          <Smartphone className="w-4 h-4" />
          <span>{isInstalled ? 'Buka Panduan Aplikasi Terpasang' : 'Instal Aplikasi di Smartphone / HP'}</span>
        </button>
      )}

      <PWAInstallModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
};

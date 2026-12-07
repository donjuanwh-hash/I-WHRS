import React, { useEffect } from 'react';
import { X, Download, ExternalLink, FileText, Image as ImageIcon, ZoomIn, Trash2 } from 'lucide-react';
import { formatFileSize } from '../utils/fileCompressor';

interface AttachmentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  attachmentUrl?: string | null;
  fileName?: string;
  fileType?: 'image' | 'pdf' | string;
  fileSize?: number;
  caption?: string;
  title?: string;
  onDelete?: () => void;
}

export const AttachmentViewerModal: React.FC<AttachmentViewerModalProps> = ({
  isOpen,
  onClose,
  attachmentUrl,
  fileName = 'Dokumen Lampiran',
  fileType = 'image',
  fileSize,
  caption,
  title = 'Pratinjau Lampiran Dokumen',
  onDelete,
}) => {
  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !attachmentUrl) return null;

  const isPdf = fileType === 'pdf' || attachmentUrl.startsWith('data:application/pdf') || fileName.toLowerCase().endsWith('.pdf');

  const handleDownload = () => {
    try {
      const a = document.createElement('a');
      a.href = attachmentUrl;
      a.download = fileName || (isPdf ? 'lampiran-laporan.pdf' : 'foto-lampiran.jpg');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.error('Download error:', err);
      window.open(attachmentUrl, '_blank');
    }
  };

  const handleOpenInNewTab = () => {
    // If it's a data URL, we can open or create a blob URL
    if (attachmentUrl.startsWith('data:')) {
      try {
        const arr = attachmentUrl.split(',');
        const mimeMatch = arr[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : (isPdf ? 'application/pdf' : 'image/jpeg');
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
          u8arr[n] = bstr.charCodeAt(n);
        }
        const blob = new Blob([u8arr], { type: mime });
        const blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl, '_blank');
      } catch {
        window.open(attachmentUrl, '_blank');
      }
    } else {
      window.open(attachmentUrl, '_blank');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-hidden animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl border border-[#E5E7EB] overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#E8F7F7] text-[#263238] px-5 py-3.5 flex items-center justify-between border-b-2 border-[#79CDD0]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-white border border-[#79CDD0]/50 text-[#0E6B6E] flex-shrink-0 shadow-2xs">
              {isPdf ? <FileText className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm truncate text-[#263238]">{title}</h3>
              <p className="text-[11px] text-[#64748B] truncate">
                {fileName} {fileSize ? `(${formatFileSize(fileSize)})` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={handleOpenInNewTab}
              type="button"
              className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F9FBFC] border border-[#E5E7EB] text-[#263238] text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              title="Buka di tab baru"
            >
              <ExternalLink className="w-4 h-4" />
              <span className="hidden sm:inline">Tab Baru</span>
            </button>
            <button
              onClick={handleDownload}
              type="button"
              className="px-2.5 py-1.5 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-xs flex items-center gap-1 transition shadow-2xs cursor-pointer"
              title="Unduh file lampiran"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Unduh</span>
            </button>
            {onDelete && (
              <button
                onClick={() => {
                  if (window.confirm ? window.confirm('Apakah Anda yakin ingin menghapus file lampiran ini?') : true) {
                    onDelete();
                    onClose();
                  }
                }}
                type="button"
                className="px-2.5 py-1.5 rounded-xl bg-[#F26657] hover:bg-[#df5344] text-white font-bold text-xs flex items-center gap-1 transition shadow-2xs cursor-pointer"
                title="Hapus file lampiran ini"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">Hapus File</span>
              </button>
            )}
            <button
              onClick={onClose}
              type="button"
              className="text-[#64748B] hover:text-[#263238] p-1.5 rounded-xl hover:bg-white/70 transition cursor-pointer"
              title="Tutup (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Viewer Body */}
        <div className="flex-1 overflow-auto bg-[#F5F7F9] flex items-center justify-center p-4 min-h-[360px] max-h-[70vh]">
          {isPdf ? (
            <div className="w-full h-full min-h-[500px] flex flex-col items-center justify-center bg-white rounded-xl overflow-hidden border border-[#E5E7EB]">
              <iframe
                src={attachmentUrl}
                title={fileName}
                className="w-full h-full min-h-[520px] rounded-lg border-0"
              />
            </div>
          ) : (
            <div className="relative max-w-full max-h-full flex items-center justify-center">
              <img
                src={attachmentUrl}
                alt={fileName || 'Lampiran foto laporan'}
                className="max-w-full max-h-[66vh] object-contain rounded-xl shadow-lg border border-[#E5E7EB] bg-white"
              />
            </div>
          )}
        </div>

        {/* Footer / Caption bar */}
        {caption && (
          <div className="bg-[#F9FBFC] px-5 py-2.5 border-t border-[#E5E7EB] text-xs text-[#263238] flex items-start gap-2">
            <span className="font-bold text-[#263238] flex-shrink-0">Catatan Lampiran:</span>
            <p className="text-[#64748B] italic leading-relaxed">{caption}</p>
          </div>
        )}
      </div>
    </div>
  );
};

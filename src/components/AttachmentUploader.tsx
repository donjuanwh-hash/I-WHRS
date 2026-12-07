import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  Image as ImageIcon,
  FileText,
  Trash2,
  Eye,
  Loader2,
  AlertCircle,
  CheckCircle2,
  FileUp,
} from 'lucide-react';
import { formatFileSize, processImageFile, processPdfFile } from '../utils/fileCompressor';
import { AttachmentViewerModal } from './AttachmentViewerModal';

interface AttachmentUploaderProps {
  label?: string;
  attachmentUrl?: string | null;
  attachmentName?: string;
  attachmentType?: 'image' | 'pdf' | string;
  attachmentSize?: number;
  caption?: string;
  onChange: (data: {
    lampiran?: string | null;
    lampiran_nama?: string;
    lampiran_tipe?: 'image' | 'pdf' | string;
    lampiran_ukuran?: number;
    lampiran_keterangan?: string;
  }) => void;
}

export const AttachmentUploader: React.FC<AttachmentUploaderProps> = ({
  label = 'Lampiran Dokumentasi (Foto Lapangan / Dokumen PDF)',
  attachmentUrl,
  attachmentName,
  attachmentType,
  attachmentSize,
  caption,
  onChange,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (file: File) => {
    setErrorMessage(null);
    setIsProcessing(true);

    try {
      const fileTypeLower = file.type.toLowerCase();
      const fileNameLower = file.name.toLowerCase();

      const isImage =
        fileTypeLower.startsWith('image/') ||
        fileNameLower.endsWith('.jpg') ||
        fileNameLower.endsWith('.jpeg') ||
        fileNameLower.endsWith('.png') ||
        fileNameLower.endsWith('.webp');

      const isPdf = fileTypeLower === 'application/pdf' || fileNameLower.endsWith('.pdf');

      if (!isImage && !isPdf) {
        throw new Error('Format file tidak didukung. Mohon unggah file Foto (JPG, PNG, WebP) atau Dokumen PDF.');
      }

      if (isImage) {
        const processed = await processImageFile(file, 1280, 1280, 0.76);
        onChange({
          lampiran: processed.dataUrl,
          lampiran_nama: processed.name,
          lampiran_tipe: 'image',
          lampiran_ukuran: processed.size,
          lampiran_keterangan: caption || '',
        });
      } else if (isPdf) {
        const processed = await processPdfFile(file);
        onChange({
          lampiran: processed.dataUrl,
          lampiran_nama: processed.name,
          lampiran_tipe: 'pdf',
          lampiran_ukuran: processed.size,
          lampiran_keterangan: caption || '',
        });
      }
    } catch (err: any) {
      console.error('File processing error:', err);
      setErrorMessage(err.message || 'Terjadi kesalahan saat memproses file lampiran.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleRemove = () => {
    onChange({
      lampiran: null,
      lampiran_nama: '',
      lampiran_tipe: undefined,
      lampiran_ukuran: 0,
      lampiran_keterangan: '',
    });
    setErrorMessage(null);
  };

  const isPdf =
    attachmentType === 'pdf' ||
    (attachmentUrl && attachmentUrl.startsWith('data:application/pdf')) ||
    (attachmentName && attachmentName.toLowerCase().endsWith('.pdf'));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="font-semibold text-[#263238] block text-xs">
          {label}
        </label>
        {attachmentUrl && (
          <span className="text-[11px] text-[#4A5D0E] bg-[#F2F7E8] border border-[#A2C02F]/60 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            Terlampir
          </span>
        )}
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFileSelect(e.target.files[0]);
          }
        }}
      />

      {/* If file already attached: show preview card */}
      {attachmentUrl ? (
        <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Thumbnail or PDF icon */}
            <div
              onClick={() => setIsViewerOpen(true)}
              className="w-14 h-14 rounded-xl bg-[#E8F7F7] border border-[#79CDD0]/60 overflow-hidden flex items-center justify-center flex-shrink-0 cursor-pointer group relative"
              title="Klik untuk melihat lampiran"
            >
              {isPdf ? (
                <div className="flex flex-col items-center justify-center text-[#B92B1C]">
                  <FileText className="w-6 h-6 text-[#B92B1C] group-hover:scale-110 transition" />
                  <span className="text-[9px] font-black text-[#B92B1C] uppercase tracking-wider mt-0.5">PDF</span>
                </div>
              ) : (
                <img
                  src={attachmentUrl}
                  alt={attachmentName || 'Preview'}
                  className="w-full h-full object-cover group-hover:scale-105 transition"
                />
              )}
              <div className="absolute inset-0 bg-[#263238]/35 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                <Eye className="w-4 h-4 text-white" />
              </div>
            </div>

            {/* Info */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-[#263238] text-xs truncate max-w-xs block">
                  {attachmentName || (isPdf ? 'Dokumen Laporan.pdf' : 'Foto Bukti Lapangan.jpg')}
                </span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-lg font-black uppercase ${
                    isPdf ? 'bg-[#FFF0EE] text-[#B92B1C]' : 'bg-[#FFF4E5] text-[#9A5B00]'
                  }`}
                >
                  {isPdf ? 'PDF Dokumen' : 'Foto'}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {attachmentSize ? `Ukuran: ${formatFileSize(attachmentSize)} • ` : ''}
                Tersimpan di Cloud Firestore &amp; Local
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 self-end sm:self-center flex-shrink-0">
            <button
              type="button"
              onClick={() => setIsViewerOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-[#E8F7F7] hover:bg-[#79CDD0] text-[#0E6B6E] hover:text-[#263238] border border-[#79CDD0]/50 font-semibold text-xs flex items-center gap-1 transition cursor-pointer"
              title="Lihat ukuran penuh"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Lihat</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="px-2.5 py-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F5F7F9] text-[#263238] font-semibold text-xs flex items-center gap-1 transition cursor-pointer"
              title="Ganti dengan file lain"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>Ganti</span>
            </button>

            <button
              type="button"
              onClick={handleRemove}
              disabled={isProcessing}
              className="px-2.5 py-1.5 rounded-xl bg-[#FFF0EE] hover:bg-[#F26657] text-[#B92B1C] hover:text-white border border-[#F26657]/40 font-semibold text-xs flex items-center gap-1 transition cursor-pointer"
              title="Hapus file lampiran ini"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus File</span>
            </button>
          </div>
        </div>
      ) : (
        /* Upload Drag & Drop Area */
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-4 sm:p-5 text-center cursor-pointer transition-all ${
            isDragging
              ? 'border-[#0E6B6E] bg-[#E8F7F7] scale-[0.99]'
              : 'border-[#79CDD0]/70 hover:border-[#0E6B6E] bg-[#F9FBFC] hover:bg-[#E8F7F7]/50'
          }`}
        >
          {isProcessing ? (
            <div className="flex flex-col items-center justify-center py-2 space-y-2">
              <Loader2 className="w-7 h-7 animate-spin text-[#0E6B6E]" />
              <p className="text-xs font-bold text-[#263238]">Sedang memproses &amp; mengoptimalkan file lampiran...</p>
              <p className="text-[11px] text-[#64748B]">Menyesuaikan ukuran gambar untuk sinkronisasi cepat</p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center space-y-1.5">
              <div className="w-10 h-10 rounded-full bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] flex items-center justify-center mb-1">
                <UploadCloud className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-[#263238]">
                Klik untuk memilih file <span className="font-normal text-[#64748B]">atau seret (drag &amp; drop) ke sini</span>
              </p>
              <p className="text-[11px] text-[#64748B]">
                Mendukung <b className="text-[#263238]">Foto Gambar (JPG, PNG, WebP)</b> atau <b className="text-[#263238]">Dokumen PDF</b> (maks. 750 KB)
              </p>
            </div>
          )}
        </div>
      )}

      {/* Error notification */}
      {errorMessage && (
        <div className="p-2.5 bg-[#FFF0EE] border border-[#F26657]/50 rounded-xl text-xs text-[#B92B1C] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#F26657] flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Optional Attachment Caption input */}
      {attachmentUrl && (
        <div>
          <label className="text-[11px] font-medium text-[#64748B] block mb-1">
            Keterangan Lampiran (opsional)
          </label>
          <input
            type="text"
            value={caption || ''}
            onChange={(e) =>
              onChange({
                lampiran: attachmentUrl,
                lampiran_nama: attachmentName,
                lampiran_tipe: attachmentType,
                lampiran_ukuran: attachmentSize,
                lampiran_keterangan: e.target.value,
              })
            }
            placeholder="Contoh: Foto bangkai kuntul di sisi bahu Runway 25L / Laporan investigasi IBIS"
            className="w-full border border-[#E5E7EB] bg-[#F9FBFC] rounded-xl px-2.5 py-1.5 text-xs text-[#263238] focus:ring-2 focus:ring-[#79CDD0]/30 focus:border-[#79CDD0] focus:bg-white outline-none"
          />
        </div>
      )}

      {/* Viewer Lightbox Modal */}
      <AttachmentViewerModal
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
        attachmentUrl={attachmentUrl}
        fileName={attachmentName}
        fileType={attachmentType}
        fileSize={attachmentSize}
        caption={caption}
        title={`Lampiran ${attachmentName || ''}`}
        onDelete={handleRemove}
      />
    </div>
  );
};

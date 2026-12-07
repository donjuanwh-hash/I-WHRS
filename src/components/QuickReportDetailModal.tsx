import React, { useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  MapPin,
  User,
  ShieldAlert,
  AlertTriangle,
  FileText,
  CheckCircle2,
  ArrowRight,
  Paperclip,
  Eye,
  Feather,
  Printer,
} from 'lucide-react';
import { TabKey } from './Sidebar';
import { SingleActivityPdfModal } from './SingleActivityPdfModal';

export interface QuickSearchItem {
  id: string;
  recordId: string;
  nomor?: string;
  moduleKey: TabKey;
  moduleLabel: string;
  moduleBadgeColor: string;
  tanggal: string;
  waktu?: string;
  shift?: string;
  zonaLokasi?: string;
  satwa?: string;
  deskripsi: string;
  tindakan?: string;
  petugas?: string;
  pleton?: string;
  kriteria?: string;
  risikoAwal?: string;
  risikoAkhir?: string;
  status?: string;
  hasAttachment?: boolean;
  rawRecord: any;
}

interface QuickReportDetailModalProps {
  item: QuickSearchItem | null;
  onClose: () => void;
  onNavigate: (moduleKey: TabKey, tanggal?: string) => void;
}

export const QuickReportDetailModal: React.FC<QuickReportDetailModalProps> = ({
  item,
  onClose,
  onNavigate,
}) => {
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);

  if (!item) return null;

  return (
    <div
      id="quick-report-detail-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/40 backdrop-blur-xs p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="quick-report-detail-card"
        className="bg-white border border-[#E5E7EB] rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-[#263238]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b-2 border-[#79CDD0] bg-[#E8F7F7] flex items-center justify-between">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-[9.5px] font-black px-2 py-0.5 rounded-lg border uppercase tracking-wider ${
                item.moduleKey === 'populasi'
                  ? 'bg-white text-[#0E6B6E] border-[#79CDD0]'
                  : item.moduleKey === 'strike'
                  ? 'bg-[#FFF0EE] text-[#B92B1C] border-[#F26657]/50'
                  : 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/50'
              }`}
            >
              {item.moduleKey === 'populasi' ? 'WOR' : item.moduleKey === 'strike' ? 'WSR' : 'WHR'}
            </span>
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${item.moduleBadgeColor}`}
            >
              {item.moduleLabel}
            </span>
            <span className="font-mono text-xs font-semibold text-[#0E6B6E] bg-white border border-[#79CDD0]/60 px-2 py-0.5 rounded-lg">
              {item.nomor || item.recordId}
            </span>
          </div>
          <button
            id="btn-close-quick-report-detail"
            type="button"
            onClick={onClose}
            className="text-[#64748B] hover:text-[#263238] p-1.5 rounded-xl hover:bg-white/70 transition cursor-pointer"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs bg-white">
          {/* Tanggal, Waktu & Lokasi Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-[#F9FBFC] border border-[#E5E7EB]">
            <div>
              <div className="text-[10px] text-[#64748B] font-semibold uppercase flex items-center gap-1">
                <Calendar className="w-3 h-3 text-[#0E6B6E]" />
                <span>Tanggal</span>
              </div>
              <div className="font-semibold text-[#263238] mt-0.5">{item.tanggal || '-'}</div>
            </div>
            {item.waktu && (
              <div>
                <div className="text-[10px] text-[#64748B] font-semibold uppercase flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#0E6B6E]" />
                  <span>Waktu / Shift</span>
                </div>
                <div className="font-semibold text-[#263238] mt-0.5 truncate">
                  {item.waktu} {item.shift ? `(${item.shift})` : ''}
                </div>
              </div>
            )}
            {item.zonaLokasi && (
              <div className="col-span-2 sm:col-span-1">
                <div className="text-[10px] text-[#64748B] font-semibold uppercase flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#0E6B6E]" />
                  <span>Lokasi / Zona</span>
                </div>
                <div className="font-semibold text-[#263238] mt-0.5 truncate">{item.zonaLokasi}</div>
              </div>
            )}
          </div>

          {/* Satwa Liar (if applicable) */}
          {item.satwa && (
            <div className="p-3 rounded-xl bg-[#E8F7F7] border border-[#79CDD0]/60 flex items-start gap-2.5">
              <Feather className="w-4 h-4 text-[#0E6B6E] flex-shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] font-bold text-[#0E6B6E] uppercase tracking-wider">
                  Satwa Teridentifikasi
                </div>
                <div className="font-bold text-[#263238] text-xs mt-0.5">{item.satwa}</div>
              </div>
            </div>
          )}

          {/* Deskripsi & Temuan Utama */}
          <div className="space-y-1">
            <div className="text-[10.5px] font-bold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#64748B]" />
              <span>Deskripsi / Temuan Lapangan</span>
            </div>
            <div className="p-3 rounded-xl bg-[#F9FBFC] border border-[#E5E7EB] text-[#263238] leading-relaxed whitespace-pre-wrap">
              {item.deskripsi || 'Tidak ada uraian temuan tertulis.'}
            </div>
          </div>

          {/* Tindakan / Mitigasi */}
          {item.tindakan && (
            <div className="space-y-1">
              <div className="text-[10.5px] font-bold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-[#4A5D0E]" />
                <span>Tindakan Mitigasi / Penanganan</span>
              </div>
              <div className="p-3 rounded-xl bg-[#F2F7E8] border border-[#A2C02F]/50 text-[#263238] leading-relaxed whitespace-pre-wrap">
                {item.tindakan}
              </div>
            </div>
          )}

          {/* Risiko & Status */}
          {(item.kriteria || item.risikoAwal || item.status) && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {item.kriteria && (
                <div className="p-2.5 rounded-xl bg-[#F9FBFC] border border-[#E5E7EB]">
                  <div className="text-[10px] text-[#64748B] uppercase font-semibold">Kriteria</div>
                  <div className="font-semibold text-[#263238] mt-0.5">{item.kriteria}</div>
                </div>
              )}
              {item.risikoAwal && (
                <div className="p-2.5 rounded-xl bg-[#F9FBFC] border border-[#E5E7EB]">
                  <div className="text-[10px] text-[#64748B] uppercase font-semibold">
                    Risiko Awal → Akhir
                  </div>
                  <div className="font-semibold text-[#263238] mt-0.5">
                    {item.risikoAwal} {item.risikoAkhir ? `→ ${item.risikoAkhir}` : ''}
                  </div>
                </div>
              )}
              {item.status && (
                <div className="p-2.5 rounded-xl bg-[#F9FBFC] border border-[#E5E7EB]">
                  <div className="text-[10px] text-[#64748B] uppercase font-semibold">Status</div>
                  <div className="font-semibold text-[#4A5D0E] mt-0.5 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{item.status}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Petugas & Dokumentasi */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB] text-[11px] text-[#64748B]">
            {item.petugas && (
              <div className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#64748B]" />
                <span>
                  Petugas: <strong className="text-[#263238]">{item.petugas}</strong>
                  {item.pleton ? ` (${item.pleton})` : ''}
                </span>
              </div>
            )}
            {item.hasAttachment && (
              <div className="flex items-center gap-1 text-[#0E6B6E] bg-[#E8F7F7] border border-[#79CDD0]/60 px-2 py-0.5 rounded-lg text-[10px] font-semibold">
                <Paperclip className="w-3 h-3" />
                <span>Ada Lampiran Foto/PDF</span>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-[#E5E7EB] bg-[#F9FBFC] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              id="btn-quick-detail-cancel"
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#263238] hover:bg-[#F5F7F9] transition cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => setIsPrintModalOpen(true)}
              className="px-3 py-1.5 rounded-xl border border-[#A2C02F]/60 bg-[#F2F7E8] hover:bg-[#A2C02F]/25 text-[#4A5D0E] text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Cetak Berita Acara & Laporan PDF Per Kegiatan (Validasi Petugas Berdinas)"
            >
              <Printer className="w-3.5 h-3.5 text-[#4A5D0E]" />
              <span>Cetak PDF Kegiatan</span>
            </button>
          </div>

          <button
            id="btn-quick-detail-navigate"
            type="button"
            onClick={() => {
              onNavigate(item.moduleKey, item.tanggal);
              onClose();
            }}
            className="px-4 py-1.5 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <span>Buka di Modul {item.moduleLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {isPrintModalOpen && item.rawRecord && (
        <SingleActivityPdfModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          record={{
            ...item.rawRecord,
            nomor: item.nomor || item.rawRecord.nomor,
          }}
          moduleKey={item.moduleKey as any}
        />
      )}
    </div>
  );
};

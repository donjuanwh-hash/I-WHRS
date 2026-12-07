import React, { useState } from 'react';
import {
  X,
  Printer,
  FileText,
  CheckCircle2,
  Calendar,
  Clock,
  MapPin,
  Users,
  ShieldAlert,
  AlertTriangle,
  QrCode,
  Download,
  Copy,
  Check,
  Building2,
  UserCheck,
} from 'lucide-react';
import { PetugasWildlife, UserAccountProfile } from '../types';
import { printElementToPdf } from '../utils/printReport';
import {
  getActivityDocSequentialNumber,
  getActivityDocTitle,
  getActivityFormalReferenceNumber,
  getActivityModuleLabel,
  getOfficerDutyValidation,
  OfficerDutyValidationInfo,
} from '../utils/activityDocNumbering';
import {
  buildWorPdfViewModelFromHarian,
  formatShortDateIndo,
  renderWorOfficial2PageHtml,
} from '../utils/worObservationEngine';
import { resolveWorSequentialNumberForHarian } from '../utils/pageExportHandler';

interface SingleActivityPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  record: any;
  moduleKey: 'harian' | 'pelumpuhan' | 'strike' | 'occurrence' | 'habitat' | 'populasi';
  indexInPeriod?: number;
  officersList?: PetugasWildlife[];
  activeMonth?: string;
  currentUserProfile?: UserAccountProfile | null;
}

export const SingleActivityPdfModal: React.FC<SingleActivityPdfModalProps> = ({
  isOpen,
  onClose,
  record,
  moduleKey,
  indexInPeriod = 0,
  officersList = [],
  currentUserProfile,
}) => {
  const [copied, setCopied] = useState(false);
  const [selectedOfficerOverride, setSelectedOfficerOverride] = useState<string>('');

  if (!isOpen || !record) return null;

  // Derive sequential document number & title
  const rawDocNumber = getActivityDocSequentialNumber(moduleKey, record, indexInPeriod);
  const docNumber =
    moduleKey === 'harian'
      ? resolveWorSequentialNumberForHarian(record, indexInPeriod)
      : rawDocNumber;
  const docTitles = getActivityDocTitle(moduleKey);
  const formalRefNumber = getActivityFormalReferenceNumber(moduleKey, docNumber, record.tanggal);
  const moduleLabel = getActivityModuleLabel(moduleKey);

  // Compute officer duty validation info
  const initialOfficer = getOfficerDutyValidation(record, officersList);

  // Allow override officer if user selects from dropdown
  let activeOfficer: OfficerDutyValidationInfo = initialOfficer;
  if (selectedOfficerOverride && officersList.length > 0) {
    const matched = officersList.find((o) => o.nama === selectedOfficerOverride);
    if (matched) {
      activeOfficer = {
        ...initialOfficer,
        nama: matched.nama,
        nip: matched.nip || matched.nik || '',
        jabatan: matched.jabatan || 'Petugas Pelaksana Wildlife Hazard Sisi Udara',
        pleton: matched.pleton || record.pleton || 'Pleton Alpha',
      };
    }
  }

  const effectiveRecordForWor =
    moduleKey === 'harian' && selectedOfficerOverride
      ? {
          ...record,
          pic: activeOfficer.nama,
          pleton: activeOfficer.pleton,
        }
      : record;

  const printDateWib = formatShortDateIndo(new Date().toISOString().slice(0, 10));
  const worViewModel =
    moduleKey === 'harian'
      ? buildWorPdfViewModelFromHarian(effectiveRecordForWor, docNumber, {
          officers: officersList,
          currentUserProfile,
          printDateWib,
        })
      : null;

  const previewLogoUrl = '/assets/aistudio/Logo_WHMS_dengan_Siluet_Satwa_liar-dikompresi_98931e87.jpg';
  const worPreviewHtml = worViewModel ? renderWorOfficial2PageHtml(worViewModel, previewLogoUrl) : '';

  const handlePrint = () => {
    if (moduleKey === 'harian' && worViewModel) {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const absoluteLogoUrl = `${origin}${previewLogoUrl}`;
      const printPagesHtml = renderWorOfficial2PageHtml(worViewModel, absoluteLogoUrl);
      const printTitle = `${docNumber.replace(/[/\\]/g, '_')}_${record.tanggal || 'WOR'}`;

      const existingFrame = document.getElementById('print-service-iframe') as HTMLIFrameElement | null;
      if (existingFrame) existingFrame.remove();

      const iframe = document.createElement('iframe');
      iframe.id = 'print-service-iframe';
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = 'none';
      iframe.style.visibility = 'hidden';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) {
        window.print();
        return;
      }

      doc.open();
      doc.write(`
        <!DOCTYPE html>
        <html lang="id">
          <head>
            <meta charset="utf-8" />
            <title>${printTitle}</title>
            <style>
              @page {
                size: A4 portrait;
                margin: 6mm;
              }
              html, body {
                margin: 0;
                padding: 0;
                background: #ffffff;
                color: #0f172a;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .whu-a4-page {
                border: none !important;
                margin: 0 auto !important;
                width: 198mm !important;
                min-height: 280mm !important;
                max-height: 284mm !important;
              }
              .whu-a4-page:last-child {
                page-break-after: auto !important;
                break-after: auto !important;
              }
            </style>
          </head>
          <body>
            ${printPagesHtml}
          </body>
        </html>
      `);
      doc.close();

      iframe.onload = () => {
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } catch (err) {
            console.error('WOR single PDF print error:', err);
            window.print();
          }
          setTimeout(() => iframe.remove(), 3500);
        }, 250);
      };
      return;
    }

    const printTitle = `Laporan_${moduleKey.toUpperCase()}_${docNumber}_${record.tanggal || 'Kegiatan'}`;
    printElementToPdf('single-activity-print-document', printTitle);
  };

  const handleCopySummary = () => {
    const summaryText =
      moduleKey === 'harian' && worViewModel
        ? `*WOR — WILDLIFE OBSERVATION REPORT*
No. Dokumen: ${worViewModel.documentNumber}
Hari / Tanggal: ${worViewModel.hariTanggal}
Waktu Patroli: ${worViewModel.waktuPatroli} (${worViewModel.durasiPatroli})
Shift / Pleton: ${worViewModel.dinasShift} / ${worViewModel.pleton}
Rute Area: ${worViewModel.ruteAreaPatroli}
Fokus Grid: ${worViewModel.fokusGrid}
${worViewModel.metrics.closingLineText}
Status: ${worViewModel.statusLabel}
Pelapor / POD: ${worViewModel.pelaporNama} (NIP: ${worViewModel.pelaporNip})`
        : `*${docTitles.mainTitle}*
No. Dokumen: ${docNumber} (${formalRefNumber})
Tanggal/Waktu: ${record.tanggal || '-'}, ${record.waktu || '-'} WIB
Shift/Pleton: ${record.shift || '-'} / ${record.pleton || '-'}
Lokasi/Zona: ${record.zona || record.lokasi || record.runway || '-'}
Temuan/Satwa: ${record.temuan || record.jenis_satwa || record.jenis || '-'}
Tindakan: ${record.tindak_lanjut || record.tindakan || record.metode || '-'}
Status: ${record.status || 'Closed'} (${record.kriteria || 'Safe Condition'})
Petugas Pelaksana Berdinas: ${activeOfficer.nama} (${activeOfficer.pleton})
Status Validasi: TERVALIDASI RESMI SAAT DINAS`;

    navigator.clipboard.writeText(summaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      id="single-activity-pdf-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/40 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="single-activity-modal-container"
        className="bg-white border border-[#E5E7EB] rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh] text-[#263238]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Toolbar */}
        <div className="bg-[#E8F7F7] border-b-2 border-[#79CDD0] px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#79CDD0]/50 flex items-center justify-center text-[#0E6B6E] shadow-2xs">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white text-[#0E6B6E] border border-[#79CDD0]/60">
                  {moduleLabel}
                </span>
                <span className="font-mono text-xs font-bold text-[#9A5B00] bg-[#FFF4E5] border border-[#FCB040]/60 px-2 py-0.5 rounded-lg">
                  {docNumber}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Format Berita Acara &amp; Cetak PDF Resmi Berkop Bandara Soekarno-Hatta
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Officer selector override (Petugas Pelaksana) */}
            <div className="hidden sm:flex items-center gap-1.5 bg-white border border-[#E5E7EB] rounded-xl px-2.5 py-1 text-xs">
              <UserCheck className="w-3.5 h-3.5 text-[#0E6B6E]" />
              <span className="text-[11px] text-[#64748B]">Petugas:</span>
              <select
                value={selectedOfficerOverride || activeOfficer.nama}
                onChange={(e) => setSelectedOfficerOverride(e.target.value)}
                className="bg-transparent text-[#263238] font-bold focus:outline-none cursor-pointer text-xs"
                title="Pilih Petugas Pelaksana Berdinas"
              >
                {officersList.length > 0 ? (
                  officersList.map((off) => (
                    <option key={off.id || off.nama} value={off.nama} className="bg-white text-[#263238]">
                      {off.nama} ({off.pleton || 'Pelaksana'})
                    </option>
                  ))
                ) : (
                  <option value={activeOfficer.nama} className="bg-white text-[#263238]">
                    {activeOfficer.nama}
                  </option>
                )}
              </select>
            </div>

            <button
              type="button"
              onClick={handleCopySummary}
              className="px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F9FBFC] text-[#263238] text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              title="Salin ringkasan kegiatan ke clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#4A5D0E]" /> : <Copy className="w-3.5 h-3.5 text-[#64748B]" />}
              <span>{copied ? 'Tersalin!' : 'Salin Teks'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-1.5 rounded-xl bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238] text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              title="Buka dialog cetak PDF (A4 Portrait)"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak PDF Kegiatan</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-[#64748B] hover:text-[#263238] hover:bg-white/70 transition cursor-pointer ml-1"
              title="Tutup Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Document Preview Body (Pure Printable A4 Layout) */}
        <div className="overflow-y-auto overflow-x-auto p-3 sm:p-6 bg-[#F5F7F9] flex justify-center">
          {moduleKey === 'harian' && worPreviewHtml ? (
            <div
              id="single-activity-print-document"
              className="w-full flex flex-col items-center gap-4"
              dangerouslySetInnerHTML={{ __html: worPreviewHtml }}
            />
          ) : (
          <div
            id="single-activity-print-document"
            className="w-full max-w-[210mm] bg-white text-slate-900 shadow-xl border border-slate-300 rounded-sm p-6 sm:p-8 space-y-4 font-sans text-xs leading-relaxed select-text"
            style={{ minHeight: '297mm' }}
          >
            {/* 1. KOP SURAT FORMAL ARFF BANDARA SOEKARNO-HATTA */}
            <div className="border-b-2 border-slate-900 pb-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-lg bg-slate-900 text-amber-400 flex flex-col items-center justify-center font-black border border-slate-800 flex-shrink-0">
                    <span className="text-base tracking-tighter">CGK</span>
                    <span className="text-[9px] tracking-widest text-white -mt-1">ARFF</span>
                  </div>
                  <div>
                    <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 uppercase">
                      PT Angkasa Pura Indonesia
                    </h1>
                    <p className="text-[11px] font-bold text-slate-800">
                      KANTOR CABANG UTAMA BANDARA INTERNASIONAL SOEKARNO-HATTA (CGK)
                    </p>
                    <p className="text-[10px] text-slate-600">
                      Airport Rescue &amp; Fire Fighting (ARFF) Division — Unit Wildlife Hazard Management
                    </p>
                    <p className="text-[9px] text-slate-500 italic">
                      Gedung 600 Bandara Soekarno-Hatta, Tangerang, Banten 19120 | Telp. (021) 5505074
                    </p>
                  </div>
                </div>

                <div className="text-right flex-shrink-0 hidden sm:block">
                  <div className="text-[9px] font-bold text-slate-500 uppercase">Standar Kelaikan Udara:</div>
                  <div className="text-[10px] font-extrabold text-slate-900">ICAO Doc 9137 Part 3</div>
                  <div className="text-[9px] text-slate-600">KP 438 Tahun 2013</div>
                  <div className="inline-block mt-1 px-2 py-0.5 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded text-[9px] font-black">
                    TERVALIDASI SISTEM
                  </div>
                </div>
              </div>
              <div className="mt-2 border-t border-slate-400 pt-0.5 border-dashed" />
            </div>

            {/* 2. JUDUL DOKUMEN & KONTROL NOMOR BERITA ACARA */}
            <div className="text-center py-2 space-y-1">
              <h2 className="text-xs sm:text-sm font-black text-slate-900 tracking-wide uppercase">
                {docTitles.mainTitle}
              </h2>
              <p className="text-[11px] font-medium text-slate-600 italic">
                {docTitles.subTitle}
              </p>
              <div className="pt-1 flex items-center justify-center gap-3 text-xs flex-wrap">
                <span className="bg-slate-100 border border-slate-300 px-2.5 py-0.5 rounded font-mono font-bold text-slate-900">
                  NO. LAPORAN: <b>{docNumber}</b>
                </span>
                <span className="text-slate-400">|</span>
                <span className="font-mono text-[11px] text-slate-700">
                  REG: <b>{formalRefNumber}</b>
                </span>
              </div>
            </div>

            {/* 3. TABEL 1: METADATA WAKTU, SHIFT, LOKASI & CUACA */}
            <div className="rounded-lg border border-slate-300 overflow-hidden">
              <div className="bg-slate-900 text-white px-3 py-1.5 text-[11px] font-bold flex items-center justify-between">
                <span>I. PARAMETER DINAS &amp; IDENTIFIKASI LOKASI</span>
                <span className="text-[10px] text-amber-300">Unit ARFF Sisi Udara</span>
              </div>
              <table className="w-full text-xs border-collapse">
                <tbody>
                  <tr className="border-b border-slate-200">
                    <td className="w-1/4 p-2 bg-slate-50 font-bold text-slate-700">Hari, Tanggal Kegiatan</td>
                    <td className="w-1/4 p-2 font-semibold text-slate-900">
                      {record.tanggal
                        ? new Date(record.tanggal).toLocaleDateString('id-ID', {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })
                        : '-'}
                    </td>
                    <td className="w-1/4 p-2 bg-slate-50 font-bold text-slate-700">Waktu / Jam Operasional</td>
                    <td className="w-1/4 p-2 font-semibold text-slate-900">
                      {record.waktu ? `${record.waktu} WIB` : 'Sesuai Jadwal Dinas'}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="p-2 bg-slate-50 font-bold text-slate-700">Shift Berdinas</td>
                    <td className="p-2 font-semibold text-slate-900">
                      <span className="inline-flex items-center gap-1">
                        <span>{record.shift || activeOfficer.shift}</span>
                      </span>
                    </td>
                    <td className="p-2 bg-slate-50 font-bold text-slate-700">Regu / Pleton Jaga</td>
                    <td className="p-2 font-semibold text-slate-900">
                      <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                        {record.pleton || activeOfficer.pleton}
                      </span>
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="p-2 bg-slate-50 font-bold text-slate-700">Jenis Patroli / Kegiatan</td>
                    <td className="p-2 font-semibold text-slate-900">
                      {record.jenis_patroli || moduleLabel}
                    </td>
                    <td className="p-2 bg-slate-50 font-bold text-slate-700">Kondisi Cuaca Lapangan</td>
                    <td className="p-2 font-semibold text-slate-900">
                      {record.cuaca || 'Cerah Berawan / Normal Visibility'}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 bg-slate-50 font-bold text-slate-700">Zona / Sektor Runway</td>
                    <td colSpan={3} className="p-2 font-bold text-slate-900">
                      {record.zona || record.lokasi || record.runway || 'Airside Sisi Runway & Taxiway Bandara Soekarno-Hatta'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 4. TABEL 2: URAIAN TEMUAN SATWA LIAR & KRONOLOGI OPERASIONAL */}
            <div className="rounded-lg border border-slate-300 overflow-hidden">
              <div className="bg-slate-900 text-white px-3 py-1.5 text-[11px] font-bold flex items-center justify-between">
                <span>II. TEMUAN SATWA LIAR &amp; KRONOLOGIS KEGIATAN LAPANGAN</span>
                <span className="text-[10px] text-amber-300">Hazard Description</span>
              </div>
              <div className="p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="p-2 bg-amber-50 border border-amber-200 rounded">
                    <span className="text-[10px] font-bold text-amber-900 uppercase block">Spesies / Satwa Terpantau</span>
                    <span className="text-xs font-black text-slate-900 mt-0.5 block">
                      {record.jenis_satwa || record.jenis || record.satwa || (record.temuan ? record.temuan.slice(0, 50) : 'Burung Kuntul / Blekok Sawah')}
                    </span>
                  </div>
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-[10px] font-bold text-slate-700 uppercase block">Jumlah / Estimasi Ekor</span>
                    <span className="text-xs font-black text-slate-900 mt-0.5 block">
                      {record.jumlah !== undefined ? `${record.jumlah} Ekor` : 'Terdata dalam patroli'}
                    </span>
                  </div>
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-[10px] font-bold text-slate-700 uppercase block">Status Penanganan</span>
                    <span className="text-xs font-black text-emerald-700 mt-0.5 block">
                      {record.status === 'Closed' || !record.status ? 'TUNTAS / CLOSED' : record.status}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-700 uppercase block mb-1">
                    Uraian Deskripsi Temuan Lapangan:
                  </label>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {record.temuan || record.deskripsi || record.keterangan || 'Pemantauan rutin dan pengawasan flyway satwa liar di area runway strip aktif.'}
                  </div>
                </div>

                {/* MODUL SPECIFIC DETAILS */}
                {/* 1) Pelumpuhan */}
                {moduleKey === 'pelumpuhan' && (
                  <div className="border border-amber-300 rounded p-2.5 bg-amber-50/50 space-y-2">
                    <div className="text-[11px] font-bold text-amber-950 flex items-center justify-between">
                      <span>Rincian Tindakan Selective Lethal Control:</span>
                      <span className="font-mono text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded font-black">
                        Total {record.jumlah || 1} Ekor
                      </span>
                    </div>

                    {record.item_satwa && record.item_satwa.length > 0 ? (
                      <table className="w-full text-[11px] border border-amber-200 bg-white">
                        <thead className="bg-amber-100/70 font-bold text-slate-800">
                          <tr>
                            <th className="p-1 border border-amber-200 text-left">No</th>
                            <th className="p-1 border border-amber-200 text-left">Jenis Satwa</th>
                            <th className="p-1 border border-amber-200 text-center">Jumlah</th>
                            <th className="p-1 border border-amber-200 text-left">Metode Pelumpuhan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {record.item_satwa.map((it: any, i: number) => (
                            <tr key={i} className="border-t border-amber-200">
                              <td className="p-1 text-center font-bold text-slate-600">{i + 1}</td>
                              <td className="p-1 font-bold text-slate-900">{it.jenis_satwa}</td>
                              <td className="p-1 text-center font-bold text-amber-950">{it.jumlah} Ekor</td>
                              <td className="p-1 text-slate-700">{it.metode || record.metode || 'Senapan Angin (Air Rifle PCP)'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="text-[11px] text-slate-700">
                        <b>Metode Utama:</b> {record.metode || 'Senapan Angin (Air Rifle PCP Berperedam)'} | <b>Status Akhir:</b> {record.status_akhir || 'Bangkai/karkas dievakuasi & dikubur aman'}
                      </div>
                    )}
                  </div>
                )}

                {/* 2) Strike */}
                {moduleKey === 'strike' && (
                  <div className="border border-red-200 rounded p-2.5 bg-red-50/40 space-y-1.5">
                    <div className="text-[11px] font-bold text-red-950">Parameter Investigasi Wildlife Strike:</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div><b>Maskapai:</b> {record.maskapai || '-'}</div>
                      <div><b>Tipe Pesawat:</b> {record.aircraft_type || '-'}</div>
                      <div><b>Rute:</b> {record.rute || '-'}</div>
                      <div><b>Fase Terbang:</b> {record.fase || '-'}</div>
                      <div><b>Runway:</b> {record.runway || '-'}</div>
                      <div><b>Kerusakan:</b> {record.kerusakan === 'Yes' ? 'Ada Kerusakan' : 'Nihil Kerusakan'}</div>
                      <div><b>Sampel DNA:</b> {record.jenis_sampel || '-'}</div>
                      <div><b>Jumlah Sampel:</b> {record.jumlah_sampel || '-'}</div>
                    </div>
                  </div>
                )}

                {/* 3) Occurrence */}
                {moduleKey === 'occurrence' && (
                  <div className="border border-sky-200 rounded p-2.5 bg-sky-50/40 space-y-1.5">
                    <div className="text-[11px] font-bold text-sky-950">Informasi Laporan Masuk (Occurrence):</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                      <div><b>Sumber Informasi:</b> {record.sumber || '-'}</div>
                      <div><b>Lokasi Kejadian:</b> {record.lokasi || '-'}</div>
                      <div><b>Hasil Tindakan:</b> {record.hasil || '-'}</div>
                    </div>
                  </div>
                )}

                {/* 4) Habitat */}
                {moduleKey === 'habitat' && (
                  <div className="border border-emerald-200 rounded p-2.5 bg-emerald-50/40 space-y-1.5">
                    <div className="text-[11px] font-bold text-emerald-950">Monitoring Habitat &amp; Vegetasi Sisi Udara:</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                      <div><b>Lokasi Penanganan:</b> {record.lokasi || '-'}</div>
                      <div><b>Luas / Jumlah:</b> {record.luas || '-'}</div>
                      <div><b>Dokumentasi:</b> {record.dokumentasi || '-'}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 5. TABEL 3: ANALISIS MANAJEMEN RISIKO ICAO (SMS MATRIX) */}
            <div className="rounded-lg border border-slate-300 overflow-hidden">
              <div className="bg-slate-900 text-white px-3 py-1.5 text-[11px] font-bold flex items-center justify-between">
                <span>III. PENILAIAN RISIKO ICAO (SAFETY MANAGEMENT SYSTEM) &amp; MITIGASI</span>
                <span className="text-[10px] text-amber-300">ICAO Doc 9137 Safety Matrix</span>
              </div>
              <div className="p-3 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-[10px] font-bold text-slate-600 uppercase block">1. Risiko Inherent (Awal)</span>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="font-bold text-slate-900 text-xs">
                        {record.risiko_awal || (record.risiko_awal_p ? `${record.risiko_awal_p * (record.risiko_awal_s || 3)} - Medium` : '9 - Medium')}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        (Likelihood: {record.risiko_awal_p || 3} | Severity: {record.risiko_awal_s || 3})
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded">
                    <span className="text-[10px] font-bold text-emerald-800 uppercase block">2. Risiko Residual (Akhir)</span>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="font-black text-emerald-900 text-xs">
                        {record.risiko_akhir || (record.risiko_akhir_p ? `${record.risiko_akhir_p * (record.risiko_akhir_s || 2)} - Low` : '2 - Low')}
                      </span>
                      <span className="text-[10px] text-emerald-700">
                        (Likelihood: {record.risiko_akhir_p || 1} | Severity: {record.risiko_akhir_s || 2})
                      </span>
                      <span className="ml-auto px-2 py-0.5 bg-emerald-200 text-emerald-950 font-bold rounded text-[10px]">
                        {record.kriteria || 'Safe Condition'}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-700 uppercase block mb-1">
                    Tindakan Pengendalian &amp; Mitigasi yang Dilakukan:
                  </label>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {record.tindak_lanjut || record.tindakan || record.tindakan_awal || 'Tindakan pengusiran non-lethal mobile dispersal, sirene klakson armada dan pemantauan kontinu hingga area runway steril.'}
                  </div>
                </div>
              </div>
            </div>

            {/* 6. DOKUMENTASI LAMPIRAN (Jika ada file gambar/foto) */}
            {record.lampiran && (
              <div className="rounded-lg border border-slate-300 p-3 bg-slate-50/50 space-y-2 break-inside-avoid">
                <div className="text-[11px] font-bold text-slate-900 flex items-center justify-between">
                  <span>IV. LAMPIRAN DOKUMENTASI OPERASIONAL</span>
                  <span className="text-[10px] text-slate-500 font-mono">{record.lampiran_nama || 'Foto Temuan Lapangan'}</span>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  {record.lampiran.startsWith('data:image') || record.lampiran_tipe === 'image' || (!record.lampiran.startsWith('data:application/pdf') && !record.lampiran_tipe?.includes('pdf')) ? (
                    <div className="max-w-[240px] max-h-[160px] overflow-hidden rounded border border-slate-300 shadow-xs bg-white p-1">
                      <img
                        src={record.lampiran}
                        alt={record.lampiran_nama || 'Bukti Temuan Satwa Liar'}
                        className="max-h-[150px] w-auto object-contain rounded mx-auto"
                      />
                    </div>
                  ) : (
                    <div className="p-3 bg-white border border-slate-300 rounded text-center">
                      <FileText className="w-8 h-8 text-red-600 mx-auto mb-1" />
                      <span className="text-[10px] font-bold text-slate-800">{record.lampiran_nama || 'Dokumen PDF Terlampir'}</span>
                    </div>
                  )}
                  <div className="text-xs text-slate-600 space-y-1">
                    <p className="font-semibold text-slate-800">
                      Keterangan Bukti: {record.lampiran_keterangan || 'Dokumentasi visual temuan satwa liar pada saat pelaksanaan kegiatan dinas.'}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Terekam dalam arsip digital Unit Wildlife Hazard Management Bandara Soekarno-Hatta.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 7. LEMBAR PENGESAHAN & VALIDASI ATAS NAMA PETUGAS BERDINAS */}
            <div className="rounded-lg border-2 border-slate-900 overflow-hidden break-inside-avoid mt-4">
              <div className="bg-slate-900 text-white px-3 py-1.5 text-[11px] font-black flex items-center justify-between">
                <span>V. LEMBAR PENGESAHAN &amp; VALIDASI ATAS NAMA PETUGAS BERDINAS</span>
                <span className="text-[10px] text-emerald-300 flex items-center gap-1 font-bold">
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  <span>TERVALIDASI RESMI SISTEM</span>
                </span>
              </div>

              <div className="p-4 bg-white flex justify-center">
                {/* Petugas Pelaksana Berdinas */}
                <div className="w-full max-w-sm border border-slate-200 rounded-lg p-3.5 bg-slate-50/50 flex flex-col justify-between text-center relative shadow-xs">
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Petugas Pelaksana Berdinas:
                    </div>
                    <div className="text-[11px] font-black text-slate-900 mt-0.5">
                      UNIT WILDLIFE HAZARD MANAGEMENT
                    </div>
                  </div>

                  {/* Stamp & Signature area */}
                  <div className="my-3 py-2 flex flex-col items-center justify-center relative">
                    {/* Visual Digital Signature Stamp */}
                    <div className="border-2 border-emerald-600/80 rounded-md p-2 bg-emerald-50/80 text-emerald-950 w-full max-w-[220px] shadow-xs">
                      <div className="text-[9px] font-black tracking-widest text-emerald-800 uppercase border-b border-emerald-600/40 pb-0.5">
                        ON-DUTY VERIFIED
                      </div>
                      <div className="font-serif italic font-bold text-emerald-900 text-sm my-0.5">
                        {activeOfficer.nama}
                      </div>
                      <div className="text-[8px] font-bold text-emerald-700">
                        {activeOfficer.statusDinas}
                      </div>
                      <div className="text-[7.5px] text-slate-500 font-mono mt-0.5">
                        {activeOfficer.validationTimestamp}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-300 pt-1.5">
                    <div className="text-xs font-black text-slate-900 underline uppercase">
                      {activeOfficer.nama}
                    </div>
                    <div className="text-[9.5px] font-semibold text-slate-500">
                      {activeOfficer.jabatan} — ({activeOfficer.pleton})
                    </div>
                  </div>
                </div>
              </div>

              {/* Security Verification Bar */}
              <div className="bg-slate-100 border-t border-slate-300 px-3 py-2 flex flex-col sm:flex-row items-center justify-between gap-2 text-[9px] text-slate-600">
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-slate-800 flex-shrink-0" />
                  <div>
                    <span className="font-bold text-slate-800">KODE OTENTIKASI DIGITAL:</span>{' '}
                    <span className="font-mono text-slate-700 font-bold">{activeOfficer.verificationCode}</span>
                  </div>
                </div>
                <div className="text-right italic">
                  Dicetak melalui Wildlife Hazard Management Information System (WHMP) — Bandara Soekarno-Hatta
                </div>
              </div>
            </div>
          </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-[#F9FBFC] border-t border-[#E5E7EB] px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <div className="text-[#64748B] text-[11px] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#4A5D0E]" />
            <span>
              Nomor Terurut: <strong className="text-[#9A5B00]">{docNumber}</strong> | Tervalidasi atas nama petugas berdinas:{' '}
              <strong className="text-[#263238]">{activeOfficer.nama}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl border border-[#E5E7EB] bg-white text-[#263238] hover:bg-[#F5F7F9] font-semibold transition cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-5 py-1.5 rounded-xl bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238] font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF (A4)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

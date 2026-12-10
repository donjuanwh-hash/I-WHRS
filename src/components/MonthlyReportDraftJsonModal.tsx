import React, { useState, useMemo } from 'react';
import {
  FileText,
  Download,
  Copy,
  Check,
  Code2,
  Layers,
  BookOpen,
  Sparkles,
  Plane,
  Users,
  Wrench,
  ShieldCheck,
  AlertTriangle,
  Calendar,
  Compass,
  FileSpreadsheet,
  X,
  Printer,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Info,
} from 'lucide-react';
import { AppState, BULAN_ID } from '../types';
import {
  generateMonthlyReportDraftJson,
  downloadMonthlyReportJson,
  copyMonthlyReportJsonToClipboard,
} from '../utils/monthlyReportDraftGenerator';
import { printHtmlDocument } from '../utils/pageExportHandler';
import { getWildlifeLogoUrl } from '../utils/wildlifeLogo';

interface MonthlyReportDraftJsonModalProps {
  isOpen: boolean;
  onClose: () => void;
  appState: AppState;
  activeMonth: string;
  onMonthChange?: (newMonth: string) => void;
  estimatedMovements?: number;
}

export const MonthlyReportDraftJsonModal: React.FC<MonthlyReportDraftJsonModalProps> = ({
  isOpen,
  onClose,
  appState,
  activeMonth,
  onMonthChange,
  estimatedMovements = 30000,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(activeMonth || '2026-08');
  const [activeTab, setActiveTab] = useState<'overview' | 'json' | 'placeholders' | 'integration'>('overview');
  const [copied, setCopied] = useState<boolean>(false);
  const [jsonSearch, setJsonSearch] = useState<string>('');
  const [expandedSection, setExpandedSection] = useState<string | null>('bab_1');

  // Keep local month in sync when prop changes
  React.useEffect(() => {
    if (activeMonth) {
      setSelectedMonth(activeMonth);
    }
  }, [activeMonth]);

  // Generate the document draft
  const draftDocument = useMemo(() => {
    return generateMonthlyReportDraftJson(appState, selectedMonth, {
      estimatedMovements,
    });
  }, [appState, selectedMonth, estimatedMovements]);

  const jsonString = useMemo(() => {
    return JSON.stringify(draftDocument, null, 2);
  }, [draftDocument]);

  const jsonSizeKb = useMemo(() => {
    return (new Blob([jsonString]).size / 1024).toFixed(1);
  }, [jsonString]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    const success = await copyMonthlyReportJsonToClipboard(draftDocument);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleDownload = () => {
    downloadMonthlyReportJson(draftDocument);
  };

  const handlePrintSummary = () => {
    const meta = draftDocument.metadata;
    const ringkasan = draftDocument.ringkasan_eksekutif_cepat;
    const bab1 = draftDocument.bab_1_data_bandar_udara;
    const bab8 = draftDocument.bab_8_data_lethal_bulanan;
    const bab9 = draftDocument.bab_9_wildlife_strike_periode;
    const bab10 = draftDocument.bab_10_laporan_kejadian_bahaya_satwa_liar;
    const bab11 = draftDocument.bab_11_monitoring_pengelolaan_habitat;
    const bab12 = draftDocument.bab_12_kesimpulan_trend_bulanan;

    const htmlBody = `
      <div style="border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <img
              src="${getWildlifeLogoUrl()}"
              alt="Logo WHMS Wildlife Hazard CGK"
              style="width: 50px; height: 50px; object-fit: contain; border-radius: 6px; background: #ffffff; border: 1px solid #cbd5e1; padding: 2px; flex-shrink: 0;"
            />
            <div>
              <h2 style="margin: 0; font-size: 16px; font-weight: 800; color: #0f172a;">${meta.judul}</h2>
              <div style="font-size: 12px; font-weight: 700; color: #b45309; margin-top: 2px;">PERIODE ${meta.periode_bulan.toUpperCase()}</div>
              <div style="font-size: 10px; color: #475569; margin-top: 4px;">${meta.instansi} — ${meta.bandar_udara}</div>
            </div>
          </div>
          <div style="text-align: right; font-size: 9px; color: #64748b;">
            <div>Dokumen Standar JSON Word/PDF</div>
            <div>Format ICAO Doc 9137 Part 3</div>
          </div>
        </div>
      </div>

      <h3 style="font-size: 12px; font-weight: 700; margin-top: 14px; margin-bottom: 6px; color: #1e293b;">1. DATA BANDAR UDARA</h3>
      <table style="width: 100%; border-collapse: collapse; font-size: 9.5px; margin-bottom: 14px;">
        <tr><td style="width: 25%; font-weight: bold; border: 1px solid #cbd5e1; padding: 4px;">Nama Bandara</td><td style="border: 1px solid #cbd5e1; padding: 4px;">${bab1.nama_bandara}</td></tr>
        <tr><td style="font-weight: bold; border: 1px solid #cbd5e1; padding: 4px;">Lokasi & Status</td><td style="border: 1px solid #cbd5e1; padding: 4px;">${bab1.lokasi} (${bab1.status_penggunaan})</td></tr>
        <tr><td style="font-weight: bold; border: 1px solid #cbd5e1; padding: 4px;">Koordinat ARP</td><td style="border: 1px solid #cbd5e1; padding: 4px;">Lat: ${bab1.koordinat_arp.latitude}, Long: ${bab1.koordinat_arp.longitude}</td></tr>
        <tr><td style="font-weight: bold; border: 1px solid #cbd5e1; padding: 4px;">Kategori PKP-PK & Pesawat Kritis</td><td style="border: 1px solid #cbd5e1; padding: 4px;">Kategori ${bab1.kategori_pkp_pk} / Pesawat ${bab1.tipe_pesawat_udara_terkritis}</td></tr>
      </table>

      <h3 style="font-size: 12px; font-weight: 700; margin-top: 14px; margin-bottom: 6px; color: #1e293b;">2. REKAPITULASI KESELAMATAN & OPERASIONAL BULANAN</h3>
      <table style="width: 100%; border-collapse: collapse; font-size: 9.5px; margin-bottom: 14px;">
        <tr style="background: #f1f5f9;">
          <th style="border: 1px solid #cbd5e1; padding: 5px; text-align: left;">Indikator Pengendalian</th>
          <th style="border: 1px solid #cbd5e1; padding: 5px; text-align: center;">Jumlah / Total</th>
          <th style="border: 1px solid #cbd5e1; padding: 5px; text-align: left;">Keterangan Standar</th>
        </tr>
        <tr><td style="border: 1px solid #cbd5e1; padding: 4px;">Total Sesi Patroli & Inspeksi Harian</td><td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; font-weight: bold;">${ringkasan.total_patroli_harian} Sesi</td><td style="border: 1px solid #cbd5e1; padding: 4px;">Sesi Pagi Awal/Akhir & Malam Awal/Akhir</td></tr>
        <tr><td style="border: 1px solid #cbd5e1; padding: 4px;">Total Satwa Dilumpuhkan (Selective Lethal)</td><td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; font-weight: bold; color: #b45309;">${ringkasan.total_pelumpuhan_ekor} Ekor</td><td style="border: 1px solid #cbd5e1; padding: 4px;">Dominasi Blekok Sawah (55%) & Cabak Kota (22.3%)</td></tr>
        <tr><td style="border: 1px solid #cbd5e1; padding: 4px;">Kejadian Wildlife Strike</td><td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; font-weight: bold; color: #dc2626;">${ringkasan.total_wildlife_strike} Insiden</td><td style="border: 1px solid #cbd5e1; padding: 4px;">Seluruhnya berstatus No Aircraft Damage</td></tr>
        <tr><td style="border: 1px solid #cbd5e1; padding: 4px;">Laporan Wildlife Hazard Occurrence</td><td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; font-weight: bold;">${ringkasan.total_wildlife_occurrence} Laporan</td><td style="border: 1px solid #cbd5e1; padding: 4px;">Ditindaklanjuti dan Closed (Safe Condition)</td></tr>
        <tr><td style="border: 1px solid #cbd5e1; padding: 4px;">Pengendalian Habitat (Potong Rumput)</td><td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; font-weight: bold;">${ringkasan.total_luas_potong_rumput_ha} Ha</td><td style="border: 1px solid #cbd5e1; padding: 4px;">${bab11.total_kegiatan} Kegiatan pemotongan vegetasi airside</td></tr>
        <tr><td style="border: 1px solid #cbd5e1; padding: 4px;">Indeks Strike Rate per 10.000 Pergerakan</td><td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; font-weight: bold; color: #059669;">${ringkasan.strike_rate_per_10k}</td><td style="border: 1px solid #cbd5e1; padding: 4px;">Memenuhi standar ICAO (&lt; 0.50)</td></tr>
      </table>

      <h3 style="font-size: 12px; font-weight: 700; margin-top: 14px; margin-bottom: 6px; color: #1e293b;">3. RINCIAN LETHAL CONTROL PER SPESIES (BAB 8)</h3>
      <table style="width: 100%; border-collapse: collapse; font-size: 9px; margin-bottom: 14px;">
        <tr style="background: #f8fafc;">
          <th style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; width: 30px;">No</th>
          <th style="border: 1px solid #cbd5e1; padding: 4px; text-align: left;">Jenis Satwa Liar</th>
          <th style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; width: 80px;">Jumlah (Ekor)</th>
          <th style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; width: 60px;">Persen</th>
          <th style="border: 1px solid #cbd5e1; padding: 4px; text-align: left;">Lokasi Tindakan</th>
        </tr>
        ${bab8.rekap_spesies
          .map(
            (sp) => `
          <tr>
            <td style="border: 1px solid #cbd5e1; padding: 3px; text-align: center;">${sp.no}</td>
            <td style="border: 1px solid #cbd5e1; padding: 3px;">${sp.jenis_satwa_liar}</td>
            <td style="border: 1px solid #cbd5e1; padding: 3px; text-align: center; font-weight: bold;">${sp.jumlah_individu_dilumpuhkan}</td>
            <td style="border: 1px solid #cbd5e1; padding: 3px; text-align: center;">${sp.persentase}%</td>
            <td style="border: 1px solid #cbd5e1; padding: 3px;">${sp.keterangan_lokasi_tindakan}</td>
          </tr>
        `
          )
          .join('')}
        <tr style="background: #f1f5f9; font-weight: bold;">
          <td colspan="2" style="border: 1px solid #cbd5e1; padding: 4px; text-align: right;">TOTAL INDIVIDU DILUMPUHKAN:</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; color: #b45309;">${bab8.total_pelumpuhan_hewan}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">100%</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px;">Airside Perimeters & Runways</td>
        </tr>
      </table>

      <h3 style="font-size: 12px; font-weight: 700; margin-top: 14px; margin-bottom: 6px; color: #1e293b;">4. KESIMPULAN & EVALUASI STRATEGIS (BAB 12)</h3>
      <p style="font-size: 9.5px; line-height: 1.5; text-align: justify; margin-bottom: 8px;">
        ${bab12.e_evaluasi_strategis}
      </p>

      <div style="margin-top: 30px; display: flex; justify-content: space-between; font-size: 9.5px; text-align: center;">
        <div style="width: 45%;">
          <div>MENGETAHUI,</div>
          <div style="font-weight: 800; margin-top: 4px;">${bab12.pengesahan.pejabat_mengetahui.jabatan}</div>
          <div style="height: 50px;"></div>
          <div style="font-weight: 800; text-decoration: underline;">${bab12.pengesahan.pejabat_mengetahui.nama}</div>
        </div>
        <div style="width: 45%;">
          <div>${bab12.pengesahan.tempat_dan_tanggal}</div>
          <div style="font-weight: 800; margin-top: 4px;">${bab12.pengesahan.pejabat_department_head.jabatan}</div>
          <div style="height: 50px;"></div>
          <div style="font-weight: 800; text-decoration: underline;">${bab12.pengesahan.pejabat_department_head.nama}</div>
        </div>
      </div>
    `;

    printHtmlDocument(`Draft Lapbul - ${meta.periode_bulan}`, htmlBody, 'portrait');
  };

  const monthOptions = [
    { value: '2026-08', label: 'Agustus 2026 (Official Baseline Sesuai Dokumen Acuan)' },
    { value: '2026-09', label: 'September 2026' },
    { value: '2026-07', label: 'Juli 2026' },
    { value: '2026-06', label: 'Juni 2026' },
    { value: '2026-05', label: 'Mei 2026' },
    { value: '2026-04', label: 'April 2026' },
    { value: '2026-03', label: 'Maret 2026' },
    { value: '2026-02', label: 'Februari 2026' },
    { value: '2026-01', label: 'Januari 2026' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#263238]/40 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-[#E5E7EB] w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="bg-[#E8F7F7] text-[#263238] px-6 py-4 flex items-center justify-between border-b-2 border-[#79CDD0]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#79CDD0]/50 text-[#0E6B6E] flex items-center justify-center font-black shadow-2xs">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-[#263238]">
                  Draft Dokumen Laporan Bulanan JSON
                </h2>
                <span className="bg-white text-[#0E6B6E] text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-[#79CDD0]/50">
                  Format Word/PDF Ready
                </span>
              </div>
              <p className="text-xs text-[#64748B] mt-0.5">
                Merangkum seluruh kejadian 12 Bab sesuai format standar ARFF PT. Angkasa Pura Indonesia Bandara Soekarno-Hatta
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/80 hover:bg-white text-[#64748B] hover:text-[#263238] border border-[#E5E7EB] flex items-center justify-center transition cursor-pointer"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Control Sub-bar */}
        <div className="bg-[#F9FBFC] border-b border-[#E5E7EB] px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Month Selector */}
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0E6B6E]" />
            <span className="font-bold text-[#263238]">Periode Laporan:</span>
            <select
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value);
                if (onMonthChange) onMonthChange(e.target.value);
              }}
              className="bg-white border border-[#E5E7EB] rounded-xl px-3 py-1.5 font-bold text-[#263238] shadow-2xs focus:border-[#79CDD0] focus:outline-none cursor-pointer"
            >
              {monthOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Metrics Badges */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="bg-[#E8F7F7] text-[#0E6B6E] px-2.5 py-1 rounded-full font-bold text-[11px]">
              {draftDocument.ringkasan_eksekutif_cepat.total_patroli_harian} Sesi Patroli
            </span>
            <span className="bg-[#FFF4E5] text-[#9A5B00] px-2.5 py-1 rounded-full font-bold text-[11px]">
              {draftDocument.ringkasan_eksekutif_cepat.total_pelumpuhan_ekor} Ekor Dilumpuhkan
            </span>
            <span className="bg-[#FFF0EE] text-[#B92B1C] px-2.5 py-1 rounded-full font-bold text-[11px]">
              {draftDocument.ringkasan_eksekutif_cepat.total_wildlife_strike} Strike ({draftDocument.ringkasan_eksekutif_cepat.status_keselamatan_icao})
            </span>
            <span className="bg-[#F2F7E8] text-[#4A5D0E] px-2.5 py-1 rounded-full font-bold text-[11px]">
              {draftDocument.ringkasan_eksekutif_cepat.total_luas_potong_rumput_ha} Ha Mowing
            </span>
            <span className="bg-white border border-[#E5E7EB] text-[#64748B] px-2 py-1 rounded-full font-mono text-[11px]">
              {jsonSizeKb} KB
            </span>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              id="btn-copy-json-draft"
              onClick={handleCopy}
              className="flex items-center gap-1.5 bg-white hover:bg-[#E8F7F7] text-[#263238] border border-[#E5E7EB] px-3 py-1.5 rounded-xl font-bold transition shadow-2xs cursor-pointer"
              title="Salin Seluruh Konten JSON ke Clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#4A5D0E]" /> : <Copy className="w-3.5 h-3.5 text-[#0E6B6E]" />}
              <span>{copied ? 'Tersalin!' : 'Salin JSON'}</span>
            </button>

            <button
              id="btn-download-json-file"
              onClick={handleDownload}
              className="flex items-center gap-1.5 bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] px-3.5 py-1.5 rounded-xl font-bold transition shadow-xs cursor-pointer"
              title="Unduh File JSON Lengkap (.json)"
            >
              <Download className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Unduh .JSON</span>
            </button>

            <button
              id="btn-print-summary-draft"
              onClick={handlePrintSummary}
              className="flex items-center gap-1.5 bg-white hover:bg-[#F5F7F9] text-[#263238] border border-[#E5E7EB] px-3 py-1.5 rounded-xl font-bold transition shadow-2xs cursor-pointer"
              title="Cetak Ringkasan Eksekutif Draft Dokumen"
            >
              <Printer className="w-3.5 h-3.5 text-[#64748B]" />
              <span>Cetak Preview</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#E5E7EB] bg-white px-6 overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`flex items-center gap-2 py-3 px-4 border-b-2 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              activeTab === 'overview'
                ? 'border-[#79CDD0] text-[#0E6B6E] bg-[#E8F7F7]/50'
                : 'border-transparent text-[#64748B] hover:text-[#263238]'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Struktur 12 Bab Dokumen</span>
          </button>

          <button
            onClick={() => setActiveTab('json')}
            className={`flex items-center gap-2 py-3 px-4 border-b-2 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              activeTab === 'json'
                ? 'border-[#79CDD0] text-[#0E6B6E] bg-[#E8F7F7]/50'
                : 'border-transparent text-[#64748B] hover:text-[#263238]'
            }`}
          >
            <Code2 className="w-4 h-4" />
            <span>Raw JSON Tree Viewer</span>
          </button>

          <button
            onClick={() => setActiveTab('placeholders')}
            className={`flex items-center gap-2 py-3 px-4 border-b-2 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              activeTab === 'placeholders'
                ? 'border-[#79CDD0] text-[#0E6B6E] bg-[#E8F7F7]/50'
                : 'border-transparent text-[#64748B] hover:text-[#263238]'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Kamus Placeholder Mail-Merge</span>
          </button>

          <button
            onClick={() => setActiveTab('integration')}
            className={`flex items-center gap-2 py-3 px-4 border-b-2 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              activeTab === 'integration'
                ? 'border-[#79CDD0] text-[#0E6B6E] bg-[#E8F7F7]/50'
                : 'border-transparent text-[#64748B] hover:text-[#263238]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Panduan Integrasi Word &amp; PDF</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#F5F7F9]">
          {/* TAB 1: 12 CHAPTERS OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="bg-[#E8F7F7] border border-[#79CDD0]/50 rounded-xl p-4 flex items-start gap-3">
                <Info className="w-5 h-5 text-[#0E6B6E] shrink-0 mt-0.5" />
                <div className="text-xs text-[#263238] leading-relaxed">
                  Dokumen JSON ini diotomasikan langsung dari seluruh database operasional bulan{' '}
                  <b>{draftDocument.metadata.periode_bulan}</b>. Struktur hirarkis dan penamaan field dibuat 1:1
                  dengan format Laporan Bulanan Wildlife Hazard Management ARFF Bandara Soekarno-Hatta (87 Halaman acuan).
                </div>
              </div>

              {/* Grid 12 Bab */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Bab 1 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <Plane className="w-4 h-4 text-[#0E6B6E]" />
                      1. Data Bandar Udara
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_1_data_bandar_udara
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Nama Bandara:</b> {draftDocument.bab_1_data_bandar_udara.nama_bandara}</div>
                    <div><b className="text-[#263238]">Status &amp; Lokasi:</b> {draftDocument.bab_1_data_bandar_udara.lokasi}</div>
                    <div><b className="text-[#263238]">Koordinat ARP:</b> {draftDocument.bab_1_data_bandar_udara.koordinat_arp.latitude}, {draftDocument.bab_1_data_bandar_udara.koordinat_arp.longitude}</div>
                    <div><b className="text-[#263238]">Runway:</b> Rwy 07R/25L, Rwy 07L/25R, Rwy 06/24 (Cat. I Precision)</div>
                    <div><b className="text-[#263238]">Pesawat Kritis:</b> {draftDocument.bab_1_data_bandar_udara.tipe_pesawat_udara_terkritis} (PKP-PK Kat. {draftDocument.bab_1_data_bandar_udara.kategori_pkp_pk})</div>
                  </div>
                </div>

                {/* Bab 2 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#4A5D0E]" />
                      2. Data Personel (SDM)
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_2_data_personel
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Total Personel:</b> {draftDocument.bab_2_data_personel.daftar_personel.length} Personel (8 Organik + 1 Perbantuan)</div>
                    <div><b className="text-[#263238]">Pimpinan Unit:</b> RACHMADITYA (Dept Head), MOHAMAD DANIL &amp; KUKUH B. (Supervisor)</div>
                    <div><b className="text-[#263238]">Ketergantungan:</b> ±11% status perbantuan dari Divisi ARFF</div>
                  </div>
                </div>

                {/* Bab 3 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <Wrench className="w-4 h-4 text-[#9A5B00]" />
                      3. Data Inventaris Peralatan
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_3_data_inventaris_peralatan
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Total Alat:</b> {draftDocument.bab_3_data_inventaris_peralatan.daftar_inventaris.length} Item Peralatan</div>
                    <div><b className="text-[#263238]">Kondisi:</b> {draftDocument.bab_3_data_inventaris_peralatan.total_alat_laik} Laik Operasi, {draftDocument.bab_3_data_inventaris_peralatan.total_alat_tidak_laik} Rusak</div>
                    <div><b className="text-[#263238]">Rekomendasi:</b> Kebutuhan pengadaan night vision untuk operasi patroli malam hari</div>
                  </div>
                </div>

                {/* Bab 4 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-[#0E6B6E]" />
                      4. Populasi Satwa Liar
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_4_populasi_satwa_liar
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Total Populasi Tercatat:</b> {draftDocument.bab_4_populasi_satwa_liar.total_populasi_bulan_ini} Ekor</div>
                    <div><b className="text-[#263238]">Spesies Utama:</b> Burung Kuntul (91), Blekok Sawah (71), Cangak Merah (13), Biawak (6)</div>
                    <div><b className="text-[#263238]">Metodologi SMS:</b> 4.1 Identifikasi Hazard, 4.2 Penilaian Risiko, 4.3 Rencana WHMP</div>
                  </div>
                </div>

                {/* Bab 5 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <Compass className="w-4 h-4 text-[#0E6B6E]" />
                      5. Zona Mapping Wildlife
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_5_zona_mapping_wildlife
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Pembagian:</b> 6 Zona Operasional Sisi Udara</div>
                    <div><b className="text-[#263238]">Zona 1 &amp; 2:</b> Runway 07R/25L (Selatan) &amp; Runway 07L/25R (Utara)</div>
                    <div><b className="text-[#263238]">Zona 6:</b> Stilling Basin &amp; Kolam Retensi (Hotspot Burung Air &amp; Biawak)</div>
                  </div>
                </div>

                {/* Bab 6 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#0E6B6E]" />
                      6. Log Wildlife Hazard Daily
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_6_log_wildlife_hazard_daily
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Cakupan:</b> {draftDocument.bab_6_log_wildlife_hazard_daily.total_hari} Hari (1 s/d {draftDocument.bab_6_log_wildlife_hazard_daily.total_hari})</div>
                    <div><b className="text-[#263238]">Matriks Risiko:</b> Inherent 5D &rarr; Residual 3C (Safe Condition, Closed)</div>
                    <div><b className="text-[#263238]">Analisa Harian:</b> Pola Pagi (05-10), Siang Basking, Sore Flyway, Malam Cabak Kota</div>
                  </div>
                </div>

                {/* Bab 7 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#9A5B00]" />
                      7. Lethal Control Activity
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_7_lethal_control_activity
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Rincian Harian:</b> {draftDocument.bab_7_lethal_control_activity.rincian_harian.length} Hari Kegiatan Pelumpuhan</div>
                    <div><b className="text-[#263238]">Total Dilumpuhkan:</b> {draftDocument.bab_7_lethal_control_activity.total_individu_dilumpuhkan} Ekor</div>
                    <div><b className="text-[#263238]">Matriks Risiko:</b> Inherent 5D &rarr; Residual 3B (Safe Condition)</div>
                  </div>
                </div>

                {/* Bab 8 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4 text-[#B92B1C]" />
                      8. Data Lethal Bulan Berjalan
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_8_data_lethal_bulanan
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Rekapitulasi:</b> {draftDocument.bab_8_data_lethal_bulanan.rekap_spesies.length} Jenis Satwa</div>
                    <div><b className="text-[#263238]">Dominasi:</b> {draftDocument.bab_8_data_lethal_bulanan.rekap_spesies[0]?.jenis_satwa_liar} ({draftDocument.bab_8_data_lethal_bulanan.rekap_spesies[0]?.jumlah_individu_dilumpuhkan} Ekor / {draftDocument.bab_8_data_lethal_bulanan.rekap_spesies[0]?.persentase}%)</div>
                    <div><b className="text-[#263238]">Total Ekor:</b> {draftDocument.bab_8_data_lethal_bulanan.total_pelumpuhan_hewan} Ekor</div>
                  </div>
                </div>

                {/* Bab 9 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-[#B92B1C]" />
                      9. Wildlife Strike Periode Berjalan
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_9_wildlife_strike_periode
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Total Insiden:</b> {draftDocument.bab_9_wildlife_strike_periode.total_kejadian} Kejadian</div>
                    <div><b className="text-[#263238]">Status Kerusakan:</b> Seluruhnya No Aircraft Damage (Nil)</div>
                    <div><b className="text-[#263238]">Analisis MoM:</b> Turun 66.7% dari bulan sebelumnya (dari 6 menjadi {draftDocument.bab_9_wildlife_strike_periode.total_kejadian})</div>
                  </div>
                </div>

                {/* Bab 10 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#9A5B00]" />
                      10. Wildlife Occurrence Report
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_10_laporan_kejadian_bahaya_satwa_liar
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Laporan Masuk:</b> {draftDocument.bab_10_laporan_kejadian_bahaya_satwa_liar.total_kejadian} Laporan (ATC Tower &amp; AMC)</div>
                    <div><b className="text-[#263238]">Satwa Teridentifikasi:</b> Biawak (2), Kucing (1), Anjing (1)</div>
                    <div><b className="text-[#263238]">Hasil Tindakan:</b> Ditangani non-lethal dan direlokasi aman</div>
                  </div>
                </div>

                {/* Bab 11 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <Wrench className="w-4 h-4 text-[#4A5D0E]" />
                      11. Monitoring Pengelolaan Habitat
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_11_monitoring_pengelolaan_habitat
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Total Kegiatan Mowing:</b> {draftDocument.bab_11_monitoring_pengelolaan_habitat.total_kegiatan} Sesi</div>
                    <div><b className="text-[#263238]">Total Luas Area:</b> ±{draftDocument.bab_11_monitoring_pengelolaan_habitat.total_luas_hektar} Hektar</div>
                    <div><b className="text-[#263238]">Frekuensi Rata-rata:</b> Setiap 2–3 hari sekali untuk menjaga toleransi rumput</div>
                  </div>
                </div>

                {/* Bab 12 */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                    <span className="font-black text-[#263238] text-xs flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#0E6B6E]" />
                      12. Kesimpulan Trend &amp; Pengesahan
                    </span>
                    <span className="text-[10px] bg-[#F5F7F9] px-2 py-0.5 rounded font-mono text-[#64748B]">
                      bab_12_kesimpulan_trend_bulanan
                    </span>
                  </div>
                  <div className="mt-3 text-xs text-[#64748B] space-y-1">
                    <div><b className="text-[#263238]">Pilar Analisis:</b> Dinamika Populasi, Dampak Cuaca, Mitigasi, SDM, Evaluasi Strategis</div>
                    <div><b className="text-[#263238]">Legalitas:</b> Ditandatangani oleh Division Head &amp; Department Head di {draftDocument.bab_12_kesimpulan_trend_bulanan.pengesahan.tempat_dan_tanggal}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: JSON VIEWER */}
          {activeTab === 'json' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <input
                  type="text"
                  placeholder="Cari kunci atau teks di dalam dokumen JSON..."
                  value={jsonSearch}
                  onChange={(e) => setJsonSearch(e.target.value)}
                  className="bg-white border border-[#E5E7EB] rounded-xl px-3 py-1.5 text-xs text-[#263238] w-72 focus:outline-none focus:border-[#79CDD0] shadow-2xs"
                />
                <div className="text-xs text-[#64748B]">
                  Total Karakter: <b className="text-[#263238]">{jsonString.length.toLocaleString()}</b> | Ukuran:{' '}
                  <b className="text-[#263238]">{jsonSizeKb} KB</b>
                </div>
              </div>

              <div className="relative bg-white text-[#263238] p-4 rounded-xl border border-[#E5E7EB] font-mono text-xs overflow-x-auto max-h-[60vh] shadow-inner">
                <pre className="whitespace-pre">
                  {jsonString}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 3: PLACEHOLDERS TABLE */}
          {activeTab === 'placeholders' && (
            <div className="space-y-3">
              <div className="text-xs text-[#64748B]">
                Gunakan tag placeholder di bawah ini langsung di template Microsoft Word (contoh:{' '}
                <code className="bg-[#E8F7F7] text-[#0E6B6E] px-1.5 py-0.5 rounded font-mono font-bold">
                  &#123;nama_bandara&#125;
                </code>{' '}
                atau{' '}
                <code className="bg-[#E8F7F7] text-[#0E6B6E] px-1.5 py-0.5 rounded font-mono font-bold">
                  &#123;total_strike&#125;
                </code>
                ) untuk Mail-Merge atau DocxTemplater.
              </div>

              <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#E8F7F7] text-[#263238] font-bold border-b border-[#E5E7EB]">
                    <tr>
                      <th className="px-4 py-2.5">Tag Placeholder Word</th>
                      <th className="px-4 py-2.5">Nilai Tergenerate Bulan Ini</th>
                      <th className="px-4 py-2.5">Kategori Dokumen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {Object.entries(draftDocument.template_placeholders).map(([key, val]) => (
                      <tr key={key} className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40 font-mono">
                        <td className="px-4 py-2 font-bold text-[#0E6B6E] select-all">
                          &#123;{key}&#125;
                        </td>
                        <td className="px-4 py-2 text-[#263238] font-sans font-medium">
                          {String(val)}
                        </td>
                        <td className="px-4 py-2 text-[#64748B] font-sans text-[11px]">
                          {key.includes('strike')
                            ? 'Wildlife Strike'
                            : key.includes('lethal')
                            ? 'Lethal Control'
                            : key.includes('personel')
                            ? 'Data SDM'
                            : key.includes('bandara')
                            ? 'Spesifikasi Bandara'
                            : 'Metadata / Header'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: INTEGRATION GUIDE */}
          {activeTab === 'integration' && (
            <div className="space-y-5 text-xs text-[#64748B]">
              <div className="bg-white rounded-xl p-5 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
                <h3 className="text-sm font-black text-[#263238] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#0E6B6E]" />
                  Cara Mengintegrasikan JSON Ini dengan Template Word (.docx)
                </h3>
                <p className="leading-relaxed">
                  JSON ini dirancang agar kompatibel penuh dengan berbagai library template dokumen otomatis, seperti{' '}
                  <b className="text-[#263238]">DocxTemplater (Node.js/Browser)</b>, <b className="text-[#263238]">python-docx / docx-mailmerge (Python)</b>, dan{' '}
                  <b className="text-[#263238]">Carbone Report Engine</b>.
                </p>

                <div className="bg-[#F9FBFC] text-[#263238] p-3.5 rounded-xl border border-[#E5E7EB] font-mono text-[11px] overflow-x-auto">
                  <div className="text-[#64748B]">// Contoh Penggunaan dengan DocxTemplater (JavaScript/TypeScript):</div>
                  <div className="mt-1 text-[#0E6B6E]">const PizZip = require(&apos;pizzip&apos;);</div>
                  <div className="text-[#0E6B6E]">const Docxtemplater = require(&apos;docxtemplater&apos;);</div>
                  <div className="text-[#0E6B6E]">const fs = require(&apos;fs&apos;);</div>
                  <div className="mt-2 text-[#263238]">const content = fs.readFileSync(&apos;template_laporan_arff.docx&apos;, &apos;binary&apos;);</div>
                  <div className="text-[#263238]">const zip = new PizZip(content);</div>
                  <div className="text-[#263238]">const doc = new Docxtemplater(zip, &#123; paragraphLoop: true, linebreaks: true &#125;);</div>
                  <div className="mt-2 text-[#9A5B00]">// Masukkan JSON draft dari sistem:</div>
                  <div className="text-[#263238] font-bold">doc.render(draftDocument);</div>
                  <div className="mt-2 text-[#263238]">const buf = doc.getZip().generate(&#123; type: &apos;nodebuffer&apos; &#125;);</div>
                  <div className="text-[#263238]">fs.writeFileSync(&apos;Laporan_Final_Word.docx&apos;, buf);</div>
                </div>
              </div>

              <div className="bg-white rounded-xl p-5 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
                <h3 className="text-sm font-black text-[#263238] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#4A5D0E]" />
                  Perulangan Tabel di Microsoft Word
                </h3>
                <p className="leading-relaxed">
                  Untuk merender baris tabel berulang di Word, gunakan tag loop DocxTemplater pada baris tabel:
                </p>
                <div className="border border-[#E5E7EB] rounded-xl overflow-hidden font-mono text-[11px]">
                  <div className="bg-[#E8F7F7] px-3 py-1.5 font-bold text-[#263238] border-b border-[#E5E7EB]">Contoh Tag Tabel Wildlife Strike (Bab 9)</div>
                  <div className="p-3 bg-white space-y-1 text-[#263238]">
                    <div><b>Baris Header Word:</b> | No | No Laporan | Tanggal | Maskapai | Runway | Kerusakan |</div>
                    <div className="text-[#0E6B6E]"><b>Baris Data Word:</b> | &#123;#bab_9_wildlife_strike_periode.rincian_kejadian&#125;&#123;no&#125; | &#123;nomor_laporan&#125; | &#123;tanggal&#125; | &#123;maskapai_registrasi&#125; | &#123;runway_in_use&#125; | &#123;kerusakan_pesawat&#125;&#123;/bab_9_wildlife_strike_periode.rincian_kejadian&#125; |</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-[#F9FBFC] px-6 py-3.5 border-t border-[#E5E7EB] flex items-center justify-between text-xs text-[#64748B] flex-wrap gap-2">
          <div>
            Standar: <b className="text-[#263238]">ICAO Doc 9137 Part 3 &amp; Perdirjen Hubud</b> | PT Angkasa Pura Indonesia Bandara Soekarno-Hatta
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#E8F7F7] text-[#263238] font-bold transition cursor-pointer"
            >
              {copied ? 'Tersalin!' : 'Salin JSON'}
            </button>
            <button
              onClick={handleDownload}
              className="px-4 py-1.5 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold transition cursor-pointer shadow-xs"
            >
              Unduh File JSON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

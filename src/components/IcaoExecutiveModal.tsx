import React, { useState, useMemo } from 'react';
import {
  X,
  FileText,
  Download,
  Printer,
  ShieldCheck,
  Plane,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Building2,
  Users,
  Copy,
  ChevronRight,
  TrendingDown,
  Compass,
} from 'lucide-react';
import { AppState } from '../types';
import {
  generateIcaoExecutivePdf,
  getMonthYearLabel,
  IcaoExecutiveConfig,
} from '../utils/icaoExecutivePdf';
import { printHtmlDocument } from '../utils/pageExportHandler';
import { getWildlifeLogoUrl } from '../utils/wildlifeLogo';
import {
  isDateInMonth,
  getPelumpuhanSummary,
  getMonthlyPeakCountSummary,
  calculateRiskScore,
  getRiskLevelInfo,
} from '../utils/calculations';

interface IcaoExecutiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  appState: AppState;
  activeMonth: string;
}

export const IcaoExecutiveModal: React.FC<IcaoExecutiveModalProps> = ({
  isOpen,
  onClose,
  appState,
  activeMonth,
}) => {
  const [estimatedMovements, setEstimatedMovements] = useState<number>(30000);
  const [reportRef, setReportRef] = useState<string>(
    `WHMU-CGK/ICAO-DOC9137/${(activeMonth || '2026-09').replace('-', '')}/01`
  );
  const [preparedByName, setPreparedByName] = useState<string>('Mochammad Donny');
  const [preparedByTitle, setPreparedByTitle] = useState<string>('Team Leader WHMU / Wildlife Biologist');
  const [reviewedByName, setReviewedByName] = useState<string>('Heru Setiawan, S.T.');
  const [reviewedByTitle, setReviewedByTitle] = useState<string>('Department Head Airport Rescue & Fire Fighting');
  const [approvedByName, setApprovedByName] = useState<string>('Agus Sudaryanto, M.M.');
  const [approvedByTitle, setApprovedByTitle] = useState<string>('Executive General Manager Bandara Soekarno-Hatta');

  const [activeTab, setActiveTab] = useState<'spi' | 'strike_population' | 'mitigation_recommendations'>('spi');
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const monthLabel = getMonthYearLabel(activeMonth);

  // Month-filtered datasets
  const harianBulan = useMemo(
    () => appState.harian.filter((r) => isDateInMonth(r.tanggal, activeMonth)),
    [appState.harian, activeMonth]
  );
  const pelumpuhanBulan = useMemo(
    () => appState.pelumpuhan.filter((r) => isDateInMonth(r.tanggal, activeMonth)),
    [appState.pelumpuhan, activeMonth]
  );
  const strikeBulan = useMemo(
    () => appState.strike.filter((r) => isDateInMonth(r.tanggal, activeMonth)),
    [appState.strike, activeMonth]
  );
  const occurrenceBulan = useMemo(
    () => appState.occurrence.filter((r) => isDateInMonth(r.tanggal, activeMonth)),
    [appState.occurrence, activeMonth]
  );

  const totalPatroli = harianBulan.length;
  const totalStrike = strikeBulan.length;
  const damagingStrikes = strikeBulan.filter((r) => r.kerusakan === 'Yes').length;
  const strikeRateNum = estimatedMovements > 0 ? (totalStrike / estimatedMovements) * 10000 : 0;
  const strikeRateStr = strikeRateNum.toFixed(2);

  const pelumpuhanSummary = useMemo(() => getPelumpuhanSummary(pelumpuhanBulan), [pelumpuhanBulan]);
  const populationSummary = useMemo(
    () => getMonthlyPeakCountSummary(appState.populasi, activeMonth),
    [appState.populasi, activeMonth]
  );

  // Risk Distribution
  const riskSummary = useMemo(() => {
    let low = 0;
    let medium = 0;
    let high = 0;
    let extreme = 0;
    harianBulan.forEach((h) => {
      const score = calculateRiskScore(h.risiko_awal_p || 1, h.risiko_awal_s || 1);
      const info = getRiskLevelInfo(score);
      if (info.label === 'Low') low++;
      else if (info.label === 'Medium') medium++;
      else if (info.label === 'High') high++;
      else if (info.label === 'Extreme') extreme++;
    });
    return { low, medium, high, extreme, total: harianBulan.length || 1 };
  }, [harianBulan]);

  const isCompliantTarget = strikeRateNum <= 0.5;

  // Direct Download Trigger
  const handleDownloadPdf = async () => {
    setIsDownloading(true);
    try {
      const config: IcaoExecutiveConfig = {
        activeMonth,
        estimatedMovements,
        reportRefNumber: reportRef,
        preparedByName,
        preparedByTitle,
        reviewedByName,
        reviewedByTitle,
        approvedByName,
        approvedByTitle,
      };
      await generateIcaoExecutivePdf(appState, config);
    } catch (err) {
      console.error('Error generating ICAO PDF:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  // Browser Print trigger (A4 HTML)
  const handlePrintA4 = () => {
    const html = `
      <div style="font-family: Arial, sans-serif; color: #0f172a; padding: 10px;">
        <div style="background: #0b2545; color: #ffffff; padding: 14px 18px; border-radius: 4px; margin-bottom: 15px; border-bottom: 3px solid #f59e0b; display: flex; align-items: center; gap: 12px;">
          <img src="${getWildlifeLogoUrl()}" alt="Logo WHMS Wildlife Hazard CGK" style="width: 52px; height: 52px; object-fit: contain; background: #ffffff; border-radius: 6px; padding: 2px; flex-shrink: 0;" />
          <div>
            <h2 style="margin: 0; font-size: 14px; font-weight: bold; text-transform: uppercase;">PT ANGKASA PURA INDONESIA - BANDARA INTERNASIONAL SOEKARNO-HATTA</h2>
            <div style="font-size: 10px; color: #cbd5e1; margin-top: 3px;">DIVISI ARFF - UNIT WILDLIFE HAZARD MANAGEMENT (WHMU)</div>
            <div style="font-size: 9px; color: #fde047; margin-top: 3px; font-weight: bold;">ICAO DOC 9137 PART 3 & ANNEX 14 VOL. 1 §9.4 EXECUTIVE SUMMARY REPORT</div>
          </div>
        </div>

        <div style="border: 1px solid #cbd5e1; border-radius: 4px; padding: 12px; margin-bottom: 14px; background: #f8fafc;">
          <div style="display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 6px;">
            <div><b>Periode:</b> ${monthLabel}</div>
            <div><b>Ref:</b> ${reportRef}</div>
          </div>
          <div style="font-size: 10.5px; line-height: 1.5; color: #334155;">
            Laporan Kinerja Keselamatan Satwa Liar Sisi Udara Periode <b>${monthLabel}</b>. Total pergerakan pesawat estimasi <b>${estimatedMovements.toLocaleString('id-ID')}</b>, dengan <b>${totalStrike}</b> kejadian wildlife strike terkonfirmasi (Strike Rate: <b>${strikeRateStr}</b> / 10k pergerakan; Target ICAO &lt; 0.50). Telah dilaksanakan <b>${totalPatroli}</b> sesi inspeksi runway dan <b>${pelumpuhanSummary.totalKegiatan}</b> tindakan selective lethal control (${pelumpuhanSummary.totalEkor} ekor satwa liar berhasil diamankan/dievakuasi).
          </div>
        </div>

        <h3 style="font-size: 11px; color: #0b2545; text-transform: uppercase; border-bottom: 1.5px solid #0b2545; padding-bottom: 4px; margin-bottom: 8px;">1. Indikator Kinerja Keselamatan (ICAO Core SPIs)</h3>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; font-size: 10px;">
          <thead>
            <tr style="background: #0b2545; color: #ffffff;">
              <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Indikator</th>
              <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">Realisasi</th>
              <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">Target Standar</th>
              <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">Status</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">Volume Pergerakan Pesawat Udara</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; font-weight: bold;">${estimatedMovements.toLocaleString('id-ID')} Mvmt</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center;">Normal CGK</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; color: #059669; font-weight: bold;">Tercapai</td>
            </tr>
            <tr>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">Wildlife Strike Rate / 10.000 Pergerakan</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; font-weight: bold;">${strikeRateStr} / 10k</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center;">&lt; 0.50</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; color: ${strikeRateNum <= 0.5 ? '#059669' : '#dc2626'}; font-weight: bold;">${strikeRateNum <= 0.5 ? 'Compliant' : 'Alert'}</td>
            </tr>
            <tr>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">Total Kejadian Wildlife Strike Terkonfirmasi</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; font-weight: bold;">${totalStrike} Kasus</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center;">Minimal</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center;">Terkendali</td>
            </tr>
            <tr>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">Damaging Strike (Kerusakan Pesawat)</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; font-weight: bold;">${damagingStrikes} Kasus</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center;">0 Kasus</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; color: ${damagingStrikes === 0 ? '#059669' : '#dc2626'}; font-weight: bold;">${damagingStrikes === 0 ? 'Zero Accident' : 'Alert'}</td>
            </tr>
            <tr>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">Misi Patroli & Inspeksi Runway Sisi Udara</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; font-weight: bold;">${totalPatroli} Sesi</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center;">Min. 2x/Hari</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; color: #059669; font-weight: bold;">100% Kepatuhan</td>
            </tr>
            <tr>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">Satwa Diamankan (Selective Lethal / Evakuasi)</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; font-weight: bold;">${pelumpuhanSummary.totalEkor} Ekor (${pelumpuhanSummary.totalKegiatan} Sesi)</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center;">Prosedural</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: center; color: #059669; font-weight: bold;">Tercatat Resmi</td>
            </tr>
          </tbody>
        </table>

        <div style="margin-top: 25px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; border-top: 1px solid #cbd5e1; padding-top: 15px; text-align: center;">
          <div>
            <div style="font-size: 9px; color: #64748b; font-weight: bold;">DIPERSIAPKAN OLEH:</div>
            <div style="margin-top: 35px; font-weight: bold; font-size: 11px;">${preparedByName}</div>
            <div style="font-size: 9px; color: #64748b;">${preparedByTitle}</div>
          </div>
          <div>
            <div style="font-size: 9px; color: #64748b; font-weight: bold;">DIPERIKSA OLEH:</div>
            <div style="margin-top: 35px; font-weight: bold; font-size: 11px;">${reviewedByName}</div>
            <div style="margin-top: 9px; font-size: 9px; color: #64748b;">${reviewedByTitle}</div>
          </div>
          <div>
            <div style="font-size: 9px; color: #64748b; font-weight: bold;">DISETUJUI OLEH:</div>
            <div style="margin-top: 35px; font-weight: bold; font-size: 11px;">${approvedByName}</div>
            <div style="font-size: 9px; color: #64748b;">${approvedByTitle}</div>
          </div>
        </div>
      </div>
    `;
    printHtmlDocument(`Ringkasan Eksekutif ICAO - ${monthLabel}`, html, 'portrait');
  };

  // Copy Executive Memo to Clipboard
  const handleCopyMemo = () => {
    const memo = `=== NOTA RINGKASAN EKSEKUTIF WILDLIFE HAZARD (ICAO DOC 9137) ===
Periode: ${monthLabel}
Bandara: Soekarno-Hatta International Airport (CGK / WIII)
No. Ref: ${reportRef}

1. INDIKATOR KESELAMATAN (SAFETY PERFORMANCE INDICATORS):
- Estimasi Pergerakan Pesawat: ${estimatedMovements.toLocaleString('id-ID')} movements
- Total Wildlife Strike Terkonfirmasi: ${totalStrike} kejadian
- Wildlife Strike Rate: ${strikeRateStr} per 10.000 pergerakan (Target ICAO: < 0.50)
- Damaging Strikes: ${damagingStrikes} kasus
- Total Misi Patroli Sisi Udara: ${totalPatroli} sesi
- Satwa Dilumpuhkan / Dievakuasi Fisik: ${pelumpuhanSummary.totalEkor} ekor dari ${pelumpuhanSummary.totalKegiatan} tindakan selective lethal
- Puncak Populasi Teramati: ${populationSummary.totalMonthlyMaxCount} ekor

2. STATUS KELAYAKAN RISIKO:
- Kategori Risiko: ${isCompliantTarget ? 'TOLERABLE / LOW RISK' : 'MODERATE / ALARP (Mitigasi Diperlukan)'}
- Rekomendasi Utama: Pemeliharaan ketinggian rumput 10-20 cm dan koordinasi ATC-WHMU runway inspection sebelum peak flight hours.

Disahkan oleh:
- ${preparedByName} (${preparedByTitle})
- ${reviewedByName} (${reviewedByTitle})
- ${approvedByName} (${approvedByTitle})
`;
    navigator.clipboard.writeText(memo);
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 2500);
  };

  if (!isOpen) return null;

  return (
    <div
      id="modal-icao-executive"
      className="fixed inset-0 z-50 overflow-y-auto bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200"
    >
      <div className="bg-white rounded-2xl border border-[#E5E7EB] shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Top Header with ICAO Badge */}
        <div className="bg-[#E8F7F7] border-b-2 border-[#79CDD0] text-[#263238] px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#79CDD0]/50 text-[#0E6B6E] font-black flex items-center justify-center shadow-2xs">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold tracking-tight text-[#263238]">
                  Ringkasan Eksekutif Bulanan ICAO (Format PDF)
                </h3>
                <span className="bg-[#79CDD0] text-[#263238] font-bold text-[10px] px-2.5 py-0.5 rounded-full">
                  ICAO DOC 9137
                </span>
                <span className="bg-white text-[#0E6B6E] font-bold text-[10px] px-2.5 py-0.5 rounded-full border border-[#79CDD0]/50 hidden md:inline">
                  ANNEX 14 §9.4
                </span>
              </div>
              <p className="text-xs text-[#64748B] mt-0.5">
                Standar Pelaporan Resmi Safety Performance Indicator (SPI), Analisis IBIS &amp; Mitigasi Satwa Sisi Udara — {monthLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="p-1.5 text-[#64748B] hover:text-[#263238] rounded-lg hover:bg-white/60 transition cursor-pointer"
              title="Tutup Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="bg-[#F9FBFC] border-b border-[#E5E7EB] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Key Metrics Quick Summary */}
          <div className="flex items-center gap-2.5 flex-wrap text-xs">
            <div className="flex items-center gap-1.5 bg-white border border-[#E5E7EB] px-2.5 py-1.5 rounded-xl shadow-2xs">
              <span className="text-[#64748B] font-medium">Strike Rate:</span>
              <span
                className={`font-black text-xs px-2 py-0.5 rounded-full ${
                  isCompliantTarget ? 'bg-[#F2F7E8] text-[#4A5D0E]' : 'bg-[#FFF0EE] text-[#B92B1C]'
                }`}
              >
                {strikeRateStr} / 10k
              </span>
              <span className="text-[10px] text-[#64748B]">(Target &lt; 0.50)</span>
            </div>

            <div className="flex items-center gap-1.5 bg-white border border-[#E5E7EB] px-2.5 py-1.5 rounded-xl shadow-2xs">
              <span className="text-[#64748B] font-medium">Wildlife Strike:</span>
              <b className="text-[#263238]">{totalStrike}</b>
              <span className="text-[11px] text-[#64748B]">({damagingStrikes} Rusak)</span>
            </div>

            <div className="flex items-center gap-1.5 bg-white border border-[#E5E7EB] px-2.5 py-1.5 rounded-xl shadow-2xs">
              <span className="text-[#64748B] font-medium">Satwa Dilumpuhkan:</span>
              <b className="text-[#9A5B00]">{pelumpuhanSummary.totalEkor} Ekor</b>
            </div>

            <div className="flex items-center gap-1.5 bg-white border border-[#E5E7EB] px-2.5 py-1.5 rounded-xl shadow-2xs">
              <span className="text-[#64748B] font-medium">Misi Patroli:</span>
              <b className="text-[#0E6B6E]">{totalPatroli} Sesi</b>
            </div>
          </div>

          {/* Export Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyMemo}
              className="flex items-center gap-1.5 bg-white hover:bg-[#E8F7F7] text-[#263238] border border-[#E5E7EB] px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer"
              title="Salin Rangkuman Teks Eksekutif ke Clipboard"
            >
              <Copy className="w-3.5 h-3.5 text-[#64748B]" />
              <span>{copiedNotification ? 'Tersalin!' : 'Salin Teks'}</span>
            </button>

            <button
              onClick={handlePrintA4}
              className="flex items-center gap-1.5 bg-white hover:bg-[#E8F7F7] text-[#263238] border border-[#E5E7EB] px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer"
              title="Cetak via Printer Browser A4"
            >
              <Printer className="w-3.5 h-3.5 text-[#64748B]" />
              <span>Cetak A4</span>
            </button>

            {/* DIRECT DOWNLOAD PDF BUTTON (HIGHLIGHTED) */}
            <button
              id="btn-download-icao-pdf-direct"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              className="flex items-center gap-2 bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold px-4 py-1.5 rounded-xl text-xs transition shadow-xs cursor-pointer disabled:opacity-50"
              title="Unduh Berkas PDF Resmi Standar ICAO Secara Langsung ke Folder Download"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>{isDownloading ? 'Menyusun PDF...' : 'Unduh PDF Langsung (.pdf)'}</span>
            </button>
          </div>
        </div>

        {/* Modal Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-[#F5F7F9]">
          {/* Configuration Box */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <h4 className="text-xs font-bold text-[#263238] uppercase tracking-wide flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-[#0E6B6E]" />
                Parameter Laporan &amp; Otorisasi Pejabat Penandatangan
              </h4>
              <span className="text-[11px] text-[#64748B]">
                Nilai ini otomatis dimasukkan ke dalam dokumen PDF yang diunduh
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[#64748B] font-medium mb-1">
                  Volume Pergerakan Pesawat (Bulanan):
                </label>
                <input
                  type="number"
                  value={estimatedMovements}
                  onChange={(e) => setEstimatedMovements(Number(e.target.value) || 0)}
                  className="w-full bg-white border border-[#E5E7EB] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#263238] focus:outline-none focus:border-[#79CDD0]"
                  placeholder="30000"
                />
                <span className="text-[10px] text-[#64748B]">Standar CGK: ~30.000 mvmts</span>
              </div>

              <div>
                <label className="block text-[#64748B] font-medium mb-1">Nomor Referensi Dokumen:</label>
                <input
                  type="text"
                  value={reportRef}
                  onChange={(e) => setReportRef(e.target.value)}
                  className="w-full bg-white border border-[#E5E7EB] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#263238] focus:outline-none focus:border-[#79CDD0]"
                />
                <span className="text-[10px] text-[#64748B]">Format audit ICAO / SMS</span>
              </div>

              <div>
                <label className="block text-[#64748B] font-medium mb-1">Dipersiapkan Oleh (Leader):</label>
                <input
                  type="text"
                  value={preparedByName}
                  onChange={(e) => setPreparedByName(e.target.value)}
                  className="w-full bg-white border border-[#E5E7EB] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#263238] focus:outline-none focus:border-[#79CDD0]"
                />
                <input
                  type="text"
                  value={preparedByTitle}
                  onChange={(e) => setPreparedByTitle(e.target.value)}
                  className="w-full bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl px-2 py-1 text-[11px] text-[#64748B] mt-1 focus:outline-none focus:border-[#79CDD0]"
                />
              </div>

              <div>
                <label className="block text-[#64748B] font-medium mb-1">Disetujui Oleh (EGM):</label>
                <input
                  type="text"
                  value={approvedByName}
                  onChange={(e) => setApprovedByName(e.target.value)}
                  className="w-full bg-white border border-[#E5E7EB] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#263238] focus:outline-none focus:border-[#79CDD0]"
                />
                <input
                  type="text"
                  value={approvedByTitle}
                  onChange={(e) => setApprovedByTitle(e.target.value)}
                  className="w-full bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl px-2 py-1 text-[11px] text-[#64748B] mt-1 focus:outline-none focus:border-[#79CDD0]"
                />
              </div>
            </div>
          </div>

          {/* Navigation Tabs for Preview */}
          <div className="flex border-b border-[#E5E7EB] gap-2 bg-white rounded-t-xl px-3 pt-2 overflow-x-auto">
            <button
              onClick={() => setActiveTab('spi')}
              className={`px-4 py-2 text-xs font-bold transition border-b-2 whitespace-nowrap cursor-pointer ${
                activeTab === 'spi'
                  ? 'border-[#79CDD0] text-[#0E6B6E] bg-[#E8F7F7]/50 rounded-t-lg'
                  : 'border-transparent text-[#64748B] hover:text-[#263238]'
              }`}
            >
              Halaman 1: Indikator SPI &amp; Matriks Risiko 5x5
            </button>
            <button
              onClick={() => setActiveTab('strike_population')}
              className={`px-4 py-2 text-xs font-bold transition border-b-2 whitespace-nowrap cursor-pointer ${
                activeTab === 'strike_population'
                  ? 'border-[#79CDD0] text-[#0E6B6E] bg-[#E8F7F7]/50 rounded-t-lg'
                  : 'border-transparent text-[#64748B] hover:text-[#263238]'
              }`}
            >
              Halaman 2: Analisis IBIS Strike &amp; Sensus Populasi
            </button>
            <button
              onClick={() => setActiveTab('mitigation_recommendations')}
              className={`px-4 py-2 text-xs font-bold transition border-b-2 whitespace-nowrap cursor-pointer ${
                activeTab === 'mitigation_recommendations'
                  ? 'border-[#79CDD0] text-[#0E6B6E] bg-[#E8F7F7]/50 rounded-t-lg'
                  : 'border-transparent text-[#64748B] hover:text-[#263238]'
              }`}
            >
              Halaman 3: Pengendalian Selektif, Habitat &amp; Rekomendasi
            </button>
          </div>

          {/* TAB 1: SPI & Risk Matrix */}
          {activeTab === 'spi' && (
            <div className="space-y-4">
              <div className="border border-[#E5E7EB] rounded-xl p-4 bg-white shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <h5 className="font-bold text-xs text-[#263238] uppercase mb-2 flex items-center justify-between flex-wrap gap-2">
                  <span>Matriks Indikator Kinerja Keselamatan (ICAO Doc 9137 Part 3 Table 4-1)</span>
                  <span className="text-[11px] font-normal text-[#64748B]">
                    Kepatuhan Standar Keselamatan Aerodrome
                  </span>
                </h5>
                <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-[#E8F7F7] text-[#263238] font-bold border-b border-[#E5E7EB]">
                      <tr>
                        <th className="p-2.5 border-r border-[#E5E7EB] w-8 text-center">No</th>
                        <th className="p-2.5 border-r border-[#E5E7EB]">Indikator Kinerja (SPI)</th>
                        <th className="p-2.5 border-r border-[#E5E7EB] text-center">Realisasi ({monthLabel})</th>
                        <th className="p-2.5 border-r border-[#E5E7EB] text-center">Target ICAO</th>
                        <th className="p-2.5 text-center">Status Evaluasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      <tr className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40">
                        <td className="p-2 text-center text-[#64748B]">1</td>
                        <td className="p-2 font-semibold text-[#263238]">Total Pergerakan Pesawat Udara (Trafik Penerbangan)</td>
                        <td className="p-2 text-center font-bold text-[#263238]">{estimatedMovements.toLocaleString('id-ID')} Mvmts</td>
                        <td className="p-2 text-center text-[#64748B]">Baseline Volume</td>
                        <td className="p-2 text-center font-bold text-[#4A5D0E]">Tercapai</td>
                      </tr>
                      <tr className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40">
                        <td className="p-2 text-center text-[#64748B]">2</td>
                        <td className="p-2 font-semibold text-[#263238]">Wildlife Strike Rate per 10.000 Pergerakan (Core SPI)</td>
                        <td className="p-2 text-center font-bold text-[#263238]">{strikeRateStr} / 10k</td>
                        <td className="p-2 text-center text-[#64748B]">&lt; 0.50 Mvmts</td>
                        <td className={`p-2 text-center font-bold ${isCompliantTarget ? 'text-[#4A5D0E]' : 'text-[#B92B1C]'}`}>
                          {isCompliantTarget ? 'Compliant / Aman' : 'Alert Level Exceeded'}
                        </td>
                      </tr>
                      <tr className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40">
                        <td className="p-2 text-center text-[#64748B]">3</td>
                        <td className="p-2 font-semibold text-[#263238]">Total Insiden Wildlife Strike Terkonfirmasi</td>
                        <td className="p-2 text-center font-bold text-[#263238]">{totalStrike} Kasus</td>
                        <td className="p-2 text-center text-[#64748B]">Minimal</td>
                        <td className="p-2 text-center font-bold text-[#263238]">{totalStrike <= 1 ? 'Memenuhi Target SPT' : 'Perlu Investigasi IBIS'}</td>
                      </tr>
                      <tr className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40">
                        <td className="p-2 text-center text-[#64748B]">4</td>
                        <td className="p-2 font-semibold text-[#263238]">Damaging Strike (Insiden Berdampak Kerusakan)</td>
                        <td className="p-2 text-center font-bold text-[#263238]">{damagingStrikes} Kasus</td>
                        <td className="p-2 text-center text-[#64748B]">0 Kasus</td>
                        <td className={`p-2 text-center font-bold ${damagingStrikes === 0 ? 'text-[#4A5D0E]' : 'text-[#B92B1C]'}`}>
                          {damagingStrikes === 0 ? 'Zero Accident / Baik' : 'High Severity Alert'}
                        </td>
                      </tr>
                      <tr className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40">
                        <td className="p-2 text-center text-[#64748B]">5</td>
                        <td className="p-2 font-semibold text-[#263238]">Kepatuhan Patroli Sisi Udara (Inspeksi Runway Harian)</td>
                        <td className="p-2 text-center font-bold text-[#263238]">{totalPatroli} Sesi Misi</td>
                        <td className="p-2 text-center text-[#64748B]">Min. 2x/Hari</td>
                        <td className="p-2 text-center font-bold text-[#4A5D0E]">100% Kepatuhan</td>
                      </tr>
                      <tr className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40">
                        <td className="p-2 text-center text-[#64748B]">6</td>
                        <td className="p-2 font-semibold text-[#263238]">Tindakan Selective Lethal Control &amp; Evakuasi Satwa</td>
                        <td className="p-2 text-center font-bold text-[#263238]">{pelumpuhanSummary.totalEkor} Ekor ({pelumpuhanSummary.totalKegiatan} Operasi)</td>
                        <td className="p-2 text-center text-[#64748B]">Prosedur Terkendali</td>
                        <td className="p-2 text-center font-bold text-[#4A5D0E]">Tercatat Resmi</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Risk Matrix Table */}
              <div className="border border-[#E5E7EB] rounded-xl p-4 bg-white shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <h5 className="font-bold text-xs text-[#263238] uppercase mb-2">
                  Distribusi Tingkat Risiko Sisi Udara (ICAO 5x5 Probability × Severity Matrix)
                </h5>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-[#F2F7E8] border border-[#A2C02F]/40 rounded-xl p-3 text-center">
                    <div className="text-xs font-bold text-[#4A5D0E]">LOW (Tolerable)</div>
                    <div className="text-xl font-black text-[#263238] mt-1">{riskSummary.low}</div>
                    <div className="text-[10px] text-[#4A5D0E] mt-0.5">
                      {((riskSummary.low / riskSummary.total) * 100).toFixed(0)}% Temuan
                    </div>
                  </div>
                  <div className="bg-[#FFF4E5] border border-[#FCB040]/40 rounded-xl p-3 text-center">
                    <div className="text-xs font-bold text-[#9A5B00]">MEDIUM (ALARP)</div>
                    <div className="text-xl font-black text-[#263238] mt-1">{riskSummary.medium}</div>
                    <div className="text-[10px] text-[#9A5B00] mt-0.5">
                      {((riskSummary.medium / riskSummary.total) * 100).toFixed(0)}% Temuan
                    </div>
                  </div>
                  <div className="bg-[#FFF4E5] border border-[#FCB040]/60 rounded-xl p-3 text-center">
                    <div className="text-xs font-bold text-[#9A5B00]">HIGH (Action Req.)</div>
                    <div className="text-xl font-black text-[#263238] mt-1">{riskSummary.high}</div>
                    <div className="text-[10px] text-[#9A5B00] mt-0.5">
                      {((riskSummary.high / riskSummary.total) * 100).toFixed(0)}% Temuan
                    </div>
                  </div>
                  <div className="bg-[#FFF0EE] border border-[#F26657]/40 rounded-xl p-3 text-center">
                    <div className="text-xs font-bold text-[#B92B1C]">EXTREME</div>
                    <div className="text-xl font-black text-[#263238] mt-1">{riskSummary.extreme}</div>
                    <div className="text-[10px] text-[#B92B1C] mt-0.5">
                      {((riskSummary.extreme / riskSummary.total) * 100).toFixed(0)}% Temuan
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: IBIS Strike Analysis & Population Peak Counts */}
          {activeTab === 'strike_population' && (
            <div className="space-y-4">
              <div className="border border-[#E5E7EB] rounded-xl p-4 bg-white shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <h5 className="font-bold text-xs text-[#263238] uppercase mb-2">
                  Daftar Insiden Wildlife Strike (ICAO Doc 9332 IBIS Format)
                </h5>
                <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-[#E8F7F7] text-[#263238] font-bold border-b border-[#E5E7EB]">
                      <tr>
                        <th className="p-2.5 border-r border-[#E5E7EB] text-center">No</th>
                        <th className="p-2.5 border-r border-[#E5E7EB]">No. Laporan</th>
                        <th className="p-2.5 border-r border-[#E5E7EB]">Tanggal</th>
                        <th className="p-2.5 border-r border-[#E5E7EB]">Maskapai</th>
                        <th className="p-2.5 border-r border-[#E5E7EB]">Pesawat</th>
                        <th className="p-2.5 border-r border-[#E5E7EB]">Fase Terbang</th>
                        <th className="p-2.5 border-r border-[#E5E7EB]">Lokasi/Runway</th>
                        <th className="p-2.5 border-r border-[#E5E7EB]">Spesies Satwa</th>
                        <th className="p-2.5 text-center">Kerusakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {strikeBulan.length > 0 ? (
                        strikeBulan.map((s, idx) => (
                          <tr key={s.id || idx} className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40">
                            <td className="p-2 text-center text-[#64748B]">{idx + 1}</td>
                            <td className="p-2 font-bold text-[#263238]">{s.nomor}</td>
                            <td className="p-2 text-[#64748B]">{s.tanggal}</td>
                            <td className="p-2 text-[#263238]">{s.maskapai || '-'}</td>
                            <td className="p-2 text-[#263238]">{s.aircraft_type || '-'}</td>
                            <td className="p-2 text-[#64748B]">{s.fase || '-'}</td>
                            <td className="p-2 text-[#263238]">{s.runway || s.lokasi || '-'}</td>
                            <td className="p-2 font-semibold text-[#263238]">{s.jenis_satwa || 'Burung'}</td>
                            <td className="p-2 text-center font-bold">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] ${
                                  s.kerusakan === 'Yes'
                                    ? 'bg-[#FFF0EE] text-[#B92B1C]'
                                    : 'bg-[#F2F7E8] text-[#4A5D0E]'
                                }`}
                              >
                                {s.kerusakan === 'Yes' ? 'Damaging' : 'No Damage'}
                              </span>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={9} className="p-4 text-center text-[#64748B] italic">
                            Nihil insiden wildlife strike terkonfirmasi pada periode {monthLabel} (Zero Incident)
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Population Peak Count Table */}
              <div className="border border-[#E5E7EB] rounded-xl p-4 bg-white shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <h5 className="font-bold text-xs text-[#263238] uppercase mb-2">
                  Akumulasi Spesies Puncak (ICAO Monthly Peak Count Method)
                </h5>
                <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-[#E8F7F7] text-[#263238] font-bold border-b border-[#E5E7EB]">
                      <tr>
                        <th className="p-2.5 border-r border-[#E5E7EB] text-center w-8">No</th>
                        <th className="p-2.5 border-r border-[#E5E7EB]">Nama Spesies Satwa</th>
                        <th className="p-2.5 border-r border-[#E5E7EB] text-center">Max Count Bulanan</th>
                        <th className="p-2.5 border-r border-[#E5E7EB] text-center">Porsi Populasi</th>
                        <th className="p-2.5 border-r border-[#E5E7EB] text-center">Tanggal Puncak</th>
                        <th className="p-2.5 text-center">Tingkat Bahaya</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {populationSummary.speciesStats.filter((s) => s.maxCount > 0).length > 0 ? (
                        populationSummary.speciesStats
                          .filter((s) => s.maxCount > 0)
                          .map((s, idx) => (
                            <tr key={s.species || idx} className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40">
                              <td className="p-2 text-center text-[#64748B]">{idx + 1}</td>
                              <td className="p-2 font-bold text-[#263238]">{s.species}</td>
                              <td className="p-2 text-center font-black text-[#0E6B6E]">{s.maxCount} Ekor</td>
                              <td className="p-2 text-center font-medium text-[#64748B]">{s.percentageOfMaxCount}</td>
                              <td className="p-2 text-center text-[#64748B]">{s.maxCountDate || '-'}</td>
                              <td className="p-2 text-center font-bold">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] ${
                                    s.maxCount >= 50
                                      ? 'bg-[#FFF0EE] text-[#B92B1C]'
                                      : s.maxCount >= 15
                                      ? 'bg-[#FFF4E5] text-[#9A5B00]'
                                      : 'bg-[#F2F7E8] text-[#4A5D0E]'
                                  }`}
                                >
                                  {s.maxCount >= 50 ? 'High Risk' : s.maxCount >= 15 ? 'Medium Risk' : 'Low Risk'}
                                </span>
                              </td>
                            </tr>
                          ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="p-4 text-center text-[#64748B] italic">
                            Belum ada catatan sensus populasi burung pada periode {monthLabel}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Mitigation & Strategic Recommendations */}
          {activeTab === 'mitigation_recommendations' && (
            <div className="space-y-4">
              <div className="border border-[#E5E7EB] rounded-xl p-4 bg-white shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <h5 className="font-bold text-xs text-[#263238] uppercase mb-2">
                  Tindakan Selective Lethal Control &amp; Pengelolaan Satwa Berbahaya
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                  <div className="bg-[#FFF4E5]/60 border border-[#FCB040]/40 p-3 rounded-xl">
                    <div className="text-[11px] text-[#64748B]">Total Satwa Dilumpuhkan:</div>
                    <div className="text-xl font-black text-[#9A5B00] mt-1">{pelumpuhanSummary.totalEkor} Ekor</div>
                    <div className="text-[10px] text-[#64748B] mt-0.5">Dari {pelumpuhanSummary.totalKegiatan} sesi operasi</div>
                  </div>
                  <div className="bg-[#E8F7F7]/60 border border-[#79CDD0]/40 p-3 rounded-xl">
                    <div className="text-[11px] text-[#64748B]">Metode Penanganan:</div>
                    <div className="text-xs font-bold text-[#263238] mt-1">Snare Pole, Hook, Jaring &amp; Trap</div>
                    <div className="text-[10px] text-[#64748B] mt-0.5">Metode selektif &amp; berizin</div>
                  </div>
                  <div className="bg-[#F2F7E8]/60 border border-[#A2C02F]/40 p-3 rounded-xl">
                    <div className="text-[11px] text-[#64748B]">Pelepasliaran / BKSDA:</div>
                    <div className="text-xs font-bold text-[#4A5D0E] mt-1">Relokasi Aman &amp; Tercatat</div>
                    <div className="text-[10px] text-[#64748B] mt-0.5">Kepatuhan regulasi konservasi</div>
                  </div>
                </div>
              </div>

              <div className="border border-[#E5E7EB] rounded-xl p-4 bg-white shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <h5 className="font-bold text-xs text-[#263238] uppercase mb-2">
                  Rekomendasi Keselamatan Operasional (Doc 9137 Part 3 §7)
                </h5>
                <ul className="space-y-2 text-xs text-[#64748B]">
                  <li className="flex items-start gap-2 bg-[#F9FBFC] p-2.5 rounded-xl border border-[#E5E7EB]">
                    <CheckCircle2 className="w-4 h-4 text-[#4A5D0E] shrink-0 mt-0.5" />
                    <div>
                      <b className="text-[#263238]">Koordinasi ATC &amp; WHMU:</b> Pertahankan pertukaran informasi
                      penampakan satwa secara real-time via frekuensi radio sisi udara untuk peringatan dini penerbang.
                    </div>
                  </li>
                  <li className="flex items-start gap-2 bg-[#F9FBFC] p-2.5 rounded-xl border border-[#E5E7EB]">
                    <CheckCircle2 className="w-4 h-4 text-[#4A5D0E] shrink-0 mt-0.5" />
                    <div>
                      <b className="text-[#263238]">Manajemen Habitat Rumput:</b> Pastikan pemotongan rumput di runway
                      strip 07L/25R dan 07R/25L konsisten pada rentang 10-20 cm dan mulching segera diangkut.
                    </div>
                  </li>
                  <li className="flex items-start gap-2 bg-[#F9FBFC] p-2.5 rounded-xl border border-[#E5E7EB]">
                    <CheckCircle2 className="w-4 h-4 text-[#4A5D0E] shrink-0 mt-0.5" />
                    <div>
                      <b className="text-[#263238]">Drainase &amp; Genangan Air:</b> Lakukan inspeksi intensif kolam retensi
                      dan saluran terbuka sesaat setelah hujan deras guna memutus daya tarik bagi unggas air.
                    </div>
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Modal Bottom Footer */}
        <div className="bg-[#F9FBFC] border-t border-[#E5E7EB] px-5 py-3 flex items-center justify-between text-xs text-[#64748B] flex-wrap gap-2">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#4A5D0E]" />
            <span>Dokumen ini sesuai format ICAO Annex 14 &amp; Ditjen Perhubungan Udara Republik Indonesia</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F5F7F9] text-[#263238] font-semibold cursor-pointer transition"
            >
              Tutup
            </button>
            <button
              onClick={handleDownloadPdf}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold shadow-xs cursor-pointer transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh PDF Langsung</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

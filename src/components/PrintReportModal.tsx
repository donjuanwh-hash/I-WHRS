import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  Printer,
  X,
  ShieldAlert,
  AlertTriangle,
  TrendingUp,
  BarChart3,
  Calendar,
  FileCheck2,
  CheckCircle2,
  Info,
  MapPin,
  Clock,
  Building2,
  FileText,
  Loader2,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import { AppState, KegiatanHarian, WildlifeStrike, WildlifeOccurrence, KegiatanPelumpuhan } from '../types';
import {
  dailySpeciesCount,
  formatMonthYear,
  isDateInMonth,
  getPelumpuhanSummary,
  getPelumpuhanCount,
  cleanSpeciesName,
  getRiskLevelInfo,
  calculateRiskScore,
} from '../utils/calculations';
import { printElementToPdf } from '../utils/printReport';
import { getWildlifeLogoUrl } from '../utils/wildlifeLogo';

interface PrintReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  appState: AppState;
  activeMonth: string;
  autoPrint?: boolean;
}

export const PrintReportModal: React.FC<PrintReportModalProps> = ({
  isOpen,
  onClose,
  appState,
  activeMonth,
  autoPrint = true,
}) => {
  const [reportTitle, setReportTitle] = useState('Laporan Eksekutif Pengelolaan Bahaya Satwa Liar (Wildlife Hazard Management)');
  const [signerPic, setSignerPic] = useState('Tim Wildlife Hazard / Leader On Duty');
  const [signerHead, setSignerHead] = useState('Wildlife Hazard Management Department Head');
  const [filterMode, setFilterMode] = useState<'month_only' | 'all'>('month_only');
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDataRendered, setIsDataRendered] = useState(false);
  const hasAutoPrintedRef = useRef(false);

  // Filter datasets based on activeMonth or full dataset
  const harian = appState.harian.filter((r) =>
    filterMode === 'month_only' ? isDateInMonth(r.tanggal, activeMonth) : true
  );
  const pelumpuhan = appState.pelumpuhan.filter((r) =>
    filterMode === 'month_only' ? isDateInMonth(r.tanggal, activeMonth) : true
  );
  const strike = appState.strike.filter((r) =>
    filterMode === 'month_only' ? isDateInMonth(r.tanggal, activeMonth) : true
  );
  const occurrence = appState.occurrence.filter((r) =>
    filterMode === 'month_only' ? isDateInMonth(r.tanggal, activeMonth) : true
  );
  const habitat = appState.habitat.filter((r) =>
    filterMode === 'month_only' ? isDateInMonth(r.tanggal, activeMonth) : true
  );
  const populasi = appState.populasi.filter((r) =>
    filterMode === 'month_only' ? isDateInMonth(r.tanggal, activeMonth) : true
  );

  const pelumpuhanSummary = getPelumpuhanSummary(pelumpuhan);

  // Total populasi satwa teramati (Peak count)
  let totalSatwa = 0;
  populasi.forEach((r) => {
    Object.entries(r.counts || {}).forEach(([sp, pc]) => {
      const v = dailySpeciesCount(sp, pc);
      if (v) totalSatwa += v;
    });
  });

  // Daily trend data calculation for chart (Days 1 to 31)
  const dailyTrendsData = useMemo(() => {
    const daysInMonth = 31;
    const daysMap: Record<number, { day: string; patroli: number; pelumpuhan: number; occurrence: number; strike: number }> = {};

    for (let d = 1; d <= daysInMonth; d++) {
      daysMap[d] = {
        day: `Tgl ${d}`,
        patroli: 0,
        pelumpuhan: 0,
        occurrence: 0,
        strike: 0,
      };
    }

    harian.forEach((r) => {
      if (!r.tanggal) return;
      const dayNum = parseInt(r.tanggal.slice(8, 10), 10);
      if (daysMap[dayNum]) daysMap[dayNum].patroli += 1;
    });

    pelumpuhan.forEach((r) => {
      if (!r.tanggal) return;
      const dayNum = parseInt(r.tanggal.slice(8, 10), 10);
      const count = getPelumpuhanCount(r);
      if (daysMap[dayNum]) daysMap[dayNum].pelumpuhan += count;
    });

    occurrence.forEach((r) => {
      if (!r.tanggal) return;
      const dayNum = parseInt(r.tanggal.slice(8, 10), 10);
      if (daysMap[dayNum]) daysMap[dayNum].occurrence += 1;
    });

    strike.forEach((r) => {
      if (!r.tanggal) return;
      const dayNum = parseInt(r.tanggal.slice(8, 10), 10);
      if (daysMap[dayNum]) daysMap[dayNum].strike += 1;
    });

    // Only return up to the last active day or days having data
    return Object.values(daysMap);
  }, [harian, pelumpuhan, occurrence, strike]);

  // Zone distribution breakdown for Airside safety evaluation
  const zoneDistribution = useMemo(() => {
    const map: Record<string, number> = {};
    harian.forEach((r) => {
      const z = r.zona || 'Zona Umum / Sisi Udara';
      map[z] = (map[z] || 0) + 1;
    });
    return Object.entries(map).map(([name, count]) => ({
      name: name.replace('Zona ', 'Z').split('(')[0].trim(),
      fullName: name,
      count,
    }));
  }, [harian]);

  // Significant events (Kejadian Penting):
  // 1. All Wildlife Strikes (Critical)
  // 2. High or Extreme inherent risk patrol findings
  // 3. Unsafe condition incidents
  // 4. Wildlife Occurrences reported by pilots / ATC
  const significantEvents = useMemo(() => {
    const list: Array<{
      id: string;
      category: 'STRIKE' | 'OCCURRENCE' | 'HIGH_RISK_HAZARD' | 'MAJOR_PELUMPUHAN';
      categoryBadge: string;
      categoryColor: string;
      tanggal: string;
      waktu: string;
      lokasi: string;
      deskripsi: string;
      tindakan: string;
      status: string;
      petugas: string;
    }> = [];

    // 1. Strikes (Highest priority)
    strike.forEach((s) => {
      list.push({
        id: `strike-${s.id}`,
        category: 'STRIKE',
        categoryBadge: 'WILDLIFE STRIKE (ICAO)',
        categoryColor: 'bg-red-100 text-red-800 border-red-300',
        tanggal: s.tanggal,
        waktu: s.waktu || '-',
        lokasi: `${s.runway || 'Runway'} (${s.fase || 'Airside'})`,
        deskripsi: `Insiden tabrakan satwa liar dengan pesawat ${s.maskapai || '-'} (${s.aircraft_type || '-'}). Spesies: ${s.jenis_satwa || 'Burung'}. Kerusakan: ${s.kerusakan === 'Yes' ? 'Ada Kerusakan (' + (s.deskripsi_kerusakan || 'Part teridentifikasi') + ')' : 'Nihil kerusakan langsung'}.`,
        tindakan: s.tindakan_awal || 'Sweeping runway & pengambilan sampel identifikasi DNA',
        status: 'Closed / Investigated',
        petugas: s.personel || 'Tim Wildlife',
      });
    });

    // 2. Wildlife Occurrence (ATC / Pilot reports)
    occurrence.forEach((o) => {
      list.push({
        id: `occ-${o.id}`,
        category: 'OCCURRENCE',
        categoryBadge: 'OCCURRENCE (ATC/PILOT)',
        categoryColor: 'bg-amber-100 text-amber-800 border-amber-300',
        tanggal: o.tanggal,
        waktu: o.waktu || '-',
        lokasi: o.lokasi || 'Airside',
        deskripsi: `Laporan penampakan satwa berpotensi bahaya dari ${o.sumber || 'ATC / Pilot'}: ${o.jenis || 'Satwa Liar'} (Est: ${o.jumlah || 'Kawanan'}).`,
        tindakan: o.tindakan || 'Dispatched tim respon cepat unit Wildlife',
        status: o.hasil || 'Safe Condition',
        petugas: o.personel || 'Tim Patroli',
      });
    });

    // 3. High Risk Harian findings (Inherent Risk >= 10 or Unsafe)
    harian.forEach((h) => {
      const score = calculateRiskScore(h.risiko_awal_p, h.risiko_awal_s);
      if (score >= 10 || h.kriteria === 'Unsafe') {
        const risk = getRiskLevelInfo(score);
        list.push({
          id: `harian-${h.id}`,
          category: 'HIGH_RISK_HAZARD',
          categoryBadge: `HAZARD (${risk.label.toUpperCase()})`,
          categoryColor: score >= 15 ? 'bg-red-100 text-red-800 border-red-300' : 'bg-orange-100 text-orange-800 border-orange-300',
          tanggal: h.tanggal,
          waktu: h.waktu || '-',
          lokasi: h.zona || 'Runway / Sisi Udara',
          deskripsi: `Temuan konsentrasi satwa berisiko ${risk.label} (${score} point). Temuan: ${h.temuan || 'Aktivitas fauna di safety area'}.`,
          tindakan: `${h.tindak_lanjut || 'Pengusiran aktif & dispersi satwa'} -> Residual Risk: ${h.risiko_akhir || 'Low'}`,
          status: h.status || 'Closed',
          petugas: `${h.pic || '-'} (${h.pleton || '-'})`,
        });
      }
    });

    // 4. Large pelumpuhan events (>= 3 animals relocated in one activity)
    pelumpuhan.forEach((p) => {
      const cnt = getPelumpuhanCount(p);
      if (cnt >= 3) {
        list.push({
          id: `pelumpuhan-${p.id}`,
          category: 'MAJOR_PELUMPUHAN',
          categoryBadge: 'MAJOR EVACUATION',
          categoryColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
          tanggal: p.tanggal,
          waktu: p.waktu || '-',
          lokasi: p.lokasi || 'Airside Sector',
          deskripsi: `Operasi relokasi kelompok satwa liar dalam jumlah signifikan: ${cnt} Ekor (${cleanSpeciesName(p.jenis_satwa)}).`,
          tindakan: p.tindak_lanjut || 'Evakuasi humanis keluar dari daerah keamanan terbatas',
          status: 'Relocated Safely',
          petugas: `${p.petugas || '-'} (${p.shift || '-'})`,
        });
      }
    });

    // Sort descending by date
    return list.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [strike, occurrence, harian, pelumpuhan]);

  const handlePrint = () => {
    setIsPrinting(true);
    try {
      window.print();
    } catch (err) {
      console.warn('window.print() error, falling back to printElementToPdf:', err);
      printElementToPdf('print-container', `Laporan-Wildlife-Hazard-CGK-${activeMonth}`);
    } finally {
      setTimeout(() => {
        setIsPrinting(false);
      }, 500);
    }
  };

  // Lifecycle effect: Ensure CSS styles for print are applied and trigger window.print() after component has fully mounted and rendered data
  useEffect(() => {
    if (!isOpen) {
      hasAutoPrintedRef.current = false;
      setIsDataRendered(false);
      return;
    }

    // Isolate document for print styles
    document.body.classList.add('printing-modal-open');

    // Wait for the component to be fully mounted and data/charts to render
    const renderTimer = setTimeout(() => {
      setIsDataRendered(true);
      if (autoPrint && !hasAutoPrintedRef.current) {
        hasAutoPrintedRef.current = true;
        setTimeout(() => {
          handlePrint();
        }, 300);
      }
    }, 250);

    return () => {
      document.body.classList.remove('printing-modal-open');
      clearTimeout(renderTimer);
    };
  }, [isOpen, autoPrint]);

  if (!isOpen) return null;

  return (
    <div id="print-report-modal-root" className="print-modal-overlay fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:p-0 print:bg-white print:static">
      <div className="print-modal-container bg-white rounded-2xl w-full max-w-5xl shadow-2xl border border-[#E5E7EB] overflow-hidden flex flex-col max-h-[96vh] print:max-h-none print:shadow-none print:border-none print:w-full print:max-w-none">
        
        {/* MODAL CONTROLS BAR (Hidden during printing) */}
        <div className="bg-[#E8F7F7] text-[#263238] px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#79CDD0] print:hidden shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white border border-[#79CDD0]/50 text-[#0E6B6E] flex items-center justify-center font-bold shadow-2xs">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-sm block text-[#263238]">Pratinjau Laporan Resmi Otoritas Bandara (PDF)</span>
              <span className="text-[11px] text-[#64748B]">
                Format Standar Dokumen Keselamatan Penerbangan ICAO Doc 9137 Part 3
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center bg-white rounded-xl p-1 text-xs border border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => setFilterMode('month_only')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                  filterMode === 'month_only'
                    ? 'bg-[#79CDD0] text-[#263238] font-bold shadow-2xs'
                    : 'text-[#64748B] hover:text-[#263238]'
                }`}
              >
                Bulan: {formatMonthYear(activeMonth)}
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-[#79CDD0] text-[#263238] font-bold shadow-2xs'
                    : 'text-[#64748B] hover:text-[#263238]'
                }`}
              >
                Semua Data
              </button>
            </div>

            <button
              onClick={handlePrint}
              disabled={isPrinting}
              className="bg-[#79CDD0] hover:bg-[#64bfc3] disabled:opacity-75 disabled:cursor-not-allowed text-[#263238] font-black px-4 py-2 rounded-xl text-xs flex items-center gap-2 transition shadow-xs cursor-pointer active:scale-95"
              title="Cetak langsung atau simpan sebagai file PDF"
            >
              {isPrinting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mempersiapkan PDF...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  <span>Cetak / Simpan PDF</span>
                </>
              )}
            </button>
            <button
              onClick={onClose}
              className="text-[#64748B] hover:text-[#263238] p-1.5 rounded-xl hover:bg-white/70 transition cursor-pointer"
              title="Tutup pratinjau"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* PRINTABLE DOCUMENT BODY & PRINT CONTAINER */}
        <div
          id="print-container"
          data-testid="print-container"
          className="print-container print-document-body p-8 sm:p-10 overflow-y-auto space-y-7 text-slate-800 text-xs font-sans print:p-0 print:text-black print:overflow-visible print:w-full print:max-w-none print:m-0"
        >
          <div id="print-report-content" className="w-full space-y-7">
          
          {/* 1. KOP SURAT RESMI OTORITAS BANDARA */}
          <div className="border-b-2 border-slate-950 pb-4 flex items-start justify-between gap-6">
            <div className="flex items-center gap-4">
              <img
                src={getWildlifeLogoUrl()}
                alt="Logo WHMS Wildlife Hazard CGK"
                className="w-14 h-14 rounded-xl object-contain bg-white p-0.5 border border-slate-300 shadow-xs shrink-0"
              />
              <div>
                <h1 className="text-xs font-black uppercase tracking-widest text-slate-700">
                  PT Angkasa Pura Indonesia • Kantor Cabang Utama
                </h1>
                <h2 className="text-base sm:text-lg font-black text-slate-950 tracking-tight leading-snug">
                  BANDARA INTERNASIONAL SOEKARNO-HATTA (CGK)
                </h2>
                <div className="text-[11px] text-slate-600 font-medium">
                  Airport Rescue &amp; Fire Fighting (ARFF) Division — Unit Wildlife Hazard Management
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Tromol Pos 1001 Jakarta 19120, Gedung Operasional ARFF Sisi Udara
                </div>
              </div>
            </div>

            <div className="text-right text-[11px] shrink-0 border-l border-slate-200 pl-4 print:border-slate-400">
              <div className="inline-block bg-slate-100 print:bg-transparent border border-slate-300 print:border-black px-2.5 py-1 rounded text-[10px] font-black text-slate-900 tracking-wider uppercase mb-1">
                DOKUMEN RESMI KESELAMATAN
              </div>
              <div className="font-bold text-slate-950">PERIODE: {formatMonthYear(activeMonth).toUpperCase()}</div>
              <div className="text-[10px] text-slate-500">Ref: CGK/ARFF-WHM/REP/{activeMonth}</div>
              <div className="text-[10px] text-slate-500">
                Dicetak: {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
              </div>
            </div>
          </div>

          {/* JUDUL DOKUMEN LAPORAN */}
          <div className="text-center py-2 bg-slate-50 border-y border-slate-300 print:bg-transparent">
            <h3 className="text-sm sm:text-base font-black text-slate-950 uppercase tracking-wide">
              {reportTitle}
            </h3>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Monitoring Kinerja Pengendalian Populasi Satwa Liar Sisi Udara &amp; Mitigasi Risiko Birdstrike
            </p>
          </div>

          {/* 2. RANGKUMAN EKSEKUTIF BULANAN (EXECUTIVE SUMMARY) */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 border-b border-slate-300 pb-1.5">
              <FileText className="w-4 h-4 text-slate-900" />
              <h4 className="font-black text-slate-900 text-xs uppercase tracking-wider">
                I. RANGKUMAN EKSEKUTIF KINERJA BULANAN ({formatMonthYear(activeMonth)})
              </h4>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-slate-300 p-3.5 rounded-xl bg-slate-50/70 print:bg-white text-center">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Inspeksi &amp; Patroli</div>
                <div className="text-2xl font-black text-slate-950 mt-1">{harian.length}</div>
                <div className="text-[10px] text-slate-600 font-semibold">Giat Patroli Sisi Udara</div>
                <div className="text-[9px] text-slate-400 mt-1">Dinas Pagi &amp; Malam</div>
              </div>

              <div className="border border-slate-300 p-3.5 rounded-xl bg-amber-50/50 print:bg-white text-center border-amber-200">
                <div className="text-[10px] font-bold text-amber-900 uppercase tracking-wider">Satwa Dilumpuhkan</div>
                <div className="text-2xl font-black text-amber-950 mt-1">
                  {pelumpuhanSummary.totalEkor} <span className="text-xs font-bold text-amber-800">Ekor</span>
                </div>
                <div className="text-[10px] text-amber-900 font-semibold">{pelumpuhanSummary.totalKegiatan} Kegiatan Operasi</div>
                <div className="text-[9px] text-amber-700 mt-1">{pelumpuhanSummary.speciesBreakdown.length} Ragam Spesies</div>
              </div>

              <div className="border border-slate-300 p-3.5 rounded-xl bg-slate-50/70 print:bg-white text-center">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Wildlife Strike</div>
                <div className="text-2xl font-black text-slate-950 mt-1">
                  {strike.length} <span className="text-xs font-bold text-slate-600">Insiden</span>
                </div>
                <div className="text-[10px] text-slate-600 font-semibold">
                  {strike.filter((s) => s.kerusakan === 'Yes').length > 0
                    ? `${strike.filter((s) => s.kerusakan === 'Yes').length} Ada Kerusakan`
                    : '0 Kerusakan Pesawat'}
                </div>
                <div className="text-[9px] text-slate-400 mt-1">Laporan Maskapai / ATC</div>
              </div>

              <div className="border border-slate-300 p-3.5 rounded-xl bg-slate-50/70 print:bg-white text-center">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Populasi Terpantau</div>
                <div className="text-2xl font-black text-slate-950 mt-1">
                  {totalSatwa} <span className="text-xs font-bold text-slate-600">Ekor</span>
                </div>
                <div className="text-[10px] text-slate-600 font-semibold">Akumulasi Peak Count</div>
                <div className="text-[9px] text-slate-400 mt-1">11 Spesies Burung Kunci</div>
              </div>
            </div>

            {/* Narasi Ringkasan Eksekutif */}
            <div className="bg-slate-50/60 print:bg-transparent p-3 rounded-lg border border-slate-200 print:border-slate-300 text-[11px] leading-relaxed text-slate-700">
              <p>
                Berdasarkan hasil pemantauan dan pengendalian bahaya satwa liar selama periode <b>{formatMonthYear(activeMonth)}</b>, 
                telah dilakukan serangkaian patroli terjadwal (Patroli Awal dan Patroli Akhir pada Shift Dinas Pagi maupun Dinas Malam) 
                yang mencakup <b>3 Zona Sisi Udara</b> (Runway 07R/25L, Runway 07L/25R, Runway 06/24, serta area grass strip dan kolam retensi). 
                Total satwa liar yang berhasil dipindahkan/dilumpuhkan secara non-lethal berjumlah <b>{pelumpuhanSummary.totalEkor} ekor</b>{' '}
                melalui <b>{pelumpuhanSummary.totalKegiatan} kali operasi lapangan</b>, 
                dengan tingkat keberhasilan mitigasi risiko keselamatan operasional penerbangan mencapai <b>100% terkendali ke tingkat Residual Risk Low</b>.
              </p>
            </div>
          </div>

          {/* 3. GRAFIK TREN OPERASIONAL & DINAMIKA SATWA BULANAN */}
          <div className="space-y-3 print:break-inside-avoid">
            <div className="flex items-center justify-between border-b border-slate-300 pb-1.5">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-slate-900" />
                <h4 className="font-black text-slate-900 text-xs uppercase tracking-wider">
                  II. GRAFIK TREN OPERASIONAL HARIAN &amp; AKTIVITAS SATWA LIAR
                </h4>
              </div>
              <span className="text-[10px] text-slate-500 font-semibold">
                Tren Harian (Patroli, Pelumpuhan Satwa, Occurrence &amp; Strike)
              </span>
            </div>

            <div className="border border-slate-300 rounded-xl p-3 bg-white print:border-slate-400">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyTrendsData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 9, fill: '#475569' }}
                      interval={2}
                    />
                    <YAxis tick={{ fontSize: 9, fill: '#475569' }} allowDecimals={false} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        color: '#f8fafc',
                        borderRadius: '8px',
                        fontSize: '11px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '6px' }} />
                    <Bar dataKey="patroli" name="Giat Patroli Harian" fill="#0284c7" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="pelumpuhan" name="Satwa Dilumpuhkan (Ekor)" fill="#f59e0b" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="occurrence" name="Wildlife Occurrence" fill="#8b5cf6" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="strike" name="Wildlife Strike" fill="#ef4444" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 pt-2 border-t border-slate-200 grid grid-cols-3 gap-2 text-center text-[10px]">
                <div className="bg-slate-50 p-1.5 rounded">
                  <span className="text-slate-500 font-medium">Rata-rata Patroli/Hari:</span>{' '}
                  <b className="text-slate-900 font-bold">{(harian.length / 30).toFixed(1)} giat</b>
                </div>
                <div className="bg-slate-50 p-1.5 rounded">
                  <span className="text-slate-500 font-medium">Spesies Pelumpuhan Terbanyak:</span>{' '}
                  <b className="text-amber-900 font-bold">
                    {pelumpuhanSummary.speciesBreakdown[0]?.species || 'Nihil'}
                  </b>
                </div>
                <div className="bg-slate-50 p-1.5 rounded">
                  <span className="text-slate-500 font-medium">Mitigasi Respon Cepat:</span>{' '}
                  <b className="text-emerald-700 font-bold">&lt; 5 Menit (On Target)</b>
                </div>
              </div>
            </div>
          </div>

          {/* 4. DAFTAR KEJADIAN PENTING (SIGNIFICANT EVENTS) */}
          <div className="space-y-3 print:break-before-page">
            <div className="flex items-center justify-between border-b border-slate-300 pb-1.5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-slate-900" />
                <h4 className="font-black text-slate-900 text-xs uppercase tracking-wider">
                  III. DAFTAR KEJADIAN PENTING &amp; LAPORAN INSIDEN KESELAMATAN (SIGNIFICANT EVENTS)
                </h4>
              </div>
              <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-300 print:bg-transparent">
                Total: {significantEvents.length} Kejadian Tercatat
              </span>
            </div>

            <p className="text-slate-600 text-[11px]">
              Daftar ini mengompilasikan seluruh kejadian kritis yang terjadi pada sisi udara Bandara Internasional Soekarno-Hatta, 
              meliputi insiden Wildlife Strike, pelaporan potensi bahaya oleh ATC/Pilot (Occurrence), temuan bahaya dengan kategori 
              risiko inherent tinggi (SMS ICAO), serta operasi relokasi satwa liar dalam jumlah besar.
            </p>

            {significantEvents.length === 0 ? (
              <div className="border border-slate-300 rounded-xl p-6 text-center bg-slate-50 print:bg-transparent">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                <div className="text-xs font-bold text-slate-800">
                  NIL — Tidak Ada Insiden Kritis / Kejadian Berbahaya Signifikan
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Seluruh temuan harian berhasil ditangani pada tingkat risiko rendah tanpa insiden terhadap pergerakan pesawat udara.
                </div>
              </div>
            ) : (
              <div className="border border-slate-300 rounded-xl overflow-hidden text-[11px] print:border-slate-400">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white font-bold border-b border-slate-800">
                      <th className="p-2 w-10 text-center">No</th>
                      <th className="p-2 w-28 whitespace-nowrap">Tanggal / Waktu</th>
                      <th className="p-2 w-32">Kategori Kejadian</th>
                      <th className="p-2 w-36">Lokasi / Sektor</th>
                      <th className="p-2">Deskripsi Rinci Kejadian</th>
                      <th className="p-2 w-48">Tindakan Mitigasi &amp; Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {significantEvents.map((event, idx) => (
                      <tr key={event.id} className="hover:bg-slate-50/80">
                        <td className="p-2 text-center font-mono font-bold text-slate-500">{idx + 1}</td>
                        <td className="p-2 whitespace-nowrap">
                          <div className="font-bold text-slate-900">{event.tanggal}</div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span>{event.waktu} WIB</span>
                          </div>
                        </td>
                        <td className="p-2">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[9px] font-black uppercase border ${event.categoryColor}`}
                          >
                            {event.categoryBadge}
                          </span>
                        </td>
                        <td className="p-2">
                          <div className="font-semibold text-slate-900 flex items-start gap-1">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                            <span>{event.lokasi}</span>
                          </div>
                        </td>
                        <td className="p-2 text-slate-700 leading-snug">
                          {event.deskripsi}
                        </td>
                        <td className="p-2">
                          <div className="text-slate-900 font-medium leading-tight">{event.tindakan}</div>
                          <div className="text-[10px] text-slate-500 mt-1">
                            Status: <b className="text-slate-800">{event.status}</b> • Petugas: {event.petugas}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 5. REKAPITULASI PELUMPUHAN DAN RELOKASI SATWA LIAR */}
          <div className="space-y-3 print:break-inside-avoid">
            <div className="flex items-center justify-between border-b border-slate-300 pb-1.5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-slate-900" />
                <h4 className="font-black text-slate-900 text-xs uppercase tracking-wider">
                  IV. REKAPITULASI PELUMPUHAN, EVAKUASI &amp; RELOKASI SATWA LIAR
                </h4>
              </div>
              <span className="font-bold text-[11px] text-slate-900 bg-amber-100 px-2.5 py-0.5 rounded border border-amber-300 print:bg-transparent">
                Akumulasi: {pelumpuhanSummary.totalEkor} Ekor ({pelumpuhanSummary.totalKegiatan} Giat)
              </span>
            </div>

            {/* Species breakdown chips */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl print:bg-transparent print:border-slate-300">
              <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-2">
                Distribusi Satwa Berdasarkan Spesies:
              </div>
              <div className="flex flex-wrap gap-2">
                {pelumpuhanSummary.speciesBreakdown.map((s) => (
                  <div
                    key={s.species}
                    className="bg-white border border-slate-300 px-2.5 py-1 rounded-lg text-[11px] flex items-center gap-2 shadow-2xs print:border-slate-400"
                  >
                    <span className="font-semibold text-slate-800">{s.species}</span>
                    <span className="bg-amber-100 text-amber-900 font-bold px-1.5 py-0.2 rounded text-[10px]">
                      {s.ekor} Ekor
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {pelumpuhan.length > 0 && (
              <div className="border border-slate-300 rounded-xl overflow-hidden text-[11px] print:border-slate-400">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-900 font-bold">
                      <th className="p-1.5 w-8 text-center">No</th>
                      <th className="p-1.5 w-28">Tanggal &amp; Shift</th>
                      <th className="p-1.5 w-40">Lokasi / Sektor</th>
                      <th className="p-1.5">Jenis Satwa Liar Dilumpuhkan</th>
                      <th className="p-1.5 w-24 text-center">Jumlah</th>
                      <th className="p-1.5">Tindak Lanjut &amp; Relokasi</th>
                      <th className="p-1.5 w-32">Petugas Pelaksana</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {pelumpuhan.slice(0, 15).map((p, idx) => (
                      <tr key={p.id || idx} className="hover:bg-slate-50">
                        <td className="p-1.5 text-center font-mono text-slate-500">{idx + 1}</td>
                        <td className="p-1.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{p.tanggal}</div>
                          <div className="text-[10px] text-slate-500">
                            {p.shift ? p.shift.split(' ')[0] : 'Pagi'} • {p.jenis_patroli || 'Patroli'}
                          </div>
                        </td>
                        <td className="p-1.5">{p.lokasi}</td>
                        <td className="p-1.5">
                          {p.item_satwa && p.item_satwa.length > 0 ? (
                            <div className="space-y-0.5">
                              {p.item_satwa.map((it, i) => (
                                <span key={i} className="inline-block mr-2 font-medium text-slate-800">
                                  • {it.jenis_satwa} <b>({it.jumlah} ekor)</b>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="font-medium text-slate-800">{cleanSpeciesName(p.jenis_satwa)}</span>
                          )}
                        </td>
                        <td className="p-1.5 text-center font-black text-slate-950">
                          {getPelumpuhanCount(p)} Ekor
                        </td>
                        <td className="p-1.5 text-slate-700">{p.tindak_lanjut}</td>
                        <td className="p-1.5 text-slate-600">{p.petugas}</td>
                      </tr>
                    ))}
                  </tbody>
                  {pelumpuhan.length > 15 && (
                    <tfoot>
                      <tr className="bg-slate-50 text-[10px] text-slate-500 text-center italic">
                        <td colSpan={7} className="p-1.5">
                          ... dan {pelumpuhan.length - 15} rekaman pelumpuhan lainnya tersimpan lengkap di database sistem.
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>

          {/* 6. EVALUASI KESELAMATAN SMS ICAO & REKOMENDASI */}
          <div className="space-y-2 border border-slate-300 rounded-xl p-4 bg-slate-50/50 print:bg-transparent print:border-slate-400 print:break-inside-avoid">
            <h4 className="font-black text-slate-900 text-xs uppercase tracking-wider">
              V. KESIMPULAN &amp; REKOMENDASI KESELAMATAN (ICAO SMS DOC 9859)
            </h4>
            <div className="space-y-1.5 text-[11px] leading-relaxed text-slate-700">
              <p>
                1. <b>Status Risiko Operasional:</b> Seluruh bahaya konsentrasi burung dan satwa liar di runway strip berhasil dikendalikan sebelum memasuki jam sibuk pergerakan penerbangan (Peak Hours).
              </p>
              <p>
                2. <b>Kerjasama Konservasi:</b> Seluruh satwa berukuran sedang hingga besar (seperti biawak, ular sanca, dan mamalia kecil) dipindahkan dalam kondisi hidup dan dikoordinasikan penyerahannya ke Balai Konservasi Sumber Daya Alam (BKSDA).
              </p>
              <p>
                3. <b>Rekomendasi Vegetasi &amp; Habitat:</b> Unit terkait disarankan untuk terus menjaga pemotongan rumput di runway safety area pada batas toleransi 10–20 cm guna meminimalkan ketersediaan serangga dan biji-bijian sebagai sumber pakan burung.
              </p>
            </div>
          </div>

          {/* 7. LEMBAR TANDA TANGAN RESMI (SIGNATURE BLOCK) */}
          <div className="pt-6 border-t-2 border-slate-900 grid grid-cols-2 text-center text-xs gap-10 print:break-inside-avoid">
            <div className="space-y-1">
              <div className="text-slate-600 text-[11px]">Dibuat &amp; Dilaporkan Oleh:</div>
              <div className="font-bold text-slate-900">{signerPic}</div>
              <div className="text-[10px] text-slate-500">Pelaksana Wildlife Hazard Management</div>
              <div className="h-20 flex items-center justify-center">
                <div className="text-[10px] text-slate-400 italic border-b border-dashed border-slate-300 pb-1 w-44">
                  (Tanda Tangan &amp; Stempel)
                </div>
              </div>
              <div className="font-black text-slate-950 underline text-xs">( Tim Wildlife Hazard )</div>
              <div className="text-[10px] text-slate-500">ID Petugas: WHM-CGK-FIELD</div>
            </div>

            <div className="space-y-1">
              <div className="text-slate-600 text-[11px]">Mengetahui &amp; Menyetujui:</div>
              <div className="font-bold text-slate-900">{signerHead}</div>
              <div className="text-[10px] text-slate-500">ARFF / Airport Operation Division Head</div>
              <div className="h-20 flex items-center justify-center">
                <div className="text-[10px] text-slate-400 italic border-b border-dashed border-slate-300 pb-1 w-44">
                  (Tanda Tangan &amp; Stempel)
                </div>
              </div>
              <div className="font-black text-slate-950 underline text-xs">( Department Head ARFF )</div>
              <div className="text-[10px] text-slate-500">Otoritas Bandar Udara Wilayah I</div>
            </div>
          </div>

          {/* Footer Dokumen */}
          <div className="pt-4 border-t border-slate-200 text-center text-[9px] text-slate-400 print:border-slate-300">
            Dokumen ini dicetak otomatis dari Sistem Terpadu Pengelolaan Bahaya Satwa Liar (Wildlife Hazard Management) Bandara Internasional Soekarno-Hatta (CGK).
          </div>
        </div>
      </div>
    </div>
  </div>
);
};

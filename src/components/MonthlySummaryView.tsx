import React, { useMemo } from 'react';
import {
  BarChart3,
  Feather,
  AlertTriangle,
  ClipboardList,
  FileSpreadsheet,
  ShieldAlert,
  Printer,
  Sparkles,
  Download,
  Compass,
} from 'lucide-react';
import { AppState, BULAN_ID } from '../types';
import { dailySpeciesCount, getPelumpuhanSummary, cleanSpeciesName } from '../utils/calculations';
import { generateIcaoExecutivePdf } from '../utils/icaoExecutivePdf';

interface MonthlySummaryViewProps {
  appState: AppState;
  activeMonth?: string;
  onExportExcel: () => void;
  onOpenPrintReport?: () => void;
  onOpenIcaoExecutive?: () => void;
  onOpenMonthlyReportJson?: () => void;
}

interface PelumpuhanMonthSummaryItem {
  ym: string;
  periode: string;
  totalEkor: number;
  totalKegiatan: number;
  speciesBreakdown: { species: string; ekor: number; kegiatan: number }[];
}

export const MonthlySummaryView: React.FC<MonthlySummaryViewProps> = ({
  appState,
  activeMonth = new Date().toISOString().slice(0, 7),
  onExportExcel,
  onOpenPrintReport,
  onOpenIcaoExecutive,
  onOpenMonthlyReportJson,
}) => {
  // 1. Strike Summary by Month
  const strikeSummary = useMemo(() => {
    const map: Record<string, { bird: number; other: number; total: number }> = {};
    appState.strike.forEach((r) => {
      if (!r.tanggal) return;
      const [y, m] = r.tanggal.slice(0, 7).split('-');
      const lbl = `${BULAN_ID[Number(m) - 1]} ${y}`;
      map[lbl] = map[lbl] || { bird: 0, other: 0, total: 0 };
      const isBird =
        (r.jenis_satwa || '').toLowerCase().includes('burung') ||
        (r.jenis_satwa || '').toLowerCase().includes('bird') ||
        !r.jenis_satwa;
      if (isBird) map[lbl].bird++;
      else map[lbl].other++;
      map[lbl].total++;
    });
    return map;
  }, [appState.strike]);

  // 2. Occurrence Summary by Month
  const occurrenceSummary = useMemo(() => {
    const map: Record<string, number> = {};
    appState.occurrence.forEach((r) => {
      if (!r.tanggal) return;
      const [y, m] = r.tanggal.slice(0, 7).split('-');
      const lbl = `${BULAN_ID[Number(m) - 1]} ${y}`;
      map[lbl] = (map[lbl] || 0) + 1;
    });
    return map;
  }, [appState.occurrence]);

  // 3. Pelumpuhan & Relokasi Summary by Month (Total Ekor & Breakdown sorted chronologically)
  const pelumpuhanMonthlySummary = useMemo<PelumpuhanMonthSummaryItem[]>(() => {
    const grouped: Record<string, typeof appState.pelumpuhan> = {};
    appState.pelumpuhan.forEach((r) => {
      if (!r.tanggal) return;
      const ym = r.tanggal.slice(0, 7);
      if (!grouped[ym]) grouped[ym] = [];
      grouped[ym].push(r);
    });

    const sortedYm = Object.keys(grouped).sort();
    return sortedYm.map((ym) => {
      const [yStr, mStr] = ym.split('-');
      const y = Number(yStr);
      const m = Number(mStr);
      const periode = m >= 1 && m <= 12 ? `${BULAN_ID[m - 1]} ${y}` : ym;
      const summary = getPelumpuhanSummary(grouped[ym]);
      return {
        ym,
        periode,
        totalEkor: summary.totalEkor,
        totalKegiatan: summary.totalKegiatan,
        speciesBreakdown: summary.speciesBreakdown,
      };
    });
  }, [appState.pelumpuhan]);

  // Overall Pelumpuhan Stats across all months
  const overallPelumpuhanStats = useMemo(() => {
    return getPelumpuhanSummary(appState.pelumpuhan);
  }, [appState.pelumpuhan]);

  // 4. History Populasi Burung (Months x Species - Max Count Tiap Spesies)
  const populationHistory = useMemo(() => {
    const monthSet = new Set<string>();
    appState.populasi.forEach((r) => {
      if (!r.tanggal) return;
      const [y, m] = r.tanggal.slice(0, 7).split('-');
      const lbl = `${BULAN_ID[Number(m) - 1]} ${y}`;
      monthSet.add(lbl);
    });

    const months = Array.from(monthSet);
    const speciesTotals: Record<string, Record<string, number>> = {};

    appState.populasi.forEach((r) => {
      if (!r.tanggal) return;
      const [y, m] = r.tanggal.slice(0, 7).split('-');
      const lbl = `${BULAN_ID[Number(m) - 1]} ${y}`;
      Object.entries(r.counts || {}).forEach(([sp, pc]) => {
        const val = dailySpeciesCount(sp, pc);
        if (val !== null && val !== undefined && val > 0) {
          speciesTotals[sp] = speciesTotals[sp] || {};
          // Menggunakan Max Count bulanan untuk tiap jenis satwa liar
          speciesTotals[sp][lbl] = Math.max(speciesTotals[sp][lbl] || 0, val);
        }
      });
    });

    return { months, speciesTotals };
  }, [appState.populasi]);

  return (
    <div className="space-y-6 pb-12">
      {/* Title */}
      <div className="bg-white rounded-xl p-5 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#263238] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#0E6B6E]" />
            <span>Ringkasan &amp; Rekapitulasi Laporan Bulanan</span>
          </h2>
          <p className="text-xs text-[#64748B]">
            Dihitung otomatis dari seluruh data operasional yang tersimpan di sistem
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* ICAO Executive Summary PDF direct download button */}
          <div className="flex items-center rounded-xl shadow-xs border border-[#FCB040] overflow-hidden">
            <button
              onClick={() => generateIcaoExecutivePdf(appState, { activeMonth })}
              className="bg-[#FCB040] hover:bg-[#e89f2e] text-[#263238] font-bold text-xs px-3.5 py-2 flex items-center gap-1.5 transition cursor-pointer"
              title="Unduh Ringkasan Eksekutif Format PDF Resmi Standar ICAO Doc 9137"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>Unduh PDF ICAO</span>
            </button>
            {onOpenIcaoExecutive && (
              <button
                onClick={onOpenIcaoExecutive}
                className="bg-[#FFF4E5] hover:bg-[#FCB040]/40 text-[#9A5B00] px-2.5 py-2 text-xs font-bold transition border-l border-[#FCB040] cursor-pointer"
                title="Buka Pengaturan &amp; Preview Ringkasan ICAO"
              >
                <Compass className="w-4 h-4" />
              </button>
            )}
          </div>

          {onOpenPrintReport && (
            <button
              onClick={onOpenPrintReport}
              className="bg-white hover:bg-[#E8F7F7] text-[#263238] font-semibold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition shadow-xs border border-[#E5E7EB] cursor-pointer"
              title="Cetak Dokumen Resmi dan Simpan PDF untuk Otoritas Bandara"
            >
              <Printer className="w-4 h-4 text-[#0E6B6E]" />
              <span>Cetak Laporan PDF</span>
            </button>
          )}

          {onOpenMonthlyReportJson && (
            <button
              id="btn-open-monthly-report-json-summary"
              onClick={onOpenMonthlyReportJson}
              className="bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition shadow-xs cursor-pointer border border-[#5bb8bc]"
              title="Otomatisasi Pembuatan Draft Laporan Bulanan JSON 12 Bab Siap Integrasi Word/PDF"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#263238]" />
              <span>Draft Lapbul JSON (Word/PDF)</span>
            </button>
          )}

          <button
            onClick={onExportExcel}
            className="bg-[#F2F7E8] hover:bg-[#A2C02F]/30 text-[#4A5D0E] border border-[#A2C02F]/60 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#4A5D0E]" />
            <span>Export Seluruh Rekapitulasi ke Excel</span>
          </button>
        </div>
      </div>

      {/* Row 1: Strike & Occurrence Summaries */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Table: Data Wildlife Strike */}
        <div className="bg-white rounded-xl p-5 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#263238] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F26657]" />
              <span>DATA WILDLIFE STRIKE (Per Bulan)</span>
            </h3>
            <span className="text-[11px] text-[#64748B] font-medium">Rekapitulasi ICAO</span>
          </div>

          <div className="border border-[#E5E7EB] rounded-xl overflow-hidden text-xs">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-[#E8F7F7] text-[#263238] font-semibold border-b border-[#E5E7EB]">
                  <th className="p-2.5">Periode</th>
                  <th className="p-2.5 text-center">BIRDSTRIKE</th>
                  <th className="p-2.5 text-center">OTHERS WILDLIFE STRIKE</th>
                  <th className="p-2.5 text-center">TOTAL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {Object.keys(strikeSummary).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-[#64748B]">
                      Belum ada data Wildlife Strike terdaftar.
                    </td>
                  </tr>
                ) : (
                  (Object.entries(strikeSummary) as [string, { bird: number; other: number; total: number }][]).map(([periode, val]) => (
                    <tr key={periode} className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40 transition">
                      <td className="p-2.5 font-bold text-[#263238]">{periode}</td>
                      <td className="p-2.5 text-center font-bold text-[#B92B1C]">{val.bird}</td>
                      <td className="p-2.5 text-center text-[#64748B]">
                        {val.other > 0 ? val.other : 'NIL'}
                      </td>
                      <td className="p-2.5 text-center font-bold text-[#263238]">{val.total}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Table: Data Wildlife Occurrence */}
        <div className="bg-white rounded-xl p-5 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#263238] flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#0E6B6E]" />
              <span>DATA WILDLIFE OCCURRENCE (Per Bulan)</span>
            </h3>
            <span className="text-[11px] text-[#64748B] font-medium">Laporan Potensi Bahaya</span>
          </div>

          <div className="border border-[#E5E7EB] rounded-xl overflow-hidden text-xs">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-[#E8F7F7] text-[#263238] font-semibold border-b border-[#E5E7EB]">
                  <th className="p-2.5">Periode</th>
                  <th className="p-2.5 text-center">WILDLIFE OCCURRENCE REPORT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {Object.keys(occurrenceSummary).length === 0 ? (
                  <tr>
                    <td colSpan={2} className="p-6 text-center text-[#64748B]">
                      Belum ada data Wildlife Occurrence terdaftar.
                    </td>
                  </tr>
                ) : (
                  Object.entries(occurrenceSummary).map(([periode, val]) => (
                    <tr key={periode} className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40 transition">
                      <td className="p-2.5 font-bold text-[#263238]">{periode}</td>
                      <td className="p-2.5 text-center font-bold text-[#0E6B6E]">{val}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 2: Table Data Pelumpuhan & Relokasi Satwa Liar (Per Bulan) */}
      <div className="bg-white rounded-xl p-5 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
          <div>
            <h3 className="text-sm font-bold text-[#263238] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#9A5B00]" />
              <span>DATA PELUMPUHAN &amp; RELOKASI SATWA LIAR (Akumulasi Ekor &amp; Ragam Spesies)</span>
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Akumulasi total satwa liar yang dilumpuhkan, dievakuasi, dan rincian jenis fauna per bulan
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#9A5B00] bg-[#FFF4E5] border border-[#FCB040]/60 px-2.5 py-1 rounded-full">
            Total Database: {overallPelumpuhanStats.totalEkor} Ekor ({overallPelumpuhanStats.totalKegiatan} Giat)
          </span>
        </div>

        {/* 4 Summary Stat Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#FFF4E5] border border-[#FCB040]/50 rounded-xl p-3 text-center">
            <div className="text-[10px] font-bold text-[#9A5B00] uppercase tracking-wider">Total Dilumpuhkan</div>
            <div className="text-2xl font-black text-[#263238] mt-0.5">
              {overallPelumpuhanStats.totalEkor} <span className="text-xs font-semibold text-[#9A5B00]">Ekor</span>
            </div>
            <div className="text-[10px] text-[#9A5B00] mt-0.5">Seluruh Satwa Terekam</div>
          </div>

          <div className="bg-[#F5F7F9] border border-[#E5E7EB] rounded-xl p-3 text-center">
            <div className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">Total Kegiatan</div>
            <div className="text-2xl font-black text-[#263238] mt-0.5">
              {overallPelumpuhanStats.totalKegiatan} <span className="text-xs font-semibold text-[#64748B]">Giat</span>
            </div>
            <div className="text-[10px] text-[#64748B] mt-0.5">Operasi Lapangan</div>
          </div>

          <div className="bg-[#E8F7F7] border border-[#79CDD0]/50 rounded-xl p-3 text-center">
            <div className="text-[10px] font-bold text-[#0E6B6E] uppercase tracking-wider">Ragam Spesies</div>
            <div className="text-2xl font-black text-[#263238] mt-0.5">
              {overallPelumpuhanStats.speciesBreakdown.length} <span className="text-xs font-semibold text-[#0E6B6E]">Jenis</span>
            </div>
            <div className="text-[10px] text-[#0E6B6E] mt-0.5">Fauna Teridentifikasi</div>
          </div>

          <div className="bg-[#F5F7F9] border border-[#E5E7EB] rounded-xl p-3 text-center">
            <div className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">Spesies Dominan</div>
            <div className="text-sm font-black text-[#263238] truncate mt-1">
              {overallPelumpuhanStats.speciesBreakdown[0]?.species || 'NIL'}
            </div>
            <div className="text-[10px] text-[#64748B] mt-0.5">
              {overallPelumpuhanStats.speciesBreakdown[0] ? `${overallPelumpuhanStats.speciesBreakdown[0].ekor} Ekor` : 'NIL'}
            </div>
          </div>
        </div>

        <div className="border border-[#E5E7EB] rounded-xl overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-[#E8F7F7] text-[#263238] font-semibold border-b border-[#E5E7EB]">
                <th className="p-2.5 whitespace-nowrap">Periode Bulan</th>
                <th className="p-2.5 text-center bg-[#d7f1f1] whitespace-nowrap">TOTAL SATWA DILUMPUHKAN</th>
                <th className="p-2.5 text-center whitespace-nowrap">TOTAL KEGIATAN</th>
                <th className="p-2.5 min-w-[360px]">RINCIAN PER JENIS SATWA LIAR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {pelumpuhanMonthlySummary.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-[#64748B]">
                    Belum ada data pelumpuhan satwa liar terdaftar.
                  </td>
                </tr>
              ) : (
                pelumpuhanMonthlySummary.map((item) => (
                  <tr key={item.ym} className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40 transition">
                    <td className="p-2.5 font-bold text-[#263238] whitespace-nowrap">{item.periode}</td>
                    <td className="p-2.5 text-center font-black text-[#9A5B00] text-sm whitespace-nowrap">
                      <span className="px-2.5 py-1 rounded-full bg-[#FFF4E5] border border-[#FCB040]/60">
                        {item.totalEkor} Ekor
                      </span>
                    </td>
                    <td className="p-2.5 text-center font-bold text-[#263238] whitespace-nowrap">
                      {item.totalKegiatan} Kegiatan
                    </td>
                    <td className="p-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {item.speciesBreakdown.map((s) => (
                          <span
                            key={s.species}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FFF4E5]/80 border border-[#FCB040]/40 text-[11px]"
                          >
                            <span className="font-bold text-[#263238]">{s.species}</span>
                            <span className="font-extrabold text-[#9A5B00] bg-[#FCB040]/30 px-1.5 py-0.2 rounded text-[10px]">
                              {s.ekor} ekor
                            </span>
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {pelumpuhanMonthlySummary.length > 0 && (
              <tfoot className="bg-[#E8F7F7] border-t-2 border-[#79CDD0] font-bold text-[#263238]">
                <tr>
                  <td className="p-2.5 uppercase font-black tracking-wider">
                    TOTAL AKUMULASI SISTEM
                  </td>
                  <td className="p-2.5 text-center font-black text-[#9A5B00] text-sm">
                    <span className="px-3 py-1 rounded-full bg-[#FFF4E5] border border-[#FCB040]">
                      {overallPelumpuhanStats.totalEkor} Ekor
                    </span>
                  </td>
                  <td className="p-2.5 text-center font-black">
                    {overallPelumpuhanStats.totalKegiatan} Kegiatan
                  </td>
                  <td className="p-2.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] text-[#64748B] font-semibold mr-1">
                        {overallPelumpuhanStats.speciesBreakdown.length} Ragam Spesies:
                      </span>
                      {overallPelumpuhanStats.speciesBreakdown.slice(0, 6).map((s) => (
                        <span
                          key={s.species}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#E5E7EB] text-[10px]"
                        >
                          <span className="font-bold text-[#263238]">{s.species}</span>
                          <span className="text-[#9A5B00] font-extrabold">({s.ekor})</span>
                        </span>
                      ))}
                      {overallPelumpuhanStats.speciesBreakdown.length > 6 && (
                        <span className="text-[10px] text-[#64748B] italic">
                          +{overallPelumpuhanStats.speciesBreakdown.length - 6} lainnya
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Row 3: History Akumulasi Bulanan dari Max Count Satwa Liar */}
      <div className="bg-white rounded-xl p-5 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-bold text-[#263238] flex items-center gap-2">
            <Feather className="w-4 h-4 text-[#0E6B6E]" />
            <span>HISTORY AKUMULASI BULANAN DARI MAX COUNT SATWA LIAR</span>
          </h3>
          <span className="text-[11px] text-[#64748B]">Akumulasi bulanan dihitung dari Max Count tiap jenis satwa liar per bulan</span>
        </div>

        <div className="border border-[#E5E7EB] rounded-xl overflow-x-auto text-xs max-h-[500px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#E8F7F7] text-[#263238]">
              <tr className="font-semibold whitespace-nowrap border-b border-[#E5E7EB]">
                <th className="p-2.5 border-r border-[#E5E7EB] min-w-[200px] sticky left-0 bg-[#E8F7F7]">
                  Jenis Satwa
                </th>
                {populationHistory.months.map((m) => (
                  <th key={m} className="p-2.5 text-center border-r border-[#E5E7EB] min-w-[120px]">
                    {m}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {Object.keys(populationHistory.speciesTotals).length === 0 ? (
                <tr>
                  <td
                    colSpan={populationHistory.months.length + 1}
                    className="p-8 text-center text-[#64748B]"
                  >
                    Belum ada data akumulasi satwa yang tersimpan.
                  </td>
                </tr>
              ) : (
                Object.entries(populationHistory.speciesTotals).map(([sp, byMonth], rowIdx) => (
                  <tr key={sp} className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40 transition">
                    <td
                      className={`p-2.5 font-semibold text-[#263238] border-r border-[#E5E7EB] sticky left-0 shadow-[2px_0_4px_rgba(0,0,0,0.03)] ${
                        rowIdx % 2 === 0 ? 'bg-white' : 'bg-[#F9FBFC]'
                      }`}
                    >
                      {sp}
                    </td>
                    {populationHistory.months.map((m) => (
                      <td key={m} className="p-2.5 text-center border-r border-[#E5E7EB]">
                        {byMonth[m] ? (
                          <span className="font-bold text-[#263238]">{byMonth[m]}</span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
            {Object.keys(populationHistory.speciesTotals).length > 0 && (
              <tfoot className="sticky bottom-0 bg-[#E8F7F7] text-[#0E6B6E] font-extrabold border-t-2 border-[#79CDD0]">
                <tr>
                  <td className="p-2.5 sticky left-0 bg-[#E8F7F7] border-r border-[#79CDD0]/40 uppercase tracking-wider text-[11px] text-[#0E6B6E]">
                    TOTAL AKUMULASI BULANAN (DARI MAX COUNT)
                  </td>
                  {populationHistory.months.map((m) => {
                    const monthTotal = Object.values(populationHistory.speciesTotals).reduce(
                      (sum, byMonth) => sum + (byMonth[m] || 0),
                      0
                    );
                    return (
                      <td key={m} className="p-2.5 text-center border-r border-[#79CDD0]/40">
                        <span className="inline-block px-2 py-0.5 rounded bg-white text-[#0E6B6E] border border-[#79CDD0] font-black">
                          {monthTotal} Ekor
                        </span>
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Filter,
  Layers,
  MapPin,
  Plane,
  ShieldAlert,
  Trees,
} from 'lucide-react';
import {
  AppState,
  KKOP_OFFICIAL_DISCLAIMER,
  KKOP_RUNWAYS,
  KkopRunwayCode,
  KkopSurface,
  KkopSurfaceTypeConfig,
} from '../types';
import { buildReportKkopMetadata } from '../utils/kkopGeo';
import { isDateInMonth } from '../utils/calculations';

interface KkopDashboardSummaryProps {
  appState: AppState;
  activeMonth: string;
  surfaces: KkopSurface[];
  configs: KkopSurfaceTypeConfig[];
  selectedKawasanFilter: string;
  onChangeKawasanFilter: (kawasan: string) => void;
  selectedRunwayFilter: string;
  onChangeRunwayFilter: (runway: string) => void;
  onNavigateTab?: (tab: any) => void;
}

interface TaggedReportItem {
  id: string;
  module: 'habitat' | 'occurrence' | 'strike';
  moduleLabel: string;
  nomor: string;
  tanggal: string;
  ringkasan: string;
  lokasi: string;
  kawasanList: string[];
  strictestKawasan: string | null;
  runways: KkopRunwayCode[];
  batasM: number | null;
  datum: string | null;
  versi: string;
}

export const KkopDashboardSummary: React.FC<KkopDashboardSummaryProps> = ({
  appState,
  activeMonth,
  surfaces,
  configs,
  selectedKawasanFilter,
  onChangeKawasanFilter,
  selectedRunwayFilter,
  onChangeRunwayFilter,
  onNavigateTab,
}) => {
  const [filterMonthOnly, setFilterMonthOnly] = useState<boolean>(true);

  const taggedReports: TaggedReportItem[] = useMemo(() => {
    const list: TaggedReportItem[] = [];

    const checkDate = (tgl?: string) => (filterMonthOnly ? isDateInMonth(tgl, activeMonth) : true);

    (appState.habitat || []).forEach((h) => {
      if (!checkDate(h.tanggal)) return;
      const meta =
        h.kkop_info ||
        buildReportKkopMetadata(h.latitude, h.longitude, surfaces);
      if (!meta) return;
      list.push({
        id: h.id,
        module: 'habitat',
        moduleLabel: 'Habitat / Ancaman',
        nomor: h.nomor || h.id,
        tanggal: h.tanggal,
        ringkasan: `${h.kategori || 'temuan'} — ${h.dokumentasi || h.lokasi}`,
        lokasi: h.lokasi,
        kawasanList: meta.kawasan_list,
        strictestKawasan: meta.kawasan_paling_ketat,
        runways: meta.runway_terkait,
        batasM: meta.batas_ketinggian_m,
        datum: meta.datum_acuan,
        versi: meta.versi_kkop,
      });
    });

    (appState.occurrence || []).forEach((o) => {
      if (!checkDate(o.tanggal)) return;
      const meta =
        o.kkop_info ||
        buildReportKkopMetadata(o.latitude, o.longitude, surfaces);
      if (!meta) return;
      list.push({
        id: o.id,
        module: 'occurrence',
        moduleLabel: 'Occurrence (WHR)',
        nomor: o.nomor || o.id,
        tanggal: o.tanggal,
        ringkasan: `${o.jenis} (${o.jumlah || '-'})`,
        lokasi: o.lokasi,
        kawasanList: meta.kawasan_list,
        strictestKawasan: meta.kawasan_paling_ketat,
        runways: meta.runway_terkait,
        batasM: meta.batas_ketinggian_m,
        datum: meta.datum_acuan,
        versi: meta.versi_kkop,
      });
    });

    (appState.strike || []).forEach((s) => {
      if (!checkDate(s.tanggal)) return;
      const meta =
        s.kkop_info ||
        buildReportKkopMetadata(s.latitude, s.longitude, surfaces);
      if (!meta) return;
      list.push({
        id: s.id,
        module: 'strike',
        moduleLabel: 'Strike (WSR)',
        nomor: s.nomor || s.id,
        tanggal: s.tanggal,
        ringkasan: `${s.maskapai} · ${s.jenis_satwa}`,
        lokasi: s.lokasi || s.runway,
        kawasanList: meta.kawasan_list,
        strictestKawasan: meta.kawasan_paling_ketat,
        runways: meta.runway_terkait,
        batasM: meta.batas_ketinggian_m,
        datum: meta.datum_acuan,
        versi: meta.versi_kkop,
      });
    });

    return list;
  }, [appState.habitat, appState.occurrence, appState.strike, surfaces, activeMonth, filterMonthOnly]);

  // Rekap jumlah laporan per kawasan KKOP
  const kawasanSummary = useMemo(() => {
    const counts = new Map<string, number>();
    configs.forEach((c) => counts.set(c.nama, 0));

    taggedReports.forEach((r) => {
      r.kawasanList.forEach((k) => {
        counts.set(k, (counts.get(k) || 0) + 1);
      });
    });

    return Array.from(counts.entries()).map(([nama, jumlah]) => ({ nama, jumlah }));
  }, [taggedReports, configs]);

  // Rekap jumlah laporan per runway KKOP
  const runwaySummary = useMemo(() => {
    const counts: Record<KkopRunwayCode, number> = {
      '06/24': 0,
      '07L/25R': 0,
      '07R/25L': 0,
    };
    taggedReports.forEach((r) => {
      r.runways.forEach((rwy) => {
        if (counts[rwy] !== undefined) counts[rwy]++;
      });
    });
    return KKOP_RUNWAYS.map((rwy) => ({ runway: rwy, jumlah: counts[rwy] }));
  }, [taggedReports]);

  const filteredReports = useMemo(() => {
    return taggedReports.filter((r) => {
      if (selectedKawasanFilter !== 'all') {
        if (!r.kawasanList.includes(selectedKawasanFilter)) return false;
      }
      if (selectedRunwayFilter !== 'all') {
        if (!r.runways.includes(selectedRunwayFilter as KkopRunwayCode)) return false;
      }
      return true;
    });
  }, [taggedReports, selectedKawasanFilter, selectedRunwayFilter]);

  return (
    <section
      id="section-kkop-rekap"
      className="bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 text-base shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] dark:border-slate-800 pb-3">
        <div>
          <h3 className="text-lg font-black text-[#263238] dark:text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#0E6B6E] dark:text-[#79CDD0]" />
            <span>Rekapitulasi Laporan Berbasis Kawasan KKOP &amp; Runway CGK</span>
          </h3>
          <p className="text-sm text-[#64748B] dark:text-slate-300 mt-0.5">
            {KKOP_OFFICIAL_DISCLAIMER}
          </p>
        </div>

        <label className="flex items-center gap-2 font-semibold text-[#263238] dark:text-slate-200 cursor-pointer text-sm">
          <input
            type="checkbox"
            checked={filterMonthOnly}
            onChange={(e) => setFilterMonthOnly(e.target.checked)}
          />
          <span>Hanya Bulan Aktif ({activeMonth})</span>
        </label>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-[#F5F7F9] dark:bg-slate-800/60 p-3.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700">
        <div>
          <label
            htmlFor="kkop-dash-filter-kawasan"
            className="font-bold text-[#263238] dark:text-white flex items-center gap-1.5 mb-1 text-sm"
          >
            <Filter className="w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0]" />
            <span>Filter Kawasan KKOP:</span>
          </label>
          <select
            id="kkop-dash-filter-kawasan"
            value={selectedKawasanFilter}
            onChange={(e) => onChangeKawasanFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-600 bg-white dark:bg-slate-900 font-semibold text-sm text-[#263238]"
          >
            <option value="all">Semua Kawasan KKOP ({taggedReports.length} laporan)</option>
            {kawasanSummary.map((k) => (
              <option key={k.nama} value={k.nama}>
                {k.nama} ({k.jumlah})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="kkop-dash-filter-runway"
            className="font-bold text-[#263238] dark:text-white flex items-center gap-1.5 mb-1 text-sm"
          >
            <Plane className="w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0]" />
            <span>Filter Runway Terkait:</span>
          </label>
          <select
            id="kkop-dash-filter-runway"
            value={selectedRunwayFilter}
            onChange={(e) => onChangeRunwayFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-600 bg-white dark:bg-slate-900 font-semibold text-sm text-[#263238]"
          >
            <option value="all">Semua Runway CGK</option>
            {runwaySummary.map((r) => (
              <option key={r.runway} value={r.runway}>
                Runway {r.runway} ({r.jumlah} laporan)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Rekap Cards: Per Kawasan & Per Runway */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 space-y-2">
          <div className="font-bold text-[#263238] dark:text-white text-sm">
            Jumlah Laporan per Kawasan KKOP:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {kawasanSummary.map((item) => {
              const active = selectedKawasanFilter === item.nama;
              return (
                <button
                  key={item.nama}
                  type="button"
                  onClick={() =>
                    onChangeKawasanFilter(active ? 'all' : item.nama)
                  }
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2 text-sm ${
                    active
                      ? 'bg-[#E8F7F7] border-[#79CDD0] text-[#263238] font-bold'
                      : 'bg-[#F5F7F9] dark:bg-slate-800/50 border-[#E5E7EB] dark:border-slate-700 text-[#263238] dark:text-slate-200 hover:bg-[#E8F7F7]/60'
                  }`}
                >
                  <span className="min-w-0 truncate">{item.nama}</span>
                  <span className="px-2.5 py-0.5 rounded-md bg-[#79CDD0] text-[#263238] font-black shrink-0 tabular-nums">
                    {item.jumlah}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-2">
          <div className="font-bold text-[#263238] dark:text-white text-sm">
            Jumlah Laporan per Runway:
          </div>
          <div className="space-y-2">
            {runwaySummary.map((item) => {
              const active = selectedRunwayFilter === item.runway;
              return (
                <button
                  key={item.runway}
                  type="button"
                  onClick={() =>
                    onChangeRunwayFilter(active ? 'all' : item.runway)
                  }
                  className={`w-full p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2 text-sm ${
                    active
                      ? 'bg-[#E8F7F7] border-[#79CDD0] text-[#263238] font-bold'
                      : 'bg-[#F5F7F9] dark:bg-slate-800/50 border-[#E5E7EB] dark:border-slate-700 text-[#263238] dark:text-slate-200 hover:bg-[#E8F7F7]/60'
                  }`}
                >
                  <span className="flex items-center gap-2 font-bold">
                    <Compass className="w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0]" />
                    <span>Runway {item.runway}</span>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-[#79CDD0] text-[#263238] font-black tabular-nums">
                    {item.jumlah}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Filtered List */}
      <div className="space-y-2">
        <div className="font-bold text-[#263238] dark:text-white text-sm">
          Daftar Laporan Terpetakan KKOP ({filteredReports.length}):
        </div>
        {filteredReports.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#F5F7F9] dark:bg-slate-800/40 border border-[#E5E7EB] dark:border-slate-700 text-[#64748B] text-sm">
            Belum ada laporan dengan koordinat GPS yang cocok dengan filter kawasan/runway ini.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {filteredReports.map((rep) => (
              <div
                key={`${rep.module}-${rep.id}`}
                onClick={() => onNavigateTab?.(rep.module)}
                className="p-3 rounded-xl border border-[#E5E7EB] dark:border-slate-700 hover:border-[#79CDD0] bg-[#F5F7F9]/70 dark:bg-slate-800/40 cursor-pointer transition flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E8F7F7] text-[#0E6B6E] font-bold">
                      {rep.module === 'strike' ? (
                        <AlertTriangle className="w-4 h-4 text-[#F26657]" />
                      ) : rep.module === 'occurrence' ? (
                        <ShieldAlert className="w-4 h-4 text-[#FCB040]" />
                      ) : (
                        <Trees className="w-4 h-4 text-[#A2C02F]" />
                      )}
                      <span>{rep.moduleLabel}</span>
                    </span>
                    <span className="font-mono font-bold text-[#263238] dark:text-white">
                      {rep.nomor}
                    </span>
                    <span className="text-[#64748B]">{rep.tanggal}</span>
                  </div>
                  <div className="text-[#263238] dark:text-slate-200 font-semibold truncate">
                    {rep.ringkasan}
                  </div>
                  <div className="text-[#64748B] flex items-center gap-1.5 flex-wrap">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>{rep.lokasi}</span>
                    {rep.strictestKawasan && (
                      <span>
                        · Kawasan ketat: <strong>{rep.strictestKawasan}</strong> (Batas:{' '}
                        {rep.batasM} m {rep.datum}, Versi: {rep.versi})
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-sm font-bold text-[#0E6B6E] dark:text-[#79CDD0]">
                  {rep.runways.length > 0 ? `Rwy ${rep.runways.join(', ')}` : 'Di luar KKOP'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

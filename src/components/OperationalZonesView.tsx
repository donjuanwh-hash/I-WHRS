import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Compass,
  Filter,
  Info,
  Layers,
  MapPin,
  Settings2,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AppState,
  DEFAULT_KKOP_SURFACE_CONFIGS,
  DEFAULT_OFFICERS,
  MonitoringHabitat,
  OperationalZoneId,
  OperationalZonePolygon,
} from '../types';
import {
  OPERATIONAL_ZONES_CATALOG,
  OPERATIONAL_ZONE_DISCLAIMER,
  ZoneIncidentFilter,
  ZonePeriodFilter,
  computeOperationalZoneAnalytics,
  getOperationalZoneMeta,
} from '../utils/operationalZones';
import { HabitatInteractiveMap } from './HabitatInteractiveMap';

interface OperationalZonesViewProps {
  appState: AppState;
  activeMonth: string;
  isAdmin: boolean;
  onSaveHabitatRecord: (record: MonitoringHabitat) => void;
  onDeleteHabitatRecord?: (id: string) => void;
  onOpenKkopAdmin?: () => void;
  onOpenZoneAdmin?: () => void;
  onLazyLoadKkop?: () => Promise<void> | void;
  isKkopOfflineCache?: boolean;
  kkopCachedAt?: string | null;
}

export const OperationalZonesView: React.FC<OperationalZonesViewProps> = ({
  appState,
  activeMonth,
  isAdmin,
  onSaveHabitatRecord,
  onDeleteHabitatRecord,
  onOpenKkopAdmin,
  onOpenZoneAdmin,
  onLazyLoadKkop,
  isKkopOfflineCache = false,
  kkopCachedAt = null,
}) => {
  const [zoneFilter, setZoneFilter] = useState<OperationalZoneId | 'ALL'>('ALL');
  const [periodFilter, setPeriodFilter] = useState<ZonePeriodFilter>('Tahunan');
  const [speciesFilter, setSpeciesFilter] = useState<string>('ALL');
  const [incidentTypeFilter, setIncidentTypeFilter] = useState<ZoneIncidentFilter>('ALL');
  const [inspectedZoneId, setInspectedZoneId] = useState<OperationalZoneId>('ZONA_1');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [chartMetric, setChartMetric] = useState<
    'observations' | 'occurrences' | 'strikes' | 'mitigations'
  >('observations');

  const officers = appState.officers?.length ? appState.officers : DEFAULT_OFFICERS;
  const polygons: OperationalZonePolygon[] = appState.operationalZonePolygons || [];

  const analytics = useMemo(
    () =>
      computeOperationalZoneAnalytics(appState, {
        zoneFilter,
        periodFilter,
        referenceDate: `${activeMonth}-28`,
        speciesFilter,
        incidentTypeFilter,
      }),
    [appState, zoneFilter, periodFilter, activeMonth, speciesFilter, incidentTypeFilter]
  );

  const displayedZones = useMemo(() => {
    const all =
      analytics.unassignedSummary.patrolCount +
        analytics.unassignedSummary.occurrenceCount +
        analytics.unassignedSummary.strikeCount +
        analytics.unassignedSummary.mitigationCount >
        0 || zoneFilter === 'UNASSIGNED'
        ? [...analytics.zones, analytics.unassignedSummary]
        : analytics.zones;

    if (zoneFilter === 'ALL') return all;
    return all.filter((z) => z.zone_id === zoneFilter);
  }, [analytics, zoneFilter]);

  const inspectedZone = useMemo(() => {
    if (inspectedZoneId === 'UNASSIGNED') return analytics.unassignedSummary;
    return (
      analytics.zones.find((z) => z.zone_id === inspectedZoneId) || analytics.zones[0]
    );
  }, [analytics, inspectedZoneId]);

  const barChartData = useMemo(() => {
    return analytics.zones.map((z) => ({
      zone_id: z.zone_id,
      name: z.shortName.replace('Zona ', 'Z'),
      fullName: z.zone_name,
      color: z.color,
      observations: z.observationCount,
      occurrences: z.occurrenceCount,
      strikes: z.strikeCount,
      mitigations: z.mitigationCount,
      patrols: z.patrolCount,
      coveragePct: z.coveragePct,
    }));
  }, [analytics]);

  const handleZoneSelect = (zId: OperationalZoneId) => {
    setInspectedZoneId(zId);
    setDrawerOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Header & Non-Risk Clarification Banner */}
      <div className="bg-white dark:bg-[#111D2E] border border-[#E5E7EB] dark:border-[#1E334D] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-[#263238] dark:text-white tracking-tight">
                Pembagian 6 Zona Operasional CGK — Peta &amp; Analitik Spasial
              </h1>
              <span className="text-xs font-semibold text-[#0E6B6E] bg-[#E8F7F7] border border-[#79CDD0]/60 px-2.5 py-0.5 rounded-md tabular-nums">
                {analytics.totalEventsAcrossAllZones} Rekaman Terpetakan
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-400">
              Standar klasifikasi wilayah operasional Wildlife Hazard Unit Bandara Soekarno-Hatta (WIII / CGK) · Periode {analytics.periodRange.startDate} s.d. {analytics.periodRange.endDate}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && onOpenZoneAdmin && (
              <button
                type="button"
                onClick={onOpenZoneAdmin}
                className="px-3.5 py-2 rounded-xl bg-[#79CDD0] hover:bg-[#5ebcc0] text-[#123335] font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <Settings2 className="w-4 h-4" />
                <span>Kelola Poligon Resmi Zona 1–6</span>
              </button>
            )}
          </div>
        </div>

        {/* Non-Risk Clarification Banner */}
        <div className="p-3 rounded-xl bg-[#E8F7F7] dark:bg-[#10262A] border border-[#79CDD0]/60 text-xs text-[#0E6B6E] dark:text-[#9FE2E4] flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Klarifikasi Standar Spasial:</strong> {OPERATIONAL_ZONE_DISCLAIMER} Penilaian tingkat risiko keselamatan (Low/Moderate/High/Extreme) tetap merujuk matriks risiko 5×5 pada modul WHR.
          </div>
        </div>

        {/* 6 Master Operational Zones Legend Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
          {OPERATIONAL_ZONES_CATALOG.map((z) => {
            const zStats = analytics.zones.find((item) => item.zone_id === z.zone_id);
            const activeInspect = inspectedZoneId === z.zone_id;
            return (
              <button
                key={z.zone_id}
                type="button"
                onClick={() => handleZoneSelect(z.zone_id)}
                className={`text-left p-3 rounded-xl border transition cursor-pointer flex items-start gap-2.5 ${
                  activeInspect
                    ? 'ring-2 ring-[#0E6B6E] bg-[#F9FBFC] dark:bg-[#152438]'
                    : 'bg-white dark:bg-[#0D1624] hover:bg-[#F9FBFC]'
                }`}
                style={{ borderColor: activeInspect ? z.color : '#E5E7EB' }}
              >
                <span
                  className="w-7 h-7 rounded-lg font-black text-xs flex items-center justify-center shrink-0 tabular-nums mt-0.5"
                  style={{
                    backgroundColor: z.color,
                    color: z.nomor <= 3 ? '#1E293B' : '#FFFFFF',
                  }}
                >
                  Z{z.nomor}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#263238] dark:text-white truncate">
                      {z.zone_name}
                    </span>
                    <span className="text-[11px] font-bold text-[#64748B] tabular-nums shrink-0">
                      {(zStats?.patrolCount || 0) + (zStats?.occurrenceCount || 0) + (zStats?.strikeCount || 0)}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-slate-400 line-clamp-1 mt-0.5">
                    {z.coverage}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-[#64748B] mt-1 tabular-nums">
                    <span>WOR: {zStats?.observationCount || 0}</span>
                    <span>·</span>
                    <span>Occ: {zStats?.occurrenceCount || 0}</span>
                    <span>·</span>
                    <span>Strike: {zStats?.strikeCount || 0}</span>
                    <span>·</span>
                    <span>Mitigasi: {zStats?.mitigationCount || 0}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-Filter Controls */}
      <div className="bg-white dark:bg-[#111D2E] border border-[#E5E7EB] dark:border-[#1E334D] rounded-2xl p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#263238] dark:text-white">
          <Filter className="w-4 h-4 text-[#0E6B6E]" />
          <span>Filter Analitik Spasial:</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
          <select
            aria-label="Filter Zona"
            value={zoneFilter}
            onChange={(e) => {
              const val = e.target.value as OperationalZoneId | 'ALL';
              setZoneFilter(val);
              if (val !== 'ALL') handleZoneSelect(val);
            }}
            className="rounded-xl border border-[#E5E7EB] dark:border-[#1E334D] bg-[#F9FBFC] dark:bg-[#0D1624] px-3 py-1.5 text-xs font-semibold text-[#263238] dark:text-slate-100"
          >
            <option value="ALL">Semua Zona (Zona 1–6)</option>
            {OPERATIONAL_ZONES_CATALOG.map((z) => (
              <option key={z.zone_id} value={z.zone_id}>
                {z.zone_name}
              </option>
            ))}
            <option value="UNASSIGNED">Unassigned Zone (Perlu Verifikasi)</option>
          </select>

          <select
            aria-label="Filter Periode"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as ZonePeriodFilter)}
            className="rounded-xl border border-[#E5E7EB] dark:border-[#1E334D] bg-[#F9FBFC] dark:bg-[#0D1624] px-3 py-1.5 text-xs font-semibold text-[#263238] dark:text-slate-100"
          >
            <option value="Harian">Periode: Harian</option>
            <option value="Mingguan">Periode: Mingguan (7 Hari)</option>
            <option value="Bulanan">Periode: Bulanan ({activeMonth})</option>
            <option value="Tahunan">Periode: Tahunan ({activeMonth.slice(0, 4)})</option>
          </select>

          <select
            aria-label="Filter Jenis Satwa"
            value={speciesFilter}
            onChange={(e) => setSpeciesFilter(e.target.value)}
            className="rounded-xl border border-[#E5E7EB] dark:border-[#1E334D] bg-[#F9FBFC] dark:bg-[#0D1624] px-3 py-1.5 text-xs font-semibold text-[#263238] dark:text-slate-100 max-w-[200px]"
          >
            <option value="ALL">Semua Jenis Satwa</option>
            {analytics.availableSpecies.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Jenis Kejadian"
            value={incidentTypeFilter}
            onChange={(e) => setIncidentTypeFilter(e.target.value as ZoneIncidentFilter)}
            className="rounded-xl border border-[#E5E7EB] dark:border-[#1E334D] bg-[#F9FBFC] dark:bg-[#0D1624] px-3 py-1.5 text-xs font-semibold text-[#263238] dark:text-slate-100"
          >
            <option value="ALL">Semua Modul (WOR + WHR + WSR)</option>
            <option value="WOR">WOR — Sensus Satwa (Peak Count)</option>
            <option value="WHR_HARIAN">WOR — Patroli Harian</option>
            <option value="WHR_OCCURRENCE">WHR — Occurrence Satwa</option>
            <option value="WHR_MITIGASI">WHR — Mitigasi (Pelumpuhan &amp; Habitat)</option>
            <option value="WSR">WSR — Wildlife Strike</option>
          </select>
        </div>
      </div>

      {/* Interactive Map + Zone Inspection Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={drawerOpen ? 'xl:col-span-8' : 'xl:col-span-12'}>
          <HabitatInteractiveMap
            records={appState.habitat || []}
            occurrences={appState.occurrence || []}
            strikes={appState.strike || []}
            pelumpuhan={appState.pelumpuhan || []}
            patrolSessions={appState.patrolSessions || []}
            activeMonth={activeMonth}
            officers={officers}
            isAdmin={isAdmin}
            onSaveRecord={onSaveHabitatRecord}
            onDeleteRecord={onDeleteHabitatRecord}
            kkopSurfaces={appState.kkopSurfaces || []}
            kkopConfigs={appState.kkopConfigs || DEFAULT_KKOP_SURFACE_CONFIGS}
            isKkopOfflineCache={isKkopOfflineCache}
            kkopCachedAt={kkopCachedAt}
            onLazyLoadKkop={onLazyLoadKkop}
            onOpenKkopAdmin={onOpenKkopAdmin}
            operationalZonePolygons={polygons}
            onOpenZoneAdmin={onOpenZoneAdmin}
            defaultShowZonesOverlay={true}
            selectedZoneFilter={zoneFilter === 'ALL' ? inspectedZoneId : zoneFilter}
            onSelectZone={handleZoneSelect}
          />
        </div>

        {/* Zone Inspection Drawer */}
        {drawerOpen && inspectedZone && (
          <div className="xl:col-span-4 bg-white dark:bg-[#111D2E] border border-[#E5E7EB] dark:border-[#1E334D] rounded-2xl shadow-2xs overflow-hidden flex flex-col">
            <div
              className="px-4 py-3.5 border-b border-[#E5E7EB] dark:border-[#1E334D] flex items-start justify-between gap-2"
              style={{ backgroundColor: inspectedZone.softBg }}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: inspectedZone.color }}
                  />
                  <span
                    className="text-[11px] font-bold uppercase tracking-wide"
                    style={{ color: inspectedZone.textColor }}
                  >
                    {inspectedZone.operational_category}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#263238] dark:text-white mt-0.5">
                  {inspectedZone.zone_name}
                </h3>
                <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                  {inspectedZone.coverage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:text-[#263238] cursor-pointer"
                title="Tutup panel inspeksi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[650px] overflow-y-auto">
              {/* Summary Grid */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-[#F9FBFC] dark:bg-[#0D1624] border border-[#E5E7EB] dark:border-[#1E334D]">
                  <div className="text-[10px] font-semibold text-[#64748B]">Patroli</div>
                  <div className="text-base font-black text-[#263238] dark:text-white tabular-nums">
                    {inspectedZone.patrolCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F9FBFC] dark:bg-[#0D1624] border border-[#E5E7EB] dark:border-[#1E334D]">
                  <div className="text-[10px] font-semibold text-[#64748B]">Observasi (WOR)</div>
                  <div className="text-base font-black text-[#0E6B6E] tabular-nums">
                    {inspectedZone.observationCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F9FBFC] dark:bg-[#0D1624] border border-[#E5E7EB] dark:border-[#1E334D]">
                  <div className="text-[10px] font-semibold text-[#64748B]">Populasi Ekor</div>
                  <div className="text-base font-black text-[#263238] dark:text-white tabular-nums">
                    {inspectedZone.totalBirdsObserved}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FFF4E5] border border-[#FCB040]/50">
                  <div className="text-[10px] font-semibold text-[#9A5B00]">Occurrence</div>
                  <div className="text-base font-black text-[#9A5B00] tabular-nums">
                    {inspectedZone.occurrenceCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FFF0EE] border border-[#F26657]/50">
                  <div className="text-[10px] font-semibold text-[#B92B1C]">Strike (WSR)</div>
                  <div className="text-base font-black text-[#B92B1C] tabular-nums">
                    {inspectedZone.strikeCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F2F7E8] border border-[#A2C02F]/50">
                  <div className="text-[10px] font-semibold text-[#4C660C]">Mitigasi</div>
                  <div className="text-base font-black text-[#4C660C] tabular-nums">
                    {inspectedZone.mitigationCount}
                  </div>
                </div>
              </div>

              {/* Species Composition in Inspected Zone */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#263238] dark:text-white">
                  Komposisi Spesies Teramati ({inspectedZone.speciesComposition.length})
                </div>
                {inspectedZone.speciesComposition.length === 0 ? (
                  <div className="text-xs text-[#64748B] py-2">
                    Belum ada catatan spesies pada periode ini.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {inspectedZone.speciesComposition.slice(0, 6).map((sp) => (
                      <div key={sp.species} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[#263238] dark:text-slate-200 truncate">
                            {sp.species}
                          </span>
                          <span className="font-bold text-[#64748B] tabular-nums">
                            {sp.count} ({sp.pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#F5F7F9] dark:bg-[#1E334D] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, sp.pct)}%`,
                              backgroundColor: inspectedZone.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Hotspots & Uncovered Subareas */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#263238] dark:text-white">
                  Titik Hotspot &amp; Cakupan Subarea ({inspectedZone.coveragePct}%)
                </div>
                {inspectedZone.hotspots.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {inspectedZone.hotspots.map((hs) => (
                      <span
                        key={hs.label}
                        className="text-[11px] px-2 py-0.5 rounded bg-[#F5F7F9] dark:bg-[#0D1624] border border-[#E5E7EB] dark:border-[#1E334D] text-[#263238] dark:text-slate-200 tabular-nums"
                      >
                        {hs.label} ({hs.count})
                      </span>
                    ))}
                  </div>
                )}
                {inspectedZone.uncoveredSubareas.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-[#FFF4E5] border border-[#FCB040]/50 text-[11px] text-[#9A5B00]">
                    <div className="font-bold mb-1">
                      Subarea Belum Terpatroli ({inspectedZone.uncoveredSubareas.length}):
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {inspectedZone.uncoveredSubareas.map((sub) => (
                        <span
                          key={sub.subarea_id}
                          className="px-1.5 py-0.5 rounded bg-white/80 border border-[#FCB040]/40 font-medium"
                        >
                          {sub.subarea_id} · {sub.subarea_name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Recent Zone Activity History */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#263238] dark:text-white">
                  Riwayat Aktivitas Zona ({inspectedZone.history.length})
                </div>
                {inspectedZone.history.length === 0 ? (
                  <div className="text-xs text-[#64748B] py-2">
                    Tidak ada aktivitas untuk filter terpilih.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {inspectedZone.history.slice(0, 8).map((h) => (
                      <div
                        key={h.id}
                        className="p-2 rounded-xl bg-[#F9FBFC] dark:bg-[#0D1624] border border-[#E5E7EB] dark:border-[#1E334D] text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-1 font-bold text-[#263238] dark:text-white">
                          <span>
                            {h.pillar} · {h.moduleLabel}
                          </span>
                          <span className="text-[#64748B] tabular-nums">{h.tanggal}</span>
                        </div>
                        <div className="text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                          {h.summary}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {!drawerOpen && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-[#E8F7F7] border border-[#79CDD0] text-[#0E6B6E] font-bold text-xs cursor-pointer"
          >
            Buka Panel Inspeksi Zona ({getOperationalZoneMeta(inspectedZoneId).shortName})
          </button>
        </div>
      )}

      {/* Uncovered Subareas & Unassigned Verification Alert Strip */}
      {(analytics.uncoveredZonesAlertList.length > 0 ||
        analytics.unassignedSummary.patrolCount +
          analytics.unassignedSummary.occurrenceCount +
          analytics.unassignedSummary.strikeCount +
          analytics.unassignedSummary.mitigationCount >
          0) && (
        <div className="bg-[#FFF4E5] border border-[#FCB040]/60 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#9A5B00]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">
                Pemantauan Cakupan Subarea &amp; Verifikasi Zona
              </div>
              <div>
                {analytics.uncoveredZonesAlertList.length > 0 && (
                  <span>
                    Zona dengan subarea belum tercover pada periode ini:{' '}
                    {analytics.uncoveredZonesAlertList
                      .map((u) => `${getOperationalZoneMeta(u.zone_id).legacyId} (${u.uncoveredSubareas.length} subarea)`)
                      .join(', ')}
                    .{' '}
                  </span>
                )}
                {analytics.unassignedSummary.patrolCount +
                  analytics.unassignedSummary.occurrenceCount +
                  analytics.unassignedSummary.strikeCount +
                  analytics.unassignedSummary.mitigationCount >
                  0 && (
                  <span>
                    Terdapat{' '}
                    <strong className="tabular-nums">
                      {analytics.unassignedSummary.patrolCount +
                        analytics.unassignedSummary.occurrenceCount +
                        analytics.unassignedSummary.strikeCount +
                        analytics.unassignedSummary.mitigationCount}
                    </strong>{' '}
                    rekaman berstatus <strong>Unassigned Zone</strong> yang memerlukan verifikasi koordinat/lokasi.
                  </span>
                )}
              </div>
            </div>
          </div>
          {analytics.unassignedSummary.patrolCount +
            analytics.unassignedSummary.occurrenceCount +
            analytics.unassignedSummary.strikeCount +
            analytics.unassignedSummary.mitigationCount >
            0 && (
            <button
              type="button"
              onClick={() => handleZoneSelect('UNASSIGNED')}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#FCB040] text-[#9A5B00] font-bold text-xs cursor-pointer"
            >
              Periksa Unassigned Zone
            </button>
          )}
        </div>
      )}

      {/* Analytics Charts Grid (Exact 6 InJourney Operational Zone Colors) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Aktivitas & Insiden per Zona */}
        <div className="bg-white dark:bg-[#111D2E] border border-[#E5E7EB] dark:border-[#1E334D] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#263238] dark:text-white flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[#0E6B6E]" />
                <span>Distribusi Aktivitas &amp; Kejadian per Zona (1–6)</span>
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Warna batang sesuai kode area operasional Zona 1–6
              </p>
            </div>
            <div className="flex items-center gap-1">
              {[
                { key: 'observations', label: 'WOR' },
                { key: 'occurrences', label: 'Occ' },
                { key: 'strikes', label: 'Strike' },
                { key: 'mitigations', label: 'Mitigasi' },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setChartMetric(m.key as any)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                    chartMetric === m.key
                      ? 'bg-[#79CDD0] border-[#79CDD0] text-[#263238]'
                      : 'bg-[#F9FBFC] border-[#E5E7EB] text-[#64748B]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  formatter={(value: any) => [value, chartMetric.toUpperCase()]}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                />
                <Bar dataKey={chartMetric} radius={[6, 6, 0, 0]}>
                  {barChartData.map((entry) => (
                    <Cell key={entry.zone_id} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Patrol Frequency & Subarea Coverage */}
        <div className="bg-white dark:bg-[#111D2E] border border-[#E5E7EB] dark:border-[#1E334D] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">
          <div>
            <h3 className="text-sm font-bold text-[#263238] dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#4C660C]" />
              <span>Frekuensi Patroli &amp; Cakupan Subarea (%)</span>
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Memantau keterlibatan patroli di seluruh subarea Zona 1–6
            </p>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="patrols" name="Jumlah Patroli" fill="#2878A8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="coveragePct" name="Cakupan Subarea (%)" fill="#A2C02F" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: Tren Bulanan per Zona (6 Exact Zone Colors) */}
        <div className="bg-white dark:bg-[#111D2E] border border-[#E5E7EB] dark:border-[#1E334D] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3 lg:col-span-2">
          <div>
            <h3 className="text-sm font-bold text-[#263238] dark:text-white flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-[#0E6B6E]" />
              <span>Tren Aktivitas &amp; Insiden Bulanan per Zona (1–6)</span>
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Perbandingan dinamika bulanan antar 6 Zona Operasional
            </p>
          </div>

          <div className="h-64">
            {analytics.monthlyTrendMatrix.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
                Belum ada histori bulanan pada filter periode ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={analytics.monthlyTrendMatrix}
                  margin={{ top: 8, right: 16, left: -10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {OPERATIONAL_ZONES_CATALOG.map((z) => (
                    <Line
                      key={z.zone_id}
                      type="monotone"
                      dataKey={z.zone_id}
                      name={z.shortName}
                      stroke={z.color}
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Cross-Zone Comparison Table */}
      <div className="bg-white dark:bg-[#111D2E] border border-[#E5E7EB] dark:border-[#1E334D] rounded-2xl shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] dark:border-[#1E334D] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#263238] dark:text-white">
              Tabel Perbandingan Lintas Zona (Zona 1–6)
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Klik baris zona untuk memeriksa komposisi spesies, hotspot, dan subarea di panel inspeksi
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#F5F7F9] dark:bg-[#0D1624] text-[#64748B] border-b border-[#E5E7EB] dark:border-[#1E334D]">
                <th className="text-left px-4 py-2.5 font-bold">Zona Operasional</th>
                <th className="text-left px-3 py-2.5 font-bold">Kategori</th>
                <th className="text-right px-3 py-2.5 font-bold">Patroli</th>
                <th className="text-right px-3 py-2.5 font-bold">WOR (Ekor)</th>
                <th className="text-right px-3 py-2.5 font-bold">Occurrence</th>
                <th className="text-right px-3 py-2.5 font-bold">Strike</th>
                <th className="text-right px-3 py-2.5 font-bold">Mitigasi</th>
                <th className="text-right px-3 py-2.5 font-bold">Cakupan Subarea</th>
                <th className="text-left px-4 py-2.5 font-bold">Spesies Dominan</th>
              </tr>
            </thead>
            <tbody>
              {displayedZones.map((z) => (
                <tr
                  key={z.zone_id}
                  onClick={() => handleZoneSelect(z.zone_id)}
                  className={`border-b border-[#E5E7EB]/60 dark:border-[#1E334D] cursor-pointer transition ${
                    inspectedZoneId === z.zone_id
                      ? 'bg-[#E8F7F7]/60 dark:bg-[#133238]/60'
                      : 'hover:bg-[#F9FBFC] dark:hover:bg-[#152438]'
                  }`}
                >
                  <td className="px-4 py-2.5 font-bold text-[#263238] dark:text-white">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: z.color }}
                      />
                      <span>{z.zone_name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[#64748B]">{z.operational_category}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                    {z.patrolCount}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    <span className="font-bold text-[#0E6B6E]">{z.observationCount}</span>{' '}
                    <span className="text-[#64748B]">({z.totalBirdsObserved})</span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#9A5B00] tabular-nums">
                    {z.occurrenceCount}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#B92B1C] tabular-nums">
                    {z.strikeCount}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#4C660C] tabular-nums">
                    {z.mitigationCount}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                    {z.subareasTotal > 0
                      ? `${z.subareasCovered}/${z.subareasTotal} (${z.coveragePct}%)`
                      : '-'}
                  </td>
                  <td className="px-4 py-2.5 text-[#263238] dark:text-slate-200">
                    {z.speciesComposition[0]
                      ? `${z.speciesComposition[0].species} (${z.speciesComposition[0].count})`
                      : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

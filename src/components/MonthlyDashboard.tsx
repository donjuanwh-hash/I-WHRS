import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Route,
  AlertTriangle,
  Feather,
  TrendingUp,
  CheckCircle2,
  AlertOctagon,
  Compass,
  FileSpreadsheet,
  Layers,
  Sparkles,
  Info,
  Activity,
  Printer,
  Download,
  Calendar,
  ArrowRight,
  Truck,
  Plus,
  CloudSun,
  Wind,
  CloudRain,
  Eye,
  WifiOff,
} from 'lucide-react';
import {
  exportDashboardToExcel,
  exportDashboardToPdf,
} from '../utils/pageExportHandler';
import { generateIcaoExecutivePdf } from '../utils/icaoExecutivePdf';
import { WeatherCorrelationSection } from './WeatherCorrelationSection';
import { OperationalHourlyHeatmap } from './OperationalHourlyHeatmap';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  AppState,
  BULAN_ID,
  AIRPORT_ZONES,
  DEFAULT_KKOP_SURFACE_CONFIGS,
  DEFAULT_OFFICERS,
  KkopSurface,
  KkopSurfaceTypeConfig,
  MonitoringHabitat,
  OperationalZoneId,
  OperationalZonePolygon,
  WeatherAlertThresholdConfig,
  WeatherApiBundle,
  WeatherObservation,
  isMorningShift,
} from '../types';
import {
  formatMonthYear,
  isDateInMonth,
  getPelumpuhanSummary,
  getMonthlyPeakCountSummary,
} from '../utils/calculations';
import { HabitatInteractiveMap } from './HabitatInteractiveMap';
import { KkopDashboardSummary } from './KkopDashboardSummary';
import { evaluateWeatherWildlifeAlert } from '../utils/weatherWiii';
import {
  OPERATIONAL_ZONES_CATALOG,
  UNASSIGNED_ZONE_META,
  resolveRecordAllZones,
  resolveRecordPrimaryZone,
} from '../utils/operationalZones';

interface MonthlyDashboardProps {
  appState: AppState;
  activeMonth: string;
  onMonthChange?: (month: string) => void;
  onSelectTab: (tab: any) => void;
  onOpenAutoInput: () => void;
  onExportExcel: () => void;
  onOpenIcaoExecutive?: () => void;
  onOpenMonthlyReportJson?: () => void;
  // KKOP & Dashboard Map props
  kkopSurfaces?: KkopSurface[];
  kkopConfigs?: KkopSurfaceTypeConfig[];
  isKkopOfflineCache?: boolean;
  kkopCachedAt?: string | null;
  onLazyLoadKkop?: () => Promise<void> | void;
  onOpenKkopAdmin?: () => void;
  operationalZonePolygons?: OperationalZonePolygon[];
  onOpenZoneAdmin?: () => void;
  onSaveHabitatRecord?: (rec: MonitoringHabitat) => void;
  onDeleteHabitatRecord?: (id: string) => void;
  isAdmin?: boolean;
  // Weather WIII props
  weatherBundle?: WeatherApiBundle | null;
  weatherHistory?: WeatherObservation[];
  weatherThresholds?: WeatherAlertThresholdConfig | null;
  onRefreshWeather?: () => void;
}

export const MonthlyDashboard: React.FC<MonthlyDashboardProps> = ({
  appState,
  activeMonth,
  onMonthChange,
  onSelectTab,
  onOpenAutoInput,
  onExportExcel,
  onOpenIcaoExecutive,
  onOpenMonthlyReportJson,
  kkopSurfaces = [],
  kkopConfigs = DEFAULT_KKOP_SURFACE_CONFIGS,
  isKkopOfflineCache = false,
  kkopCachedAt = null,
  onLazyLoadKkop,
  onOpenKkopAdmin,
  operationalZonePolygons = [],
  onOpenZoneAdmin,
  onSaveHabitatRecord,
  onDeleteHabitatRecord,
  isAdmin = false,
  weatherBundle = null,
  weatherHistory = [],
  weatherThresholds = null,
  onRefreshWeather,
}) => {
  const [estimatedMovements] = useState<number>(30000);
  const [selectedKawasanFilter, setSelectedKawasanFilter] = useState<string>('all');
  const [selectedRunwayFilter, setSelectedRunwayFilter] = useState<string>('all');

  // Filter records by active month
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
  const populasiBulan = useMemo(
    () => appState.populasi.filter((r) => isDateInMonth(r.tanggal, activeMonth)),
    [appState.populasi, activeMonth]
  );

  // High-level Metrics
  const totalPatroli = harianBulan.length;
  const patroliPagi = harianBulan.filter((r) => isMorningShift(r.shift)).length;
  const patroliMalam = harianBulan.filter((r) => !isMorningShift(r.shift)).length;

  // Akumulasi Satwa Liar Dilumpuhkan & Relokasi
  const pelumpuhanSummary = useMemo(() => {
    return getPelumpuhanSummary(pelumpuhanBulan);
  }, [pelumpuhanBulan]);
  const totalPelumpuhanEkor = pelumpuhanSummary.totalEkor;
  const totalPelumpuhanKegiatan = pelumpuhanSummary.totalKegiatan;

  const totalStrike = strikeBulan.length;
  const birdStrikes = strikeBulan.filter(
    (r) =>
      (r.jenis_satwa || '').toLowerCase().includes('burung') ||
      (r.jenis_satwa || '').toLowerCase().includes('bird') ||
      !r.jenis_satwa
  ).length;
  const damagingStrikes = strikeBulan.filter((r) => r.kerusakan === 'Yes').length;

  // ICAO Wildlife Strike Rate per 10,000 movements
  const strikeRate =
    estimatedMovements > 0 ? ((totalStrike / estimatedMovements) * 10000).toFixed(2) : '0.00';

  // Completion Rate (% Closed)
  const closedHarian = harianBulan.filter((r) => r.status === 'Closed').length;
  const closureRate = totalPatroli > 0 ? Math.round((closedHarian / totalPatroli) * 100) : 100;

  // Akumulasi Tiap Jenis Satwa Liar secara Bulanan dari Max Count Tiap Jenis Satwa Liar
  const populationSummary = useMemo(() => {
    return getMonthlyPeakCountSummary(appState.populasi, activeMonth);
  }, [appState.populasi, activeMonth]);

  const totalMonthlyMaxCount = populationSummary.totalMonthlyMaxCount;
  const observedSpeciesCount = populationSummary.speciesStats.filter((s) => s.maxCount > 0).length;

  // Top Species Distribution berdasarkan Max Count Bulanan
  const topSpeciesData = useMemo(() => {
    return populationSummary.speciesStats
      .filter((s) => s.maxCount > 0)
      .slice(0, 7)
      .map((s) => ({
        name: s.species,
        count: s.maxCount,
        percent: s.percentageOfMaxCount,
        date: s.maxCountDate,
      }));
  }, [populationSummary]);

  // Six Operational Zones Distribution (Area Operasional — bukan tingkat risiko)
  const zoneStats = useMemo(() => {
    const map: Record<
      OperationalZoneId,
      {
        zoneId: OperationalZoneId;
        zone: string;
        shortLabel: string;
        color: string;
        inspections: number;
        strikes: number;
        occurrences: number;
        mitigations: number;
      }
    > = {
      ZONA_1: {
        zoneId: 'ZONA_1',
        zone: OPERATIONAL_ZONES_CATALOG[0].zone_name,
        shortLabel: 'Zona 1',
        color: OPERATIONAL_ZONES_CATALOG[0].color,
        inspections: 0,
        strikes: 0,
        occurrences: 0,
        mitigations: 0,
      },
      ZONA_2: {
        zoneId: 'ZONA_2',
        zone: OPERATIONAL_ZONES_CATALOG[1].zone_name,
        shortLabel: 'Zona 2',
        color: OPERATIONAL_ZONES_CATALOG[1].color,
        inspections: 0,
        strikes: 0,
        occurrences: 0,
        mitigations: 0,
      },
      ZONA_3: {
        zoneId: 'ZONA_3',
        zone: OPERATIONAL_ZONES_CATALOG[2].zone_name,
        shortLabel: 'Zona 3',
        color: OPERATIONAL_ZONES_CATALOG[2].color,
        inspections: 0,
        strikes: 0,
        occurrences: 0,
        mitigations: 0,
      },
      ZONA_4: {
        zoneId: 'ZONA_4',
        zone: OPERATIONAL_ZONES_CATALOG[3].zone_name,
        shortLabel: 'Zona 4',
        color: OPERATIONAL_ZONES_CATALOG[3].color,
        inspections: 0,
        strikes: 0,
        occurrences: 0,
        mitigations: 0,
      },
      ZONA_5: {
        zoneId: 'ZONA_5',
        zone: OPERATIONAL_ZONES_CATALOG[4].zone_name,
        shortLabel: 'Zona 5',
        color: OPERATIONAL_ZONES_CATALOG[4].color,
        inspections: 0,
        strikes: 0,
        occurrences: 0,
        mitigations: 0,
      },
      ZONA_6: {
        zoneId: 'ZONA_6',
        zone: OPERATIONAL_ZONES_CATALOG[5].zone_name,
        shortLabel: 'Zona 6',
        color: OPERATIONAL_ZONES_CATALOG[5].color,
        inspections: 0,
        strikes: 0,
        occurrences: 0,
        mitigations: 0,
      },
      UNASSIGNED: {
        zoneId: 'UNASSIGNED',
        zone: UNASSIGNED_ZONE_META.zone_name,
        shortLabel: 'Unassigned',
        color: UNASSIGNED_ZONE_META.color,
        inspections: 0,
        strikes: 0,
        occurrences: 0,
        mitigations: 0,
      },
    };

    harianBulan.forEach((r) => {
      const zones = resolveRecordAllZones(r, operationalZonePolygons);
      zones.forEach((zId) => {
        if (map[zId]) map[zId].inspections += 1;
      });
    });

    strikeBulan.forEach((r) => {
      const res = resolveRecordPrimaryZone(r, operationalZonePolygons);
      if (map[res.zone_id]) map[res.zone_id].strikes += 1;
    });

    occurrenceBulan.forEach((r) => {
      const res = resolveRecordPrimaryZone(r, operationalZonePolygons);
      if (map[res.zone_id]) map[res.zone_id].occurrences += 1;
    });

    pelumpuhanBulan.forEach((r) => {
      const zones = resolveRecordAllZones(r, operationalZonePolygons);
      zones.forEach((zId) => {
        if (map[zId]) map[zId].mitigations += 1;
      });
    });

    return Object.values(map)
      .filter(
        (d) =>
          d.zoneId !== 'UNASSIGNED' ||
          d.inspections + d.strikes + d.occurrences + d.mitigations > 0
      )
      .map((data) => ({
        ...data,
        total: data.inspections + data.strikes + data.occurrences + data.mitigations,
      }));
  }, [harianBulan, strikeBulan, occurrenceBulan, pelumpuhanBulan, operationalZonePolygons]);

  // 5x5 Risk Matrix distribution
  const riskMatrix = useMemo(() => {
    const initialMatrix: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
    const residualMatrix: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));

    harianBulan.forEach((r) => {
      const pAwal = Math.min(Math.max(Number(r.risiko_awal_p) || 3, 1), 5);
      const sAwal = Math.min(Math.max(Number(r.risiko_awal_s) || 3, 1), 5);
      initialMatrix[5 - pAwal][sAwal - 1]++;

      const pAkhir = Math.min(Math.max(Number(r.risiko_akhir_p) || 1, 1), 5);
      const sAkhir = Math.min(Math.max(Number(r.risiko_akhir_s) || 2, 1), 5);
      residualMatrix[5 - pAkhir][sAkhir - 1]++;
    });

    return { initialMatrix, residualMatrix };
  }, [harianBulan]);

  // Monthly Comparison Trend (Last 4 Months)
  const monthlyTrendData = useMemo(() => {
    const monthsBack = 4;
    const result = [];
    const now = new Date();
    for (let i = monthsBack - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = d.toISOString().slice(0, 7);
      const [y, m] = ym.split('-');
      const label = `${BULAN_ID[Number(m) - 1].slice(0, 3)} '${y.slice(2)}`;

      const hCount = appState.harian.filter((r) => isDateInMonth(r.tanggal, ym)).length;
      const sCount = appState.strike.filter((r) => isDateInMonth(r.tanggal, ym)).length;
      const oCount = appState.occurrence.filter((r) => isDateInMonth(r.tanggal, ym)).length;
      const pRecords = appState.pelumpuhan.filter((r) => isDateInMonth(r.tanggal, ym));
      const pSummary = getPelumpuhanSummary(pRecords);

      result.push({
        name: label,
        patroli: hCount,
        pelumpuhan: pSummary.totalEkor,
        occurrence: oCount,
        strike: sCount,
      });
    }
    return result;
  }, [appState]);

  const COLORS = ['#79CDD0', '#FCB040', '#A2C02F', '#F26657', '#0E6B6E', '#D98A1E', '#56B5B8'];

  // Current real-world month string for "Bulan Berjalan"
  const currentMonthStr = useMemo(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  }, []);

  return (
    <div className="space-y-4 pb-8">
      {/* 1. DATA TOOLBAR RAMPING */}
      <div className="bg-white dark:bg-slate-900 rounded-xl p-2.5 sm:px-3.5 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] flex flex-wrap items-center justify-between gap-2 min-h-12">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-[#263238] dark:text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-[#0E6B6E] dark:text-[#79CDD0] flex-shrink-0" />
            <span className="font-semibold hidden sm:inline">Periode:</span>
            <input
              type="month"
              value={activeMonth}
              onChange={(e) => onMonthChange?.(e.target.value)}
              className="h-8 px-2.5 bg-[#F5F7F9] dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700 rounded-lg text-xs font-semibold text-[#263238] dark:text-slate-200 focus:outline-none focus:border-[#79CDD0]"
            />
          </div>

          <button
            type="button"
            onClick={() => onMonthChange?.(currentMonthStr)}
            className={`h-8 px-2.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
              activeMonth === currentMonthStr
                ? 'bg-[#E8F7F7] dark:bg-teal-950/40 border-[#79CDD0] dark:border-teal-700 text-[#0E6B6E] dark:text-[#79CDD0] font-semibold'
                : 'bg-white dark:bg-slate-800 border-[#E5E7EB] dark:border-slate-700 text-[#64748B] dark:text-slate-300 hover:bg-[#F5F7F9]'
            }`}
          >
            Bulan Berjalan
          </button>

          <button
            type="button"
            onClick={() => onMonthChange?.('2026-09')}
            className={`h-8 px-2.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
              activeMonth === '2026-09'
                ? 'bg-[#E8F7F7] dark:bg-teal-950/40 border-[#79CDD0] dark:border-teal-700 text-[#0E6B6E] dark:text-[#79CDD0] font-semibold'
                : 'bg-white dark:bg-slate-800 border-[#E5E7EB] dark:border-slate-700 text-[#64748B] dark:text-slate-300 hover:bg-[#F5F7F9]'
            }`}
            title="Tampilkan data simulasi aktif September 2026"
          >
            Data September
          </button>
        </div>

        {/* 1-Line Ringkasan Periode */}
        <div className="text-xs text-[#64748B] dark:text-slate-400 font-medium truncate tabular-nums">
          <span>{totalPatroli} patroli</span>
          <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
          <span>{occurrenceBulan.length} occurrence</span>
          <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
          <span className={totalStrike > 0 ? 'text-[#B92B1C] dark:text-[#F26657] font-bold' : ''}>
            {totalStrike} strike
          </span>
          <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
          <span>{observedSpeciesCount} checklist satwa</span>
        </div>
      </div>

      {/* 1B. LIVE WEATHER WIII & WILDLIFE ALERT SUMMARY STRIP (Soft Turquoise #E8F7F7 Corporate Card) */}
      {(() => {
        const obs =
          weatherBundle?.current ||
          (weatherHistory.length > 0 ? { ...weatherHistory[0], isCachedFallback: true } : null);
        const evalAlert = evaluateWeatherWildlifeAlert(obs, weatherThresholds);
        const isDisconnected = weatherBundle && !weatherBundle.ok;

        return (
          <div className="bg-[#E8F7F7] dark:bg-slate-900 rounded-xl p-3 sm:px-4 border border-[#79CDD0]/60 dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-[#79CDD0]/50 text-[#0E6B6E] dark:text-[#79CDD0] flex items-center justify-center flex-shrink-0 shadow-2xs">
                {isDisconnected && !obs ? (
                  <WifiOff className="w-4 h-4 text-[#F26657]" />
                ) : (
                  <CloudSun className="w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-[#263238] dark:text-white">
                    Cuaca WIII (Soekarno-Hatta)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      evalAlert.level === 'ALERT'
                        ? 'bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/50'
                        : evalAlert.level === 'WARNING'
                        ? 'bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50'
                        : evalAlert.level === 'UNCONFIGURED'
                        ? 'bg-white text-[#0E6B6E] border border-[#79CDD0]/50'
                        : 'bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50'
                    }`}
                  >
                    Alert: {evalAlert.level}
                  </span>
                  <span className="text-[10px] font-semibold text-[#64748B] dark:text-slate-400">
                    {weatherBundle?.sourceLabel || obs?.sourceDetail || (isDisconnected ? 'API Terputus' : 'Memuat...')}
                  </span>
                </div>
                <div className="text-[11px] text-[#263238]/85 dark:text-slate-300 truncate mt-0.5 tabular-nums">
                  {obs ? (
                    <>
                      <strong>{obs.temperatureC ?? '-'}°C</strong> · {obs.weatherDescriptionId || obs.weatherCondition} · Angin{' '}
                      <strong>{obs.windSpeedKt ?? '-'} kt</strong> ({obs.windDirectionCardinal}) · Hujan{' '}
                      <strong>{obs.rainfallMm ?? 0} mm</strong> · Vis{' '}
                      <strong>{obs.visibilityKm ?? '-'} km</strong> · Update {obs.fetchedAtWib}
                    </>
                  ) : (
                    <span>
                      {weatherBundle?.errorMessage || 'Mengambil data meteorologi BMKG / METAR WIII...'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0 self-end lg:self-center">
              {onRefreshWeather && (
                <button
                  type="button"
                  onClick={onRefreshWeather}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-[#79CDD0]/60 dark:border-slate-700 text-[11px] font-semibold text-[#0E6B6E] dark:text-slate-300 hover:bg-white/80 cursor-pointer"
                >
                  Refresh
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectTab('weather')}
                className="px-3 py-1.5 rounded-lg bg-[#79CDD0] hover:bg-[#62BFC3] text-[#263238] text-xs font-semibold flex items-center gap-1 transition cursor-pointer shadow-2xs"
              >
                <span>Buka Weather Monitoring</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* 2. HERO "MONITORING & PELAPORAN" */}
      <div className="bg-white dark:bg-slate-900 rounded-xl p-3.5 sm:p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-[#E5E7EB] dark:border-slate-800 pb-2.5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#263238] dark:text-white tracking-tight">
              Monitoring &amp; Pelaporan Sisi Udara
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Operasional keselamatan satwa liar Bandara Soekarno-Hatta (CGK) · Periode {formatMonthYear(activeMonth)}
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#4A5D0E] dark:text-[#A2C02F] bg-[#F2F7E8] dark:bg-lime-950/30 border border-[#A2C02F]/40 px-2.5 py-1 rounded-lg flex items-center gap-1.5 self-start sm:self-auto">
            <span className="w-1.5 h-1.5 rounded-full bg-[#A2C02F] inline-block" />
            Siaga 24/7 Aktif
          </span>
        </div>

        {/* 4-Column Action Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {/* Action 1: Input Patroli Harian */}
          <button
            type="button"
            onClick={() => onSelectTab('harian')}
            className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#E8F7F7]/80 dark:bg-teal-950/30 border border-[#79CDD0]/50 dark:border-teal-900/60 hover:bg-[#E8F7F7] hover:border-[#79CDD0] text-left transition cursor-pointer min-h-[44px]"
          >
            <div className="w-8 h-8 rounded-lg bg-[#79CDD0] text-[#263238] flex items-center justify-center flex-shrink-0 shadow-2xs">
              <Route className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#263238] dark:text-teal-200 truncate">
                Patroli Harian
              </div>
              <div className="text-[10px] text-[#0E6B6E] dark:text-teal-400 truncate">
                WOR · Log Patroli
              </div>
            </div>
          </button>

          {/* Action 2: Lapor Occurrence */}
          <button
            type="button"
            onClick={() => onSelectTab('occurrence')}
            className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#FFF4E5]/85 dark:bg-amber-950/30 border border-[#FCB040]/50 dark:border-amber-900/60 hover:bg-[#FFF4E5] hover:border-[#FCB040] text-left transition cursor-pointer min-h-[44px]"
          >
            <div className="w-8 h-8 rounded-lg bg-[#FCB040] text-[#263238] flex items-center justify-center flex-shrink-0 shadow-2xs">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#263238] dark:text-amber-200 truncate">
                Lapor Occurrence
              </div>
              <div className="text-[10px] text-[#9A5B00] dark:text-amber-400 truncate">
                WHR · Potensi Bahaya
              </div>
            </div>
          </button>

          {/* Action 3: Lapor Wildlife Strike */}
          <button
            type="button"
            onClick={() => onSelectTab('strike')}
            className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#FFF0EE]/85 dark:bg-red-950/30 border border-[#F26657]/50 dark:border-red-900/60 hover:bg-[#FFF0EE] hover:border-[#F26657] text-left transition cursor-pointer min-h-[44px]"
          >
            <div className="w-8 h-8 rounded-lg bg-[#F26657] text-white flex items-center justify-center flex-shrink-0 shadow-2xs">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#263238] dark:text-red-200 truncate">
                Wildlife Strike
              </div>
              <div className="text-[10px] text-[#B92B1C] dark:text-red-400 truncate">
                WSR · Lapor Langsung
              </div>
            </div>
          </button>

          {/* Action 4: Check Sensus & Populasi */}
          <button
            type="button"
            onClick={() => onSelectTab('populasi')}
            className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F2F7E8]/85 dark:bg-lime-950/30 border border-[#A2C02F]/50 dark:border-lime-900/60 hover:bg-[#F2F7E8] hover:border-[#A2C02F] text-left transition cursor-pointer min-h-[44px]"
          >
            <div className="w-8 h-8 rounded-lg bg-[#A2C02F] text-[#263238] flex items-center justify-center flex-shrink-0 shadow-2xs">
              <Feather className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#263238] dark:text-lime-200 truncate">
                Sensus Satwa
              </div>
              <div className="text-[10px] text-[#4A5D0E] dark:text-lime-400 truncate">
                Populasi Peak Count
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* 3. TIGA PILAR PELAPORAN WILDLIFE HAZARD (WOR — WHR — WSR) */}
      <div id="section-tiga-pilar" className="bg-white dark:bg-slate-900 rounded-xl p-3.5 sm:p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-[#263238] dark:text-slate-200">
          <span className="uppercase tracking-wider text-[11px] text-[#64748B]">
            Prinsip Pelaporan Wildlife Hazard (ICAO Doc 9137)
          </span>
          <span className="text-[11px] text-[#64748B] font-normal hidden sm:inline">
            Tiap modul mandiri dan tidak saling menghambat
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          {/* WOR */}
          <div
            onClick={() => onSelectTab('harian')}
            className="p-3 rounded-xl border border-[#79CDD0]/50 dark:border-teal-900/50 bg-[#E8F7F7]/65 dark:bg-teal-950/20 hover:border-[#79CDD0] transition cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#79CDD0] text-[#263238]">
                WOR
              </span>
              <span className="text-[11px] font-bold text-[#0E6B6E] dark:text-[#79CDD0] tabular-nums">
                {totalPatroli} Patroli · {totalMonthlyMaxCount} Peak
              </span>
            </div>
            <div className="font-semibold text-[#263238] dark:text-white text-[12px]">
              Wildlife Observation Report
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-slate-300 leading-snug">
              <strong>Patroli Harian</strong> adalah WOR; <strong>Sensus Satwa</strong> menghitung populasi harian &amp; bulanan berdasarkan <em>peak count</em>.
            </p>
          </div>

          {/* WHR */}
          <div
            onClick={() => onSelectTab('occurrence')}
            className="p-3 rounded-xl border border-[#FCB040]/50 dark:border-amber-900/50 bg-[#FFF4E5]/70 dark:bg-amber-950/20 hover:border-[#FCB040] transition cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#FCB040] text-[#263238]">
                WHR
              </span>
              <span className="text-[11px] font-bold text-[#9A5B00] dark:text-[#FCB040] tabular-nums">
                {occurrenceBulan.length} Occ · {closureRate}% Tuntas
              </span>
            </div>
            <div className="font-semibold text-[#263238] dark:text-white text-[12px]">
              Wildlife Hazard Report
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-slate-300 leading-snug">
              Hazard <strong>tidak harus</strong> berakhir jadi strike. Intervensi aktif memutus rantai risiko 5x5.
            </p>
          </div>

          {/* WSR */}
          <div
            onClick={() => onSelectTab('strike')}
            className="p-3 rounded-xl border border-[#F26657]/50 dark:border-red-900/50 bg-[#FFF0EE]/70 dark:bg-red-950/20 hover:border-[#F26657] transition cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#F26657] text-white">
                WSR
              </span>
              <span className="text-[11px] font-bold text-[#B92B1C] dark:text-[#F26657] tabular-nums">
                {totalStrike} Kejadian (Rate: {strikeRate})
              </span>
            </div>
            <div className="font-semibold text-[#263238] dark:text-white text-[12px]">
              Wildlife Strike Report
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-slate-300 leading-snug">
              Strike dilaporkan <strong>secara langsung</strong> tanpa menunggu laporan lain untuk investigasi cepat.
            </p>
          </div>
        </div>
      </div>

      {/* 4. KPI STATS GRID (6 Corporate White Cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        {/* KPI 1: Patroli Harian */}
        <div
          onClick={() => onSelectTab('harian')}
          className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-[#E5E7EB] dark:border-slate-800 border-t-[3px] border-t-[#79CDD0] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#64748B] mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Patroli</span>
            <div className="w-7 h-7 rounded-lg bg-[#E8F7F7] dark:bg-teal-950/60 flex items-center justify-center text-[#0E6B6E] dark:text-[#79CDD0]">
              <Route className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#263238] dark:text-white tabular-nums">{totalPatroli}</div>
          <div className="text-[10px] text-[#64748B] dark:text-slate-400 mt-1 truncate tabular-nums">
            Pagi {patroliPagi} · Malam {patroliMalam}
          </div>
        </div>

        {/* KPI 2: Satwa Dilumpuhkan */}
        <div
          onClick={() => onSelectTab('pelumpuhan')}
          className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-[#E5E7EB] dark:border-slate-800 border-t-[3px] border-t-[#FCB040] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#64748B] mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Dilumpuhkan</span>
            <div className="w-7 h-7 rounded-lg bg-[#FFF4E5] dark:bg-amber-950/60 flex items-center justify-center text-[#9A5B00] dark:text-[#FCB040]">
              <ShieldAlert className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#263238] dark:text-white tabular-nums">
            {totalPelumpuhanEkor} <span className="text-xs font-semibold text-[#64748B]">ekor</span>
          </div>
          <div className="text-[10px] text-[#64748B] dark:text-slate-400 mt-1 truncate tabular-nums">
            {totalPelumpuhanKegiatan} kegiatan
          </div>
        </div>

        {/* KPI 3: Strike */}
        <div
          onClick={() => onSelectTab('strike')}
          className={`bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-[#E5E7EB] dark:border-slate-800 border-t-[3px] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] hover:shadow-md transition cursor-pointer ${
            totalStrike > 0 ? 'border-t-[#F26657]' : 'border-t-[#A2C02F]'
          }`}
        >
          <div className="flex items-center justify-between text-[#64748B] mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Strike</span>
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${totalStrike > 0 ? 'bg-[#FFF0EE] dark:bg-red-950/60 text-[#B92B1C] dark:text-[#F26657]' : 'bg-[#F2F7E8] dark:bg-lime-950/60 text-[#4A5D0E] dark:text-[#A2C02F]'}`}>
              <AlertTriangle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#263238] dark:text-white tabular-nums">{totalStrike}</div>
          <div className="text-[10px] text-[#64748B] dark:text-slate-400 mt-1 truncate tabular-nums">
            Burung {birdStrikes} · Rusak {damagingStrikes}
          </div>
        </div>

        {/* KPI 4: Strike Rate */}
        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-[#E5E7EB] dark:border-slate-800 border-t-[3px] border-t-[#79CDD0] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] hover:shadow-md transition">
          <div className="flex items-center justify-between text-[#64748B] mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Strike Rate</span>
            <div className="w-7 h-7 rounded-lg bg-[#E8F7F7] dark:bg-teal-950/60 flex items-center justify-center text-[#0E6B6E] dark:text-[#79CDD0]">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#263238] dark:text-white tabular-nums">{strikeRate}</div>
          <div className="text-[10px] text-[#64748B] dark:text-slate-400 mt-1 truncate">
            / 10k pergerakan
          </div>
        </div>

        {/* KPI 5: Closure Rate */}
        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-[#E5E7EB] dark:border-slate-800 border-t-[3px] border-t-[#A2C02F] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] hover:shadow-md transition">
          <div className="flex items-center justify-between text-[#64748B] mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Mitigasi</span>
            <div className="w-7 h-7 rounded-lg bg-[#F2F7E8] dark:bg-lime-950/60 flex items-center justify-center text-[#4A5D0E] dark:text-[#A2C02F]">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#4A5D0E] dark:text-[#A2C02F] tabular-nums">{closureRate}%</div>
          <div className="text-[10px] text-[#64748B] dark:text-slate-400 mt-1 truncate tabular-nums">
            {closedHarian} tuntas dari {totalPatroli}
          </div>
        </div>

        {/* KPI 6: Satwa Teramati (Max Count) */}
        <div
          onClick={() => onSelectTab('populasi')}
          className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-[#E5E7EB] dark:border-slate-800 border-t-[3px] border-t-[#79CDD0] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#64748B] mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Satwa Teramati</span>
            <div className="w-7 h-7 rounded-lg bg-[#E8F7F7] dark:bg-teal-950/60 flex items-center justify-center text-[#0E6B6E] dark:text-[#79CDD0]">
              <Feather className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#263238] dark:text-white tabular-nums">
            {totalMonthlyMaxCount} <span className="text-xs font-semibold text-[#64748B]">ekor</span>
          </div>
          <div className="text-[10px] text-[#64748B] dark:text-slate-400 mt-1 truncate tabular-nums">
            {observedSpeciesCount} jenis satwa
          </div>
        </div>
      </div>

      {/* 5. SECTIONS: Satwa Dilumpuhkan & Populasi Max Count */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* Satwa Dilumpuhkan & Relokasi */}
        <div className="bg-white dark:bg-slate-900 rounded-xl p-3.5 sm:p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-slate-800 pb-2">
            <div>
              <h3 className="text-sm font-bold text-[#263238] dark:text-white flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-[#FCB040]" />
                <span>Satwa Dilumpuhkan &amp; Relokasi</span>
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                Total {totalPelumpuhanEkor} ekor dari {totalPelumpuhanKegiatan} operasi
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('pelumpuhan')}
              className="text-xs text-[#0E6B6E] dark:text-[#79CDD0] hover:underline font-semibold cursor-pointer"
            >
              Lihat Detail →
            </button>
          </div>

          {pelumpuhanSummary.speciesBreakdown.length === 0 ? (
            <div className="py-2 text-center text-xs text-[#64748B] italic">
              0 data kegiatan pelumpuhan satwa liar pada periode ini.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {pelumpuhanSummary.speciesBreakdown.map((item) => (
                <div
                  key={item.species}
                  className="p-2 rounded-lg bg-[#FFF4E5]/70 dark:bg-slate-800/80 border border-[#FCB040]/40 dark:border-slate-700/60 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-[#263238] dark:text-slate-200 truncate">
                    {item.species}
                  </span>
                  <span className="font-bold text-[#9A5B00] dark:text-[#FCB040] ml-1 tabular-nums">
                    {item.ekor} ekor
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Akumulasi Max Count Populasi */}
        <div className="bg-white dark:bg-slate-900 rounded-xl p-3.5 sm:p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-slate-800 pb-2">
            <div>
              <h3 className="text-sm font-bold text-[#263238] dark:text-white flex items-center gap-1.5">
                <Feather className="w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0]" />
                <span>Populasi Satwa (Max Count)</span>
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                Puncak observasi bulanan · {observedSpeciesCount} jenis satwa aktif
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('populasi')}
              className="text-xs text-[#0E6B6E] dark:text-[#79CDD0] hover:underline font-semibold cursor-pointer"
            >
              Lihat Sensus →
            </button>
          </div>

          {observedSpeciesCount === 0 ? (
            <div className="py-2 text-center text-xs text-[#64748B] italic">
              0 data sensus populasi satwa liar pada periode ini.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {populationSummary.speciesStats
                .filter((s) => s.maxCount > 0)
                .slice(0, 6)
                .map((stat) => (
                  <div
                    key={stat.species}
                    className="p-2 rounded-lg bg-[#E8F7F7]/80 dark:bg-slate-800/80 border border-[#79CDD0]/40 dark:border-slate-700/60 flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-[#263238] dark:text-slate-200 truncate" title={stat.species}>
                      {stat.species}
                    </span>
                    <span className="font-bold text-[#0E6B6E] dark:text-[#79CDD0] ml-1 tabular-nums">
                      {stat.maxCount} ekor
                    </span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* 6. CHARTS: Tren Aktivitas & Top 7 Species */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Tren Aktivitas Bar Chart */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-4 rounded-xl border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-xs font-bold text-[#263238] dark:text-white uppercase tracking-wider">
                Tren Operasional (4 Bulan)
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Patroli, pelumpuhan, occurrence, dan strike
              </p>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrendData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 10, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: '10px',
                    color: '#263238',
                    fontSize: '11px',
                    padding: '8px 12px',
                    boxShadow: '0 4px 14px rgba(38,50,56,0.08)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '6px' }} />
                <Bar dataKey="patroli" name="Patroli" fill="#79CDD0" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pelumpuhan" name="Pelumpuhan" fill="#FCB040" radius={[4, 4, 0, 0]} />
                <Bar dataKey="occurrence" name="Occurrence" fill="#A2C02F" radius={[4, 4, 0, 0]} />
                <Bar dataKey="strike" name="Strike" fill="#F26657" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top 7 Species Bar Chart */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-4 rounded-xl border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-xs font-bold text-[#263238] dark:text-white uppercase tracking-wider">
                7 Spesies Paling Sering Teramati
              </h3>
              <p className="text-[11px] text-[#64748B]">Max Count tertinggi bulan ini</p>
            </div>
            <Feather className="w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0]" />
          </div>

          {topSpeciesData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[#64748B] py-6 italic">
              0 data sensus spesies di bulan ini.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topSpeciesData} layout="vertical" margin={{ top: 5, right: 15, left: 35, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E5E7EB" />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} />
                  <YAxis dataKey="name" type="category" tick={{ fontSize: 10, fill: '#263238' }} width={85} />
                  <Tooltip
                    formatter={(value: any) => [`${value} Ekor`, 'Max Count']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      borderRadius: '10px',
                      color: '#263238',
                      fontSize: '11px',
                      boxShadow: '0 4px 14px rgba(38,50,56,0.08)',
                    }}
                  />
                  <Bar dataKey="count" name="Max Count" fill="#79CDD0" radius={[0, 4, 4, 0]}>
                    {topSpeciesData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* 7. Heatmap & Korelasi Cuaca Sections */}
      <OperationalHourlyHeatmap appState={appState} activeMonth={activeMonth} />
      <WeatherCorrelationSection
        appState={appState}
        activeMonth={activeMonth}
        weatherObservations={weatherHistory}
        onOpenWeatherMonitoring={() => onSelectTab('weather')}
      />

      {/* 8. Matriks Risiko 5x5 & Peta Hotspot Airside */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Matriks Risiko 5x5 */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 p-4 rounded-xl border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-xs font-bold text-[#263238] dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <AlertOctagon className="w-4 h-4 text-[#FCB040]" />
                <span>Matriks Risiko ICAO SMS (5x5)</span>
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Abu Gelap = Awal Temuan · Hijau = Kondisi Akhir Mitigasi
              </p>
            </div>
          </div>

          <div className="mt-2 overflow-x-auto">
            <div className="min-w-[320px]">
              <div className="grid grid-cols-6 gap-1 text-[10px] text-center font-bold text-[#64748B] mb-1">
                <div className="text-right pr-2">Likelihood</div>
                <div>1 (Negl)</div>
                <div>2 (Min)</div>
                <div>3 (Maj)</div>
                <div>4 (Haz)</div>
                <div>5 (Cat)</div>
              </div>

              {[5, 4, 3, 2, 1].map((pVal, rowIdx) => (
                <div key={pVal} className="grid grid-cols-6 gap-1 mb-1 items-center">
                  <div className="text-[10px] font-bold text-[#64748B] dark:text-slate-400 text-right pr-2">
                    {pVal}
                  </div>
                  {[1, 2, 3, 4, 5].map((sVal, colIdx) => {
                    const score = pVal * sVal;
                    let cellBg = 'bg-[#F2F7E8] dark:bg-lime-950/30 border-[#A2C02F]/40 text-[#4A5D0E]';
                    if (score >= 15) cellBg = 'bg-[#FFF0EE] dark:bg-red-950/30 border-[#F26657]/50 text-[#B92B1C]';
                    else if (score >= 10) cellBg = 'bg-[#FFF4E5] dark:bg-orange-950/30 border-[#FCB040]/50 text-[#9A5B00]';
                    else if (score >= 5) cellBg = 'bg-[#E8F7F7] dark:bg-teal-950/30 border-[#79CDD0]/50 text-[#0E6B6E]';

                    const initialCount = riskMatrix.initialMatrix[rowIdx][colIdx];
                    const residualCount = riskMatrix.residualMatrix[rowIdx][colIdx];

                    return (
                      <div
                        key={sVal}
                        className={`h-9 rounded-lg border p-0.5 flex flex-col justify-between items-center text-[9px] ${cellBg}`}
                        title={`P:${pVal} x S:${sVal} = Skor ${score}`}
                      >
                        <span className="opacity-70">{score}</span>
                        <div className="flex items-center gap-1 font-bold">
                          {initialCount > 0 && (
                            <span className="bg-[#263238] text-white rounded px-1 text-[8px]">
                              {initialCount}
                            </span>
                          )}
                          {residualCount > 0 && (
                            <span className="bg-[#A2C02F] text-[#263238] rounded px-1 text-[8px]">
                              {residualCount}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sebaran 6 Zona Operasional CGK */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 p-4 rounded-xl border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] flex flex-col">
          <div className="flex items-center justify-between mb-2 gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#263238] dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0]" />
                <span>Sebaran 6 Zona Operasional CGK</span>
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Klasifikasi area operasional (bukan tingkat risiko) · Patroli, WHR, WSR &amp; Mitigasi
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('zona-operasional')}
              className="px-2.5 py-1 rounded-lg bg-[#E8F7F7] hover:bg-[#D4F0F1] text-[#0E6B6E] border border-[#79CDD0]/60 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <span>Analitik 6 Zona</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-1.5 flex-1 overflow-y-auto max-h-[260px] pr-1 text-xs">
            {zoneStats.map((item) => (
              <div
                key={item.zoneId}
                onClick={() => onSelectTab('zona-operasional')}
                className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-800 flex items-center justify-between hover:bg-[#F5F7F9] dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="font-semibold text-[#263238] dark:text-slate-200 truncate max-w-[220px]">
                    {item.zone}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] tabular-nums shrink-0">
                  {item.strikes > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-[#F26657] text-white font-bold">
                      {item.strikes} Strike
                    </span>
                  )}
                  <span className="text-[#64748B]">
                    {item.inspections} patroli · {item.occurrences} occ · {item.mitigations} mit
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 8B. PETA DASHBOARD INTERAKTIF & LAYER KKOP CGK + 6 ZONA OPERASIONAL */}
      <HabitatInteractiveMap
        records={appState.habitat || []}
        occurrences={appState.occurrence || []}
        strikes={appState.strike || []}
        pelumpuhan={appState.pelumpuhan || []}
        patrolSessions={appState.patrolSessions || []}
        activeMonth={activeMonth}
        officers={appState.officers || DEFAULT_OFFICERS}
        isAdmin={isAdmin}
        onSaveRecord={(rec) => onSaveHabitatRecord?.(rec)}
        onDeleteRecord={onDeleteHabitatRecord}
        kkopSurfaces={kkopSurfaces}
        kkopConfigs={kkopConfigs}
        isKkopOfflineCache={isKkopOfflineCache}
        kkopCachedAt={kkopCachedAt}
        onLazyLoadKkop={onLazyLoadKkop}
        onOpenKkopAdmin={onOpenKkopAdmin}
        operationalZonePolygons={operationalZonePolygons}
        onOpenZoneAdmin={onOpenZoneAdmin}
        onSelectZone={() => onSelectTab('zona-operasional')}
        selectedKawasanFilter={selectedKawasanFilter}
        selectedRunwayFilter={selectedRunwayFilter}
      />

      <KkopDashboardSummary
        appState={appState}
        activeMonth={activeMonth}
        surfaces={kkopSurfaces}
        configs={kkopConfigs}
        selectedKawasanFilter={selectedKawasanFilter}
        onChangeKawasanFilter={setSelectedKawasanFilter}
        selectedRunwayFilter={selectedRunwayFilter}
        onChangeRunwayFilter={setSelectedRunwayFilter}
        onNavigateTab={onSelectTab}
      />

      {/* Hidden button IDs for compatibility with automated scripts / previous tests */}
      <div className="hidden" aria-hidden="true">
        <button id="btn-nav-to-trend-ai" onClick={() => onSelectTab('tren-analisis')}>Tren AI</button>
        <button id="btn-download-icao-pdf-direct" onClick={() => generateIcaoExecutivePdf(appState, { activeMonth, estimatedMovements })}>ICAO PDF</button>
        {onOpenIcaoExecutive && <button id="btn-open-icao-modal" onClick={onOpenIcaoExecutive}>Preview ICAO</button>}
        {onOpenMonthlyReportJson && <button id="btn-open-monthly-report-json" onClick={onOpenMonthlyReportJson}>Draft JSON</button>}
      </div>

      {/* 9. THIN FOOTER */}
      <footer className="pt-3 border-t border-[#E5E7EB] dark:border-slate-800 text-[11px] text-[#64748B] dark:text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-1">
        <div>
          Standar Operasional: <strong>ICAO Doc 9137 Part 3</strong> (Wildlife Control &amp; Reduction) &amp; <strong>CASR 139</strong>.
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#A2C02F] inline-block" />
          <span>Sistem WHU Terkoneksi · InJourney Airports CGK</span>
        </div>
      </footer>
    </div>
  );
};

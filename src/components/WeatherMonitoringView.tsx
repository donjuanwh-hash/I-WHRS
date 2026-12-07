import React, { useMemo, useState } from 'react';
import {
  CloudRain,
  CloudSun,
  CloudLightning,
  Sun,
  Wind,
  Droplets,
  Gauge,
  Eye,
  Cloud,
  Thermometer,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  WifiOff,
  Radio,
  Compass,
  Settings,
  Clock,
  Calendar,
  TrendingUp,
  Info,
  Feather,
  ShieldAlert,
  Navigation,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart,
  Line,
  Bar,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  AppState,
  WeatherAlertThresholdConfig,
  WeatherApiBundle,
  WeatherObservation,
} from '../types';
import {
  WIII_REFERENCE,
  buildWeatherWildlifeCorrelationDetail,
  cardinalToIndonesianLabel,
  computeWindRoseData,
  evaluateWeatherWildlifeAlert,
  formatWibDateTime,
  formatWibTime,
  knotsToKmh,
} from '../utils/weatherWiii';
import { WindRoseChart } from './WindRoseChart';
import { WeatherAlertConfigModal } from './WeatherAlertConfigModal';
import { formatMonthYear } from '../utils/calculations';

interface WeatherMonitoringViewProps {
  bundle: WeatherApiBundle | null;
  history: WeatherObservation[];
  thresholds: WeatherAlertThresholdConfig | null | undefined;
  isLoading: boolean;
  autoRefreshMinutes: 10 | 15;
  onChangeAutoRefreshMinutes: (mins: 10 | 15) => void;
  nextRefreshInSec: number;
  onManualRefresh: () => Promise<void> | void;
  onSaveThresholds: (cfg: WeatherAlertThresholdConfig) => Promise<void> | void;
  appState: AppState;
  activeMonth: string;
  isAdmin: boolean;
  adminEmail: string;
  onSelectTab: (tab: any) => void;
}

type TrendRange = '24h' | '7d' | '30d' | 'all';

export const WeatherMonitoringView: React.FC<WeatherMonitoringViewProps> = ({
  bundle,
  history,
  thresholds,
  isLoading,
  autoRefreshMinutes,
  onChangeAutoRefreshMinutes,
  nextRefreshInSec,
  onManualRefresh,
  onSaveThresholds,
  appState,
  activeMonth,
  isAdmin,
  adminEmail,
  onSelectTab,
}) => {
  const [trendRange, setTrendRange] = useState<TrendRange>('7d');
  const [forecastMode, setForecastMode] = useState<'24h' | '7d'>('24h');
  const [isConfigOpen, setIsConfigOpen] = useState<boolean>(false);
  const [showMetarRaw, setShowMetarRaw] = useState<boolean>(true);

  const currentObs: WeatherObservation | null = useMemo(() => {
    if (bundle?.current) return bundle.current;
    if (history.length > 0) {
      return {
        ...history[0],
        isCachedFallback: true,
        connectionStatus: bundle?.connectionStatus || 'disconnected',
      };
    }
    return null;
  }, [bundle, history]);

  const alertEval = useMemo(
    () => evaluateWeatherWildlifeAlert(currentObs, thresholds),
    [currentObs, thresholds]
  );

  const windRose = useMemo(
    () => computeWindRoseData(history, currentObs),
    [history, currentObs]
  );

  const correlationMatrix = useMemo(
    () => buildWeatherWildlifeCorrelationDetail(history, appState, activeMonth),
    [history, appState, activeMonth]
  );

  const filteredTrendHistory = useMemo(() => {
    const nowMs = Date.now();
    const cutoffMap: Record<TrendRange, number> = {
      '24h': 24 * 3600 * 1000,
      '7d': 7 * 24 * 3600 * 1000,
      '30d': 30 * 24 * 3600 * 1000,
      all: Infinity,
    };
    const cutoff = cutoffMap[trendRange];

    const list = [...history]
      .filter((item) => {
        if (!Number.isFinite(cutoff)) return true;
        const ts = new Date(item.timestampIso || item.fetchedAtIso).getTime();
        return Number.isFinite(ts) && nowMs - ts <= cutoff;
      })
      .sort(
        (a, b) =>
          new Date(a.timestampIso || a.fetchedAtIso).getTime() -
          new Date(b.timestampIso || b.fetchedAtIso).getTime()
      );

    return list.map((obs) => ({
      timeLabel: formatWibTime(obs.timestampIso || obs.fetchedAtIso).replace(' WIB', ''),
      fullTimeWib: obs.observedAtWib || formatWibDateTime(obs.timestampIso || obs.fetchedAtIso),
      temp: obs.temperatureC,
      humidity: obs.humidityPct,
      windKt: obs.windSpeedKt,
      gustKt: obs.windGustKt,
      rainfallMm: obs.rainfallMm,
      visibilityKm: obs.visibilityKm,
      pressureHpa: obs.pressureHpa,
      source: obs.source,
    }));
  }, [history, trendRange]);

  const countdownLabel = useMemo(() => {
    const m = Math.floor(nextRefreshInSec / 60);
    const s = nextRefreshInSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [nextRefreshInSec]);

  const connectionStatus = bundle?.connectionStatus || (currentObs ? 'disconnected' : 'error');

  const statusBadge = useMemo(() => {
    if (connectionStatus === 'connected') {
      return {
        label: 'API Terhubung (Live)',
        cls: 'bg-[#F2F7E8] dark:bg-lime-950/40 text-[#4A5D0E] dark:text-[#A2C02F] border-[#A2C02F]/50 dark:border-lime-800',
        dot: 'bg-[#A2C02F]',
      };
    }
    if (connectionStatus === 'degraded') {
      return {
        label: 'Mode Fallback Aktif',
        cls: 'bg-[#FFF4E5] dark:bg-amber-950/40 text-[#9A5B00] dark:text-[#FCB040] border-[#FCB040]/50 dark:border-amber-800',
        dot: 'bg-[#FCB040]',
      };
    }
    return {
      label: 'Koneksi API Terputus',
      cls: 'bg-[#FFF0EE] dark:bg-red-950/40 text-[#B92B1C] dark:text-[#F26657] border-[#F26657]/50 dark:border-red-800',
      dot: 'bg-[#F26657]',
    };
  }, [connectionStatus]);

  const alertStyles = useMemo(() => {
    switch (alertEval.level) {
      case 'ALERT':
        return {
          container: 'bg-[#FFF0EE] dark:bg-red-950/35 border-[#F26657]/50 dark:border-red-800 border-l-4 border-l-[#F26657]',
          badge: 'bg-[#F26657] text-white',
          title: 'text-[#B92B1C] dark:text-red-200',
        };
      case 'WARNING':
        return {
          container: 'bg-[#FFF4E5] dark:bg-amber-950/35 border-[#FCB040]/50 dark:border-amber-800 border-l-4 border-l-[#FCB040]',
          badge: 'bg-[#FCB040] text-[#263238]',
          title: 'text-[#9A5B00] dark:text-amber-200',
        };
      case 'UNCONFIGURED':
        return {
          container: 'bg-[#E8F7F7] dark:bg-slate-800/70 border-[#79CDD0]/60 dark:border-slate-700 border-l-4 border-l-[#79CDD0]',
          badge: 'bg-[#79CDD0] text-[#263238]',
          title: 'text-[#263238] dark:text-slate-100',
        };
      default:
        return {
          container: 'bg-[#F2F7E8] dark:bg-lime-950/30 border-[#A2C02F]/50 dark:border-lime-800 border-l-4 border-l-[#A2C02F]',
          badge: 'bg-[#A2C02F] text-[#263238]',
          title: 'text-[#4A5D0E] dark:text-lime-200',
        };
    }
  }, [alertEval.level]);

  const parameterCards = [
    {
      label: 'Temperature',
      value: currentObs?.temperatureC !== null && currentObs?.temperatureC !== undefined ? `${currentObs.temperatureC}` : '-',
      unit: '°C',
      sub: currentObs?.dewpointC !== null && currentObs?.dewpointC !== undefined ? `Dewpoint: ${currentObs.dewpointC}°C` : 'Suhu Udara Permukaan',
      icon: Thermometer,
      accent: 'text-[#B92B1C] bg-[#FFF0EE] dark:bg-red-950/40',
    },
    {
      label: 'Relative Humidity',
      value: currentObs?.humidityPct !== null && currentObs?.humidityPct !== undefined ? `${currentObs.humidityPct}` : '-',
      unit: '%',
      sub: 'Kelembaban Udara Relatif',
      icon: Droplets,
      accent: 'text-[#0E6B6E] bg-[#E8F7F7] dark:bg-teal-950/40',
    },
    {
      label: 'Wind Speed',
      value: currentObs?.windSpeedKt !== null && currentObs?.windSpeedKt !== undefined ? `${currentObs.windSpeedKt}` : '-',
      unit: 'kt',
      sub: currentObs?.windSpeedKt !== null && currentObs?.windSpeedKt !== undefined ? `${knotsToKmh(currentObs.windSpeedKt)} km/jam` : 'Kecepatan Angin',
      icon: Wind,
      accent: 'text-[#0E6B6E] bg-[#E8F7F7] dark:bg-teal-950/40',
    },
    {
      label: 'Wind Direction',
      value:
        currentObs?.windDirectionDeg !== null && currentObs?.windDirectionDeg !== undefined
          ? `${Math.round(currentObs.windDirectionDeg)}°`
          : currentObs?.windDirectionCardinal || '-',
      unit: currentObs?.windDirectionCardinal || '',
      sub: currentObs?.windDirectionCardinal ? cardinalToIndonesianLabel(currentObs.windDirectionCardinal) : 'Arah Angin Datang',
      icon: Compass,
      accent: 'text-[#0E6B6E] bg-[#E8F7F7] dark:bg-teal-950/40',
    },
    {
      label: 'Wind Gust',
      value: currentObs?.windGustKt !== null && currentObs?.windGustKt !== undefined ? `${currentObs.windGustKt}` : '0 / Nihil',
      unit: currentObs?.windGustKt !== null && currentObs?.windGustKt !== undefined ? 'kt' : '',
      sub: 'Hembusan Angin Puncak',
      icon: Navigation,
      accent: 'text-[#9A5B00] bg-[#FFF4E5] dark:bg-amber-950/40',
    },
    {
      label: 'Rainfall',
      value: currentObs?.rainfallMm !== null && currentObs?.rainfallMm !== undefined ? `${currentObs.rainfallMm}` : '-',
      unit: 'mm',
      sub: 'Presipitasi / Curah Hujan',
      icon: CloudRain,
      accent: 'text-[#0E6B6E] bg-[#E8F7F7] dark:bg-teal-950/40',
    },
    {
      label: 'Visibility',
      value: currentObs?.visibilityM !== null && currentObs?.visibilityM !== undefined ? `${currentObs.visibilityM}` : '-',
      unit: 'm',
      sub: currentObs?.visibilityKm !== null && currentObs?.visibilityKm !== undefined ? `${currentObs.visibilityKm} km jarak pandang` : 'Jarak Pandang Horizontal',
      icon: Eye,
      accent: 'text-[#4A5D0E] bg-[#F2F7E8] dark:bg-lime-950/40',
    },
    {
      label: 'Cloud Coverage',
      value: currentObs?.cloudCoveragePct !== null && currentObs?.cloudCoveragePct !== undefined ? `${currentObs.cloudCoveragePct}%` : '-',
      unit: currentObs?.cloudOktas !== null && currentObs?.cloudOktas !== undefined ? `(${currentObs.cloudOktas}/8 oktas)` : '',
      sub: 'Tutupan Awan Langit',
      icon: Cloud,
      accent: 'text-[#64748B] bg-[#F5F7F9] dark:bg-slate-800',
    },
    {
      label: 'Atmospheric Pressure',
      value: currentObs?.pressureHpa !== null && currentObs?.pressureHpa !== undefined ? `${currentObs.pressureHpa}` : '-',
      unit: 'hPa',
      sub: 'Tekanan Udara QNH / MSLP',
      icon: Gauge,
      accent: 'text-[#0E6B6E] bg-[#E8F7F7] dark:bg-teal-950/40',
    },
    {
      label: 'Weather Condition',
      value: currentObs?.weatherDescriptionId || currentObs?.weatherCondition || '-',
      unit: '',
      sub: 'Deskripsi Cuaca Aktual',
      icon: CloudSun,
      accent: 'text-[#0E6B6E] bg-[#E8F7F7] dark:bg-teal-950/40',
    },
    {
      label: 'Thunderstorm',
      value: currentObs ? (currentObs.thunderstorm ? 'Yes' : 'No') : '-',
      unit: currentObs?.thunderstorm ? '(TS Aktif)' : '(Tidak Ada)',
      sub: 'Indikasi Aktivitas Badai Petir',
      icon: CloudLightning,
      accent: currentObs?.thunderstorm
        ? 'text-[#B92B1C] bg-[#FFF0EE] dark:bg-red-950/60'
        : 'text-[#4A5D0E] bg-[#F2F7E8] dark:bg-lime-950/40',
    },
  ];

  return (
    <div className="space-y-4 pb-8">
      {/* TOP CONTROL & STATUS HEADER */}
      <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] flex items-center justify-center flex-shrink-0 shadow-2xs">
              <CloudSun className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold text-[#263238] dark:text-white tracking-tight">
                  Weather Monitoring — Bandara Soekarno-Hatta (WIII / CGK)
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadge.cls}`}
                >
                  <span className={`w-2 h-2 rounded-full ${statusBadge.dot}`} />
                  {statusBadge.label}
                </span>
              </div>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                {WIII_REFERENCE.location} · Koordinat {WIII_REFERENCE.latitude}, {WIII_REFERENCE.longitude} · Zona Waktu: <strong>Asia/Jakarta (WIB)</strong>
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-[#F5F7F9] dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700 rounded-lg px-2.5 h-8 text-xs">
              <Clock className="w-3.5 h-3.5 text-[#0E6B6E] dark:text-[#79CDD0]" />
              <span className="text-[#64748B] dark:text-slate-400">Auto:</span>
              <select
                value={autoRefreshMinutes}
                onChange={(e) => onChangeAutoRefreshMinutes(Number(e.target.value) === 15 ? 15 : 10)}
                className="bg-transparent font-bold text-[#263238] dark:text-white focus:outline-none cursor-pointer"
                aria-label="Interval Auto Refresh Cuaca"
              >
                <option value={10}>10 mnt</option>
                <option value={15}>15 mnt</option>
              </select>
              <span className="text-[11px] text-[#64748B] tabular-nums ml-1">
                ({countdownLabel})
              </span>
            </div>

            <button
              type="button"
              onClick={() => onManualRefresh()}
              disabled={isLoading}
              className="h-8 px-3 rounded-lg bg-[#79CDD0] hover:bg-[#62BFC3] text-[#263238] text-xs font-semibold flex items-center gap-1.5 transition shadow-2xs cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{isLoading ? 'Memuat...' : 'Refresh Cuaca'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsConfigOpen(true)}
              className="h-8 px-3 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-[#FFF4E5]/60 dark:hover:bg-slate-700 text-[#263238] dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#FCB040]" />
              <span>Threshold Alert</span>
            </button>
          </div>
        </div>

        {/* Metadata Strip */}
        <div className="pt-2.5 border-t border-[#E5E7EB] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#64748B] dark:text-slate-400">
            <span>
              Sumber Aktif:{' '}
              <strong className="text-[#0E6B6E] dark:text-[#79CDD0]">
                {bundle?.sourceLabel || currentObs?.sourceDetail || 'Belum Tersedia'}
              </strong>
            </span>
            <span>
              Last Updated:{' '}
              <strong className="text-[#263238] dark:text-white tabular-nums">
                {bundle?.fetchedAtWib || currentObs?.fetchedAtWib || '-'}
              </strong>
            </span>
            <span>
              Observasi Waktu:{' '}
              <strong className="text-[#263238] dark:text-white tabular-nums">
                {currentObs?.observedAtWib || '-'}
              </strong>
            </span>
          </div>
          <div className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 tabular-nums">
            Arsip Historis Tersimpan: <strong className="text-[#263238] dark:text-white">{history.length}</strong> interval
          </div>
        </div>
      </div>

      {/* CONNECTION FAILURE / CACHE FALLBACK NOTICE */}
      {(!bundle?.ok || currentObs?.isCachedFallback) && (
        <div className="p-3.5 rounded-xl bg-[#FFF0EE] dark:bg-red-950/30 border border-[#F26657]/50 dark:border-red-800 flex items-start gap-3 text-xs">
          <WifiOff className="w-5 h-5 text-[#F26657] flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-[#B92B1C] dark:text-red-200">
              {bundle?.errorMessage ||
                'Koneksi ke API Cuaca Live sedang terganggu / menampilkan arsip cache terakhir'}
            </div>
            <p className="text-[#64748B] dark:text-slate-300">
              Sistem tidak menggunakan data simulasi sebagai data aktual. Pembaruan terakhir yang berhasil tercatat pada:{' '}
              <strong className="tabular-nums text-[#263238] dark:text-white">
                {currentObs?.fetchedAtWib || 'Belum ada riwayat tersimpan'}
              </strong>
              .
            </p>
          </div>
        </div>
      )}

      {/* WEATHER-BASED WILDLIFE ALERT BANNER */}
      <div className={`rounded-xl border p-3.5 sm:p-4 space-y-2.5 ${alertStyles.container}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold tracking-wide ${alertStyles.badge}`}>
              {alertEval.level}
            </span>
            <h2 className={`text-sm font-bold ${alertStyles.title}`}>
              {alertEval.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
            {alertEval.isThresholdValidated ? (
              <span>
                SOP: <strong>{alertEval.sopReference}</strong> · Admin: <strong>{alertEval.validatedByAdmin}</strong>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setIsConfigOpen(true)}
                className="text-[#0E6B6E] dark:text-[#79CDD0] font-bold underline cursor-pointer"
              >
                Konfigurasi &amp; Validasi Threshold (Admin) →
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-[#263238]/85 dark:text-slate-300">{alertEval.summary}</p>

        {alertEval.triggeredFactors.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
            {alertEval.triggeredFactors.map((f, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-lg bg-white dark:bg-slate-900/75 border border-[#E5E7EB] dark:border-slate-700 text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="text-[#263238] dark:text-white">{f.parameter}</span>
                  <span
                    className={`tabular-nums ${
                      f.severity === 'ALERT' ? 'text-[#B92B1C]' : 'text-[#9A5B00]'
                    }`}
                  >
                    {f.observedValue} ({f.thresholdValue})
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-snug">
                  {f.wildlifeImplication}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* A. CURRENT WEATHER & AVIATION BULLETIN (Soft Turquoise #E8F7F7 Highlight Card) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-5 bg-[#E8F7F7] dark:bg-slate-900 rounded-xl p-4 border border-[#79CDD0]/60 dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between border-b border-[#79CDD0]/40 dark:border-slate-800 pb-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0E6B6E] dark:text-[#79CDD0]">
                A. Current Weather (WIII)
              </span>
              <h3 className="text-sm font-bold text-[#263238] dark:text-white">
                Kondisi Cuaca Aktual Bandara
              </h3>
            </div>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-[#0E6B6E] dark:text-[#79CDD0] border border-[#79CDD0]/50 dark:border-slate-700">
              {currentObs?.source || '-'}
            </span>
          </div>

          {!currentObs ? (
            <div className="py-8 text-center text-xs text-[#64748B]">
              Belum ada data cuaca aktual. Tekan Refresh Cuaca untuk menarik data dari BMKG / METAR WIII.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-800 border border-[#79CDD0]/50 dark:border-slate-700 flex items-center justify-center shadow-2xs">
                    {currentObs.thunderstorm ? (
                      <CloudLightning className="w-8 h-8 text-[#F26657]" />
                    ) : (currentObs.rainfallMm ?? 0) > 0.2 ? (
                      <CloudRain className="w-8 h-8 text-[#0E6B6E]" />
                    ) : (currentObs.cloudCoveragePct ?? 0) >= 60 ? (
                      <CloudSun className="w-8 h-8 text-[#0E6B6E]" />
                    ) : (
                      <Sun className="w-8 h-8 text-[#FCB040]" />
                    )}
                  </div>
                  <div>
                    <div className="text-3xl font-black text-[#263238] dark:text-white tabular-nums leading-none">
                      {currentObs.temperatureC !== null ? `${currentObs.temperatureC}°C` : '-'}
                    </div>
                    <div className="text-xs font-semibold text-[#0E6B6E] dark:text-slate-300 mt-1">
                      {currentObs.weatherDescriptionId || currentObs.weatherCondition}
                    </div>
                  </div>
                </div>

                <div className="text-right text-xs space-y-1">
                  <div className="text-[#64748B] dark:text-slate-400">
                    RH:{' '}
                    <strong className="text-[#263238] dark:text-white tabular-nums">
                      {currentObs.humidityPct !== null ? `${currentObs.humidityPct}%` : '-'}
                    </strong>
                  </div>
                  <div className="text-[#64748B] dark:text-slate-400">
                    QNH:{' '}
                    <strong className="text-[#263238] dark:text-white tabular-nums">
                      {currentObs.pressureHpa !== null ? `${currentObs.pressureHpa} hPa` : '-'}
                    </strong>
                  </div>
                  <div className="text-[#64748B] dark:text-slate-400">
                    Vis:{' '}
                    <strong className="text-[#263238] dark:text-white tabular-nums">
                      {currentObs.visibilityKm !== null ? `${currentObs.visibilityKm} km` : '-'}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#79CDD0]/40 dark:border-slate-800 text-xs">
                <div className="bg-white/75 dark:bg-slate-800/70 rounded-lg p-2">
                  <div className="text-[10px] text-[#64748B]">Angin</div>
                  <div className="font-bold text-[#263238] dark:text-white tabular-nums">
                    {currentObs.windSpeedKt !== null ? `${currentObs.windSpeedKt} kt` : '-'} ({currentObs.windDirectionCardinal})
                  </div>
                </div>
                <div className="bg-white/75 dark:bg-slate-800/70 rounded-lg p-2">
                  <div className="text-[10px] text-[#64748B]">Curah Hujan</div>
                  <div className="font-bold text-[#263238] dark:text-white tabular-nums">
                    {currentObs.rainfallMm !== null ? `${currentObs.rainfallMm} mm` : '-'}
                  </div>
                </div>
                <div className="bg-white/75 dark:bg-slate-800/70 rounded-lg p-2">
                  <div className="text-[10px] text-[#64748B]">Awan</div>
                  <div className="font-bold text-[#263238] dark:text-white tabular-nums">
                    {currentObs.cloudOktas !== null ? `${currentObs.cloudOktas}/8 oktas` : '-'}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Source Status & Raw METAR / TAF WIII */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-slate-800 pb-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0E6B6E] dark:text-[#79CDD0]">
                Status Sumber Data &amp; Buletin Penerbangan
              </span>
              <h3 className="text-sm font-bold text-[#263238] dark:text-white">
                Prioritas BMKG · METAR/TAF WIII · Fallback API
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowMetarRaw((v) => !v)}
              className="text-[11px] font-semibold text-[#0E6B6E] dark:text-[#79CDD0] hover:underline cursor-pointer"
            >
              {showMetarRaw ? 'Sembunyikan Raw METAR/TAF' : 'Tampilkan Raw METAR/TAF'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(bundle?.sources || []).map((src) => (
              <div
                key={src.id}
                className="p-2.5 rounded-lg border border-[#E5E7EB] dark:border-slate-800 bg-[#F5F7F9] dark:bg-slate-800/50 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-[#263238] dark:text-white truncate">
                    #{src.priority} {src.id}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      src.status === 'ok'
                        ? 'bg-[#F2F7E8] text-[#4A5D0E] dark:bg-lime-950/60 dark:text-[#A2C02F]'
                        : 'bg-[#FFF0EE] text-[#B92B1C] dark:bg-red-950/60 dark:text-[#F26657]'
                    }`}
                  >
                    {src.status === 'ok' ? 'OK' : 'ERR'}
                  </span>
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-slate-400 line-clamp-2">
                  {src.message}
                </div>
                {src.latencyMs !== undefined && (
                  <div className="text-[10px] text-[#64748B] tabular-nums">
                    Latensi: {src.latencyMs} ms
                  </div>
                )}
              </div>
            ))}
          </div>

          {showMetarRaw && (
            <div className="space-y-2 pt-1">
              <div className="p-2.5 rounded-lg bg-[#F5F7F9] dark:bg-slate-800/80 border border-[#E5E7EB] dark:border-slate-700 font-mono text-[11px] text-[#263238] dark:text-slate-200">
                <div className="text-[10px] font-sans font-bold uppercase text-[#64748B] mb-0.5">
                  METAR WIII
                </div>
                <div className="break-all">
                  {bundle?.rawMetar || currentObs?.rawMetar || 'METAR WIII belum diterima.'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7F9] dark:bg-slate-800/80 border border-[#E5E7EB] dark:border-slate-700 font-mono text-[11px] text-[#263238] dark:text-slate-200">
                <div className="text-[10px] font-sans font-bold uppercase text-[#64748B] mb-0.5">
                  TAF WIII (Terminal Aerodrome Forecast)
                </div>
                <div className="break-all">
                  {bundle?.rawTaf || currentObs?.rawTaf || 'TAF WIII belum diterima.'}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* B. WEATHER PARAMETERS (ALL 11 PARAMETERS) */}
      <section className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-slate-800 pb-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0E6B6E] dark:text-[#79CDD0]">
              B. Weather Parameters
            </span>
            <h3 className="text-sm font-bold text-[#263238] dark:text-white">
              11 Parameter Meteorologi Bandar Udara Soekarno-Hatta (WIII)
            </h3>
          </div>
          <span className="text-[11px] text-[#64748B] dark:text-slate-400">
            Unit Standar Penerbangan ICAO / WMO
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
          {parameterCards.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.label}
                className="p-3 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900/70 space-y-1.5 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                    {p.label}
                  </span>
                  <div className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${p.accent}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-base sm:text-lg font-extrabold text-[#263238] dark:text-white tabular-nums leading-tight break-words">
                  {p.value}{' '}
                  {p.unit && (
                    <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                      {p.unit}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-[#64748B] dark:text-slate-400 truncate" title={p.sub}>
                  {p.sub}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* C. WIND MONITORING (WIND ROSE & RUNWAY COMPONENTS) */}
      <section className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-slate-800 pb-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0E6B6E] dark:text-[#79CDD0]">
              C. Wind Monitoring
            </span>
            <h3 className="text-sm font-bold text-[#263238] dark:text-white">
              Wind Rose &amp; Analisis Arah / Kecepatan Angin WIII
            </h3>
          </div>
          <span className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
            {windRose.totalSamples} observasi angin
          </span>
        </div>

        <WindRoseChart
          summary={windRose}
          currentWindSpeedKt={currentObs?.windSpeedKt ?? null}
          currentWindDirectionDeg={currentObs?.windDirectionDeg ?? null}
          currentWindDirectionCardinal={currentObs?.windDirectionCardinal || 'VRB'}
          currentWindGustKt={currentObs?.windGustKt ?? null}
        />
      </section>

      {/* D. WEATHER TREND (HISTORICAL INTERVALS) */}
      <section className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E7EB] dark:border-slate-800 pb-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0E6B6E] dark:text-[#79CDD0]">
              D. Weather Trend (Historis Cloud Firestore)
            </span>
            <h3 className="text-sm font-bold text-[#263238] dark:text-white">
              Grafik Tren Suhu, Kelembaban, Angin, Hujan &amp; Visibility
            </h3>
          </div>

          <div className="inline-flex rounded-lg bg-[#F5F7F9] dark:bg-slate-800 p-0.5 border border-[#E5E7EB] dark:border-slate-700 text-xs self-start">
            {(
              [
                { id: '24h', label: '24 Jam' },
                { id: '7d', label: '7 Hari' },
                { id: '30d', label: '30 Hari' },
                { id: 'all', label: 'Semua' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTrendRange(opt.id)}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  trendRange === opt.id
                    ? 'bg-[#E8F7F7] dark:bg-slate-900 text-[#0E6B6E] dark:text-white shadow-2xs'
                    : 'text-[#64748B] dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTrendHistory.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#64748B]">
            Belum ada riwayat observasi pada rentang waktu ini. Data otomatis disimpan setiap siklus pembaruan 10–15 menit.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Trend Chart 1: Temp & Humidity */}
            <div className="p-3 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F5F7F9]/50 dark:bg-slate-800/30">
              <div className="text-xs font-bold text-[#263238] dark:text-white mb-2">
                Tren Suhu (°C) &amp; Kelembaban (%)
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={filteredTrendHistory} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                    <XAxis dataKey="timeLabel" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#64748B' }} domain={['auto', 'auto']} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#64748B' }} domain={[0, 100]} />
                    <Tooltip
                      labelFormatter={(_l, payload) => payload?.[0]?.payload?.fullTimeWib || _l}
                      contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '10px', color: '#263238', fontSize: '11px', boxShadow: '0 4px 14px rgba(38,50,56,0.08)' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line yAxisId="left" type="monotone" dataKey="temp" name="Suhu (°C)" stroke="#F26657" strokeWidth={2} dot={{ r: 2.5 }} />
                    <Line yAxisId="right" type="monotone" dataKey="humidity" name="RH (%)" stroke="#79CDD0" strokeWidth={2} dot={{ r: 2.5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Trend Chart 2: Wind, Rainfall & Visibility */}
            <div className="p-3 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F5F7F9]/50 dark:bg-slate-800/30">
              <div className="text-xs font-bold text-[#263238] dark:text-white mb-2">
                Tren Angin (kt), Curah Hujan (mm) &amp; Visibility (km)
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={filteredTrendHistory} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                    <XAxis dataKey="timeLabel" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <Tooltip
                      labelFormatter={(_l, payload) => payload?.[0]?.payload?.fullTimeWib || _l}
                      contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '10px', color: '#263238', fontSize: '11px', boxShadow: '0 4px 14px rgba(38,50,56,0.08)' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar yAxisId="left" dataKey="rainfallMm" name="Hujan (mm)" fill="#79CDD0" radius={[3, 3, 0, 0]} />
                    <Line yAxisId="left" type="monotone" dataKey="windKt" name="Angin (kt)" stroke="#FCB040" strokeWidth={2} dot={{ r: 2.5 }} />
                    <Line yAxisId="right" type="monotone" dataKey="visibilityKm" name="Visibility (km)" stroke="#A2C02F" strokeWidth={2} dot={{ r: 2 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* E. WEATHER FORECAST (24-HOUR & 7-DAY) */}
      <section className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E7EB] dark:border-slate-800 pb-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0E6B6E] dark:text-[#79CDD0]">
              E. Weather Forecast (WIB)
            </span>
            <h3 className="text-sm font-bold text-[#263238] dark:text-white">
              Prakiraan Cuaca 24 Jam &amp; 7 Hari Bandara Soekarno-Hatta
            </h3>
          </div>

          <div className="inline-flex rounded-lg bg-[#F5F7F9] dark:bg-slate-800 p-0.5 border border-[#E5E7EB] dark:border-slate-700 text-xs self-start">
            <button
              type="button"
              onClick={() => setForecastMode('24h')}
              className={`px-3 py-1 rounded-md font-semibold transition cursor-pointer ${
                forecastMode === '24h'
                  ? 'bg-[#E8F7F7] dark:bg-slate-900 text-[#0E6B6E] dark:text-white shadow-2xs'
                  : 'text-[#64748B] dark:text-slate-400'
              }`}
            >
              Prakiraan 24 Jam
            </button>
            <button
              type="button"
              onClick={() => setForecastMode('7d')}
              className={`px-3 py-1 rounded-md font-semibold transition cursor-pointer ${
                forecastMode === '7d'
                  ? 'bg-[#E8F7F7] dark:bg-slate-900 text-[#0E6B6E] dark:text-white shadow-2xs'
                  : 'text-[#64748B] dark:text-slate-400'
              }`}
            >
              Prakiraan 7 Hari
            </button>
          </div>
        </div>

        {forecastMode === '24h' ? (
          !bundle?.hourly24h || bundle.hourly24h.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#64748B]">
              Data prakiraan 24 jam belum tersedia saat koneksi API terputus.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={bundle.hourly24h} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                    <XAxis dataKey="timeWib" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '10px', color: '#263238', fontSize: '11px', boxShadow: '0 4px 14px rgba(38,50,56,0.08)' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar yAxisId="right" dataKey="rainfallMm" name="Hujan (mm)" fill="#79CDD0" radius={[3, 3, 0, 0]} />
                    <Area yAxisId="left" type="monotone" dataKey="temperatureC" name="Suhu (°C)" stroke="#FCB040" fill="#FFF4E5" fillOpacity={0.5} />
                    <Line yAxisId="left" type="monotone" dataKey="windSpeedKt" name="Angin (kt)" stroke="#0E6B6E" strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                {bundle.hourly24h.slice(0, 16).map((slot, idx) => (
                  <div
                    key={idx}
                    className={`p-2 rounded-xl border text-xs space-y-1 ${
                      slot.thunderstorm
                        ? 'bg-[#FFF0EE] dark:bg-red-950/30 border-[#F26657]/50 dark:border-red-800'
                        : 'bg-[#F5F7F9] dark:bg-slate-800/60 border-[#E5E7EB] dark:border-slate-700'
                    }`}
                  >
                    <div className="font-bold text-[#263238] dark:text-white tabular-nums">
                      {slot.timeWib}
                    </div>
                    <div className="text-sm font-black text-[#0E6B6E] dark:text-[#79CDD0] tabular-nums">
                      {slot.temperatureC !== null ? `${slot.temperatureC}°C` : '-'}
                    </div>
                    <div className="text-[10px] text-[#64748B] dark:text-slate-400 truncate" title={slot.weatherCondition}>
                      {slot.weatherCondition}
                    </div>
                    <div className="text-[10px] text-[#64748B] dark:text-slate-400 tabular-nums">
                      {slot.windSpeedKt ?? '-'} kt {slot.windDirectionCardinal} · {slot.rainfallMm ?? 0} mm
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        ) : !bundle?.daily7d || bundle.daily7d.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#64748B]">
            Data prakiraan 7 hari belum tersedia.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {bundle.daily7d.map((day) => (
              <div
                key={day.dateWib}
                className={`p-3 rounded-xl border space-y-1.5 text-xs ${
                  day.thunderstorm
                    ? 'bg-[#FFF0EE] dark:bg-red-950/30 border-[#F26657]/50 dark:border-red-800'
                    : 'bg-[#F5F7F9] dark:bg-slate-800/60 border-[#E5E7EB] dark:border-slate-700'
                }`}
              >
                <div className="font-bold text-[#263238] dark:text-white">{day.dayLabel}</div>
                <div className="text-[11px] font-semibold text-[#0E6B6E] dark:text-[#79CDD0] min-h-[28px]">
                  {day.weatherCondition}
                </div>
                <div className="flex items-baseline justify-between tabular-nums">
                  <span className="font-black text-base text-[#263238] dark:text-white">
                    {day.tempMaxC !== null ? `${day.tempMaxC}°` : '-'}
                  </span>
                  <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                    Min {day.tempMinC !== null ? `${day.tempMinC}°C` : '-'}
                  </span>
                </div>
                <div className="pt-1 border-t border-[#E5E7EB] dark:border-slate-700 text-[10px] text-[#64748B] dark:text-slate-400 space-y-0.5 tabular-nums">
                  <div>Hujan: {day.rainfallSumMm ?? 0} mm</div>
                  <div>
                    Angin Max: {day.windSpeedMaxKt ?? '-'} kt ({day.windDirectionCardinal})
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* F. WEATHER & WILDLIFE CORRELATION */}
      <section className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E7EB] dark:border-slate-800 pb-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0E6B6E] dark:text-[#79CDD0]">
              F. Weather &amp; Wildlife Correlation ({formatMonthYear(activeMonth)})
            </span>
            <h3 className="text-sm font-bold text-[#263238] dark:text-white">
              Keterkaitan Parameter Meteorologi WIII &amp; Aktivitas Satwa Liar
            </h3>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <span className="px-2.5 py-0.5 rounded-lg bg-[#E8F7F7] dark:bg-slate-800 text-[#0E6B6E] dark:text-[#79CDD0] font-semibold tabular-nums">
              {correlationMatrix.totalObservationsAnalyzed} obs cuaca · {correlationMatrix.matchedDaysCount} hari terpadu
            </span>
          </div>
        </div>

        {/* Causation Disclaimer */}
        <div className="p-3 rounded-xl bg-[#E8F7F7]/80 dark:bg-slate-800/60 border border-[#79CDD0]/50 dark:border-slate-700 flex items-start gap-2 text-xs text-[#263238] dark:text-slate-200">
          <Info className="w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0] flex-shrink-0 mt-0.5" />
          <span>{correlationMatrix.disclaimerNote}</span>
        </div>

        {/* 4 Correlation Factor Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {correlationMatrix.factors.map((factor) => (
            <div
              key={factor.id}
              className="p-3.5 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F5F7F9]/60 dark:bg-slate-800/40 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-[#263238] dark:text-white">{factor.title}</h4>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-700 text-[#64748B] tabular-nums">
                  {factor.sampleSizeLabel}
                </span>
              </div>
              <div className="text-xs font-bold text-[#263238] dark:text-[#79CDD0] tabular-nums">
                {factor.metricSummary}
              </div>
              <div className="text-[11px] font-semibold text-[#0E6B6E] dark:text-[#79CDD0]">
                {factor.wildlifeIndicator}
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-relaxed">
                {factor.observedContext}
              </p>
            </div>
          ))}
        </div>

        {/* Integrated Daily Weather vs Wildlife Matrix Table */}
        <div className="border border-[#E5E7EB] dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-3.5 py-2.5 bg-[#E8F7F7]/65 dark:bg-slate-800 border-b border-[#E5E7EB] dark:border-slate-700 flex items-center justify-between">
            <span className="text-xs font-bold text-[#263238] dark:text-white">
              Tabel Sinkronisasi Cuaca Harian WIII vs Populasi, Pergerakan, Strike, Hotspot &amp; Mitigasi
            </span>
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => onSelectTab('populasi')}
                className="text-[#0E6B6E] dark:text-[#79CDD0] hover:underline font-semibold cursor-pointer"
              >
                WOR Populasi →
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('strike')}
                className="text-[#B92B1C] dark:text-[#F26657] hover:underline font-semibold cursor-pointer"
              >
                WSR Strike →
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#E8F7F7] dark:bg-slate-800/90 text-[10px] uppercase text-[#263238] dark:text-slate-200 font-semibold sticky top-0 border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3 text-right">Suhu / RH</th>
                  <th className="py-2.5 px-3 text-right">Angin</th>
                  <th className="py-2.5 px-3 text-right">Hujan / Vis</th>
                  <th className="py-2.5 px-3 text-right">Peak Satwa</th>
                  <th className="py-2.5 px-3">Spesies Dominan</th>
                  <th className="py-2.5 px-3 text-right">Patroli / Mitigasi</th>
                  <th className="py-2.5 px-3 text-right">Strike / Occ</th>
                  <th className="py-2.5 px-3">Hotspot / Zona</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-slate-800">
                {correlationMatrix.linkedEvents.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-[#64748B] italic">
                      Belum ada irisan data cuaca dan catatan satwa pada bulan {formatMonthYear(activeMonth)}.
                    </td>
                  </tr>
                ) : (
                  correlationMatrix.linkedEvents.map((row) => (
                    <tr key={row.date} className="odd:bg-white even:bg-[#F9FBFC] dark:odd:bg-slate-900 dark:even:bg-slate-900/60 hover:bg-[#E8F7F7]/40 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-2 px-3 font-semibold text-[#263238] dark:text-white tabular-nums whitespace-nowrap">
                        {row.date}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap text-[#263238] dark:text-slate-200">
                        {row.avgTempC !== null ? `${row.avgTempC}°C` : '-'} / {row.avgHumidityPct !== null ? `${row.avgHumidityPct}%` : '-'}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap text-[#263238] dark:text-slate-200">
                        {row.avgWindKt !== null ? `${row.avgWindKt} kt ${row.dominantWindDir}` : '-'}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap text-[#263238] dark:text-slate-200">
                        {row.totalRainfallMm !== null ? `${row.totalRainfallMm} mm` : '-'} / {row.minVisibilityM !== null ? `${row.minVisibilityM} m` : '-'}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-[#0E6B6E] dark:text-[#79CDD0] tabular-nums">
                        {row.peakPopulation} ekor
                      </td>
                      <td className="py-2 px-3 text-[11px] text-[#64748B] dark:text-slate-300 max-w-[180px] truncate">
                        {row.topSpecies.length > 0 ? row.topSpecies.join(', ') : '-'}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap text-[#263238] dark:text-slate-200">
                        {row.patrolCount} patroli · {row.mitigationCount} ekor
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap">
                        <span className={row.strikesCount > 0 ? 'text-[#B92B1C] dark:text-[#F26657] font-bold' : ''}>
                          {row.strikesCount} strike
                        </span>{' '}
                        · {row.occurrencesCount} occ
                      </td>
                      <td className="py-2 px-3 text-[11px] text-[#64748B] dark:text-slate-400 max-w-[180px] truncate">
                        {row.hotspotZones.length > 0 ? row.hotspotZones.join(', ') : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <WeatherAlertConfigModal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        isAdmin={isAdmin}
        adminEmail={adminEmail}
        currentConfig={thresholds}
        onSaveConfig={onSaveThresholds}
      />
    </div>
  );
};

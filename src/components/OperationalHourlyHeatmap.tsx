import React, { useState, useMemo } from 'react';
import {
  Clock,
  Flame,
  AlertTriangle,
  ShieldCheck,
  Activity,
  Layers,
  Calendar,
  Compass,
  Feather,
  Info,
  ChevronRight,
  Sparkles,
  Zap,
  BarChart3,
  Grid3X3,
  Sun,
  Moon,
  Sunset,
  Sunrise,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  Tooltip,
  BarChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  Cell,
  Legend,
  ReferenceLine,
} from 'recharts';
import { AppState } from '../types';
import {
  computeHourlyWildlifeHeatmap,
  HeatmapYDimension,
  HourlyStatPoint,
  HeatmapCellData,
  getIntensityColor,
} from '../utils/hourlyHeatmapEngine';
import { formatMonthYear } from '../utils/calculations';

interface OperationalHourlyHeatmapProps {
  appState: AppState;
  activeMonth: string;
}

export const OperationalHourlyHeatmap: React.FC<OperationalHourlyHeatmapProps> = ({
  appState,
  activeMonth,
}) => {
  const [yDimension, setYDimension] = useState<HeatmapYDimension>('day_of_week');
  const [selectedHour, setSelectedHour] = useState<HourlyStatPoint | null>(null);
  const [selectedCell, setSelectedCell] = useState<HeatmapCellData | null>(null);
  const [viewMode, setViewMode] = useState<'heatmap' | 'profile' | 'dual'>('dual');

  const heatmapResult = useMemo(() => {
    return computeHourlyWildlifeHeatmap(appState, activeMonth, yDimension);
  }, [appState, activeMonth, yDimension]);

  // Set default selected hour to peak hour once computed
  const currentSelectedHour = selectedHour || heatmapResult.peakHour;

  // Custom cell shape for Recharts Scatter Heatmap
  const renderHeatmapCell = (props: any) => {
    const { cx, cy, payload } = props;
    if (cx === undefined || cy === undefined || !payload) return null;

    const cellWidth = 34;
    const cellHeight = 26;
    const isSelected = selectedCell && selectedCell.x === payload.x && selectedCell.y === payload.y;

    return (
      <g
        className="cursor-pointer transition-all duration-150"
        onClick={() => {
          setSelectedCell(payload);
          const matchingHour = heatmapResult.hourlyProfile.find((h) => h.hour === payload.x);
          if (matchingHour) setSelectedHour(matchingHour);
        }}
      >
        <rect
          x={cx - cellWidth / 2}
          y={cy - cellHeight / 2}
          width={cellWidth - 3}
          height={cellHeight - 3}
          rx={4}
          ry={4}
          fill={payload.color}
          stroke={isSelected ? '#0f172a' : 'rgba(255, 255, 255, 0.85)'}
          strokeWidth={isSelected ? 2.5 : 1}
          className="hover:opacity-85 transition-opacity"
        />
        {payload.count > 0 && (
          <text
            x={cx}
            y={cy + 3.5}
            textAnchor="middle"
            fill={payload.textColor}
            fontSize={9.5}
            fontWeight="bold"
            pointerEvents="none"
          >
            {payload.count}
          </text>
        )}
      </g>
    );
  };

  // Custom Tooltip for Heatmap Scatter
  const CustomScatterTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data: HeatmapCellData = payload[0].payload;
      return (
        <div className="bg-white text-[#263238] p-3 rounded-xl shadow-lg border border-[#E5E7EB] text-xs max-w-xs z-50">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-1.5 mb-2">
            <div className="flex items-center gap-1.5 font-bold text-[#0E6B6E]">
              <Clock className="w-3.5 h-3.5" />
              <span>{data.hourWindow} WIB</span>
            </div>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                data.statusBadge === 'Kritis'
                  ? 'bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/50'
                  : data.statusBadge === 'Tinggi'
                  ? 'bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50'
                  : data.statusBadge === 'Waspada'
                  ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/50'
                  : 'bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50'
              }`}
            >
              {data.statusBadge}
            </span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Kategori / Dimensi:</span>
              <span className="font-semibold text-[#263238]">{data.yLabel}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#64748B]">Kehadiran Satwa:</span>
              <span className="font-black text-[#9A5B00] text-sm tabular-nums">
                {data.count} <span className="text-xs font-normal text-[#64748B]">Ekor</span>
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Spesies Dominan:</span>
              <span className="font-medium text-[#263238] text-right">{data.dominantSpecies}</span>
            </div>
            {data.strikeCount > 0 && (
              <div className="flex justify-between text-[#B92B1C] font-bold">
                <span>Insiden Strike:</span>
                <span>{data.strikeCount} Kejadian</span>
              </div>
            )}
            {data.pelumpuhanCount > 0 && (
              <div className="flex justify-between text-[#9A5B00]">
                <span>Pelumpuhan/Evakuasi:</span>
                <span>{data.pelumpuhanCount} Ekor</span>
              </div>
            )}
          </div>
          <div className="mt-2 pt-1.5 border-t border-[#E5E7EB] text-[10px] text-[#64748B] italic">
            Klik sel untuk membuka rincian SOP &amp; mitigasi operasional
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div
      id="hourly-wildlife-heatmap-section"
      className="bg-white dark:bg-slate-900 rounded-xl border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] p-5 md:p-6 mb-6 transition-all"
    >
      {/* Header Section */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#E5E7EB] dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-lg bg-[#FFF4E5] text-[#9A5B00]">
              <Flame className="w-5 h-5" />
            </span>
            <h2 className="text-base md:text-lg font-black text-[#263238] dark:text-white tracking-tight">
              Heatmap Intensitas Kehadiran Satwa Sisi Udara (24 Jam Operasional)
            </h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/50">
              Recharts Matrix
            </span>
          </div>
          <p className="text-xs text-[#64748B] max-w-3xl">
            Visualisasi pemetaan waktu pergerakan satwa liar per jam operasional di Bandara Soekarno-Hatta untuk periode{' '}
            <strong className="text-[#263238] dark:text-slate-200">{formatMonthYear(activeMonth)}</strong> guna menentukan jam patroli
            intensif dan pencegahan <em>wildlife hazard</em> secara presisi.
          </p>
        </div>

        {/* View Controls & Dimension Switcher */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {/* Dimension Selector */}
          <div className="flex items-center gap-1.5 bg-[#F5F7F9] p-1 rounded-xl border border-[#E5E7EB]">
            <span className="text-[10px] font-bold text-[#64748B] pl-2">Dimensi Y:</span>
            <select
              value={yDimension}
              onChange={(e) => {
                setYDimension(e.target.value as HeatmapYDimension);
                setSelectedCell(null);
              }}
              className="text-xs font-semibold bg-white border border-[#E5E7EB] rounded-lg px-2.5 py-1 text-[#263238] focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
            >
              <option value="day_of_week">📅 Hari dalam Seminggu</option>
              <option value="airside_zone">📍 Zona Sisi Udara (Airside)</option>
              <option value="species_group">🦅 Kelompok Taksonomi Satwa</option>
              <option value="month_week">📆 Periode Minggu dalam Bulan</option>
            </select>
          </div>

          {/* View Mode Toggle */}
          <div className="inline-flex rounded-xl bg-[#F5F7F9] p-1 border border-[#E5E7EB] text-xs font-medium">
            <button
              onClick={() => setViewMode('dual')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === 'dual'
                  ? 'bg-[#E8F7F7] text-[#0E6B6E] font-bold shadow-2xs'
                  : 'text-[#64748B] hover:text-[#263238]'
              }`}
              title="Tampilan Terpadu (Heatmap + Profil 24 Jam)"
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              <span>Dual</span>
            </button>
            <button
              onClick={() => setViewMode('heatmap')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === 'heatmap'
                  ? 'bg-[#E8F7F7] text-[#0E6B6E] font-bold shadow-2xs'
                  : 'text-[#64748B] hover:text-[#263238]'
              }`}
              title="Hanya Matriks Heatmap 2D"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Heatmap</span>
            </button>
            <button
              onClick={() => setViewMode('profile')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === 'profile'
                  ? 'bg-[#E8F7F7] text-[#0E6B6E] font-bold shadow-2xs'
                  : 'text-[#64748B] hover:text-[#263238]'
              }`}
              title="Hanya Grafik Profil Jam Operasional"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Profil 24 Jam</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards: Critical Operational Windows */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 my-5">
        {/* Peak Hour */}
        <div
          onClick={() => setSelectedHour(heatmapResult.peakHour)}
          className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
            currentSelectedHour.hour === heatmapResult.peakHour.hour
              ? 'bg-red-50/80 border-red-300 ring-2 ring-red-400 shadow-xs'
              : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1">
              <Sunrise className="w-3.5 h-3.5 text-amber-500" /> Jam Puncak Kehadiran
            </span>
            <span className="px-1.5 py-0.5 text-[9px] font-black rounded bg-red-600 text-white uppercase">
              SIAGA TINGGI
            </span>
          </div>
          <div className="text-xl font-black text-slate-900 tracking-tight">
            {heatmapResult.peakHour.hourWindow} <span className="text-xs font-normal text-slate-500">WIB</span>
          </div>
          <div className="text-[11px] text-slate-600 mt-1 flex items-center justify-between">
            <span>Rata-rata: <strong className="text-red-600">{heatmapResult.peakHour.avgWildlife}</strong> ekor/hari</span>
            <span className="text-slate-500 truncate max-w-[120px]">{heatmapResult.peakHour.dominantSpecies}</span>
          </div>
        </div>

        {/* Safest Operational Window */}
        <div
          onClick={() => setSelectedHour(heatmapResult.safestHour)}
          className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
            currentSelectedHour.hour === heatmapResult.safestHour.hour
              ? 'bg-emerald-50/80 border-emerald-300 ring-2 ring-emerald-400 shadow-xs'
              : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Jam Paling Kondusif
            </span>
            <span className="px-1.5 py-0.5 text-[9px] font-black rounded bg-emerald-600 text-white uppercase">
              RENDAH
            </span>
          </div>
          <div className="text-xl font-black text-slate-900 tracking-tight">
            {heatmapResult.safestHour.hourWindow} <span className="text-xs font-normal text-slate-500">WIB</span>
          </div>
          <div className="text-[11px] text-slate-600 mt-1 flex items-center justify-between">
            <span>Rata-rata: <strong className="text-emerald-600">{heatmapResult.safestHour.avgWildlife}</strong> ekor/hari</span>
            <span className="text-slate-500">{heatmapResult.safestHour.timeWindowName}</span>
          </div>
        </div>

        {/* Dawn & Dusk Share */}
        <div className="p-3.5 rounded-xl border bg-slate-50/70 border-slate-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1">
              <Sunset className="w-3.5 h-3.5 text-orange-500" /> Konsentrasi Fajar & Senja
            </span>
            <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-orange-100 text-orange-800">
              05-09 & 16-19
            </span>
          </div>
          <div className="text-xl font-black text-orange-600 tracking-tight">
            {heatmapResult.dawnDuskShare}%{' '}
            <span className="text-xs font-normal text-slate-500">dari total pergerakan</span>
          </div>
          <div className="text-[11px] text-slate-600 mt-1">
            Feeding & roosting time kawanan Ardeidae (Kuntul/Blekok)
          </div>
        </div>

        {/* Critical Strike Window */}
        <div
          onClick={() => setSelectedHour(heatmapResult.mostCriticalStrikeHour)}
          className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
            currentSelectedHour.hour === heatmapResult.mostCriticalStrikeHour.hour
              ? 'bg-amber-50/80 border-amber-300 ring-2 ring-amber-400 shadow-xs'
              : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" /> Titik Rawan Insiden
            </span>
            <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-amber-100 text-amber-800">
              {heatmapResult.mostCriticalStrikeHour.incidentCount} Event
            </span>
          </div>
          <div className="text-xl font-black text-slate-900 tracking-tight">
            {heatmapResult.mostCriticalStrikeHour.hourWindow}{' '}
            <span className="text-xs font-normal text-slate-500">WIB</span>
          </div>
          <div className="text-[11px] text-slate-600 mt-1">
            Pertemuan jam sibuk pergerakan pesawat & feeding flight
          </div>
        </div>
      </div>

      {/* Main Heatmap Visualization (Recharts Scatter Matrix) */}
      {(viewMode === 'heatmap' || viewMode === 'dual') && (
        <div className="bg-slate-50/50 rounded-xl p-4 border border-slate-200/80 mb-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>Matriks Intensitas Kehadiran Satwa:</span>
                <span className="text-orange-600">
                  {yDimension === 'day_of_week'
                    ? 'Hari dalam Seminggu vs 24 Jam'
                    : yDimension === 'airside_zone'
                    ? 'Zona Sisi Udara vs 24 Jam'
                    : yDimension === 'species_group'
                    ? 'Kelompok Taksonomi Satwa vs 24 Jam'
                    : 'Minggu dalam Bulan vs 24 Jam'}
                </span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Sumbu X menunjukkan 24 jam operasional (00:00 - 23:00 WIB). Angka pada kotak menunjukkan jumlah ekor
                satwa teramati.
              </p>
            </div>

            {/* Heatmap Legend */}
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-600 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
              <span className="text-slate-400 font-bold">Skala:</span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-slate-100 border border-slate-300"></span> 0
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-sky-100 border border-sky-300"></span> 1-4
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-sky-300 border border-sky-400"></span> 5-12
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-yellow-300 border border-yellow-400"></span> 13-25
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-orange-400 border border-orange-500"></span> 26-45
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-red-500"></span> &gt;45
              </span>
            </div>
          </div>

          {/* Recharts Scatter Heatmap Matrix */}
          <div className="w-full overflow-x-auto">
            <div className="min-w-[860px] h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart
                  margin={{ top: 15, right: 25, bottom: 20, left: 130 }}
                >
                  <CartesianGrid strokeDasharray="2 2" stroke="#e2e8f0" horizontal={true} vertical={true} />
                  <XAxis
                    dataKey="hourLabel"
                    type="category"
                    allowDuplicatedCategory={false}
                    tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                    interval={0}
                    label={{
                      value: 'Jam Operasional Harian (00:00 - 23:00 WIB)',
                      position: 'bottom',
                      offset: 5,
                      fontSize: 11,
                      fontWeight: 'bold',
                      fill: '#64748b',
                    }}
                  />
                  <YAxis
                    dataKey="yLabel"
                    type="category"
                    allowDuplicatedCategory={false}
                    tick={{ fontSize: 11, fill: '#1e293b', fontWeight: 600 }}
                    width={125}
                  />
                  <ZAxis dataKey="intensity" range={[150, 450]} />
                  <Tooltip content={<CustomScatterTooltip />} cursor={{ strokeDasharray: '3 3', stroke: '#94a3b8' }} />
                  <Scatter
                    data={heatmapResult.heatmapCells}
                    shape={renderHeatmapCell}
                    isAnimationActive={false}
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* 24-Hour Intensity Profile Bar Chart */}
      {(viewMode === 'profile' || viewMode === 'dual') && (
        <div className="bg-slate-50/50 rounded-xl p-4 border border-slate-200/80 mb-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-orange-600" />
                <span>Profil Akumulasi Frekuensi Satwa per Jam Operasional (24 Jam)</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Total satwa teramati (batang) dan tingkat insiden (garis putus) sepanjang 24 jam dalam bulan aktif. Klik
                batang jam untuk meninjau rincian.
              </p>
            </div>

            <div className="flex items-center gap-2 text-[10px] font-semibold">
              <span className="flex items-center gap-1 text-slate-600">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500"></span> Rendah (&lt;25)
              </span>
              <span className="flex items-center gap-1 text-slate-600">
                <span className="w-2.5 h-2.5 rounded bg-yellow-400"></span> Moderat (25-55)
              </span>
              <span className="flex items-center gap-1 text-slate-600">
                <span className="w-2.5 h-2.5 rounded bg-orange-500"></span> Tinggi (55-100)
              </span>
              <span className="flex items-center gap-1 text-slate-600">
                <span className="w-2.5 h-2.5 rounded bg-red-600"></span> Kritis (&gt;100)
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={heatmapResult.hourlyProfile}
                margin={{ top: 10, right: 15, left: -15, bottom: 20 }}
                onClick={(data: any) => {
                  if (data && data.activePayload && data.activePayload.length) {
                    const point: HourlyStatPoint = data.activePayload[0].payload;
                    setSelectedHour(point);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="hourLabel"
                  tick={{ fontSize: 10, fill: '#475569' }}
                  interval={1}
                  label={{
                    value: 'Jam Operasional (WIB)',
                    position: 'bottom',
                    offset: 5,
                    fontSize: 10,
                    fill: '#64748b',
                  }}
                />
                <YAxis yAxisId="left" tick={{ fontSize: 10 }} allowDecimals={false} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 10, fill: '#ef4444' }}
                  allowDecimals={false}
                />
                <Tooltip
                  formatter={(value: any, name: any) => {
                    if (name === 'totalWildlife') return [`${value} Ekor`, 'Total Satwa Teramati'];
                    if (name === 'incidentCount') return [`${value} Kejadian`, 'Insiden & Occurrence'];
                    if (name === 'avgWildlife') return [`${value} Ekor/Hari`, 'Rata-rata Harian'];
                    return [value, name];
                  }}
                  labelFormatter={(label) => `Jam Operasional: ${label} WIB`}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    color: '#263238',
                    fontSize: '11px',
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 4px 14px rgba(38,50,56,0.08)',
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '11px', paddingTop: '5px' }}
                  formatter={(value) => {
                    if (value === 'totalWildlife') return 'Total Satwa Teramati (Ekor)';
                    if (value === 'incidentCount') return 'Akumulasi Insiden & Strike (Right Axis)';
                    return value;
                  }}
                />
                <Bar
                  yAxisId="left"
                  dataKey="totalWildlife"
                  name="totalWildlife"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                >
                  {heatmapResult.hourlyProfile.map((entry, index) => {
                    const isCurrent = entry.hour === currentSelectedHour.hour;
                    let fill = '#A2C02F';
                    if (entry.totalWildlife >= 100 || entry.riskLevel === 'Critical') fill = '#F26657';
                    else if (entry.totalWildlife >= 55 || entry.riskLevel === 'High') fill = '#FCB040';
                    else if (entry.totalWildlife >= 25 || entry.riskLevel === 'Moderate') fill = '#79CDD0';

                    return (
                      <Cell
                        key={`cell-${index}`}
                        fill={fill}
                        stroke={isCurrent ? '#263238' : 'transparent'}
                        strokeWidth={isCurrent ? 2 : 0}
                      />
                    );
                  })}
                </Bar>
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="incidentCount"
                  name="incidentCount"
                  stroke="#F26657"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3, fill: '#F26657' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Selected Hour Deep Dive & SOP Action Recommendation (Bright Light Corporate Panel) */}
      <div className="bg-white dark:bg-slate-900 text-[#263238] dark:text-white rounded-xl p-4 md:p-5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] border border-[#E5E7EB] dark:border-slate-700">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5 border-b border-[#E5E7EB] dark:border-slate-700/80">
          <div className="flex items-center gap-2.5">
            <span
              className={`p-2 rounded-xl ${
                currentSelectedHour.riskLevel === 'Critical'
                  ? 'bg-[#FFF0EE] text-[#B92B1C]'
                  : currentSelectedHour.riskLevel === 'High'
                  ? 'bg-[#FFF4E5] text-[#9A5B00]'
                  : 'bg-[#F2F7E8] text-[#4A5D0E]'
              }`}
            >
              <Clock className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-base font-black text-[#263238] dark:text-white">
                  Analisis Jam Operasional: {currentSelectedHour.hourWindow} WIB
                </h4>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                    currentSelectedHour.riskLevel === 'Critical'
                      ? 'bg-[#F26657] text-white'
                      : currentSelectedHour.riskLevel === 'High'
                      ? 'bg-[#FCB040] text-[#263238]'
                      : currentSelectedHour.riskLevel === 'Moderate'
                      ? 'bg-[#79CDD0] text-[#263238]'
                      : 'bg-[#A2C02F] text-[#263238]'
                  }`}
                >
                  Status: {currentSelectedHour.riskLevel}
                </span>
              </div>
              <p className="text-xs text-[#64748B] dark:text-slate-300 mt-0.5">
                Fase Sirkadia: <span className="font-semibold text-[#0E6B6E] dark:text-[#79CDD0]">{currentSelectedHour.timeWindowName}</span>{' '}
                | Spesies Kunci: <strong className="text-[#9A5B00] dark:text-[#FCB040]">{currentSelectedHour.dominantSpecies}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs tabular-nums">
            <div className="text-right">
              <div className="text-[#64748B] text-[10px]">Total Teramati</div>
              <div className="text-lg font-black text-[#263238] dark:text-white">{currentSelectedHour.totalWildlife} Ekor</div>
            </div>
            <div className="text-right border-l border-[#E5E7EB] dark:border-slate-700 pl-4">
              <div className="text-[#64748B] text-[10px]">Rata-Rata / Hari</div>
              <div className="text-lg font-black text-[#9A5B00] dark:text-[#FCB040]">{currentSelectedHour.avgWildlife} Ekor</div>
            </div>
            <div className="text-right border-l border-[#E5E7EB] dark:border-slate-700 pl-4">
              <div className="text-[#64748B] text-[10px]">Insiden / Strike</div>
              <div className="text-lg font-black text-[#B92B1C] dark:text-[#F26657]">{currentSelectedHour.incidentCount} Kasus</div>
            </div>
          </div>
        </div>

        {/* Actionable SOP Guidance */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mt-3.5 text-xs">
          <div className="bg-[#E8F7F7]/70 dark:bg-slate-800/80 p-3.5 rounded-xl border border-[#79CDD0]/50 dark:border-slate-700/80">
            <div className="font-bold text-[#0E6B6E] dark:text-[#79CDD0] flex items-center gap-1.5 mb-1">
              <Zap className="w-3.5 h-3.5" />
              <span>Pola Perilaku Biologis (Wildlife Habit)</span>
            </div>
            <p className="text-[#263238]/85 dark:text-slate-300 text-[11px] leading-relaxed">
              {currentSelectedHour.hour >= 5 && currentSelectedHour.hour <= 9
                ? 'Puncak pergerakan kawanan burung air (Kuntul & Blekok) mencari cacing dan jangkrik di grass strip yang basah embun.'
                : currentSelectedHour.hour >= 11 && currentSelectedHour.hour <= 14
                ? 'Suhu aspal runway meningkat memicu biawak (Varanus) keluar dari gorong-gorong untuk berjemur (basking) dan alap-alap berputar di udara termal.'
                : currentSelectedHour.hour >= 16 && currentSelectedHour.hour <= 19
                ? 'Flocking burung air kembali melintasi jalur take-off menuju pohon roosting di luar perimeter bandara menjelang matahari terbenam.'
                : currentSelectedHour.hour >= 20 && currentSelectedHour.hour <= 23
                ? 'Cabak Kota aktif terbang rendah menyambar serangga di sekitar tiang lampu runway, dan Tyto Alba bertengger di instalasi PAPI.'
                : 'Aktivitas fauna relatif rendah, didominasi mamalia pengerat malam dan burung nokturnal terisolir.'}
            </p>
          </div>

          <div className="bg-[#FFF4E5]/70 dark:bg-slate-800/80 p-3.5 rounded-xl border border-[#FCB040]/50 dark:border-slate-700/80">
            <div className="font-bold text-[#9A5B00] dark:text-[#FCB040] flex items-center gap-1.5 mb-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Instruksi Mitigasi Khusus Tim Patroli</span>
            </div>
            <p className="text-[#263238]/85 dark:text-slate-300 text-[11px] leading-relaxed">
              {currentSelectedHour.recommendation}
            </p>
          </div>

          <div className="bg-[#F2F7E8]/75 dark:bg-slate-800/80 p-3.5 rounded-xl border border-[#A2C02F]/50 dark:border-slate-700/80">
            <div className="font-bold text-[#4A5D0E] dark:text-[#A2C02F] flex items-center gap-1.5 mb-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Alat &amp; Peralatan Dispersal Prioritas</span>
            </div>
            <div className="text-[#263238]/85 dark:text-slate-300 text-[11px] space-y-1">
              {currentSelectedHour.hour >= 6 && currentSelectedHour.hour <= 9 ? (
                <>
                  <div>• Bird Banger &amp; Flare Cartridge (Pyrotechnic)</div>
                  <div>• Long-Range Acoustic Device (LRAD Sirene)</div>
                  <div>• Mobil Patroli Double Cabin Sweeping Runway Strip</div>
                </>
              ) : currentSelectedHour.hour >= 11 && currentSelectedHour.hour <= 14 ? (
                <>
                  <div>• Snare Pole &amp; Box Trap (Biawak/Reptilia)</div>
                  <div>• Inspeksi Box Culvert &amp; Parit Drainase Terbuka</div>
                  <div>• Laser Dispersal Handheld untuk Alap-alap</div>
                </>
              ) : currentSelectedHour.hour >= 20 || currentSelectedHour.hour <= 5 ? (
                <>
                  <div>• Strobe Searchlight &amp; Lampu Sorot Tembak</div>
                  <div>• Rescue Netting untuk Burung Hantu Serak Jawa</div>
                  <div>• Koordinasi ATC saat satwa melintas runway</div>
                </>
              ) : (
                <>
                  <div>• Kendaraan Patroli Rutin GPS Tracking</div>
                  <div>• Bio-acoustics Distress Calls</div>
                  <div>• Pemantauan CCTV Area Perimeter</div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

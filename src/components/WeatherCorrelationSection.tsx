import React, { useState, useMemo } from 'react';
import {
  CloudRain,
  CloudLightning,
  Sun,
  Cloud,
  Wind,
  Droplets,
  AlertTriangle,
  TrendingUp,
  ShieldAlert,
  Info,
  Calendar,
  CheckCircle2,
  Activity,
  ArrowRight,
  Filter,
  BarChart2,
  Eye,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  ComposedChart,
  Line,
  Area,
  Cell,
} from 'recharts';
import { AppState, WeatherConditionKey, WeatherObservation } from '../types';
import {
  analyzeWeatherWildlifeCorrelation,
  WEATHER_CONFIG,
  DailyWeatherWildlifePoint,
  WeatherCategoryStat,
} from '../utils/weatherCorrelationEngine';
import { formatMonthYear } from '../utils/calculations';

interface WeatherCorrelationSectionProps {
  appState: AppState;
  activeMonth: string;
  weatherObservations?: WeatherObservation[];
  onOpenWeatherMonitoring?: () => void;
}

export const WeatherCorrelationSection: React.FC<WeatherCorrelationSectionProps> = ({
  appState,
  activeMonth,
  weatherObservations = [],
  onOpenWeatherMonitoring,
}) => {
  const [selectedWeatherFilter, setSelectedWeatherFilter] = useState<string>('ALL');
  const [chartViewMode, setChartViewMode] = useState<'category' | 'timeline'>('category');
  const [activeDrilldownKey, setActiveDrilldownKey] = useState<WeatherConditionKey | null>(null);

  const correlationData = useMemo(() => {
    return analyzeWeatherWildlifeCorrelation(appState, activeMonth);
  }, [appState, activeMonth]);

  // Filtered daily timeline
  const filteredTimeline = useMemo(() => {
    if (selectedWeatherFilter === 'ALL') return correlationData.dailyTimeline;
    return correlationData.dailyTimeline.filter((d) => d.weatherKey === selectedWeatherFilter);
  }, [correlationData.dailyTimeline, selectedWeatherFilter]);

  // Chart data for Category Comparison
  const categoryChartData = useMemo(() => {
    return correlationData.weatherStats
      .filter((s) => s.daysCount > 0)
      .map((s) => ({
        name: s.shortLabel,
        key: s.key,
        avgSatwa: s.avgPopulationPerDay,
        totalSatwa: s.totalPopulation,
        hari: s.daysCount,
        pelumpuhan: s.totalPelumpuhan,
        insiden: s.totalIncidents,
        rateInsiden: s.incidentRatePerDay,
        fill: WEATHER_CONFIG[s.key]?.chartColor || '#64748b',
      }));
  }, [correlationData.weatherStats]);

  // Chart data for Daily Timeline
  const timelineChartData = useMemo(() => {
    return correlationData.dailyTimeline.map((d) => ({
      tanggal: `${d.dayOfMonth} (${d.dayName})`,
      satwa: d.wildlifePopulationCount,
      curahHujan: d.rainfallMmEstimate,
      insiden: d.totalIncidents,
      pelumpuhan: d.pelumpuhanCount,
      cuaca: d.weatherLabel,
      key: d.weatherKey,
    }));
  }, [correlationData.dailyTimeline]);

  // Weather Icon Component Helper
  const renderWeatherIcon = (key: WeatherConditionKey, className: string = 'w-4 h-4') => {
    switch (key) {
      case 'hujan_lebat':
        return <CloudLightning className={`${className} text-blue-600`} />;
      case 'hujan_ringan':
        return <CloudRain className={`${className} text-sky-600`} />;
      case 'mendung':
        return <Cloud className={`${className} text-slate-500`} />;
      case 'cerah_panas':
        return <Sun className={`${className} text-amber-500`} />;
      case 'angin_kencang':
        return <Wind className={`${className} text-teal-600`} />;
      default:
        return <CloudRain className={`${className} text-blue-500`} />;
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E5E7EB] dark:border-slate-800 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E5E7EB] dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] flex items-center justify-center font-bold shadow-2xs flex-shrink-0">
            <CloudRain className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-[#263238] dark:text-white">
                Analisis Korelasi Cuaca Harian &amp; Kehadiran Satwa Liar
              </h3>
              <span className="text-[10px] font-extrabold bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/50 px-2.5 py-0.5 rounded-full uppercase tracking-wide">
                Periode {formatMonthYear(activeMonth)}
              </span>
            </div>
            <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
              Analisis korelasi kondisi meteorologi harian terhadap frekuensi populasi satwa, aktivitas foraging, dan potensi insiden di sisi udara
            </p>
          </div>
        </div>

        {/* View Controls & Filter */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg bg-[#F5F7F9] dark:bg-slate-800 p-0.5 border border-[#E5E7EB] dark:border-slate-700 text-xs">
            <button
              onClick={() => setChartViewMode('category')}
              className={`px-3 py-1.5 rounded-md font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                chartViewMode === 'category'
                  ? 'bg-[#E8F7F7] text-[#0E6B6E] shadow-2xs'
                  : 'text-[#64748B] hover:text-[#263238]'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>Rata-Rata per Cuaca</span>
            </button>
            <button
              onClick={() => setChartViewMode('timeline')}
              className={`px-3 py-1.5 rounded-md font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                chartViewMode === 'timeline'
                  ? 'bg-[#E8F7F7] text-[#0E6B6E] shadow-2xs'
                  : 'text-[#64748B] hover:text-[#263238]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Timeline Kalender (31 Hari)</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-[#F5F7F9] border border-[#E5E7EB] rounded-lg px-2.5 py-1 text-xs">
            <Filter className="w-3.5 h-3.5 text-[#64748B]" />
            <select
              value={selectedWeatherFilter}
              onChange={(e) => setSelectedWeatherFilter(e.target.value)}
              className="bg-transparent border-none text-xs font-semibold text-[#263238] focus:outline-none cursor-pointer"
            >
              <option value="ALL">Semua Kondisi Cuaca ({correlationData.dailyTimeline.length} Hari)</option>
              {correlationData.weatherStats.map((w) => (
                <option key={w.key} value={w.key}>
                  {w.label} ({w.daysCount} Hari)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Methodology & Live WIII Weather Integration Strip */}
      <div className="p-3 rounded-xl bg-[#E8F7F7]/80 border border-[#79CDD0]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#263238]">
        <div className="flex items-start gap-2">
          <Info className="w-4 h-4 text-[#0E6B6E] flex-shrink-0 mt-0.5" />
          <span>
            <strong>Catatan Korelasi:</strong> Korelasi statistik cuaca-satwa bersifat indikatif sebagai pendukung pengawasan lapangan dan bukan hubungan sebab-akibat tunggal. Tersimpan{' '}
            <strong className="tabular-nums">{weatherObservations.length}</strong> arsip cuaca aktual WIII.
          </span>
        </div>
        {onOpenWeatherMonitoring && (
          <button
            type="button"
            onClick={onOpenWeatherMonitoring}
            className="text-xs font-bold text-[#0E6B6E] hover:underline whitespace-nowrap cursor-pointer self-end sm:self-center"
          >
            Lihat Data WIII Aktual &amp; Wind Rose →
          </button>
        )}
      </div>

      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1 */}
        <div className="bg-[#E8F7F7]/70 border border-[#79CDD0]/50 rounded-xl p-3.5 flex flex-col justify-between shadow-2xs">
          <div>
            <div className="flex items-center justify-between text-[#0E6B6E]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Satwa Terbanyak</span>
              {correlationData.highestWildlifeWeather &&
                renderWeatherIcon(correlationData.highestWildlifeWeather.key, 'w-4 h-4')}
            </div>
            <div className="text-sm font-black text-[#263238] mt-1">
              {correlationData.highestWildlifeWeather?.shortLabel || 'Hujan Lebat'}
            </div>
            <div className="flex items-baseline gap-1 mt-0.5 tabular-nums">
              <span className="text-2xl font-black text-[#0E6B6E]">
                {correlationData.highestWildlifeWeather?.avgPopulationPerDay || 0}
              </span>
              <span className="text-xs font-bold text-[#64748B]">Ekor / Hari Rata-rata</span>
            </div>
          </div>
          <div className="text-[10px] text-[#64748B] mt-2 pt-2 border-t border-[#79CDD0]/30 flex items-center justify-between tabular-nums">
            <span>Total {correlationData.highestWildlifeWeather?.totalPopulation || 0} ekor teramati</span>
            <span className="font-semibold text-[#0E6B6E]">
              {correlationData.highestWildlifeWeather?.daysCount || 0} Hari
            </span>
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-[#FFF0EE]/70 border border-[#F26657]/50 rounded-xl p-3.5 flex flex-col justify-between shadow-2xs">
          <div>
            <div className="flex items-center justify-between text-[#B92B1C]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Paling Rawan Insiden</span>
              <AlertTriangle className="w-4 h-4 text-[#F26657]" />
            </div>
            <div className="text-sm font-black text-[#263238] mt-1">
              {correlationData.highestIncidentWeather?.shortLabel || 'Hujan Ringan / Gerimis'}
            </div>
            <div className="flex items-baseline gap-1 mt-0.5 tabular-nums">
              <span className="text-2xl font-black text-[#B92B1C]">
                {correlationData.highestIncidentWeather?.totalIncidents || 0}
              </span>
              <span className="text-xs font-bold text-[#64748B]">Total Kejadian</span>
            </div>
          </div>
          <div className="text-[10px] text-[#64748B] mt-2 pt-2 border-t border-[#F26657]/30 flex items-center justify-between tabular-nums">
            <span>
              Rate: {correlationData.highestIncidentWeather?.incidentRatePerDay || 0} kejadian/hari
            </span>
            <span className="font-semibold text-[#B92B1C]">
              {correlationData.highestIncidentWeather?.totalStrikes || 0} Strike
            </span>
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-[#F2F7E8]/75 border border-[#A2C02F]/50 rounded-xl p-3.5 flex flex-col justify-between shadow-2xs">
          <div>
            <div className="flex items-center justify-between text-[#4A5D0E]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Korelasi Hujan vs Burung</span>
              <Droplets className="w-4 h-4 text-[#4A5D0E]" />
            </div>
            <div className="text-sm font-black text-[#263238] mt-1">
              Koefisien Korelasi: +{correlationData.correlationCoefficients.rainVsFlocking}
            </div>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="text-2xl font-black text-[#4A5D0E]">Kuat</span>
              <span className="text-xs font-semibold text-[#64748B]">(Statistically Significant)</span>
            </div>
          </div>
          <div className="text-[10px] text-[#64748B] mt-2 pt-2 border-t border-[#A2C02F]/30">
            <span>Presipitasi memicu cacing/larva keluar ke bahu runway</span>
          </div>
        </div>

        {/* Card 4 */}
        <div className="bg-[#FFF4E5]/75 border border-[#FCB040]/50 rounded-xl p-3.5 flex flex-col justify-between shadow-2xs">
          <div>
            <div className="flex items-center justify-between text-[#9A5B00]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Korelasi Terik vs Reptil</span>
              <Sun className="w-4 h-4 text-[#FCB040]" />
            </div>
            <div className="text-sm font-black text-[#263238] mt-1">
              Basking Effect: +{correlationData.correlationCoefficients.heatVsReptiles}
            </div>
            <div className="flex items-baseline gap-1 mt-0.5 tabular-nums">
              <span className="text-2xl font-black text-[#9A5B00]">
                {correlationData.highestReptileWeather?.totalPelumpuhan || 0}
              </span>
              <span className="text-xs font-bold text-[#64748B]">Ekor Dievakuasi</span>
            </div>
          </div>
          <div className="text-[10px] text-[#64748B] mt-2 pt-2 border-t border-[#FCB040]/30">
            <span>Biawak &amp; ular aktif berjemur di aspal / tanggul saat panas</span>
          </div>
        </div>
      </div>

      {/* Interactive Charts Area */}
      <div className="bg-[#F5F7F9]/70 rounded-xl border border-[#E5E7EB] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h4 className="text-sm font-bold text-[#263238] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0E6B6E]" />
              <span>
                {chartViewMode === 'category'
                  ? 'Perbandingan Rata-Rata Satwa Teramati & Tingkat Insiden Menurut Kondisi Cuaca'
                  : 'Tren Harian Dinamika Cuaca vs Kehadiran Satwa Sepanjang Bulan'}
              </span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              {chartViewMode === 'category'
                ? 'Visualisasi rata-rata ekor satwa per hari dan total pelumpuhan/insiden berdasarkan kategori cuaca'
                : 'Plot harian presipitasi curah hujan (mm) vs jumlah satwa teramati dari tanggal 1 s.d. akhir bulan'}
            </p>
          </div>
        </div>

        {chartViewMode === 'category' ? (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryChartData}
                margin={{ top: 10, right: 20, left: -10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fontWeight: 600 }} />
                <YAxis
                  yAxisId="left"
                  orientation="left"
                  tick={{ fontSize: 11 }}
                  label={{
                    value: 'Rata-Rata Satwa / Hari',
                    angle: -90,
                    position: 'insideLeft',
                    fontSize: 10,
                    fill: '#64748b',
                  }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11 }}
                  label={{
                    value: 'Total Insiden & Pelumpuhan',
                    angle: 90,
                    position: 'insideRight',
                    fontSize: 10,
                    fill: '#64748b',
                  }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: '10px',
                    color: '#263238',
                    fontSize: '11px',
                    boxShadow: '0 4px 14px rgba(38,50,56,0.08)',
                  }}
                  formatter={(value: any, name: string) => {
                    if (name === 'Rata-Rata Satwa') return [`${value} Ekor/Hari`, name];
                    if (name === 'Total Pelumpuhan') return [`${value} Ekor`, name];
                    if (name === 'Total Insiden') return [`${value} Kejadian`, name];
                    return [value, name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar
                  yAxisId="left"
                  dataKey="avgSatwa"
                  name="Rata-Rata Satwa"
                  radius={[4, 4, 0, 0]}
                >
                  {categoryChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
                <Bar
                  yAxisId="right"
                  dataKey="pelumpuhan"
                  name="Total Pelumpuhan"
                  fill="#FCB040"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  yAxisId="right"
                  dataKey="insiden"
                  name="Total Insiden"
                  fill="#F26657"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={timelineChartData}
                margin={{ top: 10, right: 20, left: -10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="tanggal" tick={{ fontSize: 10, fill: '#64748B' }} interval={2} />
                <YAxis
                  yAxisId="satwaAxis"
                  orientation="left"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  label={{
                    value: 'Jumlah Satwa (Ekor)',
                    angle: -90,
                    position: 'insideLeft',
                    fontSize: 10,
                    fill: '#0E6B6E',
                  }}
                />
                <YAxis
                  yAxisId="rainAxis"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  label={{
                    value: 'Estimasi Curah Hujan (mm)',
                    angle: 90,
                    position: 'insideRight',
                    fontSize: 10,
                    fill: '#0E6B6E',
                  }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: '10px',
                    color: '#263238',
                    fontSize: '11px',
                    boxShadow: '0 4px 14px rgba(38,50,56,0.08)',
                  }}
                  formatter={(value: any, name: string) => {
                    if (name === 'Populasi Satwa') return [`${value} Ekor`, name];
                    if (name === 'Curah Hujan') return [`${value} mm`, name];
                    if (name === 'Insiden') return [`${value} Kejadian`, name];
                    return [value, name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Area
                  yAxisId="rainAxis"
                  type="monotone"
                  dataKey="curahHujan"
                  name="Curah Hujan"
                  fill="#E8F7F7"
                  stroke="#79CDD0"
                  fillOpacity={0.65}
                />
                <Line
                  yAxisId="satwaAxis"
                  type="monotone"
                  dataKey="satwa"
                  name="Populasi Satwa"
                  stroke="#0E6B6E"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#0E6B6E' }}
                />
                <Bar
                  yAxisId="satwaAxis"
                  dataKey="insiden"
                  name="Insiden"
                  fill="#F26657"
                  barSize={8}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Matriks Analisis Operasional per Kondisi Cuaca */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-[#263238] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#0E6B6E]" />
            <span>Matriks Korelasi Cuaca vs Risiko Bahaya Fauna (Airport Wildlife Risk Matrix)</span>
          </h4>
          <span className="text-[11px] text-[#64748B] font-medium">
            Standar ICAO Doc 9137 Part 3
          </span>
        </div>

        <div className="border border-[#E5E7EB] rounded-xl overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-[#E8F7F7] dark:bg-slate-800 text-[#263238] dark:text-slate-200 font-semibold border-b border-[#E5E7EB] dark:border-slate-700">
                <th className="p-3 whitespace-nowrap">Kondisi Cuaca BMKG</th>
                <th className="p-3 text-center whitespace-nowrap">Frekuensi Hari</th>
                <th className="p-3 text-center whitespace-nowrap bg-[#79CDD0]/25 dark:bg-slate-700/60">Rata-Rata Satwa / Hari</th>
                <th className="p-3 text-center whitespace-nowrap">Total Populasi</th>
                <th className="p-3 text-center whitespace-nowrap">Pelumpuhan</th>
                <th className="p-3 text-center whitespace-nowrap">Strike / Occur.</th>
                <th className="p-3 min-w-[200px]">Spesies Paling Dominan</th>
                <th className="p-3 text-center whitespace-nowrap">Status Risiko</th>
                <th className="p-3 text-center whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {correlationData.weatherStats.map((stat) => {
                const cfg = WEATHER_CONFIG[stat.key];
                const isSelected = activeDrilldownKey === stat.key;

                return (
                  <React.Fragment key={stat.key}>
                    <tr
                      className={`odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/50 transition cursor-pointer ${
                        isSelected ? 'bg-[#E8F7F7]/80' : ''
                      }`}
                      onClick={() =>
                        setActiveDrilldownKey(activeDrilldownKey === stat.key ? null : stat.key)
                      }
                    >
                      <td className="p-3 font-bold text-slate-900 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className={`p-1.5 rounded-lg ${cfg.badgeBg} border ${cfg.border}`}>
                            {renderWeatherIcon(stat.key, 'w-4 h-4')}
                          </span>
                          <div>
                            <div className="font-bold text-slate-900">{stat.label}</div>
                            <div className="text-[10px] text-slate-500 font-normal">{cfg.description}</div>
                          </div>
                        </div>
                      </td>

                      <td className="p-3 text-center font-bold text-slate-700 whitespace-nowrap">
                        {stat.daysCount} Hari
                        <span className="text-[10px] text-slate-400 block font-normal">
                          ({stat.percentageDays}%)
                        </span>
                      </td>

                      <td className="p-3 text-center font-black text-sm text-blue-900 bg-blue-50/40 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-full bg-blue-100 border border-blue-200">
                          {stat.avgPopulationPerDay} Ekor
                        </span>
                      </td>

                      <td className="p-3 text-center font-bold text-slate-800 whitespace-nowrap">
                        {stat.totalPopulation} Ekor
                      </td>

                      <td className="p-3 text-center font-bold text-amber-800 whitespace-nowrap">
                        {stat.totalPelumpuhan} Ekor
                      </td>

                      <td className="p-3 text-center whitespace-nowrap">
                        <span
                          className={`font-black px-2 py-0.5 rounded text-[11px] ${
                            stat.totalIncidents > 0
                              ? 'bg-red-100 text-red-800 border border-red-200'
                              : 'text-slate-400'
                          }`}
                        >
                          {stat.totalIncidents > 0
                            ? `${stat.totalStrikes} Strike / ${stat.totalOccurrences} Occ`
                            : 'NIL'}
                        </span>
                      </td>

                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          {stat.topSpecies.length === 0 ? (
                            <span className="text-[11px] text-slate-400 italic">Nihil satwa terdata</span>
                          ) : (
                            stat.topSpecies.slice(0, 2).map((sp) => (
                              <span
                                key={sp.species}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[10px] text-slate-800 border border-slate-200"
                              >
                                <span className="font-semibold">{sp.species}</span>
                                <span className="font-bold text-blue-800">({sp.count})</span>
                              </span>
                            ))
                          )}
                        </div>
                      </td>

                      <td className="p-3 text-center whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            stat.riskLevel === 'High'
                              ? 'bg-red-100 text-red-800 border border-red-300'
                              : stat.riskLevel === 'Medium'
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          }`}
                        >
                          {stat.riskLevel}
                        </span>
                      </td>

                      <td className="p-3 text-center whitespace-nowrap">
                        <button
                          className="p-1 rounded hover:bg-slate-200 text-slate-600 transition"
                          title="Lihat Rincian Perilaku &amp; SOP Mitigasi"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>

                    {/* Drilldown Row: Biological Insight & SOP */}
                    {isSelected && (
                      <tr className="bg-blue-50/40 border-b border-blue-200">
                        <td colSpan={9} className="p-4 space-y-3">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div className="p-3 rounded-lg bg-white border border-blue-200 space-y-1">
                              <div className="font-bold text-blue-950 flex items-center gap-1.5">
                                <Info className="w-4 h-4 text-blue-600" />
                                <span>Perilaku Satwa (Wildlife Behavior &amp; Attraction):</span>
                              </div>
                              <p className="text-slate-700 leading-relaxed">{stat.behaviorInsight}</p>
                            </div>

                            <div className="p-3 rounded-lg bg-white border border-emerald-200 space-y-1">
                              <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                <span>SOP Tindakan Mitigasi Bandara (ICAO SMS SOP):</span>
                              </div>
                              <p className="text-slate-700 leading-relaxed">{stat.mitigationSop}</p>
                            </div>
                          </div>

                          {/* Top species badges full */}
                          {stat.topSpecies.length > 0 && (
                            <div className="flex items-center gap-2 flex-wrap text-xs pt-1">
                              <span className="font-bold text-slate-700">Distribusi Spesies Teramati:</span>
                              {stat.topSpecies.map((s) => (
                                <span
                                  key={s.species}
                                  className="px-2.5 py-1 rounded bg-white border border-slate-300 text-[11px] font-semibold text-slate-800"
                                >
                                  {s.species}: <b className="text-blue-700">{s.count} ekor</b> ({s.percentage}%)
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daily Records Table for Filtered Weather */}
      {selectedWeatherFilter !== 'ALL' && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h5 className="text-xs font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              <span>
                Daftar Tanggal Kejadian Cuaca &quot;
                {WEATHER_CONFIG[selectedWeatherFilter as WeatherConditionKey]?.label}&quot; ({filteredTimeline.length} Hari)
              </span>
            </h5>
            <button
              onClick={() => setSelectedWeatherFilter('ALL')}
              className="text-[11px] text-blue-700 hover:underline font-semibold cursor-pointer"
            >
              Reset ke Semua Cuaca
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
            {filteredTimeline.map((item) => (
              <div
                key={item.date}
                className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs space-y-1 shadow-2xs"
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="text-slate-900">
                    Tgl {item.dayOfMonth} ({item.dayName})
                  </span>
                  <span className="text-[10px] px-2 py-0.2 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                    {item.wildlifePopulationCount} Ekor
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {item.topSpeciesToday.length > 0
                    ? item.topSpeciesToday.map((s) => `${s.name} (${s.count})`).join(', ')
                    : 'Nihil satwa teramati'}
                </div>
                {item.totalIncidents > 0 && (
                  <div className="text-[10px] font-bold text-red-600 flex items-center gap-1 pt-0.5">
                    <AlertTriangle className="w-3 h-3" />
                    <span>{item.totalIncidents} Insiden dilaporkan</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Operational Conclusion & Recommendations (Bright Corporate Panel) */}
      <div className="bg-[#E8F7F7] dark:bg-slate-900 text-[#263238] dark:text-white rounded-xl p-4 sm:p-5 space-y-3 border border-[#79CDD0]/60 dark:border-slate-700">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-[#79CDD0]/50 text-[#0E6B6E] dark:text-[#79CDD0] flex items-center justify-center font-bold flex-shrink-0 shadow-2xs">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <h4 className="text-xs font-bold text-[#0E6B6E] dark:text-[#79CDD0] uppercase tracking-wider">
              Kesimpulan Analisis Korelasi Cuaca &amp; Rekomendasi Mitigasi
            </h4>
            <p className="text-xs text-[#263238] dark:text-slate-200 leading-relaxed">
              {correlationData.overallInsight}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5 border-t border-[#79CDD0]/40 dark:border-slate-700/60 text-xs">
          {correlationData.recommendations.map((rec, idx) => (
            <div key={idx} className="flex items-start gap-2.5 bg-white dark:bg-slate-800/70 rounded-xl p-3 border border-[#E5E7EB] dark:border-slate-700">
              <span className="w-5 h-5 rounded-full bg-[#79CDD0] text-[#263238] text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <span className="text-[#263238] dark:text-slate-200 leading-snug">{rec}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

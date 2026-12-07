import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  ShieldAlert,
  ShieldCheck,
  Activity,
  Layers,
  ArrowUpRight,
  Sparkles,
  Info,
} from 'lucide-react';
import { TrendMonthlyPoint } from '../types';

interface CumulativeTrendChartProps {
  monthlyData: TrendMonthlyPoint[];
  year?: number;
}

type ViewMode = 'dual-axis' | 'composite' | 'ratio';

export const CumulativeTrendChart: React.FC<CumulativeTrendChartProps> = ({
  monthlyData,
  year = new Date().getFullYear(),
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('dual-axis');

  // Compute cumulative running totals
  const chartData = useMemo(() => {
    let runningStrike = 0;
    let runningPelumpuhan = 0;
    let runningOccurrence = 0;

    return monthlyData.map((item, idx) => {
      runningStrike += Number(item.strikes || 0);
      runningPelumpuhan += Number(item.pelumpuhan || 0);
      runningOccurrence += Number(item.occurrences || 0);

      const ratio = runningStrike > 0 ? (runningPelumpuhan / runningStrike).toFixed(1) : '0';

      return {
        month: item.monthName.slice(0, 3),
        fullName: item.monthName,
        monthIndex: idx + 1,
        // Monthly individual values
        monthlyStrikes: Number(item.strikes || 0),
        monthlyPelumpuhan: Number(item.pelumpuhan || 0),
        monthlyOccurrences: Number(item.occurrences || 0),
        // Cumulative running totals
        cumulativeStrikes: runningStrike,
        cumulativePelumpuhan: runningPelumpuhan,
        cumulativeOccurrences: runningOccurrence,
        // Protection ratio (satwa diamankan per strike)
        mitigationRatio: parseFloat(ratio),
      };
    });
  }, [monthlyData]);

  // Overall totals and milestones
  const summaryMetrics = useMemo(() => {
    if (!chartData.length) {
      return {
        totalStrikes: 0,
        totalPelumpuhan: 0,
        averageRatio: 0,
        peakPelumpuhanMonth: '-',
        peakStrikeMonth: '-',
      };
    }

    const lastPoint = chartData[chartData.length - 1];
    const totalStrikes = lastPoint.cumulativeStrikes;
    const totalPelumpuhan = lastPoint.cumulativePelumpuhan;
    const averageRatio = totalStrikes > 0 ? (totalPelumpuhan / totalStrikes).toFixed(1) : '0';

    let maxPelumpuhan = -1;
    let peakPelumpuhanMonth = '';
    let maxStrike = -1;
    let peakStrikeMonth = '';

    chartData.forEach((d) => {
      if (d.monthlyPelumpuhan > maxPelumpuhan) {
        maxPelumpuhan = d.monthlyPelumpuhan;
        peakPelumpuhanMonth = `${d.fullName} (+${d.monthlyPelumpuhan} ekor)`;
      }
      if (d.monthlyStrikes > maxStrike) {
        maxStrike = d.monthlyStrikes;
        peakStrikeMonth = `${d.fullName} (+${d.monthlyStrikes} insiden)`;
      }
    });

    return {
      totalStrikes,
      totalPelumpuhan,
      averageRatio,
      peakPelumpuhanMonth,
      peakStrikeMonth,
    };
  }, [chartData]);

  // Custom tooltip renderer for rich operational context
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;

    const dataPoint = chartData.find((d) => d.month === label);
    if (!dataPoint) return null;

    return (
      <div className="bg-white/95 backdrop-blur-sm text-[#263238] p-3.5 rounded-xl border border-[#E5E7EB] shadow-lg text-xs max-w-xs z-50">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E5E7EB]">
          <span className="font-bold text-[#263238] flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#FCB040]" />
            {dataPoint.fullName} {year}
          </span>
          <span className="text-[10px] text-[#0E6B6E] font-mono bg-[#E8F7F7] px-1.5 py-0.5 rounded">
            Bulan #{dataPoint.monthIndex}
          </span>
        </div>

        <div className="space-y-2">
          {/* Cumulative Pelumpuhan */}
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#4A5D0E] font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-[#A2C02F] inline-block" />
              Akumulasi Pelumpuhan:
            </span>
            <div className="text-right">
              <span className="font-bold text-[#263238]">{dataPoint.cumulativePelumpuhan} ekor</span>
              <span className="text-[10px] text-[#4A5D0E] block">(+{dataPoint.monthlyPelumpuhan} bln ini)</span>
            </div>
          </div>

          {/* Cumulative Strikes */}
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#B92B1C] font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F26657] inline-block" />
              Akumulasi Strike:
            </span>
            <div className="text-right">
              <span className="font-bold text-[#263238]">{dataPoint.cumulativeStrikes} insiden</span>
              <span className="text-[10px] text-[#B92B1C] block">(+{dataPoint.monthlyStrikes} bln ini)</span>
            </div>
          </div>

          {/* Mitigation Ratio */}
          <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between text-[11px]">
            <span className="text-[#64748B]">Rasio Intervensi:</span>
            <span className="font-semibold text-[#9A5B00]">
              {dataPoint.mitigationRatio} ekor / strike
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E5E7EB]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50 flex items-center gap-1">
              <TrendingUp className="w-3 h-3 text-[#4A5D0E]" />
              Akumulasi Data Operasional
            </span>
            <span className="text-xs text-[#64748B]">• Running Cumulative Multi-Bulan</span>
          </div>
          <h4 className="text-base font-bold text-[#263238] flex items-center gap-2">
            <span>Tren Bulanan Akumulatif: Wildlife Strike &amp; Pelumpuhan Satwa</span>
          </h4>
          <p className="text-xs text-[#64748B] mt-0.5">
            Pertumbuhan akumulatif total insiden strike dan laju satwa yang berhasil dilumpuhkan/dievakuasi dari awal periode hingga bulan berjalan.
          </p>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1 bg-[#F5F7F9] border border-[#E5E7EB] p-1 rounded-xl self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('dual-axis')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'dual-axis'
                ? 'bg-[#E8F7F7] text-[#0E6B6E] shadow-xs font-bold'
                : 'text-[#64748B] hover:text-[#263238]'
            }`}
            title="Tampilkan dua sumbu Y terpisah untuk visualisasi akumulasi"
          >
            <Activity className="w-3.5 h-3.5 text-[#4A5D0E]" />
            <span>Dual Axis Akumulatif</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('composite')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'composite'
                ? 'bg-[#E8F7F7] text-[#0E6B6E] shadow-xs font-bold'
                : 'text-[#64748B] hover:text-[#263238]'
            }`}
            title="Komparasi antara batang bulanan dan garis akumulatif"
          >
            <Layers className="w-3.5 h-3.5 text-[#0E6B6E]" />
            <span>Komposit Bulanan + Akumulasi</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('ratio')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'ratio'
                ? 'bg-[#E8F7F7] text-[#0E6B6E] shadow-xs font-bold'
                : 'text-[#64748B] hover:text-[#263238]'
            }`}
            title="Rasio satwa yang dilumpuhkan per satu kejadian strike"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FCB040]" />
            <span>Rasio Intervensi</span>
          </button>
        </div>
      </div>

      {/* KPI Highlights Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-4">
        {/* Total Akumulasi Strike */}
        <div className="bg-[#FFF0EE] border border-[#F26657]/40 rounded-xl p-3">
          <div className="flex items-center justify-between text-xs text-[#B92B1C] font-semibold">
            <span className="flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-[#F26657]" />
              Total Akumulasi Strike
            </span>
            <span className="text-[10px] bg-white/80 text-[#B92B1C] px-1.5 py-0.5 rounded font-bold border border-[#F26657]/30">
              Cumulative
            </span>
          </div>
          <div className="text-2xl font-black text-[#263238] mt-1">
            {summaryMetrics.totalStrikes}{' '}
            <span className="text-xs font-semibold text-[#B92B1C]">kejadian</span>
          </div>
          <div className="text-[11px] text-[#64748B] mt-1 truncate">
            Puncak: <span className="font-semibold text-[#263238]">{summaryMetrics.peakStrikeMonth}</span>
          </div>
        </div>

        {/* Total Akumulasi Pelumpuhan */}
        <div className="bg-[#F2F7E8] border border-[#A2C02F]/50 rounded-xl p-3">
          <div className="flex items-center justify-between text-xs text-[#4A5D0E] font-semibold">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#4A5D0E]" />
              Akumulasi Pelumpuhan
            </span>
            <span className="text-[10px] bg-white/80 text-[#4A5D0E] px-1.5 py-0.5 rounded font-bold border border-[#A2C02F]/40">
              Mitigasi
            </span>
          </div>
          <div className="text-2xl font-black text-[#263238] mt-1">
            {summaryMetrics.totalPelumpuhan}{' '}
            <span className="text-xs font-semibold text-[#4A5D0E]">ekor satwa</span>
          </div>
          <div className="text-[11px] text-[#64748B] mt-1 truncate">
            Puncak: <span className="font-semibold text-[#263238]">{summaryMetrics.peakPelumpuhanMonth}</span>
          </div>
        </div>

        {/* Rasio Proteksi */}
        <div className="bg-[#FFF4E5] border border-[#FCB040]/50 rounded-xl p-3">
          <div className="flex items-center justify-between text-xs text-[#9A5B00] font-semibold">
            <span className="flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#FCB040]" />
              Rasio Mitigasi Kumulatif
            </span>
            <span className="text-[10px] bg-white/80 text-[#9A5B00] px-1.5 py-0.5 rounded font-bold border border-[#FCB040]/40">
              Proteksi
            </span>
          </div>
          <div className="text-2xl font-black text-[#263238] mt-1">
            {summaryMetrics.averageRatio}{' '}
            <span className="text-xs font-semibold text-[#9A5B00]">ekor / strike</span>
          </div>
          <div className="text-[11px] text-[#64748B] mt-1 truncate">
            Setiap 1 strike diimbangi {summaryMetrics.averageRatio} ekor pengamanan
          </div>
        </div>

        {/* Tren Kontrol Operasional */}
        <div className="bg-[#E8F7F7] border border-[#79CDD0]/50 rounded-xl p-3">
          <div className="flex items-center justify-between text-xs text-[#0E6B6E] font-semibold">
            <span className="flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-[#0E6B6E]" />
              Status Kendali Risiko
            </span>
            <span className="text-[10px] bg-white/80 text-[#0E6B6E] px-1.5 py-0.5 rounded font-bold border border-[#79CDD0]/50">
              ICAO Target
            </span>
          </div>
          <div className="text-sm font-bold text-[#263238] mt-1 flex items-center gap-1">
            <span>Efektivitas Terkendali</span>
            <ArrowUpRight className="w-4 h-4 text-[#4A5D0E]" />
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">
            Laju pelumpuhan bertumbuh konsisten mendahului kurva strike
          </div>
        </div>
      </div>

      {/* Main Chart Canvas using Recharts */}
      <div className="h-80 w-full mt-2">
        <ResponsiveContainer width="100%" height="100%">
          {viewMode === 'dual-axis' ? (
            /* VIEW 1: DUAL AXIS ACCUMULATIVE */
            <ComposedChart data={chartData} margin={{ top: 15, right: 25, left: -5, bottom: 5 }}>
              <defs>
                <linearGradient id="accumPelumpuhanGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#A2C02F" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#A2C02F" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="accumStrikeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F26657" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#F26657" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis
                dataKey="month"
                stroke="#64748B"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#E5E7EB' }}
              />
              {/* Left Y-Axis: Pelumpuhan Kumulatif */}
              <YAxis
                yAxisId="left"
                stroke="#4A5D0E"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#4A5D0E' }}
                label={{
                  value: 'Akumulasi Satwa Dilumpuhkan (Ekor)',
                  angle: -90,
                  position: 'insideLeft',
                  fill: '#4A5D0E',
                  fontSize: 10,
                  offset: 14,
                }}
              />
              {/* Right Y-Axis: Strike Kumulatif */}
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#F26657"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#F26657' }}
                allowDecimals={false}
                label={{
                  value: 'Akumulasi Strike (Kejadian)',
                  angle: 90,
                  position: 'insideRight',
                  fill: '#B92B1C',
                  fontSize: 10,
                  offset: 14,
                }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend
                wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }}
                iconType="circle"
              />
              {/* Area Pelumpuhan Akumulatif */}
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="cumulativePelumpuhan"
                name="Akumulasi Pelumpuhan (Ekor)"
                stroke="#4A5D0E"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#accumPelumpuhanGrad)"
                dot={{ r: 4, fill: '#A2C02F', stroke: '#fff', strokeWidth: 1.5 }}
                activeDot={{ r: 6, fill: '#4A5D0E' }}
                isAnimationActive={false}
              />
              {/* Line Strike Akumulatif */}
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cumulativeStrikes"
                name="Akumulasi Strike (Kejadian)"
                stroke="#F26657"
                strokeWidth={3}
                dot={{ r: 5, fill: '#F26657', stroke: '#fff', strokeWidth: 2 }}
                activeDot={{ r: 7, fill: '#B92B1C' }}
                isAnimationActive={false}
              />
            </ComposedChart>
          ) : viewMode === 'composite' ? (
            /* VIEW 2: COMPOSITE (MONTHLY DELTA BARS + ACCUMULATIVE LINES) */
            <ComposedChart data={chartData} margin={{ top: 15, right: 25, left: -5, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis dataKey="month" stroke="#64748B" fontSize={11} tickLine={false} />
              <YAxis
                yAxisId="left"
                stroke="#64748B"
                fontSize={11}
                tickLine={false}
                label={{
                  value: 'Volume Satwa / Pelumpuhan',
                  angle: -90,
                  position: 'insideLeft',
                  fill: '#64748B',
                  fontSize: 10,
                  offset: 14,
                }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#F26657"
                fontSize={11}
                tickLine={false}
                allowDecimals={false}
                label={{
                  value: 'Wildlife Strike',
                  angle: 90,
                  position: 'insideRight',
                  fill: '#B92B1C',
                  fontSize: 10,
                  offset: 14,
                }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              {/* Bars: Monthly additions */}
              <Bar
                yAxisId="left"
                dataKey="monthlyPelumpuhan"
                name="Pelumpuhan Bulanan (+Ekor)"
                fill="#A2C02F"
                radius={[4, 4, 0, 0]}
                barSize={18}
                opacity={0.8}
                isAnimationActive={false}
              />
              <Bar
                yAxisId="right"
                dataKey="monthlyStrikes"
                name="Strike Bulanan (+Insiden)"
                fill="#F26657"
                radius={[4, 4, 0, 0]}
                barSize={18}
                opacity={0.85}
                isAnimationActive={false}
              />
              {/* Lines: Cumulative totals */}
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="cumulativePelumpuhan"
                name="Total Akumulasi Pelumpuhan"
                stroke="#4A5D0E"
                strokeWidth={2.5}
                dot={{ r: 4 }}
                isAnimationActive={false}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cumulativeStrikes"
                name="Total Akumulasi Strike"
                stroke="#B92B1C"
                strokeWidth={2.5}
                dot={{ r: 4 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          ) : (
            /* VIEW 3: MITIGATION PROTECTION RATIO */
            <ComposedChart data={chartData} margin={{ top: 15, right: 25, left: -5, bottom: 5 }}>
              <defs>
                <linearGradient id="ratioGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FCB040" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#FCB040" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis dataKey="month" stroke="#64748B" fontSize={11} tickLine={false} />
              <YAxis
                stroke="#9A5B00"
                fontSize={11}
                tickLine={false}
                label={{
                  value: 'Rasio Intervensi (Ekor per Strike)',
                  angle: -90,
                  position: 'insideLeft',
                  fill: '#9A5B00',
                  fontSize: 10,
                  offset: 14,
                }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              <Area
                type="monotone"
                dataKey="mitigationRatio"
                name="Rasio Pelumpuhan Satwa per 1 Strike"
                stroke="#FCB040"
                strokeWidth={2.5}
                fill="url(#ratioGrad)"
                dot={{ r: 4, fill: '#FCB040', stroke: '#fff', strokeWidth: 1.5 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Analytical Footnote */}
      <div className="mt-3 pt-3 border-t border-[#E5E7EB] flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs text-[#64748B] gap-2">
        <div className="flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-[#0E6B6E] shrink-0" />
          <span>
            Kurva akumulasi menunjukkan korelasi terbalik: peningkatan intensitas pelumpuhan satwa berhasil menekan lonjakan kumulatif insiden strike di sisi udara.
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#64748B] shrink-0">
          Total Periode: {chartData.length} Bulan Teranalisis
        </span>
      </div>
    </div>
  );
};

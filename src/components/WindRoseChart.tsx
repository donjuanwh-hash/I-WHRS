import React from 'react';
import { Compass, Wind, Navigation } from 'lucide-react';
import {
  WindRoseSummary,
  computeRunwayWindComponents,
  cardinalToIndonesianLabel,
} from '../utils/weatherWiii';

interface WindRoseChartProps {
  summary: WindRoseSummary;
  currentWindSpeedKt: number | null;
  currentWindDirectionDeg: number | null;
  currentWindDirectionCardinal: string;
  currentWindGustKt: number | null;
}

const SPEED_CLASSES = [
  { key: 'calmCount', label: '< 4 kt', color: '#CBD5E1' },
  { key: 'lightCount', label: '4–8 kt', color: '#A8E1E3' },
  { key: 'moderateCount', label: '8–14 kt', color: '#79CDD0' },
  { key: 'strongCount', label: '14–20 kt', color: '#FCB040' },
  { key: 'galeCount', label: '> 20 kt', color: '#F26657' },
] as const;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function createWedgePath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const p1 = polarToCartesian(cx, cy, outerR, startAngleDeg);
  const p2 = polarToCartesian(cx, cy, outerR, endAngleDeg);
  const p3 = polarToCartesian(cx, cy, innerR, endAngleDeg);
  const p4 = polarToCartesian(cx, cy, innerR, startAngleDeg);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR.toFixed(2)} ${outerR.toFixed(2)} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR.toFixed(2)} ${innerR.toFixed(2)} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const WindRoseChart: React.FC<WindRoseChartProps> = ({
  summary,
  currentWindSpeedKt,
  currentWindDirectionDeg,
  currentWindDirectionCardinal,
  currentWindGustKt,
}) => {
  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 104;
  const innerHoleR = 16;

  const maxSectorCount = Math.max(
    1,
    ...summary.sectors.map((s) => s.totalCount)
  );

  const runwayWinds = computeRunwayWindComponents(
    currentWindSpeedKt,
    currentWindDirectionDeg
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
      {/* Left: SVG Wind Rose Diagram */}
      <div className="lg:col-span-6 flex flex-col items-center">
        <div className="relative w-full max-w-[290px] aspect-square flex items-center justify-center">
          <svg
            viewBox={`0 0 ${size} ${size}`}
            className="w-full h-full select-none"
            role="img"
            aria-label="Diagram Wind Rose Bandara WIII"
          >
            {/* Concentric reference rings */}
            {[0.25, 0.5, 0.75, 1].map((frac, idx) => {
              const r = innerHoleR + (maxR - innerHoleR) * frac;
              return (
                <circle
                  key={idx}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-700"
                  strokeDasharray={frac < 1 ? '3 3' : undefined}
                  strokeWidth={frac === 1 ? 1.2 : 0.8}
                />
              );
            })}

            {/* Axis crosshairs */}
            {[0, 45, 90, 135].map((ang) => {
              const a = polarToCartesian(cx, cy, maxR, ang);
              const b = polarToCartesian(cx, cy, maxR, ang + 180);
              return (
                <line
                  key={ang}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeWidth={0.8}
                />
              );
            })}

            {/* Stacked 16-sector wind frequency wedges */}
            {summary.sectors.map((sec) => {
              if (sec.totalCount === 0) return null;
              const startA = sec.angleDeg - 9.5;
              const endA = sec.angleDeg + 9.5;
              let cursorR = innerHoleR;

              return (
                <g key={sec.sector}>
                  {SPEED_CLASSES.map((cls) => {
                    const count = sec[cls.key];
                    if (count <= 0) return null;
                    const deltaR = ((maxR - innerHoleR) * count) / maxSectorCount;
                    const path = createWedgePath(cx, cy, cursorR, cursorR + deltaR, startA, endA);
                    cursorR += deltaR;
                    return (
                      <path
                        key={cls.key}
                        d={path}
                        fill={cls.color}
                        fillOpacity={0.88}
                        stroke="#ffffff"
                        strokeWidth={0.6}
                      >
                        <title>{`${sec.sector} (${sec.angleDeg}°): ${count} obs (${cls.label}) | Rata-rata ${sec.avgSpeedKt} kt`}</title>
                      </path>
                    );
                  })}
                </g>
              );
            })}

            {/* Current Wind Direction Pointer */}
            {currentWindDirectionDeg !== null && Number.isFinite(currentWindDirectionDeg) && (
              <g>
                {(() => {
                  const tip = polarToCartesian(cx, cy, maxR + 6, currentWindDirectionDeg);
                  const tail = polarToCartesian(cx, cy, innerHoleR + 4, currentWindDirectionDeg);
                  return (
                    <>
                      <line
                        x1={tail.x}
                        y1={tail.y}
                        x2={tip.x}
                        y2={tip.y}
                        stroke="#0E6B6E"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                      />
                      <circle cx={tip.x} cy={tip.y} r={4.5} fill="#FCB040" stroke="#263238" strokeWidth={1.5} />
                    </>
                  );
                })()}
              </g>
            )}

            {/* Center hub */}
            <circle
              cx={cx}
              cy={cy}
              r={innerHoleR}
              className="fill-white dark:fill-slate-900 stroke-[#E5E7EB] dark:stroke-slate-700"
              strokeWidth={1.2}
            />
            <text
              x={cx}
              y={cy + 3}
              textAnchor="middle"
              className="fill-[#263238] dark:fill-white text-[9px] font-bold"
            >
              WIII
            </text>

            {/* Cardinal Labels */}
            {[
              { label: 'N', deg: 0 },
              { label: 'NE', deg: 45 },
              { label: 'E', deg: 90 },
              { label: 'SE', deg: 135 },
              { label: 'S', deg: 180 },
              { label: 'SW', deg: 225 },
              { label: 'W', deg: 270 },
              { label: 'NW', deg: 315 },
            ].map((item) => {
              const pt = polarToCartesian(cx, cy, maxR + 18, item.deg);
              return (
                <text
                  key={item.label}
                  x={pt.x}
                  y={pt.y + 3.5}
                  textAnchor="middle"
                  className={`text-[10px] font-bold ${
                    item.label === 'N'
                      ? 'fill-[#F26657]'
                      : 'fill-[#64748B] dark:fill-slate-400'
                  }`}
                >
                  {item.label}
                </text>
              );
            })}
          </svg>
        </div>

        {/* Speed Legend */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-2 text-[11px] text-[#5B6B82] dark:text-slate-400">
          {SPEED_CLASSES.map((cls) => (
            <div key={cls.key} className="flex items-center gap-1">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: cls.color }}
              />
              <span className="tabular-nums">{cls.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Current Wind Summary + Runway Wind Components */}
      <div className="lg:col-span-6 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-xl bg-[#F5F7F9] dark:bg-slate-800/70 border border-[#E5E7EB] dark:border-slate-700">
            <div className="text-[10px] font-semibold text-[#64748B] dark:text-slate-400 uppercase flex items-center gap-1">
              <Wind className="w-3 h-3 text-[#0E6B6E] dark:text-[#79CDD0]" />
              <span>Speed</span>
            </div>
            <div className="text-lg font-extrabold text-[#263238] dark:text-white tabular-nums mt-0.5">
              {currentWindSpeedKt !== null ? `${currentWindSpeedKt} kt` : '-'}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-[#F5F7F9] dark:bg-slate-800/70 border border-[#E5E7EB] dark:border-slate-700">
            <div className="text-[10px] font-semibold text-[#64748B] dark:text-slate-400 uppercase flex items-center gap-1">
              <Compass className="w-3 h-3 text-[#0E6B6E] dark:text-[#79CDD0]" />
              <span>Direction</span>
            </div>
            <div className="text-lg font-extrabold text-[#263238] dark:text-white tabular-nums mt-0.5">
              {currentWindDirectionDeg !== null
                ? `${Math.round(currentWindDirectionDeg)}° ${currentWindDirectionCardinal}`
                : currentWindDirectionCardinal || '-'}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-[#F5F7F9] dark:bg-slate-800/70 border border-[#E5E7EB] dark:border-slate-700">
            <div className="text-[10px] font-semibold text-[#64748B] dark:text-slate-400 uppercase flex items-center gap-1">
              <Navigation className="w-3 h-3 text-[#FCB040]" />
              <span>Wind Gust</span>
            </div>
            <div className="text-lg font-extrabold text-[#263238] dark:text-white tabular-nums mt-0.5">
              {currentWindGustKt !== null ? `${currentWindGustKt} kt` : 'Nihil / -'}
            </div>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="p-3 rounded-xl bg-[#E8F7F7]/80 dark:bg-slate-800/50 border border-[#79CDD0]/50 dark:border-slate-700 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[#64748B] dark:text-slate-400">Sampel Observasi Angin:</span>
            <span className="font-bold text-[#263238] dark:text-white tabular-nums">
              {summary.totalSamples} rekaman · Calm {summary.calmPct}%
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#64748B] dark:text-slate-400">Arah Dominan Historis:</span>
            <span className="font-bold text-[#0E6B6E] dark:text-[#79CDD0] tabular-nums">
              {summary.dominantSector
                ? `${summary.dominantSector} (${cardinalToIndonesianLabel(summary.dominantSector)})`
                : 'Menunggu akumulasi data'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#64748B] dark:text-slate-400">Rata-rata / Puncak Gust:</span>
            <span className="font-bold text-[#263238] dark:text-white tabular-nums">
              {summary.avgSpeedKt} kt / {summary.maxGustKt} kt
            </span>
          </div>
        </div>

        {/* Runway Wind Components (WIII 3 Runways) */}
        <div className="border border-[#E5E7EB] dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-[#E8F7F7] dark:bg-slate-800 border-b border-[#E5E7EB] dark:border-slate-700 text-[11px] font-bold text-[#263238] dark:text-slate-200 uppercase tracking-wider">
            Komponen Angin Runway CGK (WIII)
          </div>
          {runwayWinds.length === 0 ? (
            <div className="p-3 text-xs text-[#64748B] italic">
              Data arah &amp; kecepatan angin belum tersedia untuk kalkulasi runway.
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB] dark:divide-slate-800 text-xs">
              {runwayWinds.map((rw) => (
                <div key={rw.runwayCode} className="px-3 py-2 flex items-center justify-between gap-2 odd:bg-white even:bg-[#F9FBFC] dark:odd:bg-slate-900 dark:even:bg-slate-900/60">
                  <div>
                    <span className="font-bold text-[#263238] dark:text-white">
                      RWY {rw.runwayCode}
                    </span>
                    <span className="text-[11px] text-[#64748B] dark:text-slate-400 ml-1.5">
                      (Favor {rw.activeEnd})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums text-[11px]">
                    <span className="text-[#4A5D0E] dark:text-[#A2C02F] font-semibold">
                      HW {rw.headwindKt} kt
                    </span>
                    <span className="text-[#9A5B00] dark:text-[#FCB040] font-semibold">
                      XW {rw.crosswindKt} kt ({rw.crosswindDirection})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

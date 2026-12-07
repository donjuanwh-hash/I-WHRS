import React, { useState } from 'react';
import { Check, MapPin, Layers, Info, RotateCcw } from 'lucide-react';
import {
  AIRSIDE_ZONES_LIST,
  OperationalZoneId,
  parseSelectedAirsideZones,
  formatSelectedAirsideZones,
} from '../types';
import { getSubareasForZone } from '../utils/operationalZones';

interface ZoneMultiSelectorProps {
  value: string;
  onChange: (val: string) => void;
  subareaId?: string;
  onSubareaChange?: (subareaId: string, subareaName: string) => void;
  label?: string;
  required?: boolean;
  compact?: boolean;
}

export const ZoneMultiSelector: React.FC<ZoneMultiSelectorProps> = ({
  value,
  onChange,
  subareaId,
  onSubareaChange,
  label = '6 Zona Operasional CGK (Area Operasional)',
  required = false,
  compact = false,
}) => {
  const [showMapVisual, setShowMapVisual] = useState<boolean>(false);
  const selectedZones = parseSelectedAirsideZones(value).filter((z) => z !== 'Unassigned Zone');

  const isSelected = (zoneName: string) => selectedZones.includes(zoneName);

  const toggleZone = (zoneName: string) => {
    let next: string[];
    if (isSelected(zoneName)) {
      next = selectedZones.filter((z) => z !== zoneName);
      if (next.length === 0 && required) {
        next = [zoneName];
      }
    } else {
      next = [...selectedZones, zoneName];
    }
    onChange(next.length > 0 ? formatSelectedAirsideZones(next) : '');
  };

  const handleSelectAll = () => {
    onChange(formatSelectedAirsideZones(AIRSIDE_ZONES_LIST.map((z) => z.name)));
  };

  const handleSelectRunways = () => {
    const runways = AIRSIDE_ZONES_LIST.filter((z) => z.nomor <= 3).map((z) => z.name);
    onChange(formatSelectedAirsideZones(runways));
  };

  const handleClear = () => {
    onChange(AIRSIDE_ZONES_LIST[0].name);
    onSubareaChange?.('', '');
  };

  // Subareas available for currently selected zone(s)
  const activeZoneIds: OperationalZoneId[] = AIRSIDE_ZONES_LIST.filter((z) =>
    isSelected(z.name)
  ).map((z) => z.zoneId);
  const availableSubareas = activeZoneIds.flatMap((zid) => getSubareasForZone(zid));

  return (
    <div className="space-y-2">
      {/* Header & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <label className="text-xs font-bold text-[#263238] dark:text-slate-100 flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-[#0E6B6E]" />
            <span>{label}</span>
            {required && <span className="text-[#B92B1C]">*</span>}
          </label>
          <span className="text-[11px] font-semibold text-[#0E6B6E] bg-[#E8F7F7] border border-[#79CDD0]/60 px-2 py-0.5 rounded tabular-nums">
            {selectedZones.length} Zona Terpilih
          </span>
        </div>

        <div className="flex items-center gap-1 text-[11px] flex-wrap">
          <button
            type="button"
            onClick={() => setShowMapVisual(!showMapVisual)}
            className="px-2.5 py-0.5 rounded-lg bg-[#F9FBFC] hover:bg-[#E8F7F7] text-[#263238] font-medium flex items-center gap-1 border border-[#E5E7EB] hover:border-[#79CDD0] transition cursor-pointer"
            title="Lihat Denah 6 Zona Operasional CGK"
          >
            <Layers className="w-3 h-3 text-[#0E6B6E]" />
            <span>{showMapVisual ? 'Tutup Denah' : 'Denah 6 Zona'}</span>
          </button>
          <button
            type="button"
            onClick={handleSelectAll}
            className="px-2.5 py-0.5 rounded-lg bg-[#E8F7F7] hover:bg-[#79CDD0]/30 text-[#0E6B6E] font-medium border border-[#79CDD0]/60 transition cursor-pointer"
          >
            Semua (1–6)
          </button>
          <button
            type="button"
            onClick={handleSelectRunways}
            className="px-2.5 py-0.5 rounded-lg bg-[#FFF4E5] hover:bg-[#FCB040]/25 text-[#9A5B00] font-medium border border-[#FCB040]/50 transition cursor-pointer"
          >
            Runway (1–3)
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="px-1.5 py-0.5 rounded-lg text-[#64748B] hover:text-[#263238] hover:bg-[#F5F7F9] transition cursor-pointer"
            title="Reset ke Zona 1"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Explicit non-risk clarification */}
      <div className="text-[11px] text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
        <Info className="w-3.5 h-3.5 text-[#0E6B6E] shrink-0" />
        <span>
          Warna &amp; nomor Zona 1–6 menandakan pembagian wilayah operasional CGK, bukan tingkat risiko keselamatan.
        </span>
      </div>

      {/* Light Corporate Schematic Aerodrome Map */}
      {showMapVisual && (
        <div className="bg-[#F9FBFC] dark:bg-[#0D1624] text-[#263238] dark:text-slate-100 rounded-xl p-3 border border-[#E5E7EB] dark:border-[#1E334D] space-y-2 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] pb-1.5 border-b border-[#E5E7EB] dark:border-[#1E334D]">
            <span className="font-bold flex items-center gap-1 text-[#0E6B6E] dark:text-[#79CDD0]">
              <Info className="w-3.5 h-3.5" />
              <span>Skema Pembagian 6 Zona Operasional CGK</span>
            </span>
            <span className="text-[#64748B] text-[10px]">Klik zona pada skema untuk memilih</span>
          </div>

          <div className="relative bg-[#F5F7F9] dark:bg-[#132236] rounded-xl p-3 border border-[#E5E7EB] dark:border-[#1E334D] select-none overflow-hidden">
            <svg
              viewBox="0 0 640 245"
              className="w-full h-auto max-h-[225px]"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* ZONA 3 — Runway 3 (06/24) */}
              <g
                onClick={() => toggleZone(AIRSIDE_ZONES_LIST[2].name)}
                className="cursor-pointer transition-opacity hover:opacity-90"
              >
                <rect
                  x="150"
                  y="10"
                  width="365"
                  height="28"
                  rx="6"
                  fill={isSelected(AIRSIDE_ZONES_LIST[2].name) ? '#A2C02F' : '#F2F7E8'}
                  stroke="#A2C02F"
                  strokeWidth="2"
                />
                <text
                  x="332"
                  y="28"
                  fill={isSelected(AIRSIDE_ZONES_LIST[2].name) ? '#FFFFFF' : '#4C660C'}
                  fontSize="11.5"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  ZONA 3 · Runway 3 (06/24) · NP3, M1–M2, M7–M8, N3M–N8M
                </text>
              </g>

              {/* ZONA 2 — Runway 2 (07L/25R) */}
              <g
                onClick={() => toggleZone(AIRSIDE_ZONES_LIST[1].name)}
                className="cursor-pointer transition-opacity hover:opacity-90"
              >
                <rect
                  x="115"
                  y="46"
                  width="410"
                  height="28"
                  rx="6"
                  fill={isSelected(AIRSIDE_ZONES_LIST[1].name) ? '#FCB040' : '#FFF4E5'}
                  stroke="#FCB040"
                  strokeWidth="2"
                />
                <text
                  x="320"
                  y="64"
                  fill={isSelected(AIRSIDE_ZONES_LIST[1].name) ? '#FFFFFF' : '#9A5B00'}
                  fontSize="11.5"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  ZONA 2 · Runway 2 (07L/25R) · Taxiway N1–N9
                </text>
              </g>

              {/* ZONA 5 — West Side Operational Facilities */}
              <g
                onClick={() => toggleZone(AIRSIDE_ZONES_LIST[4].name)}
                className="cursor-pointer transition-opacity hover:opacity-90"
              >
                <rect
                  x="12"
                  y="82"
                  width="112"
                  height="114"
                  rx="8"
                  fill={isSelected(AIRSIDE_ZONES_LIST[4].name) ? '#2878A8' : '#EAF4FA'}
                  stroke="#2878A8"
                  strokeWidth="2"
                />
                <text
                  x="68"
                  y="124"
                  fill={isSelected(AIRSIDE_ZONES_LIST[4].name) ? '#FFFFFF' : '#164E70'}
                  fontSize="15"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  ZONA 5
                </text>
                <text
                  x="68"
                  y="140"
                  fill={isSelected(AIRSIDE_ZONES_LIST[4].name) ? '#E0F2FE' : '#2878A8'}
                  fontSize="8.5"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  West Side Facilities
                </text>
                <text
                  x="68"
                  y="155"
                  fill={isSelected(AIRSIDE_ZONES_LIST[4].name) ? '#E0F2FE' : '#475569'}
                  fontSize="7.5"
                  textAnchor="middle"
                >
                  GMF · MFS · SHIPS
                </text>
                <text
                  x="68"
                  y="167"
                  fill={isSelected(AIRSIDE_ZONES_LIST[4].name) ? '#E0F2FE' : '#475569'}
                  fontSize="7.5"
                  textAnchor="middle"
                >
                  GSO · Apron J · TOD M1
                </text>
              </g>

              {/* ZONA 4 — West Cross / East Cross */}
              <g
                onClick={() => toggleZone(AIRSIDE_ZONES_LIST[3].name)}
                className="cursor-pointer transition-opacity hover:opacity-90"
              >
                <rect
                  x="132"
                  y="82"
                  width="64"
                  height="114"
                  rx="6"
                  fill={isSelected(AIRSIDE_ZONES_LIST[3].name) ? '#F26657' : '#FFF0EE'}
                  stroke="#F26657"
                  strokeWidth="2"
                />
                <text
                  x="164"
                  y="134"
                  fill={isSelected(AIRSIDE_ZONES_LIST[3].name) ? '#FFFFFF' : '#B92B1C'}
                  fontSize="11"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  ZONA 4
                </text>
                <text
                  x="164"
                  y="148"
                  fill={isSelected(AIRSIDE_ZONES_LIST[3].name) ? '#FFF0EE' : '#B92B1C'}
                  fontSize="8"
                  textAnchor="middle"
                >
                  West Cross
                </text>

                <rect
                  x="506"
                  y="82"
                  width="120"
                  height="114"
                  rx="6"
                  fill={isSelected(AIRSIDE_ZONES_LIST[3].name) ? '#F26657' : '#FFF0EE'}
                  stroke="#F26657"
                  strokeWidth="2"
                />
                <text
                  x="566"
                  y="134"
                  fill={isSelected(AIRSIDE_ZONES_LIST[3].name) ? '#FFFFFF' : '#B92B1C'}
                  fontSize="11"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  ZONA 4
                </text>
                <text
                  x="566"
                  y="148"
                  fill={isSelected(AIRSIDE_ZONES_LIST[3].name) ? '#FFF0EE' : '#B92B1C'}
                  fontSize="8"
                  textAnchor="middle"
                >
                  East Cross &amp; Penghubung
                </text>
              </g>

              {/* ZONA 6 — Central Airport Area */}
              <g
                onClick={() => toggleZone(AIRSIDE_ZONES_LIST[5].name)}
                className="cursor-pointer transition-opacity hover:opacity-90"
              >
                <rect
                  x="204"
                  y="82"
                  width="294"
                  height="114"
                  rx="8"
                  fill={isSelected(AIRSIDE_ZONES_LIST[5].name) ? '#267D78' : '#E7F4F3'}
                  stroke="#267D78"
                  strokeWidth="2"
                />
                <text
                  x="351"
                  y="122"
                  fill={isSelected(AIRSIDE_ZONES_LIST[5].name) ? '#FFFFFF' : '#134E4A'}
                  fontSize="16"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  ZONA 6 · Central Airport Area
                </text>
                <text
                  x="351"
                  y="142"
                  fill={isSelected(AIRSIDE_ZONES_LIST[5].name) ? '#CCFBF1' : '#267D78'}
                  fontSize="9.5"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  Terminal 1, 2, 3 · Apron A–I
                </text>
                <text
                  x="351"
                  y="158"
                  fill={isSelected(AIRSIDE_ZONES_LIST[5].name) ? '#CCFBF1' : '#475569'}
                  fontSize="8.5"
                  textAnchor="middle"
                >
                  Area Kargo · Area VVIP · Fasilitas Tengah
                </text>
              </g>

              {/* ZONA 1 — Runway 1 (07R/25L) */}
              <g
                onClick={() => toggleZone(AIRSIDE_ZONES_LIST[0].name)}
                className="cursor-pointer transition-opacity hover:opacity-90"
              >
                <rect
                  x="85"
                  y="204"
                  width="475"
                  height="28"
                  rx="6"
                  fill={isSelected(AIRSIDE_ZONES_LIST[0].name) ? '#79CDD0' : '#E8F7F7'}
                  stroke="#79CDD0"
                  strokeWidth="2"
                />
                <text
                  x="322"
                  y="222"
                  fill={isSelected(AIRSIDE_ZONES_LIST[0].name) ? '#102A2C' : '#0E6B6E'}
                  fontSize="11.5"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  ZONA 1 · Runway 1 (07R/25L) · SP1–SP2, S1–S9, SC1–SC9
                </text>
              </g>
            </svg>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5 text-[10px] pt-1 text-[#64748B]">
            {AIRSIDE_ZONES_LIST.map((z) => (
              <div key={z.id} className="flex items-center gap-1 truncate">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: z.color }}
                />
                <span className="truncate font-medium">
                  {z.nomor}: {z.alias}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6 Operational Zone Cards Grid */}
      <div
        className={`grid grid-cols-1 ${
          compact ? 'sm:grid-cols-2 md:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3'
        } gap-2`}
      >
        {AIRSIDE_ZONES_LIST.map((zone) => {
          const active = isSelected(zone.name);
          return (
            <div
              key={zone.id}
              onClick={() => toggleZone(zone.name)}
              className={`p-2.5 rounded-xl border transition-all cursor-pointer select-none flex items-start gap-2.5 relative ${
                active
                  ? 'bg-[#E8F7F7] dark:bg-[#132C30] border-[#79CDD0] ring-2 ring-[#79CDD0]/40 shadow-2xs'
                  : 'bg-white dark:bg-[#111D2E] border-[#E5E7EB] dark:border-[#1E334D] hover:border-[#79CDD0]/60 hover:bg-[#F9FBFC] text-[#263238] dark:text-slate-100'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 transition-colors border ${
                  active
                    ? 'bg-[#79CDD0] border-[#0E6B6E]/30 text-[#263238]'
                    : 'border-[#E5E7EB] bg-white hover:border-[#79CDD0]'
                }`}
              >
                {active && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className="w-5 h-5 rounded-full text-white font-black text-[11px] flex items-center justify-center shrink-0 shadow-2xs tabular-nums"
                    style={{ backgroundColor: zone.color }}
                  >
                    {zone.nomor}
                  </span>
                  <span className="text-xs font-bold text-[#263238] dark:text-white">
                    {zone.id}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.2 rounded border ${zone.badgeBg} ${zone.badgeBorder} ${zone.badgeText}`}
                  >
                    {zone.alias}
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1 line-clamp-2 leading-tight">
                  {zone.coverage}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Optional Subarea Picker when callback provided */}
      {onSubareaChange && availableSubareas.length > 0 && (
        <div className="pt-1 flex flex-wrap items-center gap-2">
          <label className="text-[11px] font-semibold text-[#64748B] shrink-0">
            Subarea / Fasilitas:
          </label>
          <select
            value={subareaId || ''}
            onChange={(e) => {
              const sid = e.target.value;
              const found = availableSubareas.find((s) => s.subarea_id === sid);
              onSubareaChange(sid, found ? found.subarea_name : '');
            }}
            className="rounded-lg border border-[#E5E7EB] dark:border-[#1E334D] bg-white dark:bg-[#111D2E] px-2.5 py-1 text-xs text-[#263238] dark:text-slate-100"
          >
            <option value="">-- Pilih Subarea Operasional (Opsional) --</option>
            {availableSubareas.map((sub) => (
              <option key={sub.subarea_id} value={sub.subarea_id}>
                {sub.subarea_id} · {sub.subarea_name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Selected Zones Summary */}
      {selectedZones.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] text-[#64748B] font-medium">Ringkasan Zona:</span>
          {selectedZones.map((zName) => {
            const meta = AIRSIDE_ZONES_LIST.find((item) => item.name === zName);
            return (
              <span
                key={zName}
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border shadow-2xs ${
                  meta
                    ? `${meta.badgeBg} ${meta.badgeBorder} ${meta.badgeText}`
                    : 'bg-[#F9FBFC] text-[#263238] border-[#E5E7EB]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta?.color || '#64748B' }}
                />
                <span>{meta ? meta.id : zName}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleZone(zName);
                  }}
                  className="hover:opacity-75 text-xs font-black cursor-pointer ml-0.5"
                  title="Hapus zona ini"
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

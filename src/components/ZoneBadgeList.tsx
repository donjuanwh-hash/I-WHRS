import React from 'react';
import {
  AIRSIDE_ZONES_LIST,
  OperationalZoneId,
  parseSelectedAirsideZones,
} from '../types';
import { getOperationalZoneMeta } from '../utils/operationalZones';

interface ZoneBadgeListProps {
  zonaString: string;
  zoneId?: OperationalZoneId;
  subareaName?: string;
  maxDisplay?: number;
  className?: string;
}

export const ZoneBadgeList: React.FC<ZoneBadgeListProps> = ({
  zonaString,
  zoneId,
  subareaName,
  maxDisplay = 4,
  className = '',
}) => {
  const zones = parseSelectedAirsideZones(zonaString);

  if (zones.length === 0 && (!zoneId || zoneId === 'UNASSIGNED')) {
    return (
      <span
        className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-600"
        title="Belum terpetakan ke Zona 1–6"
      >
        <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
        <span>Unassigned Zone</span>
      </span>
    );
  }

  const effectiveZones =
    zones.length > 0
      ? zones
      : zoneId
      ? [getOperationalZoneMeta(zoneId).zone_name]
      : ['Unassigned Zone'];

  const displayed = effectiveZones.slice(0, maxDisplay);
  const remainingCount = effectiveZones.length - maxDisplay;

  return (
    <div className={`flex flex-wrap items-center gap-1 ${className}`}>
      {displayed.map((zName) => {
        if (zName === 'Unassigned Zone') {
          return (
            <span
              key="unassigned"
              title="Lokasi berada di luar poligon resmi atau belum memiliki atribusi zona"
              className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-600"
            >
              <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
              <span>Unassigned Zone</span>
            </span>
          );
        }

        const meta = AIRSIDE_ZONES_LIST.find(
          (z) => z.name === zName || zName.includes(z.id) || zName.includes(z.zoneId)
        );
        if (meta) {
          return (
            <span
              key={meta.id}
              title={`${meta.name} — ${meta.coverage} (Area Operasional, bukan tingkat risiko)`}
              className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border shadow-2xs ${meta.badgeBg} ${meta.badgeBorder} ${meta.badgeText}`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: meta.color }}
              />
              <span>{meta.id}</span>
              <span className="hidden sm:inline font-normal opacity-85 text-[9px] max-w-[130px] truncate">
                ({meta.alias.replace('Runway ', 'RWY ')})
              </span>
            </span>
          );
        }

        return (
          <span
            key={zName}
            className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#F9FBFC] border border-[#E5E7EB] text-[#263238] truncate max-w-[140px]"
            title={zName}
          >
            {zName}
          </span>
        );
      })}

      {subareaName && (
        <span
          className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white border border-[#E5E7EB] text-[#64748B] truncate max-w-[130px]"
          title={`Subarea: ${subareaName}`}
        >
          {subareaName}
        </span>
      )}

      {remainingCount > 0 && (
        <span
          title={effectiveZones.slice(maxDisplay).join(', ')}
          className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/60 tabular-nums"
        >
          +{remainingCount} Zona
        </span>
      )}
    </div>
  );
};

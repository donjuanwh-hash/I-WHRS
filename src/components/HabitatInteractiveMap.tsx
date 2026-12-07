import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Bird,
  CheckCircle2,
  Cloud,
  Compass,
  Crosshair,
  Droplets,
  Edit,
  ExternalLink,
  Filter,
  Flame,
  Info,
  Layers,
  MapPin,
  Plane,
  Radio,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Trees,
  User,
  Calendar,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AIRSIDE_ZONES_LIST,
  DEFAULT_KKOP_SURFACE_CONFIGS,
  KKOP_OFFICIAL_DISCLAIMER,
  KKOP_RUNWAYS,
  KkopHatchPattern,
  KkopRunwayCode,
  KkopSurface,
  KkopSurfaceTypeConfig,
  KegiatanPelumpuhan,
  MonitoringHabitat,
  OperationalZoneId,
  OperationalZonePolygon,
  PatrolSession,
  PetugasWildlife,
  WildlifeOccurrence,
  WildlifeStrike,
} from '../types';
import {
  buildReportKkopMetadata,
  findKkopSurfacesAtPoint,
  geoJsonGeometryToLeafletLatLngs,
  normalizeRunwayList,
  resolveActiveKkopVersion,
  simplifyKkopGeometryForZoom,
} from '../utils/kkopGeo';
import {
  AERODROME_MANUAL_FEATURES,
  OPERATIONAL_ZONES_CATALOG,
  detectPrimaryZoneFromCoordinate,
  getOperationalZoneMeta,
  resolveRecordPrimaryZone,
} from '../utils/operationalZones';
import { KkopPointCheckPanel } from './KkopPointCheckPanel';

// Koordinat Pusat Bandara Internasional Soekarno-Hatta (CGK)
const CGK_CENTER_LAT = -6.1256;
const CGK_CENTER_LNG = 106.6559;

// Preset Titik Hotspot Airside Bandara Soekarno-Hatta
export const CGK_AIRSIDE_PRESETS = [
  {
    name: 'Runway 07L / 25R North (Shoulder Strip)',
    lat: -6.1192,
    lng: 106.6485,
    zone: 'North Airside',
    type: 'genangan_air' as const,
    desc: 'Area rumput sisi utara landas pacu 07L sering terdapat cekungan air pasca hujan.',
  },
  {
    name: 'Kolam Retensi SC-4 / Taxiway Papa',
    lat: -6.1215,
    lng: 106.662,
    zone: 'Central-North Airside',
    type: 'genangan_air' as const,
    desc: 'Kolam retensi penampung limpasan air hujan dan rawan pakan burung kuntul/blekok.',
  },
  {
    name: 'Saluran Drainase Terbuka & Culvert NC-3',
    lat: -6.1175,
    lng: 106.668,
    zone: 'North Perimeter',
    type: 'sarang_satwa' as const,
    desc: 'Tanggul tanah berpasir rawan sarang liang biawak dan tempat bersarang burung tanah.',
  },
  {
    name: 'Runway 07R / 25L South (Shoulder Strip)',
    lat: -6.1368,
    lng: 106.6512,
    zone: 'South Airside',
    type: 'genangan_air' as const,
    desc: 'Shoulder runway selatan dekat taxiway SC5 rawan genangan air di rumput.',
  },
  {
    name: 'Perimeter Selatan 25L & RESA 24',
    lat: -6.1385,
    lng: 106.6582,
    zone: 'South-East Perimeter',
    type: 'sarang_satwa' as const,
    desc: 'Semak belukar tepi pagar perimeter tempat bersarang burung tekukur dan sarang tikus.',
  },
  {
    name: 'Stilling Basin Gardu T11 (Tengah)',
    lat: -6.1278,
    lng: 106.6542,
    zone: 'Center Airside',
    type: 'genangan_air' as const,
    desc: 'Kolam sedimentasi tengah rawan pertumbuhan gulma air dan sarang serangga pakan burung.',
  },
  {
    name: 'Taxiway Echo & Sisi Rumput NP3',
    lat: -6.1235,
    lng: 106.646,
    zone: 'West Apron/Taxiway',
    type: 'vegetasi_tinggi' as const,
    desc: 'Pertumbuhan rumput cepat meninggi (>20 cm) memerlukan pemotongan tractor mower.',
  },
];

// Titik referensi zona operasional 1-6 (hanya untuk layer referensi Zona 1-6, bukan KKOP)
const ZONE_REF_COORDS: Record<number, [number, number]> = {
  1: [-6.1365, 106.652],
  2: [-6.1195, 106.652],
  3: [-6.1095, 106.654],
  4: [-6.126, 106.678],
  5: [-6.125, 106.632],
  6: [-6.1275, 106.655],
};

function getHatchPatternId(configId: string): string {
  return `kkop-pattern-${configId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

function buildSvgPatternMarkup(
  patternId: string,
  color: string,
  hatch: KkopHatchPattern
): string {
  switch (hatch) {
    case 'diagonal-right':
      return `<pattern id="${patternId}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="10" height="10" fill="${color}" fill-opacity="0.16" />
        <line x1="0" y1="0" x2="0" y2="10" stroke="${color}" stroke-width="2.5" stroke-opacity="0.7" />
      </pattern>`;
    case 'diagonal-left':
      return `<pattern id="${patternId}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
        <rect width="10" height="10" fill="${color}" fill-opacity="0.16" />
        <line x1="0" y1="0" x2="0" y2="10" stroke="${color}" stroke-width="2.5" stroke-opacity="0.7" />
      </pattern>`;
    case 'crosshatch':
      return `<pattern id="${patternId}" width="10" height="10" patternUnits="userSpaceOnUse">
        <rect width="10" height="10" fill="${color}" fill-opacity="0.18" />
        <path d="M0 0 L10 10 M10 0 L0 10" stroke="${color}" stroke-width="1.8" stroke-opacity="0.75" />
      </pattern>`;
    case 'horizontal':
      return `<pattern id="${patternId}" width="10" height="8" patternUnits="userSpaceOnUse">
        <rect width="10" height="8" fill="${color}" fill-opacity="0.14" />
        <line x1="0" y1="4" x2="10" y2="4" stroke="${color}" stroke-width="2" stroke-opacity="0.65" />
      </pattern>`;
    case 'vertical':
      return `<pattern id="${patternId}" width="8" height="10" patternUnits="userSpaceOnUse">
        <rect width="8" height="10" fill="${color}" fill-opacity="0.14" />
        <line x1="4" y1="0" x2="4" y2="10" stroke="${color}" stroke-width="2" stroke-opacity="0.65" />
      </pattern>`;
    case 'dots':
    default:
      return `<pattern id="${patternId}" width="10" height="10" patternUnits="userSpaceOnUse">
        <rect width="10" height="10" fill="${color}" fill-opacity="0.14" />
        <circle cx="5" cy="5" r="2" fill="${color}" fill-opacity="0.75" />
      </pattern>`;
  }
}

export interface HabitatInteractiveMapProps {
  records: MonitoringHabitat[];
  occurrences?: WildlifeOccurrence[];
  strikes?: WildlifeStrike[];
  pelumpuhan?: KegiatanPelumpuhan[];
  patrolSessions?: PatrolSession[];
  activeMonth: string;
  officers: PetugasWildlife[];
  isAdmin: boolean;
  onSaveRecord: (record: MonitoringHabitat) => void;
  onDeleteRecord?: (id: string) => void;
  onOpenEditRecord?: (record: MonitoringHabitat) => void;
  // KKOP props
  kkopSurfaces?: KkopSurface[];
  kkopConfigs?: KkopSurfaceTypeConfig[];
  isKkopOfflineCache?: boolean;
  kkopCachedAt?: string | null;
  onLazyLoadKkop?: () => Promise<void> | void;
  onOpenKkopAdmin?: () => void;
  selectedKawasanFilter?: string;
  selectedRunwayFilter?: string;
  // Six Operational Zones props
  operationalZonePolygons?: OperationalZonePolygon[];
  onOpenZoneAdmin?: () => void;
  defaultShowZonesOverlay?: boolean;
  selectedZoneFilter?: OperationalZoneId | 'ALL';
  onSelectZone?: (zoneId: OperationalZoneId) => void;
}

export const HabitatInteractiveMap: React.FC<HabitatInteractiveMapProps> = ({
  records,
  occurrences = [],
  strikes = [],
  pelumpuhan = [],
  patrolSessions = [],
  activeMonth,
  officers,
  isAdmin,
  onSaveRecord,
  onDeleteRecord,
  onOpenEditRecord,
  kkopSurfaces = [],
  kkopConfigs = DEFAULT_KKOP_SURFACE_CONFIGS,
  isKkopOfflineCache = false,
  kkopCachedAt = null,
  onLazyLoadKkop,
  onOpenKkopAdmin,
  selectedKawasanFilter = 'all',
  selectedRunwayFilter = 'all',
  operationalZonePolygons = [],
  onOpenZoneAdmin,
  defaultShowZonesOverlay = false,
  selectedZoneFilter = 'ALL',
  onSelectZone,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const kkopLayerRef = useRef<L.LayerGroup | null>(null);
  const kkopRendererRef = useRef<L.SVG | null>(null);
  const icaoRadiusLayerRef = useRef<L.LayerGroup | null>(null);
  const zonesLayerRef = useRef<L.LayerGroup | null>(null);
  const aerodromeManualLayerRef = useRef<L.LayerGroup | null>(null);
  const pillarMarkersLayerRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const tempPinMarkerRef = useRef<L.Marker | null>(null);
  const cekPinMarkerRef = useRef<L.Marker | null>(null);

  // Filter & Layer Toggle States
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mapZoom, setMapZoom] = useState<number>(13);

  // Layer Controls: Heat Hotspot, Radius ICAO, 6 Zona Operasional, WOR/WHR/WSR, Aerodrome Manual, KKOP
  const [showHeatHotspot, setShowHeatHotspot] = useState<boolean>(false);
  const [showIcaoRadius, setShowIcaoRadius] = useState<boolean>(true);
  const [showZonesOverlay, setShowZonesOverlay] = useState<boolean>(defaultShowZonesOverlay);
  const [showWorLayer, setShowWorLayer] = useState<boolean>(false);
  const [showWhrLayer, setShowWhrLayer] = useState<boolean>(false);
  const [showWsrLayer, setShowWsrLayer] = useState<boolean>(false);
  const [showAerodromeManual, setShowAerodromeManual] = useState<boolean>(false);
  const [showKkopLayer, setShowKkopLayer] = useState<boolean>(false);
  const [kkopLazyLoading, setKkopLazyLoading] = useState<boolean>(false);
  const [kkopOpacity, setKkopOpacity] = useState<number>(0.45);
  const [enabledSurfaceTypes, setEnabledSurfaceTypes] = useState<Record<string, boolean>>({});
  const [enabledRunways, setEnabledRunways] = useState<Record<KkopRunwayCode, boolean>>({
    '06/24': true,
    '07L/25R': true,
    '07R/25L': true,
  });

  // Map Tap Mode: 'inspect' (Cek KKOP & Zona) vs 'pin_report' (Drop pin report)
  const [mapInteractionMode, setMapInteractionMode] = useState<'inspect' | 'pin_report'>('inspect');
  const mapInteractionModeRef = useRef(mapInteractionMode);
  mapInteractionModeRef.current = mapInteractionMode;

  const kkopSurfacesRef = useRef<KkopSurface[]>(kkopSurfaces);
  kkopSurfacesRef.current = kkopSurfaces;

  const operationalZonePolygonsRef = useRef<OperationalZonePolygon[]>(operationalZonePolygons);
  operationalZonePolygonsRef.current = operationalZonePolygons;

  const onSelectZoneRef = useRef(onSelectZone);
  onSelectZoneRef.current = onSelectZone;

  // Cek KKOP Drawer/Panel state
  const [showCekKkopPanel, setShowCekKkopPanel] = useState<boolean>(false);
  const [cekKkopCoord, setCekKkopCoord] = useState<{ lat: number; lng: number } | null>(null);

  // Selected spot details drawer
  const [activeRecord, setActiveRecord] = useState<MonitoringHabitat | null>(null);

  // Quick Add Pin Modal state
  const [isQuickAddOpen, setIsQuickAddOpen] = useState<boolean>(false);
  const [pinnedCoord, setPinnedCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [quickForm, setQuickForm] = useState({
    kategori: 'genangan_air',
    lokasi: '',
    luas: '',
    dokumentasi: '',
    personel: officers[0]?.nama || 'Petugas Wildlife',
    kondisi: 'Aktif / Perlu Tindakan',
    tanggal: new Date().toISOString().split('T')[0],
  });

  const [geoLocating, setGeoLocating] = useState<boolean>(false);

  // Sync enabledSurfaceTypes when configs change
  useEffect(() => {
    setEnabledSurfaceTypes((prev) => {
      const next = { ...prev };
      kkopConfigs.forEach((cfg) => {
        if (next[cfg.nama] === undefined) {
          next[cfg.nama] = cfg.aktif;
        }
      });
      return next;
    });
  }, [kkopConfigs]);

  const activeKkopVersion = useMemo(
    () => resolveActiveKkopVersion(kkopSurfaces),
    [kkopSurfaces]
  );

  // Trigger lazy load when KKOP toggle or Cek KKOP panel is activated
  const handleToggleKkopLayer = async () => {
    const nextVal = !showKkopLayer;
    setShowKkopLayer(nextVal);
    if (nextVal && onLazyLoadKkop) {
      setKkopLazyLoading(true);
      try {
        await onLazyLoadKkop();
      } finally {
        setKkopLazyLoading(false);
      }
    }
  };

  const handleOpenCekKkop = async () => {
    const next = !showCekKkopPanel;
    setShowCekKkopPanel(next);
    if (next && onLazyLoadKkop) {
      await onLazyLoadKkop();
    }
  };

  // Filtered list of habitat records (supports category, search, AND dashboard KKOP/runway filter)
  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      if (selectedCategory !== 'all') {
        const cat =
          rec.kategori ||
          (rec.dokumentasi?.toLowerCase().includes('sarang') ? 'sarang_satwa' : 'genangan_air');
        if (cat !== selectedCategory) return false;
      }

      if (selectedKawasanFilter !== 'all' || selectedRunwayFilter !== 'all') {
        const meta =
          rec.kkop_info ||
          buildReportKkopMetadata(rec.latitude, rec.longitude, kkopSurfaces);
        if (!meta) return false;
        if (
          selectedKawasanFilter !== 'all' &&
          !meta.kawasan_list.includes(selectedKawasanFilter)
        ) {
          return false;
        }
        if (
          selectedRunwayFilter !== 'all' &&
          !meta.runway_terkait.includes(selectedRunwayFilter as KkopRunwayCode)
        ) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchText = `${rec.lokasi} ${rec.dokumentasi} ${rec.personel} ${rec.nomor || ''}`.toLowerCase();
        if (!matchText.includes(q)) return false;
      }
      return true;
    });
  }, [records, selectedCategory, searchQuery, selectedKawasanFilter, selectedRunwayFilter, kkopSurfaces]);

  const stats = useMemo(() => {
    let genangan = 0;
    let sarang = 0;
    let vegetasi = 0;
    let sampah = 0;
    let pohon = 0;
    let drone = 0;
    records.forEach((r) => {
      const cat =
        r.kategori ||
        (r.dokumentasi?.toLowerCase().includes('sarang') ? 'sarang_satwa' : 'genangan_air');
      if (cat === 'genangan_air') genangan++;
      else if (cat === 'sarang_satwa') sarang++;
      else if (cat === 'vegetasi_tinggi') vegetasi++;
      else if (cat === 'pembuangan_sampah') sampah++;
      else if (cat === 'pohon_tinggi') pohon++;
      else if (cat === 'aktivitas_drone') drone++;
    });
    return {
      total: records.length,
      genangan,
      sarang,
      vegetasi,
      sampah,
      pohon,
      drone,
    };
  }, [records]);

  const createCategoryIcon = (category?: string, isSelected = false) => {
    let bgClass = 'bg-blue-600 text-white border-white';
    let labelEmoji = '💧';

    if (category === 'sarang_satwa') {
      bgClass = 'bg-amber-600 text-white border-white';
      labelEmoji = '🪺';
    } else if (category === 'vegetasi_tinggi') {
      bgClass = 'bg-emerald-600 text-white border-white';
      labelEmoji = '🌿';
    } else if (category === 'pembuangan_sampah') {
      bgClass = 'bg-orange-600 text-white border-white';
      labelEmoji = '🗑️';
    } else if (category === 'pohon_tinggi') {
      bgClass = 'bg-teal-700 text-white border-white';
      labelEmoji = '🌲';
    } else if (category === 'aktivitas_drone') {
      bgClass = 'bg-purple-700 text-white border-white';
      labelEmoji = '🛸';
    }

    const scale = isSelected ? 'scale-125 ring-4 ring-amber-400' : 'hover:scale-110';

    return L.divIcon({
      className: 'custom-map-pin',
      html: `
        <div class="relative flex items-center justify-center transition-transform duration-150 ${scale}">
          <div class="w-8 h-8 rounded-full ${bgClass} border-2 shadow-lg flex items-center justify-center text-xs">
            ${labelEmoji}
          </div>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -18],
    });
  };

  // Helper to open KKOP + 6 Operational Zone inspection popup on map tap
  const openKkopInspectionPopup = (map: L.Map, lat: number, lng: number) => {
    const { matched, strictest } = findKkopSurfacesAtPoint(
      lat,
      lng,
      kkopSurfacesRef.current
    );
    const zoneMatch = detectPrimaryZoneFromCoordinate(
      lat,
      lng,
      operationalZonePolygonsRef.current
    );
    const zoneMeta = getOperationalZoneMeta(zoneMatch.zone_id);

    setCekKkopCoord({ lat, lng });

    if (cekPinMarkerRef.current) {
      cekPinMarkerRef.current.setLatLng([lat, lng]);
    } else {
      const cekIcon = L.divIcon({
        className: 'kkop-inspect-pin',
        html: `<div class="w-7 h-7 rounded-full bg-[#0E6B6E] text-white border-2 border-[#FCB040] shadow-lg flex items-center justify-center font-black text-xs">+</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      cekPinMarkerRef.current = L.marker([lat, lng], { icon: cekIcon }).addTo(map);
    }

    const zoneBadgeHtml = `
      <div style="padding:7px 9px;border-radius:8px;background:${zoneMeta.softBg};border:1px solid ${zoneMeta.borderColor};margin-bottom:8px;">
        <div style="font-weight:800;color:${zoneMeta.textColor};display:flex;align-items:center;gap:6px;">
          <span style="display:inline-block;width:10px;height:10px;border-radius:999px;background:${zoneMeta.color};"></span>
          <span>Zona Operasional: ${zoneMatch.zone_name}</span>
        </div>
        <div style="font-size:12px;color:#475569;margin-top:2px;">
          ${
            zoneMatch.zone_id === 'UNASSIGNED'
              ? operationalZonePolygonsRef.current.length === 0
                ? 'Poligon resmi Zona 1–6 belum diunggah Administrator (titik ditandai Unassigned Zone).'
                : 'Koordinat berada di luar batas poligon resmi Zona 1–6.'
              : `Kategori: ${zoneMatch.operational_category} (Area operasional, bukan tingkat risiko)`
          }
        </div>
      </div>
    `;

    const bodyHtml = !strictest
      ? `
        <div style="font-family:inherit;font-size:14px;line-height:1.45;min-width:240px;max-width:310px;">
          <div style="font-weight:800;color:#263238;margin-bottom:4px;">Inspeksi Titik CGK (Zona &amp; KKOP)</div>
          <div style="color:#475569;margin-bottom:6px;font-size:13px;">Koordinat: <b>${lat.toFixed(5)}, ${lng.toFixed(5)}</b></div>
          ${zoneBadgeHtml}
          <div style="padding:6px 8px;border-radius:8px;background:#F8FAFC;border:1px solid #CBD5E1;color:#334155;margin-bottom:6px;font-size:13px;">
            ${
              kkopSurfacesRef.current.length === 0
                ? 'Data resmi KKOP CGK belum dimuat oleh Administrator.'
                : 'Titik ini berada <b>di luar</b> poligon KKOP yang aktif.'
            }
          </div>
          <div style="font-size:12px;color:#475569;border-top:1px solid #E2E8F0;padding-top:6px;">
            ${KKOP_OFFICIAL_DISCLAIMER}
          </div>
        </div>
      `
      : `
        <div style="font-family:inherit;font-size:14px;line-height:1.45;min-width:250px;max-width:320px;">
          <div style="font-weight:800;color:#0E6B6E;margin-bottom:4px;">Info Zona &amp; KKOP CGK</div>
          <div style="color:#475569;margin-bottom:6px;font-size:13px;">Titik: <b>${lat.toFixed(5)}, ${lng.toFixed(5)}</b></div>
          ${zoneBadgeHtml}
          <div style="padding:8px;border-radius:8px;background:#EFF6FF;border:1px solid #93C5FD;margin-bottom:8px;font-size:13px;">
            <div style="font-weight:800;color:#0F2A4A;">Batas Paling Ketat: ${strictest.batas_ketinggian_m} m ${strictest.batas_ketinggian_asli.datum_acuan}</div>
            <div style="color:#1E3A8A;">Kawasan: <b>${strictest.jenis_kawasan}</b></div>
            <div style="color:#1E3A8A;">Runway: <b>${strictest.runway_terkait.join(', ') || '-'}</b></div>
            <div style="color:#475569;margin-top:4px;">Dokumen: ${strictest.sumber_dokumen.nomor} (${strictest.sumber_dokumen.tanggal}) · Versi ${strictest.versi}</div>
          </div>
          <div style="font-weight:700;color:#0F2A4A;margin-bottom:4px;font-size:13px;">Kawasan mencakup titik ini (${matched.length}):</div>
          <ul style="margin:0 0 8px 18px;padding:0;color:#334155;font-size:12px;">
            ${matched
              .map(
                (m) =>
                  `<li>${m.jenis_kawasan} — <b>${m.batas_ketinggian_m} m ${m.batas_ketinggian_asli.datum_acuan}</b> (Rwy ${m.runway_terkait.join(', ')})</li>`
              )
              .join('')}
          </ul>
          <div style="font-size:12px;color:#92400E;background:#FFFBEB;border:1px solid #FDE68A;padding:6px 8px;border-radius:6px;">
            ${KKOP_OFFICIAL_DISCLAIMER}
          </div>
        </div>
      `;

    L.popup({ maxWidth: 340 })
      .setLatLng([lat, lng])
      .setContent(bodyHtml)
      .openOn(map);
  };

  // Initialize Leaflet Map with explicit Layer Panes (KKOP below Radius ICAO, Zones, Heat, Markers)
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [CGK_CENTER_LAT, CGK_CENTER_LNG],
      zoom: 13,
      minZoom: 10,
      maxZoom: 19,
      zoomControl: false,
    });

    // Dedicated panes for strict Z-ordering
    const kkopPane = map.createPane('kkopPane');
    kkopPane.style.zIndex = '350';
    const icaoPane = map.createPane('icaoRadiusPane');
    icaoPane.style.zIndex = '380';
    const zonesPane = map.createPane('zonesPane');
    zonesPane.style.zIndex = '385';
    const heatPane = map.createPane('heatPane');
    heatPane.style.zIndex = '390';

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | CGK WHMP &amp; KKOP',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'topright' }).addTo(map);

    const kkopRenderer = L.svg({ pane: 'kkopPane' }).addTo(map);
    kkopRendererRef.current = kkopRenderer;

    kkopLayerRef.current = L.layerGroup().addTo(map);
    icaoRadiusLayerRef.current = L.layerGroup().addTo(map);
    zonesLayerRef.current = L.layerGroup().addTo(map);
    aerodromeManualLayerRef.current = L.layerGroup().addTo(map);
    heatLayerRef.current = L.layerGroup().addTo(map);
    pillarMarkersLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    map.on('zoomend', () => {
      setMapZoom(map.getZoom());
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;

      if (mapInteractionModeRef.current === 'inspect') {
        openKkopInspectionPopup(map, lat, lng);
        return;
      }

      setPinnedCoord({ lat, lng });

      let closestPreset = CGK_AIRSIDE_PRESETS[0];
      let minDistance = 999;
      CGK_AIRSIDE_PRESETS.forEach((p) => {
        const d = Math.hypot(p.lat - lat, p.lng - lng);
        if (d < minDistance) {
          minDistance = d;
          closestPreset = p;
        }
      });

      setQuickForm((prev) => ({
        ...prev,
        lokasi: prev.lokasi || closestPreset.name,
      }));

      if (tempPinMarkerRef.current) {
        tempPinMarkerRef.current.setLatLng([lat, lng]);
      } else {
        const tempIcon = L.divIcon({
          className: 'temp-pin',
          html: `
            <div class="relative flex flex-col items-center animate-bounce">
              <div class="w-8 h-8 rounded-full bg-rose-600 text-white border-2 border-white shadow-xl flex items-center justify-center font-bold text-xs">
                📍
              </div>
              <div class="w-2 h-2 bg-rose-600 rotate-45 -mt-1 shadow-sm"></div>
            </div>
          `,
          iconSize: [32, 36],
          iconAnchor: [16, 36],
        });
        tempPinMarkerRef.current = L.marker([lat, lng], { icon: tempIcon }).addTo(map);
      }

      setIsQuickAddOpen(true);
    });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Inject SVG hatch patterns into Leaflet's SVG overlay when KKOP layer renders
  const syncSvgHatchPatterns = (map: L.Map) => {
    const kkopPaneEl = map.getPane('kkopPane');
    const svgEl =
      (kkopPaneEl?.querySelector('svg') as SVGSVGElement | null) ||
      (map.getPane('overlayPane')?.querySelector('svg') as SVGSVGElement | null);
    if (!svgEl) return;

    let defs = svgEl.querySelector('defs[data-kkop-defs="true"]') as SVGDefsElement | null;
    if (!defs) {
      defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      defs.setAttribute('data-kkop-defs', 'true');
      svgEl.insertBefore(defs, svgEl.firstChild);
    }

    defs.innerHTML = kkopConfigs
      .map((cfg) =>
        buildSvgPatternMarkup(getHatchPatternId(cfg.id), cfg.warna, cfg.pola_arsir)
      )
      .join('');
  };

  // Render KKOP Polygons (below Radius ICAO & Markers, with zoom simplification & hatch patterns)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = kkopLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!showKkopLayer) return;

    const visibleSurfaces = kkopSurfaces.filter((s) => {
      if (!s.aktif) return false;
      if (enabledSurfaceTypes[s.jenis_kawasan] === false) return false;
      const rwys = normalizeRunwayList(s.runway_terkait);
      if (rwys.length > 0 && !rwys.some((r) => enabledRunways[r])) return false;
      return true;
    });

    visibleSurfaces.forEach((surface) => {
      const cfg = kkopConfigs.find((c) => c.nama === surface.jenis_kawasan);
      const color = cfg?.warna || '#1E6FD9';
      const patternId = cfg ? getHatchPatternId(cfg.id) : null;

      // Penyederhanaan geometri pada zoom jauh agar ringan di HP
      const simplifiedGeom = simplifyKkopGeometryForZoom(surface.geometry, mapZoom);
      const latLngs = geoJsonGeometryToLeafletLatLngs(simplifiedGeom);

      const poly = L.polygon(latLngs as any, {
        pane: 'kkopPane',
        renderer: kkopRendererRef.current || undefined,
        color,
        weight: 2,
        opacity: Math.min(1, kkopOpacity + 0.35),
        fillColor: color,
        fillOpacity: kkopOpacity,
      });

      poly.on('add', () => {
        syncSvgHatchPatterns(map);
        const pathEl = (poly as any)._path as SVGPathElement | undefined;
        if (pathEl && patternId) {
          pathEl.setAttribute('fill', `url(#${patternId})`);
          pathEl.style.fillOpacity = String(kkopOpacity);
        }
      });

      poly.on('click', (ev: L.LeafletMouseEvent) => {
        if (mapInteractionModeRef.current === 'inspect') {
          L.DomEvent.stopPropagation(ev);
          openKkopInspectionPopup(map, ev.latlng.lat, ev.latlng.lng);
        }
      });

      poly.addTo(layer);
    });

    setTimeout(() => syncSvgHatchPatterns(map), 30);
  }, [
    showKkopLayer,
    kkopSurfaces,
    kkopConfigs,
    enabledSurfaceTypes,
    enabledRunways,
    kkopOpacity,
    mapZoom,
  ]);

  // Render Radius ICAO (3 km, 5 km, 13 km)
  useEffect(() => {
    const layer = icaoRadiusLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showIcaoRadius) return;

    const radii = [
      { radiusM: 3000, color: '#D92D20', label: 'Radius 3 km (Zona Kritis Runway)', dash: '4,4' },
      { radiusM: 5000, color: '#F79009', label: 'Radius 5 km (ICAO Perimeter)', dash: '6,4' },
      { radiusM: 13000, color: '#0B3C7D', label: 'Radius 13 km (ICAO Doc 9137 Wildlife)', dash: '8,6' },
    ];

    radii.forEach((r) => {
      const circle = L.circle([CGK_CENTER_LAT, CGK_CENTER_LNG], {
        pane: 'icaoRadiusPane',
        radius: r.radiusM,
        color: r.color,
        weight: 2,
        dashArray: r.dash,
        fill: false,
        interactive: false,
      });
      circle.bindTooltip(r.label, { sticky: false });
      circle.addTo(layer);
    });
  }, [showIcaoRadius]);

  // Render Official 6 Operational Zones Polygons (hanya dari poligon resmi Firestore, TANPA fabrikasi geometri)
  useEffect(() => {
    const layer = zonesLayerRef.current;
    const map = mapInstanceRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showZonesOverlay) return;

    const activePolys = (operationalZonePolygons || []).filter((p) => p.aktif && p.geometry);

    if (activePolys.length > 0) {
      activePolys.forEach((polyData) => {
        const meta = getOperationalZoneMeta(polyData.zone_id);
        const isHighlighted = selectedZoneFilter !== 'ALL' && selectedZoneFilter === polyData.zone_id;
        const isDimmed = selectedZoneFilter !== 'ALL' && selectedZoneFilter !== polyData.zone_id;
        const latLngs = geoJsonGeometryToLeafletLatLngs(polyData.geometry);

        const poly = L.polygon(latLngs as any, {
          pane: 'zonesPane',
          color: meta.color,
          weight: isHighlighted ? 3.5 : 2,
          opacity: isDimmed ? 0.35 : 0.95,
          fillColor: meta.color,
          fillOpacity: isHighlighted ? 0.32 : isDimmed ? 0.08 : 0.2,
        });

        poly.bindTooltip(
          `<div style="font-size:11px;font-weight:700;color:#263238;">
            <span style="display:inline-block;width:8px;height:8px;border-radius:999px;background:${meta.color};margin-right:4px;"></span>
            ${meta.zone_name}
          </div>
          <div style="font-size:10px;color:#64748B;">${meta.operational_category} (Area Operasional)</div>`,
          { sticky: true }
        );

        poly.on('click', (ev: L.LeafletMouseEvent) => {
          onSelectZoneRef.current?.(polyData.zone_id);
          if (map && mapInteractionModeRef.current === 'inspect') {
            L.DomEvent.stopPropagation(ev);
            openKkopInspectionPopup(map, ev.latlng.lat, ev.latlng.lng);
          }
        });

        poly.addTo(layer);

        try {
          const center = poly.getBounds().getCenter();
          L.marker(center, {
            pane: 'zonesPane',
            interactive: true,
            icon: L.divIcon({
              className: 'zone-label-badge',
              html: `<div style="background:${meta.color};color:${
                meta.zone_id === 'ZONA_1' || meta.zone_id === 'ZONA_2' || meta.zone_id === 'ZONA_3'
                  ? '#1E293B'
                  : '#FFFFFF'
              };padding:2px 7px;border-radius:6px;font-weight:800;font-size:10.5px;white-space:nowrap;border:1.5px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.22);">${
                meta.shortName
              }</div>`,
              iconSize: [96, 22],
              iconAnchor: [48, 11],
            }),
          })
            .on('click', () => onSelectZoneRef.current?.(polyData.zone_id))
            .addTo(layer);
        } catch {
          // ignore bounds errors
        }
      });
    } else {
      // Tidak menggambar poligon perkiraan apabila poligon resmi belum diunggah; hanya titik label orientasi Z1–Z6
      AIRSIDE_ZONES_LIST.forEach((z) => {
        const coord = ZONE_REF_COORDS[z.nomor];
        if (!coord) return;
        const badge = L.marker(coord, {
          pane: 'zonesPane',
          interactive: true,
          icon: L.divIcon({
            className: 'zone-ref-badge',
            html: `<div style="background:${z.color};color:${
              z.nomor <= 3 ? '#1E293B' : '#FFFFFF'
            };padding:2px 7px;border-radius:6px;font-weight:800;font-size:10.5px;white-space:nowrap;border:1.5px dashed #fff;box-shadow:0 2px 4px rgba(0,0,0,0.2);opacity:0.9;">${
              z.code
            }</div>`,
            iconSize: [32, 20],
            iconAnchor: [16, 10],
          }),
        });
        badge.bindTooltip(`${z.name} · Poligon resmi belum diunggah Administrator`, { sticky: true });
        badge.on('click', () => onSelectZoneRef.current?.(z.zoneId));
        badge.addTo(layer);
      });
    }
  }, [showZonesOverlay, operationalZonePolygons, selectedZoneFilter]);

  // Render Supplemental Aerodrome Manual Reference Markers (Grid A/B/C)
  useEffect(() => {
    const layer = aerodromeManualLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showAerodromeManual) return;

    AERODROME_MANUAL_FEATURES.forEach((feat) => {
      const zoneMeta = getOperationalZoneMeta(feat.zone_id);
      const marker = L.marker([feat.latitude, feat.longitude], {
        pane: 'zonesPane',
        icon: L.divIcon({
          className: 'aerodrome-manual-pin',
          html: `<div style="background:#FFFFFF;color:#263238;border:2px solid ${zoneMeta.color};border-radius:6px;padding:1px 6px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.18);">Grid ${feat.gridCode} · ${feat.facilityType}</div>`,
          iconSize: [110, 20],
          iconAnchor: [55, 10],
        }),
      });
      marker.bindPopup(
        `<div style="font-size:12px;">
          <div style="font-weight:800;color:#263238;">Referensi Suplemen Aerodrome Manual (Grid ${feat.gridCode})</div>
          <div style="margin-top:2px;"><b>${feat.label}</b></div>
          <div style="color:#64748B;margin-top:2px;">${feat.description}</div>
          <div style="margin-top:4px;font-size:11px;color:${zoneMeta.textColor};font-weight:700;">Zona Operasional: ${zoneMeta.zone_name}</div>
        </div>`
      );
      marker.addTo(layer);
    });
  }, [showAerodromeManual]);

  // Render WOR / WHR / WSR Pillar Markers when toggled
  useEffect(() => {
    const layer = pillarMarkersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (showWorLayer) {
      patrolSessions.forEach((ps) => {
        if (!Number.isFinite(Number(ps.latitude)) || !Number.isFinite(Number(ps.longitude))) return;
        const resolved = resolveRecordPrimaryZone(ps, operationalZonePolygons);
        if (selectedZoneFilter !== 'ALL' && resolved.zone_id !== selectedZoneFilter) return;
        const zMeta = getOperationalZoneMeta(resolved.zone_id);
        const m = L.circleMarker([Number(ps.latitude), Number(ps.longitude)], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2,
          fillColor: '#0E6B6E',
          fillOpacity: 0.9,
        });
        m.bindPopup(
          `<div style="font-size:12px;">
            <div style="font-weight:800;color:#0E6B6E;">WOR · Observasi Populasi</div>
            <div><b>${ps.lokasi_nama}</b> (${ps.tanggal})</div>
            <div>Total Teramati: <b>${Math.max(ps.total_individu_awal, ps.total_individu_akhir)}</b> ekor</div>
            <div style="margin-top:3px;color:${zMeta.textColor};font-weight:700;">${zMeta.zone_name}</div>
          </div>`
        );
        m.addTo(layer);
      });
    }

    if (showWhrLayer) {
      occurrences.forEach((occ) => {
        if (!Number.isFinite(Number(occ.latitude)) || !Number.isFinite(Number(occ.longitude))) return;
        const resolved = resolveRecordPrimaryZone(occ, operationalZonePolygons);
        if (selectedZoneFilter !== 'ALL' && resolved.zone_id !== selectedZoneFilter) return;
        const zMeta = getOperationalZoneMeta(resolved.zone_id);
        const m = L.circleMarker([Number(occ.latitude), Number(occ.longitude)], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2,
          fillColor: '#FCB040',
          fillOpacity: 0.95,
        });
        m.bindPopup(
          `<div style="font-size:12px;">
            <div style="font-weight:800;color:#9A5B00;">WHR · Occurrence Satwa</div>
            <div><b>${occ.jenis}</b> (${occ.jumlah || '1'}) · ${occ.tanggal}</div>
            <div>Lokasi: ${occ.lokasi}</div>
            <div style="margin-top:3px;color:${zMeta.textColor};font-weight:700;">${zMeta.zone_name}</div>
          </div>`
        );
        m.addTo(layer);
      });

      pelumpuhan.forEach((pel) => {
        if (!Number.isFinite(Number(pel.latitude)) || !Number.isFinite(Number(pel.longitude))) return;
        const resolved = resolveRecordPrimaryZone(pel, operationalZonePolygons);
        if (selectedZoneFilter !== 'ALL' && resolved.zone_id !== selectedZoneFilter) return;
        const zMeta = getOperationalZoneMeta(resolved.zone_id);
        const m = L.circleMarker([Number(pel.latitude), Number(pel.longitude)], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2,
          fillColor: '#A2C02F',
          fillOpacity: 0.95,
        });
        m.bindPopup(
          `<div style="font-size:12px;">
            <div style="font-weight:800;color:#4C660C;">WHR · Mitigasi / Pelumpuhan</div>
            <div><b>${pel.jenis_satwa}</b> (${pel.jumlah || 0} ekor) · ${pel.tanggal}</div>
            <div>Lokasi: ${pel.lokasi}</div>
            <div style="margin-top:3px;color:${zMeta.textColor};font-weight:700;">${zMeta.zone_name}</div>
          </div>`
        );
        m.addTo(layer);
      });
    }

    if (showWsrLayer) {
      strikes.forEach((st) => {
        if (!Number.isFinite(Number(st.latitude)) || !Number.isFinite(Number(st.longitude))) return;
        const resolved = resolveRecordPrimaryZone(st, operationalZonePolygons);
        if (selectedZoneFilter !== 'ALL' && resolved.zone_id !== selectedZoneFilter) return;
        const zMeta = getOperationalZoneMeta(resolved.zone_id);
        const m = L.circleMarker([Number(st.latitude), Number(st.longitude)], {
          radius: 8,
          color: '#FFFFFF',
          weight: 2,
          fillColor: '#F26657',
          fillOpacity: 0.95,
        });
        m.bindPopup(
          `<div style="font-size:12px;">
            <div style="font-weight:800;color:#B92B1C;">WSR · Wildlife Strike</div>
            <div><b>${st.maskapai || 'Maskapai'}</b> · ${st.jenis_satwa || '-'} (${st.tanggal})</div>
            <div>Runway/Lokasi: ${st.runway || st.lokasi}</div>
            <div style="margin-top:3px;color:${zMeta.textColor};font-weight:700;">${zMeta.zone_name}</div>
          </div>`
        );
        m.addTo(layer);
      });
    }
  }, [
    showWorLayer,
    showWhrLayer,
    showWsrLayer,
    patrolSessions,
    occurrences,
    pelumpuhan,
    strikes,
    operationalZonePolygons,
    selectedZoneFilter,
  ]);

  // Render Heat Hotspot Layer
  useEffect(() => {
    const layer = heatLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showHeatHotspot) return;

    const heatPts: Array<{ lat: number; lng: number; weight: number }> = [];
    records.forEach((r) => {
      if (r.latitude && r.longitude) {
        heatPts.push({ lat: r.latitude, lng: r.longitude, weight: 1 });
      }
    });
    occurrences.forEach((o) => {
      if (o.latitude && o.longitude) {
        heatPts.push({ lat: o.latitude, lng: o.longitude, weight: 1.4 });
      }
    });
    strikes.forEach((s) => {
      if (s.latitude && s.longitude) {
        heatPts.push({ lat: s.latitude, lng: s.longitude, weight: 2 });
      }
    });
    if (heatPts.length === 0) {
      CGK_AIRSIDE_PRESETS.forEach((p) =>
        heatPts.push({ lat: p.lat, lng: p.lng, weight: 0.9 })
      );
    }

    heatPts.forEach((pt) => {
      L.circle([pt.lat, pt.lng], {
        pane: 'heatPane',
        radius: 260 * pt.weight,
        color: '#D92D20',
        weight: 0,
        fillColor: pt.weight >= 1.5 ? '#D92D20' : '#F79009',
        fillOpacity: 0.25,
        interactive: false,
      }).addTo(layer);
    });
  }, [showHeatHotspot, records, occurrences, strikes]);

  // Render Report Markers (topmost above KKOP, Radius ICAO, Heat)
  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerRef.current) return;
    const layer = markersLayerRef.current;
    layer.clearLayers();

    filteredRecords.forEach((rec) => {
      let lat = rec.latitude;
      let lng = rec.longitude;

      if (!lat || !lng) {
        const matched = CGK_AIRSIDE_PRESETS.find(
          (p) =>
            rec.lokasi.toLowerCase().includes(p.zone.toLowerCase()) ||
            p.name.toLowerCase().includes(rec.lokasi.toLowerCase())
        );
        if (matched) {
          lat = matched.lat;
          lng = matched.lng;
        }
      }

      if (lat && lng) {
        const isSelected = activeRecord?.id === rec.id;
        const icon = createCategoryIcon(rec.kategori, isSelected);
        const marker = L.marker([lat, lng], { icon });

        marker.on('click', () => {
          setActiveRecord(rec);
          mapInstanceRef.current?.setView([lat, lng], 16, { animate: true });
        });

        const kkopNote = rec.kkop_info?.kawasan_paling_ketat
          ? `<div style="margin-top:4px;color:#0B3C7D;font-weight:700;">KKOP: ${rec.kkop_info.kawasan_paling_ketat}</div>`
          : '';

        const popupContent = `
          <div style="font-family: inherit; font-size: 13px; line-height: 1.4; min-width: 190px;">
            <div style="font-weight: 800; color: #0f172a; margin-bottom: 2px;">${rec.kategori || 'Temuan Airside'}</div>
            <div style="color: #475569; margin-bottom: 4px;"><b>Lokasi:</b> ${rec.lokasi}</div>
            <div style="color: #64748b;"><b>Koordinat:</b> ${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
            <div style="color: #15803d; font-weight: bold; margin-top: 3px;">Status: ${rec.kondisi || 'Aktif'}</div>
            ${kkopNote}
          </div>
        `;
        marker.bindPopup(popupContent);
        layer.addLayer(marker);
      }
    });
  }, [filteredRecords, activeRecord]);

  const handleResetView = () => {
    mapInstanceRef.current?.setView([CGK_CENTER_LAT, CGK_CENTER_LNG], 13, { animate: true });
  };

  const handleSelectPreset = (preset: typeof CGK_AIRSIDE_PRESETS[0]) => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([preset.lat, preset.lng], 16, { animate: true });
      setPinnedCoord({ lat: preset.lat, lng: preset.lng });
      setCekKkopCoord({ lat: preset.lat, lng: preset.lng });
      setQuickForm((prev) => ({
        ...prev,
        lokasi: preset.name,
        kategori: preset.type,
        dokumentasi: preset.desc,
      }));
      if (mapInteractionMode === 'pin_report') {
        setIsQuickAddOpen(true);
      } else {
        openKkopInspectionPopup(mapInstanceRef.current, preset.lat, preset.lng);
      }
    }
  };

  const handleGetDeviceLocation = () => {
    if (!navigator.geolocation) {
      return;
    }
    setGeoLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLocating(false);
        const { latitude, longitude } = pos.coords;
        setPinnedCoord({ lat: latitude, lng: longitude });
        setCekKkopCoord({ lat: latitude, lng: longitude });
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([latitude, longitude], 17, { animate: true });
        }
        if (mapInteractionMode === 'pin_report') {
          setIsQuickAddOpen(true);
        } else if (mapInstanceRef.current) {
          openKkopInspectionPopup(mapInstanceRef.current, latitude, longitude);
        }
      },
      () => {
        setGeoLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSavePinnedRecord = () => {
    if (!pinnedCoord) return;

    const nextId = `hbt-map-${Date.now()}`;
    const nextNomor = `WLPH-${activeMonth.replace('-', '')}-${String(records.length + 1).padStart(3, '0')}`;
    const kkopMeta = buildReportKkopMetadata(
      pinnedCoord.lat,
      pinnedCoord.lng,
      kkopSurfaces,
      activeKkopVersion
    );

    const zoneAssignment = detectPrimaryZoneFromCoordinate(
      pinnedCoord.lat,
      pinnedCoord.lng,
      operationalZonePolygons
    );

    const newRecord: MonitoringHabitat = {
      id: nextId,
      nomor: nextNomor,
      tanggal: quickForm.tanggal,
      lokasi:
        quickForm.lokasi ||
        `Koordinat (${pinnedCoord.lat.toFixed(4)}, ${pinnedCoord.lng.toFixed(4)})`,
      luas: quickForm.luas || '± 50 m²',
      dokumentasi:
        quickForm.dokumentasi || 'Temuan hasil pemantauan koordinat patroli sisi udara.',
      personel: quickForm.personel,
      latitude: pinnedCoord.lat,
      longitude: pinnedCoord.lng,
      kategori: quickForm.kategori,
      kondisi: quickForm.kondisi,
      waktu_pantau: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      kkop_info: kkopMeta,
      zone_id: zoneAssignment.zone_id,
      zone_name: zoneAssignment.zone_name,
      subarea_id: zoneAssignment.subarea_id,
      subarea_name: zoneAssignment.subarea_name,
      operational_category: zoneAssignment.operational_category,
    };

    onSaveRecord(newRecord);
    setIsQuickAddOpen(false);
    setActiveRecord(newRecord);
    if (tempPinMarkerRef.current && mapInstanceRef.current) {
      mapInstanceRef.current.removeLayer(tempPinMarkerRef.current);
      tempPinMarkerRef.current = null;
    }
  };

  // Dokumen resmi unik yang aktif di legenda
  const activeDocumentSources = useMemo(() => {
    const map = new Map<string, { nomor: string; tanggal: string; versi: string }>();
    kkopSurfaces
      .filter((s) => s.aktif)
      .forEach((s) => {
        const key = `${s.sumber_dokumen.nomor}|${s.sumber_dokumen.tanggal}|${s.versi}`;
        if (!map.has(key)) {
          map.set(key, {
            nomor: s.sumber_dokumen.nomor,
            tanggal: s.sumber_dokumen.tanggal,
            versi: s.versi,
          });
        }
      });
    return Array.from(map.values());
  }, [kkopSurfaces]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 rounded-xl shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] overflow-hidden flex flex-col mb-6">
      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 text-[#263238] dark:text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#E8F7F7] dark:bg-teal-950/60 border border-[#79CDD0]/60 dark:border-teal-800 flex items-center justify-center text-[#0E6B6E] dark:text-[#79CDD0] shrink-0">
            <Compass className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-black tracking-tight text-[#263238] dark:text-white">
                Peta Interaktif Airside &amp; KKOP Bandara Soekarno-Hatta (CGK)
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#F2F7E8] dark:bg-lime-950/40 border border-[#A2C02F]/50 dark:border-lime-800 text-xs font-bold text-[#4A5D0E] dark:text-[#A2C02F] flex items-center gap-1">
                <Cloud className="w-3.5 h-3.5 text-[#4A5D0E] dark:text-[#A2C02F]" />
                <span>Firestore Synced</span>
              </span>
            </div>
            <p className="text-sm text-[#64748B] dark:text-slate-300 mt-0.5">
              Pemetaan titik bahaya satwa, radius ICAO, dan screening awal KKOP CGK
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleOpenCekKkop}
            className={`px-3.5 py-2 rounded-lg font-bold text-sm flex items-center gap-2 transition cursor-pointer min-h-[40px] ${
              showCekKkopPanel
                ? 'bg-[#0E6B6E] text-white'
                : 'bg-[#79CDD0] hover:bg-[#62BFC3] text-[#263238]'
            }`}
          >
            <Compass className="w-4 h-4" />
            <span>Cek KKOP</span>
          </button>

          {isAdmin && onOpenKkopAdmin && (
            <button
              type="button"
              onClick={onOpenKkopAdmin}
              className="px-3.5 py-2 rounded-lg bg-[#FCB040] hover:bg-[#EA9E2B] text-[#263238] font-bold text-sm flex items-center gap-2 transition cursor-pointer min-h-[40px]"
            >
              <Settings2 className="w-4 h-4" />
              <span>Kelola KKOP</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleGetDeviceLocation}
            disabled={geoLocating}
            className="px-3 py-2 rounded-lg bg-[#F5F7F9] dark:bg-slate-800 hover:bg-[#E8F7F7] border border-[#E5E7EB] dark:border-slate-700 text-sm font-bold text-[#263238] dark:text-slate-200 flex items-center gap-1.5 transition cursor-pointer min-h-[40px]"
          >
            <Crosshair className={`w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0] ${geoLocating ? 'animate-spin' : ''}`} />
            <span>{geoLocating ? 'GPS...' : 'GPS Saya'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetView}
            className="px-3 py-2 rounded-lg bg-[#F5F7F9] dark:bg-slate-800 hover:bg-[#E8F7F7] border border-[#E5E7EB] dark:border-slate-700 text-sm font-bold text-[#263238] dark:text-slate-200 flex items-center gap-1.5 transition cursor-pointer min-h-[40px]"
          >
            <RefreshCw className="w-4 h-4 text-[#64748B]" />
            <span>Pusat CGK</span>
          </button>
        </div>
      </div>

      {/* Map Layer Controls Panel */}
      <div className="bg-[#E8F7F7]/55 dark:bg-slate-800/70 border-b border-[#E5E7EB] dark:border-slate-800 p-3.5 sm:px-5 space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-[#263238] dark:text-white flex items-center gap-1.5 text-sm">
              <Layers className="w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0]" />
              <span>Layer Peta:</span>
            </span>

            <button
              type="button"
              onClick={() => setShowHeatHotspot((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border font-bold flex items-center gap-1.5 cursor-pointer transition text-sm ${
                showHeatHotspot
                  ? 'bg-[#F26657] text-white border-[#F26657]'
                  : 'bg-white dark:bg-slate-900 border-[#E5E7EB] text-[#263238] dark:text-slate-200'
              }`}
            >
              <Flame className="w-4 h-4" />
              <span>Heat Hotspot</span>
            </button>

            <button
              type="button"
              onClick={() => setShowIcaoRadius((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border font-bold flex items-center gap-1.5 cursor-pointer transition text-sm ${
                showIcaoRadius
                  ? 'bg-[#79CDD0] text-[#263238] border-[#79CDD0]'
                  : 'bg-white dark:bg-slate-900 border-[#E5E7EB] text-[#263238] dark:text-slate-200'
              }`}
            >
              <Radio className="w-4 h-4" />
              <span>Radius ICAO</span>
            </button>

            <button
              type="button"
              onClick={() => setShowZonesOverlay((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border font-bold flex items-center gap-1.5 cursor-pointer transition text-sm ${
                showZonesOverlay
                  ? 'bg-[#A2C02F] text-[#263238] border-[#A2C02F]'
                  : 'bg-white dark:bg-slate-900 border-[#E5E7EB] text-[#263238] dark:text-slate-200'
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>Zona 1–6</span>
            </button>

            <button
              type="button"
              onClick={() => setShowWorLayer((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-bold flex items-center gap-1 cursor-pointer transition text-xs ${
                showWorLayer
                  ? 'bg-[#0E6B6E] text-white border-[#0E6B6E]'
                  : 'bg-white dark:bg-slate-900 border-[#E5E7EB] text-[#263238] dark:text-slate-200'
              }`}
              title="Tampilkan titik observasi populasi satwa (WOR)"
            >
              <span>WOR</span>
            </button>

            <button
              type="button"
              onClick={() => setShowWhrLayer((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-bold flex items-center gap-1 cursor-pointer transition text-xs ${
                showWhrLayer
                  ? 'bg-[#FCB040] text-[#263238] border-[#FCB040]'
                  : 'bg-white dark:bg-slate-900 border-[#E5E7EB] text-[#263238] dark:text-slate-200'
              }`}
              title="Tampilkan occurrence & mitigasi pelumpuhan (WHR)"
            >
              <span>WHR</span>
            </button>

            <button
              type="button"
              onClick={() => setShowWsrLayer((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-bold flex items-center gap-1 cursor-pointer transition text-xs ${
                showWsrLayer
                  ? 'bg-[#F26657] text-white border-[#F26657]'
                  : 'bg-white dark:bg-slate-900 border-[#E5E7EB] text-[#263238] dark:text-slate-200'
              }`}
              title="Tampilkan kejadian wildlife strike (WSR)"
            >
              <span>WSR</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAerodromeManual((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-bold flex items-center gap-1 cursor-pointer transition text-xs ${
                showAerodromeManual
                  ? 'bg-[#2878A8] text-white border-[#2878A8]'
                  : 'bg-white dark:bg-slate-900 border-[#E5E7EB] text-[#263238] dark:text-slate-200'
              }`}
              title="Referensi suplemen Grid Aerodrome Manual (A/B/C)"
            >
              <span>Aerodrome A/B/C</span>
            </button>

            <button
              id="btn-toggle-kkop-layer"
              type="button"
              onClick={handleToggleKkopLayer}
              className={`px-3 py-1.5 rounded-lg border font-bold flex items-center gap-1.5 cursor-pointer transition text-sm ${
                showKkopLayer
                  ? 'bg-[#0E6B6E] text-white border-[#0E6B6E] ring-2 ring-[#79CDD0]'
                  : 'bg-white dark:bg-slate-900 border-[#E5E7EB] text-[#263238] dark:text-slate-200'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>{kkopLazyLoading ? 'Memuat KKOP...' : 'KKOP'}</span>
            </button>
          </div>

          {/* Mode Interaksi Ketuk Peta */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[#64748B] dark:text-slate-300 text-sm">
              Mode Ketuk Peta:
            </span>
            <button
              type="button"
              onClick={() => setMapInteractionMode('inspect')}
              className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer text-sm ${
                mapInteractionMode === 'inspect'
                  ? 'bg-[#79CDD0] text-[#263238] border-[#79CDD0]'
                  : 'bg-white dark:bg-slate-900 border-[#E5E7EB] text-[#263238] dark:text-slate-200'
              }`}
            >
              Inspeksi KKOP
            </button>
            <button
              type="button"
              onClick={() => setMapInteractionMode('pin_report')}
              className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer text-sm ${
                mapInteractionMode === 'pin_report'
                  ? 'bg-[#FCB040] text-[#263238] border-[#FCB040]'
                  : 'bg-white dark:bg-slate-900 border-[#E5E7EB] text-[#263238] dark:text-slate-200'
              }`}
            >
              Tandai Titik Laporan
            </button>
          </div>
        </div>

        {/* Operational Zones Legend / Notice Bar when Zona 1-6 overlay active */}
        {showZonesOverlay && (
          <div className="bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-700 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {OPERATIONAL_ZONES_CATALOG.map((z) => (
                <button
                  key={z.zone_id}
                  type="button"
                  onClick={() => onSelectZone?.(z.zone_id)}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer transition ${
                    selectedZoneFilter === z.zone_id
                      ? 'ring-2 ring-offset-1 ring-[#0E6B6E]'
                      : 'hover:opacity-85'
                  }`}
                  style={{
                    backgroundColor: z.softBg,
                    borderColor: z.borderColor,
                    color: z.textColor,
                  }}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: z.color }}
                  />
                  <span>{z.shortName}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#64748B]">
              {operationalZonePolygons.filter((p) => p.aktif).length === 0 ? (
                <>
                  <span className="font-semibold text-[#9A5B00]">
                    Poligon resmi Zona 1–6 belum diunggah Administrator.
                  </span>
                  {isAdmin && onOpenZoneAdmin && (
                    <button
                      type="button"
                      onClick={onOpenZoneAdmin}
                      className="px-2.5 py-1 rounded-lg bg-[#79CDD0] text-[#263238] font-bold cursor-pointer"
                    >
                      Unggah Poligon
                    </button>
                  )}
                </>
              ) : (
                <span>
                  Menampilkan{' '}
                  <strong>{operationalZonePolygons.filter((p) => p.aktif).length}</strong> poligon resmi
                  (Area Operasional, bukan tingkat risiko)
                </span>
              )}
            </div>
          </div>
        )}

        {/* KKOP Sub-Controls */}
        {showKkopLayer && (
          <div className="bg-white dark:bg-slate-900 border border-[#79CDD0]/50 dark:border-slate-700 rounded-xl p-3.5 space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-[#263238] dark:text-white flex items-center gap-1.5">
                  <Plane className="w-4 h-4 text-[#0E6B6E] dark:text-[#79CDD0]" />
                  <span>Filter Runway KKOP:</span>
                </span>
                {KKOP_RUNWAYS.map((rwy) => (
                  <label
                    key={rwy}
                    className={`px-3 py-1 rounded-lg border font-bold cursor-pointer flex items-center gap-1.5 text-sm ${
                      enabledRunways[rwy]
                        ? 'bg-[#E8F7F7] border-[#79CDD0] text-[#0E6B6E]'
                        : 'bg-[#F5F7F9] border-[#E5E7EB] text-[#64748B]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabledRunways[rwy]}
                      onChange={(e) =>
                        setEnabledRunways((prev) => ({ ...prev, [rwy]: e.target.checked }))
                      }
                    />
                    <span>{rwy}</span>
                  </label>
                ))}
              </div>

              {/* Transparency Slider */}
              <div className="flex items-center gap-2 min-w-[220px]">
                <SlidersHorizontal className="w-4 h-4 text-[#5B6B82] shrink-0" />
                <label
                  htmlFor="kkop-opacity-slider"
                  className="font-semibold text-[#5B6B82] dark:text-slate-300 whitespace-nowrap"
                >
                  Transparansi: {Math.round(kkopOpacity * 100)}%
                </label>
                <input
                  id="kkop-opacity-slider"
                  type="range"
                  min={15}
                  max={85}
                  value={Math.round(kkopOpacity * 100)}
                  onChange={(e) => setKkopOpacity(Number(e.target.value) / 100)}
                  className="w-28 cursor-pointer"
                />
              </div>
            </div>

            {/* Sub-toggle per Jenis Kawasan */}
            <div className="space-y-1.5">
              <div className="font-bold text-[#263238] dark:text-white">
                Jenis Kawasan KKOP (Warna &amp; Pola Arsir):
              </div>
              <div className="flex flex-wrap gap-2">
                {kkopConfigs.map((cfg) => {
                  const checked = enabledSurfaceTypes[cfg.nama] !== false;
                  return (
                    <label
                      key={cfg.id}
                      className={`px-3 py-1.5 rounded-lg border cursor-pointer flex items-center gap-2 text-sm ${
                        checked
                          ? 'bg-[#F5F7F9] dark:bg-slate-800 border-[#E5E7EB] text-[#263238] dark:text-white font-semibold'
                          : 'bg-slate-100 border-[#E5E7EB] text-[#64748B]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setEnabledSurfaceTypes((prev) => ({
                            ...prev,
                            [cfg.nama]: e.target.checked,
                          }))
                        }
                      />
                      <span
                        className="w-4 h-4 rounded border border-black/20 shrink-0"
                        style={{ backgroundColor: cfg.warna, opacity: 0.75 }}
                        aria-hidden="true"
                      />
                      <span>{cfg.nama}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Offline Cache Warning + Empty Official Data Alert */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB] dark:border-slate-700">
              <div className="text-[#64748B] dark:text-slate-300">
                {kkopSurfaces.length === 0 ? (
                  <span className="font-semibold text-[#9A5B00]">
                    Belum ada poligon KKOP resmi yang diunggah Administrator.
                  </span>
                ) : (
                  <span>
                    Menampilkan <strong>{kkopSurfaces.filter((s) => s.aktif).length}</strong> permukaan resmi · Versi{' '}
                    <strong>{activeKkopVersion}</strong>
                    {mapZoom < 13 && ' · Geometri disederhanakan untuk performa zoom jauh'}
                  </span>
                )}
              </div>

              {isKkopOfflineCache && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FFF4E5] border border-[#FCB040]/60 text-[#9A5B00] font-bold text-sm">
                  <WifiOff className="w-4 h-4 text-[#FCB040]" />
                  <span>
                    data tersimpan, dapat tertinggal
                    {kkopCachedAt ? ` (${new Date(kkopCachedAt).toLocaleDateString('id-ID')})` : ''}
                  </span>
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Habitat Category Filter & Search */}
      <div className="bg-[#F5F7F9] dark:bg-slate-900/60 border-b border-[#E5E7EB] dark:border-slate-800 p-3 sm:px-5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold text-[#64748B] mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            Titik Laporan:
          </span>
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-[#79CDD0] text-[#263238]'
                : 'bg-white border border-[#E5E7EB] text-[#64748B]'
            }`}
          >
            Semua ({stats.total})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('genangan_air')}
            className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer ${
              selectedCategory === 'genangan_air'
                ? 'bg-blue-700 text-white'
                : 'bg-white border border-slate-300 text-blue-700'
            }`}
          >
            <Droplets className="w-3.5 h-3.5" />
            <span>Genangan ({stats.genangan})</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('sarang_satwa')}
            className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer ${
              selectedCategory === 'sarang_satwa'
                ? 'bg-amber-700 text-white'
                : 'bg-white border border-slate-300 text-amber-700'
            }`}
          >
            <Bird className="w-3.5 h-3.5" />
            <span>Sarang ({stats.sarang})</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('vegetasi_tinggi')}
            className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer ${
              selectedCategory === 'vegetasi_tinggi'
                ? 'bg-emerald-700 text-white'
                : 'bg-white border border-slate-300 text-emerald-700'
            }`}
          >
            <Trees className="w-3.5 h-3.5" />
            <span>Vegetasi ({stats.vegetasi})</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('pembuangan_sampah')}
            className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer ${
              selectedCategory === 'pembuangan_sampah'
                ? 'bg-orange-700 text-white'
                : 'bg-white border border-slate-300 text-orange-700'
            }`}
          >
            <span>Sampah ({stats.sampah})</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('pohon_tinggi')}
            className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer ${
              selectedCategory === 'pohon_tinggi'
                ? 'bg-teal-700 text-white'
                : 'bg-white border border-slate-300 text-teal-700'
            }`}
          >
            <span>Pohon Tinggi ({stats.pohon})</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('aktivitas_drone')}
            className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer ${
              selectedCategory === 'aktivitas_drone'
                ? 'bg-purple-700 text-white'
                : 'bg-white border border-slate-300 text-purple-700'
            }`}
          >
            <span>Drone ({stats.drone})</span>
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari lokasi / temuan..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-3 py-1 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Airside Hotspot Shortcut Chips */}
      <div className="bg-slate-100/70 border-b border-slate-200 px-4 py-2 flex items-center gap-2 overflow-x-auto text-[11px] whitespace-nowrap">
        <span className="font-bold text-slate-600 flex items-center gap-1 shrink-0">
          <Compass className="w-3 h-3 text-slate-500" />
          Hotspot Airside CGK:
        </span>
        {CGK_AIRSIDE_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => handleSelectPreset(preset)}
            className="px-2.5 py-0.5 rounded-full bg-white border border-slate-300 hover:border-blue-400 hover:bg-blue-50 text-slate-700 hover:text-blue-900 transition flex items-center gap-1 cursor-pointer shrink-0 font-medium"
          >
            <span>{preset.name.split(' (')[0]}</span>
          </button>
        ))}
      </div>

      {/* Main Map Container */}
      <div className="relative w-full h-[440px] sm:h-[520px] bg-slate-100">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {/* Selected Record Drawer */}
        {activeRecord && (
          <div className="absolute top-3 right-3 bottom-3 z-[450] w-80 sm:w-96 max-w-[92vw] bg-white/98 backdrop-blur-md rounded-xl shadow-2xl border border-slate-300 p-4 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
                <div>
                  <h3 className="text-base font-black text-slate-900 uppercase">
                    {activeRecord.kategori || 'Temuan Airside'}
                  </h3>
                  <div className="text-xs font-mono text-slate-500">{activeRecord.nomor}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveRecord(null)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-3 space-y-2.5 text-sm">
                <div>
                  <span className="font-bold text-slate-500 block text-xs uppercase">Lokasi Area:</span>
                  <div className="font-bold text-slate-900">{activeRecord.lokasi}</div>
                </div>

                {activeRecord.kkop_info && (
                  <div className="bg-[#E8F7F7] border border-[#79CDD0]/60 rounded-lg p-2.5 text-sm">
                    <div className="font-bold text-[#0E6B6E]">Status KKOP Tercatat:</div>
                    {activeRecord.kkop_info.di_dalam_kkop ? (
                      <>
                        <div className="text-[#263238]">{activeRecord.kkop_info.kawasan_paling_ketat}</div>
                        <div className="text-xs text-[#64748B]">
                          Runway {activeRecord.kkop_info.runway_terkait.join(', ')} · Batas{' '}
                          {activeRecord.kkop_info.batas_ketinggian_m} m{' '}
                          {activeRecord.kkop_info.datum_acuan} · Versi{' '}
                          {activeRecord.kkop_info.versi_kkop}
                        </div>
                      </>
                    ) : (
                      <div>Di luar kawasan KKOP (Versi {activeRecord.kkop_info.versi_kkop})</div>
                    )}
                  </div>
                )}

                {activeRecord.latitude && activeRecord.longitude && (
                  <div className="bg-[#F5F7F9] border border-[#E5E7EB] rounded-lg p-2 font-mono text-xs text-[#263238] flex items-center justify-between">
                    <span>
                      {activeRecord.latitude.toFixed(5)}, {activeRecord.longitude.toFixed(5)}
                    </span>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${activeRecord.latitude},${activeRecord.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded bg-[#E8F7F7] hover:bg-[#79CDD0]/30 text-[#0E6B6E]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                <p className="text-[#263238] leading-relaxed bg-[#F5F7F9] border border-[#E5E7EB] rounded-lg p-2.5">
                  {activeRecord.dokumentasi || '-'}
                </p>

                <div className="flex items-center justify-between text-xs text-[#64748B] pt-1">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {activeRecord.tanggal}
                  </span>
                  <span className="flex items-center gap-1">
                    <User className="w-3.5 h-3.5" />
                    {activeRecord.personel}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#E5E7EB] flex items-center justify-between gap-2">
              {onOpenEditRecord && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenEditRecord(activeRecord);
                    setActiveRecord(null);
                  }}
                  className="flex-1 py-2 rounded-lg bg-[#79CDD0] hover:bg-[#62BFC3] text-[#263238] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Edit Data</span>
                </button>
              )}

              {isAdmin && onDeleteRecord && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteRecord(activeRecord.id);
                    setActiveRecord(null);
                  }}
                  className="px-3 py-2 rounded-lg bg-[#FFF0EE] hover:bg-[#F26657] hover:text-white text-[#B92B1C] border border-[#F26657]/50 font-bold text-xs cursor-pointer transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* KKOP Legend & Source Document Bar */}
      {showKkopLayer && (
        <div className="bg-[#F5F7F9] dark:bg-slate-800/80 border-t border-[#E5E7EB] dark:border-slate-700 p-4 space-y-2.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-[#263238] dark:text-white flex items-center gap-2">
              <Info className="w-5 h-5 text-[#0E6B6E] dark:text-[#79CDD0]" />
              <span>Legenda Kawasan KKOP &amp; Batas Ketinggian</span>
            </div>
            <div className="text-[#64748B] dark:text-slate-300 font-semibold">
              Versi: {activeKkopVersion}
              {activeDocumentSources.length > 0 && (
                <span>
                  {' '}
                  · Sumber:{' '}
                  {activeDocumentSources
                    .map((d) => `${d.nomor} (${d.tanggal})`)
                    .join('; ')}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {kkopConfigs.map((cfg) => {
              const matchingSurfaces = kkopSurfaces.filter(
                (s) => s.aktif && s.jenis_kawasan === cfg.nama
              );
              const limitsText =
                matchingSurfaces.length > 0
                  ? Array.from(
                      new Set(
                        matchingSurfaces.map(
                          (s) =>
                            `${s.batas_ketinggian.nilai} ${s.batas_ketinggian.satuan} ${s.batas_ketinggian.datum_acuan}`
                        )
                      )
                    ).join(' / ')
                  : 'Menunggu data resmi';

              return (
                <div
                  key={cfg.id}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-700 flex items-start gap-2.5"
                >
                  <span
                    className="w-5 h-5 rounded border border-black/25 shrink-0 mt-1"
                    style={{ backgroundColor: cfg.warna, opacity: 0.75 }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-[#263238] dark:text-white">{cfg.nama}</div>
                    <div className="text-[#64748B] dark:text-slate-300">
                      Batas: <strong>{limitsText}</strong> · Pola: {cfg.pola_arsir}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-2.5 rounded-lg bg-[#FFF4E5] border border-[#FCB040]/50 text-[#9A5B00] font-semibold flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#FCB040] shrink-0" />
            <span>{KKOP_OFFICIAL_DISCLAIMER}</span>
          </div>
        </div>
      )}

      {/* Embedded "Cek KKOP" Panel when toggled */}
      {showCekKkopPanel && (
        <div className="p-4 border-t border-[#E5E7EB] dark:border-slate-800 bg-[#F5F7F9] dark:bg-slate-950/30">
          <KkopPointCheckPanel
            surfaces={kkopSurfaces}
            activeVersion={activeKkopVersion}
            selectedCoord={cekKkopCoord}
            onCoordChange={(c) => {
              setCekKkopCoord(c);
              mapInstanceRef.current?.setView([c.lat, c.lng], 15, { animate: true });
            }}
            onRequestMapTapMode={() => {
              setMapInteractionMode('inspect');
              mapContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }}
          />
        </div>
      )}

      {/* Quick Add Pin Modal Dialog */}
      {isQuickAddOpen && pinnedCoord && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#263238]/55 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-[#E5E7EB]">
            <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] flex items-center justify-center">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-[#263238] text-base">
                    Tandai Titik Koordinat Bahaya / Habitat
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Otomatis mencatat kawasan KKOP &amp; sinkron ke Firestore
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsQuickAddOpen(false);
                  if (tempPinMarkerRef.current && mapInstanceRef.current) {
                    mapInstanceRef.current.removeLayer(tempPinMarkerRef.current);
                    tempPinMarkerRef.current = null;
                  }
                }}
                className="p-1 rounded-md text-[#64748B] hover:text-[#263238] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-sm">
              <div className="bg-[#E8F7F7] border border-[#79CDD0]/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-[#0E6B6E] uppercase block">
                    Koordinat Terpilih:
                  </span>
                  <span className="font-mono font-bold text-[#263238]">
                    Lat: {pinnedCoord.lat.toFixed(6)}, Lng: {pinnedCoord.lng.toFixed(6)}
                  </span>
                </div>
                {(() => {
                  const detected = detectPrimaryZoneFromCoordinate(
                    pinnedCoord.lat,
                    pinnedCoord.lng,
                    operationalZonePolygons
                  );
                  const meta = getOperationalZoneMeta(detected.zone_id);
                  return (
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold"
                      style={{
                        backgroundColor: meta.softBg,
                        borderColor: meta.borderColor,
                        color: meta.textColor,
                      }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span>{detected.zone_name}</span>
                    </span>
                  );
                })()}
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1">
                  Kategori Temuan:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { key: 'genangan_air', label: 'Genangan Air' },
                    { key: 'sarang_satwa', label: 'Sarang Satwa' },
                    { key: 'vegetasi_tinggi', label: 'Vegetasi Tinggi' },
                    { key: 'pembuangan_sampah', label: 'Pembuangan Sampah' },
                    { key: 'pohon_tinggi', label: 'Pohon Tinggi' },
                    { key: 'aktivitas_drone', label: 'Aktivitas Drone' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setQuickForm({ ...quickForm, kategori: opt.key })}
                      className={`py-2 px-2.5 rounded-lg border font-bold text-xs cursor-pointer ${
                        quickForm.kategori === opt.key
                          ? 'bg-[#79CDD0] text-[#263238] border-[#79CDD0]'
                          : 'bg-[#F5F7F9] border-[#E5E7EB] text-[#64748B]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1">
                  Nama Lokasi / Sektor Runway:
                </label>
                <input
                  type="text"
                  value={quickForm.lokasi}
                  onChange={(e) => setQuickForm({ ...quickForm, lokasi: e.target.value })}
                  className="w-full border border-[#E5E7EB] rounded-lg p-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#263238] block mb-1">Luas / Estimasi:</label>
                  <input
                    type="text"
                    value={quickForm.luas}
                    onChange={(e) => setQuickForm({ ...quickForm, luas: e.target.value })}
                    className="w-full border border-[#E5E7EB] rounded-lg p-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#263238] block mb-1">Status Kondisi:</label>
                  <select
                    value={quickForm.kondisi}
                    onChange={(e) => setQuickForm({ ...quickForm, kondisi: e.target.value })}
                    className="w-full border border-[#E5E7EB] rounded-lg p-2 bg-white font-semibold"
                  >
                    <option value="Aktif / Perlu Tindakan">Aktif / Perlu Tindakan</option>
                    <option value="Dalam Penanganan">Dalam Penanganan</option>
                    <option value="Tuntas / Kering">Tuntas / Kering</option>
                    <option value="Steril">Steril</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1">Catatan Dokumentasi:</label>
                <textarea
                  rows={2}
                  value={quickForm.dokumentasi}
                  onChange={(e) => setQuickForm({ ...quickForm, dokumentasi: e.target.value })}
                  className="w-full border border-[#E5E7EB] rounded-lg p-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#263238] block mb-1">Tanggal:</label>
                  <input
                    type="date"
                    value={quickForm.tanggal}
                    onChange={(e) => setQuickForm({ ...quickForm, tanggal: e.target.value })}
                    className="w-full border border-[#E5E7EB] rounded-lg p-2 bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#263238] block mb-1">Personel:</label>
                  <select
                    value={quickForm.personel}
                    onChange={(e) => setQuickForm({ ...quickForm, personel: e.target.value })}
                    className="w-full border border-[#E5E7EB] rounded-lg p-2 bg-white"
                  >
                    {officers.map((o) => (
                      <option key={o.id || o.nama} value={o.nama}>
                        {o.nama} ({o.pleton || 'Wildlife'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-[#E5E7EB] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsQuickAddOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E5E7EB] text-[#64748B] font-bold text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSavePinnedRecord}
                className="px-5 py-2 rounded-lg bg-[#79CDD0] hover:bg-[#62BFC3] text-[#263238] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Simpan Titik ke Firestore</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

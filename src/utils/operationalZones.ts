import {
  AIRSIDE_ZONES_LIST,
  AerodromeManualFeature,
  AppState,
  KkopGeoJsonGeometry,
  OperationalSubarea,
  OperationalZoneCategory,
  OperationalZoneId,
  OperationalZonePolygon,
  ZoneAssignmentResult,
  normalizeSpeciesName,
} from '../types';
import { isPointInKkopGeometry, isValidWgs84Coord } from './kkopGeo';

export const OPERATIONAL_ZONE_DISCLAIMER =
  'Klasifikasi Zona 1–6 merupakan pembagian AREA OPERASIONAL spasial WHU CGK, BUKAN klasifikasi tingkat risiko keselamatan.';

export interface OperationalZoneMeta {
  zone_id: OperationalZoneId;
  nomor: number; // 1..6, 0 for UNASSIGNED
  legacyId: string; // 'Zona 1'..'Zona 6' or 'Unassigned'
  zone_name: string;
  shortName: string;
  runwayCode?: string;
  operational_category: OperationalZoneCategory;
  coverage: string;
  color: string;
  softBg: string;
  textColor: string;
  borderColor: string;
}

export const OPERATIONAL_ZONES_CATALOG: OperationalZoneMeta[] = [
  {
    zone_id: 'ZONA_1',
    nomor: 1,
    legacyId: 'Zona 1',
    zone_name: 'Zona 1 (Runway 1 – 07R/25L)',
    shortName: 'Zona 1 · RWY 1',
    runwayCode: '07R/25L',
    operational_category: 'Runway Corridor',
    coverage: 'Runway 1 (07R/25L), Taxiway SP1–SP2, Taxiway S1–S9, Taxiway SC1–SC9',
    color: '#79CDD0',
    softBg: '#E8F7F7',
    textColor: '#0E6B6E',
    borderColor: '#79CDD0',
  },
  {
    zone_id: 'ZONA_2',
    nomor: 2,
    legacyId: 'Zona 2',
    zone_name: 'Zona 2 (Runway 2 – 07L/25R)',
    shortName: 'Zona 2 · RWY 2',
    runwayCode: '07L/25R',
    operational_category: 'Runway Corridor',
    coverage: 'Runway 2 (07L/25R), Taxiway N1–N9',
    color: '#FCB040',
    softBg: '#FFF4E5',
    textColor: '#9A5B00',
    borderColor: '#FCB040',
  },
  {
    zone_id: 'ZONA_3',
    nomor: 3,
    legacyId: 'Zona 3',
    zone_name: 'Zona 3 (Runway 3 – 06/24)',
    shortName: 'Zona 3 · RWY 3',
    runwayCode: '06/24',
    operational_category: 'Runway Corridor',
    coverage: 'Runway 3 (06/24), Taxiway NP3, M1–M2, M7–M8, N3M, N4M, N6M, N7M, N8M',
    color: '#A2C02F',
    softBg: '#F2F7E8',
    textColor: '#4C660C',
    borderColor: '#A2C02F',
  },
  {
    zone_id: 'ZONA_4',
    nomor: 4,
    legacyId: 'Zona 4',
    zone_name: 'Zona 4 (West Cross / East Cross)',
    shortName: 'Zona 4 · Cross',
    operational_category: 'Cross Taxiway Corridor',
    coverage: 'Koridor Taxiway West Cross, Koridor Taxiway East Cross, Area Penghubung Barat & Timur',
    color: '#F26657',
    softBg: '#FFF0EE',
    textColor: '#B92B1C',
    borderColor: '#F26657',
  },
  {
    zone_id: 'ZONA_5',
    nomor: 5,
    legacyId: 'Zona 5',
    zone_name: 'Zona 5 (West Side Operational Facilities)',
    shortName: 'Zona 5 · West Side',
    operational_category: 'West Side Support Facilities',
    coverage: 'Gudang Asset, Main Fire Station, Pertamina SHIPS, Apron J, GSO, GMF, TOD M1',
    color: '#2878A8',
    softBg: '#EAF4FA',
    textColor: '#164E70',
    borderColor: '#2878A8',
  },
  {
    zone_id: 'ZONA_6',
    nomor: 6,
    legacyId: 'Zona 6',
    zone_name: 'Zona 6 (Central Airport Area)',
    shortName: 'Zona 6 · Central',
    operational_category: 'Central Terminal & Apron',
    coverage: 'Terminal Penumpang, Apron A–I, Area Kargo, Area VVIP, Fasilitas Operasional Tengah',
    color: '#267D78',
    softBg: '#E7F4F3',
    textColor: '#134E4A',
    borderColor: '#267D78',
  },
];

export const UNASSIGNED_ZONE_META: OperationalZoneMeta = {
  zone_id: 'UNASSIGNED',
  nomor: 0,
  legacyId: 'Unassigned',
  zone_name: 'Unassigned Zone',
  shortName: 'Unassigned',
  operational_category: 'Unassigned',
  coverage: 'Titik atau catatan di luar poligon resmi Zona 1–6 atau belum memiliki atribusi zona',
  color: '#64748B',
  softBg: '#F1F5F9',
  textColor: '#475569',
  borderColor: '#CBD5E1',
};

export function getOperationalZoneMeta(zoneId?: OperationalZoneId | string): OperationalZoneMeta {
  if (!zoneId) return UNASSIGNED_ZONE_META;
  const upper = String(zoneId).toUpperCase().trim();
  const found = OPERATIONAL_ZONES_CATALOG.find(
    (z) =>
      z.zone_id === upper ||
      z.legacyId.toUpperCase() === upper ||
      z.zone_name.toUpperCase() === upper
  );
  return found || UNASSIGNED_ZONE_META;
}

/**
 * Daftar Master Subarea Resmi untuk 6 Zona Operasional CGK
 */
export const MASTER_SUBAREAS_LIST: OperationalSubarea[] = [
  // ZONA 1 - RUNWAY 1 (07R/25L)
  { subarea_id: 'Z1-01', subarea_name: 'Runway 1 (07R/25L)', zone_id: 'ZONA_1', operational_category: 'Runway Corridor', keywords: ['runway 1', '07r', '25l', 'rwy 1', 'r/w 07r', 'r/w 25l'] },
  { subarea_id: 'Z1-02', subarea_name: 'Taxiway SP1–SP2', zone_id: 'ZONA_1', operational_category: 'Runway Corridor', keywords: ['sp1', 'sp2', 'sierra parallel'] },
  { subarea_id: 'Z1-03', subarea_name: 'Taxiway S1–S9', zone_id: 'ZONA_1', operational_category: 'Runway Corridor', keywords: ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 'sierra'] },
  { subarea_id: 'Z1-04', subarea_name: 'Taxiway SC1–SC9', zone_id: 'ZONA_1', operational_category: 'Runway Corridor', keywords: ['sc1', 'sc2', 'sc3', 'sc4', 'sc5', 'sc6', 'sc7', 'sc8', 'sc9'] },

  // ZONA 2 - RUNWAY 2 (07L/25R)
  { subarea_id: 'Z2-01', subarea_name: 'Runway 2 (07L/25R)', zone_id: 'ZONA_2', operational_category: 'Runway Corridor', keywords: ['runway 2', '07l', '25r', 'rwy 2', 'r/w 07l', 'r/w 25r'] },
  { subarea_id: 'Z2-02', subarea_name: 'Taxiway N1–N9', zone_id: 'ZONA_2', operational_category: 'Runway Corridor', keywords: ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'november', 'np1', 'np2'] },

  // ZONA 3 - RUNWAY 3 (06/24)
  { subarea_id: 'Z3-01', subarea_name: 'Runway 3 (06/24)', zone_id: 'ZONA_3', operational_category: 'Runway Corridor', keywords: ['runway 3', '06/24', 'rwy 3', 'r/w 24', 'runway 24', '06 - 24'] },
  { subarea_id: 'Z3-02', subarea_name: 'Taxiway NP3', zone_id: 'ZONA_3', operational_category: 'Runway Corridor', keywords: ['np3'] },
  { subarea_id: 'Z3-03', subarea_name: 'Taxiway M1–M2 & M7–M8', zone_id: 'ZONA_3', operational_category: 'Runway Corridor', keywords: ['m1', 'm2', 'm7', 'm8'] },
  { subarea_id: 'Z3-04', subarea_name: 'Taxiway N3M, N4M, N6M, N7M, N8M', zone_id: 'ZONA_3', operational_category: 'Runway Corridor', keywords: ['n3m', 'n4m', 'n6m', 'n7m', 'n8m'] },

  // ZONA 4 - WEST CROSS / EAST CROSS
  { subarea_id: 'Z4-01', subarea_name: 'Koridor Taxiway West Cross', zone_id: 'ZONA_4', operational_category: 'Cross Taxiway Corridor', keywords: ['west cross', 'wc1', 'wc2', 'ir wc'] },
  { subarea_id: 'Z4-02', subarea_name: 'Koridor Taxiway East Cross', zone_id: 'ZONA_4', operational_category: 'Cross Taxiway Corridor', keywords: ['east cross', 'ec1', 'ec2', 'ir ec', 'ir ec2'] },
  { subarea_id: 'Z4-03', subarea_name: 'Area Penghubung Barat & Timur', zone_id: 'ZONA_4', operational_category: 'Cross Taxiway Corridor', keywords: ['penghubung', 'cross taxiway', 'koridor cross'] },

  // ZONA 5 - WEST SIDE OPERATIONAL FACILITIES
  { subarea_id: 'Z5-01', subarea_name: 'Gudang Asset', zone_id: 'ZONA_5', operational_category: 'West Side Support Facilities', keywords: ['gudang asset', 'asset'] },
  { subarea_id: 'Z5-02', subarea_name: 'Main Fire Station (MFS)', zone_id: 'ZONA_5', operational_category: 'West Side Support Facilities', keywords: ['main fire station', 'mfs', 'fire station'] },
  { subarea_id: 'Z5-03', subarea_name: 'Pertamina SHIPS', zone_id: 'ZONA_5', operational_category: 'West Side Support Facilities', keywords: ['pertamina', 'ships', 'fuel farm', 'dpPU'] },
  { subarea_id: 'Z5-04', subarea_name: 'Apron J', zone_id: 'ZONA_5', operational_category: 'West Side Support Facilities', keywords: ['apron j'] },
  { subarea_id: 'Z5-05', subarea_name: 'GSO', zone_id: 'ZONA_5', operational_category: 'West Side Support Facilities', keywords: ['gso'] },
  { subarea_id: 'Z5-06', subarea_name: 'GMF', zone_id: 'ZONA_5', operational_category: 'West Side Support Facilities', keywords: ['gmf'] },
  { subarea_id: 'Z5-07', subarea_name: 'TOD M1', zone_id: 'ZONA_5', operational_category: 'West Side Support Facilities', keywords: ['tod m1', 'tod'] },

  // ZONA 6 - CENTRAL AIRPORT AREA
  { subarea_id: 'Z6-01', subarea_name: 'Terminal Penumpang (T1, T2, T3)', zone_id: 'ZONA_6', operational_category: 'Central Terminal & Apron', keywords: ['terminal 1', 'terminal 2', 'terminal 3', 'terminal penumpang', 't1', 't2', 't3'] },
  { subarea_id: 'Z6-02', subarea_name: 'Apron A–D (Area Terminal 1)', zone_id: 'ZONA_6', operational_category: 'Central Terminal & Apron', keywords: ['apron a', 'apron b', 'apron c', 'apron d'] },
  { subarea_id: 'Z6-03', subarea_name: 'Apron E–I (Area Terminal 2 & 3)', zone_id: 'ZONA_6', operational_category: 'Central Terminal & Apron', keywords: ['apron e', 'apron f', 'apron g', 'apron h', 'apron i'] },
  { subarea_id: 'Z6-04', subarea_name: 'Area Kargo', zone_id: 'ZONA_6', operational_category: 'Central Terminal & Apron', keywords: ['kargo', 'cargo', 'apron cargo'] },
  { subarea_id: 'Z6-05', subarea_name: 'Area VVIP', zone_id: 'ZONA_6', operational_category: 'Central Terminal & Apron', keywords: ['vvip'] },
  { subarea_id: 'Z6-06', subarea_name: 'Fasilitas Operasional Area Tengah', zone_id: 'ZONA_6', operational_category: 'Central Terminal & Apron', keywords: ['central airport', 'area tengah', 'stilling basin', 'remote apron'] },
];

export function getSubareasForZone(zoneId?: OperationalZoneId | string): OperationalSubarea[] {
  if (!zoneId || zoneId === 'UNASSIGNED') return [];
  return MASTER_SUBAREAS_LIST.filter((s) => s.zone_id === zoneId);
}

export function findSubareaByIdOrText(
  subareaId?: string,
  textHint?: string,
  preferredZoneId?: OperationalZoneId
): OperationalSubarea | undefined {
  if (subareaId) {
    const exact = MASTER_SUBAREAS_LIST.find((s) => s.subarea_id.toLowerCase() === subareaId.toLowerCase());
    if (exact) return exact;
  }
  if (textHint) {
    const lower = textHint.toLowerCase();
    const candidates = preferredZoneId && preferredZoneId !== 'UNASSIGNED'
      ? MASTER_SUBAREAS_LIST.filter((s) => s.zone_id === preferredZoneId)
      : MASTER_SUBAREAS_LIST;

    const keywordPairs = candidates
      .flatMap((sub) => sub.keywords.map((kw) => ({ sub, kw })))
      .sort((a, b) => b.kw.length - a.kw.length);

    for (const { sub, kw } of keywordPairs) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
        return sub;
      }
    }
  }
  return undefined;
}

/**
 * Layer Suplemen Opsional: Referensi Grid Aerodrome Manual (A/B/C) Bandara CGK.
 * BUKAN pengganti klasifikasi resmi 6 Zona Operasional (Zona 1–6).
 */
export const AERODROME_MANUAL_FEATURES: AerodromeManualFeature[] = [
  { id: 'am-rwy1', gridCode: 'A', label: 'Runway 1 (07R/25L)', facilityType: 'Runway', zone_id: 'ZONA_1', latitude: -6.1318, longitude: 106.6578, description: 'Referensi Aerodrome Manual Grid A — Koridor Runway 1 & Sierra' },
  { id: 'am-rwy2', gridCode: 'B', label: 'Runway 2 (07L/25R)', facilityType: 'Runway', zone_id: 'ZONA_2', latitude: -6.1180, longitude: 106.6558, description: 'Referensi Aerodrome Manual Grid B — Koridor Runway 2 & November' },
  { id: 'am-rwy3', gridCode: 'C', label: 'Runway 3 (06/24)', facilityType: 'Runway', zone_id: 'ZONA_3', latitude: -6.1072, longitude: 106.6540, description: 'Referensi Aerodrome Manual Grid C — Koridor Runway 3 & NP3/M' },
  { id: 'am-wc', gridCode: 'A/B', label: 'Koridor West Cross', facilityType: 'Taxiway', zone_id: 'ZONA_4', latitude: -6.1255, longitude: 106.6408, description: 'Referensi Aerodrome Manual — Koridor West Cross penghubung barat' },
  { id: 'am-ec', gridCode: 'A/B', label: 'Koridor East Cross', facilityType: 'Taxiway', zone_id: 'ZONA_4', latitude: -6.1252, longitude: 106.6745, description: 'Referensi Aerodrome Manual — Koridor East Cross penghubung timur' },
  { id: 'am-gmf', gridCode: 'B', label: 'GMF / MFS / SHIPS / Apron J', facilityType: 'Support Facility', zone_id: 'ZONA_5', latitude: -6.1245, longitude: 106.6335, description: 'Referensi Aerodrome Manual — Fasilitas Operasional Sisi Barat' },
  { id: 'am-central', gridCode: 'A/B', label: 'Terminal 1–3 / Apron A–I / Kargo', facilityType: 'Apron', zone_id: 'ZONA_6', latitude: -6.1242, longitude: 106.6552, description: 'Referensi Aerodrome Manual — Central Airport Area' },
];

/**
 * Deteksi 1 Zona Operasional Primer berdasarkan koordinat GPS [lat, lng]
 * terhadap poligon resmi `operational_zone_polygons` yang aktif.
 *
 * Aturan ketat:
 * - Satu koordinat hanya dipetakan ke 1 zona primer.
 * - Apabila poligon resmi belum diunggah atau titik berada di luar seluruh poligon resmi,
 *   JANGAN menerka zona — kembalikan explicitly 'UNASSIGNED' ("Unassigned Zone").
 */
export function detectPrimaryZoneFromCoordinate(
  lat: number | undefined | null,
  lng: number | undefined | null,
  approvedPolygons: OperationalZonePolygon[]
): ZoneAssignmentResult {
  if (
    lat === undefined ||
    lng === undefined ||
    lat === null ||
    lng === null ||
    !Number.isFinite(Number(lat)) ||
    !Number.isFinite(Number(lng)) ||
    !isValidWgs84Coord(Number(lng), Number(lat))
  ) {
    return {
      zone_id: 'UNASSIGNED',
      zone_name: UNASSIGNED_ZONE_META.zone_name,
      operational_category: 'Unassigned',
      assigned_by: 'unassigned',
    };
  }

  const activePolygons = (approvedPolygons || []).filter((p) => p.aktif && p.geometry);
  if (activePolygons.length === 0) {
    return {
      zone_id: 'UNASSIGNED',
      zone_name: UNASSIGNED_ZONE_META.zone_name,
      operational_category: 'Unassigned',
      assigned_by: 'unassigned',
      matchedZonesCount: 0,
    };
  }

  const matched = activePolygons.filter((poly) =>
    isPointInKkopGeometry(Number(lat), Number(lng), poly.geometry)
  );

  if (matched.length === 0) {
    return {
      zone_id: 'UNASSIGNED',
      zone_name: UNASSIGNED_ZONE_META.zone_name,
      operational_category: 'Unassigned',
      assigned_by: 'unassigned',
      matchedZonesCount: 0,
    };
  }

  // Prioritaskan urutan resmi Zona 1..6 bila terdapat irisan tepi batas poligon
  const priorityOrder: OperationalZoneId[] = ['ZONA_1', 'ZONA_2', 'ZONA_3', 'ZONA_4', 'ZONA_5', 'ZONA_6'];
  matched.sort(
    (a, b) => priorityOrder.indexOf(a.zone_id) - priorityOrder.indexOf(b.zone_id)
  );

  const primary = matched[0];
  const meta = getOperationalZoneMeta(primary.zone_id);
  return {
    zone_id: meta.zone_id,
    zone_name: meta.zone_name,
    operational_category: meta.operational_category,
    assigned_by: 'gps_polygon',
    matchedZonesCount: matched.length,
  };
}

/**
 * Normalisasi teks lokasi/zona historis menjadi OperationalZoneId.
 */
export function resolveZoneIdFromLegacyText(rawText?: string): OperationalZoneId {
  if (!rawText || !rawText.trim()) return 'UNASSIGNED';
  const s = rawText.trim();
  const lower = s.toLowerCase();

  if (lower === 'unassigned' || lower === 'unassigned zone' || lower.includes('belum terpetakan')) {
    return 'UNASSIGNED';
  }

  // 1. Cek kecocokan langsung ID / kode ZONA_1..ZONA_6
  for (const meta of OPERATIONAL_ZONES_CATALOG) {
    if (
      lower === meta.zone_id.toLowerCase() ||
      lower.includes(meta.zone_id.toLowerCase()) ||
      s.includes(meta.zone_name) ||
      new RegExp(`\\bZona\\s*${meta.nomor}\\b`, 'i').test(s) ||
      new RegExp(`\\bZone\\s*${meta.nomor}\\b`, 'i').test(s)
    ) {
      return meta.zone_id;
    }
  }

  // 2. Cek kecocokan kata kunci subarea spesifik terlebih dahulu (Cross -> Zona 4, West Facilities -> Zona 5, Central -> Zona 6, Runway 1..3)
  if (/\b(west\s*cross|east\s*cross|wc1|wc2|ec1|ec2|ir\s*wc|ir\s*ec|ir\s*ec2|cross\s*taxiway)\b/i.test(s)) {
    return 'ZONA_4';
  }
  if (/\b(gudang\s*asset|main\s*fire\s*station|mfs|pertamina|ships|fuel\s*farm|apron\s*j|gso|gmf|tod\s*m1|west\s*side)\b/i.test(s)) {
    return 'ZONA_5';
  }
  if (/\b(terminal\s*[1-3]?|apron\s*[a-i]|kargo|cargo|vvip|central\s*airport|area\s*tengah|remote\s*apron|stilling\s*basin)\b/i.test(s)) {
    return 'ZONA_6';
  }
  if (s.includes('07R') || s.includes('25L') || /\b(runway\s*1|rwy\s*1|sp1|sp2|s1|s2|s3|s4|s5|s6|s7|s8|s9|sc1|sc2|sc3|sc4|sc5|sc6|sc7|sc8|sc9|ir\s*07r|ir\s*25l|sierra)\b/i.test(s)) {
    return 'ZONA_1';
  }
  if (s.includes('07L') || s.includes('25R') || /\b(runway\s*2|rwy\s*2|n1|n2|n3|n4|n5|n6|n7|n8|n9|np1|np2|ir\s*07l|ir\s*25r|november)\b/i.test(s)) {
    return 'ZONA_2';
  }
  if (s.includes('06/24') || s.includes('06 / 24') || /\b(runway\s*3|rwy\s*3|cl\s*r\/?w\s*24|r\/?w\s*24|runway\s*24|06\s*[\/\-]\s*24|np3|m1|m2|m7|m8|n3m|n4m|n6m|n7m|n8m|ir\s*m8)\b/i.test(s)) {
    return 'ZONA_3';
  }

  return 'UNASSIGNED';
}

/**
 * Mengembalikan seluruh zona yang disebut pada record bertipe multi-zona (mis. Harian "Zona 1, Zona 2")
 * atau tunggal, termasuk 'UNASSIGNED' apabila tidak ada kecocokan.
 */
export function resolveRecordAllZones(
  record: Record<string, any>,
  approvedPolygons: OperationalZonePolygon[] = []
): OperationalZoneId[] {
  const results = new Set<OperationalZoneId>();

  if (record.zone_id && record.zone_id !== 'UNASSIGNED') {
    const m = getOperationalZoneMeta(record.zone_id);
    if (m.zone_id !== 'UNASSIGNED') results.add(m.zone_id);
  }

  // GPS takes priority when explicit zone_id is missing and polygons exist
  const hasCoord =
    record.latitude !== undefined &&
    record.latitude !== null &&
    record.latitude !== '' &&
    record.longitude !== undefined &&
    record.longitude !== null &&
    record.longitude !== '' &&
    Number.isFinite(Number(record.latitude)) &&
    Number.isFinite(Number(record.longitude));
  if (results.size === 0 && hasCoord) {
    const gps = detectPrimaryZoneFromCoordinate(
      Number(record.latitude),
      Number(record.longitude),
      approvedPolygons
    );
    if (gps.zone_id !== 'UNASSIGNED') {
      results.add(gps.zone_id);
    }
  }

  const textSources = [
    record.zona,
    record.zona_pemantauan,
    record.lokasi,
    record.lokasi_nama,
    record.runway,
    record.zone_name,
  ].filter((v) => typeof v === 'string' && v.trim().length > 0);

  for (const raw of textSources) {
    const s = String(raw);
    if (
      /zona\s*1\s*(?:s\.?d\.?|-|\/|sampai(?:\s+dengan)?)\s*6/i.test(s) ||
      /\b1\s*(?:s\.?d\.?|-|\/)\s*6\b/i.test(s) ||
      s.toLowerCase().includes('seluruh zona')
    ) {
      OPERATIONAL_ZONES_CATALOG.forEach((z) => results.add(z.zone_id));
      continue;
    }

    // Check individual comma/semicolon segments as well
    const segments = s.split(/[,;&]+/).map((p) => p.trim()).filter(Boolean);
    for (const seg of segments) {
      const z = resolveZoneIdFromLegacyText(seg);
      if (z !== 'UNASSIGNED') results.add(z);
    }

    // Also match across full string
    for (const meta of OPERATIONAL_ZONES_CATALOG) {
      if (
        new RegExp(`\\bZona\\s*${meta.nomor}\\b`, 'i').test(s) ||
        new RegExp(`\\b${meta.zone_id}\\b`, 'i').test(s)
      ) {
        results.add(meta.zone_id);
      }
    }
  }

  if (results.size === 0) {
    return ['UNASSIGNED'];
  }
  return Array.from(results);
}

/**
 * Mengembalikan atribusi zona primer standar untuk penyimpanan & analitik record tunggal.
 */
export function resolveRecordPrimaryZone(
  record: Record<string, any>,
  approvedPolygons: OperationalZonePolygon[] = []
): ZoneAssignmentResult {
  // 1. Jika ada koordinat GPS dan poligon resmi aktif tersedia -> deteksi otomatis polygon-in-point
  const hasCoord =
    record.latitude !== undefined &&
    record.latitude !== null &&
    record.latitude !== '' &&
    record.longitude !== undefined &&
    record.longitude !== null &&
    record.longitude !== '' &&
    Number.isFinite(Number(record.latitude)) &&
    Number.isFinite(Number(record.longitude));
  if (hasCoord && approvedPolygons.some((p) => p.aktif)) {
    const gpsResult = detectPrimaryZoneFromCoordinate(
      Number(record.latitude),
      Number(record.longitude),
      approvedPolygons
    );
    if (gpsResult.zone_id !== 'UNASSIGNED') {
      const sub = findSubareaByIdOrText(
        record.subarea_id,
        `${record.lokasi || ''} ${record.zona || ''}`,
        gpsResult.zone_id
      );
      return {
        ...gpsResult,
        subarea_id: sub?.subarea_id || record.subarea_id,
        subarea_name: sub?.subarea_name || record.subarea_name,
      };
    }
    // Jika memiliki koordinat GPS namun berada di luar semua poligon resmi -> tetap Unassigned jika tidak ada zone_id eksplisit
    if (!record.zone_id) {
      return gpsResult;
    }
  }

  // 2. Jika sudah memiliki zone_id eksplisit
  if (record.zone_id && record.zone_id !== 'UNASSIGNED') {
    const meta = getOperationalZoneMeta(record.zone_id);
    if (meta.zone_id !== 'UNASSIGNED') {
      const sub = findSubareaByIdOrText(
        record.subarea_id,
        `${record.subarea_name || ''} ${record.lokasi || ''} ${record.zona || ''}`,
        meta.zone_id
      );
      return {
        zone_id: meta.zone_id,
        zone_name: meta.zone_name,
        subarea_id: sub?.subarea_id || record.subarea_id,
        subarea_name: sub?.subarea_name || record.subarea_name,
        operational_category: meta.operational_category,
        assigned_by: 'explicit_zone_id',
      };
    }
  }

  // 3. Cek dari subarea_id eksplisit
  if (record.subarea_id) {
    const sub = findSubareaByIdOrText(record.subarea_id);
    if (sub) {
      const meta = getOperationalZoneMeta(sub.zone_id);
      return {
        zone_id: meta.zone_id,
        zone_name: meta.zone_name,
        subarea_id: sub.subarea_id,
        subarea_name: sub.subarea_name,
        operational_category: meta.operational_category,
        assigned_by: 'subarea',
      };
    }
  }

  // 4. Normalisasi teks lokasi / zona historis
  const combinedHint = [
    record.zona,
    record.zona_pemantauan,
    record.lokasi,
    record.lokasi_nama,
    record.runway,
  ]
    .filter(Boolean)
    .join(' ');

  const inferredZoneId = resolveZoneIdFromLegacyText(combinedHint);
  if (inferredZoneId !== 'UNASSIGNED') {
    const meta = getOperationalZoneMeta(inferredZoneId);
    const sub = findSubareaByIdOrText(record.subarea_id, combinedHint, meta.zone_id);
    return {
      zone_id: meta.zone_id,
      zone_name: meta.zone_name,
      subarea_id: sub?.subarea_id,
      subarea_name: sub?.subarea_name,
      operational_category: meta.operational_category,
      assigned_by: 'legacy_keyword',
    };
  }

  return {
    zone_id: 'UNASSIGNED',
    zone_name: UNASSIGNED_ZONE_META.zone_name,
    operational_category: 'Unassigned',
    assigned_by: 'unassigned',
  };
}

/**
 * Konversi OperationalZoneId -> string Airside Zone kanonik untuk badge & legacy field `zona`.
 */
export function zoneIdToLegacyZonaName(zoneId: OperationalZoneId): string {
  const found = AIRSIDE_ZONES_LIST.find((z) => z.zoneId === zoneId);
  return found ? found.name : 'Unassigned Zone';
}

/* =========================================================================
 * GEOJSON VALIDATOR UNTUK POLIGON RESMI 6 ZONA OPERASIONAL
 * (Menggunakan validasi WGS84 yang sama dengan modul KKOP — tanpa asumsi koordinat)
 * ========================================================================= */

export interface ParsedZoneGeoJsonFeature {
  suggestedId: string;
  zone_id: Exclude<OperationalZoneId, 'UNASSIGNED'> | null;
  zone_name: string;
  geometry: KkopGeoJsonGeometry;
  keterangan: string;
  warnings: string[];
}

export interface ZoneGeoJsonValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  features: ParsedZoneGeoJsonFeature[];
}

function validateZoneRing(ring: unknown, label: string, errors: string[]): number[][] | null {
  if (!Array.isArray(ring) || ring.length < 3) {
    errors.push(`${label}: ring koordinat kosong atau kurang dari 3 titik.`);
    return null;
  }
  const normalized: number[][] = [];
  for (let i = 0; i < ring.length; i++) {
    const pt = ring[i];
    if (!Array.isArray(pt) || pt.length < 2) {
      errors.push(`${label} titik #${i + 1}: format harus [lng, lat].`);
      return null;
    }
    const lng = Number(pt[0]);
    const lat = Number(pt[1]);
    if (!isValidWgs84Coord(lng, lat)) {
      errors.push(`${label} titik #${i + 1}: koordinat (${pt[0]}, ${pt[1]}) di luar WGS84.`);
      return null;
    }
    normalized.push([lng, lat]);
  }
  const first = normalized[0];
  const last = normalized[normalized.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    normalized.push([first[0], first[1]]);
  }
  if (normalized.length < 4) {
    errors.push(`${label}: poligon tertutup minimal 4 titik.`);
    return null;
  }
  return normalized;
}

function validateZoneGeometry(geom: any, label: string, errors: string[]): KkopGeoJsonGeometry | null {
  if (!geom || typeof geom !== 'object') {
    errors.push(`${label}: geometry tidak ditemukan.`);
    return null;
  }
  if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
    const rings: number[][][] = [];
    for (let i = 0; i < geom.coordinates.length; i++) {
      const norm = validateZoneRing(geom.coordinates[i], `${label} Ring #${i + 1}`, errors);
      if (!norm) return null;
      rings.push(norm);
    }
    return { type: 'Polygon', coordinates: rings };
  }
  if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
    const polys: number[][][][] = [];
    for (let p = 0; p < geom.coordinates.length; p++) {
      const poly = geom.coordinates[p];
      if (!Array.isArray(poly)) {
        errors.push(`${label} Poligon #${p + 1}: ring tidak valid.`);
        return null;
      }
      const rings: number[][][] = [];
      for (let r = 0; r < poly.length; r++) {
        const norm = validateZoneRing(poly[r], `${label} Poligon #${p + 1} Ring #${r + 1}`, errors);
        if (!norm) return null;
        rings.push(norm);
      }
      polys.push(rings);
    }
    return { type: 'MultiPolygon', coordinates: polys };
  }
  errors.push(`${label}: tipe geometry "${geom.type || 'unknown'}" harus Polygon atau MultiPolygon.`);
  return null;
}

function inferZoneIdFromProperties(props: Record<string, any>): Exclude<OperationalZoneId, 'UNASSIGNED'> | null {
  const candidates = [
    props.zone_id,
    props.zona_id,
    props.zone,
    props.zona,
    props.zone_name,
    props.nama_zona,
    props.name,
    props.id,
  ]
    .filter(Boolean)
    .map((v) => String(v));

  for (const c of candidates) {
    const resolved = resolveZoneIdFromLegacyText(c);
    if (resolved !== 'UNASSIGNED') return resolved;
  }
  if (props.nomor !== undefined) {
    const num = Number(props.nomor);
    if (num >= 1 && num <= 6) {
      return `ZONA_${num}` as Exclude<OperationalZoneId, 'UNASSIGNED'>;
    }
  }
  return null;
}

export function validateOperationalZoneGeoJson(
  input: string | Record<string, any>
): ZoneGeoJsonValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const features: ParsedZoneGeoJsonFeature[] = [];

  let parsed: any;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) {
      return { valid: false, errors: ['File atau teks GeoJSON kosong.'], warnings: [], features: [] };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch (err: any) {
      return { valid: false, errors: [`Format JSON tidak valid: ${err?.message || 'Syntax error'}`], warnings: [], features: [] };
    }
  } else {
    parsed = input;
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, errors: ['Objek GeoJSON tidak valid.'], warnings: [], features: [] };
  }

  if (parsed.crs?.properties?.name) {
    const crsName = String(parsed.crs.properties.name).toUpperCase();
    if (!crsName.includes('4326') && !crsName.includes('CRS84') && !crsName.includes('WGS84')) {
      errors.push(`CRS "${parsed.crs.properties.name}" bukan WGS84 (EPSG:4326). Konversi ke WGS84 terlebih dahulu.`);
    }
  }

  let rawFeatures: any[] = [];
  if (parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
    rawFeatures = parsed.features;
  } else if (parsed.type === 'Feature') {
    rawFeatures = [parsed];
  } else if (parsed.type === 'Polygon' || parsed.type === 'MultiPolygon') {
    rawFeatures = [{ type: 'Feature', properties: {}, geometry: parsed }];
  } else {
    errors.push(`Tipe GeoJSON "${parsed.type || 'unknown'}" tidak didukung.`);
  }

  if (rawFeatures.length === 0 && errors.length === 0) {
    errors.push('GeoJSON tidak berisi fitur poligon.');
  }
  if (errors.length > 0) {
    return { valid: false, errors, warnings, features: [] };
  }

  rawFeatures.forEach((feat, idx) => {
    const label = `Fitur #${idx + 1}`;
    const props = (feat && feat.properties) || {};
    const geom = validateZoneGeometry(feat?.geometry, label, errors);
    if (!geom) return;

    const featureWarnings: string[] = [];
    const zoneId = inferZoneIdFromProperties(props);
    if (!zoneId) {
      featureWarnings.push('Properti zone_id belum terdeteksi; pilih Zona 1–6 secara manual di pratinjau.');
      warnings.push(`${label}: properti zone_id belum terdeteksi.`);
    }
    const meta = zoneId ? getOperationalZoneMeta(zoneId) : null;

    features.push({
      suggestedId: zoneId ? `opzone-${zoneId.toLowerCase()}` : `opzone-feat-${idx + 1}`,
      zone_id: zoneId,
      zone_name: meta ? meta.zone_name : String(props.zone_name || props.name || `Zona Fitur #${idx + 1}`),
      geometry: geom,
      keterangan: String(props.keterangan || props.description || '').trim(),
      warnings: featureWarnings,
    });
  });

  return {
    valid: errors.length === 0 && features.length > 0,
    errors,
    warnings,
    features,
  };
}

/* =========================================================================
 * ANALYTICS & MULTI-MODUL FILTER ENGINE FOR 6 OPERATIONAL ZONES
 * ========================================================================= */

export type ZonePeriodFilter = 'Harian' | 'Mingguan' | 'Bulanan' | 'Tahunan';
export type ZoneIncidentFilter = 'ALL' | 'WOR' | 'WHR_OCCURRENCE' | 'WHR_HARIAN' | 'WHR_MITIGASI' | 'WSR';

export interface OperationalZoneFilterParams {
  zoneFilter?: OperationalZoneId | 'ALL';
  periodFilter?: ZonePeriodFilter;
  referenceDate?: string; // YYYY-MM-DD (default: latest date in dataset or today)
  speciesFilter?: string; // 'ALL' or canonical species name
  incidentTypeFilter?: ZoneIncidentFilter;
}

export interface ZoneHistoryEntry {
  id: string;
  pillar: 'WOR' | 'WHR' | 'WSR';
  moduleLabel: string;
  tanggal: string;
  waktu: string;
  zone_id: OperationalZoneId;
  zone_name: string;
  subarea_name?: string;
  species: string;
  summary: string;
  countValue: number;
  latitude?: number;
  longitude?: number;
}

export interface ZoneAnalyticsSummary {
  zone_id: OperationalZoneId;
  zone_name: string;
  shortName: string;
  operational_category: OperationalZoneCategory;
  coverage: string;
  color: string;
  softBg: string;
  textColor: string;
  patrolCount: number;
  observationCount: number; // jumlah sesi / catatan WOR
  totalBirdsObserved: number;
  occurrenceCount: number;
  strikeCount: number;
  mitigationCount: number; // pelumpuhan + habitat management
  pelumpuhanCount: number;
  pelumpuhanEkor: number;
  habitatCount: number;
  subareasTotal: number;
  subareasCovered: number;
  coveragePct: number;
  uncoveredSubareas: OperationalSubarea[];
  speciesComposition: Array<{ species: string; count: number; pct: number }>;
  hotspots: Array<{ label: string; count: number; subarea?: string }>;
  monthlyTrend: Array<{ monthKey: string; label: string; totalEvents: number; strikes: number; occurrences: number; observations: number }>;
  history: ZoneHistoryEntry[];
}

export interface OperationalZoneAnalyticsBundle {
  zones: ZoneAnalyticsSummary[]; // Zona 1..6 ordered + Unassigned if non-zero or filtered
  unassignedSummary: ZoneAnalyticsSummary;
  availableSpecies: string[];
  totalEventsAcrossAllZones: number;
  uncoveredZonesAlertList: Array<{ zone_id: OperationalZoneId; zone_name: string; uncoveredSubareas: OperationalSubarea[]; patrolCount: number }>;
  monthlyTrendMatrix: Array<Record<string, string | number>>; // Recharts ready: [{ monthKey, label, ZONA_1, ZONA_2, ... }]
  hasOfficialPolygons: boolean;
  periodRange: { startDate: string; endDate: string };
}

function getPeriodWindow(periodFilter: ZonePeriodFilter, referenceDate?: string): { startDate: string; endDate: string } {
  const ref = referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate)
    ? new Date(`${referenceDate}T12:00:00Z`)
    : new Date();

  const endDate = ref.toISOString().slice(0, 10);
  const start = new Date(ref.getTime());

  if (periodFilter === 'Harian') {
    return { startDate: endDate, endDate };
  }
  if (periodFilter === 'Mingguan') {
    start.setUTCDate(start.getUTCDate() - 6);
    return { startDate: start.toISOString().slice(0, 10), endDate };
  }
  if (periodFilter === 'Bulanan') {
    start.setUTCDate(1);
    return { startDate: start.toISOString().slice(0, 10), endDate: `${endDate.slice(0, 7)}-31` };
  }
  // Tahunan
  return { startDate: `${endDate.slice(0, 4)}-01-01`, endDate: `${endDate.slice(0, 4)}-12-31` };
}

function formatMonthLabelShort(ym: string): string {
  const [y, m] = ym.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const idx = Number(m) - 1;
  return `${names[idx] || m} ${y.slice(2)}`;
}

export function computeOperationalZoneAnalytics(
  state: Pick<
    AppState,
    'harian' | 'pelumpuhan' | 'strike' | 'occurrence' | 'habitat' | 'patrolSessions' | 'operationalZonePolygons'
  >,
  filters: OperationalZoneFilterParams = {}
): OperationalZoneAnalyticsBundle {
  const polygons = state.operationalZonePolygons || [];
  const periodFilter = filters.periodFilter || 'Tahunan';
  const incidentFilter = filters.incidentTypeFilter || 'ALL';
  const speciesFilterNorm =
    filters.speciesFilter && filters.speciesFilter !== 'ALL'
      ? normalizeSpeciesName(filters.speciesFilter)
      : 'ALL';

  // Determine sensible reference date (today or latest date in year)
  const allDates = [
    ...(state.harian || []).map((r) => r.tanggal),
    ...(state.strike || []).map((r) => r.tanggal),
    ...(state.occurrence || []).map((r) => r.tanggal),
    ...(state.patrolSessions || []).map((r) => r.tanggal),
  ].filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
  const latestDate = allDates.sort().at(-1) || new Date().toISOString().slice(0, 10);
  const { startDate, endDate } = getPeriodWindow(periodFilter, filters.referenceDate || latestDate);

  const inRange = (tanggal?: string) => {
    if (!tanggal || tanggal.length < 10) return false;
    const d = tanggal.slice(0, 10);
    return d >= startDate && d <= endDate;
  };

  const makeEmptyZone = (meta: OperationalZoneMeta): ZoneAnalyticsSummary => {
    const subs = getSubareasForZone(meta.zone_id);
    return {
      zone_id: meta.zone_id,
      zone_name: meta.zone_name,
      shortName: meta.shortName,
      operational_category: meta.operational_category,
      coverage: meta.coverage,
      color: meta.color,
      softBg: meta.softBg,
      textColor: meta.textColor,
      patrolCount: 0,
      observationCount: 0,
      totalBirdsObserved: 0,
      occurrenceCount: 0,
      strikeCount: 0,
      mitigationCount: 0,
      pelumpuhanCount: 0,
      pelumpuhanEkor: 0,
      habitatCount: 0,
      subareasTotal: subs.length,
      subareasCovered: 0,
      coveragePct: 0,
      uncoveredSubareas: [...subs],
      speciesComposition: [],
      hotspots: [],
      monthlyTrend: [],
      history: [],
    };
  };

  const zoneMap = new Map<OperationalZoneId, ZoneAnalyticsSummary>();
  OPERATIONAL_ZONES_CATALOG.forEach((m) => zoneMap.set(m.zone_id, makeEmptyZone(m)));
  zoneMap.set('UNASSIGNED', makeEmptyZone(UNASSIGNED_ZONE_META));

  const coveredSubareaSets = new Map<OperationalZoneId, Set<string>>();
  const speciesMaps = new Map<OperationalZoneId, Map<string, number>>();
  const hotspotMaps = new Map<OperationalZoneId, Map<string, { count: number; subarea?: string }>>();
  const monthlyMaps = new Map<OperationalZoneId, Map<string, { totalEvents: number; strikes: number; occurrences: number; observations: number }>>();
  const allSpeciesSet = new Set<string>();
  const allMonthsSet = new Set<string>();

  const touchZoneHelpers = (zId: OperationalZoneId) => {
    if (!coveredSubareaSets.has(zId)) coveredSubareaSets.set(zId, new Set());
    if (!speciesMaps.has(zId)) speciesMaps.set(zId, new Map());
    if (!hotspotMaps.has(zId)) hotspotMaps.set(zId, new Map());
    if (!monthlyMaps.has(zId)) monthlyMaps.set(zId, new Map());
  };

  const addSpeciesCount = (zId: OperationalZoneId, rawSpecies: string, count: number) => {
    const sp = normalizeSpeciesName(rawSpecies);
    if (!sp || sp === '-' || sp === 'NIHIL' || sp === 'TIDAK ADA TEMUAN') return;
    allSpeciesSet.add(sp);
    touchZoneHelpers(zId);
    const map = speciesMaps.get(zId)!;
    map.set(sp, (map.get(sp) || 0) + Math.max(1, count));
  };

  const addHotspot = (zId: OperationalZoneId, label: string, subarea?: string) => {
    if (!label) return;
    touchZoneHelpers(zId);
    const map = hotspotMaps.get(zId)!;
    const key = label.trim();
    const existing = map.get(key) || { count: 0, subarea };
    map.set(key, { count: existing.count + 1, subarea: existing.subarea || subarea });
  };

  const addMonthly = (
    zId: OperationalZoneId,
    tanggal: string,
    kind: 'strikes' | 'occurrences' | 'observations' | 'other'
  ) => {
    if (!tanggal || tanggal.length < 7) return;
    const ym = tanggal.slice(0, 7);
    allMonthsSet.add(ym);
    touchZoneHelpers(zId);
    const map = monthlyMaps.get(zId)!;
    const cur = map.get(ym) || { totalEvents: 0, strikes: 0, occurrences: 0, observations: 0 };
    cur.totalEvents += 1;
    if (kind !== 'other') cur[kind] += 1;
    map.set(ym, cur);
  };

  const markSubarea = (zId: OperationalZoneId, subareaId?: string) => {
    if (!subareaId) return;
    touchZoneHelpers(zId);
    coveredSubareaSets.get(zId)!.add(subareaId);
  };

  // 1. WOR — PatrolSessions (Bird Population Monitoring)
  if (incidentFilter === 'ALL' || incidentFilter === 'WOR') {
    (state.patrolSessions || []).forEach((s) => {
      if (!inRange(s.tanggal)) return;
      const resolved = resolveRecordPrimaryZone(s, polygons);
      const zId = resolved.zone_id;

      const obsItems = (s.observations || []).filter((o) => {
        const val = Math.max(Number(o.jumlah_awal || 0), Number(o.jumlah_akhir || 0));
        if (val <= 0) return false;
        if (speciesFilterNorm !== 'ALL') {
          return normalizeSpeciesName(o.nama_umum) === speciesFilterNorm;
        }
        return true;
      });

      if (speciesFilterNorm !== 'ALL' && obsItems.length === 0) return;

      const summary = zoneMap.get(zId)!;
      const sessionBirds = obsItems.reduce(
        (acc, o) => acc + Math.max(Number(o.jumlah_awal || 0), Number(o.jumlah_akhir || 0)),
        0
      );
      summary.patrolCount += 1;
      summary.observationCount += 1;
      summary.totalBirdsObserved += sessionBirds;
      markSubarea(zId, resolved.subarea_id);
      addHotspot(zId, s.lokasi_nama || s.kode_grid, resolved.subarea_name);
      addMonthly(zId, s.tanggal, 'observations');

      obsItems.forEach((o) => {
        const val = Math.max(Number(o.jumlah_awal || 0), Number(o.jumlah_akhir || 0));
        addSpeciesCount(zId, o.nama_umum, val);
      });

      summary.history.push({
        id: s.id,
        pillar: 'WOR',
        moduleLabel: 'Patroli Populasi Burung',
        tanggal: s.tanggal,
        waktu: s.waktu_pengamatan_awal || s.waktu_mulai_patroli || '-',
        zone_id: zId,
        zone_name: resolved.zone_name,
        subarea_name: resolved.subarea_name,
        species: obsItems.map((o) => o.nama_umum).slice(0, 3).join(', ') || 'Nihil',
        summary: `${s.lokasi_nama} (${s.dinas})`,
        countValue: sessionBirds,
        latitude: s.latitude,
        longitude: s.longitude,
      });
    });
  }

  // 2. WHR — Kegiatan Harian (Patroli Lapangan)
  if (incidentFilter === 'ALL' || incidentFilter === 'WHR_HARIAN') {
    (state.harian || []).forEach((h) => {
      if (!inRange(h.tanggal)) return;
      const zones = resolveRecordAllZones(h, polygons);
      const primary = resolveRecordPrimaryZone(h, polygons);

      // Extract species mentioned in temuan or populasi_data
      const popEntries = h.populasi_data ? Object.entries(h.populasi_data) : [];
      const matchedSpecies =
        popEntries.length > 0
          ? popEntries.map(([sp, cnt]) => ({ sp: normalizeSpeciesName(sp), cnt: Number(cnt || 0) }))
          : [];

      if (speciesFilterNorm !== 'ALL') {
        const temuanMatch = (h.temuan || '').toUpperCase().includes(speciesFilterNorm);
        const popMatch = matchedSpecies.some((m) => m.sp === speciesFilterNorm && m.cnt > 0);
        if (!temuanMatch && !popMatch) return;
      }

      zones.forEach((zId) => {
        const summary = zoneMap.get(zId)!;
        summary.patrolCount += 1;
        const sub = findSubareaByIdOrText(h.subarea_id, `${h.zona || ''} ${h.temuan || ''}`, zId === 'UNASSIGNED' ? undefined : zId);
        markSubarea(zId, sub?.subarea_id || (zId === primary.zone_id ? primary.subarea_id : undefined));
        addHotspot(zId, sub?.subarea_name || h.zona || 'Patroli Harian', sub?.subarea_name);
        addMonthly(zId, h.tanggal, 'other');

        if (matchedSpecies.length > 0) {
          matchedSpecies.forEach((m) => {
            if (m.cnt > 0) addSpeciesCount(zId, m.sp, m.cnt);
          });
        }

        summary.history.push({
          id: `${h.id}-${zId}`,
          pillar: 'WHR',
          moduleLabel: 'Patroli Harian',
          tanggal: h.tanggal,
          waktu: h.waktu || '-',
          zone_id: zId,
          zone_name: getOperationalZoneMeta(zId).zone_name,
          subarea_name: sub?.subarea_name,
          species: matchedSpecies.map((m) => m.sp).slice(0, 2).join(', ') || '-',
          summary: h.temuan || h.tindak_lanjut || 'Patroli Harian',
          countValue: matchedSpecies.reduce((a, b) => a + b.cnt, 0),
          latitude: h.latitude,
          longitude: h.longitude,
        });
      });
    });
  }

  // 3. WHR — Occurrence
  if (incidentFilter === 'ALL' || incidentFilter === 'WHR_OCCURRENCE') {
    (state.occurrence || []).forEach((o) => {
      if (!inRange(o.tanggal)) return;
      const spNorm = normalizeSpeciesName(o.jenis);
      if (speciesFilterNorm !== 'ALL' && spNorm !== speciesFilterNorm) return;

      const resolved = resolveRecordPrimaryZone(o, polygons);
      const zId = resolved.zone_id;
      const summary = zoneMap.get(zId)!;
      const qty = parseInt(String(o.jumlah || '1').replace(/\D/g, ''), 10) || 1;

      summary.occurrenceCount += 1;
      markSubarea(zId, resolved.subarea_id);
      addSpeciesCount(zId, o.jenis, qty);
      addHotspot(zId, o.lokasi || resolved.subarea_name || 'Area Occurrence', resolved.subarea_name);
      addMonthly(zId, o.tanggal, 'occurrences');

      summary.history.push({
        id: o.id,
        pillar: 'WHR',
        moduleLabel: 'Wildlife Occurrence',
        tanggal: o.tanggal,
        waktu: o.waktu || '-',
        zone_id: zId,
        zone_name: resolved.zone_name,
        subarea_name: resolved.subarea_name,
        species: spNorm || o.jenis || '-',
        summary: `${o.lokasi}: ${o.tindakan || o.hasil || 'Penanganan bahaya'}`,
        countValue: qty,
        latitude: o.latitude,
        longitude: o.longitude,
      });
    });
  }

  // 4. WHR — Mitigasi (Pelumpuhan & Habitat Management)
  if (incidentFilter === 'ALL' || incidentFilter === 'WHR_MITIGASI') {
    (state.pelumpuhan || []).forEach((p) => {
      if (!inRange(p.tanggal)) return;
      const spNorm = normalizeSpeciesName(p.jenis_satwa);
      const hasSpeciesInItems = (p.item_satwa || []).some(
        (it) => normalizeSpeciesName(it.jenis_satwa) === speciesFilterNorm
      );
      if (speciesFilterNorm !== 'ALL' && spNorm !== speciesFilterNorm && !hasSpeciesInItems) return;

      const resolved = resolveRecordPrimaryZone(p, polygons);
      const zId = resolved.zone_id;
      const summary = zoneMap.get(zId)!;

      summary.mitigationCount += 1;
      summary.pelumpuhanCount += 1;
      summary.pelumpuhanEkor += Number(p.jumlah || 0);
      markSubarea(zId, resolved.subarea_id);
      addHotspot(zId, p.lokasi || 'Pelumpuhan', resolved.subarea_name);
      addMonthly(zId, p.tanggal, 'other');

      if (p.item_satwa && p.item_satwa.length > 0) {
        p.item_satwa.forEach((it) => addSpeciesCount(zId, it.jenis_satwa, Number(it.jumlah || 1)));
      } else if (p.jenis_satwa) {
        addSpeciesCount(zId, p.jenis_satwa, Number(p.jumlah || 1));
      }

      summary.history.push({
        id: p.id,
        pillar: 'WHR',
        moduleLabel: 'Pelumpuhan / Mitigasi',
        tanggal: p.tanggal,
        waktu: p.waktu || '-',
        zone_id: zId,
        zone_name: resolved.zone_name,
        subarea_name: resolved.subarea_name,
        species: p.jenis_satwa || '-',
        summary: `${p.lokasi} (${p.jumlah || 0} ekor · ${p.metode || p.tindak_lanjut || '-'})`,
        countValue: Number(p.jumlah || 0),
        latitude: p.latitude,
        longitude: p.longitude,
      });
    });

    (state.habitat || []).forEach((hb) => {
      if (!inRange(hb.tanggal)) return;
      if (speciesFilterNorm !== 'ALL') return; // Habitat records have no bird species unless filtered ALL

      const resolved = resolveRecordPrimaryZone(hb, polygons);
      const zId = resolved.zone_id;
      const summary = zoneMap.get(zId)!;

      summary.mitigationCount += 1;
      summary.habitatCount += 1;
      markSubarea(zId, resolved.subarea_id);
      addHotspot(zId, hb.lokasi || 'Pengelolaan Habitat', resolved.subarea_name);
      addMonthly(zId, hb.tanggal, 'other');

      summary.history.push({
        id: hb.id,
        pillar: 'WHR',
        moduleLabel: 'Habitat Management',
        tanggal: hb.tanggal,
        waktu: hb.waktu_pantau || '-',
        zone_id: zId,
        zone_name: resolved.zone_name,
        subarea_name: resolved.subarea_name,
        species: hb.kategori || 'Habitat',
        summary: `${hb.lokasi} (${hb.luas || '-'})`,
        countValue: 1,
        latitude: hb.latitude,
        longitude: hb.longitude,
      });
    });
  }

  // 5. WSR — Wildlife Strike
  if (incidentFilter === 'ALL' || incidentFilter === 'WSR') {
    (state.strike || []).forEach((st) => {
      if (!inRange(st.tanggal)) return;
      const spNorm = normalizeSpeciesName(st.jenis_satwa);
      if (speciesFilterNorm !== 'ALL' && spNorm !== speciesFilterNorm) return;

      const resolved = resolveRecordPrimaryZone(st, polygons);
      const zId = resolved.zone_id;
      const summary = zoneMap.get(zId)!;

      summary.strikeCount += 1;
      markSubarea(zId, resolved.subarea_id);
      addSpeciesCount(zId, st.jenis_satwa, 1);
      addHotspot(zId, st.lokasi || st.runway || 'Lokasi Strike', resolved.subarea_name);
      addMonthly(zId, st.tanggal, 'strikes');

      summary.history.push({
        id: st.id,
        pillar: 'WSR',
        moduleLabel: 'Wildlife Strike',
        tanggal: st.tanggal,
        waktu: st.waktu || '-',
        zone_id: zId,
        zone_name: resolved.zone_name,
        subarea_name: resolved.subarea_name,
        species: spNorm || st.jenis_satwa || 'Belum teridentifikasi',
        summary: `${st.maskapai || 'Maskapai'} (${st.fase || '-'}) · ${st.runway || st.lokasi}`,
        countValue: 1,
        latitude: st.latitude,
        longitude: st.longitude,
      });
    });
  }

  // Finalize aggregations per zone
  const sortedMonths = Array.from(allMonthsSet).sort();

  for (const [zId, summary] of zoneMap.entries()) {
    const subs = getSubareasForZone(zId);
    const coveredSet = coveredSubareaSets.get(zId) || new Set<string>();
    summary.subareasTotal = subs.length;
    summary.subareasCovered = coveredSet.size;
    summary.coveragePct = subs.length > 0 ? Math.round((coveredSet.size / subs.length) * 100) : 0;
    summary.uncoveredSubareas = subs.filter((s) => !coveredSet.has(s.subarea_id));

    const spMap = speciesMaps.get(zId) || new Map<string, number>();
    const totalSpCount = Array.from(spMap.values()).reduce((a, b) => a + b, 0);
    summary.speciesComposition = Array.from(spMap.entries())
      .map(([species, count]) => ({
        species,
        count,
        pct: totalSpCount > 0 ? Math.round((count / totalSpCount) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const hsMap = hotspotMaps.get(zId) || new Map<string, { count: number; subarea?: string }>();
    summary.hotspots = Array.from(hsMap.entries())
      .map(([label, v]) => ({ label, count: v.count, subarea: v.subarea }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const mMap = monthlyMaps.get(zId) || new Map();
    summary.monthlyTrend = sortedMonths.map((mk) => {
      const val = mMap.get(mk) || { totalEvents: 0, strikes: 0, occurrences: 0, observations: 0 };
      return {
        monthKey: mk,
        label: formatMonthLabelShort(mk),
        ...val,
      };
    });

    summary.history.sort((a, b) => `${b.tanggal} ${b.waktu}`.localeCompare(`${a.tanggal} ${a.waktu}`));
  }

  const sixZones = OPERATIONAL_ZONES_CATALOG.map((m) => zoneMap.get(m.zone_id)!);
  const unassignedSummary = zoneMap.get('UNASSIGNED')!;

  const uncoveredZonesAlertList = sixZones
    .filter((z) => z.uncoveredSubareas.length > 0)
    .map((z) => ({
      zone_id: z.zone_id,
      zone_name: z.zone_name,
      uncoveredSubareas: z.uncoveredSubareas,
      patrolCount: z.patrolCount,
    }));

  const monthlyTrendMatrix = sortedMonths.map((mk) => {
    const row: Record<string, string | number> = {
      monthKey: mk,
      label: formatMonthLabelShort(mk),
    };
    OPERATIONAL_ZONES_CATALOG.forEach((m) => {
      const mVal = monthlyMaps.get(m.zone_id)?.get(mk);
      row[m.zone_id] = mVal ? mVal.totalEvents : 0;
    });
    return row;
  });

  const totalEventsAcrossAllZones = sixZones.reduce(
    (sum, z) => sum + z.patrolCount + z.occurrenceCount + z.strikeCount + z.mitigationCount,
    0
  ) + unassignedSummary.patrolCount + unassignedSummary.occurrenceCount + unassignedSummary.strikeCount + unassignedSummary.mitigationCount;

  return {
    zones: sixZones,
    unassignedSummary,
    availableSpecies: Array.from(allSpeciesSet).sort(),
    totalEventsAcrossAllZones,
    uncoveredZonesAlertList,
    monthlyTrendMatrix,
    hasOfficialPolygons: polygons.some((p) => p.aktif),
    periodRange: { startDate, endDate },
  };
}

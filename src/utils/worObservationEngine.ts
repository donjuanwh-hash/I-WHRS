import {
  KegiatanHarian,
  PetugasWildlife,
  UserAccountProfile,
  normalizeShift,
} from '../types';
import {
  OfficialReportDocument,
  TriStateField,
  WorReportData,
  WorZoneCode,
  WorZoneEntry,
  WorZoneSpeciesItem,
  getSpeciesIdentityKey,
} from '../types/officialReports';
import { extractSpeciesCountsFromNarrative } from './populationSync';

export interface WorZoneDefinitionV1 {
  zoneCode: WorZoneCode;
  areaZona: string;
  isKritis: boolean;
  subAreaSuggestions: string[];
}

export const WOR_ZONES_V1: WorZoneDefinitionV1[] = [
  {
    zoneCode: 'Z1',
    areaZona: 'Runway Selatan (07R/25L)',
    isKritis: true,
    subAreaSuggestions: [
      'Z1-01 Ujung 07R',
      'Z1-02 Tengah RWY 1',
      'Z1-03 Ujung 25L',
      'Z1-04 Shoulder Selatan',
      'Z1-05 Grass Strip RWY 1',
      'Z1-06 Drainase Selatan',
    ],
  },
  {
    zoneCode: 'Z2',
    areaZona: 'Runway Tengah (07L/25R)',
    isKritis: true,
    subAreaSuggestions: [
      'Z2-01 Ujung 07L',
      'Z2-02 Tengah RWY 2',
      'Z2-03 Ujung 25R',
      'Z2-04 Shoulder Tengah',
      'Z2-05 Grass Strip RWY 2',
      'Z2-06 Drainase Tengah',
    ],
  },
  {
    zoneCode: 'Z3',
    areaZona: 'Runway Utara (06/24)',
    isKritis: true,
    subAreaSuggestions: [
      'Z3-01 Ujung 06',
      'Z3-02 Tengah RWY 3',
      'Z3-03 Ujung 24',
      'Z3-04 Shoulder Utara',
      'Z3-05 Grass Strip RWY 3',
      'Z3-06 Drainase Utara',
    ],
  },
  {
    zoneCode: 'Z4',
    areaZona: 'Area Taxiway West & East',
    isKritis: false,
    subAreaSuggestions: [
      'West Cross Taxiway',
      'East Cross Taxiway',
      'Taxiway NP / NC / SC',
      'Rapid Exit Taxiway',
    ],
  },
  {
    zoneCode: 'Z5',
    areaZona: 'MFS, Apron J, GMF, GSO, Asset, TOD M1 & Pertamina',
    isKritis: false,
    subAreaSuggestions: [
      'MFS & TOD M1',
      'Apron J',
      'Area GMF & Hangar',
      'Area GSO & Asset',
      'Depo Pertamina',
    ],
  },
  {
    zoneCode: 'Z6',
    areaZona: 'Terminal 1–3, Apron A–I, Kargo, Golf & VVIP',
    isKritis: false,
    subAreaSuggestions: [
      'Terminal 1 & Apron A-C',
      'Terminal 2 & Apron D-F',
      'Terminal 3 & Apron G-I',
      'Area Kargo',
      'Area Golf & VVIP',
    ],
  },
];

export type WorDisplayZoneStatus =
  | 'Ada temuan'
  | 'Nihil satwa'
  | 'Tidak diamati (di luar rute)'
  | 'Belum diamati';

export interface WorFindingDetail {
  id: string;
  spesies: string;
  jumlah: number;
  perilaku: string;
  subAreaTitik: string;
}

export interface WorComputedZoneRow {
  zoneCode: WorZoneCode;
  areaZona: string;
  isKritis: boolean;
  statusPengamatan: WorDisplayZoneStatus;
  upayaMenit: number;
  upayaTitik: number;
  upayaLabel: string;
  speciesCount: number;
  subtotalEkor: number;
  isFilled: boolean;
  findings: WorFindingDetail[];
  catatanZona: string;
}

export interface WorRecapSpeciesItem {
  no: number;
  speciesKey: string;
  spesies: string;
  totalEkor: number;
  byZone: Partial<Record<WorZoneCode, number>>;
  sebaranZona: string;
}

export interface UnifiedWorMetrics {
  zones: WorComputedZoneRow[];
  zonesWithFindings: WorComputedZoneRow[];
  recapSpecies: WorRecapSpeciesItem[];
  totalPopulasiTeramati: number;
  filledZoneCount: number;
  observedZoneCount: number;
  nihilZoneCount: number;
  tidakDiamatiZoneCount: number;
  unobservedZoneCount: number;
  allNihilOrZero: boolean;
  liveBarText: string;
  closingLineText: string;
}

export function createEmptyWorZones(): WorZoneEntry[] {
  return WOR_ZONES_V1.map((def) => ({
    zoneCode: def.zoneCode,
    zoneName: def.areaZona,
    isZonaKritis: def.isKritis,
    statusPengamatan: 'Belum diamati',
    upayaMenit: null,
    upayaTitik: null,
    nihilTemuan: false,
    tidakDiamati: false,
    spesiesList: [],
    catatanZona: '',
  }));
}

export function suggestWorShiftFromTime(hhmm?: string): {
  fullShift: 'Dinas Pagi 08.00 - 20.00' | 'Dinas Malam 20.00 - 08.00';
  shortShift: 'Dinas Pagi' | 'Dinas Malam';
  displayShift: 'Dinas Pagi (08.00 - 20.00)' | 'Dinas Malam (20.00 - 08.00)';
} {
  const m = (hhmm || '').trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!m) {
    return {
      fullShift: 'Dinas Pagi 08.00 - 20.00',
      shortShift: 'Dinas Pagi',
      displayShift: 'Dinas Pagi (08.00 - 20.00)',
    };
  }
  const hour = Number(m[1]);
  const isDay = hour >= 8 && hour < 20;
  return isDay
    ? {
        fullShift: 'Dinas Pagi 08.00 - 20.00',
        shortShift: 'Dinas Pagi',
        displayShift: 'Dinas Pagi (08.00 - 20.00)',
      }
    : {
        fullShift: 'Dinas Malam 20.00 - 08.00',
        shortShift: 'Dinas Malam',
        displayShift: 'Dinas Malam (20.00 - 08.00)',
      };
}

export function formatShiftDisplay(shift?: string): string {
  const norm = normalizeShift(shift);
  if (norm.toLowerCase().includes('malam')) return 'Dinas Malam (20.00 - 08.00)';
  if (norm.toLowerCase().includes('pagi')) return 'Dinas Pagi (08.00 - 20.00)';
  return shift?.trim() || '-';
}

export function computePatrolDurationMinutes(start?: string, end?: string): number | null {
  const m1 = (start || '').trim().match(/^(\d{1,2})[:.](\d{2})/);
  const m2 = (end || '').trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!m1 || !m2) return null;
  const sMin = Number(m1[1]) * 60 + Number(m1[2]);
  const eMin = Number(m2[1]) * 60 + Number(m2[2]);
  if (Number.isNaN(sMin) || Number.isNaN(eMin)) return null;
  let diff = eMin - sMin;
  if (diff < 0) diff += 24 * 60;
  return diff;
}

function mapHarianZoneHintToCodes(record: KegiatanHarian): WorZoneCode[] {
  const matched = new Set<WorZoneCode>();
  const hint = `${record.zone_id || ''} ${record.zone_name || ''} ${record.zona || ''}`.toUpperCase();
  if (/ZONA_1|ZONA 1|\bZ1\b|07R\/25L|RUNWAY 1|RWY 1|SELATAN|SP1|SC\d/.test(hint)) matched.add('Z1');
  if (/ZONA_2|ZONA 2|\bZ2\b|07L\/25R|RUNWAY 2|RWY 2|TENGAH|\bN[1-9]\b/.test(hint)) matched.add('Z2');
  if (/ZONA_3|ZONA 3|\bZ3\b|06\/24|RUNWAY 3|RWY 3|UTARA|NP3/.test(hint)) matched.add('Z3');
  if (/ZONA_4|ZONA 4|\bZ4\b|TAXIWAY|WEST CROSS|EAST CROSS/.test(hint)) matched.add('Z4');
  if (/ZONA_5|ZONA 5|\bZ5\b|MFS|GMF|GSO|APRON J|TOD M1|PERTAMINA/.test(hint)) matched.add('Z5');
  if (/ZONA_6|ZONA 6|\bZ6\b|TERMINAL|APRON [A-I]|KARGO|GOLF|VVIP/.test(hint)) matched.add('Z6');
  return Array.from(matched);
}

/**
 * Normalizes either a structured `WorZoneEntry[]` array or a legacy `KegiatanHarian` record
 * into 6 canonical `WorZoneEntry` items (Z1..Z6).
 */
export function resolveCanonicalWorZones(
  input:
    | { zones?: WorZoneEntry[] | null }
    | KegiatanHarian
    | WorZoneEntry[]
    | null
    | undefined
): WorZoneEntry[] {
  const base = createEmptyWorZones();
  if (!input) return base;

  let rawZones: WorZoneEntry[] | null = null;
  let legacyHarian: KegiatanHarian | null = null;

  if (Array.isArray(input)) {
    rawZones = input;
  } else if ('zones' in input && Array.isArray(input.zones)) {
    rawZones = input.zones;
  } else if ('wor_zones' in input && Array.isArray((input as KegiatanHarian).wor_zones)) {
    rawZones = (input as KegiatanHarian).wor_zones || null;
  } else if ('tanggal' in input) {
    legacyHarian = input as KegiatanHarian;
  }

  if (rawZones && rawZones.length > 0) {
    const byCode = new Map<WorZoneCode, WorZoneEntry>();
    rawZones.forEach((z) => {
      if (z && z.zoneCode) byCode.set(z.zoneCode, z);
    });
    return base.map((def) => {
      const z = byCode.get(def.zoneCode);
      if (!z) return def;
      return {
        ...def,
        ...z,
        zoneName: def.zoneName,
        isZonaKritis: def.isZonaKritis,
        spesiesList: Array.isArray(z.spesiesList) ? z.spesiesList : [],
      };
    });
  }

  // Legacy KegiatanHarian fallback (read-only derivation, no invented defaults)
  if (legacyHarian) {
    const zoneCodes = mapHarianZoneHintToCodes(legacyHarian);
    const extracted = extractSpeciesCountsFromNarrative(
      legacyHarian.temuan || '',
      legacyHarian.populasi_data
    );
    const speciesEntries = Object.entries(extracted).filter(
      ([sp, cnt]) => Boolean(sp?.trim()) && Number(cnt) > 0
    );

    const primaryZone: WorZoneCode | null =
      zoneCodes[0] || (speciesEntries.length > 0 ? 'Z1' : null);

    const isExplicitNihil =
      speciesEntries.length === 0 &&
      /\bnihil\b/i.test(legacyHarian.temuan || '') &&
      !/belum/i.test(legacyHarian.temuan || '');

    return base.map((def) => {
      if (!zoneCodes.includes(def.zoneCode) && def.zoneCode !== primaryZone) {
        return def;
      }
      if (def.zoneCode === primaryZone && speciesEntries.length > 0) {
        const list: WorZoneSpeciesItem[] = speciesEntries.map(([sp, cnt], idx) => ({
          id: `legacy-${def.zoneCode}-${idx}`,
          spesies: sp,
          jumlah: Math.floor(Number(cnt)),
          lokasiDetail: legacyHarian.subarea_name || legacyHarian.subarea_id || undefined,
          perilaku: undefined,
        }));
        return {
          ...def,
          statusPengamatan: 'Sudah diamati',
          nihilTemuan: false,
          tidakDiamati: false,
          spesiesList: list,
          catatanZona: legacyHarian.temuan || '',
        };
      }
      if (zoneCodes.includes(def.zoneCode) && isExplicitNihil) {
        return {
          ...def,
          statusPengamatan: 'Sudah diamati',
          nihilTemuan: true,
          tidakDiamati: false,
          spesiesList: [],
          catatanZona: legacyHarian.temuan || '',
        };
      }
      if (zoneCodes.includes(def.zoneCode)) {
        return {
          ...def,
          statusPengamatan: 'Sudah diamati',
          nihilTemuan: speciesEntries.length === 0 ? true : false,
          tidakDiamati: false,
          spesiesList: [],
          catatanZona: legacyHarian.temuan || '',
        };
      }
      return def;
    });
  }

  return base;
}

/**
 * SINGLE SHARED CALCULATION FUNCTION for WOR UI bar, Export Excel, and Export PDF.
 * Ensures zero discrepancy across live bar ("Total: X ekor | Zona terisi: n/6"),
 * Excel workbook, and 2-page A4 PDF.
 */
export function computeUnifiedWorMetrics(
  input:
    | { zones?: WorZoneEntry[] | null }
    | KegiatanHarian
    | WorZoneEntry[]
    | null
    | undefined
): UnifiedWorMetrics {
  const canonicalZones = resolveCanonicalWorZones(input);
  const recapAcc = new Map<
    string,
    {
      speciesKey: string;
      spesies: string;
      totalEkor: number;
      byZone: Partial<Record<WorZoneCode, number>>;
    }
  >();

  let totalPopulasiTeramati = 0;
  let filledZoneCount = 0;
  let observedZoneCount = 0;
  let nihilZoneCount = 0;
  let tidakDiamatiZoneCount = 0;
  let unobservedZoneCount = 0;

  const zones: WorComputedZoneRow[] = WOR_ZONES_V1.map((def) => {
    const z = canonicalZones.find((item) => item.zoneCode === def.zoneCode)!;
    const validFindings: WorFindingDetail[] = [];
    const distinctSpeciesKeys = new Set<string>();
    let subtotalEkor = 0;

    for (const spItem of z.spesiesList || []) {
      const spName = (spItem.spesies || '').trim();
      const qty = Math.floor(Number(spItem.jumlah) || 0);
      if (!spName || qty < 1) continue;

      subtotalEkor += qty;
      const key = getSpeciesIdentityKey(spItem);
      distinctSpeciesKeys.add(key);

      validFindings.push({
        id: spItem.id || `${def.zoneCode}-${validFindings.length}`,
        spesies: spName,
        jumlah: qty,
        perilaku: (spItem.perilaku || '').trim(),
        subAreaTitik: (spItem.lokasiDetail || '').trim(),
      });

      let recap = recapAcc.get(key);
      if (!recap) {
        recap = {
          speciesKey: key,
          spesies: spName,
          totalEkor: 0,
          byZone: {},
        };
        recapAcc.set(key, recap);
      }
      recap.totalEkor += qty;
      recap.byZone[def.zoneCode] = (recap.byZone[def.zoneCode] || 0) + qty;
    }

    const isTidakDiamati =
      subtotalEkor === 0 &&
      (z.tidakDiamati === true || z.statusPengamatan === 'Tidak diamati');

    let statusPengamatan: WorDisplayZoneStatus;
    if (subtotalEkor > 0) {
      statusPengamatan = 'Ada temuan';
    } else if (isTidakDiamati) {
      statusPengamatan = 'Tidak diamati (di luar rute)';
    } else if (z.nihilTemuan) {
      statusPengamatan = 'Nihil satwa';
    } else {
      statusPengamatan = 'Belum diamati';
    }

    const upayaMenit = Math.max(0, Number(z.upayaMenit) || 0);
    const upayaTitik = Math.max(0, Number(z.upayaTitik) || 0);
    const upayaLabel =
      statusPengamatan === 'Tidak diamati (di luar rute)'
        ? '-'
        : `${upayaMenit} mnt / ${upayaTitik} ttk`;

    const isFilled = statusPengamatan !== 'Belum diamati';
    if (isFilled) filledZoneCount += 1;

    if (statusPengamatan === 'Ada temuan') {
      observedZoneCount += 1;
    } else if (statusPengamatan === 'Nihil satwa') {
      observedZoneCount += 1;
      nihilZoneCount += 1;
    } else if (statusPengamatan === 'Tidak diamati (di luar rute)') {
      tidakDiamatiZoneCount += 1;
    } else {
      unobservedZoneCount += 1;
    }

    totalPopulasiTeramati += subtotalEkor;

    return {
      zoneCode: def.zoneCode,
      areaZona: def.areaZona,
      isKritis: def.isKritis,
      statusPengamatan,
      upayaMenit,
      upayaTitik,
      upayaLabel,
      speciesCount: distinctSpeciesKeys.size,
      subtotalEkor,
      isFilled,
      findings: validFindings,
      catatanZona: (z.catatanZona || '').trim(),
    };
  });

  const zoneOrder: WorZoneCode[] = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'];
  const recapSpecies: WorRecapSpeciesItem[] = Array.from(recapAcc.values())
    .sort((a, b) => {
      if (b.totalEkor !== a.totalEkor) return b.totalEkor - a.totalEkor;
      return a.spesies.localeCompare(b.spesies, 'id', { sensitivity: 'base' });
    })
    .map((entry, idx) => {
      const sebaranZona = zoneOrder
        .filter((zc) => (entry.byZone[zc] || 0) > 0)
        .map((zc) => `${zc} (${entry.byZone[zc]})`)
        .join(', ');
      return {
        no: idx + 1,
        speciesKey: entry.speciesKey,
        spesies: entry.spesies,
        totalEkor: entry.totalEkor,
        byZone: entry.byZone,
        sebaranZona: sebaranZona || '-',
      };
    });

  const zonesWithFindings = zones.filter((z) => z.findings.length > 0);
  const allNihilOrZero = recapSpecies.length === 0 || totalPopulasiTeramati === 0;

  return {
    zones,
    zonesWithFindings,
    recapSpecies,
    totalPopulasiTeramati,
    filledZoneCount,
    observedZoneCount,
    nihilZoneCount,
    tidakDiamatiZoneCount,
    unobservedZoneCount,
    allNihilOrZero,
    liveBarText: `Total: ${totalPopulasiTeramati} ekor | Zona terisi: ${filledZoneCount}/6`,
    closingLineText: `Total Populasi Teramati: ${totalPopulasiTeramati} ekor (Konfigurasi Zona v1)`,
  };
}

/* ============================================================================
 * UNIFIED 2-PAGE A4 PORTRAIT WOR PDF VIEW-MODEL & RENDERER
 * ========================================================================== */

const INDO_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const INDO_MONTHS_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const INDO_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatHariTanggalIndo(dateStr?: string | null): string {
  const raw = (dateStr || '').trim();
  if (!raw) return '-';
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return raw;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d));
  if (Number.isNaN(dt.getTime())) return raw;
  const dayName = INDO_DAYS[dt.getUTCDay()];
  const monthName = INDO_MONTHS_LONG[mo] || m[2];
  return `${dayName}, ${d} ${monthName} ${y}`;
}

export function formatShortDateIndo(dateStr?: string | null): string {
  const raw = (dateStr || '').trim();
  if (!raw) return '-';
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return raw;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  return `${d} ${INDO_MONTHS_SHORT[mo] || m[2]} ${y}`;
}

export function formatWaktuLaporanDisplay(raw?: string | null): string {
  const val = (raw || '').trim();
  if (!val) return '-';
  const m = val.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2})[:.](\d{2})/);
  if (m) {
    return `${formatShortDateIndo(m[1])}, ${m[2]}.${m[3]} WIB`;
  }
  return val;
}

export interface WorPdfViewModel {
  documentNumber: string;
  waktuLaporan: string;
  tglCetak: string;
  statusLabel: string; // 'Draft' | 'Tervalidasi' | exact status
  needsDraftWatermark: boolean;

  hariTanggal: string;
  waktuPatroli: string;
  pleton: string;
  durasiPatroli: string;
  dinasShift: string;
  cuacaSuhu: string;
  petugasPod: string;
  kendaraanUnit: string;
  situasiOperasional: string;

  ruteAreaPatroli: string;
  fokusGrid: string;
  koordinatRadius: string;

  metrics: UnifiedWorMetrics;

  kondisiVegetasi: string;
  kondisiDrainase: string;
  potensiAttractant: string;
  habitatManagement: string;
  areaPerhatianKhusus: string;

  mobileDispersal: string;
  auditoryDeterrent: string;
  visualDeterrent: string;
  flywayMonitoring: string;
  extraNonLethal: string[];
  selectiveLethal: string;

  kesimpulanShift: string;
  rencanaMitigasi: string;

  verifikatorNama: string;
  verifikatorNip: string;
  verifikatorJabatan: string;
  pelaporNama: string;
  pelaporNip: string;
  pelaporJabatan: string;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triStateDisplay(field?: TriStateField | null): string {
  if (!field || field.mode === 'unfilled') return '-';
  if (field.mode === 'nihil') return 'Nihil';
  return (field.value || '').trim() || '-';
}

function cleanVal(val?: string | null): string {
  const t = (val || '').trim();
  return t || '-';
}

function lookupOfficerNip(
  name?: string | null,
  officers: PetugasWildlife[] = [],
  profile?: UserAccountProfile | null
): string {
  const cleanName = (name || '').trim().toLowerCase();
  if (!cleanName) return '-';
  const matched = officers.find((o) => o.nama.trim().toLowerCase() === cleanName);
  if (matched?.nip?.trim()) return matched.nip.trim();
  if (matched?.nik?.trim()) return matched.nik.trim();
  if (profile && profile.nama.trim().toLowerCase() === cleanName && profile.nik) {
    return profile.nik.trim();
  }
  return '-';
}

export function buildWorPdfViewModelFromOfficialDoc(
  doc: OfficialReportDocument,
  options?: { printDateWib?: string; statusOverride?: string }
): WorPdfViewModel {
  const wor = (doc.isFrozen && doc.frozenData?.worData ? doc.frozenData.worData : doc.worData)!;
  const metrics = computeUnifiedWorMetrics(wor);

  const effectiveWaktuLaporan =
    doc.isFrozen && doc.frozenData?.waktuLaporanWib
      ? doc.frozenData.waktuLaporanWib
      : doc.waktuLaporanWib;

  const printRaw = options?.printDateWib || '';
  const printDateOnlyMatch = printRaw.match(/(\d{4}-\d{2}-\d{2})/);
  const tglCetak = printDateOnlyMatch
    ? formatShortDateIndo(printDateOnlyMatch[1])
    : printRaw || formatShortDateIndo(new Date().toISOString().slice(0, 10));

  const mulai = (wor.waktuPatroliMulai || '').trim();
  const selesai = (wor.waktuPatroliSelesai || '').trim();
  const waktuPatroli =
    mulai && selesai
      ? `${mulai} – ${selesai} WIB`
      : mulai
      ? `${mulai} WIB`
      : selesai
      ? `${selesai} WIB`
      : '-';

  const autoDur = computePatrolDurationMinutes(mulai, selesai);
  const durMin =
    wor.durasiPatroliMenit !== null && wor.durasiPatroliMenit !== undefined
      ? wor.durasiPatroliMenit
      : autoDur;
  const durasiPatroli = durMin !== null && durMin >= 0 ? `${durMin} menit` : '-';

  // Weather + Temp binding
  const snaps = (wor.weatherSnapshots || []).filter(Boolean);
  const lastSnap = snaps[snaps.length - 1];
  const cuacaVal =
    triStateDisplay(wor.kondisiCuaca) !== '-'
      ? triStateDisplay(wor.kondisiCuaca)
      : lastSnap?.kondisiCuaca?.trim() || '';
  const suhuVal =
    triStateDisplay(wor.suhuKelembaban) !== '-'
      ? triStateDisplay(wor.suhuKelembaban)
      : lastSnap?.suhuC !== null && lastSnap?.suhuC !== undefined
      ? `${lastSnap.suhuC}°C${lastSnap.kelembabanPct !== null && lastSnap.kelembabanPct !== undefined ? ` / RH ${lastSnap.kelembabanPct}%` : ''}`
      : '';
  const visVal =
    triStateDisplay(wor.jarakPandang) !== '-'
      ? `Vis ${triStateDisplay(wor.jarakPandang)}`
      : lastSnap?.jarakPandangText
      ? `Vis ${lastSnap.jarakPandangText}`
      : '';
  const cuacaSuhuParts = [cuacaVal, suhuVal, visVal].filter(Boolean);
  const cuacaSuhu = cuacaSuhuParts.length > 0 ? cuacaSuhuParts.join(' / ') : '-';

  const personelPod =
    wor.personelBertugas && wor.personelBertugas.length > 0
      ? wor.personelBertugas.join(', ')
      : cleanVal(doc.pelapor?.nama);

  const vegetasiField =
    wor.kondisiVegetasiRumput && wor.kondisiVegetasiRumput.mode !== 'unfilled'
      ? wor.kondisiVegetasiRumput
      : wor.statusHabitatGenanganVegetasi;

  const coordText = triStateDisplay(wor.koordLatLong);
  const radText = triStateDisplay(wor.radiusAktif);
  const koordinatRadius = [
    coordText !== '-' ? `Koordinat: ${coordText}` : '',
    radText !== '-' ? `Radius: ${radText}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const nl = wor.nonLethal;
  const formatNl = (checked?: boolean, detail?: string) =>
    checked ? (detail?.trim() ? `Dilakukan (${detail.trim()})` : 'Dilakukan') : '-';

  const extraNonLethal: string[] = [];
  if (nl.klaksonSirene) extraNonLethal.push('Klakson / Sirene Kendaraan');
  if (nl.pyrotechnic) extraNonLethal.push('Pyrotechnic / Bird Scarer');
  if (nl.penangkapanRelokasi) extraNonLethal.push('Penangkapan & Relokasi');
  if (nl.lainnyaChecked) {
    extraNonLethal.push(`Lainnya${nl.lainnyaDetail?.trim() ? `: ${nl.lainnyaDetail.trim()}` : ''}`);
  }

  const sl = wor.selectiveLethal;
  const selectiveLethal =
    sl.status === 'dilakukan'
      ? `Dilakukan — Spesies: ${cleanVal(sl.spesies)}, Jumlah: ${sl.jumlah ?? '-'} ekor, Metode: ${cleanVal(sl.metode)}, Pelaksana/Izin: ${cleanVal(sl.izinPelaksana)}`
      : sl.status === 'tidak_dilakukan'
      ? 'Nihil / Tidak ada selective lethal control yang dilakukan'
      : '-';

  const statusLabel = options?.statusOverride || doc.status || 'Draft';

  return {
    documentNumber: doc.documentNumber || '-',
    waktuLaporan: formatWaktuLaporanDisplay(effectiveWaktuLaporan),
    tglCetak,
    statusLabel,
    needsDraftWatermark: statusLabel !== 'Tervalidasi',

    hariTanggal: formatHariTanggalIndo(wor.tanggalPatroli),
    waktuPatroli,
    pleton: cleanVal(wor.pleton || doc.pleton),
    durasiPatroli,
    dinasShift: wor.shiftDinas ? formatShiftDisplay(wor.shiftDinas) : '-',
    cuacaSuhu,
    petugasPod: personelPod,
    kendaraanUnit: triStateDisplay(wor.kendaraanUnit),
    situasiOperasional: triStateDisplay(wor.situasiOperasional),

    ruteAreaPatroli: triStateDisplay(wor.ruteAreaPatroli),
    fokusGrid: triStateDisplay(wor.fokusGrid),
    koordinatRadius,

    metrics,

    kondisiVegetasi: triStateDisplay(vegetasiField),
    kondisiDrainase: triStateDisplay(wor.kondisiDrainaseGenangan),
    potensiAttractant: triStateDisplay(wor.potensiAttractant),
    habitatManagement: triStateDisplay(wor.habitatManagement),
    areaPerhatianKhusus: triStateDisplay(wor.areaPerhatianKhusus),

    mobileDispersal: formatNl(nl.mobileDispersal, nl.mobileDispersalDetail),
    auditoryDeterrent: formatNl(nl.auditoryDeterrent, nl.auditoryDeterrentDetail),
    visualDeterrent: formatNl(nl.visualDeterrent, nl.visualDeterrentDetail),
    flywayMonitoring: formatNl(nl.flywayMonitoring, nl.flywayMonitoringDetail),
    extraNonLethal,
    selectiveLethal,

    kesimpulanShift: cleanVal(wor.kesimpulanNarasi),
    rencanaMitigasi: cleanVal(wor.tindakLanjutMitigasi),

    verifikatorNama: doc.verifikator?.nama?.trim() || '-',
    verifikatorNip: doc.verifikator?.nip?.trim() || '-',
    verifikatorJabatan: doc.verifikator?.jabatan?.trim() || 'Wildlife Hazard Department Head',
    pelaporNama: doc.pelapor?.nama?.trim() || '-',
    pelaporNip: doc.pelapor?.nip?.trim() || '-',
    pelaporJabatan: doc.pelapor?.jabatan?.trim() || 'Person on Duty (POD) Unit WHU',
  };
}

export function buildWorPdfViewModelFromHarian(
  record: KegiatanHarian,
  docNumber: string,
  options?: {
    officers?: PetugasWildlife[];
    currentUserProfile?: UserAccountProfile | null;
    printDateWib?: string;
  }
): WorPdfViewModel {
  const officers = options?.officers || [];
  const profile = options?.currentUserProfile || null;
  const metrics = computeUnifiedWorMetrics(record);

  const nowIso = new Date().toISOString();
  const printDate = options?.printDateWib || formatShortDateIndo(nowIso.slice(0, 10));

  const mulai = (record.waktu_mulai || record.waktu || '').trim();
  const selesai = (record.waktu_selesai || '').trim();
  const waktuPatroli =
    mulai && selesai
      ? `${mulai} – ${selesai} WIB`
      : mulai
      ? `${mulai} WIB`
      : '-';

  const autoDur = computePatrolDurationMinutes(mulai, selesai);
  const durMin =
    record.durasi_menit !== undefined && record.durasi_menit !== null
      ? record.durasi_menit
      : autoDur;
  const durasiPatroli = durMin !== null && durMin >= 0 ? `${durMin} menit` : '-';

  const cuacaPart = (record.cuaca || '').trim();
  const suhuPart = (record.suhu || '').trim();
  const cuacaSuhu =
    cuacaPart && suhuPart
      ? `${cuacaPart} / ${suhuPart}`
      : cuacaPart || suhuPart || '-';

  const coordText =
    typeof record.latitude === 'number' && typeof record.longitude === 'number'
      ? `${record.latitude.toFixed(6)}, ${record.longitude.toFixed(6)}`
      : '';
  const radText = (record.radius_aktif || '').trim();
  const koordinatRadius = [
    coordText ? `Koordinat: ${coordText}` : '',
    radText ? `Radius: ${radText}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const nl = record.non_lethal || {};
  const formatNl = (checked?: boolean, detail?: string) =>
    checked ? (detail?.trim() ? `Dilakukan (${detail.trim()})` : 'Dilakukan') : '-';

  const extraNonLethal: string[] = [];
  if (nl.klaksonSirene) extraNonLethal.push('Klakson / Sirene Kendaraan');
  if (nl.pyrotechnic) extraNonLethal.push('Pyrotechnic / Bird Scarer');
  if (nl.penangkapanRelokasi) extraNonLethal.push('Penangkapan & Relokasi');
  if (nl.lainnyaDetail?.trim()) extraNonLethal.push(`Lainnya: ${nl.lainnyaDetail.trim()}`);

  let selectiveLethal = '-';
  if (record.has_pelumpuhan && record.pelumpuhan_data) {
    selectiveLethal = `Dilakukan — Spesies: ${cleanVal(record.pelumpuhan_data.jenis_satwa)}, Jumlah: ${record.pelumpuhan_data.jumlah ?? '-'} ekor, Metode: ${cleanVal(record.pelumpuhan_data.metode)}`;
  } else if (record.selective_lethal?.status === 'dilakukan') {
    selectiveLethal = `Dilakukan — Spesies: ${cleanVal(record.selective_lethal.spesies)}, Jumlah: ${record.selective_lethal.jumlah ?? '-'} ekor, Metode: ${cleanVal(record.selective_lethal.metode)}, Pelaksana/Izin: ${cleanVal(record.selective_lethal.izinPelaksana)}`;
  } else if (record.selective_lethal?.status === 'tidak_dilakukan') {
    selectiveLethal = 'Nihil / Tidak ada selective lethal control yang dilakukan';
  }

  const isValidated = Boolean(record.verified_by_nama?.trim()) || record.status === 'Closed';
  const statusLabel = isValidated ? 'Tervalidasi' : 'Draft';

  const pelaporNama = (record.pic || record.created_by_nama || profile?.nama || '').trim() || '-';
  const pelaporNip = lookupOfficerNip(pelaporNama, officers, profile);
  const verifikatorNama = (record.verified_by_nama || '').trim() || '-';
  const verifikatorNip =
    (record.verified_by_nip || '').trim() ||
    (verifikatorNama !== '-' ? lookupOfficerNip(verifikatorNama, officers, profile) : '-');

  const waktuLaporan =
    record.tanggal && mulai
      ? `${formatShortDateIndo(record.tanggal)}, ${mulai.replace(':', '.')} WIB`
      : record.tanggal
      ? formatShortDateIndo(record.tanggal)
      : '-';

  return {
    documentNumber: docNumber || record.nomor || '-',
    waktuLaporan,
    tglCetak: printDate,
    statusLabel,
    needsDraftWatermark: statusLabel !== 'Tervalidasi',

    hariTanggal: formatHariTanggalIndo(record.tanggal),
    waktuPatroli,
    pleton: cleanVal(record.pleton || profile?.pleton),
    durasiPatroli,
    dinasShift: record.shift ? formatShiftDisplay(record.shift) : '-',
    cuacaSuhu,
    petugasPod: pelaporNama,
    kendaraanUnit: '-',
    situasiOperasional: cleanVal(record.situasi_operasional || record.temuan),

    ruteAreaPatroli: cleanVal(record.rute_area || record.zona),
    fokusGrid: cleanVal(record.fokus_grid || record.subarea_name || record.subarea_id),
    koordinatRadius,

    metrics,

    kondisiVegetasi: cleanVal(record.kondisi_vegetasi),
    kondisiDrainase: cleanVal(record.kondisi_drainase),
    potensiAttractant: cleanVal(record.potensi_attractant),
    habitatManagement: cleanVal(record.habitat_management),
    areaPerhatianKhusus: cleanVal(record.area_perhatian_khusus),

    mobileDispersal: formatNl(nl.mobileDispersal, nl.mobileDispersalDetail),
    auditoryDeterrent: formatNl(nl.auditoryDeterrent, nl.auditoryDeterrentDetail),
    visualDeterrent: formatNl(nl.visualDeterrent, nl.visualDeterrentDetail),
    flywayMonitoring: formatNl(nl.flywayMonitoring, nl.flywayMonitoringDetail),
    extraNonLethal,
    selectiveLethal,

    kesimpulanShift: cleanVal(record.kesimpulan_shift),
    rencanaMitigasi: cleanVal(record.rencana_mitigasi || record.tindak_lanjut),

    verifikatorNama,
    verifikatorNip,
    verifikatorJabatan: 'Wildlife Hazard Department Head',
    pelaporNama,
    pelaporNip,
    pelaporJabatan: 'Person on Duty (POD) Unit WHU',
  };
}

function renderSectionTitleHtml(title: string): string {
  return `
    <div style="background:#eff6ff;border-left:3.5px solid #0284c7;padding:3.5px 8px;margin:7px 0 4px 0;font-size:9.3px;font-weight:800;color:#0f172a;letter-spacing:0.02em;text-transform:uppercase;">
      ${escapeHtml(title)}
    </div>
  `;
}

function renderFooterBar(pageNum: number, totalPages: number): string {
  return `
    <div style="border-top:1px solid #cbd5e1;padding-top:4px;margin-top:auto;display:flex;justify-content:space-between;align-items:center;font-size:7.6px;color:#64748b;">
      <span>Dokumen Resmi Airside Safety - Wildlife Hazard Management Program (ICAO Annex 14 / Doc 9137)</span>
      <span style="font-weight:600;color:#334155;white-space:nowrap;">Halaman ${pageNum} dari ${totalPages}</span>
    </div>
  `;
}

function wrapFixedA4Page(
  bodyHtml: string,
  pageNum: number,
  totalPages: number,
  needsDraftWatermark: boolean
): string {
  const watermarkHtml = needsDraftWatermark
    ? `
      <div style="position:absolute;inset:0;pointer-events:none;display:flex;align-items:center;justify-content:center;overflow:hidden;z-index:20;">
        <div style="transform:rotate(-32deg);font-size:32px;font-weight:800;letter-spacing:0.1em;color:rgba(185,28,28,0.10);border:4px solid rgba(185,28,28,0.10);padding:8px 22px;border-radius:8px;white-space:nowrap;user-select:none;">
          DRAFT - BELUM TERVALIDASI
        </div>
      </div>
    `
    : '';

  const pageBreakStyle =
    pageNum < totalPages
      ? 'page-break-after:always;break-after:page;'
      : 'page-break-after:auto;break-after:auto;';

  return `
    <div class="whu-a4-page" style="position:relative;width:210mm;min-height:279mm;max-height:282mm;padding:7mm 9mm;margin:0 auto 10px auto;background:#ffffff;color:#0f172a;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;font-family:'Plus Jakarta Sans',ui-sans-serif,system-ui,-apple-system,sans-serif;border:1px solid #cbd5e1;overflow:hidden;${pageBreakStyle}">
      ${watermarkHtml}
      <div style="position:relative;z-index:10;flex:1;">
        ${bodyHtml}
      </div>
      <div style="position:relative;z-index:10;margin-top:5px;">
        ${renderFooterBar(pageNum, totalPages)}
      </div>
    </div>
  `;
}

/**
 * Renders the canonical 2-page A4 Portrait WOR PDF HTML matching the attached
 * WHU_PATROL_2026_12_0001_WOR layout with zero split table rows and live data binding.
 */
export function renderWorOfficial2PageHtml(
  vm: WorPdfViewModel,
  logoUrl = '/assets/aistudio/Logo_WHMS_dengan_Siluet_Satwa_liar-dikompresi_98931e87.jpg'
): string {
  const m = vm.metrics;
  const totalFindingsCount = m.zonesWithFindings.reduce((acc, z) => acc + z.findings.length, 0);
  // Keep Page 1 compact so no table row or section splits across Page 1 and Page 2.
  const placeSection4OnPage2 = totalFindingsCount > 5 || m.recapSpecies.length > 5;

  const page1Header = `
    <div style="margin-bottom:5px;">
      <table style="width:100%;border-collapse:collapse;border-bottom:2px solid #0284c7;">
        <tr>
          <td style="width:136px;vertical-align:middle;padding-bottom:4px;">
            <div style="font-size:10.5px;font-weight:800;color:#0f172a;line-height:1.15;">Soekarno-Hatta</div>
            <div style="font-size:10px;font-weight:800;color:#0f172a;line-height:1.15;">International Airport</div>
            <div style="font-size:7px;color:#64748b;margin-top:1px;">by <span style="color:#0ea5e9;font-weight:700;">in</span><span style="color:#d97706;font-weight:700;">journey</span> Airports</div>
          </td>
          <td style="vertical-align:middle;text-align:center;padding-bottom:4px;">
            <div style="font-size:11.5px;font-weight:800;color:#1e3a8a;letter-spacing:0.02em;">PT ANGKASA PURA INDONESIA</div>
            <div style="font-size:8.3px;font-weight:800;color:#0f172a;margin-top:1px;">AIRPORT OPERATION, SAFETY &amp; ARFF DIVISION</div>
            <div style="font-size:8px;font-weight:800;color:#b45309;margin-top:1px;">WILDLIFE HAZARD MANAGEMENT UNIT (WHU)</div>
            <div style="font-size:7.1px;color:#475569;margin-top:1px;">STANDAR OPERASIONAL: ICAO ANNEX 14 &amp; DOC 9137 PART 3 | KP 434 DIRJEN HUBUD</div>
          </td>
          <td style="width:64px;vertical-align:middle;text-align:right;padding-bottom:4px;">
            <img src="${escapeHtml(logoUrl)}" alt="Logo WHU CGK" style="width:48px;height:48px;object-fit:contain;border-radius:9999px;border:1.5px solid #cbd5e1;" />
          </td>
        </tr>
      </table>

      <div style="margin-top:5px;padding:4.5px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:4px;">
        <div style="font-size:10.5px;font-weight:800;color:#0369a1;text-align:center;letter-spacing:0.03em;">
          WOR — WILDLIFE OBSERVATION REPORT
        </div>
      </div>

      <div style="margin-top:3.5px;padding-bottom:3.5px;border-bottom:1px solid #cbd5e1;text-align:center;font-size:7.7px;color:#334155;">
        No. Dokumen: <strong>${escapeHtml(vm.documentNumber)}</strong>
        <span style="margin:0 4px;color:#94a3b8;">|</span>
        Waktu Laporan: <strong>${escapeHtml(vm.waktuLaporan)}</strong>
        <span style="margin:0 4px;color:#94a3b8;">|</span>
        Tgl Cetak: <strong>${escapeHtml(vm.tglCetak)}</strong>
        <span style="margin:0 4px;color:#94a3b8;">|</span>
        Status: <strong style="color:${vm.statusLabel === 'Tervalidasi' ? '#15803d' : '#b45309'};">${escapeHtml(vm.statusLabel)}</strong>
      </div>
    </div>
  `;

  const page2Header = `
    <div style="border-bottom:1.5px solid #cbd5e1;padding-bottom:4px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;font-size:8px;color:#64748b;">
      <div>
        <span style="font-weight:700;color:#334155;">PT ANGKASA PURA INDONESIA</span>
        <span style="margin:0 5px;">|</span>
        <span style="font-weight:700;color:#0369a1;">WOR — WILDLIFE OBSERVATION REPORT</span>
      </div>
      <div style="font-weight:600;color:#334155;">
        No. ${escapeHtml(vm.documentNumber)} (Hal. 2)
      </div>
    </div>
  `;

  const section1Html = `
    <div style="break-inside:avoid;page-break-inside:avoid;">
      ${renderSectionTitleHtml('I. DATA KEGIATAN & OPERASIONAL')}
      <table style="width:100%;border-collapse:collapse;font-size:8px;border:1px solid #cbd5e1;">
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;width:18%;background:#f8fafc;font-weight:700;">Hari / Tanggal</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;width:32%;">${escapeHtml(vm.hariTanggal)}</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;width:18%;background:#f8fafc;font-weight:700;">Waktu Patroli</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;width:32%;">${escapeHtml(vm.waktuPatroli)}</td>
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Pleton</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.pleton)}</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Durasi Patroli</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.durasiPatroli)}</td>
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Dinas Shift</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.dinasShift)}</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Cuaca / Suhu</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.cuacaSuhu)}</td>
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Petugas POD</td>
          <td ${vm.kendaraanUnit !== '-' ? '' : 'colspan="3"'} style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.petugasPod)}</td>
          ${
            vm.kendaraanUnit !== '-'
              ? `<td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Kendaraan / Unit</td><td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.kendaraanUnit)}</td>`
              : ''
          }
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Situasi Operasional</td>
          <td colspan="3" style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.situasiOperasional)}</td>
        </tr>
      </table>
    </div>
  `;

  const section2Html = `
    <div style="break-inside:avoid;page-break-inside:avoid;">
      ${renderSectionTitleHtml('II. RUTE PATROLI & PEMERIKSAAN GEOSPASIAL')}
      <table style="width:100%;border-collapse:collapse;font-size:8px;border:1px solid #cbd5e1;">
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;width:24%;background:#f8fafc;font-weight:700;">Rute Area Patroli</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.ruteAreaPatroli)}</td>
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Fokus Grid</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.fokusGrid)}</td>
        </tr>
        ${
          vm.koordinatRadius
            ? `<tr style="break-inside:avoid;page-break-inside:avoid;"><td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Koordinat &amp; Radius Aktif</td><td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.koordinatRadius)}</td></tr>`
            : ''
        }
      </table>
    </div>
  `;

  const zoneTableRowsHtml = m.zones
    .map(
      (z) => `
      <tr style="break-inside:avoid;page-break-inside:avoid;">
        <td style="padding:3px 5px;border:1px solid #cbd5e1;font-weight:800;width:6%;text-align:center;">${escapeHtml(z.zoneCode)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:34%;">${escapeHtml(z.areaZona)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:23%;font-weight:${z.statusPengamatan === 'Ada temuan' ? '700' : '500'};color:${z.statusPengamatan === 'Ada temuan' ? '#0369a1' : z.statusPengamatan === 'Nihil satwa' ? '#15803d' : '#334155'};">${escapeHtml(z.statusPengamatan)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:16%;font-variant-numeric:tabular-nums;">${escapeHtml(z.upayaLabel)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:9%;text-align:center;font-variant-numeric:tabular-nums;">${z.speciesCount}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:12%;text-align:right;font-weight:700;font-variant-numeric:tabular-nums;">${z.subtotalEkor} ekor</td>
      </tr>
    `
    )
    .join('');

  const zoneFindingsHtml =
    m.zonesWithFindings.length > 0
      ? `
      <div style="margin-top:4px;padding:4px 7px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:3px;font-size:7.6px;break-inside:avoid;page-break-inside:avoid;">
        <div style="font-weight:800;color:#0f172a;margin-bottom:2px;">Rincian Temuan Satwa per Zona:</div>
        ${m.zonesWithFindings
          .map(
            (z) => `
          <div style="margin-bottom:2px;line-height:1.35;">
            <strong style="color:#0369a1;">${escapeHtml(z.zoneCode)} (${escapeHtml(z.areaZona)}):</strong>
            ${z.findings
              .map(
                (f) =>
                  `${escapeHtml(f.spesies)} (${f.jumlah} ekor` +
                  `${f.perilaku ? `, aktivitas: ${escapeHtml(f.perilaku)}` : ''}` +
                  `${f.subAreaTitik ? `, lokasi: ${escapeHtml(f.subAreaTitik)}` : ''}` +
                  `)`
              )
              .join('; ')}
          </div>
        `
          )
          .join('')}
      </div>
    `
      : '';

  const recapRowsHtml =
    m.recapSpecies.length > 0
      ? m.recapSpecies
          .map(
            (r) => `
          <tr style="break-inside:avoid;page-break-inside:avoid;">
            <td style="padding:3px 5px;border:1px solid #cbd5e1;text-align:center;width:7%;">${r.no}</td>
            <td style="padding:3px 6px;border:1px solid #cbd5e1;font-weight:600;width:43%;">${escapeHtml(r.spesies)}</td>
            <td style="padding:3px 6px;border:1px solid #cbd5e1;text-align:center;font-weight:700;width:16%;font-variant-numeric:tabular-nums;">${r.totalEkor} ekor</td>
            <td style="padding:3px 6px;border:1px solid #cbd5e1;width:34%;">${escapeHtml(r.sebaranZona)}</td>
          </tr>
        `
          )
          .join('')
      : `
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 5px;border:1px solid #cbd5e1;text-align:center;width:7%;">-</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;width:43%;">Nihil temuan satwa di seluruh zona</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;text-align:center;font-weight:700;width:16%;">0 ekor</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;width:34%;">-</td>
        </tr>
      `;

  const section3Html = `
    <div>
      ${renderSectionTitleHtml('III. HASIL OBSERVASI TEMUAN SATWA LIAR')}
      <table style="width:100%;border-collapse:collapse;font-size:7.8px;border:1px solid #cbd5e1;break-inside:avoid;page-break-inside:avoid;">
        <thead>
          <tr style="background:#0f172a;color:#ffffff;">
            <th style="padding:3.5px 5px;border:1px solid #334155;text-align:center;">Zona</th>
            <th style="padding:3.5px 6px;border:1px solid #334155;text-align:left;">Area Zona</th>
            <th style="padding:3.5px 6px;border:1px solid #334155;text-align:left;">Status Pengamatan</th>
            <th style="padding:3.5px 6px;border:1px solid #334155;text-align:left;">Upaya (Durasi/Titik)</th>
            <th style="padding:3.5px 6px;border:1px solid #334155;text-align:center;">Spesies</th>
            <th style="padding:3.5px 6px;border:1px solid #334155;text-align:right;">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          ${zoneTableRowsHtml}
        </tbody>
      </table>

      ${zoneFindingsHtml}

      <table style="width:100%;border-collapse:collapse;font-size:7.8px;border:1px solid #cbd5e1;margin-top:5px;break-inside:avoid;page-break-inside:avoid;">
        <thead>
          <tr style="background:#0f172a;color:#ffffff;">
            <th style="padding:3.5px 5px;border:1px solid #334155;text-align:center;">No</th>
            <th style="padding:3.5px 6px;border:1px solid #334155;text-align:left;">Rekap Spesies Lintas Zona</th>
            <th style="padding:3.5px 6px;border:1px solid #334155;text-align:center;">Total</th>
            <th style="padding:3.5px 6px;border:1px solid #334155;text-align:left;">Sebaran Zona</th>
          </tr>
        </thead>
        <tbody>
          ${recapRowsHtml}
        </tbody>
      </table>

      <div style="margin-top:4px;font-size:8.4px;font-weight:800;color:#0284c7;">
        ${escapeHtml(m.closingLineText)}
      </div>
    </div>
  `;

  const section4Html = `
    <div style="break-inside:avoid;page-break-inside:avoid;">
      ${renderSectionTitleHtml('IV. MONITORING HABITAT DAN VEGETASI')}
      <table style="width:100%;border-collapse:collapse;font-size:8px;border:1px solid #cbd5e1;">
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;width:26%;background:#f8fafc;font-weight:700;">Kondisi Vegetasi / Rumput</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.kondisiVegetasi)}</td>
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Kondisi Drainase / Genangan</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.kondisiDrainase)}</td>
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Potensi Wildlife Attractant</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.potensiAttractant)}</td>
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Habitat Management</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.habitatManagement)}</td>
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">Area Perhatian Khusus</td>
          <td style="padding:3px 6px;border:1px solid #cbd5e1;">${escapeHtml(vm.areaPerhatianKhusus)}</td>
        </tr>
      </table>
    </div>
  `;

  const section5Html = `
    <div style="break-inside:avoid;page-break-inside:avoid;">
      ${renderSectionTitleHtml('V. TINDAKAN PENGENDALIAN SATWA')}
      <table style="width:100%;border-collapse:collapse;font-size:8px;border:1px solid #cbd5e1;">
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:4px 7px;border:1px solid #cbd5e1;width:26%;background:#f8fafc;font-weight:700;vertical-align:top;">5.1 Non-Lethal Control</td>
          <td style="padding:4px 7px;border:1px solid #cbd5e1;line-height:1.4;">
            <div>Mobile Dispersal: <strong>${escapeHtml(vm.mobileDispersal)}</strong></div>
            <div>Auditory Deterrent: <strong>${escapeHtml(vm.auditoryDeterrent)}</strong></div>
            <div>Visual Deterrent: <strong>${escapeHtml(vm.visualDeterrent)}</strong></div>
            <div>Flyway Monitoring: <strong>${escapeHtml(vm.flywayMonitoring)}</strong></div>
            ${
              vm.extraNonLethal.length > 0
                ? `<div style="margin-top:2px;color:#334155;">Tindakan Tambahan: ${escapeHtml(vm.extraNonLethal.join('; '))}</div>`
                : ''
            }
          </td>
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:4px 7px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;vertical-align:top;">5.2 Selective Lethal</td>
          <td style="padding:4px 7px;border:1px solid #cbd5e1;">${escapeHtml(vm.selectiveLethal)}</td>
        </tr>
      </table>
    </div>
  `;

  const section6Html = `
    <div style="break-inside:avoid;page-break-inside:avoid;">
      ${renderSectionTitleHtml('VI. KESIMPULAN & REKOMENDASI MITIGASI')}
      <table style="width:100%;border-collapse:collapse;font-size:8px;border:1px solid #cbd5e1;">
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:4px 7px;border:1px solid #cbd5e1;width:26%;background:#f8fafc;font-weight:700;vertical-align:top;">Kesimpulan Shift</td>
          <td style="padding:4px 7px;border:1px solid #cbd5e1;white-space:pre-wrap;">${escapeHtml(vm.kesimpulanShift)}</td>
        </tr>
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:4px 7px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;vertical-align:top;">Rencana Mitigasi</td>
          <td style="padding:4px 7px;border:1px solid #cbd5e1;white-space:pre-wrap;">${escapeHtml(vm.rencanaMitigasi)}</td>
        </tr>
      </table>
    </div>
  `;

  const signaturesHtml = `
    <div style="break-inside:avoid;page-break-inside:avoid;margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:12px;">
      <div style="border:1px solid #cbd5e1;border-radius:6px;padding:9px 11px;background:#ffffff;">
        <div style="font-size:8px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:0.03em;">
          DIVERIFIKASI OLEH:
        </div>
        <div style="font-size:8px;color:#334155;margin-top:2px;">
          ${escapeHtml(vm.verifikatorJabatan)}
        </div>
        <div style="height:34px;"></div>
        <div style="font-size:9px;font-weight:800;color:#0f172a;">
          ( ${escapeHtml(vm.verifikatorNama !== '-' ? vm.verifikatorNama.toUpperCase() : '-')} )
        </div>
        <div style="font-size:8px;color:#475569;margin-top:2px;">
          NIP: ${escapeHtml(vm.verifikatorNip)}
        </div>
      </div>

      <div style="border:1px solid #cbd5e1;border-radius:6px;padding:9px 11px;background:#ffffff;">
        <div style="font-size:8px;font-weight:800;color:#0284c7;text-transform:uppercase;letter-spacing:0.03em;">
          PELAPOR / PETUGAS DINAS:
        </div>
        <div style="font-size:8px;color:#334155;margin-top:2px;">
          ${escapeHtml(vm.pelaporJabatan)}
        </div>
        <div style="height:34px;"></div>
        <div style="font-size:9px;font-weight:800;color:#0f172a;">
          ( ${escapeHtml(vm.pelaporNama)} )
        </div>
        <div style="font-size:8px;color:#475569;margin-top:2px;">
          NIP: ${escapeHtml(vm.pelaporNip)}
        </div>
      </div>
    </div>
  `;

  const page1Body = placeSection4OnPage2
    ? `${page1Header}${section1Html}${section2Html}${section3Html}`
    : `${page1Header}${section1Html}${section2Html}${section3Html}${section4Html}`;

  const page2Body = placeSection4OnPage2
    ? `${page2Header}${section4Html}${section5Html}${section6Html}${signaturesHtml}`
    : `${page2Header}${section5Html}${section6Html}${signaturesHtml}`;

  return (
    wrapFixedA4Page(page1Body, 1, 2, vm.needsDraftWatermark) +
    wrapFixedA4Page(page2Body, 2, 2, vm.needsDraftWatermark)
  );
}

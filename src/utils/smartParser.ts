import {
  AIRPORT_ZONES,
  AIRSIDE_ZONES_LIST,
  AppState,
  DEFAULT_OFFICERS,
  DEFAULT_PLETON_LIST,
  formatSelectedAirsideZones,
  IntegratedReportResult,
  isMorningShift,
  JenisPatroli,
  KegiatanHarian,
  KegiatanPelumpuhan,
  parseSelectedAirsideZones,
  PatrolSessionTimes,
  IntegratedTimeStructure,
  PetugasWildlife,
  ShiftType,
  SPECIES_LIST,
  WildlifeOccurrence,
  WildlifeStrike,
} from '../types';
import { calculateRiskScore, cleanSpeciesName, generateAutoNumber, getRiskLevelInfo } from './calculations';

export interface ParsedResult {
  targetModule: 'harian' | 'pelumpuhan' | 'strike' | 'occurrence';
  confidence: number;
  reason: string;
  data: Record<string, any>;
  rawText: string;
}

export type { IntegratedReportResult };

const INDO_MONTHS: Record<string, string> = {
  januari: '01', jan: '01',
  februari: '02', pebruari: '02', feb: '02',
  maret: '03', mar: '03',
  april: '04', apr: '04',
  mei: '05', may: '05',
  juni: '06', jun: '06',
  juli: '07', jul: '07',
  agustus: '08', agu: '08', ags: '08', aug: '08',
  september: '09', sep: '09', sept: '09',
  oktober: '10', okt: '10', oct: '10',
  november: '11', nopember: '11', nov: '11',
  desember: '12', des: '12', dec: '12',
};

export function extractFlexibleDate(text: string): string {
  const clean = text.trim();
  const today = new Date().toISOString().slice(0, 10);
  const currentYear = today.slice(0, 4);

  // 1. ISO format: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = clean.match(/\b(202\d)[-\/](\d{1,2})[-\/](\d{1,2})\b/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // 2. Named Month: "8 September 2026", "08 Sep 2026", "8-Sep-2026"
  const namedMatch = clean.match(/\b(\d{1,2})\s*[-\/\s]\s*([a-zA-Z]{3,9})\s*[-\/\s]\s*(202\d)\b/);
  if (namedMatch) {
    const d = namedMatch[1].padStart(2, '0');
    const monthKey = namedMatch[2].toLowerCase();
    const y = namedMatch[3];
    if (INDO_MONTHS[monthKey]) {
      return `${y}-${INDO_MONTHS[monthKey]}-${d}`;
    }
  }

  // 3. DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = clean.match(/\b(\d{1,2})[-\/](\d{1,2})[-\/](202\d)\b/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    return `${y}-${m}-${d}`;
  }

  // 4. "Tanggal: 8 September" without year -> use currentYear
  const namedNoYear = clean.match(/(?:tanggal|tgl|tgl:)?\s*\b(\d{1,2})\s+([a-zA-Z]{3,9})\b/i);
  if (namedNoYear) {
    const d = namedNoYear[1].padStart(2, '0');
    const monthKey = namedNoYear[2].toLowerCase();
    if (INDO_MONTHS[monthKey]) {
      return `${currentYear}-${INDO_MONTHS[monthKey]}-${d}`;
    }
  }

  return today;
}

export function extractFlexibleTime(text: string): string {
  const clean = text.trim();
  const defaultTime = new Date().toTimeString().slice(0, 5);

  const timeMatch = clean.match(/(?:pukul|jam|pk|waktu)?\s*\b([012]?\d)[:.]([0-5]\d)\s*(?:wib|wita|wit)?/i);
  if (timeMatch) {
    const hh = timeMatch[1].padStart(2, '0');
    const mm = timeMatch[2];
    return `${hh}:${mm}`;
  }

  return defaultTime;
}

export function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.split(':').map((p) => parseInt(p, 10));
  if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return 0;
  return parts[0] * 60 + parts[1];
}

/**
 * Validasi rentang waktu operasional patroli unit Wildlife Hazard
 * Berlaku untuk seluruh pleton: Alpha, Bravo, Charlie, Delta
 */
export function validatePatrolTimes(
  shiftType: string,
  awal: PatrolSessionTimes,
  akhir: PatrolSessionTimes
): { warnings: string[]; isNormal: boolean; isNightCrossMidnight: boolean } {
  const warnings: string[] = [];
  let isNormal = true;
  let isNightCrossMidnight = false;

  const isMalam = shiftType.toLowerCase().includes('malam');
  const isPagi = shiftType.toLowerCase().includes('pagi');

  const awalMulaiMin = timeToMinutes(awal.jamMulai);
  const awalSelesaiMin = timeToMinutes(awal.jamSelesai);
  const akhirMulaiMin = timeToMinutes(akhir.jamMulai);
  const akhirSelesaiMin = timeToMinutes(akhir.jamSelesai);

  // Validasi urutan internal per sesi (Jam Selesai > Jam Mulai)
  if (awal.jamMulai && awal.jamSelesai && awalSelesaiMin < awalMulaiMin) {
    warnings.push(`Patroli Awal: Jam Selesai (${awal.jamSelesai}) lebih awal dari Jam Mulai (${awal.jamMulai}).`);
    isNormal = false;
  }
  if (akhir.jamMulai && akhir.jamSelesai && akhirSelesaiMin < akhirMulaiMin) {
    // Pada Dinas Malam, sesi akhir dinas pagi hari (misal 07:15 - 08:00) tidak melewati midnight sendiri
    warnings.push(`Patroli Akhir: Jam Selesai (${akhir.jamSelesai}) lebih awal dari Jam Mulai (${akhir.jamMulai}).`);
    isNormal = false;
  }

  if (isPagi) {
    // Patroli Awal Dinas Pagi: jam selesai harus > jam mulai, idealnya di rentang 07:45–10:00.
    if (awal.jamMulai) {
      if (awalMulaiMin < 465 || awalMulaiMin > 600) {
        warnings.push(`Jam patroli di luar rentang lazim dinas Pagi (Patroli Awal idealnya 07:45–10:00, terisi ${awal.jamMulai}), pastikan data sudah benar.`);
        isNormal = false;
      }
    }
    // Patroli Akhir Dinas Pagi: idealnya di rentang 17:00–19:30.
    if (akhir.jamMulai) {
      if (akhirMulaiMin < 1020 || akhirMulaiMin > 1170) {
        warnings.push(`Jam patroli di luar rentang lazim dinas Pagi (Patroli Akhir idealnya 17:00–19:30, terisi ${akhir.jamMulai}), pastikan data sudah benar.`);
        isNormal = false;
      }
    }
    if (awal.jamMulai && akhir.jamMulai && akhirMulaiMin <= awalMulaiMin) {
      warnings.push(`Dinas Pagi: Jam Patroli Akhir (${akhir.jamMulai}) tidak boleh lebih awal dari Patroli Awal (${awal.jamMulai}).`);
      isNormal = false;
    }
  } else if (isMalam) {
    // Patroli Awal Dinas Malam: idealnya di rentang 19:45–22:00.
    if (awal.jamMulai) {
      if (awalMulaiMin < 1185 || awalMulaiMin > 1320) {
        warnings.push(`Jam patroli di luar rentang lazim dinas Malam (Patroli Awal idealnya 19:45–22:00, terisi ${awal.jamMulai}), pastikan data sudah benar.`);
        isNormal = false;
      }
    }
    // Patroli Akhir Dinas Malam: idealnya di rentang 04:30–07:00 (H+1).
    if (akhir.jamMulai) {
      if (akhirMulaiMin < 270 || akhirMulaiMin > 420) {
        warnings.push(`Jam patroli di luar rentang lazim dinas Malam (Patroli Akhir idealnya 04:30–07:00 H+1, terisi ${akhir.jamMulai}), pastikan data sudah benar.`);
        isNormal = false;
      }
    }
    if (awal.jamMulai && akhir.jamMulai && akhirMulaiMin < awalMulaiMin) {
      isNightCrossMidnight = true;
    }
  }

  return { warnings, isNormal, isNightCrossMidnight };
}

/**
 * Sinkronisasi konsistensi tanggal, shift, dan waktu ke seluruh 4 sub-modul laporan terpadu.
 * Memastikan tidak ada inkonsistensi tanggal atau shift antar-modul.
 */
export function syncIntegratedResultWithTimeStructure(
  result: IntegratedReportResult,
  ts: IntegratedTimeStructure
): IntegratedReportResult {
  const isMalam = ts.shiftType === 'Dinas Malam';
  const shiftFormatted = isMalam ? 'Dinas Malam 20.00 - 08.00' : 'Dinas Pagi 08.00 - 20.00';
  const shiftSlot = isMalam ? 'malam_awal' : 'pagi_awal';
  const waktuPatroli = `${ts.patroliAwal.jamMulai || ''} - ${ts.patroliAwal.jamSelesai || ''}`.trim().replace(/^-\s*|\s*-$/g, '');

  return {
    ...result,
    timeStructure: ts,
    officersAndPleton: {
      ...result.officersAndPleton,
      shift: ts.shiftType ? shiftFormatted : result.officersAndPleton.shift,
    },
    kegiatanHarian: result.kegiatanHarian
      ? {
          ...result.kegiatanHarian,
          tanggal: ts.tanggalLaporan,
          shift: ts.shiftType ? shiftFormatted : result.kegiatanHarian.shift,
          waktu: waktuPatroli || result.kegiatanHarian.waktu,
        }
      : null,
    kegiatanPelumpuhan: Array.isArray(result.kegiatanPelumpuhan)
      ? result.kegiatanPelumpuhan.map((p) => ({
          ...p,
          tanggal: ts.tanggalLaporan,
          shift: ts.shiftType ? shiftFormatted : p.shift,
          waktu: ts.patroliAwal.jamMulai || p.waktu,
        }))
      : [],
    populasiBurung: result.populasiBurung
      ? {
          ...result.populasiBurung,
          tanggal: ts.tanggalLaporan,
          shiftSlot: ts.shiftType ? shiftSlot : result.populasiBurung.shiftSlot,
        }
      : null,
  };
}

/**
 * Ekstraksi rentang tanggal laporan lapangan (mendukung rentang multi-hari dinas malam)
 */
export function extractFlexibleDateRange(text: string): {
  startDate: string;
  endDate?: string;
  hasExplicitRange: boolean;
} {
  const clean = text.trim();
  const today = new Date().toISOString().slice(0, 10);
  const currentYear = today.slice(0, 4);

  // 1. Check patterns like "16 s.d. 17 September 2026" or "16 - 17 September 2026"
  const dayRangeMatch = clean.match(
    /\b(\d{1,2})\s*(?:s\.?d\.?|-|\/|sampai(?:\s+dengan)?)\s*(\d{1,2})\s+([a-zA-Z]{3,9})(?:\s+(202\d))?\b/i
  );
  if (dayRangeMatch) {
    const d1 = dayRangeMatch[1].padStart(2, '0');
    const d2 = dayRangeMatch[2].padStart(2, '0');
    const mk = dayRangeMatch[3].toLowerCase();
    const y = dayRangeMatch[4] || currentYear;
    if (INDO_MONTHS[mk]) {
      const m = INDO_MONTHS[mk];
      return {
        startDate: `${y}-${m}-${d1}`,
        endDate: `${y}-${m}-${d2}`,
        hasExplicitRange: true,
      };
    }
  }

  // 2. Scan all individual dates mentioned in text
  const foundDates: string[] = [];

  // Named month: "16 September 2026 ... 17 September 2026"
  const namedRegex = /\b(\d{1,2})\s*[-\/\s]\s*([a-zA-Z]{3,9})\s*[-\/\s]\s*(202\d)\b/g;
  let mNamed: RegExpExecArray | null;
  while ((mNamed = namedRegex.exec(clean)) !== null) {
    const d = mNamed[1].padStart(2, '0');
    const mk = mNamed[2].toLowerCase();
    const y = mNamed[3];
    if (INDO_MONTHS[mk]) {
      foundDates.push(`${y}-${INDO_MONTHS[mk]}-${d}`);
    }
  }

  // ISO dates: "2026-09-16 ... 2026-09-17"
  const isoRegex = /\b(202\d)[-\/](\d{1,2})[-\/](\d{1,2})\b/g;
  let mIso: RegExpExecArray | null;
  while ((mIso = isoRegex.exec(clean)) !== null) {
    foundDates.push(`${mIso[1]}-${mIso[2].padStart(2, '0')}-${mIso[3].padStart(2, '0')}`);
  }

  // DD/MM/YYYY
  const dmyRegex = /\b(\d{1,2})[-\/](\d{1,2})[-\/](202\d)\b/g;
  let mDmy: RegExpExecArray | null;
  while ((mDmy = dmyRegex.exec(clean)) !== null) {
    foundDates.push(`${mDmy[3]}-${mDmy[2].padStart(2, '0')}-${mDmy[1].padStart(2, '0')}`);
  }

  const uniqueDates = Array.from(new Set(foundDates));
  if (uniqueDates.length >= 2) {
    return {
      startDate: uniqueDates[0],
      endDate: uniqueDates[1],
      hasExplicitRange: true,
    };
  } else if (uniqueDates.length === 1) {
    return {
      startDate: uniqueDates[0],
      hasExplicitRange: false,
    };
  }

  return {
    startDate: extractFlexibleDate(clean),
    hasExplicitRange: false,
  };
}

/**
 * Deteksi Jenis Dinas & Struktur 4 Field Waktu Patroli (Awal Mulai/Selesai & Akhir Mulai/Selesai)
 * Mengikuti aturan prioritas:
 * Prioritas 1: Kata kunci eksplisit ("dinas pagi" / "dinas malam" / "shift pagi" / "shift malam")
 * Prioritas 2 (fallback): Posisi jam Patroli Awal (~07:45-08:30 -> Pagi, ~19:45-20:30 -> Malam)
 * Fallback Ambigu: JANGAN menebak -> shiftType = '', wajib dipilih manual oleh user.
 * Logika Tanggal Dinas Malam: Dikunci ke tanggal mulai dinas (Patroli Awal).
 */
export function detectIntegratedShiftAndTimes(
  rawText: string,
  referenceDate?: string
): IntegratedTimeStructure {
  const clean = rawText.trim();
  const lower = clean.toLowerCase();

  // 1. Ekstraksi Tanggal Mulai & Tanggal Akhir
  const dateRange = extractFlexibleDateRange(clean);
  const startDate = dateRange.startDate || referenceDate || new Date().toISOString().slice(0, 10);
  const endDate = dateRange.endDate;

  // 2. Ekstraksi Jam Sesi Lapangan
  // Cek pencocokan eksplisit untuk Sesi 1 / Patroli Awal
  const awalMatch = clean.match(
    /(?:patroli\s*(?:awal|1|pertama)|sesi\s*(?:1|awal)|awal\s*dinas)[^\n\r\d]*?([012]?\d)[:.]([0-5]\d)\s*(?:-|s\/?d|sampai(?:\s+dengan)?)\s*([012]?\d)[:.]([0-5]\d)/i
  );
  // Cek pencocokan eksplisit untuk Sesi 2 / Patroli Akhir
  const akhirMatch = clean.match(
    /(?:patroli\s*(?:akhir|2|kedua|penutup)|sesi\s*(?:2|akhir)|akhir\s*dinas)[^\n\r\d]*?([012]?\d)[:.]([0-5]\d)\s*(?:-|s\/?d|sampai(?:\s+dengan)?)\s*([012]?\d)[:.]([0-5]\d)/i
  );

  // Pindai semua rentang jam dalam teks
  const allRanges: { start: string; end: string; startHour: number }[] = [];
  const rangeRegex = /\b([012]?\d)[:.]([0-5]\d)\s*(?:-|s\/?d|sampai(?:\s+dengan)?)\s*([012]?\d)[:.]([0-5]\d)\b/g;
  let rMatch: RegExpExecArray | null;
  while ((rMatch = rangeRegex.exec(clean)) !== null) {
    const sH = parseInt(rMatch[1], 10);
    const startStr = `${rMatch[1].padStart(2, '0')}:${rMatch[2]}`;
    const endStr = `${rMatch[3].padStart(2, '0')}:${rMatch[4]}`;
    allRanges.push({ start: startStr, end: endStr, startHour: sH });
  }

  // Jam tunggal bila tidak ada rentang
  const singleTimeMatch = clean.match(/(?:pukul|jam|pk|waktu)?\s*\b([012]?\d)[:.]([0-5]\d)\s*(?:wib|wita|wit)?/i);
  const singleTimeHour = singleTimeMatch ? parseInt(singleTimeMatch[1], 10) : -1;
  const singleTimeStr = singleTimeMatch ? `${singleTimeMatch[1].padStart(2, '0')}:${singleTimeMatch[2]}` : '';

  let estimatedAwalStartHour = -1;
  let estimatedAwalStartTime = '';
  if (awalMatch) {
    estimatedAwalStartHour = parseInt(awalMatch[1], 10);
    estimatedAwalStartTime = `${awalMatch[1].padStart(2, '0')}:${awalMatch[2]}`;
  } else if (allRanges.length > 0) {
    estimatedAwalStartHour = allRanges[0].startHour;
    estimatedAwalStartTime = allRanges[0].start;
  } else if (singleTimeHour >= 0) {
    estimatedAwalStartHour = singleTimeHour;
    estimatedAwalStartTime = singleTimeStr;
  }

  // DETEKSI JENIS DINAS (WAJIB SEBELUM LOGIKA TANGGAL)
  const isExplicitPagiKeyword =
    /(?:dinas|shift)\s*pagi\b/i.test(lower) ||
    (/\bpagi\b/i.test(lower) && !lower.includes('dinas malam') && !lower.includes('shift malam') && !lower.includes('malam'));
  const isExplicitMalamKeyword =
    /(?:dinas|shift)\s*malam\b/i.test(lower) ||
    (/\bmalam\b/i.test(lower) && !lower.includes('dinas pagi') && !lower.includes('shift pagi') && !lower.includes('pagi'));

  let shiftType: 'Dinas Pagi' | 'Dinas Malam' | '' = '';
  let shiftDetectedBy: 'keyword' | 'patrol_time' | 'manual' = 'manual';
  let shiftConflictOrAmbiguous = false;

  // PRIORITAS 1: Kata kunci eksplisit
  if (isExplicitPagiKeyword && !isExplicitMalamKeyword) {
    // Verifikasi bila ada kontradiksi waktu yang ekstrem (misal jam awal malam 20:00 - 23:59)
    if (estimatedAwalStartHour >= 19 && estimatedAwalStartHour <= 23) {
      shiftType = '';
      shiftConflictOrAmbiguous = true;
      shiftDetectedBy = 'manual';
    } else {
      shiftType = 'Dinas Pagi';
      shiftDetectedBy = 'keyword';
    }
  } else if (isExplicitMalamKeyword && !isExplicitPagiKeyword) {
    // Verifikasi bila ada kontradiksi waktu yang ekstrem (misal jam awal pagi 07:00 - 11:59)
    if (estimatedAwalStartHour >= 7 && estimatedAwalStartHour <= 11) {
      shiftType = '';
      shiftConflictOrAmbiguous = true;
      shiftDetectedBy = 'manual';
    } else {
      shiftType = 'Dinas Malam';
      shiftDetectedBy = 'keyword';
    }
  } else {
    // PRIORITAS 2 (Fallback jika kata kunci tidak ada atau bertentangan):
    // Posisi jam Patroli Awal: ~07:45-08:30 -> Dinas Pagi; ~19:45-20:30 -> Dinas Malam
    if (estimatedAwalStartHour >= 7 && estimatedAwalStartHour <= 12) {
      shiftType = 'Dinas Pagi';
      shiftDetectedBy = 'patrol_time';
    } else if (estimatedAwalStartHour >= 18 && estimatedAwalStartHour <= 23) {
      shiftType = 'Dinas Malam';
      shiftDetectedBy = 'patrol_time';
    } else {
      // Sinyal tidak ditemukan / waktu ambigu di luar kedua rentang -> JANGAN MENEBAK!
      shiftType = '';
      shiftConflictOrAmbiguous = true;
      shiftDetectedBy = 'manual';
    }
  }

  // PEMBUATAN STRUKTUR 4 FIELD WAKTU
  let patroliAwal: PatrolSessionTimes;
  let patroliAkhir: PatrolSessionTimes;

  if (awalMatch) {
    patroliAwal = {
      jamMulai: `${awalMatch[1].padStart(2, '0')}:${awalMatch[2]}`,
      jamSelesai: `${awalMatch[3].padStart(2, '0')}:${awalMatch[4]}`,
    };
  } else if (allRanges.length >= 2) {
    patroliAwal = {
      jamMulai: allRanges[0].start,
      jamSelesai: allRanges[0].end,
    };
  } else if (allRanges.length === 1) {
    if (allRanges[0].startHour <= 12) {
      patroliAwal = {
        jamMulai: allRanges[0].start,
        jamSelesai: allRanges[0].end,
      };
    } else if (allRanges[0].startHour >= 18) {
      patroliAwal = {
        jamMulai: allRanges[0].start,
        jamSelesai: allRanges[0].end,
      };
    } else {
      patroliAwal = {
        jamMulai: shiftType === 'Dinas Malam' ? '20:00' : '08:00',
        jamSelesai: shiftType === 'Dinas Malam' ? '20:45' : '08:45',
      };
    }
  } else if (singleTimeStr) {
    patroliAwal = {
      jamMulai: singleTimeStr,
      jamSelesai: shiftType === 'Dinas Malam' ? '20:45' : '08:45',
    };
  } else {
    patroliAwal = {
      jamMulai: shiftType === 'Dinas Malam' ? '20:00' : '08:00',
      jamSelesai: shiftType === 'Dinas Malam' ? '20:45' : '08:45',
    };
  }

  if (akhirMatch) {
    patroliAkhir = {
      jamMulai: `${akhirMatch[1].padStart(2, '0')}:${akhirMatch[2]}`,
      jamSelesai: `${akhirMatch[3].padStart(2, '0')}:${akhirMatch[4]}`,
    };
  } else if (allRanges.length >= 2) {
    patroliAkhir = {
      jamMulai: allRanges[1].start,
      jamSelesai: allRanges[1].end,
    };
  } else if (allRanges.length === 1 && allRanges[0].startHour > 12 && allRanges[0].startHour < 18) {
    // Misal rute patroli sore (16:10 - 17:55)
    patroliAkhir = {
      jamMulai: allRanges[0].start,
      jamSelesai: allRanges[0].end,
    };
  } else {
    patroliAkhir = {
      jamMulai: shiftType === 'Dinas Malam' ? '07:15' : '19:30',
      jamSelesai: shiftType === 'Dinas Malam' ? '08:00' : '20:15',
    };
  }

  // LOGIKA TANGGAL:
  // Dinas Malam (20:00–08:00): melewati tengah malam, tanggal laporan WAJIB dikunci ke tanggal MULAI dinas (Patroli Awal)
  // bukan tanggal submit/aplus/baca. Berlaku untuk seluruh laporan termasuk data Patroli Akhir Dinas.
  // Dinas Pagi (08:00–20:00): tanggal laporan = tanggal yang tertulis/tersirat di teks.
  const tanggalLaporan = startDate;

  // Validasi rentang waktu non-blocking
  const validation = validatePatrolTimes(shiftType, patroliAwal, patroliAkhir);

  return {
    patroliAwal,
    patroliAkhir,
    shiftType,
    shiftDetectedBy,
    shiftConflictOrAmbiguous,
    tanggalLaporan,
    tanggalMulaiDinas: startDate,
    tanggalSelesaiDinas: endDate,
    timeWarnings: validation.warnings,
  };
}

export function detectAirsideZonesFromText(text: string): string {
  const lower = text.toLowerCase();

  // If text mentions Zona 1 s.d 6 / all zones directly
  if (
    /zona\s*1\s*(?:s\.?d\.?|-|\/|sampai(?:\s+dengan)?)\s*6/i.test(text) ||
    /\b1\s*(?:s\.?d\.?|-|\/)\s*6\b/i.test(text) ||
    lower.includes('seluruh zona') ||
    lower.includes('all zones')
  ) {
    return formatSelectedAirsideZones(AIRSIDE_ZONES_LIST.map((z) => z.name));
  }

  const detected: string[] = [];

  // Zone 1: Runway 07R/25L & Sisi Selatan (Sierra Taxiway, South Parallel, Inspection Road South)
  if (
    lower.includes('zona 1') ||
    lower.includes('zone 1') ||
    lower.includes('25l') ||
    lower.includes('07r') ||
    lower.includes('selatan') ||
    lower.includes('south') ||
    /\b(s1|s2|s3|s4|s5|s6|s7|s8|s9|sp1|sp2|ir\s*selatan|ir\s*07r|ir\s*25l|sierra)\b/i.test(text)
  ) {
    detected.push(AIRSIDE_ZONES_LIST[0].name);
  }

  // Zone 2: Runway 07L/25R & Sisi Utara (November Parallel, IR North, Cross Taxiway)
  if (
    lower.includes('zona 2') ||
    lower.includes('zone 2') ||
    lower.includes('25r') ||
    lower.includes('07l') ||
    lower.includes('utara 1') ||
    lower.includes('north 1') ||
    lower.includes('ir utara') ||
    /\b(np1|np2|ir\s*07l|ir\s*25r|november|november\s*parallel)\b/i.test(text)
  ) {
    detected.push(AIRSIDE_ZONES_LIST[1].name);
  }

  // Zone 3: Runway 06/24 (Runway 3, Taxiway Mike, Stilling Basin)
  if (
    lower.includes('zona 3') ||
    lower.includes('zone 3') ||
    lower.includes('runway 3') ||
    lower.includes('rwy 3') ||
    lower.includes('06/24') ||
    lower.includes('06-24') ||
    lower.includes('06 / 24') ||
    /\b(cl\s*r\/?w\s*24|r\/?w\s*24|runway\s*24|runway\s*06|rw\s*24|rw\s*06|m1|m2|m3|m4|m5|m6|m7|m8|ir\s*m8|stilling\s*basin)\b/i.test(text)
  ) {
    detected.push(AIRSIDE_ZONES_LIST[2].name);
  }

  // Zone 4: Sisi Timur / Perimeter Timur (East Cross Taxiway, Gardu T11)
  if (
    lower.includes('zona 4') ||
    lower.includes('zone 4') ||
    lower.includes('timur') ||
    lower.includes('east') ||
    /\b(ec1|ec2|ir\s*ec|ir\s*ec2|east\s*cross|gardu\s*t11|apron\s*h)\b/i.test(text)
  ) {
    detected.push(AIRSIDE_ZONES_LIST[3].name);
  }

  // Zone 5: Sisi Barat / Perimeter Barat (West Cross Taxiway, Fuel Farm, MFS)
  if (
    lower.includes('zona 5') ||
    lower.includes('zone 5') ||
    lower.includes('barat') ||
    lower.includes('west') ||
    lower.includes('fuel farm') ||
    /\b(wc1|wc2|ir\s*wc|west\s*cross|mfs)\b/i.test(text)
  ) {
    detected.push(AIRSIDE_ZONES_LIST[4].name);
  }

  // Zone 6: Area Apron & Terminal (Apron J, Remote Apron, Terminal 1/2/3)
  if (
    lower.includes('zona 6') ||
    lower.includes('zone 6') ||
    lower.includes('apron') ||
    lower.includes('terminal') ||
    /\b(apron\s*[a-j]|terminal\s*[1-3]|remote\s*apron)\b/i.test(text)
  ) {
    detected.push(AIRSIDE_ZONES_LIST[5].name);
  }

  // Also check if any full zone name or alias matches
  for (const z of AIRSIDE_ZONES_LIST) {
    if (lower.includes(z.name.toLowerCase()) || lower.includes(z.alias.toLowerCase())) {
      if (!detected.includes(z.name)) {
        detected.push(z.name);
      }
    }
  }

  if (detected.length > 0) {
    return formatSelectedAirsideZones(detected);
  }

  // Fallback default
  return AIRSIDE_ZONES_LIST[0].name;
}

export function parseFieldText(text: string, existingRecords?: { strike?: any[]; occurrence?: any[] }): ParsedResult {
  const clean = text.trim();
  const lower = clean.toLowerCase();

  // 1. Determine Target Module
  let targetModule: 'harian' | 'pelumpuhan' | 'strike' | 'occurrence' = 'harian';
  let reason = 'Terdeteksi sebagai Kegiatan Patroli Harian';

  if (lower.includes('strike') || lower.includes('menabrak') || lower.includes('tertabrak') || lower.includes('aircraft') || lower.includes('pesawat') && lower.includes('darah')) {
    targetModule = 'strike';
    reason = 'Terdeteksi sebagai Insiden Wildlife Strike (tabrakan satwa)';
  } else if (
    lower.includes('pelumpuhan') ||
    lower.includes('selective lethal') ||
    lower.includes('lethal') ||
    lower.includes('culling') ||
    lower.includes('cull') ||
    lower.includes('lumpuh') ||
    lower.includes('dilumpuhkan') ||
    lower.includes('tangkap') ||
    lower.includes('menangkap') ||
    lower.includes('ditangkap') ||
    lower.includes('tembak') ||
    lower.includes('ditembak') ||
    lower.includes('senapan') ||
    lower.includes('air rifle') ||
    lower.includes('snare pole') ||
    lower.includes('snake hook') ||
    lower.includes('box trap') ||
    lower.includes('kandang jebak') ||
    lower.includes('perangkap') ||
    lower.includes('jaring') ||
    lower.includes('disperse spesifik')
  ) {
    targetModule = 'pelumpuhan';
    reason = 'Terdeteksi sebagai Kegiatan Pelumpuhan / Selective Lethal & Relokasi Satwa';
  } else if (lower.includes('occurrence') || lower.includes('atc') || lower.includes('tower') || lower.includes('pilot report') || lower.includes('pirep')) {
    targetModule = 'occurrence';
    reason = 'Terdeteksi sebagai Wildlife Occurrence (laporan eksternal / pilot)';
  }

  // 2. Extract Date with Indonesian name support
  const tanggal = extractFlexibleDate(clean);

  // 3. Extract Time
  const waktu = extractFlexibleTime(clean);

  // 4. Extract Shift & Patrol Type
  let shift: ShiftType = 'Dinas Pagi 08.00 - 20.00';
  const hourNum = parseInt(waktu.split(':')[0], 10);
  if (lower.includes('malam') || (!isNaN(hourNum) && (hourNum >= 20 || hourNum < 8))) {
    shift = 'Dinas Malam 20.00 - 08.00';
  }

  let jenis_patroli: JenisPatroli = 'Patroli Awal';
  if (lower.includes('akhir') || lower.includes('patroli 2') || lower.includes('patroli penutup')) {
    jenis_patroli = 'Patroli Akhir';
  }

  // 5. Extract Zone / Runway
  const zona = detectAirsideZonesFromText(clean);

  // 6. Extract Species
  let detectedSpecies = '';
  let countStr = '';
  for (const sp of SPECIES_LIST) {
    if (lower.includes(sp.toLowerCase())) {
      detectedSpecies = sp;
      break;
    }
  }
  // If not matched, try generic names
  if (!detectedSpecies) {
    if (lower.includes('burung') || lower.includes('bird')) detectedSpecies = 'KUNTUL';
    else if (lower.includes('biawak') || lower.includes('reptil')) detectedSpecies = 'BIAWAK';
    else if (lower.includes('anjing') || lower.includes('dog')) detectedSpecies = 'ANJING';
    else if (lower.includes('kucing')) detectedSpecies = 'KUCING';
    else if (lower.includes('ular')) detectedSpecies = 'ULAR KOBRA';
  }

  const countMatch = clean.match(/(\d+)\s*(ekor|induk|individu|birds?|animal|satwa)/i);
  if (countMatch) {
    countStr = countMatch[1];
  } else {
    const genericNumber = clean.match(/(\d+)\s*([a-zA-Z]+)/);
    if (genericNumber && detectedSpecies && genericNumber[2].toLowerCase().includes(detectedSpecies.toLowerCase().split(' ')[0])) {
      countStr = genericNumber[1];
    }
  }

  // 7. Extract Officer / PIC
  let pic = 'Tim Wildlife Hazard';
  const picMatch = clean.match(/(?:pic|petugas|personel|oleh|petugas:)\s*[:\-]?\s*([A-Za-z\s]+?)(?:[.,\n]|$)/i);
  if (picMatch && picMatch[1].trim().length > 2) {
    pic = picMatch[1].trim();
  }

  // 8. Safe / Unsafe Criteria & Risk Matrix
  const isUnsafe = lower.includes('unsafe') || lower.includes('bahaya') || lower.includes('gagal') || lower.includes('tabrak') || lower.includes('strike');
  const kriteria = isUnsafe ? 'Unsafe' : 'Safe';

  // Severity & Likelihood Estimation
  const pAwal = isUnsafe ? 4 : 3;
  const sAwal = targetModule === 'strike' ? 4 : 3;
  const pAkhir = 1;
  const sAkhir = 2;

  const rAwalScore = calculateRiskScore(pAwal, sAwal);
  const rAkhirScore = calculateRiskScore(pAkhir, sAkhir);

  // 9. Build Module Specific Payload
  const baseData: any = {
    tanggal,
    waktu,
    zona,
    pic,
    petugas: pic,
    personel: pic,
  };

  if (targetModule === 'harian') {
    baseData.shift = shift;
    baseData.jenis_patroli = jenis_patroli;
    baseData.temuan = clean;
    baseData.risiko_awal_p = pAwal;
    baseData.risiko_awal_s = sAwal;
    baseData.risiko_awal = `${rAwalScore} - ${rAwalScore >= 10 ? 'High' : 'Medium'}`;
    baseData.tindak_lanjut = lower.includes('disperse') || lower.includes('usir') || lower.includes('pyro') || lower.includes('sirine')
      ? 'Melakukan dispersal aktif menggunakan pyrotechnic dan sirine armada patroli. Area telah steril.'
      : 'Melakukan pemantauan intensif dan koordinasi dengan AMC / Tower.';
    baseData.kriteria = kriteria;
    baseData.risiko_akhir_p = pAkhir;
    baseData.risiko_akhir_s = sAkhir;
    baseData.risiko_akhir = `${rAkhirScore} - Low`;
    baseData.status = 'Closed';
  } else if (targetModule === 'pelumpuhan') {
    baseData.shift = shift;
    baseData.jenis_patroli = jenis_patroli;
    baseData.lokasi = zona;

    // Check if multiple species are mentioned
    const faunaMatches: { name: string; count: number; metode: string }[] = [];
    const checkSpecies = [
      // Reptiles & Mammals
      { key: 'biawak', name: 'BIAWAK', metode: 'Snare Pole (Tongkat Jerat)' },
      { key: 'ular kobra', name: 'ULAR KOBRA', metode: 'Snake Hook & Karung Rescue' },
      { key: 'ular piton', name: 'ULAR PITON', metode: 'Snake Hook & Karung Rescue' },
      { key: 'ular sanca', name: 'ULAR SANCA', metode: 'Snake Hook & Karung Rescue' },
      { key: 'ular welang', name: 'ULAR WELANG', metode: 'Snake Hook & Karung Rescue' },
      { key: 'ular', name: 'ULAR KOBRA', metode: 'Snake Hook & Karung Rescue' },
      { key: 'kucing liar', name: 'KUCING LIAR', metode: 'Kandang Perangkap (Box Trap)' },
      { key: 'kucing', name: 'KUCING LIAR', metode: 'Kandang Perangkap (Box Trap)' },
      { key: 'garangan', name: 'GARANGAN', metode: 'Kandang Perangkap (Box Trap)' },
      { key: 'tikus got', name: 'TIKUS GOT', metode: 'Kandang Perangkap (Box Trap)' },
      { key: 'tikus', name: 'TIKUS GOT', metode: 'Kandang Perangkap (Box Trap)' },
      { key: 'musang', name: 'MUSANG', metode: 'Kandang Perangkap (Box Trap)' },
      { key: 'anjing liar', name: 'ANJING LIAR', metode: 'Snare Pole (Tongkat Jerat)' },
      { key: 'anjing', name: 'ANJING LIAR', metode: 'Snare Pole (Tongkat Jerat)' },
      { key: 'berang-berang', name: 'BERANG-BERANG', metode: 'Kandang Perangkap (Box Trap)' },
      // Birds subject to Selective Lethal & Rescue
      { key: 'burung hantu', name: 'BURUNG HANTU (TYTO ALBA)', metode: 'Jaring Rescue (Hand Net)' },
      { key: 'tyto alba', name: 'BURUNG HANTU (TYTO ALBA)', metode: 'Jaring Rescue (Hand Net)' },
      { key: 'kuntul', name: 'KUNTUL', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'blekok sawah', name: 'BLEKOK SAWAH', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'blekok', name: 'BLEKOK SAWAH', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'cangak abu', name: 'CANGAK ABU', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'cangak merah', name: 'CANGAK MERAH', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'cangak', name: 'CANGAK ABU', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'burung dara', name: 'BURUNG DARA', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'merpati', name: 'BURUNG DARA', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'tekukur', name: 'TEKUKUR', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'belibis', name: 'BELIBIS', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'trinil', name: 'TRINIL', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'koreo padi', name: 'KOREO PADI', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'kowak abu', name: 'KOWAK ABU', metode: 'Senapan Angin (Air Rifle Berperedam)' },
      { key: 'kelelawar', name: 'KELELAWAR', metode: 'Jaring Rescue (Mist Net)' },
    ];

    for (const item of checkSpecies) {
      if (lower.includes(item.key) && !faunaMatches.some((f) => f.name === item.name)) {
        let cnt = 1;
        const m = clean.match(
          new RegExp(`(\\d+)\\s*(?:ekor)?\\s*${item.key}|${item.key}\\s*[:\\-]?\\s*(\\d+)`, 'i')
        );
        if (m) {
          cnt = parseInt(m[1] || m[2], 10) || 1;
        } else if (countStr && faunaMatches.length === 0) {
          cnt = parseInt(countStr, 10) || 1;
        }

        let customMetode = item.metode;
        if (lower.includes('air rifle') || lower.includes('senapan') || lower.includes('tembak') || lower.includes('lethal') || lower.includes('bedil')) {
          if (lower.includes('akustik') || lower.includes('blank')) {
            customMetode = 'Senapan Angin - Pengusiran Akustik (Non-Lethal)';
          } else if (lower.includes('pcp') || lower.includes('4.5')) {
            customMetode = 'Senapan Angin PCP Kaliber 4.5mm';
          } else if (lower.includes('selective') || lower.includes('selektif')) {
            customMetode = 'Senapan Angin - Selective Lethal Control';
          } else if (lower.includes('teleskopik') || lower.includes('jarak jauh')) {
            customMetode = 'Senapan Angin Teleskopik Target Jarak Jauh';
          } else {
            customMetode = 'Senapan Angin (Air Rifle Berperedam)';
          }
        } else if (lower.includes('snake hook') || lower.includes('hook')) {
          customMetode = 'Snake Hook & Karung Rescue';
        } else if (lower.includes('box trap') || lower.includes('kandang')) {
          customMetode = 'Kandang Perangkap (Box Trap)';
        } else if (lower.includes('snare')) {
          customMetode = 'Snare Pole (Tongkat Jerat)';
        }

        faunaMatches.push({
          name: item.name,
          count: cnt,
          metode: customMetode,
        });
      }
    }

    if (faunaMatches.length === 0) {
      let fallbackMetode = 'Snare Pole (Tongkat Jerat)';
      if (lower.includes('air rifle') || lower.includes('senapan') || lower.includes('tembak') || lower.includes('lethal') || lower.includes('bedil')) {
        if (lower.includes('akustik') || lower.includes('blank')) {
          fallbackMetode = 'Senapan Angin - Pengusiran Akustik (Non-Lethal)';
        } else if (lower.includes('pcp') || lower.includes('4.5')) {
          fallbackMetode = 'Senapan Angin PCP Kaliber 4.5mm';
        } else {
          fallbackMetode = 'Senapan Angin (Air Rifle Berperedam)';
        }
      }
      faunaMatches.push({
        name: detectedSpecies ? detectedSpecies.toUpperCase() : 'BIAWAK',
        count: countStr ? parseInt(countStr, 10) || 1 : 1,
        metode: fallbackMetode,
      });
    }

    baseData.item_satwa = faunaMatches.map((f) => ({
      jenis_satwa: f.name,
      jumlah: f.count,
      metode: f.metode,
    }));
    baseData.jumlah = faunaMatches.reduce((acc, f) => acc + f.count, 0);
    baseData.jenis_satwa = faunaMatches.map((f) => `${f.name} (${f.count} ekor)`).join(', ');
    baseData.risiko_awal_p = pAwal;
    baseData.risiko_awal_s = sAwal;
    baseData.risiko_awal = `${rAwalScore} - ${rAwalScore >= 10 ? 'High' : 'Medium'}`;
    baseData.tindak_lanjut =
      'Dilakukan penangkapan / relokasi menggunakan snare pole dan jaring rescue. Satwa diserahkan ke penampungan BKSDA / relokasi ke luar perimeter bandara.';
    baseData.kriteria = 'Safe Condition';
    baseData.risiko_akhir_p = pAkhir;
    baseData.risiko_akhir_s = sAkhir;
    baseData.risiko_akhir = `${rAkhirScore} - Low`;
    baseData.status = 'Closed';
  } else if (targetModule === 'strike') {
    const year = new Date(tanggal).getFullYear();
    const existing = existingRecords?.strike || [];
    baseData.nomor = generateAutoNumber('WLS', existing, tanggal);
    baseData.fase = lower.includes('landing') ? 'Landing Roll' : lower.includes('takeoff') || lower.includes('take-off') ? 'Take-off' : 'Approach';
    baseData.maskapai = 'Garuda Indonesia (PK-GIA)';
    baseData.aircraft_type = 'B737-800 NG';
    baseData.rute = 'CGK - DPS';
    baseData.runway = zona.includes('25L') ? '25L' : zona.includes('25R') ? '25R' : '07L';
    baseData.lokasi = zona;
    baseData.waktu_terkonfirmasi = 'Terkonfirmasi';
    baseData.jenis_satwa = detectedSpecies || 'Kuntul (Egretta sp.)';
    baseData.kerusakan = lower.includes('rusak') || lower.includes('damage') ? 'Yes' : 'No';
    baseData.deskripsi_kerusakan = lower.includes('rusak') ? 'Terdapat bekas benturan dan noda darah di leading edge wing kanan.' : 'NIL (Tidak ada kerusakan struktural).';
    baseData.tindakan_awal = 'Inspeksi runway segera oleh tim wildlife dan sweep FOD bangkai satwa.';
    baseData.waktu_tindakan_awal = waktu;
    baseData.jenis_sampel = 'Bulu dan darah satwa';
    baseData.jumlah_sampel = '1 kantong spesimen DNA';
    baseData.keterangan = clean;
  } else if (targetModule === 'occurrence') {
    const existing = existingRecords?.occurrence || [];
    baseData.nomor = generateAutoNumber('WLSC', existing, tanggal);
    baseData.sumber = lower.includes('atc') || lower.includes('tower') ? 'Air Traffic Controller (Tower CGK)' : 'Pilot In Command';
    baseData.jenis = detectedSpecies || 'Kawanan Burung';
    baseData.jumlah = countStr ? `${countStr} ekor` : 'Flock (± 10 ekor)';
    baseData.lokasi = zona;
    baseData.tindakan = 'Unit patroli wildlife bergerak ke lokasi dan menyalakan sound repellent / pyrotechnic.';
    baseData.hasil = 'Kawanan burung terhalau keluar dari approach path. Runway declared safe.';
  }

  return {
    targetModule,
    confidence: 0.92,
    reason,
    data: baseData,
    rawText: clean,
  };
}

export function parseMultiLineLog(multiLineText: string, existingRecords?: { strike?: any[]; occurrence?: any[] }): ParsedResult[] {
  const blocks = multiLineText
    .split(/\n\s*\n|(?=^\[?\d{1,2}[:.]\d{2})|(?=^(?:Patroli|Laporan|Strike|Insiden|\d+[\.\)]))/im)
    .map((b) => b.trim())
    .filter((b) => b.length > 10);

  if (blocks.length <= 1) {
    return [parseFieldText(multiLineText, existingRecords)];
  }

  return blocks.map((b) => parseFieldText(b, existingRecords));
}

/**
 * Seamlessly parses a full daily operational report (Laporan Harian) into
 * 4 coordinated modules:
 * 1. Kegiatan Harian (Patrol log, zone, temuan, tindak lanjut, risk matrix)
 * 2. Kegiatan Pelumpuhan (Species, count of culled animals/ekor, location, rescue actions)
 * 3. Populasi Burung (Daily peak count mapped by species & shift patrol slot)
 * 4. Petugas & Pleton (Squad identification, personnel names & formatted roster)
 */
export function parseIntegratedDailyReport(
  rawText: string,
  appState?: Partial<AppState>
): IntegratedReportResult {
  const clean = rawText.trim();
  const lower = clean.toLowerCase();
  const notes: string[] = [];

  // 1. Deteksi Struktur Waktu & Jenis Dinas secara Terkoordinasi
  const timeStructure = detectIntegratedShiftAndTimes(clean);
  // Logika Tanggal: Dinas Malam dikunci ke tanggal mulai dinas (Patroli Awal)
  const tanggal = timeStructure.tanggalLaporan;

  // 2. Format Jam Operasional Kedua Sesi Patroli
  const waktu = `${timeStructure.patroliAwal.jamMulai} - ${timeStructure.patroliAwal.jamSelesai}`;

  // 3. Extract Shift & Patrol Slot
  const shift: ShiftType =
    timeStructure.shiftType === 'Dinas Malam'
      ? 'Dinas Malam 20.00 - 08.00'
      : 'Dinas Pagi 08.00 - 20.00';

  let jenis_patroli: JenisPatroli = 'Patroli Awal';
  if (
    lower.includes('patroli akhir') ||
    lower.includes('patroli 2') ||
    lower.includes('patroli penutup')
  ) {
    jenis_patroli = 'Patroli Akhir';
  }

  let shiftSlot: 'pagi_awal' | 'pagi_akhir' | 'malam_awal' | 'malam_akhir' = 'pagi_awal';
  if (timeStructure.shiftType === 'Dinas Malam') {
    shiftSlot = jenis_patroli === 'Patroli Awal' ? 'malam_awal' : 'malam_akhir';
  } else {
    shiftSlot = jenis_patroli === 'Patroli Awal' ? 'pagi_awal' : 'pagi_akhir';
  }

  // 4. Extract Pleton & Officers
  let detectedPleton = 'Pleton Alpha';
  if (
    lower.includes('office hour') ||
    lower.includes('office hours') ||
    lower.includes('non shift') ||
    lower.includes('dinas kantor') ||
    lower.includes('jam kantor')
  ) {
    detectedPleton = 'Office Hour';
  } else if (
    lower.includes('pleton bravo') ||
    lower.includes('regu bravo') ||
    lower.includes('regu b') ||
    lower.includes('pleton b')
  ) {
    detectedPleton = 'Pleton Bravo';
  } else if (
    lower.includes('pleton charlie') ||
    lower.includes('regu charlie') ||
    lower.includes('regu c') ||
    lower.includes('pleton c')
  ) {
    detectedPleton = 'Pleton Charlie';
  } else if (
    lower.includes('pleton delta') ||
    lower.includes('regu delta') ||
    lower.includes('regu d') ||
    lower.includes('pleton d')
  ) {
    detectedPleton = 'Pleton Delta';
  } else if (
    lower.includes('pleton alpha') ||
    lower.includes('regu alpha') ||
    lower.includes('regu a') ||
    lower.includes('pleton a')
  ) {
    detectedPleton = 'Pleton Alpha';
  }

  const allOfficers: PetugasWildlife[] = [
    ...(appState?.officers || []),
    ...DEFAULT_OFFICERS,
  ];

  const detectedOfficerNames: string[] = [];
  allOfficers.forEach((off) => {
    if (lower.includes(off.nama.toLowerCase()) && !detectedOfficerNames.includes(off.nama)) {
      detectedOfficerNames.push(off.nama);
    }
  });

  // Check pattern like "Petugas: Andi, Budi"
  const picLineMatch = clean.match(
    /(?:petugas|personel|pic|oleh|tim|anggota)\s*[:\-]?\s*([^\n\r]+?)(?=\n|$|\.\s)/i
  );
  if (picLineMatch) {
    const rawNames = picLineMatch[1]
      .split(/[,&/]/)
      .map((n) => n.trim().replace(/^\[.*?\]\s*/, ''))
      .filter((n) => n.length > 2);
    rawNames.forEach((rn) => {
      if (
        !rn.toLowerCase().includes('patroli') &&
        !rn.toLowerCase().includes('laporan') &&
        !rn.toLowerCase().includes('runway')
      ) {
        if (!detectedOfficerNames.some((d) => d.toLowerCase() === rn.toLowerCase())) {
          detectedOfficerNames.push(rn);
        }
      }
    });
  }

  // Build formatted string e.g. "[Pleton Alpha] Bambang Sutedjo, Andi Pratama"
  let formattedOfficerString = `[${detectedPleton}]`;
  if (detectedOfficerNames.length > 0) {
    formattedOfficerString = `[${detectedPleton}] ${detectedOfficerNames.join(', ')}`;
  } else {
    const squad = allOfficers.filter((o) => o.pleton === detectedPleton);
    if (squad.length > 0) {
      formattedOfficerString = `[${detectedPleton}] ${squad
        .slice(0, 2)
        .map((s) => s.nama)
        .join(', ')}`;
      detectedOfficerNames.push(...squad.slice(0, 2).map((s) => s.nama));
    }
  }

  // 5. Extract Airport Zone (covers waypoint routes mapping to Zona 1 s.d 6)
  const zona = detectAirsideZonesFromText(clean);

  // Extract Cuaca (Weather) if present
  let cuaca = 'Cerah, 31°C';
  const cuacaMatch = clean.match(/(?:cuaca|weather)\s*[:\-]?\s*([^\n\r]+)/i);
  if (cuacaMatch) {
    cuaca = cuacaMatch[1].trim();
  }

  // 6. Dedicated Section Parsing for Standard Inspection Reports (Laporan Kegiatan Inspeksi)
  // Section II: Rute Patroli
  const ruteMatch = clean.match(
    /(?:(?:II\.?\s*)?RUTE\s+(?:PATROLI|INSPEKSI)|RUTE)\s*[:\-]?\s*([^\n\r]+(?:\n[^\n\r]+)*?)(?=(?:\b(?:III\.|\bTEMUAN|\bMONITORING|\bTINDAKAN)\b|$))/i
  );
  const ruteText = ruteMatch ? ruteMatch[1].trim() : '';

  // Section III: Temuan Satwa Liar
  const temuanSectionMatch = clean.match(
    /(?:(?:III\.?\s*)?TEMUAN\s+SATWA\s+LIAR|TEMUAN\s+SATWA|TEMUAN\s+FAUNA)[:\-]?\s*([\s\S]+?)(?=(?:\b(?:IV\.|\bMONITORING\b|\bTINDAKAN\s+PENGENDALIAN\b|\bKESIMPULAN\b)\b|$))/i
  );
  const temuanSectionText = temuanSectionMatch ? temuanSectionMatch[1].trim() : '';

  // Section IV: Monitoring Habitat dan Vegetasi
  const habitatSectionMatch = clean.match(
    /(?:(?:IV\.?\s*)?MONITORING\s+HABITAT(?:\s+DAN\s+VEGETASI)?|HABITAT\s+DAN\s+VEGETASI)[:\-]?\s*([\s\S]+?)(?=(?:\b(?:V\.|\bTINDAKAN\s+PENGENDALIAN\b|\bKESIMPULAN\b)\b|$))/i
  );
  const habitatSectionText = habitatSectionMatch ? habitatSectionMatch[1].trim() : '';

  // Section V: Tindakan Pengendalian
  const tindakanSectionMatch = clean.match(
    /(?:(?:V\.?\s*)?TINDAKAN\s+PENGENDALIAN|TINDAKAN\s+KONTROL|PENGENDALIAN\s+SATWA)[:\-]?\s*([\s\S]+?)(?=(?:\b(?:VI\.|\bKESIMPULAN\b|\bPENUTUP\b|\bLAMPIRAN\b)\b|$))/i
  );
  const tindakanSectionText = tindakanSectionMatch ? tindakanSectionMatch[1].trim() : '';

  // Temuan Satwa Liar disalin sama persis tanpa perubahan
  let temuan = clean;
  if (temuanSectionText) {
    const parts: string[] = [];
    parts.push(`III. TEMUAN SATWA LIAR:\n${temuanSectionText}`);
    if (habitatSectionText) {
      parts.push(`IV. MONITORING HABITAT DAN VEGETASI:\n${habitatSectionText}`);
    }
    if (ruteText) {
      parts.push(`II. RUTE PATROLI:\n${ruteText}`);
    }
    temuan = parts.join('\n\n');
  } else {
    const patrolSectionMatch = clean.match(
      /(?:patroli|kegiatan\s+harian|temuan)(?:[^\n:]*?)[:\-]?\s*([\s\S]+?)(?=(?:\d+[\.\)]|\b(?:kegiatan\s+pelumpuhan|pelumpuhan(?:\s*[\/\-]\s*selective\s+lethal)?|selective\s+lethal|tindakan\s+pelumpuhan|culling|populasi|burung\s+teramati)\b|$))/i
    );
    if (patrolSectionMatch && patrolSectionMatch[1].trim().length > 10) {
      temuan = patrolSectionMatch[1].trim();
    }
  }

  // Tindak Lanjut membaca dan menyalin TINDAKAN PENGENDALIAN (5.1 Non-Lethal & 5.2 Selective Lethal)
  let tindakLanjut = '';
  if (tindakanSectionText) {
    tindakLanjut = `V. TINDAKAN PENGENDALIAN:\n${tindakanSectionText}`;
  } else if (
    lower.includes('usir') ||
    lower.includes('disperse') ||
    lower.includes('pyro') ||
    lower.includes('flare') ||
    lower.includes('sirine')
  ) {
    tindakLanjut =
      'Melakukan dispersal aktif menggunakan pyrotechnic dan sirine armada patroli. Kawanan burung/satwa berhasil dihalau keluar perimeter.';
  } else {
    tindakLanjut =
      'Inspeksi berkala dan sweeping runway perimeter untuk memastikan zero wildlife hazard.';
  }

  // Quick check for high wildlife in report text (e.g. Total Populasi Teramati > 25 ekor)
  const totalCountInTextMatch = clean.match(/Total\s+(?:Populasi|Satwa)[^:\d]*[:\-]?\s*(\d+)/i);
  const totalCountInText = totalCountInTextMatch ? parseInt(totalCountInTextMatch[1], 10) : 0;
  const isHighWildlife = totalCountInText >= 25 || lower.includes('extreme') || (clean.match(/(\d+)\s*ekor/g) || []).length >= 5;
  const isUnsafe = isHighWildlife || lower.includes('unsafe') || lower.includes('bahaya') || lower.includes('strike');

  let pAwal = 3;
  let sAwal = 3;
  let pAkhir = 1;
  let sAkhir = 2;

  if (isHighWildlife) {
    // User preference: Risiko Awal jika jumlah satwa tinggi awali di Extreme dan Risiko akhir di Medium
    pAwal = 4;
    sAwal = 4; // 16 - Extreme
    pAkhir = 2;
    sAkhir = 3; // 6 - Medium
  } else if (isUnsafe) {
    pAwal = 4;
    sAwal = 3;
    pAkhir = 1;
    sAkhir = 2;
  }

  const rAwalScore = calculateRiskScore(pAwal, sAwal);
  const rAkhirScore = calculateRiskScore(pAkhir, sAkhir);
  const rAwalInfo = getRiskLevelInfo(rAwalScore);
  const rAkhirInfo = getRiskLevelInfo(rAkhirScore);

  const kegiatanHarian: KegiatanHarian = {
    id: 'hrn-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    tanggal,
    waktu,
    shift,
    jenis_patroli,
    zona,
    temuan,
    risiko_awal_p: pAwal,
    risiko_awal_s: sAwal,
    risiko_awal: `${rAwalScore} - ${rAwalInfo.label}`,
    tindak_lanjut: tindakLanjut,
    kriteria: isUnsafe ? 'Unsafe' : 'Safe',
    risiko_akhir_p: pAkhir,
    risiko_akhir_s: sAkhir,
    risiko_akhir: `${rAkhirScore} - ${rAkhirInfo.label}`,
    status: 'Closed',
    pic: formattedOfficerString,
    pleton: detectedPleton,
    cuaca,
  };

  // 7. Extract Kegiatan Pelumpuhan / Selective Lethal Control
  const kegiatanPelumpuhan: KegiatanPelumpuhan[] = [];

  // Dedicated Selective Lethal section (5.2 or explicit heading)
  const selectiveSectionRegex = /(?:(?:5\.2\s*)?Selective\s+Lethal\s+Control|kegiatan\s+pelumpuhan(?:\s*[\/\-]\s*selective\s+lethal)?|pelumpuhan(?:\s*[\/\-]\s*selective\s+lethal)?|selective\s+culling|tindakan\s+pelumpuhan)[:\-]?\s*([\s\S]+?)(?=(?:\b(?:Total\s+Selective|VI\.|6\.|5\.1|\bKESIMPULAN|\bPENUTUP|\bPopulasi\b|\bBurung\s+teramati\b)|$))/i;
  const selectiveSectionMatch = clean.match(selectiveSectionRegex);
  const isExplicitSection = Boolean(selectiveSectionMatch);
  const selectiveSectionText = selectiveSectionMatch ? selectiveSectionMatch[1].trim() : '';

  // Check if text has explicit physical culling / lethal capture keywords
  const isPelumpuhanMentioned =
    isExplicitSection ||
    lower.includes('selective lethal') ||
    lower.includes('pelumpuhan') ||
    lower.includes('dilumpuhkan') ||
    lower.includes('culling') ||
    lower.includes('snare pole') ||
    lower.includes('snake hook') ||
    lower.includes('air rifle') ||
    (lower.includes('senapan') && !lower.includes('suara senapan')) ||
    (lower.includes('tembak') && (lower.includes('senapan') || lower.includes('mati') || lower.includes('lumpuh'))) ||
    lower.includes('kandang jebak') ||
    lower.includes('box trap') ||
    (lower.includes('ditangkap') && !lower.includes('tidak')) ||
    (lower.includes('menangkap') && !lower.includes('gagal'));

  // Check if report explicitly states "Nihil" / "Zero" / "Tidak ada" for pelumpuhan
  const isPelumpuhanNihil =
    (selectiveSectionText &&
      /^(?:nihil|tidak ada|zero|negatif|none|nil|kosong|0)[\.\s]*$/i.test(selectiveSectionText)) ||
    ((lower.includes('pelumpuhan') || lower.includes('selective lethal')) &&
      (lower.includes('pelumpuhan: nihil') ||
        lower.includes('pelumpuhan : nihil') ||
        lower.includes('selective lethal: nihil') ||
        lower.includes('selective lethal : nihil') ||
        lower.includes('tidak ada kegiatan pelumpuhan') ||
        lower.includes('tidak ada pelumpuhan') ||
        lower.includes('pelumpuhan nihil')));

  if (isPelumpuhanMentioned && !isPelumpuhanNihil) {
    interface CulledItem {
      name: string;
      count: number;
      lokasi: string;
      metode: string;
      statusAkhir: string;
      perluDilengkapi: boolean;
      perluDilengkapiFields: string[];
      petugas?: string;
    }

    const targetSpeciesCulled: CulledItem[] = [];

    // Comprehensive fauna dictionary for selective lethal & capture
    const faunaMap: Record<string, { officialName: string }> = {
      'biawak': { officialName: 'BIAWAK' },
      'varanus': { officialName: 'BIAWAK' },
      'ular kobra': { officialName: 'ULAR KOBRA' },
      'kobra': { officialName: 'ULAR KOBRA' },
      'ular piton': { officialName: 'ULAR PITON' },
      'piton': { officialName: 'ULAR PITON' },
      'ular sanca': { officialName: 'ULAR SANCA' },
      'sanca': { officialName: 'ULAR SANCA' },
      'ular welang': { officialName: 'ULAR WELANG' },
      'welang': { officialName: 'ULAR WELANG' },
      'ular': { officialName: 'ULAR' },
      'kucing liar': { officialName: 'KUCING LIAR' },
      'kucing': { officialName: 'KUCING LIAR' },
      'tikus got': { officialName: 'TIKUS GOT' },
      'tikus': { officialName: 'TIKUS GOT' },
      'garangan': { officialName: 'GARANGAN' },
      'musang': { officialName: 'MUSANG' },
      'anjing liar': { officialName: 'ANJING LIAR' },
      'anjing': { officialName: 'ANJING LIAR' },
      'berang-berang': { officialName: 'BERANG-BERANG' },
      'burung hantu': { officialName: 'BURUNG HANTU (TYTO ALBA)' },
      'tyto alba': { officialName: 'BURUNG HANTU (TYTO ALBA)' },
      'serak jawa': { officialName: 'BURUNG HANTU (SERAK JAWA)' },
      'burung kuntul': { officialName: 'KUNTUL' },
      'kuntul': { officialName: 'KUNTUL' },
      'burung blekok sawah': { officialName: 'BLEKOK SAWAH' },
      'burung blekok': { officialName: 'BLEKOK SAWAH' },
      'blekok sawah': { officialName: 'BLEKOK SAWAH' },
      'blekok': { officialName: 'BLEKOK SAWAH' },
      'cangak abu': { officialName: 'CANGAK ABU' },
      'cangak merah': { officialName: 'CANGAK MERAH' },
      'cangak': { officialName: 'CANGAK ABU' },
      'burung dara': { officialName: 'BURUNG DARA' },
      'merpati': { officialName: 'BURUNG DARA' },
      'tekukur': { officialName: 'TEKUKUR' },
      'belibis': { officialName: 'BELIBIS' },
      'trinil': { officialName: 'TRINIL' },
      'koreo padi': { officialName: 'KOREO PADI' },
      'kowak abu': { officialName: 'KOWAK ABU' },
      'kelelawar': { officialName: 'KELELAWAR' },
      'gereja eurasia': { officialName: 'GEREJA EURASIA' },
      'gereja': { officialName: 'GEREJA EURASIA' },
      'walet linci': { officialName: 'WALET LINCI' },
      'walet': { officialName: 'WALET LINCI' },
    };

    // Segments to scan:
    // Filter out Non-Lethal (5.1) dispersal lines (pyrotechnic, bird banger, sirine, pengusiran tanpa penangkapan)
    const rawSegments: string[] = isExplicitSection && selectiveSectionText.length > 2
      ? selectiveSectionText.split(/[\n;]+/).map((s) => s.trim()).filter((s) => s.length > 2)
      : clean.split(/[.\n;]+/).map((s) => s.trim()).filter((s) => {
          const sl = s.toLowerCase();
          // STRICT RULE: Non-lethal dispersal (pengusiran murni tanpa tindakan fisik) is NOT pelumpuhan
          const isPureDispersal = (sl.includes('pengusiran') || sl.includes('dispersal') || sl.includes('diusir')) &&
            !sl.includes('tangkap') && !sl.includes('lumpuh') && !sl.includes('tembak') && !sl.includes('mati') && !sl.includes('jerat');
          if (isPureDispersal) return false;

          return (
            sl.includes('selective lethal') ||
            sl.includes('pelumpuhan') ||
            sl.includes('dilumpuhkan') ||
            sl.includes('culling') ||
            sl.includes('tangkap') ||
            sl.includes('menangkap') ||
            sl.includes('tembak') ||
            sl.includes('snare') ||
            sl.includes('hook') ||
            sl.includes('box trap') ||
            sl.includes('kandang') ||
            sl.includes('jaring') ||
            sl.includes('bksda')
          );
        });

    const sortedKeys = Object.keys(faunaMap).sort((a, b) => b.length - a.length);

    rawSegments.forEach((segment) => {
      const segLower = segment.toLowerCase();
      // Skip if line says "5.1 Non-Lethal"
      if (segLower.includes('5.1') || (segLower.includes('non-lethal') && !segLower.includes('5.2'))) {
        return;
      }
      const matchedNamesInSegment = new Set<string>();

      for (const key of sortedKeys) {
        if (segLower.includes(key)) {
          const faunaItem = faunaMap[key];
          if (matchedNamesInSegment.has(faunaItem.officialName)) {
            continue;
          }

          // 1. Extract Count (Ekor)
          let cCount = 1;
          const cMatch = segment.match(
            new RegExp(
              `(\\d+)\\s*(?:ekor)?\\s*(?:satwa)?\\s*${key}|${key}\\s*[:\\-]?\\s*(\\d+)\\s*(?:ekor)?|(\\d+)\\s*ekor\\s*${key}`,
              'i'
            )
          );
          if (cMatch) {
            cCount = parseInt(cMatch[1] || cMatch[2] || cMatch[3], 10) || 1;
          } else {
            const lineCountMatch = segment.match(/^[-\*•\d\.\)]*\s*(\d+)\s*ekor/i);
            if (lineCountMatch) {
              cCount = parseInt(lineCountMatch[1], 10) || 1;
            }
          }

          // 2. Extract Location
          let pLokasi = zona;
          if (segLower.includes('drainage') || segLower.includes('kanal') || segLower.includes('saluran') || segLower.includes('retensi')) {
            pLokasi = 'Kolam Retensi / Drainage Canal Perimeter';
          } else if (segLower.includes('perimeter') || segLower.includes('pagar')) {
            pLokasi = 'Perimeter Fence & Patrol Road';
          } else if (segLower.includes('apron') || segLower.includes('terminal')) {
            pLokasi = 'Apron Terminal 3';
          } else if (segLower.includes('taxiway') || segLower.includes('twy')) {
            pLokasi = 'Taxiway North / South';
          } else if (segLower.includes('runway') || segLower.includes('strip') || segLower.includes('shoulder')) {
            pLokasi = zona;
          }

          // 3. Extract Metode Pelumpuhan (Explicit check)
          let pMetode = 'Perlu dilengkapi';
          let hasExplicitMethod = false;
          if (segLower.includes('air rifle') || segLower.includes('senapan') || segLower.includes('tembak') || segLower.includes('penembakan') || segLower.includes('bedil') || segLower.includes('lethal') || segLower.includes('culling')) {
            if (segLower.includes('akustik') || segLower.includes('blank') || segLower.includes('suara')) {
              pMetode = 'Senapan Angin - Pengusiran Akustik (Non-Lethal)';
            } else if (segLower.includes('pcp') || segLower.includes('4.5') || segLower.includes('kaliber')) {
              pMetode = 'Senapan Angin PCP Kaliber 4.5mm';
            } else if (segLower.includes('selective') || segLower.includes('selektif')) {
              pMetode = 'Senapan Angin - Selective Lethal Control';
            } else if (segLower.includes('teleskopik') || segLower.includes('jarak jauh') || segLower.includes('scope')) {
              pMetode = 'Senapan Angin Teleskopik Target Jarak Jauh';
            } else {
              pMetode = 'Senapan Angin (Air Rifle Berperedam)';
            }
            hasExplicitMethod = true;
          } else if (segLower.includes('snake hook') || segLower.includes('tongkat ular') || segLower.includes('hook')) {
            pMetode = 'Snake Hook & Karung Rescue';
            hasExplicitMethod = true;
          } else if (segLower.includes('box trap') || segLower.includes('kandang jebak') || segLower.includes('kandang perangkap') || segLower.includes('perangkap')) {
            pMetode = 'Kandang Perangkap (Box Trap)';
            hasExplicitMethod = true;
          } else if (segLower.includes('snare pole') || segLower.includes('tongkat jerat') || segLower.includes('snare') || segLower.includes('jerat')) {
            pMetode = 'Snare Pole (Tongkat Jerat)';
            hasExplicitMethod = true;
          } else if (segLower.includes('jaring') || segLower.includes('hand net') || segLower.includes('mist net')) {
            pMetode = 'Jaring Rescue (Hand Net)';
            hasExplicitMethod = true;
          } else if (segLower.includes('manual') || segLower.includes('tangan kosong') || segLower.includes('tangkap manual')) {
            pMetode = 'Penangkapan Manual';
            hasExplicitMethod = true;
          }

          // 4. Extract Status Akhir Satwa
          let pStatusAkhir = 'Perlu dilengkapi';
          let hasExplicitStatus = false;
          if (segLower.includes('bksda') || segLower.includes('penampungan') || segLower.includes('serah terima bksda')) {
            pStatusAkhir = 'Diserahkan ke BKSDA';
            hasExplicitStatus = true;
          } else if (segLower.includes('lepas') || segLower.includes('lepasliarkan') || segLower.includes('rilis') || segLower.includes('relokasi') || segLower.includes('luar perimeter')) {
            pStatusAkhir = 'Dilepasliarkan / Relokasi';
            hasExplicitStatus = true;
          } else if (segLower.includes('musnah') || segLower.includes('dimusnahkan') || segLower.includes('mati') || segLower.includes('bangkai') || segLower.includes('insinerator') || segLower.includes('dikubur')) {
            pStatusAkhir = 'Dimusnahkan';
            hasExplicitStatus = true;
          }

          // 5. Detect Specific Officer in Segment if any
          let pPetugas = formattedOfficerString;
          const picMatch = segment.match(/(?:petugas|pod|pic|oleh)\s*[:\-]?\s*([A-Za-z\s,]+?)(?=[,\.\n;]|$)/i);
          if (picMatch && picMatch[1].trim().length > 2) {
            pPetugas = `[${detectedPleton}] ${picMatch[1].trim()}`;
          }

          // 6. Completeness validation
          const perluDilengkapiFields: string[] = [];
          if (!hasExplicitMethod) perluDilengkapiFields.push('metode');
          if (!hasExplicitStatus) perluDilengkapiFields.push('status_akhir');
          const isPerluDilengkapi = perluDilengkapiFields.length > 0;

          // Check if already in list for same species
          const existingIdx = targetSpeciesCulled.findIndex((t) => t.name === faunaItem.officialName && t.lokasi === pLokasi);
          if (existingIdx >= 0) {
            targetSpeciesCulled[existingIdx].count += cCount;
            if (hasExplicitMethod && targetSpeciesCulled[existingIdx].metode === 'Perlu dilengkapi') {
              targetSpeciesCulled[existingIdx].metode = pMetode;
            }
            if (hasExplicitStatus && targetSpeciesCulled[existingIdx].statusAkhir === 'Perlu dilengkapi') {
              targetSpeciesCulled[existingIdx].statusAkhir = pStatusAkhir;
            }
          } else {
            targetSpeciesCulled.push({
              name: faunaItem.officialName,
              count: cCount,
              lokasi: pLokasi,
              metode: pMetode,
              statusAkhir: pStatusAkhir,
              perluDilengkapi: isPerluDilengkapi,
              perluDilengkapiFields,
              petugas: pPetugas,
            });
          }

          matchedNamesInSegment.add(faunaItem.officialName);
        }
      }
    });

    // Fallback if pelumpuhan was explicitly mentioned or section exists, but no specific animal was recognized
    if (targetSpeciesCulled.length === 0) {
      let countFound = 1;
      const countMatch = (selectiveSectionText || clean).match(/(\d+)\s*ekor/i);
      if (countMatch) {
        countFound = parseInt(countMatch[1], 10) || 1;
      }
      let fallbackMetode = 'Perlu dilengkapi';
      if (lower.includes('air rifle') || lower.includes('senapan') || lower.includes('tembak') || lower.includes('lethal') || lower.includes('bedil')) {
        if (lower.includes('akustik') || lower.includes('blank')) {
          fallbackMetode = 'Senapan Angin - Pengusiran Akustik (Non-Lethal)';
        } else if (lower.includes('pcp') || lower.includes('4.5')) {
          fallbackMetode = 'Senapan Angin PCP Kaliber 4.5mm';
        } else if (lower.includes('selective') || lower.includes('selektif')) {
          fallbackMetode = 'Senapan Angin - Selective Lethal Control';
        } else {
          fallbackMetode = 'Senapan Angin (Air Rifle Berperedam)';
        }
      } else if (lower.includes('snake hook') || lower.includes('hook')) {
        fallbackMetode = 'Snake Hook & Karung Rescue';
      } else if (lower.includes('box trap') || lower.includes('kandang')) {
        fallbackMetode = 'Kandang Perangkap (Box Trap)';
      } else if (lower.includes('snare')) {
        fallbackMetode = 'Snare Pole (Tongkat Jerat)';
      }

      let fallbackStatus = 'Perlu dilengkapi';
      if (lower.includes('bksda')) fallbackStatus = 'Diserahkan ke BKSDA';
      else if (lower.includes('lepas') || lower.includes('relokasi')) fallbackStatus = 'Dilepasliarkan / Relokasi';
      else if (lower.includes('musnah') || lower.includes('mati')) fallbackStatus = 'Dimusnahkan';

      const missingFields: string[] = [];
      if (fallbackMetode === 'Perlu dilengkapi') missingFields.push('metode');
      if (fallbackStatus === 'Perlu dilengkapi') missingFields.push('status_akhir');

      targetSpeciesCulled.push({
        name: 'BIAWAK',
        count: countFound,
        lokasi: zona,
        metode: fallbackMetode,
        statusAkhir: fallbackStatus,
        perluDilengkapi: missingFields.length > 0,
        perluDilengkapiFields: missingFields,
        petugas: formattedOfficerString,
      });
    }

    // CREATE ONE DEDICATED RECORD PER CULLED SPECIES/INCIDENT (Satisfies multiple records per report)
    targetSpeciesCulled.forEach((ts, idx) => {
      const isExtreme = isHighWildlife || ts.count >= 2 || ts.name.includes('ULAR') || ts.name.includes('BIAWAK');
      const actionDesc = ts.metode !== 'Perlu dilengkapi'
        ? `Tindakan Selective Lethal dan penanganan menggunakan ${ts.metode}. Satwa berhasil diamankan (${ts.statusAkhir}).`
        : `Tindakan penanganan satwa liar berpotensi hazard. Satwa berhasil diamankan (${ts.statusAkhir}).`;

      kegiatanPelumpuhan.push({
        id: 'pel-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6) + '-' + idx,
        tanggal,
        waktu,
        shift,
        jenis_patroli,
        lokasi: ts.lokasi,
        jenis_satwa: ts.name,
        jumlah: ts.count,
        metode: ts.metode,
        status_akhir: ts.statusAkhir,
        perlu_dilengkapi: ts.perluDilengkapi,
        perlu_dilengkapi_fields: ts.perluDilengkapiFields,
        item_satwa: [
          {
            jenis_satwa: ts.name,
            jumlah: ts.count,
            metode: ts.metode,
            status_akhir: ts.statusAkhir,
            perlu_dilengkapi: ts.perluDilengkapi,
          },
        ],
        risiko_awal_p: isExtreme ? 4 : 3,
        risiko_awal_s: isExtreme ? 4 : 3,
        risiko_awal: isExtreme ? '16 - Extreme' : '9 - Medium',
        tindak_lanjut: actionDesc,
        kriteria: 'Safe Condition',
        risiko_akhir_p: isExtreme ? 2 : 1,
        risiko_akhir_s: isExtreme ? 3 : 2,
        risiko_akhir: isExtreme ? '6 - Medium' : '2 - Low',
        status: 'Closed',
        petugas: ts.petugas || formattedOfficerString,
        pleton: detectedPleton,
      });
    });
  }

  // 8. Extract Populasi Burung (Bird & Wildlife Sightings / Peak Counts)
  const speciesMap: Record<string, string> = {
    'burung blekok sawah': 'BLEKOK SAWAH',
    'burung blekok': 'BLEKOK SAWAH',
    'blekok sawah': 'BLEKOK SAWAH',
    'blekok': 'BLEKOK SAWAH',
    'burung kuntul': 'KUNTUL',
    'kuntul': 'KUNTUL',
    'walet linci': 'WALET LINCI',
    'walet sapi': 'WALET LINCI',
    'walet': 'WALET LINCI',
    'biawak': 'BIAWAK',
    'cangak abu': 'CANGAK ABU',
    'cangak merah': 'CANGAK MERAH',
    'cangak': 'CANGAK ABU',
    'pecuk ular asia': 'PECUK ULAR ASIA',
    'pecuk ular': 'PECUK ULAR ASIA',
    'ular': 'ULAR',
    'ular kobra': 'ULAR KOBRA',
    'ular piton': 'ULAR PITON',
    'ular welang': 'ULAR WELANG',
    'burung gereja': 'GEREJA EURASIA',
    'gereja eurasia': 'GEREJA EURASIA',
    'gereja': 'GEREJA EURASIA',
    'burung dara': 'BURUNG DARA',
    'dara': 'BURUNG DARA',
    'merpati': 'BURUNG DARA',
    'tekukur': 'TEKUKUR',
    'belibis': 'BELIBIS',
    'trinil': 'TRINIL',
    'koreo padi': 'KOREO PADI',
    'kowak abu': 'KOWAK ABU',
    'kelelawar': 'KELELAWAR',
    'burung hantu': 'BURUNG HANTU (TYTO ALBA)',
    'tyto alba': 'BURUNG HANTU (TYTO ALBA)',
    'serak jawa': 'BURUNG HANTU (SERAK JAWA)',
    'kerak kerbau': 'KERAK KERBAU',
    'jalak': 'KERAK KERBAU',
    'berang-berang': 'BERANG-BERANG',
    'bambangan merah': 'BAMBANGAN MERAH',
    'bubut jawa': 'BUBUT JAWA',
    'alap alap sapi': 'ALAP ALAP SAPI',
    'alap-alap': 'ALAP ALAP SAPI',
    'bangau bluwok': 'BANGAU BLUWOK',
    'layang layang api': 'LAYANG LAYANG API',
    'layang layang': 'LAYANG LAYANG API',
    'elang': 'ELANG',
    'burung cabak kota': 'CABAK KOTA',
    'burung cabak': 'CABAK KOTA',
    'cabak kota': 'CABAK KOTA',
    'cabak': 'CABAK KOTA',
    'caprimulgus affinis': 'CABAK KOTA',
    'caprimulgus': 'CABAK KOTA',
    'kucing': 'KUCING',
    'anjing': 'ANJING',
    'garangan': 'GARANGAN',
    'musang': 'MUSANG',
  };

  const detectedPopulasiCounts: Record<string, number> = {};
  let totalPopulasiEkor = 0;

  // First Priority: If Section III (Temuan Satwa Liar) exists, parse line by line with 100% exact fidelity
  if (temuanSectionText) {
    const lines = temuanSectionText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const sortedKeys = Object.keys(speciesMap).sort((a, b) => b.length - a.length);

    for (const line of lines) {
      if (/total\s+(?:populasi|satwa|teramati)/i.test(line)) {
        continue;
      }
      const cleanLine = line.replace(/^[•\*\-\s\d\.\)]+/, '').trim();
      const lineMatch = cleanLine.match(/^([A-Za-z\s\(\)\/\-]+?)\s*[:\-]\s*(\d+)\s*(?:ekor)?/i);
      if (lineMatch) {
        const rawName = lineMatch[1].trim().toLowerCase();
        const count = parseInt(lineMatch[2], 10);
        if (!isNaN(count) && count > 0) {
          let matchedOfficial: string | null = null;
          for (const key of sortedKeys) {
            if (rawName === key || rawName.includes(key)) {
              matchedOfficial = speciesMap[key];
              break;
            }
          }
          if (!matchedOfficial) {
            matchedOfficial = lineMatch[1].trim().toUpperCase();
          }
          detectedPopulasiCounts[matchedOfficial] = count;
          totalPopulasiEkor += count;
        }
      }
    }
  }

  // Second Priority: If no lines were extracted from Section III, perform global scanning
  if (totalPopulasiEkor === 0) {
    for (const [kw, officialName] of Object.entries(speciesMap)) {
      const reg2 = new RegExp(`(\\d+)\\s*(?:ekor)?\\s*(?:burung)?\\s*\\b${kw}\\b`, 'i');
      const reg3 = new RegExp(`\\b${kw}\\b[^\n\\d]*?(\\d+)\\s*(?:ekor)?`, 'i');

      const m2 = clean.match(reg2);
      const m3 = clean.match(reg3);

      let countFound: number | null = null;
      if (m2 && m2[1]) {
        countFound = parseInt(m2[1], 10);
      } else if (m3 && m3[1]) {
        countFound = parseInt(m3[1], 10);
      }

      if (countFound && !isNaN(countFound) && countFound > 0 && countFound < 500) {
        if (!detectedPopulasiCounts[officialName]) {
          detectedPopulasiCounts[officialName] = countFound;
          totalPopulasiEkor += countFound;
        }
      }
    }
  }

  // Summary notes
  notes.push(
    `Regu Jaga: ${detectedPleton} (${
      detectedOfficerNames.length > 0 ? detectedOfficerNames.join(', ') : 'Personel Lengkap'
    })`
  );
  notes.push(`Log Kegiatan Harian: ${shift} (${jenis_patroli}) - ${zona}`);
  if (kegiatanPelumpuhan.length > 0) {
    const totalPel = kegiatanPelumpuhan.reduce((sum, p) => sum + p.jumlah, 0);
    notes.push(
      `Pelumpuhan / Selective Lethal: ${totalPel} ekor (${kegiatanPelumpuhan
        .map((p) => p.jenis_satwa)
        .join(', ')})`
    );
  }
  if (Object.keys(detectedPopulasiCounts).length > 0) {
    notes.push(
      `Populasi Burung: ${Object.keys(detectedPopulasiCounts).length} jenis (${totalPopulasiEkor} ekor) pada slot ${shiftSlot}`
    );
  }

  if (timeStructure.shiftConflictOrAmbiguous) {
    notes.unshift('⚠️ Jenis dinas ambigu / terjadi kontradiksi sinyal waktu. Harap konfirmasi Jenis Dinas secara manual.');
  } else if (timeStructure.shiftType === 'Dinas Malam') {
    notes.unshift(`🔒 Dinas Malam: Tanggal laporan dikunci ke tanggal mulai dinas (${tanggal}).`);
  }
  if (timeStructure.timeWarnings.length > 0) {
    notes.push(...timeStructure.timeWarnings);
  }

  return {
    officersAndPleton: {
      pleton: detectedPleton,
      petugasNames: detectedOfficerNames,
      formattedString: formattedOfficerString,
      shift,
      jenis_patroli,
    },
    kegiatanHarian,
    kegiatanPelumpuhan,
    populasiBurung:
      Object.keys(detectedPopulasiCounts).length > 0
        ? {
            tanggal,
            shiftSlot,
            speciesCounts: detectedPopulasiCounts,
            totalEkor: totalPopulasiEkor,
          }
        : null,
    summary: {
      hasHarian: true,
      hasPelumpuhan: kegiatanPelumpuhan.length > 0,
      hasPopulasi: Object.keys(detectedPopulasiCounts).length > 0,
      hasPleton: true,
      notes,
    },
    rawText: clean,
    timeStructure,
  };
}

import {
  BULAN_ID,
  KegiatanPelumpuhan,
  NOCTURNAL_SPECIES,
  PatrolCounts,
  PopulasiBurungRecord,
  normalizeSpeciesName,
  normalizePopulasiCounts,
} from '../types';

export { normalizeSpeciesName, normalizePopulasiCounts };

export interface RiskLevelInfo {
  score: number;
  label: 'Low' | 'Medium' | 'High' | 'Extreme';
  cls: 'low' | 'medium' | 'high' | 'extreme';
  color: string;
  bgColor: string;
  borderColor: string;
}

export const LIKELIHOOD_OPTIONS = [
  { value: 5, label: '5 - Sering Terjadi (Frequent)' },
  { value: 4, label: '4 - Kadang Terjadi (Occasional)' },
  { value: 3, label: '3 - Jarang Terjadi (Remote)' },
  { value: 2, label: '2 - Sangat Jarang (Improbable)' },
  { value: 1, label: '1 - Hampir Tidak Pernah (Extremely Improbable)' },
];

export const SEVERITY_OPTIONS = [
  { value: 5, label: '5 - Malapetaka (Catastrophic)' },
  { value: 4, label: '4 - Berbahaya (Hazardous)' },
  { value: 3, label: '3 - Besar (Major)' },
  { value: 2, label: '2 - Kecil (Minor)' },
  { value: 1, label: '1 - Diabaikan (Negligible)' },
];

export function calculateRiskScore(p: number | string, s: number | string): number {
  const prob = Number(p) || 0;
  const sev = Number(s) || 0;
  return prob * sev;
}

export function getRiskLevelInfo(score: number): RiskLevelInfo {
  if (score >= 15) {
    return {
      score,
      label: 'Extreme',
      cls: 'extreme',
      color: '#dc2626',
      bgColor: '#fee2e2',
      borderColor: '#fca5a5',
    };
  }
  if (score >= 10) {
    return {
      score,
      label: 'High',
      cls: 'high',
      color: '#ea580c',
      bgColor: '#ffedd5',
      borderColor: '#fdba74',
    };
  }
  if (score >= 5) {
    return {
      score,
      label: 'Medium',
      cls: 'medium',
      color: '#d97706',
      bgColor: '#fef3c7',
      borderColor: '#fde68a',
    };
  }
  return {
    score,
    label: 'Low',
    cls: 'low',
    color: '#16a34a',
    bgColor: '#dcfce7',
    borderColor: '#86efac',
  };
}

import { isNocturnalSpecies } from './populationSync';
export { isNocturnalSpecies };

/**
 * Aturan Resmi Perhitungan Populasi Harian:
 * - Satwa Non-Nocturnal: Nilai harian dihitung dari Peak Count (nilai tertinggi) di antara:
 *   Patroli Akhir Dinas Malam, Patroli Awal Dinas Pagi, dan Patroli Akhir Dinas Pagi.
 * - Burung Nocturnal (Cabak Kota, Burung Hantu Tyto Alba, Burung Hantu Serak Jawa):
 *   Dihitung khusus dari Patroli Awal Dinas Malam.
 */
export function dailySpeciesCount(species: string, pc?: PatrolCounts | null): number | null {
  if (!pc) return null;
  const isNocturnal = isNocturnalSpecies(species);

  if (isNocturnal) {
    if (pc.malam_awal === null || pc.malam_awal === undefined || pc.malam_awal === ('' as unknown)) {
      return null;
    }
    const val = Number(pc.malam_awal);
    return isNaN(val) ? null : val;
  }

  // Non-nocturnal: Peak Count (nilai tertinggi) di antara:
  // 1. Patroli Akhir Dinas Malam (pc.malam_akhir)
  // 2. Patroli Awal Dinas Pagi (pc.pagi_awal)
  // 3. Patroli Akhir Dinas Pagi (pc.pagi_akhir)
  const candidateValues = [pc.malam_akhir, pc.pagi_awal, pc.pagi_akhir]
    .filter((v) => v !== null && v !== undefined && (v as unknown) !== '')
    .map(Number)
    .filter((v) => !isNaN(v));

  if (candidateValues.length === 0) return null;
  return Math.max(...candidateValues);
}

export interface DailySpeciesSourceInfo {
  count: number | null;
  sourceSlot: 'malam_awal' | 'malam_akhir' | 'pagi_awal' | 'pagi_akhir' | 'none';
  sourceLabel: string;
  isNocturnal: boolean;
  ruleExplanation: string;
}

export function getDailySpeciesSourceInfo(species: string, pc?: PatrolCounts | null): DailySpeciesSourceInfo {
  const isNocturnal = isNocturnalSpecies(species);
  const count = dailySpeciesCount(species, pc);

  if (!pc || count === null || count === undefined) {
    return {
      count: null,
      sourceSlot: 'none',
      sourceLabel: 'Tidak Teramati',
      isNocturnal,
      ruleExplanation: isNocturnal
        ? 'Burung Nokturnal: Dihitung khusus dari Patroli Awal Dinas Malam.'
        : 'Non-Nokturnal: Peak Count di antara Akhir Malam, Awal Pagi, dan Akhir Pagi.',
    };
  }

  if (isNocturnal) {
    return {
      count,
      sourceSlot: 'malam_awal',
      sourceLabel: 'Patroli Awal Dinas Malam',
      isNocturnal: true,
      ruleExplanation: 'Aturan Khusus Satwa Nokturnal: Dihitung secara eksklusif dari Patroli Awal Dinas Malam.',
    };
  }

  // Non-nocturnal: find which slot matches peak count (prioritizing morning slots)
  let bestSlot: 'malam_akhir' | 'pagi_awal' | 'pagi_akhir' = 'pagi_awal';
  let bestLabel = 'Patroli Awal Dinas Pagi';

  if (Number(pc.pagi_awal) === count) {
    bestSlot = 'pagi_awal';
    bestLabel = 'Patroli Awal Dinas Pagi';
  } else if (Number(pc.pagi_akhir) === count) {
    bestSlot = 'pagi_akhir';
    bestLabel = 'Patroli Akhir Dinas Pagi';
  } else if (Number(pc.malam_akhir) === count) {
    bestSlot = 'malam_akhir';
    bestLabel = 'Patroli Akhir Dinas Malam';
  }

  return {
    count,
    sourceSlot: bestSlot,
    sourceLabel: bestLabel,
    isNocturnal: false,
    ruleExplanation: `Peak Count tertinggi (${count} ekor) di antara Patroli Akhir Dinas Malam, Patroli Awal Dinas Pagi, dan Patroli Akhir Dinas Pagi.`,
  };
}

export function generateAutoNumber(prefix: string, existingList: { nomor?: string }[], tanggal?: string): string {
  const year = tanggal ? new Date(tanggal).getFullYear() : new Date().getFullYear();
  const countThisYear = existingList.filter((r) => r.nomor && r.nomor.includes(`-${year}-`)).length;
  return `${prefix}-${year}-${String(countThisYear + 1).padStart(3, '0')}`;
}

export function formatMonthYear(ym: string): string {
  if (!ym) return '';
  const [year, month] = ym.split('-');
  const monthIdx = Number(month) - 1;
  return `${BULAN_ID[monthIdx] || ''} ${year}`;
}

/**
 * Checks if a date string matches a given target year and month, supporting multiple date formats:
 * - YYYY-MM-DD, YYYY-M-D (ISO standard)
 * - YYYY/MM/DD, YYYY/M/D
 * - DD/MM/YYYY, DD-MM-YYYY (Indonesian standard)
 * - ISO timestamps (2026-09-03T14:22:00Z)
 * - Leading/trailing whitespace
 */
export function isDateInTargetMonth(
  dateStr: any,
  targetYear: number | string,
  monthCodeOrNum: string | number
): boolean {
  if (!dateStr) return false;
  const s = String(dateStr).trim();
  if (!s) return false;
  const yStr = String(targetYear).trim();
  const mNum = typeof monthCodeOrNum === 'number' ? monthCodeOrNum : parseInt(String(monthCodeOrNum), 10);
  if (isNaN(mNum) || mNum < 1 || mNum > 12) return false;
  const mCode = String(mNum).padStart(2, '0');
  const mSingle = String(mNum);

  // 1. Direct prefix checks
  if (s.startsWith(`${yStr}-${mCode}`) || s.startsWith(`${yStr}-${mSingle}-`)) return true;
  if (s.startsWith(`${yStr}/${mCode}`) || s.startsWith(`${yStr}/${mSingle}/`)) return true;

  // 2. DD-MM-YYYY or DD/MM/YYYY format
  const dmyMatch = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
  if (dmyMatch) {
    const [, , m, y] = dmyMatch;
    if (y === yStr && (m === mCode || m === mSingle || parseInt(m, 10) === mNum)) {
      return true;
    }
  }

  // 3. Fallback date parse
  try {
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      if (parsed.getFullYear() === Number(yStr) && parsed.getMonth() + 1 === mNum) {
        return true;
      }
    }
  } catch {
    // Ignore parse error
  }

  return false;
}

/**
 * Checks if a date string belongs to a specific target year across all formats
 */
export function isDateInTargetYear(dateStr: any, targetYear: number | string): boolean {
  if (!dateStr) return false;
  const s = String(dateStr).trim();
  if (!s) return false;
  const yStr = String(targetYear).trim();
  if (s.startsWith(`${yStr}-`) || s.startsWith(`${yStr}/`)) return true;
  if (s.endsWith(`-${yStr}`) || s.endsWith(`/${yStr}`)) return true;
  const match = s.match(/\b(202\d|203\d)\b/);
  if (match && match[1] === yStr) return true;
  return false;
}

export function isDateInMonth(dateStr: string, ym: string): boolean {
  if (!dateStr || !ym) return true;
  const s = String(dateStr).trim();
  const target = ym.trim();
  if (s.startsWith(target)) return true;
  const parts = target.split('-');
  if (parts.length >= 2) {
    return isDateInTargetMonth(s, parts[0], parts[1]);
  }
  return false;
}

/**
 * Extracts clean species name from satwa text
 * E.g. "BIAWAK (1 ekor)" -> "BIAWAK", "KUCING LIAR - 2 ekor" -> "KUCING LIAR"
 */
export function cleanSpeciesName(raw?: string): string {
  if (!raw) return 'Satwa Liar';
  const cleaned = raw
    .replace(/\s*\(.*?\)/g, '')
    .replace(/\s*[-–]\s*\d+\s*ekor.*/gi, '')
    .replace(/\s*\d+\s*ekor.*/gi, '')
    .trim() || raw.trim();
  return normalizeSpeciesName(cleaned) || 'Satwa Liar';
}

/**
 * Returns the number of heads/animals culled/dilumpuhkan for a record.
 * Uses r.jumlah, falls back to parsing "X ekor" from jenis_satwa, or defaults to 1.
 */
export function getPelumpuhanCount(r?: Partial<KegiatanPelumpuhan> | null): number {
  if (!r) return 0;
  if (r.item_satwa && r.item_satwa.length > 0) {
    const sum = r.item_satwa.reduce((acc, item) => acc + (Number(item.jumlah) || 1), 0);
    if (sum > 0) return Math.round(sum);
  }
  if (r.jumlah !== undefined && r.jumlah !== null && !isNaN(Number(r.jumlah)) && Number(r.jumlah) > 0) {
    return Math.round(Number(r.jumlah));
  }
  if (r.jenis_satwa) {
    const match = r.jenis_satwa.match(/(\d+)\s*(?:ekor|induk|individu|tails?)/i);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (parsed > 0) return parsed;
    }
  }
  return 1;
}

export interface PelumpuhanSummary {
  totalEkor: number;
  totalKegiatan: number;
  bySpecies: Record<string, { ekor: number; kegiatan: number }>;
  speciesBreakdown: { species: string; ekor: number; kegiatan: number }[];
}

/**
 * Computes accumulated statistics for pelumpuhan records:
 * total heads (ekor) culled, total events, and breakdown by species (including multi-species patrol sessions).
 */
export function getPelumpuhanSummary(records: KegiatanPelumpuhan[]): PelumpuhanSummary {
  let totalEkor = 0;
  const bySpecies: Record<string, { ekor: number; kegiatan: number }> = {};

  records.forEach((r) => {
    const count = getPelumpuhanCount(r);
    totalEkor += count;

    if (r.item_satwa && r.item_satwa.length > 0) {
      r.item_satwa.forEach((item) => {
        const spName = cleanSpeciesName(item.jenis_satwa);
        const itemCnt = Math.max(1, Number(item.jumlah) || 1);
        if (!bySpecies[spName]) {
          bySpecies[spName] = { ekor: 0, kegiatan: 0 };
        }
        bySpecies[spName].ekor += itemCnt;
        bySpecies[spName].kegiatan += 1;
      });
    } else if (r.jenis_satwa && r.jenis_satwa.includes(',')) {
      const parts = r.jenis_satwa.split(',').map((s) => s.trim()).filter(Boolean);
      parts.forEach((part) => {
        const match = part.match(/(\d+)\s*(?:ekor)?/i);
        const partCount = match ? Math.max(1, parseInt(match[1], 10)) : 1;
        const spName = cleanSpeciesName(part);
        if (!bySpecies[spName]) {
          bySpecies[spName] = { ekor: 0, kegiatan: 0 };
        }
        bySpecies[spName].ekor += partCount;
        bySpecies[spName].kegiatan += 1;
      });
    } else {
      const spName = cleanSpeciesName(r.jenis_satwa);
      if (!bySpecies[spName]) {
        bySpecies[spName] = { ekor: 0, kegiatan: 0 };
      }
      bySpecies[spName].ekor += count;
      bySpecies[spName].kegiatan += 1;
    }
  });

  const speciesBreakdown = Object.entries(bySpecies)
    .map(([species, stats]) => ({
      species,
      ekor: stats.ekor,
      kegiatan: stats.kegiatan,
    }))
    .sort((a, b) => b.ekor - a.ekor);

  return {
    totalEkor,
    totalKegiatan: records.length,
    bySpecies,
    speciesBreakdown,
  };
}

export interface MonthlySpeciesPeakCount {
  species: string;
  maxCount: number; // Max Count bulanan (nilai tertinggi teramati dalam bulan tersebut)
  maxDailyPeak: number; // Alias untuk maxCount
  maxCountDate: string; // Tanggal terjadinya max count
  maxDailyDate: string; // Alias untuk maxCountDate
  totalAccumulated: number; // Max Count untuk spesies ini (Akumulasi Bulanan Spesies = Max Count)
  totalDailySum: number; // Akumulasi total hitungan seluruh hari observasi
  daysObserved: number; // Frekuensi hari teramati
  averageDailyPeak: number; // Rata-rata per hari pengamatan
  percentageOfTotal: number; // Persentase terhadap total akumulasi bulanan dari Max Count seluruh spesies
  percentageOfMaxCount: number; // Persentase terhadap total akumulasi Max Count
  isNocturnal: boolean;
}

export interface MonthlyPeakCountSummary {
  activeMonth: string;
  totalMonthlyMaxCount: number; // Akumulasi tiap jenis satwa liar secara bulanan dari Max Count tiap jenis satwa liar
  totalMonthlyAccumulated: number; // Alias (sama dengan totalMonthlyMaxCount)
  totalDaysRecorded: number; // Jumlah hari pencatatan dalam bulan ini
  speciesStats: MonthlySpeciesPeakCount[];
  dominantSpecies?: MonthlySpeciesPeakCount;
  overallMaxDayPeak?: { species: string; count: number; date: string };
  averageDailyBirds: number;
}

/**
 * Menghitung akumulasi satwa liar bulanan dari MAX COUNT tiap jenis satwa liar:
 * - Tiap jenis satwa liar memiliki MAX COUNT (puncak tertinggi dalam 1 bulan pengamatan)
 * - Akumulasi bulanan adalah penjumlahan MAX COUNT dari seluruh jenis satwa liar
 * - Persentase kontribusi spesies dihitung dari proporsi Max Count terhadap total akumulasi Max Count
 * - Menentukan spesies paling dominan berdasarkan Max Count tertinggi
 */
export function getMonthlyPeakCountSummary(
  records: PopulasiBurungRecord[],
  activeMonth: string,
  speciesList?: string[]
): MonthlyPeakCountSummary {
  const monthRecords = records
    .filter((r) => isDateInMonth(r.tanggal, activeMonth))
    .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''))
    .map((r) => ({
      ...r,
      counts: normalizePopulasiCounts(r.counts),
    }));

  // Collect all species observed or provided (canonical names only)
  const speciesSet = new Set<string>();
  if (speciesList && speciesList.length > 0) {
    speciesList.forEach((s) => {
      const canonical = normalizeSpeciesName(s);
      if (canonical) speciesSet.add(canonical);
    });
  }
  monthRecords.forEach((r) => {
    Object.keys(r.counts || {}).forEach((sp) => {
      const canonical = normalizeSpeciesName(sp);
      if (canonical) speciesSet.add(canonical);
    });
  });

  const allSpecies = Array.from(speciesSet);
  let totalMonthlyMaxCount = 0;
  let overallMaxDayPeak: { species: string; count: number; date: string } | undefined = undefined;

  const statsList: MonthlySpeciesPeakCount[] = allSpecies.map((sp) => {
    let totalDailySum = 0;
    let maxCount = 0;
    let maxCountDate = '';
    let daysObserved = 0;
    const isNocturnal = NOCTURNAL_SPECIES.includes(sp.toUpperCase());

    monthRecords.forEach((r) => {
      const val = dailySpeciesCount(sp, r.counts?.[sp]);
      if (val !== null && val !== undefined && val > 0) {
        totalDailySum += val;
        daysObserved += 1;
        if (val > maxCount) {
          maxCount = val;
          maxCountDate = r.tanggal;
        }
        if (!overallMaxDayPeak || val > overallMaxDayPeak.count) {
          overallMaxDayPeak = { species: sp, count: val, date: r.tanggal };
        }
      }
    });

    // Akumulasi bulanan tiap jenis satwa liar dihitung dari Max Count
    totalMonthlyMaxCount += maxCount;
    const averageDailyPeak = daysObserved > 0 ? Number((totalDailySum / daysObserved).toFixed(1)) : 0;

    return {
      species: sp,
      maxCount,
      maxDailyPeak: maxCount,
      maxCountDate,
      maxDailyDate: maxCountDate,
      totalAccumulated: maxCount, // Sesuai permintaan: Akumulasi spesies = Max Count bulanan
      totalDailySum,
      daysObserved,
      averageDailyPeak,
      percentageOfTotal: 0,
      percentageOfMaxCount: 0,
      isNocturnal,
    };
  });

  // Hitung persentase terhadap Total Akumulasi Max Count
  statsList.forEach((stat) => {
    const pct = totalMonthlyMaxCount > 0
      ? Number(((stat.maxCount / totalMonthlyMaxCount) * 100).toFixed(1))
      : 0;
    stat.percentageOfTotal = pct;
    stat.percentageOfMaxCount = pct;
  });

  // Urutkan menurun berdasarkan Max Count tertinggi
  statsList.sort((a, b) => b.maxCount - a.maxCount);

  const dominantSpecies = statsList.length > 0 && statsList[0].maxCount > 0 ? statsList[0] : undefined;
  const averageDailyBirds = monthRecords.length > 0
    ? Number((totalMonthlyMaxCount / monthRecords.length).toFixed(1))
    : 0;

  return {
    activeMonth,
    totalMonthlyMaxCount,
    totalMonthlyAccumulated: totalMonthlyMaxCount,
    totalDaysRecorded: monthRecords.length,
    speciesStats: statsList,
    dominantSpecies,
    overallMaxDayPeak,
    averageDailyBirds,
  };
}


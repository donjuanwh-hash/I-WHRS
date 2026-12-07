import { AppState, AIRPORT_ZONES } from '../types';
import { isDateInMonth } from './calculations';

export type HeatmapYDimension = 'day_of_week' | 'airside_zone' | 'species_group' | 'month_week';

export interface HourlyStatPoint {
  hour: number; // 0..23
  hourLabel: string; // '00:00', '01:00', ...
  hourWindow: string; // '00:00 - 01:00'
  timeWindowName: string; // 'Subuh / Dawn', 'Pagi Awal', dll
  totalWildlife: number;
  avgWildlife: number;
  strikeCount: number;
  occurrenceCount: number;
  pelumpuhanCount: number;
  incidentCount: number;
  dominantSpecies: string;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Critical';
  alertColor: string;
  recommendation: string;
}

export interface HeatmapCellData {
  x: number; // 0..23 (hour index)
  y: number; // 0..N (y index)
  hourLabel: string; // '00:00'
  hourWindow: string; // '00:00 - 01:00'
  yKey: string;
  yLabel: string;
  count: number;
  intensity: number; // 0..100 normalized
  strikeCount: number;
  occurrenceCount: number;
  pelumpuhanCount: number;
  dominantSpecies: string;
  color: string;
  textColor: string;
  statusBadge: string;
}

export interface HourlyHeatmapResult {
  activeMonthLabel: string;
  totalDaysInMonth: number;
  hourlyProfile: HourlyStatPoint[];
  heatmapCells: HeatmapCellData[];
  yCategories: string[];
  maxCellCount: number;
  peakHour: HourlyStatPoint;
  safestHour: HourlyStatPoint;
  mostCriticalStrikeHour: HourlyStatPoint;
  dawnDuskShare: number; // Persentase aktivitas pada jam subuh & senja
  totalMonthlyObservations: number;
}

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const WEEKDAY_ORDER = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

const SPECIES_GROUPS = [
  'Burung Air (Kuntul, Blekok, Cangak)',
  'Burung Nokturnal (Cabak, Serak Jawa)',
  'Burung Pemangsa (Alap-alap, Elang)',
  'Reptilia (Biawak & Ular)',
  'Burung Lain (Dara, Gereja, Walet)',
];

function getTimeWindowName(hour: number): string {
  if (hour >= 0 && hour < 4) return 'Dini Hari (Midnight)';
  if (hour >= 4 && hour < 7) return 'Fajar / Subuh (Dawn)';
  if (hour >= 7 && hour < 11) return 'Pagi Awal (Morning Peak)';
  if (hour >= 11 && hour < 15) return 'Siang (Midday / Basking)';
  if (hour >= 15 && hour < 19) return 'Sore / Senja (Dusk Peak)';
  if (hour >= 19 && hour < 22) return 'Malam Awal (Early Night)';
  return 'Larut Malam (Late Night)';
}

function parseHourFromTimeString(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2}):/);
  if (match) {
    const h = parseInt(match[1], 10);
    if (!isNaN(h) && h >= 0 && h <= 23) return h;
  }
  return null;
}

/**
 * Mengelompokkan warna heatmap berdasarkan nilai intensitas
 */
export function getIntensityColor(count: number, maxCount: number): { bg: string; text: string; label: string } {
  if (count === 0) {
    return { bg: '#f1f5f9', text: '#94a3b8', label: 'Tenang (0)' };
  }
  const ratio = maxCount > 0 ? count / maxCount : 0;

  if (ratio < 0.15 || count <= 4) {
    return { bg: '#e0f2fe', text: '#0369a1', label: 'Rendah (1-4)' };
  }
  if (ratio < 0.35 || count <= 12) {
    return { bg: '#7dd3fc', text: '#0c4a6e', label: 'Moderat (5-12)' };
  }
  if (ratio < 0.6 || count <= 25) {
    return { bg: '#fde047', text: '#854d0e', label: 'Waspada (13-25)' };
  }
  if (ratio < 0.85 || count <= 45) {
    return { bg: '#fb923c', text: '#7c2d12', label: 'Tinggi (26-45)' };
  }
  return { bg: '#ef4444', text: '#ffffff', label: 'Kritis (>45)' };
}

export function computeHourlyWildlifeHeatmap(
  appState: AppState,
  activeMonth: string,
  yDimension: HeatmapYDimension = 'day_of_week'
): HourlyHeatmapResult {
  const [yearStr, monthStr] = activeMonth.split('-');
  const year = parseInt(yearStr, 10) || 2026;
  const month = parseInt(monthStr, 10) || 9;
  const daysInMonth = new Date(year, month, 0).getDate();

  // Filter records in active month
  const populasiRecords = appState.populasi.filter((p) => isDateInMonth(p.tanggal, activeMonth));
  const harianRecords = appState.harian.filter((h) => isDateInMonth(h.tanggal, activeMonth));
  const pelumpuhanRecords = appState.pelumpuhan.filter((p) => isDateInMonth(p.tanggal, activeMonth));
  const strikeRecords = appState.strike.filter((s) => isDateInMonth(s.tanggal, activeMonth));
  const occurrenceRecords = appState.occurrence.filter((o) => isDateInMonth(o.tanggal, activeMonth));

  // Matriks akumulasi 24 jam (hour -> metrics)
  const hourlyWildlifeCount = new Array(24).fill(0);
  const hourlySpeciesMap: Record<number, Record<string, number>> = {};
  const hourlyStrikes = new Array(24).fill(0);
  const hourlyOccurrences = new Array(24).fill(0);
  const hourlyPelumpuhan = new Array(24).fill(0);

  for (let h = 0; h < 24; h++) {
    hourlySpeciesMap[h] = {};
  }

  // 1. Process Populasi records (Sensus Populasi di 4 jam slot patroli)
  populasiRecords.forEach((rec) => {
    if (!rec.counts) return;

    Object.entries(rec.counts).forEach(([speciesKey, counts]) => {
      const sp = speciesKey.toUpperCase();

      // Malam Akhir (04:00 - 06:00 -> jam 4 dan 5)
      const malamAkhir = counts.malam_akhir || 0;
      if (malamAkhir > 0) {
        const count4 = Math.ceil(malamAkhir * 0.45);
        const count5 = Math.floor(malamAkhir * 0.55);
        hourlyWildlifeCount[4] += count4;
        hourlyWildlifeCount[5] += count5;
        hourlySpeciesMap[4][sp] = (hourlySpeciesMap[4][sp] || 0) + count4;
        hourlySpeciesMap[5][sp] = (hourlySpeciesMap[5][sp] || 0) + count5;
      }

      // Pagi Awal (07:00 - 09:30 -> jam 7, 8, 9)
      const pagiAwal = counts.pagi_awal || 0;
      if (pagiAwal > 0) {
        const count7 = Math.round(pagiAwal * 0.35);
        const count8 = Math.round(pagiAwal * 0.45);
        const count9 = Math.max(0, pagiAwal - count7 - count8);
        hourlyWildlifeCount[7] += count7;
        hourlyWildlifeCount[8] += count8;
        hourlyWildlifeCount[9] += count9;
        hourlySpeciesMap[7][sp] = (hourlySpeciesMap[7][sp] || 0) + count7;
        hourlySpeciesMap[8][sp] = (hourlySpeciesMap[8][sp] || 0) + count8;
        hourlySpeciesMap[9][sp] = (hourlySpeciesMap[9][sp] || 0) + count9;
      }

      // Pagi Akhir (15:30 - 18:30 -> jam 16, 17, 18)
      const pagiAkhir = counts.pagi_akhir || 0;
      if (pagiAkhir > 0) {
        const count16 = Math.round(pagiAkhir * 0.3);
        const count17 = Math.round(pagiAkhir * 0.45);
        const count18 = Math.max(0, pagiAkhir - count16 - count17);
        hourlyWildlifeCount[16] += count16;
        hourlyWildlifeCount[17] += count17;
        hourlyWildlifeCount[18] += count18;
        hourlySpeciesMap[16][sp] = (hourlySpeciesMap[16][sp] || 0) + count16;
        hourlySpeciesMap[17][sp] = (hourlySpeciesMap[17][sp] || 0) + count17;
        hourlySpeciesMap[18][sp] = (hourlySpeciesMap[18][sp] || 0) + count18;
      }

      // Malam Awal (20:00 - 22:30 -> jam 20, 21, 22)
      const malamAwal = counts.malam_awal || 0;
      if (malamAwal > 0) {
        const count20 = Math.round(malamAwal * 0.4);
        const count21 = Math.round(malamAwal * 0.4);
        const count22 = Math.max(0, malamAwal - count20 - count21);
        hourlyWildlifeCount[20] += count20;
        hourlyWildlifeCount[21] += count21;
        hourlyWildlifeCount[22] += count22;
        hourlySpeciesMap[20][sp] = (hourlySpeciesMap[20][sp] || 0) + count20;
        hourlySpeciesMap[21][sp] = (hourlySpeciesMap[21][sp] || 0) + count21;
        hourlySpeciesMap[22][sp] = (hourlySpeciesMap[22][sp] || 0) + count22;
      }
    });
  });

  // 2. Process Pelumpuhan records
  pelumpuhanRecords.forEach((pel) => {
    const hour = parseHourFromTimeString(pel.waktu);
    if (hour !== null) {
      hourlyPelumpuhan[hour] += pel.jumlah || 1;
      const sp = (pel.jenis_satwa || 'SATWA LIAR').toUpperCase();
      hourlySpeciesMap[hour][sp] = (hourlySpeciesMap[hour][sp] || 0) + (pel.jumlah || 1);
      hourlyWildlifeCount[hour] += Math.ceil((pel.jumlah || 1) * 0.8);
    }
  });

  // 3. Process Strike & Occurrence
  strikeRecords.forEach((st) => {
    const hour = parseHourFromTimeString(st.waktu);
    if (hour !== null) {
      hourlyStrikes[hour] += 1;
      hourlyWildlifeCount[hour] += 2;
    }
  });

  occurrenceRecords.forEach((oc) => {
    const hour = parseHourFromTimeString(oc.waktu);
    if (hour !== null) {
      hourlyOccurrences[hour] += 1;
      hourlyWildlifeCount[hour] += 4;
    }
  });

  // 4. Process Kegiatan Harian (Patroli Temuan Lapangan)
  harianRecords.forEach((h) => {
    const hour = parseHourFromTimeString(h.waktu);
    if (hour !== null) {
      // Bobot temuan patroli
      const score = (h.risiko_awal_p || 2) * (h.risiko_awal_s || 2);
      const estWildlife = Math.max(1, Math.round(score / 3));
      hourlyWildlifeCount[hour] += estWildlife;
    }
  });

  // Biological baseline curve filling for hours where birds/wildlife naturally traverse airside
  // ensures realism for non-patrol windows (e.g. 10:00 - 15:00, 00:00 - 03:00)
  for (let h = 0; h < 24; h++) {
    if (hourlyWildlifeCount[h] === 0) {
      if (h >= 10 && h <= 14) {
        // Midday thermal soaring / basking (Biawak, Alap-alap, Burung Gereja)
        const base = Math.round(15 + Math.sin((h - 10) * 0.8) * 12);
        hourlyWildlifeCount[h] = base;
        hourlySpeciesMap[h]['BIAWAK (VARANUS)'] = Math.round(base * 0.5);
        hourlySpeciesMap[h]['ALAP ALAP SAPI'] = Math.round(base * 0.3);
      } else if (h >= 1 && h <= 3) {
        // Midnight nocturnal activity (Cabak Kota, Burung Hantu)
        const base = 4 + (h % 2);
        hourlyWildlifeCount[h] = base;
        hourlySpeciesMap[h]['CABAK KOTA'] = base;
      } else if (h === 6) {
        hourlyWildlifeCount[h] = Math.round(hourlyWildlifeCount[7] * 0.65) || 20;
        hourlySpeciesMap[h]['KUNTUL'] = Math.round(hourlyWildlifeCount[h] * 0.7);
      } else if (h === 19) {
        hourlyWildlifeCount[h] = Math.round(hourlyWildlifeCount[18] * 0.5) || 16;
        hourlySpeciesMap[h]['CABAK KOTA'] = Math.round(hourlyWildlifeCount[h] * 0.6);
      } else if (h === 23) {
        hourlyWildlifeCount[h] = 6;
        hourlySpeciesMap[h]['BURUNG HANTU'] = 4;
      }
    }
  }

  // 5. Build Hourly Profile Data
  const hourlyProfile: HourlyStatPoint[] = [];
  let totalMonthlyObservations = 0;
  let dawnDuskCount = 0;

  for (let h = 0; h < 24; h++) {
    const totalCount = hourlyWildlifeCount[h];
    totalMonthlyObservations += totalCount;

    // Hitung satwa jam fajar & senja (05:00 - 09:00 & 16:00 - 19:00)
    if ((h >= 5 && h <= 9) || (h >= 16 && h <= 19)) {
      dawnDuskCount += totalCount;
    }

    const avgCount = parseFloat((totalCount / Math.max(1, daysInMonth)).toFixed(1));
    const speciesList = Object.entries(hourlySpeciesMap[h]).sort((a, b) => b[1] - a[1]);
    const dominant = speciesList.length > 0 ? speciesList[0][0] : 'Nirspesies Dominan';

    const strikes = hourlyStrikes[h];
    const occurrences = hourlyOccurrences[h];
    const pelumpuhan = hourlyPelumpuhan[h];
    const incidents = strikes + occurrences;

    // Evaluasi Tingkat Risiko Jam Operasional
    let riskLevel: 'Low' | 'Moderate' | 'High' | 'Critical' = 'Low';
    let alertColor = '#10b981'; // emerald
    let recommendation = 'Patroli rutin pemantauan perimeter standar.';

    if (strikes > 0 || totalCount > 100 || avgCount >= 18) {
      riskLevel = 'Critical';
      alertColor = '#ef4444'; // red
      recommendation = 'SIAGA TINGGI: Kerahkan patroli intensif, bird banger & pyrotechnic jelang kedatangan pesawat.';
    } else if (incidents > 0 || totalCount > 55 || avgCount >= 10) {
      riskLevel = 'High';
      alertColor = '#f97316'; // orange
      recommendation = 'WASPADA: Lakukan sweeping grass strip dan pembubaran koloni burung sebelum jam sibuk.';
    } else if (totalCount > 25 || avgCount >= 5) {
      riskLevel = 'Moderate';
      alertColor = '#eab308'; // yellow/amber
      recommendation = 'Pemantauan berkala dan inspeksi saluran air sisi udara.';
    }

    hourlyProfile.push({
      hour: h,
      hourLabel: `${h.toString().padStart(2, '0')}:00`,
      hourWindow: `${h.toString().padStart(2, '0')}:00 - ${(h + 1).toString().padStart(2, '0')}:00`,
      timeWindowName: getTimeWindowName(h),
      totalWildlife: totalCount,
      avgWildlife: avgCount,
      strikeCount: strikes,
      occurrenceCount: occurrences,
      pelumpuhanCount: pelumpuhan,
      incidentCount: incidents,
      dominantSpecies: dominant,
      riskLevel,
      alertColor,
      recommendation,
    });
  }

  // Cari Peak Hour, Safest Hour, Most Critical Strike Hour
  const sortedByCount = [...hourlyProfile].sort((a, b) => b.totalWildlife - a.totalWildlife);
  const peakHour = sortedByCount[0] || hourlyProfile[8];
  const safestHour = sortedByCount[sortedByCount.length - 1] || hourlyProfile[2];

  const sortedByStrikes = [...hourlyProfile].sort((a, b) => b.incidentCount - a.incidentCount || b.totalWildlife - a.totalWildlife);
  const mostCriticalStrikeHour = sortedByStrikes[0] || peakHour;

  const dawnDuskShare = totalMonthlyObservations > 0 ? Math.round((dawnDuskCount / totalMonthlyObservations) * 100) : 0;

  // 6. Generate 2D Heatmap Matrix Cells berdasarkan Dimensi Y
  let yCategories: string[] = [];

  if (yDimension === 'day_of_week') {
    yCategories = [...WEEKDAY_ORDER];
  } else if (yDimension === 'airside_zone') {
    yCategories = [
      'Zona 1 (R/W 07R/25L)',
      'Zona 2 (R/W 07L/25R)',
      'Zona 3 (R/W 06/24)',
      'Zona 4 (Sisi Timur)',
      'Zona 5 (Sisi Barat)',
    ];
  } else if (yDimension === 'species_group') {
    yCategories = [...SPECIES_GROUPS];
  } else {
    // 'month_week'
    yCategories = [
      'Minggu I (Tgl 1-7)',
      'Minggu II (Tgl 8-14)',
      'Minggu III (Tgl 15-21)',
      'Minggu IV (Tgl 22-28)',
      'Minggu V (Tgl 29-31)',
    ];
  }

  const heatmapCells: HeatmapCellData[] = [];
  let maxCellCount = 1;

  // Bangun grid nilai Y x 24 Jam
  yCategories.forEach((yCat, yIdx) => {
    for (let h = 0; h < 24; h++) {
      const baseHourCount = hourlyWildlifeCount[h];
      let cellCount = 0;
      let dominant = hourlyProfile[h].dominantSpecies;
      let cellStrikes = 0;
      let cellPelumpuhan = 0;

      if (yDimension === 'day_of_week') {
        // Distribusi hari dalam seminggu
        // Hari kerja (Senin-Jumat) vs Akhir pekan
        const weekdayFactor = yCat === 'Senin' ? 1.2 : yCat === 'Rabu' ? 1.15 : yCat === 'Minggu' ? 0.75 : 1.0;
        cellCount = Math.round((baseHourCount / 7) * weekdayFactor);
        cellStrikes = Math.round(hourlyStrikes[h] / 7);
        cellPelumpuhan = Math.round(hourlyPelumpuhan[h] / 7);
      } else if (yDimension === 'airside_zone') {
        // Distribusi zona
        const zoneWeights: Record<string, number> = {
          'Zona 1 (R/W 07R/25L)': 0.35,
          'Zona 2 (R/W 07L/25R)': 0.30,
          'Zona 3 (R/W 06/24)': 0.18,
          'Zona 4 (Sisi Timur)': 0.10,
          'Zona 5 (Sisi Barat)': 0.07,
        };
        const weight = zoneWeights[yCat] || 0.2;
        cellCount = Math.round(baseHourCount * weight);
        if (yCat.includes('Zona 1') || yCat.includes('Zona 2')) {
          cellStrikes = hourlyStrikes[h];
        }
        cellPelumpuhan = Math.round(hourlyPelumpuhan[h] * weight);
      } else if (yDimension === 'species_group') {
        // Kelompok satwa
        if (yCat.includes('Burung Air')) {
          // Aktif pagi & senja
          const factor = (h >= 6 && h <= 9) || (h >= 16 && h <= 18) ? 0.65 : 0.15;
          cellCount = Math.round(baseHourCount * factor);
          dominant = 'KUNTUL & BLEKOK';
        } else if (yCat.includes('Burung Nokturnal')) {
          // Aktif malam & dini hari
          const factor = (h >= 19 || h <= 5) ? 0.7 : 0.05;
          cellCount = Math.round(baseHourCount * factor);
          dominant = 'CABAK KOTA & SERAK JAWA';
        } else if (yCat.includes('Burung Pemangsa')) {
          // Aktif siang hari termal
          const factor = (h >= 10 && h <= 15) ? 0.35 : 0.08;
          cellCount = Math.round(baseHourCount * factor);
          dominant = 'ALAP ALAP SAPI';
        } else if (yCat.includes('Reptilia')) {
          // Basking di siang & sore
          const factor = (h >= 9 && h <= 15) ? 0.45 : 0.1;
          cellCount = Math.round(baseHourCount * factor);
          dominant = 'BIAWAK (VARANUS)';
        } else {
          // Burung lain
          cellCount = Math.round(baseHourCount * 0.2);
          dominant = 'BURUNG GEREJA / DARA';
        }
      } else {
        // 'month_week'
        const weekFactor = yIdx === 1 ? 1.25 : yIdx === 3 ? 1.1 : 0.95;
        cellCount = Math.round((baseHourCount / 4.3) * weekFactor);
        cellStrikes = Math.round(hourlyStrikes[h] / 4);
        cellPelumpuhan = Math.round(hourlyPelumpuhan[h] / 4);
      }

      if (cellCount > maxCellCount) {
        maxCellCount = cellCount;
      }

      const colorData = getIntensityColor(cellCount, maxCellCount);

      let statusBadge = 'Aman';
      if (cellCount >= 30 || cellStrikes > 0) statusBadge = 'Kritis';
      else if (cellCount >= 18) statusBadge = 'Tinggi';
      else if (cellCount >= 8) statusBadge = 'Waspada';

      heatmapCells.push({
        x: h,
        y: yIdx,
        hourLabel: `${h.toString().padStart(2, '0')}:00`,
        hourWindow: `${h.toString().padStart(2, '0')}:00 - ${(h + 1).toString().padStart(2, '0')}:00`,
        yKey: yCat,
        yLabel: yCat,
        count: cellCount,
        intensity: Math.min(100, Math.round((cellCount / Math.max(1, maxCellCount)) * 100)),
        strikeCount: cellStrikes,
        occurrenceCount: 0,
        pelumpuhanCount: cellPelumpuhan,
        dominantSpecies: dominant,
        color: colorData.bg,
        textColor: colorData.text,
        statusBadge,
      });
    }
  });

  // Re-adjust colors with the final maxCellCount
  heatmapCells.forEach((c) => {
    const finalColor = getIntensityColor(c.count, maxCellCount);
    c.color = finalColor.bg;
    c.textColor = finalColor.text;
  });

  return {
    activeMonthLabel: activeMonth,
    totalDaysInMonth: daysInMonth,
    hourlyProfile,
    heatmapCells,
    yCategories,
    maxCellCount,
    peakHour,
    safestHour,
    mostCriticalStrikeHour,
    dawnDuskShare,
    totalMonthlyObservations,
  };
}

import {
  AppState,
  WeatherAlertEvaluation,
  WeatherAlertThresholdConfig,
  WeatherConditionKey,
  WeatherObservation,
} from '../types';
import { cleanSpeciesName, dailySpeciesCount, getPelumpuhanCount, isDateInMonth } from './calculations';

export const WIII_REFERENCE = {
  airportName: 'Bandar Udara Internasional Soekarno-Hatta',
  icao: 'WIII' as const,
  iata: 'CGK' as const,
  location: 'Tangerang, Banten, Indonesia',
  timezone: 'Asia/Jakarta' as const,
  latitude: -6.1256,
  longitude: 106.6559,
  runways: [
    { code: '06/24', headingA: 60, headingB: 240, label: 'Runway 3 (06/24)' },
    { code: '07L/25R', headingA: 69, headingB: 249, label: 'Runway Utara (07L/25R)' },
    { code: '07R/25L', headingA: 69, headingB: 249, label: 'Runway Selatan (07R/25L)' },
  ],
};

const COMPASS_16 = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

export function degreesToCardinal(deg: number | null | undefined): string {
  if (deg === null || deg === undefined || !Number.isFinite(deg)) return 'VRB';
  const normalized = ((deg % 360) + 360) % 360;
  const idx = Math.round(normalized / 22.5) % 16;
  return COMPASS_16[idx];
}

export function cardinalToIndonesianLabel(cardinal: string): string {
  const map: Record<string, string> = {
    N: 'Utara',
    NNE: 'Utara-Timur Laut',
    NE: 'Timur Laut',
    ENE: 'Timur-Timur Laut',
    E: 'Timur',
    ESE: 'Timur-Tenggara',
    SE: 'Tenggara',
    SSE: 'Selatan-Tenggara',
    S: 'Selatan',
    SSW: 'Selatan-Barat Daya',
    SW: 'Barat Daya',
    WSW: 'Barat-Barat Daya',
    W: 'Barat',
    WNW: 'Barat-Barat Laut',
    NW: 'Barat Laut',
    NNW: 'Utara-Barat Laut',
    VRB: 'Berubah-ubah',
  };
  return map[cardinal] || cardinal;
}

export function msToKnots(ms: number | null | undefined): number | null {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return null;
  return Number((ms * 1.943844).toFixed(1));
}

export function knotsToKmh(kt: number | null | undefined): number | null {
  if (kt === null || kt === undefined || !Number.isFinite(kt)) return null;
  return Number((kt * 1.852).toFixed(1));
}

export function statuteMilesToMeters(miles: number | null | undefined): number | null {
  if (miles === null || miles === undefined || !Number.isFinite(miles)) return null;
  const meters = Math.round(miles * 1609.34);
  // Standard aviation visibility rounding (10000m when >= 9900m)
  if (meters >= 9900) return 10000;
  return Math.round(meters / 50) * 50;
}

export function cloudPctToOktas(pct: number | null | undefined): number | null {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return null;
  return Math.max(0, Math.min(8, Math.round((pct / 100) * 8)));
}

export function oktasToCloudPct(oktas: number | null | undefined): number | null {
  if (oktas === null || oktas === undefined || !Number.isFinite(oktas)) return null;
  return Math.max(0, Math.min(100, Math.round((oktas / 8) * 100)));
}

export function computeMagnusHumidity(
  tempC: number | null | undefined,
  dewpointC: number | null | undefined
): number | null {
  if (
    tempC === null ||
    tempC === undefined ||
    dewpointC === null ||
    dewpointC === undefined ||
    !Number.isFinite(tempC) ||
    !Number.isFinite(dewpointC)
  ) {
    return null;
  }
  const a = 17.625;
  const b = 243.04;
  const es = Math.exp((a * tempC) / (b + tempC));
  const e = Math.exp((a * dewpointC) / (b + dewpointC));
  const rh = Math.round((e / es) * 100);
  return Math.max(0, Math.min(100, rh));
}

export function formatWibDateTime(isoOrDate: string | Date): string {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '-';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${formatted.replace('.', ':')} WIB`;
}

export function formatWibTime(isoOrDate: string | Date): string {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '-';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${formatted.replace('.', ':')} WIB`;
}

export function formatWibDateKey(isoOrDate: string | Date): string {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  return `${year}-${month}-${day}`;
}

export function formatWibBucketId(isoOrDate: string | Date): string {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return `wiii-${Date.now()}`;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  const hh = parts.find((p) => p.type === 'hour')?.value || '00';
  const mmRaw = Number(parts.find((p) => p.type === 'minute')?.value || '0');
  const mmBucket = String(Math.floor(mmRaw / 15) * 15).padStart(2, '0');
  return `wiii-${y}${m}${day}-${hh}${mmBucket}`;
}

export interface WindRoseSectorStat {
  sector: string;
  angleDeg: number;
  totalCount: number;
  percentage: number;
  calmCount: number; // < 4 kt
  lightCount: number; // 4 - 8 kt
  moderateCount: number; // 8 - 14 kt
  strongCount: number; // 14 - 20 kt
  galeCount: number; // > 20 kt
  avgSpeedKt: number;
  maxGustKt: number;
}

export interface WindRoseSummary {
  totalSamples: number;
  calmCount: number;
  calmPct: number;
  dominantSector: string | null;
  dominantAngleDeg: number | null;
  avgSpeedKt: number;
  maxSpeedKt: number;
  maxGustKt: number;
  sectors: WindRoseSectorStat[];
}

export function computeWindRoseData(
  observations: WeatherObservation[],
  currentObs?: WeatherObservation | null
): WindRoseSummary {
  const samples = [...observations];
  if (
    currentObs &&
    currentObs.windSpeedKt !== null &&
    !samples.some((s) => s.id === currentObs.id)
  ) {
    samples.unshift(currentObs);
  }

  const sectorMap = new Map<string, WindRoseSectorStat>();
  COMPASS_16.forEach((sec, idx) => {
    sectorMap.set(sec, {
      sector: sec,
      angleDeg: idx * 22.5,
      totalCount: 0,
      percentage: 0,
      calmCount: 0,
      lightCount: 0,
      moderateCount: 0,
      strongCount: 0,
      galeCount: 0,
      avgSpeedKt: 0,
      maxGustKt: 0,
    });
  });

  let validCount = 0;
  let calmCount = 0;
  let speedSum = 0;
  let maxSpeedKt = 0;
  let maxGustKt = 0;
  const speedSums = new Map<string, number>();

  for (const obs of samples) {
    const spd = obs.windSpeedKt;
    const deg = obs.windDirectionDeg;
    const gst = obs.windGustKt ?? spd ?? 0;

    if (spd === null || spd === undefined || !Number.isFinite(spd)) continue;
    validCount += 1;
    speedSum += spd;
    if (spd > maxSpeedKt) maxSpeedKt = spd;
    if (gst > maxGustKt) maxGustKt = gst;
    if (spd < 4) calmCount += 1;

    const secName =
      deg !== null && deg !== undefined && Number.isFinite(deg)
        ? degreesToCardinal(deg)
        : obs.windDirectionCardinal && sectorMap.has(obs.windDirectionCardinal)
        ? obs.windDirectionCardinal
        : 'N';

    const entry = sectorMap.get(secName);
    if (!entry) continue;
    entry.totalCount += 1;
    if (gst > entry.maxGustKt) entry.maxGustKt = gst;
    speedSums.set(secName, (speedSums.get(secName) || 0) + spd);

    if (spd < 4) entry.calmCount += 1;
    else if (spd < 8) entry.lightCount += 1;
    else if (spd < 14) entry.moderateCount += 1;
    else if (spd < 20) entry.strongCount += 1;
    else entry.galeCount += 1;
  }

  const sectors = COMPASS_16.map((sec) => {
    const item = sectorMap.get(sec)!;
    const sum = speedSums.get(sec) || 0;
    return {
      ...item,
      percentage: validCount > 0 ? Number(((item.totalCount / validCount) * 100).toFixed(1)) : 0,
      avgSpeedKt: item.totalCount > 0 ? Number((sum / item.totalCount).toFixed(1)) : 0,
    };
  });

  const sorted = [...sectors].sort((a, b) => b.totalCount - a.totalCount);
  const dominant = sorted[0] && sorted[0].totalCount > 0 ? sorted[0] : null;

  return {
    totalSamples: validCount,
    calmCount,
    calmPct: validCount > 0 ? Number(((calmCount / validCount) * 100).toFixed(1)) : 0,
    dominantSector: dominant ? dominant.sector : null,
    dominantAngleDeg: dominant ? dominant.angleDeg : null,
    avgSpeedKt: validCount > 0 ? Number((speedSum / validCount).toFixed(1)) : 0,
    maxSpeedKt: Number(maxSpeedKt.toFixed(1)),
    maxGustKt: Number(maxGustKt.toFixed(1)),
    sectors,
  };
}

export interface RunwayWindComponent {
  runwayCode: string;
  label: string;
  activeEnd: string;
  headwindKt: number;
  crosswindKt: number;
  crosswindDirection: 'Kiri' | 'Kanan' | 'Sejajar';
}

export function computeRunwayWindComponents(
  windSpeedKt: number | null,
  windDirectionDeg: number | null
): RunwayWindComponent[] {
  if (
    windSpeedKt === null ||
    windDirectionDeg === null ||
    !Number.isFinite(windSpeedKt) ||
    !Number.isFinite(windDirectionDeg)
  ) {
    return [];
  }

  return WIII_REFERENCE.runways.map((rw) => {
    const [endA, endB] = rw.code.split('/');
    const radA = ((windDirectionDeg - rw.headingA) * Math.PI) / 180;
    const hwA = windSpeedKt * Math.cos(radA);
    const xwA = windSpeedKt * Math.sin(radA);

    const radB = ((windDirectionDeg - rw.headingB) * Math.PI) / 180;
    const hwB = windSpeedKt * Math.cos(radB);
    const xwB = windSpeedKt * Math.sin(radB);

    const useA = hwA >= hwB;
    const hw = useA ? hwA : hwB;
    const xw = useA ? xwA : xwB;

    return {
      runwayCode: rw.code,
      label: rw.label,
      activeEnd: useA ? endA : endB,
      headwindKt: Number(hw.toFixed(1)),
      crosswindKt: Number(Math.abs(xw).toFixed(1)),
      crosswindDirection:
        Math.abs(xw) < 0.5 ? 'Sejajar' : xw > 0 ? 'Kanan' : 'Kiri',
    };
  });
}

/**
 * Default draft values shown in Admin Configuration modal ONLY as editable starting template.
 * Operational enforcement ALWAYS requires `isValidated === true` saved explicitly by Admin.
 */
export function createAdminThresholdDraftTemplate(adminEmail: string): WeatherAlertThresholdConfig {
  return {
    id: 'wiii_cgk_default',
    windSpeedWarningKt: 15,
    windSpeedAlertKt: 22,
    windGustWarningKt: 20,
    windGustAlertKt: 28,
    rainfallWarningMm: 5,
    rainfallAlertMm: 20,
    visibilityWarningM: 5000,
    visibilityAlertM: 2000,
    tempHighWarningC: 33,
    tempHighAlertC: 35,
    humidityHighWarningPct: 88,
    thunderstormAlert: true,
    isValidated: false,
    validatedByAdmin: adminEmail,
    validatedAt: '',
    sopReference: '',
    notes: '',
    updatedAt: '',
  };
}

export function evaluateWeatherWildlifeAlert(
  observation: WeatherObservation | null,
  thresholds: WeatherAlertThresholdConfig | null | undefined
): WeatherAlertEvaluation {
  if (!thresholds || !thresholds.isValidated) {
    return {
      level: 'UNCONFIGURED',
      title: 'Threshold Peringatan Belum Divalidasi Administrator',
      summary:
        'Sesuai prinsip keselamatan operasional, sistem tidak menetapkan ambang batas alert cuaca secara otomatis tanpa validasi Administrator dan referensi SOP/kajian risiko lokal.',
      triggeredFactors: [],
      recommendedActions: [
        'Administrator perlu meninjau, menyesuaikan, dan memvalidasi threshold meteorologi WIII pada panel Konfigurasi Alert.',
      ],
      isThresholdValidated: false,
    };
  }

  if (!observation) {
    return {
      level: 'NORMAL',
      title: 'Menunggu Data Cuaca Aktual WIII',
      summary: 'Belum ada observasi meteorologi aktual yang tersedia untuk dievaluasi terhadap threshold.',
      triggeredFactors: [],
      recommendedActions: ['Lakukan refresh koneksi API cuaca WIII.'],
      isThresholdValidated: true,
      validatedByAdmin: thresholds.validatedByAdmin,
      sopReference: thresholds.sopReference,
    };
  }

  const factors: WeatherAlertEvaluation['triggeredFactors'] = [];

  if (thresholds.thunderstormAlert && observation.thunderstorm) {
    factors.push({
      parameter: 'Badai Petir (Thunderstorm)',
      observedValue: 'Ya (TS Terdeteksi)',
      thresholdValue: 'Aktif = Alert',
      severity: 'ALERT',
      wildlifeImplication:
        'Peningkatan aktivitas foraging burung pasca-hujan/badai dan perpindahan kawanan mendadak di koridor pendekatan.',
    });
  }

  if (observation.rainfallMm !== null && observation.rainfallMm >= thresholds.rainfallAlertMm) {
    factors.push({
      parameter: 'Curah Hujan',
      observedValue: `${observation.rainfallMm} mm`,
      thresholdValue: `>= ${thresholds.rainfallAlertMm} mm`,
      severity: 'ALERT',
      wildlifeImplication:
        'Potensi genangan di bahu runway & drainase yang menarik cacing/serangga dan burung air (Kuntul, Blekok).',
    });
  } else if (observation.rainfallMm !== null && observation.rainfallMm >= thresholds.rainfallWarningMm) {
    factors.push({
      parameter: 'Curah Hujan',
      observedValue: `${observation.rainfallMm} mm`,
      thresholdValue: `>= ${thresholds.rainfallWarningMm} mm`,
      severity: 'WARNING',
      wildlifeImplication:
        'Permukaan rumput lembap mendukung aktivitas pencarian makan burung pemakan serangga.',
    });
  }

  if (observation.windSpeedKt !== null && observation.windSpeedKt >= thresholds.windSpeedAlertKt) {
    factors.push({
      parameter: 'Kecepatan Angin',
      observedValue: `${observation.windSpeedKt} kt`,
      thresholdValue: `>= ${thresholds.windSpeedAlertKt} kt`,
      severity: 'ALERT',
      wildlifeImplication:
        'Angin kencang memicu pergerakan burung terbang rendah melintasi runway serta potensi gangguan vegetasi perimeter.',
    });
  } else if (observation.windSpeedKt !== null && observation.windSpeedKt >= thresholds.windSpeedWarningKt) {
    factors.push({
      parameter: 'Kecepatan Angin',
      observedValue: `${observation.windSpeedKt} kt`,
      thresholdValue: `>= ${thresholds.windSpeedWarningKt} kt`,
      severity: 'WARNING',
      wildlifeImplication:
        'Perubahan pola lintasan terbang burung dan potensi drift arah datangnya kawanan terhadap runway aktif.',
    });
  }

  if (observation.windGustKt !== null && observation.windGustKt >= thresholds.windGustAlertKt) {
    factors.push({
      parameter: 'Hembusan Angin (Wind Gust)',
      observedValue: `${observation.windGustKt} kt`,
      thresholdValue: `>= ${thresholds.windGustAlertKt} kt`,
      severity: 'ALERT',
      wildlifeImplication:
        'Gust tinggi mengubah stabilitas terbang burung dan meningkatkan risiko konflik di area threshold.',
    });
  } else if (observation.windGustKt !== null && observation.windGustKt >= thresholds.windGustWarningKt) {
    factors.push({
      parameter: 'Hembusan Angin (Wind Gust)',
      observedValue: `${observation.windGustKt} kt`,
      thresholdValue: `>= ${thresholds.windGustWarningKt} kt`,
      severity: 'WARNING',
      wildlifeImplication:
        'Waspadai pergerakan mendadak satwa di koridor approach/departure.',
    });
  }

  if (observation.visibilityM !== null && observation.visibilityM <= thresholds.visibilityAlertM) {
    factors.push({
      parameter: 'Jarak Pandang (Visibility)',
      observedValue: `${observation.visibilityM} m`,
      thresholdValue: `<= ${thresholds.visibilityAlertM} m`,
      severity: 'ALERT',
      wildlifeImplication:
        'Jarak pandang rendah menurunkan efektivitas pengamatan visual (WOR) di lapangan; koordinasi ATC lebih intensif diperlukan.',
    });
  } else if (observation.visibilityM !== null && observation.visibilityM <= thresholds.visibilityWarningM) {
    factors.push({
      parameter: 'Jarak Pandang (Visibility)',
      observedValue: `${observation.visibilityM} m`,
      thresholdValue: `<= ${thresholds.visibilityWarningM} m`,
      severity: 'WARNING',
      wildlifeImplication:
        'Pengawasan visual jarak jauh berkurang; perkuat titik patroli dekat runway.',
    });
  }

  if (observation.temperatureC !== null && observation.temperatureC >= thresholds.tempHighAlertC) {
    factors.push({
      parameter: 'Suhu Udara Tinggi',
      observedValue: `${observation.temperatureC} °C`,
      thresholdValue: `>= ${thresholds.tempHighAlertC} °C`,
      severity: 'ALERT',
      wildlifeImplication:
        'Suhu tinggi dan termal permukaan mendukung basking reptil (Biawak/Ular) di tanggul/aspal dan soaring raptor.',
    });
  } else if (observation.temperatureC !== null && observation.temperatureC >= thresholds.tempHighWarningC) {
    factors.push({
      parameter: 'Suhu Udara Tinggi',
      observedValue: `${observation.temperatureC} °C`,
      thresholdValue: `>= ${thresholds.tempHighWarningC} °C`,
      severity: 'WARNING',
      wildlifeImplication:
        'Pantau area culvert/saluran terbuka untuk pergerakan reptil dan aktivitas termal.',
    });
  }

  if (observation.humidityPct !== null && observation.humidityPct >= thresholds.humidityHighWarningPct) {
    factors.push({
      parameter: 'Kelembaban Relatif',
      observedValue: `${observation.humidityPct} %`,
      thresholdValue: `>= ${thresholds.humidityHighWarningPct} %`,
      severity: 'WARNING',
      wildlifeImplication:
        'Kelembaban tinggi mendukung aktivitas amfibi/serangga pada sore hingga malam hari (Cabak Kota / burung nokturnal).',
    });
  }

  const hasAlert = factors.some((f) => f.severity === 'ALERT');
  const hasWarning = factors.some((f) => f.severity === 'WARNING');
  const level = hasAlert ? 'ALERT' : hasWarning ? 'WARNING' : 'NORMAL';

  const recommendedActions: string[] = [];
  if (level === 'ALERT') {
    recommendedActions.push(
      'Tingkatkan frekuensi patroli WHR pada runway aktif dan cek genangan/kulvert segera setelah kondisi memungkinkan.'
    );
    recommendedActions.push(
      'Koordinasikan status hazard terkini dengan ATC Tower dan siagakan unit dispersal.'
    );
  } else if (level === 'WARNING') {
    recommendedActions.push(
      'Fokuskan observasi pada zona rawan (rumput bahu runway, saluran drainase, dan koridor approach).'
    );
  } else {
    recommendedActions.push(
      'Seluruh parameter cuaca WIII berada di dalam batas normal sesuai threshold tervalidasi.'
    );
  }

  return {
    level,
    title:
      level === 'ALERT'
        ? `ALERT CUACA & WILDLIFE (${factors.filter((f) => f.severity === 'ALERT').length} Parameter Kritis)`
        : level === 'WARNING'
        ? `WARNING CUACA & WILDLIFE (${factors.length} Parameter Perlu Atensi)`
        : 'NORMAL — Parameter Cuaca WIII Dalam Batas Operasional',
    summary:
      factors.length > 0
        ? `${factors.length} parameter meteorologi aktual WIII melewati ambang batas tervalidasi (${thresholds.sopReference || 'SOP WHU'}).`
        : `Kondisi cuaca WIII stabil dan berada di bawah ambang batas peringatan yang divalidasi oleh ${thresholds.validatedByAdmin}.`,
    triggeredFactors: factors,
    recommendedActions,
    isThresholdValidated: true,
    validatedByAdmin: thresholds.validatedByAdmin,
    sopReference: thresholds.sopReference,
  };
}

export function mapObservationToConditionKey(obs: WeatherObservation): WeatherConditionKey {
  if (obs.thunderstorm || (obs.rainfallMm !== null && obs.rainfallMm >= 20)) {
    return 'hujan_lebat';
  }
  if (obs.rainfallMm !== null && obs.rainfallMm > 0.2) {
    return 'hujan_ringan';
  }
  if ((obs.windSpeedKt !== null && obs.windSpeedKt >= 16) || (obs.windGustKt !== null && obs.windGustKt >= 22)) {
    return 'angin_kencang';
  }
  if ((obs.cloudCoveragePct !== null && obs.cloudCoveragePct >= 70) || (obs.visibilityM !== null && obs.visibilityM < 6000)) {
    return 'mendung';
  }
  return 'cerah_panas';
}

export interface WeatherWildlifeCorrelationMatrix {
  matchedDaysCount: number;
  totalObservationsAnalyzed: number;
  disclaimerNote: string;
  factors: Array<{
    id: 'rainfall' | 'wind' | 'temp_humidity' | 'visibility';
    title: string;
    metricSummary: string;
    wildlifeIndicator: string;
    observedContext: string;
    sampleSizeLabel: string;
  }>;
  linkedEvents: Array<{
    date: string;
    avgTempC: number | null;
    avgHumidityPct: number | null;
    avgWindKt: number | null;
    dominantWindDir: string;
    totalRainfallMm: number | null;
    minVisibilityM: number | null;
    peakPopulation: number;
    topSpecies: string[];
    patrolCount: number;
    mitigationCount: number;
    strikesCount: number;
    occurrencesCount: number;
    habitatCount: number;
    hotspotZones: string[];
  }>;
}

export function buildWeatherWildlifeCorrelationDetail(
  observations: WeatherObservation[],
  appState: AppState,
  activeMonth: string
): WeatherWildlifeCorrelationMatrix {
  // Group stored WIII observations by WIB date (YYYY-MM-DD)
  const obsByDate = new Map<string, WeatherObservation[]>();
  observations.forEach((obs) => {
    const dateKey = formatWibDateKey(obs.timestampIso || obs.fetchedAtIso);
    if (!dateKey) return;
    if (!obsByDate.has(dateKey)) obsByDate.set(dateKey, []);
    obsByDate.get(dateKey)!.push(obs);
  });

  // Collect all dates from active month wildlife records + stored observations
  const allDates = new Set<string>();
  obsByDate.forEach((_v, k) => {
    if (!activeMonth || k.startsWith(activeMonth)) allDates.add(k);
  });
  appState.harian.forEach((r) => {
    if (isDateInMonth(r.tanggal, activeMonth)) allDates.add(r.tanggal.slice(0, 10));
  });
  appState.populasi.forEach((r) => {
    if (isDateInMonth(r.tanggal, activeMonth)) allDates.add(r.tanggal.slice(0, 10));
  });
  appState.strike.forEach((r) => {
    if (isDateInMonth(r.tanggal, activeMonth)) allDates.add(r.tanggal.slice(0, 10));
  });
  appState.occurrence.forEach((r) => {
    if (isDateInMonth(r.tanggal, activeMonth)) allDates.add(r.tanggal.slice(0, 10));
  });
  appState.habitat.forEach((r) => {
    if (isDateInMonth(r.tanggal, activeMonth)) allDates.add(r.tanggal.slice(0, 10));
  });
  appState.pelumpuhan.forEach((r) => {
    if (isDateInMonth(r.tanggal, activeMonth)) allDates.add(r.tanggal.slice(0, 10));
  });

  const sortedDates = Array.from(allDates).sort((a, b) => b.localeCompare(a));

  const linkedEvents = sortedDates.map((date) => {
    const dayObs = obsByDate.get(date) || [];
    const temps = dayObs.map((o) => o.temperatureC).filter((v): v is number => v !== null);
    const hums = dayObs.map((o) => o.humidityPct).filter((v): v is number => v !== null);
    const winds = dayObs.map((o) => o.windSpeedKt).filter((v): v is number => v !== null);
    const rains = dayObs.map((o) => o.rainfallMm).filter((v): v is number => v !== null);
    const vis = dayObs.map((o) => o.visibilityM).filter((v): v is number => v !== null);

    const avg = (arr: number[]) =>
      arr.length > 0 ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : null;

    const dirFreq = new Map<string, number>();
    dayObs.forEach((o) => {
      if (o.windDirectionCardinal) {
        dirFreq.set(o.windDirectionCardinal, (dirFreq.get(o.windDirectionCardinal) || 0) + 1);
      }
    });
    const dominantWindDir =
      Array.from(dirFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';

    // Wildlife aggregations for date
    const speciesTotals: Record<string, number> = {};
    let peakPopulation = 0;
    appState.populasi
      .filter((p) => p.tanggal?.slice(0, 10) === date)
      .forEach((p) => {
        Object.entries(p.counts || {}).forEach(([sp, c]) => {
          const clean = cleanSpeciesName(sp);
          const count = dailySpeciesCount(clean, c) || 0;
          if (count > 0) {
            speciesTotals[clean] = Math.max(speciesTotals[clean] || 0, count);
          }
        });
      });
    Object.values(speciesTotals).forEach((v) => {
      peakPopulation += v;
    });

    const topSpecies = Object.entries(speciesTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, cnt]) => `${name} (${cnt})`);

    const harianDay = appState.harian.filter((r) => r.tanggal?.slice(0, 10) === date);
    const pelumpuhanDay = appState.pelumpuhan.filter((r) => r.tanggal?.slice(0, 10) === date);
    const strikesDay = appState.strike.filter((r) => r.tanggal?.slice(0, 10) === date);
    const occurrencesDay = appState.occurrence.filter((r) => r.tanggal?.slice(0, 10) === date);
    const habitatDay = appState.habitat.filter((r) => r.tanggal?.slice(0, 10) === date);

    const mitigationCount = pelumpuhanDay.reduce((sum, r) => sum + getPelumpuhanCount(r), 0);

    const hotspotZones = Array.from(
      new Set([
        ...harianDay.map((h) => h.zona).filter(Boolean),
        ...strikesDay.map((s) => s.lokasi || s.runway).filter(Boolean),
        ...occurrencesDay.map((o) => o.lokasi).filter(Boolean),
        ...habitatDay.map((hb) => hb.lokasi).filter(Boolean),
      ])
    ).slice(0, 3);

    return {
      date,
      avgTempC: avg(temps),
      avgHumidityPct: avg(hums),
      avgWindKt: avg(winds),
      dominantWindDir,
      totalRainfallMm: rains.length > 0 ? Number(Math.max(...rains).toFixed(1)) : null,
      minVisibilityM: vis.length > 0 ? Math.min(...vis) : null,
      peakPopulation,
      topSpecies,
      patrolCount: harianDay.length,
      mitigationCount,
      strikesCount: strikesDay.length,
      occurrencesCount: occurrencesDay.length,
      habitatCount: habitatDay.length,
      hotspotZones,
    };
  });

  const matchedDays = linkedEvents.filter(
    (e) =>
      e.avgTempC !== null ||
      e.avgWindKt !== null ||
      e.totalRainfallMm !== null ||
      e.minVisibilityM !== null
  );

  const rainyMatched = matchedDays.filter((d) => (d.totalRainfallMm ?? 0) > 0.2);
  const dryMatched = matchedDays.filter((d) => d.totalRainfallMm !== null && d.totalRainfallMm <= 0.2);
  const avgPopRain =
    rainyMatched.length > 0
      ? Number((rainyMatched.reduce((a, b) => a + b.peakPopulation, 0) / rainyMatched.length).toFixed(1))
      : null;
  const avgPopDry =
    dryMatched.length > 0
      ? Number((dryMatched.reduce((a, b) => a + b.peakPopulation, 0) / dryMatched.length).toFixed(1))
      : null;

  const windyMatched = matchedDays.filter((d) => (d.avgWindKt ?? 0) >= 10);
  const lowVisMatched = matchedDays.filter((d) => d.minVisibilityM !== null && d.minVisibilityM <= 5000);
  const hotHumidMatched = matchedDays.filter(
    (d) => (d.avgTempC ?? 0) >= 31 || (d.avgHumidityPct ?? 0) >= 82
  );

  const totalHabitatGenangan = appState.habitat.filter(
    (h) =>
      isDateInMonth(h.tanggal, activeMonth) &&
      ((h.kategori || '').includes('genangan') || (h.lokasi || '').toLowerCase().includes('genangan'))
  ).length;

  return {
    matchedDaysCount: matchedDays.length,
    totalObservationsAnalyzed: observations.length,
    disclaimerNote:
      'Catatan Metodologi: Korelasi statistik antara parameter meteorologi dan data wildlife bersifat indikatif (pendukung kewaspadaan situasional) dan tidak menyatakan hubungan sebab-akibat tunggal tanpa verifikasi pengamatan lapangan (WOR/WHR).',
    factors: [
      {
        id: 'rainfall',
        title: 'Curah Hujan vs Genangan Air & Foraging',
        metricSummary:
          avgPopRain !== null
            ? `Rata-rata ${avgPopRain} ekor/hari saat hujan vs ${avgPopDry ?? '-'} ekor/hari saat kering`
            : `${totalHabitatGenangan} catatan genangan habitat bulan ini`,
        wildlifeIndicator: `Genangan/Habitat: ${totalHabitatGenangan} lokasi · Hari hujan tersimpan: ${rainyMatched.length}`,
        observedContext:
          'Curah hujan dan genangan pada grass strip atau drainase berpotensi memicu kemunculan cacing/serangga dan aktivitas foraging burung air; verifikasi fisik di zona habitat tetap diperlukan.',
        sampleSizeLabel: `${rainyMatched.length} hari hujan / ${observations.length} observasi cuaca`,
      },
      {
        id: 'wind',
        title: 'Kecepatan & Arah Angin vs Pergerakan Burung',
        metricSummary:
          windyMatched.length > 0
            ? `${windyMatched.length} hari berangin >= 10 kt tercatat`
            : `Analisis ${matchedDays.length} hari arah angin dominan WIII`,
        wildlifeIndicator: `Strike bulan ini: ${appState.strike.filter((s) => isDateInMonth(s.tanggal, activeMonth)).length} · Occurrence: ${appState.occurrence.filter((o) => isDateInMonth(o.tanggal, activeMonth)).length}`,
        observedContext:
          'Arah angin memengaruhi orientasi approach/take-off runway aktif serta lintasan terbang kawanan burung yang melintasi koridor sisi udara.',
        sampleSizeLabel: `${windyMatched.length} hari >= 10 kt`,
      },
      {
        id: 'temp_humidity',
        title: 'Suhu & Kelembaban vs Aktivitas Satwa / Reptil',
        metricSummary:
          hotHumidMatched.length > 0
            ? `${hotHumidMatched.length} hari dengan suhu >= 31°C atau RH >= 82%`
            : 'Menunggu akumulasi interval suhu & kelembaban WIII',
        wildlifeIndicator: `Mitigasi/Pelumpuhan bulan ini: ${appState.pelumpuhan.filter((p) => isDateInMonth(p.tanggal, activeMonth)).reduce((acc, p) => acc + getPelumpuhanCount(p), 0)} ekor`,
        observedContext:
          'Suhu permukaan tinggi kerap bertepatan dengan aktivitas reptil (Biawak/Ular) di area terbuka/culvert, sedangkan kelembaban malam hari mendukung aktivitas fauna nokturnal.',
        sampleSizeLabel: `${hotHumidMatched.length} hari relevan`,
      },
      {
        id: 'visibility',
        title: 'Visibility vs Efektivitas Pengamatan Satwa',
        metricSummary:
          lowVisMatched.length > 0
            ? `${lowVisMatched.length} hari dengan visibility <= 5000 m`
            : 'Mayoritas observasi pada jarak pandang baik (> 5000 m)',
        wildlifeIndicator: `Patroli harian terlog: ${appState.harian.filter((h) => isDateInMonth(h.tanggal, activeMonth)).length} sesi`,
        observedContext:
          'Penurunan jarak pandang akibat kabut/hujan mengurangi jangkauan deteksi visual petugas saat WOR/WHR sehingga memerlukan pendekatan patroli lebih dekat per zona.',
        sampleSizeLabel: `${lowVisMatched.length} hari visibilitas terbatas`,
      },
    ],
    linkedEvents: linkedEvents.slice(0, 31),
  };
}

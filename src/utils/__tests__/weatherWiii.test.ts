import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWeatherWildlifeCorrelationDetail,
  cloudPctToOktas,
  computeMagnusHumidity,
  computeRunwayWindComponents,
  computeWindRoseData,
  createAdminThresholdDraftTemplate,
  degreesToCardinal,
  evaluateWeatherWildlifeAlert,
  formatWibBucketId,
  formatWibDateKey,
  formatWibDateTime,
  knotsToKmh,
  msToKnots,
  oktasToCloudPct,
  statuteMilesToMeters,
} from '../weatherWiii';
import { AppState, DEFAULT_OFFICERS, WeatherObservation } from '../../types';

function createObs(overrides: Partial<WeatherObservation> = {}): WeatherObservation {
  return {
    id: 'wiii-20260928-1000',
    icao: 'WIII',
    iata: 'CGK',
    airportName: 'Soekarno-Hatta International Airport',
    location: 'Tangerang, Banten, Indonesia',
    timezone: 'Asia/Jakarta',
    timestampIso: '2026-09-28T03:00:00.000Z', // 10:00 WIB
    observedAtWib: '28 Sep 2026 10:00 WIB',
    fetchedAtIso: '2026-09-28T03:01:00.000Z',
    fetchedAtWib: '28 Sep 2026 10:01 WIB',
    temperatureC: 30,
    dewpointC: 23,
    humidityPct: 67,
    windSpeedKt: 10,
    windDirectionDeg: 70,
    windDirectionCardinal: 'ENE',
    windGustKt: 14,
    rainfallMm: 0,
    visibilityM: 10000,
    visibilityKm: 10,
    cloudCoveragePct: 38,
    cloudOktas: 3,
    pressureHpa: 1011,
    weatherCondition: 'Cerah Berawan',
    weatherDescriptionId: 'Cerah Berawan',
    thunderstorm: false,
    source: 'BMKG',
    sourceDetail: 'BMKG (Pajang/CGK) + METAR WIII',
    connectionStatus: 'connected',
    ...overrides,
  };
}

describe('weatherWiii unit conversions & compass helpers', () => {
  it('converts wind direction degrees to 16-point cardinal accurately', () => {
    assert.equal(degreesToCardinal(0), 'N');
    assert.equal(degreesToCardinal(360), 'N');
    assert.equal(degreesToCardinal(68), 'ENE');
    assert.equal(degreesToCardinal(245), 'WSW');
    assert.equal(degreesToCardinal(null), 'VRB');
  });

  it('converts m/s to knots and knots to km/h', () => {
    assert.equal(msToKnots(10), 19.4);
    assert.equal(knotsToKmh(10), 18.5);
    assert.equal(msToKnots(null), null);
  });

  it('converts statute miles to aviation rounded meters & cloud pct to oktas', () => {
    assert.equal(statuteMilesToMeters(10), 10000);
    assert.equal(statuteMilesToMeters(3), 4850);
    assert.equal(cloudPctToOktas(50), 4);
    assert.equal(cloudPctToOktas(100), 8);
    assert.equal(oktasToCloudPct(6), 75);
  });

  it('computes relative humidity via Magnus formula within [0, 100]', () => {
    const rh = computeMagnusHumidity(30, 24);
    assert.ok(rh !== null && rh >= 68 && rh <= 73);
    assert.equal(computeMagnusHumidity(30, 30), 100);
    assert.equal(computeMagnusHumidity(null, 24), null);
  });
});

describe('Asia/Jakarta (WIB) timestamp & bucket formatters', () => {
  it('formats UTC ISO timestamp strictly in WIB (UTC+7)', () => {
    const iso = '2026-09-28T03:17:00.000Z'; // 10:17 WIB
    assert.equal(formatWibDateKey(iso), '2026-09-28');
    assert.equal(formatWibBucketId(iso), 'wiii-20260928-1015');
    assert.ok(formatWibDateTime(iso).includes('WIB'));
  });
});

describe('Wind Rose & CGK Runway wind components', () => {
  it('aggregates 16 wind sectors and speed bins cleanly', () => {
    const samples: WeatherObservation[] = [
      createObs({ id: '1', windSpeedKt: 3, windDirectionDeg: 70 }),
      createObs({ id: '2', windSpeedKt: 11, windDirectionDeg: 70, windGustKt: 17 }),
      createObs({ id: '3', windSpeedKt: 18, windDirectionDeg: 250, windGustKt: 24 }),
    ];
    const rose = computeWindRoseData(samples);
    assert.equal(rose.totalSamples, 3);
    assert.equal(rose.calmCount, 1);
    assert.equal(rose.dominantSector, 'ENE');
    assert.equal(rose.maxGustKt, 24);
    const ene = rose.sectors.find((s) => s.sector === 'ENE')!;
    assert.equal(ene.calmCount, 1);
    assert.equal(ene.moderateCount, 1);
  });

  it('computes headwind and crosswind across CGK runways 06/24, 07L/25R, 07R/25L', () => {
    const components = computeRunwayWindComponents(10, 69);
    assert.equal(components.length, 3);
    const r07l = components.find((r) => r.runwayCode === '07L/25R')!;
    assert.equal(r07l.activeEnd, '07L');
    assert.equal(r07l.headwindKt, 10);
    assert.equal(r07l.crosswindKt, 0);
    assert.equal(r07l.crosswindDirection, 'Sejajar');
  });
});

describe('Weather-based Wildlife Alert validation & threshold logic', () => {
  it('returns UNCONFIGURED when threshold config is missing or not validated by Admin', () => {
    const obs = createObs({ thunderstorm: true, windSpeedKt: 35 });
    const unconf1 = evaluateWeatherWildlifeAlert(obs, null);
    assert.equal(unconf1.level, 'UNCONFIGURED');
    assert.equal(unconf1.isThresholdValidated, false);

    const draft = createAdminThresholdDraftTemplate('donjuanwh@gmail.com');
    const unconf2 = evaluateWeatherWildlifeAlert(obs, draft);
    assert.equal(unconf2.level, 'UNCONFIGURED');
  });

  it('evaluates NORMAL, WARNING, and ALERT strictly once validated by Admin', () => {
    const validated = {
      ...createAdminThresholdDraftTemplate('donjuanwh@gmail.com'),
      isValidated: true,
      sopReference: 'SOP-WHU-WIII-2026',
      validatedAt: '2026-09-28T03:00:00.000Z',
    };

    const normalRes = evaluateWeatherWildlifeAlert(createObs(), validated);
    assert.equal(normalRes.level, 'NORMAL');
    assert.equal(normalRes.isThresholdValidated, true);

    const warnRes = evaluateWeatherWildlifeAlert(
      createObs({ windSpeedKt: 16, rainfallMm: 6 }),
      validated
    );
    assert.equal(warnRes.level, 'WARNING');
    assert.equal(warnRes.triggeredFactors.length, 2);

    const alertRes = evaluateWeatherWildlifeAlert(
      createObs({ thunderstorm: true, visibilityM: 1500 }),
      validated
    );
    assert.equal(alertRes.level, 'ALERT');
    assert.ok(alertRes.triggeredFactors.some((f) => f.parameter.includes('Badai Petir')));
  });
});

describe('Weather & Wildlife Correlation Matrix', () => {
  it('links stored WIII observations with daily wildlife records and enforces non-causation note', () => {
    const emptyState: AppState = {
      harian: [
        {
          id: 'h-1',
          no: 1,
          tanggal: '2026-09-28',
          dinas: 'Pagi',
          jam: '09:00',
          pelaksana: 'Petugas A',
          lokasi: 'Grass Strip Rwy 07L',
          zona: 'Runway 07L/25R',
          jenis_kegiatan: 'Patroli',
          uraian_kegiatan: 'Patroli area genangan',
          jumlah_temuan: 4,
          spesies: 'Kuntul Kerbau',
          tindak_lanjut: 'Pengusiran',
          status: 'Terkirim',
        } as any,
      ],
      pelumpuhan: [],
      strike: [],
      occurrence: [],
      habitat: [
        {
          id: 'hab-1',
          no: 1,
          tanggal: '2026-09-28',
          lokasi: 'Genangan sisi selatan',
          kategori: 'genangan_air',
          kondisi: 'Sedang',
          status: 'Terkirim',
        } as any,
      ],
      populasi: [
        {
          id: 'pop-1',
          tanggal: '2026-09-28',
          counts: {
            'Kuntul Kerbau': { pagi_awal: 12, pagi_akhir: 8, malam_awal: null, malam_akhir: null },
          },
        },
      ],
      officers: DEFAULT_OFFICERS,
    };

    const obsList = [createObs({ rainfallMm: 12.5, windSpeedKt: 14 })];
    const corr = buildWeatherWildlifeCorrelationDetail(obsList, emptyState, '2026-09');
    assert.equal(corr.matchedDaysCount, 1);
    assert.equal(corr.factors.length, 4);
    assert.ok(corr.disclaimerNote.includes('tidak menyatakan hubungan sebab-akibat'));
    assert.equal(corr.linkedEvents[0].date, '2026-09-28');
    assert.equal(corr.linkedEvents[0].peakPopulation, 12);
    assert.equal(corr.linkedEvents[0].patrolCount, 1);
  });
});

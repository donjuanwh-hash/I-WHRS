import test from 'node:test';
import assert from 'node:assert/strict';
import {
  geoJsonCoordToLatLng,
  geoJsonGeometryToLeafletLatLngs,
  latLngToGeoJsonCoord,
} from '../kkopGeo';
import {
  OPERATIONAL_ZONES_CATALOG,
  UNASSIGNED_ZONE_META,
  computeOperationalZoneAnalytics,
  detectPrimaryZoneFromCoordinate,
  findSubareaByIdOrText,
  resolveRecordAllZones,
  resolveRecordPrimaryZone,
  resolveZoneIdFromLegacyText,
  validateOperationalZoneGeoJson,
} from '../operationalZones';
import type { AppState, OperationalZonePolygon } from '../../types';

// Sample synthetic WGS84 test polygons strictly for unit tests (never shipped as production boundaries)
const TEST_ZONE_1_POLYGON: OperationalZonePolygon = {
  id: 'test-z1',
  zone_id: 'ZONA_1',
  zone_name: 'ZONA 1 – RUNWAY 1 (07R/25L)',
  operational_category: 'Runway Corridor',
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [106.64, -6.135],
        [106.67, -6.135],
        [106.67, -6.125],
        [106.64, -6.125],
        [106.64, -6.135],
      ],
    ],
  },
  sumber_dokumen: {
    nomor: 'TEST-DOC-01',
    tanggal: '2026-01-01',
  },
  versi: 'v1-test',
  aktif: true,
};

const TEST_ZONE_2_POLYGON: OperationalZonePolygon = {
  id: 'test-z2',
  zone_id: 'ZONA_2',
  zone_name: 'ZONA 2 – RUNWAY 2 (07L/25R)',
  operational_category: 'Runway Corridor',
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [106.64, -6.115],
        [106.67, -6.115],
        [106.67, -6.105],
        [106.64, -6.105],
        [106.64, -6.115],
      ],
    ],
  },
  sumber_dokumen: {
    nomor: 'TEST-DOC-01',
    tanggal: '2026-01-01',
  },
  versi: 'v1-test',
  aktif: true,
};

test('Single GeoJSON [lng, lat] <-> Leaflet [lat, lng] coordinate conversion utility', () => {
  const geoCoord = [106.6559, -6.1256];
  const leafletLatLng = geoJsonCoordToLatLng(geoCoord);
  assert.deepEqual(leafletLatLng, [-6.1256, 106.6559]);

  const roundTrip = latLngToGeoJsonCoord(leafletLatLng[0], leafletLatLng[1]);
  assert.deepEqual(roundTrip, geoCoord);

  const leafletRings = geoJsonGeometryToLeafletLatLngs(TEST_ZONE_1_POLYGON.geometry) as [
    number,
    number,
  ][][];
  assert.equal(leafletRings.length, 1);
  assert.deepEqual(leafletRings[0][0], [-6.135, 106.64]);
});

test('Master 6 Operational Zones catalog preserves exact InJourney colors & non-risk operational naming', () => {
  assert.equal(OPERATIONAL_ZONES_CATALOG.length, 6);
  const colors = Object.fromEntries(OPERATIONAL_ZONES_CATALOG.map((z) => [z.zone_id, z.color]));
  assert.equal(colors.ZONA_1, '#79CDD0');
  assert.equal(colors.ZONA_2, '#FCB040');
  assert.equal(colors.ZONA_3, '#A2C02F');
  assert.equal(colors.ZONA_4, '#F26657');
  assert.equal(colors.ZONA_5, '#2878A8');
  assert.equal(colors.ZONA_6, '#267D78');
});

test('GPS point-in-polygon maps 1 point -> 1 primary zone and refuses to guess out-of-bounds or missing polygons', () => {
  const insideZ1 = detectPrimaryZoneFromCoordinate(
    -6.13,
    106.655,
    [TEST_ZONE_1_POLYGON, TEST_ZONE_2_POLYGON]
  );
  assert.equal(insideZ1.zone_id, 'ZONA_1');
  assert.equal(insideZ1.assigned_by, 'gps_polygon');

  const insideZ2 = detectPrimaryZoneFromCoordinate(
    -6.11,
    106.655,
    [TEST_ZONE_1_POLYGON, TEST_ZONE_2_POLYGON]
  );
  assert.equal(insideZ2.zone_id, 'ZONA_2');
  assert.equal(insideZ2.assigned_by, 'gps_polygon');

  // Out-of-bounds coordinate must resolve explicitly to UNASSIGNED / Unassigned Zone
  const outOfBounds = detectPrimaryZoneFromCoordinate(
    -6.25,
    106.8,
    [TEST_ZONE_1_POLYGON, TEST_ZONE_2_POLYGON]
  );
  assert.equal(outOfBounds.zone_id, 'UNASSIGNED');
  assert.equal(outOfBounds.zone_name, UNASSIGNED_ZONE_META.zone_name);
  assert.equal(outOfBounds.assigned_by, 'unassigned');

  // Empty approved polygon list must also return UNASSIGNED rather than guessing
  const noPolygons = detectPrimaryZoneFromCoordinate(-6.13, 106.655, []);
  assert.equal(noPolygons.zone_id, 'UNASSIGNED');
  assert.equal(noPolygons.zone_name, 'Unassigned Zone');

  // Record with out-of-bounds GPS and no explicit zone_id stays UNASSIGNED even if polygons exist
  const unassignedRec = resolveRecordPrimaryZone(
    { latitude: -6.25, longitude: 106.8, lokasi: '' },
    [TEST_ZONE_1_POLYGON]
  );
  assert.equal(unassignedRec.zone_id, 'UNASSIGNED');
});

test('Legacy airside text & subarea keywords normalize deterministically to Zona 1-6', () => {
  assert.equal(resolveZoneIdFromLegacyText('Runway 07R/25L Taxiway SC3'), 'ZONA_1');
  assert.equal(resolveZoneIdFromLegacyText('Runway 2 / N4'), 'ZONA_2');
  assert.equal(resolveZoneIdFromLegacyText('Runway 06/24 Taxiway NP3 M8 N7M'), 'ZONA_3');
  assert.equal(resolveZoneIdFromLegacyText('Koridor Taxiway East Cross'), 'ZONA_4');
  assert.equal(resolveZoneIdFromLegacyText('TOD M1 dekat Main Fire Station'), 'ZONA_5');
  assert.equal(resolveZoneIdFromLegacyText('GMF & Pertamina SHIPS Apron J'), 'ZONA_5');
  assert.equal(resolveZoneIdFromLegacyText('Apron B Terminal 2 dan Area Kargo'), 'ZONA_6');
  assert.equal(resolveZoneIdFromLegacyText('Lokasi tidak dikenal di luar bandara'), 'UNASSIGNED');

  // Subarea specificity (TOD M1 must map to Zona 5 Z5-07, NOT Zona 3 M1)
  const todSub = findSubareaByIdOrText(undefined, 'Patroli sekitar TOD M1');
  assert.equal(todSub?.zone_id, 'ZONA_5');
  assert.equal(todSub?.subarea_id, 'Z5-07');

  const np3Sub = findSubareaByIdOrText(undefined, 'Taxiway NP3');
  assert.equal(np3Sub?.zone_id, 'ZONA_3');
  assert.equal(np3Sub?.subarea_id, 'Z3-02');

  // Multi-zone daily patrol record
  const multiZones = resolveRecordAllZones({
    zona: 'ZONA 1 – RUNWAY 1 (07R/25L), ZONA 4 – WEST CROSS / EAST CROSS',
  });
  assert.deepEqual(multiZones.sort(), ['ZONA_1', 'ZONA_4']);
});

test('GeoJSON validator accepts valid WGS84 FeatureCollection and rejects non-WGS84 or invalid geometry', () => {
  const validGeoJson = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { zone_id: 'ZONA_1', keterangan: 'Runway 1 Official' },
        geometry: TEST_ZONE_1_POLYGON.geometry,
      },
    ],
  };
  const ok = validateOperationalZoneGeoJson(validGeoJson);
  assert.equal(ok.valid, true);
  assert.equal(ok.features.length, 1);
  assert.equal(ok.features[0].zone_id, 'ZONA_1');

  const invalidOutOfWgs84 = validateOperationalZoneGeoJson({
    type: 'Feature',
    properties: { zone_id: 'ZONA_1' },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [200, 10],
          [201, 10],
          [201, 11],
          [200, 10],
        ],
      ],
    },
  });
  assert.equal(invalidOutOfWgs84.valid, false);
  assert.ok(invalidOutOfWgs84.errors.length > 0);
});

test('computeOperationalZoneAnalytics aggregates WOR/WHR/WSR per zone, species filters, and uncovered subareas', () => {
  const mockState: AppState = {
    harian: [
      {
        id: 'h1',
        tanggal: '2026-09-20',
        shift: 'Dinas Pagi 08.00 - 20.00',
        jenis_patroli: 'Patroli Awal',
        waktu: '08:30',
        zona: 'ZONA 1 – RUNWAY 1 (07R/25L)',
        zone_id: 'ZONA_1',
        subarea_id: 'Z1-01',
        subarea_name: 'Runway 1 (07R/25L)',
        temuan: '12 ekor Kuntul di bahu runway',
        risiko_awal_p: 3,
        risiko_awal_s: 3,
        risiko_awal: '9 - Medium',
        tindak_lanjut: 'Dispersal sirene',
        kriteria: 'Safe',
        risiko_akhir_p: 1,
        risiko_akhir_s: 2,
        risiko_akhir: '2 - Low',
        status: 'Closed',
        pic: 'Petugas A',
      },
    ],
    pelumpuhan: [
      {
        id: 'p1',
        tanggal: '2026-09-20',
        lokasi: 'TOD M1',
        zone_id: 'ZONA_5',
        subarea_id: 'Z5-07',
        subarea_name: 'TOD M1',
        jenis_satwa: 'BIAWAK',
        jumlah: 2,
        metode: 'Snare Pole',
        status_akhir: 'Diserahkan ke BKSDA',
        risiko_awal_p: 3,
        risiko_awal_s: 2,
        risiko_awal: '6 - Medium',
        tindak_lanjut: 'Relokasi',
        kriteria: 'Safe Condition',
        risiko_akhir_p: 1,
        risiko_akhir_s: 1,
        risiko_akhir: '1 - Low',
        status: 'Closed',
        petugas: 'Petugas B',
      },
    ],
    populasi: [],
    strike: [
      {
        id: 's1',
        nomor: 'WSR-2026-001',
        tanggal: '2026-09-21',
        waktu: '14:15',
        waktu_terkonfirmasi: 'Terkonfirmasi',
        waktu_tindakan_awal: 'Terkonfirmasi',
        maskapai: 'Garuda',
        aircraft_type: 'B737',
        rute: 'CGK-DPS',
        lokasi: 'Runway 07L/25R',
        runway: '07L/25R',
        zone_id: 'ZONA_2',
        fase: 'Landing',
        jenis_satwa: 'Kuntul',
        kerusakan: 'No',
        jenis_sampel: 'Bulu',
        jumlah_sampel: '1',
        deskripsi_kerusakan: '-',
        tindakan_awal: 'Sweep runway',
        keterangan: '-',
        personel: 'Petugas C',
      },
    ],
    occurrence: [
      {
        id: 'o1',
        nomor: 'WHR-2026-001',
        tanggal: '2026-09-22',
        waktu: '10:00',
        sumber: 'ATC',
        jenis: 'Blekok Sawah',
        jumlah: '5',
        lokasi: 'Apron B Terminal 2',
        zone_id: 'ZONA_6',
        tindakan: 'Dispersal',
        hasil: 'Steril',
        personel: 'Petugas D',
      },
    ],
    habitat: [],
    patrolSessions: [],
    operationalZonePolygons: [TEST_ZONE_1_POLYGON],
  };

  const bundle = computeOperationalZoneAnalytics(mockState, {
    zoneFilter: 'ALL',
    periodFilter: 'Tahunan',
    referenceDate: '2026-09-30',
    speciesFilter: 'ALL',
    incidentTypeFilter: 'ALL',
  });

  const z1 = bundle.zones.find((z) => z.zone_id === 'ZONA_1');
  const z2 = bundle.zones.find((z) => z.zone_id === 'ZONA_2');
  const z5 = bundle.zones.find((z) => z.zone_id === 'ZONA_5');
  const z6 = bundle.zones.find((z) => z.zone_id === 'ZONA_6');

  assert.equal(z1?.patrolCount, 1);
  assert.equal(z1?.subareasCovered, 1);
  assert.ok((z1?.uncoveredSubareas.length || 0) > 0);
  assert.equal(z2?.strikeCount, 1);
  assert.equal(z5?.pelumpuhanEkor, 2);
  assert.equal(z6?.occurrenceCount, 1);
  assert.equal(bundle.hasOfficialPolygons, true);

  // Filter strictly by incidentTypeFilter = 'WSR'
  const wsrOnly = computeOperationalZoneAnalytics(mockState, {
    zoneFilter: 'ALL',
    periodFilter: 'Tahunan',
    referenceDate: '2026-09-30',
    incidentTypeFilter: 'WSR',
  });
  const z2Wsr = wsrOnly.zones.find((z) => z.zone_id === 'ZONA_2');
  const z1Wsr = wsrOnly.zones.find((z) => z.zone_id === 'ZONA_1');
  assert.equal(z2Wsr?.strikeCount, 1);
  assert.equal(z1Wsr?.patrolCount, 0);
});

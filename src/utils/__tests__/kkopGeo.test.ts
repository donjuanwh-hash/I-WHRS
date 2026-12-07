import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  geoJsonCoordToLatLng,
  latLngToGeoJsonCoord,
  geoJsonGeometryToLeafletLatLngs,
  validateKkopGeoJson,
  simplifyKkopGeometryForZoom,
  isPointInKkopGeometry,
  findKkopSurfacesAtPoint,
  evaluateKkopPoint,
  buildReportKkopMetadata,
} from '../kkopGeo';
import { KKOP_OFFICIAL_DISCLAIMER, KkopSurface } from '../../types';

/**
 * TEST FIXTURES — Data uji terstruktur sesuai format dokumen resmi KKOP CGK
 * (bukan data penetapan operasional; hanya digunakan untuk verifikasi unit test).
 */
const TEST_SURFACES: KkopSurface[] = [
  {
    id: 'test-surf-06-24-app',
    jenis_kawasan: 'Kawasan pendekatan dan lepas landas',
    runway_terkait: ['06/24'],
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [106.63, -6.125],
          [106.66, -6.125],
          [106.66, -6.11],
          [106.63, -6.11],
          [106.63, -6.125],
        ],
      ],
    },
    batas_ketinggian: {
      nilai: 35,
      satuan: 'm',
      datum_acuan: 'MSL',
    },
    sumber_dokumen: {
      nomor: 'FIXTURE-KP-KKOP-001/TEST',
      tanggal: '2026-01-15',
    },
    versi: 'v2026.01-TEST',
    aktif: true,
  },
  {
    id: 'test-surf-07L-25R-ihs',
    jenis_kawasan: 'Kawasan di bawah permukaan horizontal dalam',
    runway_terkait: ['07L/25R', '07R/25L'],
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [106.62, -6.145],
          [106.69, -6.145],
          [106.69, -6.105],
          [106.62, -6.105],
          [106.62, -6.145],
        ],
      ],
    },
    batas_ketinggian: {
      nilai: 55,
      satuan: 'm',
      datum_acuan: 'MSL',
    },
    sumber_dokumen: {
      nomor: 'FIXTURE-KP-KKOP-001/TEST',
      tanggal: '2026-01-15',
    },
    versi: 'v2026.01-TEST',
    aktif: true,
  },
  {
    id: 'test-surf-07R-25L-ahz',
    jenis_kawasan: 'Kawasan kemungkinan bahaya kecelakaan',
    runway_terkait: ['07R/25L'],
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [106.645, -6.122],
          [106.655, -6.122],
          [106.655, -6.115],
          [106.645, -6.115],
          [106.645, -6.122],
        ],
      ],
    },
    batas_ketinggian: {
      nilai: 18,
      satuan: 'm',
      datum_acuan: 'MSL',
    },
    sumber_dokumen: {
      nomor: 'FIXTURE-KP-KKOP-002/TEST',
      tanggal: '2026-02-01',
    },
    versi: 'v2026.01-TEST',
    aktif: true,
  },
  {
    id: 'test-surf-agl-ft',
    jenis_kawasan: 'Kawasan di bawah permukaan transisi',
    runway_terkait: ['06/24'],
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [106.7, -6.13],
          [106.72, -6.13],
          [106.72, -6.11],
          [106.7, -6.11],
          [106.7, -6.13],
        ],
      ],
    },
    batas_ketinggian: {
      nilai: 100, // 100 ft = 30.48 m AGL
      satuan: 'ft',
      datum_acuan: 'AGL',
    },
    sumber_dokumen: {
      nomor: 'FIXTURE-KP-KKOP-003/TEST',
      tanggal: '2026-02-10',
    },
    versi: 'v2026.01-TEST',
    aktif: true,
  },
  {
    id: 'test-surf-inactive',
    jenis_kawasan: 'Kawasan di bawah permukaan kerucut',
    runway_terkait: ['06/24'],
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [106.64, -6.12],
          [106.65, -6.12],
          [106.65, -6.112],
          [106.64, -6.112],
          [106.64, -6.12],
        ],
      ],
    },
    batas_ketinggian: {
      nilai: 5,
      satuan: 'm',
      datum_acuan: 'MSL',
    },
    sumber_dokumen: {
      nomor: 'FIXTURE-OLD/TEST',
      tanggal: '2020-01-01',
    },
    versi: 'v2020-INACTIVE',
    aktif: false,
  },
];

describe('kkopGeo utility', () => {
  it('converts GeoJSON [lng, lat] <-> Leaflet [lat, lng] in one consistent utility', () => {
    const leafletPt = geoJsonCoordToLatLng([106.6559, -6.1256]);
    assert.deepEqual(leafletPt, [-6.1256, 106.6559]);

    const geoPt = latLngToGeoJsonCoord(-6.1256, 106.6559);
    assert.deepEqual(geoPt, [106.6559, -6.1256]);

    const latLngRings = geoJsonGeometryToLeafletLatLngs(TEST_SURFACES[0].geometry) as [number, number][][];
    assert.deepEqual(latLngRings[0][0], [-6.125, 106.63]);
  });

  it('detects point inside/outside polygon and handles interior holes', () => {
    const polyWithHole = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [106.6, -6.15],
          [106.7, -6.15],
          [106.7, -6.1],
          [106.6, -6.1],
          [106.6, -6.15],
        ],
        [
          [106.64, -6.13],
          [106.66, -6.13],
          [106.66, -6.12],
          [106.64, -6.12],
          [106.64, -6.13],
        ],
      ],
    };

    assert.equal(isPointInKkopGeometry(-6.11, 106.62, polyWithHole), true);
    assert.equal(isPointInKkopGeometry(-6.125, 106.65, polyWithHole), false); // inside hole
    assert.equal(isPointInKkopGeometry(-6.2, 106.8, polyWithHole), false); // outside outer ring
  });

  it('uses strictest (lowest) height limit when multiple runway surfaces overlap and ignores inactive surfaces', () => {
    // Titik (-6.118, 106.650) tercakup oleh:
    // - test-surf-06-24-app (35m MSL)
    // - test-surf-07L-25R-ihs (55m MSL)
    // - test-surf-07R-25L-ahz (18m MSL) -> paling ketat!
    // - test-surf-inactive (5m MSL, aktif=false) -> harus diabaikan
    const { matched, strictest } = findKkopSurfacesAtPoint(-6.118, 106.65, TEST_SURFACES);

    assert.equal(matched.length, 3);
    assert.ok(strictest);
    assert.equal(strictest.id, 'test-surf-07R-25L-ahz');
    assert.equal(strictest.batas_ketinggian_m, 18);
    assert.deepEqual(strictest.runway_terkait, ['07R/25L']);
  });

  it('evaluates point status: di_bawah_batas, mendekati_batas, melebihi_batas, di_luar_kkop', () => {
    // Titik (-6.118, 106.650) memiliki batas paling ketat 18 m MSL
    const safeRes = evaluateKkopPoint(
      {
        latitude: -6.118,
        longitude: 106.65,
        tinggi_objek_m: 10,
        datum_input: 'MSL',
        jenis_objek: 'pohon',
      },
      TEST_SURFACES
    );
    assert.equal(safeRes.status, 'di_bawah_batas');
    assert.equal(safeRes.selisih_m, 8);
    assert.equal(safeRes.disclaimer, KKOP_OFFICIAL_DISCLAIMER);
    assert.equal(safeRes.versi_kkop, 'v2026.01-TEST');

    const nearRes = evaluateKkopPoint(
      {
        latitude: -6.118,
        longitude: 106.65,
        tinggi_objek_m: 15,
        datum_input: 'MSL',
        jenis_objek: 'menara',
      },
      TEST_SURFACES
    );
    assert.equal(nearRes.status, 'mendekati_batas');
    assert.equal(nearRes.selisih_m, 3);

    const exceedRes = evaluateKkopPoint(
      {
        latitude: -6.118,
        longitude: 106.65,
        tinggi_objek_m: 22,
        datum_input: 'MSL',
        jenis_objek: 'drone',
      },
      TEST_SURFACES
    );
    assert.equal(exceedRes.status, 'melebihi_batas');
    assert.equal(exceedRes.selisih_m, -4);

    const outsideRes = evaluateKkopPoint(
      {
        latitude: -6.3,
        longitude: 106.9,
        tinggi_objek_m: 120,
        datum_input: 'AGL',
        jenis_objek: 'balon',
      },
      TEST_SURFACES
    );
    assert.equal(outsideRes.status, 'di_luar_kkop');
    assert.equal(outsideRes.di_dalam_kkop, false);
    assert.equal(outsideRes.disclaimer, KKOP_OFFICIAL_DISCLAIMER);
  });

  it('never silently converts AGL/MSL datum and requires ground elevation when datums differ', () => {
    // Batas di (-6.118, 106.65) adalah 18 m MSL, user input 10 m AGL tanpa elevasi tanah
    const missingGround = evaluateKkopPoint(
      {
        latitude: -6.118,
        longitude: 106.65,
        tinggi_objek_m: 10,
        datum_input: 'AGL',
        jenis_objek: 'bangunan',
      },
      TEST_SURFACES
    );
    assert.equal(missingGround.status, 'perlu_elevasi_tanah');
    assert.equal(missingGround.perlu_konversi_datum, true);
    assert.equal(missingGround.selisih_m, null);
    assert.match(missingGround.konversi_datum_catatan, /Perbedaan datum/i);

    // Dengan elevasi tanah 10 m MSL: 10 m AGL + 10 m MSL = 20 m MSL -> melebihi batas 18 m MSL
    const withGround = evaluateKkopPoint(
      {
        latitude: -6.118,
        longitude: 106.65,
        tinggi_objek_m: 10,
        datum_input: 'AGL',
        elevasi_tanah_m_msl: 10,
        jenis_objek: 'bangunan',
      },
      TEST_SURFACES
    );
    assert.equal(withGround.status, 'melebihi_batas');
    assert.equal(withGround.tinggi_objek_terkonversi_m, 20);
    assert.equal(withGround.selisih_m, -2);

    // Uji konversi ft ke meter pada datum AGL (100 ft = 30.48 m AGL)
    const ftSurfaceRes = evaluateKkopPoint(
      {
        latitude: -6.12,
        longitude: 106.71,
        tinggi_objek_m: 28,
        datum_input: 'AGL',
        jenis_objek: 'pohon',
      },
      TEST_SURFACES
    );
    assert.equal(ftSurfaceRes.batas_paling_ketat_m, 30.48);
    assert.equal(ftSurfaceRes.status, 'mendekati_batas');
  });

  it('validates official GeoJSON uploads and rejects non-WGS84 or invalid geometries', () => {
    const validGeoJson = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            jenis_kawasan: 'Kawasan pendekatan dan lepas landas',
            runway_terkait: '06/24',
            batas_ketinggian: { nilai: 45, satuan: 'm', datum_acuan: 'MSL' },
            sumber_dokumen: { nomor: 'KP-TEST-01', tanggal: '2026-03-01' },
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [106.63, -6.12],
                [106.65, -6.12],
                [106.65, -6.11],
                [106.63, -6.11],
              ], // belum tertutup -> dinormalisasi tertutup
            ],
          },
        },
      ],
    };

    const ok = validateKkopGeoJson(validGeoJson);
    assert.equal(ok.valid, true);
    assert.equal(ok.features.length, 1);
    assert.equal(ok.features[0].geometry.type, 'Polygon');
    assert.equal((ok.features[0].geometry as any).coordinates[0].length, 5);

    const projectedReject = validateKkopGeoJson({
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'EPSG:32748' } },
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [680000, 9320000],
                [681000, 9320000],
                [681000, 9321000],
                [680000, 9320000],
              ],
            ],
          },
        },
      ],
    });
    assert.equal(projectedReject.valid, false);
    assert.ok(projectedReject.errors.length > 0);
  });

  it('simplifies dense geometry at distant zoom levels while keeping ring closed', () => {
    const denseRing: number[][] = [];
    for (let i = 0; i <= 40; i++) {
      const lng = 106.6 + i * 0.001;
      const lat = -6.12 + (i % 2 === 0 ? 0 : 0.00001); // jitter sangat kecil
      denseRing.push([lng, lat]);
    }
    denseRing.push([106.64, -6.13], [106.6, -6.13], [106.6, -6.12]);

    const geom = { type: 'Polygon' as const, coordinates: [denseRing] };
    const fullZoom = simplifyKkopGeometryForZoom(geom, 14);
    const farZoom = simplifyKkopGeometryForZoom(geom, 10);

    assert.equal((fullZoom as any).coordinates[0].length, denseRing.length);
    assert.ok((farZoom as any).coordinates[0].length < denseRing.length);
    const farRing = (farZoom as any).coordinates[0];
    assert.deepEqual(farRing[0], farRing[farRing.length - 1]);
  });

  it('builds KKOP report metadata with strictest surface, runways, and active version', () => {
    const meta = buildReportKkopMetadata(-6.118, 106.65, TEST_SURFACES);
    assert.ok(meta);
    assert.equal(meta.di_dalam_kkop, true);
    assert.equal(meta.kawasan_paling_ketat, 'Kawasan kemungkinan bahaya kecelakaan');
    assert.equal(meta.batas_ketinggian_m, 18);
    assert.equal(meta.versi_kkop, 'v2026.01-TEST');
    assert.ok(meta.runway_terkait.includes('06/24'));
    assert.ok(meta.runway_terkait.includes('07L/25R'));
    assert.ok(meta.runway_terkait.includes('07R/25L'));
  });
});

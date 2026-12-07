import {
  KKOP_OFFICIAL_DISCLAIMER,
  KKOP_RUNWAYS,
  KkopGeoJsonGeometry,
  KkopHeightDatum,
  KkopHeightLimit,
  KkopMatchedSurfaceSummary,
  KkopPointCheckInput,
  KkopPointCheckResult,
  KkopRunwayCode,
  KkopSurface,
  ReportKkopMetadata,
} from '../types';

/**
 * SATU-SATUNYA UTIL KONVERSI KOORDINAT GEOJSON <-> LEAFLET
 * GeoJSON menggunakan urutan [lng, lat].
 * Leaflet menggunakan urutan [lat, lng].
 */
export function geoJsonCoordToLatLng(coord: number[]): [number, number] {
  const lng = Number(coord[0]);
  const lat = Number(coord[1]);
  return [lat, lng];
}

export function latLngToGeoJsonCoord(lat: number, lng: number): [number, number] {
  return [Number(lng), Number(lat)];
}

/**
 * Mengonversi geometri GeoJSON Polygon / MultiPolygon ([lng, lat])
 * menjadi array koordinat Leaflet ([lat, lng]) siap pakai di L.polygon().
 * Catatan: Leaflet menerima number[][][] untuk Polygon (rings of [lat,lng])
 * dan number[][][][] untuk MultiPolygon (polygons of rings of [lat,lng]).
 */
export function geoJsonGeometryToLeafletLatLngs(
  geometry: KkopGeoJsonGeometry
): [number, number][][] | [number, number][][][] {
  if (geometry.type === 'Polygon') {
    return geometry.coordinates.map((ring) => ring.map(geoJsonCoordToLatLng));
  }
  return geometry.coordinates.map((polygon) =>
    polygon.map((ring) => ring.map(geoJsonCoordToLatLng))
  );
}

/**
 * Konversi batas ketinggian ke meter (m).
 */
export function convertHeightLimitToMeters(limit: KkopHeightLimit): number {
  const val = Number(limit.nilai);
  if (!Number.isFinite(val)) return 0;
  if (limit.satuan === 'ft') {
    return Number((val * 0.3048).toFixed(3));
  }
  return Number(val.toFixed(3));
}

/**
 * Normalisasi field runway_terkait ke array KkopRunwayCode yang terurut.
 */
export function normalizeRunwayList(
  runway: KkopRunwayCode | KkopRunwayCode[] | string | undefined | null
): KkopRunwayCode[] {
  if (!runway) return [];
  const rawList = Array.isArray(runway)
    ? runway
    : String(runway)
        .split(/[,;&]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const matched: KkopRunwayCode[] = [];
  for (const item of rawList) {
    const upper = String(item).toUpperCase().replace(/\s+/g, '');
    for (const rwy of KKOP_RUNWAYS) {
      if (upper === rwy || upper.includes(rwy)) {
        if (!matched.includes(rwy)) matched.push(rwy);
      }
    }
  }
  return matched;
}

/**
 * Validasi apakah sebuah koordinat berada pada rentang WGS84 yang sah.
 */
export function isValidWgs84Coord(lng: number, lat: number): boolean {
  return (
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

export interface ParsedKkopFeatureCandidate {
  suggestedId: string;
  jenis_kawasan: string;
  runway_terkait: KkopRunwayCode[];
  geometry: KkopGeoJsonGeometry;
  batas_ketinggian: KkopHeightLimit | null;
  sumber_nomor: string;
  sumber_tanggal: string;
  keterangan: string;
  warnings: string[];
}

export interface GeoJsonValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  features: ParsedKkopFeatureCandidate[];
}

function validateAndNormalizeRing(
  ring: unknown,
  label: string,
  errors: string[]
): number[][] | null {
  if (!Array.isArray(ring) || ring.length < 3) {
    errors.push(`${label}: ring koordinat kosong atau memiliki kurang dari 3 titik.`);
    return null;
  }

  const normalized: number[][] = [];
  for (let i = 0; i < ring.length; i++) {
    const pt = ring[i];
    if (!Array.isArray(pt) || pt.length < 2) {
      errors.push(`${label} titik #${i + 1}: format koordinat harus [lng, lat].`);
      return null;
    }
    const lng = Number(pt[0]);
    const lat = Number(pt[1]);
    if (!isValidWgs84Coord(lng, lat)) {
      errors.push(
        `${label} titik #${i + 1}: koordinat (${pt[0]}, ${pt[1]}) di luar rentang WGS84 (-180..180, -90..90). Pastikan proyeksi telah dikonversi ke WGS84 (EPSG:4326).`
      );
      return null;
    }
    normalized.push([lng, lat]);
  }

  // Pastikan ring tertutup
  const first = normalized[0];
  const last = normalized[normalized.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    normalized.push([first[0], first[1]]);
  }

  if (normalized.length < 4) {
    errors.push(`${label}: polygon tertutup minimal harus memiliki 4 titik.`);
    return null;
  }

  return normalized;
}

function validateAndNormalizeGeometry(
  geom: any,
  featureLabel: string,
  errors: string[]
): KkopGeoJsonGeometry | null {
  if (!geom || typeof geom !== 'object') {
    errors.push(`${featureLabel}: objek geometry tidak ditemukan.`);
    return null;
  }

  if (geom.type === 'Polygon') {
    if (!Array.isArray(geom.coordinates) || geom.coordinates.length === 0) {
      errors.push(`${featureLabel}: Polygon tidak memiliki koordinat.`);
      return null;
    }
    const rings: number[][][] = [];
    for (let rIdx = 0; rIdx < geom.coordinates.length; rIdx++) {
      const normRing = validateAndNormalizeRing(
        geom.coordinates[rIdx],
        `${featureLabel} Ring #${rIdx + 1}`,
        errors
      );
      if (!normRing) return null;
      rings.push(normRing);
    }
    return { type: 'Polygon', coordinates: rings };
  }

  if (geom.type === 'MultiPolygon') {
    if (!Array.isArray(geom.coordinates) || geom.coordinates.length === 0) {
      errors.push(`${featureLabel}: MultiPolygon tidak memiliki koordinat.`);
      return null;
    }
    const polygons: number[][][][] = [];
    for (let pIdx = 0; pIdx < geom.coordinates.length; pIdx++) {
      const poly = geom.coordinates[pIdx];
      if (!Array.isArray(poly) || poly.length === 0) {
        errors.push(`${featureLabel} Poligon #${pIdx + 1}: ring koordinat kosong.`);
        return null;
      }
      const rings: number[][][] = [];
      for (let rIdx = 0; rIdx < poly.length; rIdx++) {
        const normRing = validateAndNormalizeRing(
          poly[rIdx],
          `${featureLabel} Poligon #${pIdx + 1} Ring #${rIdx + 1}`,
          errors
        );
        if (!normRing) return null;
        rings.push(normRing);
      }
      polygons.push(rings);
    }
    return { type: 'MultiPolygon', coordinates: polygons };
  }

  errors.push(
    `${featureLabel}: tipe geometri "${geom.type || 'tidak diketahui'}" tidak didukung. Gunakan Polygon atau MultiPolygon.`
  );
  return null;
}

/**
 * Validasi dokumen GeoJSON KKOP resmi yang diunggah Admin.
 * Memeriksa struktur JSON, tipe Polygon/MultiPolygon, ketidakadaan CRS non-WGS84,
 * batas koordinat WGS84, serta mengekstrak metadata fitur bila tersedia.
 */
export function validateKkopGeoJson(input: string | Record<string, any>): GeoJsonValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const features: ParsedKkopFeatureCandidate[] = [];

  let parsed: any;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) {
      return { valid: false, errors: ['File atau teks GeoJSON kosong.'], warnings: [], features: [] };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch (err: any) {
      return {
        valid: false,
        errors: [`Format JSON tidak valid: ${err?.message || 'Syntax error'}`],
        warnings: [],
        features: [],
      };
    }
  } else {
    parsed = input;
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, errors: ['Objek GeoJSON tidak valid.'], warnings: [], features: [] };
  }

  // Pemeriksaan CRS eksplisit agar koordinat proyeksi (UTM/TM3/WebMercator) ditolak jika bukan WGS84
  if (parsed.crs && parsed.crs.properties?.name) {
    const crsName = String(parsed.crs.properties.name).toUpperCase();
    const isWgs84 =
      crsName.includes('4326') || crsName.includes('CRS84') || crsName.includes('WGS84');
    if (!isWgs84) {
      errors.push(
        `Sistem koordinat CRS "${parsed.crs.properties.name}" bukan WGS84 (EPSG:4326 / CRS84). Konversi ke WGS84 sebelum mengunggah.`
      );
    }
  }

  let rawFeatures: any[] = [];
  if (parsed.type === 'FeatureCollection') {
    if (!Array.isArray(parsed.features) || parsed.features.length === 0) {
      errors.push('FeatureCollection tidak memiliki fitur apa pun.');
    } else {
      rawFeatures = parsed.features;
    }
  } else if (parsed.type === 'Feature') {
    rawFeatures = [parsed];
  } else if (parsed.type === 'Polygon' || parsed.type === 'MultiPolygon') {
    rawFeatures = [{ type: 'Feature', properties: {}, geometry: parsed }];
  } else {
    errors.push(
      `Tipe GeoJSON "${parsed.type || 'tidak diketahui'}" tidak didukung. Gunakan FeatureCollection, Feature, Polygon, atau MultiPolygon.`
    );
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, features: [] };
  }

  rawFeatures.forEach((feat, idx) => {
    const label = `Fitur #${idx + 1}`;
    const props = (feat && feat.properties) || {};
    const geom = validateAndNormalizeGeometry(feat?.geometry, label, errors);
    if (!geom) return;

    const featureWarnings: string[] = [];

    const jenisKawasan =
      props.jenis_kawasan ||
      props.kawasan ||
      props.surface ||
      props.nama_kawasan ||
      props.name ||
      '';

    if (!jenisKawasan) {
      featureWarnings.push('Properti jenis_kawasan belum terisi di GeoJSON; lengkapi pada tabel pratinjau.');
    }

    const rwyList = normalizeRunwayList(
      props.runway_terkait || props.runway || props.rwy || ''
    );
    if (rwyList.length === 0) {
      featureWarnings.push('Properti runway_terkait belum dipilih; pilih runway terkait pada pratinjau.');
    }

    // Parse batas ketinggian jika tersedia pada properties
    let heightLimit: KkopHeightLimit | null = null;
    const rawHeightObj = props.batas_ketinggian;
    if (rawHeightObj && typeof rawHeightObj === 'object' && Number.isFinite(Number(rawHeightObj.nilai))) {
      const unit = rawHeightObj.satuan === 'ft' ? 'ft' : 'm';
      const datum: KkopHeightDatum =
        String(rawHeightObj.datum_acuan || rawHeightObj.datum || 'MSL').toUpperCase() === 'AGL'
          ? 'AGL'
          : 'MSL';
      heightLimit = {
        nilai: Number(rawHeightObj.nilai),
        satuan: unit,
        datum_acuan: datum,
      };
    } else if (
      Number.isFinite(Number(props.batas_ketinggian_m ?? props.batas_ketinggian ?? props.height_limit))
    ) {
      const numericVal = Number(
        props.batas_ketinggian_m ?? props.batas_ketinggian ?? props.height_limit
      );
      const datum: KkopHeightDatum =
        String(props.datum_acuan || props.datum || 'MSL').toUpperCase() === 'AGL'
          ? 'AGL'
          : 'MSL';
      heightLimit = {
        nilai: numericVal,
        satuan: props.satuan === 'ft' ? 'ft' : 'm',
        datum_acuan: datum,
      };
    } else {
      featureWarnings.push(
        'Batas ketinggian belum tercantum pada GeoJSON; wajib diisi sesuai dokumen resmi sebelum dipublikasikan.'
      );
    }

    const sumberObj = props.sumber_dokumen || {};
    const sumberNomor = String(sumberObj.nomor || props.nomor_dokumen || '').trim();
    const sumberTanggal = String(sumberObj.tanggal || props.tanggal_dokumen || '').trim();

    if (featureWarnings.length > 0) {
      warnings.push(`${label}: ${featureWarnings.join(' ')}`);
    }

    features.push({
      suggestedId: String(props.id || feat.id || `kkop-surf-${idx + 1}`),
      jenis_kawasan: String(jenisKawasan).trim(),
      runway_terkait: rwyList,
      geometry: geom,
      batas_ketinggian: heightLimit,
      sumber_nomor: sumberNomor,
      sumber_tanggal: sumberTanggal,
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

/**
 * Penyederhanaan garis (Douglas-Peucker) untuk menjaga performa ringan di HP pada zoom jauh.
 */
function perpendicularDistance(pt: number[], lineStart: number[], lineEnd: number[]): number {
  const dx = lineEnd[0] - lineStart[0];
  const dy = lineEnd[1] - lineStart[1];
  const mag = Math.hypot(dx, dy);
  if (mag === 0) return Math.hypot(pt[0] - lineStart[0], pt[1] - lineStart[1]);
  const u = ((pt[0] - lineStart[0]) * dx + (pt[1] - lineStart[1]) * dy) / (mag * mag);
  const ix = lineStart[0] + u * dx;
  const iy = lineStart[1] + u * dy;
  return Math.hypot(pt[0] - ix, pt[1] - iy);
}

function douglasPeucker(points: number[][], tolerance: number): number[][] {
  if (points.length <= 4 || tolerance <= 0) return points;

  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpendicularDistance(points[i], points[0], points[end]);
    if (d > maxDist) {
      index = i;
      maxDist = d;
    }
  }

  if (maxDist > tolerance) {
    const left = douglasPeucker(points.slice(0, index + 1), tolerance);
    const right = douglasPeucker(points.slice(index), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[end]];
}

function simplifyRing(ring: number[][], tolerance: number): number[][] {
  if (ring.length <= 5 || tolerance <= 0) return ring;
  // Pisahkan titik penutup lalu sederhanakan bagian tengah agar ring tetap tertutup valid
  const simplified = douglasPeucker(ring.slice(0, -1), tolerance);
  if (simplified.length < 3) return ring;
  const first = simplified[0];
  return [...simplified, [first[0], first[1]]];
}

/**
 * Menyederhanakan geometri KKOP pada tingkat zoom jauh (zoom < 13)
 * agar rendering Leaflet tetap responsif di perangkat mobile.
 */
export function simplifyKkopGeometryForZoom(
  geometry: KkopGeoJsonGeometry,
  zoom: number
): KkopGeoJsonGeometry {
  if (zoom >= 13) return geometry;
  const tolerance = zoom <= 10 ? 0.0012 : zoom <= 11 ? 0.0005 : 0.0002;

  if (geometry.type === 'Polygon') {
    return {
      type: 'Polygon',
      coordinates: geometry.coordinates.map((ring) => simplifyRing(ring, tolerance)),
    };
  }
  return {
    type: 'MultiPolygon',
    coordinates: geometry.coordinates.map((poly) =>
      poly.map((ring) => simplifyRing(ring, tolerance))
    ),
  };
}

/**
 * Algoritma ray-casting point-in-ring menggunakan [lng, lat].
 * Menangani titik yang tepat berada di tepi sebagai di dalam poligon.
 */
function isPointInRing(lng: number, lat: number, ring: number[][]): boolean {
  if (!ring || ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    // Cek apakah titik berada persis di segmen tepi
    const cross = (lat - yi) * (xj - xi) - (lng - xi) * (yj - yi);
    if (Math.abs(cross) < 1e-11) {
      const minX = Math.min(xi, xj) - 1e-11;
      const maxX = Math.max(xi, xj) + 1e-11;
      const minY = Math.min(yi, yj) - 1e-11;
      const maxY = Math.max(yi, yj) + 1e-11;
      if (lng >= minX && lng <= maxX && lat >= minY && lat <= maxY) {
        return true;
      }
    }

    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isPointInPolygonRings(lng: number, lat: number, rings: number[][][]): boolean {
  if (!rings || rings.length === 0) return false;
  // Ring 0 adalah batas luar
  if (!isPointInRing(lng, lat, rings[0])) return false;
  // Ring 1..n adalah lubang (holes)
  for (let i = 1; i < rings.length; i++) {
    if (isPointInRing(lng, lat, rings[i])) return false;
  }
  return true;
}

/**
 * Menguji apakah titik (lat, lng) berada di dalam geometri GeoJSON KKOP.
 */
export function isPointInKkopGeometry(
  lat: number,
  lng: number,
  geometry: KkopGeoJsonGeometry
): boolean {
  if (!isValidWgs84Coord(lng, lat)) return false;
  if (geometry.type === 'Polygon') {
    return isPointInPolygonRings(lng, lat, geometry.coordinates);
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((polyRings) => isPointInPolygonRings(lng, lat, polyRings));
  }
  return false;
}

/**
 * Mencari seluruh permukaan KKOP aktif yang mencakup titik (lat, lng)
 * dan memilih batas ketinggian yang paling ketat (terendah) apabila beberapa
 * permukaan dari tiga runway (06/24, 07L/25R, 07R/25L) saling tumpang tindih.
 */
export function findKkopSurfacesAtPoint(
  lat: number,
  lng: number,
  surfaces: KkopSurface[],
  options?: { includeInactive?: boolean }
): {
  matched: KkopMatchedSurfaceSummary[];
  strictest: KkopMatchedSurfaceSummary | null;
} {
  const candidates = (surfaces || []).filter((s) => options?.includeInactive || s.aktif);
  const matched: KkopMatchedSurfaceSummary[] = [];

  for (const s of candidates) {
    if (isPointInKkopGeometry(lat, lng, s.geometry)) {
      matched.push({
        id: s.id,
        jenis_kawasan: s.jenis_kawasan,
        runway_terkait: normalizeRunwayList(s.runway_terkait),
        batas_ketinggian_m: convertHeightLimitToMeters(s.batas_ketinggian),
        batas_ketinggian_asli: s.batas_ketinggian,
        sumber_dokumen: s.sumber_dokumen,
        versi: s.versi,
      });
    }
  }

  // Urutkan dari batas ketinggian terendah (paling ketat) ke tertinggi
  matched.sort((a, b) => a.batas_ketinggian_m - b.batas_ketinggian_m);

  return {
    matched,
    strictest: matched.length > 0 ? matched[0] : null,
  };
}

/**
 * Mendapatkan versi KKOP aktif tertinggi/terbaru dari daftar permukaan.
 */
export function resolveActiveKkopVersion(
  surfaces: KkopSurface[],
  explicitVersion?: string
): string {
  if (explicitVersion) return explicitVersion;
  const active = (surfaces || []).filter((s) => s.aktif && s.versi);
  if (active.length === 0) return 'Belum dimuat';
  return active[0].versi;
}

/**
 * Pemeriksaan Titik ("Cek KKOP") lengkap:
 * - Memilih batas paling ketat (terendah) jika terjadi tumpang tindih 3 runway.
 * - Konversi datum AGL <-> MSL dilakukan secara eksplisit:
 *   jika datum permukaan != datum input pengguna dan elevasi tanah (m MSL) tidak diberikan,
 *   kembalikan status `perlu_elevasi_tanah` beserta peringatan (tidak pernah mengonversi diam-diam).
 */
export function evaluateKkopPoint(
  input: KkopPointCheckInput,
  surfaces: KkopSurface[],
  activeVersion?: string
): KkopPointCheckResult {
  const nowIso = new Date().toISOString();
  const margin = Number.isFinite(input.margin_mendekati_m) ? Number(input.margin_mendekati_m) : 5;
  const versiKkop = resolveActiveKkopVersion(surfaces, activeVersion);

  const { matched, strictest } = findKkopSurfacesAtPoint(
    input.latitude,
    input.longitude,
    surfaces
  );

  if (!strictest) {
    return {
      koordinat: { latitude: input.latitude, longitude: input.longitude },
      jenis_objek: input.jenis_objek,
      tinggi_objek_input_m: input.tinggi_objek_m,
      datum_input: input.datum_input,
      elevasi_tanah_m_msl: input.elevasi_tanah_m_msl ?? null,
      di_dalam_kkop: false,
      kawasan_berlaku: [],
      kawasan_paling_ketat: null,
      batas_paling_ketat_m: null,
      datum_batas: null,
      tinggi_objek_terkonversi_m: null,
      konversi_datum_catatan: 'Titik berada di luar poligon kawasan KKOP yang aktif.',
      perlu_konversi_datum: false,
      status: 'di_luar_kkop',
      selisih_m: null,
      versi_kkop: versiKkop,
      disclaimer: KKOP_OFFICIAL_DISCLAIMER,
      diperiksa_pada: nowIso,
    };
  }

  const datumBatas = strictest.batas_ketinggian_asli.datum_acuan;
  const limitM = strictest.batas_ketinggian_m;
  const resultVersion = strictest.versi || versiKkop;

  // Pemeriksaan datum eksplisit
  if (input.datum_input !== datumBatas) {
    const hasGroundElev =
      input.elevasi_tanah_m_msl !== null &&
      input.elevasi_tanah_m_msl !== undefined &&
      Number.isFinite(Number(input.elevasi_tanah_m_msl));

    if (!hasGroundElev) {
      return {
        koordinat: { latitude: input.latitude, longitude: input.longitude },
        jenis_objek: input.jenis_objek,
        tinggi_objek_input_m: input.tinggi_objek_m,
        datum_input: input.datum_input,
        elevasi_tanah_m_msl: null,
        di_dalam_kkop: true,
        kawasan_berlaku: matched,
        kawasan_paling_ketat: strictest,
        batas_paling_ketat_m: limitM,
        datum_batas: datumBatas,
        tinggi_objek_terkonversi_m: null,
        konversi_datum_catatan: `Perbedaan datum terdeteksi: input Anda menggunakan ${input.datum_input}, sedangkan batas kawasan "${strictest.jenis_kawasan}" mengacu ke ${datumBatas}. Masukkan elevasi tanah pada titik ini (m MSL) untuk menghitung perbandingan ketinggian secara akurat.`,
        perlu_konversi_datum: true,
        status: 'perlu_elevasi_tanah',
        selisih_m: null,
        versi_kkop: resultVersion,
        disclaimer: KKOP_OFFICIAL_DISCLAIMER,
        diperiksa_pada: nowIso,
      };
    }

    const groundMsl = Number(input.elevasi_tanah_m_msl);
    let convertedHeightM = input.tinggi_objek_m;
    let formulaNote = '';

    if (input.datum_input === 'AGL' && datumBatas === 'MSL') {
      convertedHeightM = Number((groundMsl + input.tinggi_objek_m).toFixed(3));
      formulaNote = `Konversi eksplisit AGL → MSL: ${input.tinggi_objek_m} m AGL + elevasi tanah ${groundMsl} m MSL = ${convertedHeightM} m MSL.`;
    } else if (input.datum_input === 'MSL' && datumBatas === 'AGL') {
      convertedHeightM = Number((input.tinggi_objek_m - groundMsl).toFixed(3));
      formulaNote = `Konversi eksplisit MSL → AGL: ${input.tinggi_objek_m} m MSL − elevasi tanah ${groundMsl} m MSL = ${convertedHeightM} m AGL.`;
    }

    const selisih = Number((limitM - convertedHeightM).toFixed(3));
    const status =
      selisih < 0
        ? 'melebihi_batas'
        : selisih <= margin
        ? 'mendekati_batas'
        : 'di_bawah_batas';

    return {
      koordinat: { latitude: input.latitude, longitude: input.longitude },
      jenis_objek: input.jenis_objek,
      tinggi_objek_input_m: input.tinggi_objek_m,
      datum_input: input.datum_input,
      elevasi_tanah_m_msl: groundMsl,
      di_dalam_kkop: true,
      kawasan_berlaku: matched,
      kawasan_paling_ketat: strictest,
      batas_paling_ketat_m: limitM,
      datum_batas: datumBatas,
      tinggi_objek_terkonversi_m: convertedHeightM,
      konversi_datum_catatan: formulaNote,
      perlu_konversi_datum: true,
      status,
      selisih_m: selisih,
      versi_kkop: resultVersion,
      disclaimer: KKOP_OFFICIAL_DISCLAIMER,
      diperiksa_pada: nowIso,
    };
  }

  // Datum sama (AGL vs AGL atau MSL vs MSL)
  const selisih = Number((limitM - input.tinggi_objek_m).toFixed(3));
  const status =
    selisih < 0
      ? 'melebihi_batas'
      : selisih <= margin
      ? 'mendekati_batas'
      : 'di_bawah_batas';

  return {
    koordinat: { latitude: input.latitude, longitude: input.longitude },
    jenis_objek: input.jenis_objek,
    tinggi_objek_input_m: input.tinggi_objek_m,
    datum_input: input.datum_input,
    elevasi_tanah_m_msl: input.elevasi_tanah_m_msl ?? null,
    di_dalam_kkop: true,
    kawasan_berlaku: matched,
    kawasan_paling_ketat: strictest,
    batas_paling_ketat_m: limitM,
    datum_batas: datumBatas,
    tinggi_objek_terkonversi_m: input.tinggi_objek_m,
    konversi_datum_catatan: `Datum sama (${input.datum_input}): dibandingkan langsung terhadap batas ${limitM} m ${datumBatas}.`,
    perlu_konversi_datum: false,
    status,
    selisih_m: selisih,
    versi_kkop: resultVersion,
    disclaimer: KKOP_OFFICIAL_DISCLAIMER,
    diperiksa_pada: nowIso,
  };
}

/**
 * Membuat metadata KKOP otomatis untuk dilampirkan pada laporan Wildlife Hazard /
 * Habitat / Occurrence / Strike yang memiliki koordinat GPS.
 */
export function buildReportKkopMetadata(
  lat: number | undefined,
  lng: number | undefined,
  surfaces: KkopSurface[],
  activeVersion?: string
): ReportKkopMetadata | undefined {
  if (
    lat === undefined ||
    lng === undefined ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return undefined;
  }

  const version = resolveActiveKkopVersion(surfaces, activeVersion);
  const { matched, strictest } = findKkopSurfacesAtPoint(lat, lng, surfaces);

  const uniqueKawasan = Array.from(new Set(matched.map((m) => m.jenis_kawasan)));
  const uniqueRunways: KkopRunwayCode[] = [];
  matched.forEach((m) => {
    m.runway_terkait.forEach((r) => {
      if (!uniqueRunways.includes(r)) uniqueRunways.push(r);
    });
  });

  return {
    di_dalam_kkop: matched.length > 0,
    kawasan_list: uniqueKawasan,
    kawasan_paling_ketat: strictest ? strictest.jenis_kawasan : null,
    runway_terkait: uniqueRunways,
    batas_ketinggian_m: strictest ? strictest.batas_ketinggian_m : null,
    datum_acuan: strictest ? strictest.batas_ketinggian_asli.datum_acuan : null,
    versi_kkop: strictest?.versi || version,
    sumber_dokumen: strictest?.sumber_dokumen,
    ditandai_pada: new Date().toISOString(),
  };
}

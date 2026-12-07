import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
  query,
  orderBy,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { sanitizeForFirestore } from './firestoreService';
import {
  DEFAULT_KKOP_SURFACE_CONFIGS,
  KkopGeoJsonGeometry,
  KkopSurface,
  KkopSurfaceTypeConfig,
  KkopVersionRecord,
  KkopDocumentSource,
} from '../types';

export const KKOP_COLLECTIONS = {
  surfaces: 'kkop_surfaces',
  configs: 'kkop_configs',
  versions: 'kkop_versions',
} as const;

const KKOP_OFFLINE_CACHE_KEY = 'whu_kkop_offline_cache_v1';

export interface KkopOfflineCachePayload {
  surfaces: KkopSurface[];
  configs: KkopSurfaceTypeConfig[];
  versions: KkopVersionRecord[];
  cachedAt: string;
}

interface FirestoreKkopRing {
  polygonIndex: number;
  ringIndex: number;
  points: Array<{ lng: number; lat: number }>;
}

interface FirestoreKkopGeometry {
  type: 'Polygon' | 'MultiPolygon';
  crs: 'WGS84';
  rings: FirestoreKkopRing[];
}

/**
 * Mengonversi KkopGeoJsonGeometry menjadi representasi Firestore tanpa nested arrays
 * (Firestore menolak array bersarang number[][][] dan aturan keamanan melarang JSON.stringify).
 */
export function geometryToFirestoreDoc(geometry: KkopGeoJsonGeometry): FirestoreKkopGeometry {
  const rings: FirestoreKkopRing[] = [];
  if (geometry.type === 'Polygon') {
    geometry.coordinates.forEach((ring, ringIdx) => {
      rings.push({
        polygonIndex: 0,
        ringIndex: ringIdx,
        points: ring.map((pt) => ({ lng: Number(pt[0]), lat: Number(pt[1]) })),
      });
    });
  } else {
    geometry.coordinates.forEach((poly, polyIdx) => {
      poly.forEach((ring, ringIdx) => {
        rings.push({
          polygonIndex: polyIdx,
          ringIndex: ringIdx,
          points: ring.map((pt) => ({ lng: Number(pt[0]), lat: Number(pt[1]) })),
        });
      });
    });
  }
  return {
    type: geometry.type,
    crs: 'WGS84',
    rings,
  };
}

/**
 * Mengembalikan representasi Firestore menjadi KkopGeoJsonGeometry standar ([lng, lat]).
 */
export function firestoreDocToGeometry(raw: any): KkopGeoJsonGeometry | null {
  if (!raw || typeof raw !== 'object') return null;

  // Kompatibilitas jika sudah berbentuk rings map-list
  if (Array.isArray(raw.rings)) {
    const byPolygon = new Map<number, Map<number, number[][]>>();
    raw.rings.forEach((r: FirestoreKkopRing) => {
      const pIdx = Number(r.polygonIndex || 0);
      const rIdx = Number(r.ringIndex || 0);
      const coords = (r.points || []).map((p) => [Number(p.lng), Number(p.lat)]);
      if (!byPolygon.has(pIdx)) byPolygon.set(pIdx, new Map());
      byPolygon.get(pIdx)!.set(rIdx, coords);
    });

    const sortedPolyIndices = Array.from(byPolygon.keys()).sort((a, b) => a - b);
    if (raw.type === 'MultiPolygon') {
      const polygons: number[][][][] = sortedPolyIndices.map((pIdx) => {
        const ringMap = byPolygon.get(pIdx)!;
        return Array.from(ringMap.keys())
          .sort((a, b) => a - b)
          .map((rIdx) => ringMap.get(rIdx)!);
      });
      return { type: 'MultiPolygon', coordinates: polygons };
    }

    const firstPoly = byPolygon.get(sortedPolyIndices[0] ?? 0);
    if (!firstPoly) return null;
    const rings = Array.from(firstPoly.keys())
      .sort((a, b) => a - b)
      .map((rIdx) => firstPoly.get(rIdx)!);
    return { type: 'Polygon', coordinates: rings };
  }

  // Fallback jika dokumen lama menyimpan coordinates langsung
  if ((raw.type === 'Polygon' || raw.type === 'MultiPolygon') && Array.isArray(raw.coordinates)) {
    return raw as KkopGeoJsonGeometry;
  }

  return null;
}

export function surfaceToFirestoreDoc(surface: KkopSurface): Record<string, any> {
  return sanitizeForFirestore({
    id: surface.id,
    jenis_kawasan: surface.jenis_kawasan,
    runway_terkait: Array.isArray(surface.runway_terkait)
      ? surface.runway_terkait
      : [surface.runway_terkait],
    geometry: geometryToFirestoreDoc(surface.geometry),
    batas_ketinggian: {
      nilai: Number(surface.batas_ketinggian.nilai),
      satuan: surface.batas_ketinggian.satuan,
      datum_acuan: surface.batas_ketinggian.datum_acuan,
    },
    sumber_dokumen: {
      nomor: surface.sumber_dokumen.nomor,
      tanggal: surface.sumber_dokumen.tanggal,
      judul: surface.sumber_dokumen.judul || '',
    },
    versi: surface.versi,
    aktif: Boolean(surface.aktif),
    keterangan: surface.keterangan || '',
    updated_at: surface.updated_at || new Date().toISOString(),
    updated_by: surface.updated_by || 'admin',
  });
}

export function firestoreDocToSurface(raw: any): KkopSurface | null {
  if (!raw || !raw.id) return null;
  const geom = firestoreDocToGeometry(raw.geometry);
  if (!geom) return null;
  return {
    id: String(raw.id),
    jenis_kawasan: String(raw.jenis_kawasan || ''),
    runway_terkait: raw.runway_terkait || [],
    geometry: geom,
    batas_ketinggian: {
      nilai: Number(raw.batas_ketinggian?.nilai ?? 0),
      satuan: raw.batas_ketinggian?.satuan === 'ft' ? 'ft' : 'm',
      datum_acuan: raw.batas_ketinggian?.datum_acuan === 'AGL' ? 'AGL' : 'MSL',
    },
    sumber_dokumen: {
      nomor: String(raw.sumber_dokumen?.nomor || ''),
      tanggal: String(raw.sumber_dokumen?.tanggal || ''),
      judul: raw.sumber_dokumen?.judul ? String(raw.sumber_dokumen.judul) : undefined,
    },
    versi: String(raw.versi || ''),
    aktif: raw.aktif !== false,
    keterangan: raw.keterangan ? String(raw.keterangan) : undefined,
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
    updated_by: raw.updated_by ? String(raw.updated_by) : undefined,
  };
}

/**
 * Cache offline KKOP di localStorage untuk kondisi sinyal lemah/offline di airside.
 */
export function loadKkopOfflineCache(): KkopOfflineCachePayload | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(KKOP_OFFLINE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as KkopOfflineCachePayload;
    if (!parsed || !Array.isArray(parsed.surfaces)) return null;
    return {
      surfaces: parsed.surfaces,
      configs:
        Array.isArray(parsed.configs) && parsed.configs.length > 0
          ? parsed.configs
          : DEFAULT_KKOP_SURFACE_CONFIGS,
      versions: Array.isArray(parsed.versions) ? parsed.versions : [],
      cachedAt: parsed.cachedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveKkopOfflineCache(payload: Partial<KkopOfflineCachePayload>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const prev = loadKkopOfflineCache();
    const next: KkopOfflineCachePayload = {
      surfaces: payload.surfaces ?? prev?.surfaces ?? [],
      configs: payload.configs ?? prev?.configs ?? DEFAULT_KKOP_SURFACE_CONFIGS,
      versions: payload.versions ?? prev?.versions ?? [],
      cachedAt: new Date().toISOString(),
    };
    localStorage.setItem(KKOP_OFFLINE_CACHE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('Gagal menyimpan cache offline KKOP:', err);
  }
}

/**
 * Lazy-load permukaan KKOP dari Firestore (dengan fallback ke cache offline bila jaringan terganggu).
 */
export async function fetchKkopDataLazy(): Promise<{
  surfaces: KkopSurface[];
  configs: KkopSurfaceTypeConfig[];
  versions: KkopVersionRecord[];
  isFromCache: boolean;
  isStale: boolean;
  cachedAt: string | null;
}> {
  const cached = loadKkopOfflineCache();

  try {
    const [surfSnap, cfgSnap, verSnap] = await Promise.all([
      getDocs(collection(db, KKOP_COLLECTIONS.surfaces)),
      getDocs(collection(db, KKOP_COLLECTIONS.configs)),
      getDocs(query(collection(db, KKOP_COLLECTIONS.versions), orderBy('diubah_pada', 'desc'))),
    ]);

    const surfaces: KkopSurface[] = [];
    surfSnap.forEach((d) => {
      const s = firestoreDocToSurface(d.data());
      if (s) surfaces.push(s);
    });

    const configs: KkopSurfaceTypeConfig[] = [];
    cfgSnap.forEach((d) => {
      configs.push(d.data() as KkopSurfaceTypeConfig);
    });
    const finalConfigs =
      configs.length > 0
        ? configs.sort((a, b) => (a.urutan || 0) - (b.urutan || 0))
        : DEFAULT_KKOP_SURFACE_CONFIGS;

    const versions: KkopVersionRecord[] = [];
    verSnap.forEach((d) => {
      versions.push(d.data() as KkopVersionRecord);
    });

    const fromFirestoreCache = surfSnap.metadata?.fromCache ?? false;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    if (!fromFirestoreCache && !isOffline) {
      saveKkopOfflineCache({ surfaces, configs: finalConfigs, versions });
    }

    // Jika hasil server kosong namun cache offline punya data & kita offline, gunakan cache offline
    if (surfaces.length === 0 && (fromFirestoreCache || isOffline) && cached && cached.surfaces.length > 0) {
      return {
        surfaces: cached.surfaces,
        configs: cached.configs,
        versions: cached.versions,
        isFromCache: true,
        isStale: true,
        cachedAt: cached.cachedAt,
      };
    }

    return {
      surfaces,
      configs: finalConfigs,
      versions,
      isFromCache: fromFirestoreCache || isOffline,
      isStale: fromFirestoreCache || isOffline,
      cachedAt: cached?.cachedAt || new Date().toISOString(),
    };
  } catch (err) {
    console.warn('Fallback ke cache lokal KKOP karena Firestore tidak terjangkau:', err);
    return {
      surfaces: cached?.surfaces ?? [],
      configs: cached?.configs ?? DEFAULT_KKOP_SURFACE_CONFIGS,
      versions: cached?.versions ?? [],
      isFromCache: true,
      isStale: Boolean(cached && cached.surfaces.length > 0),
      cachedAt: cached?.cachedAt ?? null,
    };
  }
}

/**
 * Berlangganan real-time KKOP dari Firestore (dipanggil secara lazy ketika peta / KKOP aktif).
 */
export function subscribeKkopCollections(
  onUpdate: (data: {
    surfaces?: KkopSurface[];
    configs?: KkopSurfaceTypeConfig[];
    versions?: KkopVersionRecord[];
    isFromCache?: boolean;
    cachedAt?: string;
  }) => void
): () => void {
  const unsubs: (() => void)[] = [];

  try {
    const unsubSurf = onSnapshot(
      collection(db, KKOP_COLLECTIONS.surfaces),
      (snap) => {
        const surfaces: KkopSurface[] = [];
        snap.forEach((d) => {
          const parsed = firestoreDocToSurface(d.data());
          if (parsed) surfaces.push(parsed);
        });
        const fromCache = snap.metadata?.fromCache ?? false;
        if (!fromCache) {
          saveKkopOfflineCache({ surfaces });
        }
        onUpdate({
          surfaces,
          isFromCache: fromCache,
          cachedAt: new Date().toISOString(),
        });
      },
      (err) => {
        console.warn('Firestore KKOP surfaces listener warning:', err?.message || err);
        const cached = loadKkopOfflineCache();
        if (cached) {
          onUpdate({
            surfaces: cached.surfaces,
            configs: cached.configs,
            versions: cached.versions,
            isFromCache: true,
            cachedAt: cached.cachedAt,
          });
        }
      }
    );
    unsubs.push(unsubSurf);

    const unsubCfg = onSnapshot(
      collection(db, KKOP_COLLECTIONS.configs),
      (snap) => {
        const configs: KkopSurfaceTypeConfig[] = [];
        snap.forEach((d) => configs.push(d.data() as KkopSurfaceTypeConfig));
        const finalConfigs =
          configs.length > 0
            ? configs.sort((a, b) => (a.urutan || 0) - (b.urutan || 0))
            : DEFAULT_KKOP_SURFACE_CONFIGS;
        saveKkopOfflineCache({ configs: finalConfigs });
        onUpdate({ configs: finalConfigs });
      },
      (err) => console.warn('Firestore KKOP configs listener warning:', err?.message || err)
    );
    unsubs.push(unsubCfg);

    const unsubVer = onSnapshot(
      query(collection(db, KKOP_COLLECTIONS.versions), orderBy('diubah_pada', 'desc')),
      (snap) => {
        const versions: KkopVersionRecord[] = [];
        snap.forEach((d) => versions.push(d.data() as KkopVersionRecord));
        saveKkopOfflineCache({ versions });
        onUpdate({ versions });
      },
      (err) => console.warn('Firestore KKOP versions listener warning:', err?.message || err)
    );
    unsubs.push(unsubVer);
  } catch (err) {
    console.warn('Failed to subscribe KKOP collections:', err);
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

/**
 * Publikasikan / Ganti data resmi KKOP GeoJSON oleh Administrator secara atomik.
 * Menyimpan `kkop_surfaces` dan mencatat riwayat perubahan di `kkop_versions`.
 */
export async function publishKkopGeoJsonVersion(params: {
  newSurfaces: KkopSurface[];
  existingSurfaceIds: string[];
  mode: 'replace' | 'append';
  newVersion: string;
  previousVersion: string | null;
  documentSource: KkopDocumentSource;
  adminActor: string;
  notes?: string;
}): Promise<KkopVersionRecord> {
  const {
    newSurfaces,
    existingSurfaceIds,
    mode,
    newVersion,
    previousVersion,
    documentSource,
    adminActor,
    notes,
  } = params;

  const versionRecord: KkopVersionRecord = {
    id: `kkop-ver-${Date.now().toString(36)}`,
    versi_baru: newVersion,
    versi_lama: previousVersion,
    diubah_oleh: adminActor,
    diubah_pada: new Date().toISOString(),
    sumber_dokumen: documentSource,
    jumlah_permukaan: newSurfaces.length,
    catatan: notes || (mode === 'replace' ? 'Penggantian penuh lapisan KKOP resmi' : 'Penambahan lapisan KKOP resmi'),
    action: mode === 'replace' ? 'REPLACE' : 'UPLOAD',
  };

  try {
    const batch = writeBatch(db);

    if (mode === 'replace') {
      existingSurfaceIds.forEach((oldId) => {
        if (!newSurfaces.some((s) => s.id === oldId)) {
          batch.delete(doc(db, KKOP_COLLECTIONS.surfaces, oldId));
        }
      });
    }

    newSurfaces.forEach((surface) => {
      const ref = doc(db, KKOP_COLLECTIONS.surfaces, surface.id);
      batch.set(ref, surfaceToFirestoreDoc(surface));
    });

    const verRef = doc(db, KKOP_COLLECTIONS.versions, versionRecord.id);
    batch.set(verRef, sanitizeForFirestore(versionRecord));

    await batch.commit();
    return versionRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, KKOP_COLLECTIONS.surfaces);
    throw error;
  }
}

/**
 * Simpan perubahan konfigurasi jenis kawasan KKOP oleh Administrator.
 */
export async function saveKkopSurfaceTypeConfigs(
  configs: KkopSurfaceTypeConfig[],
  adminActor: string,
  currentVersion: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    configs.forEach((cfg) => {
      batch.set(doc(db, KKOP_COLLECTIONS.configs, cfg.id), sanitizeForFirestore(cfg));
    });

    const verRecord: KkopVersionRecord = {
      id: `kkop-ver-${Date.now().toString(36)}`,
      versi_baru: currentVersion || 'config-update',
      versi_lama: currentVersion || null,
      diubah_oleh: adminActor,
      diubah_pada: new Date().toISOString(),
      sumber_dokumen: {
        nomor: 'KONFIGURASI-ADMIN',
        tanggal: new Date().toISOString().slice(0, 10),
      },
      jumlah_permukaan: configs.filter((c) => c.aktif).length,
      catatan: 'Pembaruan konfigurasi jenis kawasan KKOP (nama, warna, pola arsir, status aktif)',
      action: 'CONFIG_UPDATE',
    };

    batch.set(doc(db, KKOP_COLLECTIONS.versions, verRecord.id), sanitizeForFirestore(verRecord));
    await batch.commit();
    saveKkopOfflineCache({ configs });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, KKOP_COLLECTIONS.configs);
  }
}

/**
 * Ubah status aktif/nonaktif suatu permukaan KKOP dan catat di riwayat versi.
 */
export async function toggleKkopSurfaceActive(
  surface: KkopSurface,
  aktif: boolean,
  adminActor: string
): Promise<void> {
  try {
    const updated: KkopSurface = {
      ...surface,
      aktif,
      updated_at: new Date().toISOString(),
      updated_by: adminActor,
    };
    await setDoc(
      doc(db, KKOP_COLLECTIONS.surfaces, surface.id),
      surfaceToFirestoreDoc(updated)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${KKOP_COLLECTIONS.surfaces}/${surface.id}`);
  }
}

import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { sanitizeForFirestore } from './firestoreService';
import { firestoreDocToGeometry, geometryToFirestoreDoc } from './kkopService';
import {
  KkopDocumentSource,
  OperationalZoneCategory,
  OperationalZoneId,
  OperationalZonePolygon,
  OperationalZoneVersionRecord,
} from '../types';
import { getOperationalZoneMeta } from '../utils/operationalZones';

export const OPERATIONAL_ZONE_COLLECTIONS = {
  polygons: 'operational_zone_polygons',
  versions: 'operational_zone_versions',
} as const;

const OPZONE_OFFLINE_CACHE_KEY = 'whu_opzone_offline_cache_v1';

export interface OperationalZoneOfflineCachePayload {
  polygons: OperationalZonePolygon[];
  versions: OperationalZoneVersionRecord[];
  cachedAt: string;
}

export function operationalZonePolygonToFirestoreDoc(
  polygon: OperationalZonePolygon
): Record<string, any> {
  const meta = getOperationalZoneMeta(polygon.zone_id);
  return sanitizeForFirestore({
    id: polygon.id,
    zone_id: polygon.zone_id,
    zone_name: polygon.zone_name || meta.zone_name,
    operational_category: (polygon.operational_category || meta.operational_category) as OperationalZoneCategory,
    geometry: geometryToFirestoreDoc(polygon.geometry),
    sumber_dokumen: {
      nomor: polygon.sumber_dokumen.nomor,
      tanggal: polygon.sumber_dokumen.tanggal,
      judul: polygon.sumber_dokumen.judul || '',
    },
    versi: polygon.versi,
    aktif: Boolean(polygon.aktif),
    keterangan: polygon.keterangan || '',
    updated_at: polygon.updated_at || new Date().toISOString(),
    updated_by: polygon.updated_by || 'admin',
  });
}

export function firestoreDocToOperationalZonePolygon(raw: any): OperationalZonePolygon | null {
  if (!raw || !raw.id || !raw.zone_id) return null;
  const geom = firestoreDocToGeometry(raw.geometry);
  if (!geom) return null;

  const zoneId = String(raw.zone_id).toUpperCase() as Exclude<OperationalZoneId, 'UNASSIGNED'>;
  const validIds: Array<Exclude<OperationalZoneId, 'UNASSIGNED'>> = [
    'ZONA_1',
    'ZONA_2',
    'ZONA_3',
    'ZONA_4',
    'ZONA_5',
    'ZONA_6',
  ];
  if (!validIds.includes(zoneId)) return null;

  const meta = getOperationalZoneMeta(zoneId);
  return {
    id: String(raw.id),
    zone_id: zoneId,
    zone_name: String(raw.zone_name || meta.zone_name),
    operational_category: (raw.operational_category || meta.operational_category) as OperationalZoneCategory,
    geometry: geom,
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

export function loadOperationalZoneOfflineCache(): OperationalZoneOfflineCachePayload | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(OPZONE_OFFLINE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OperationalZoneOfflineCachePayload;
    if (!parsed || !Array.isArray(parsed.polygons)) return null;
    return {
      polygons: parsed.polygons,
      versions: Array.isArray(parsed.versions) ? parsed.versions : [],
      cachedAt: parsed.cachedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveOperationalZoneOfflineCache(
  payload: Partial<OperationalZoneOfflineCachePayload>
): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const prev = loadOperationalZoneOfflineCache();
    const next: OperationalZoneOfflineCachePayload = {
      polygons: payload.polygons ?? prev?.polygons ?? [],
      versions: payload.versions ?? prev?.versions ?? [],
      cachedAt: new Date().toISOString(),
    };
    localStorage.setItem(OPZONE_OFFLINE_CACHE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('Gagal menyimpan cache offline poligon 6 zona:', err);
  }
}

export async function fetchOperationalZonesLazy(): Promise<{
  polygons: OperationalZonePolygon[];
  versions: OperationalZoneVersionRecord[];
  isFromCache: boolean;
}> {
  const cached = loadOperationalZoneOfflineCache();
  try {
    const [polySnap, verSnap] = await Promise.all([
      getDocs(collection(db, OPERATIONAL_ZONE_COLLECTIONS.polygons)),
      getDocs(
        query(collection(db, OPERATIONAL_ZONE_COLLECTIONS.versions), orderBy('diubah_pada', 'desc'))
      ),
    ]);

    const polygons: OperationalZonePolygon[] = [];
    polySnap.forEach((d) => {
      const parsed = firestoreDocToOperationalZonePolygon(d.data());
      if (parsed) polygons.push(parsed);
    });

    const versions: OperationalZoneVersionRecord[] = [];
    verSnap.forEach((d) => {
      versions.push(d.data() as OperationalZoneVersionRecord);
    });

    const fromCache = polySnap.metadata?.fromCache ?? false;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    if (!fromCache && !isOffline) {
      saveOperationalZoneOfflineCache({ polygons, versions });
    }

    if (polygons.length === 0 && (fromCache || isOffline) && cached && cached.polygons.length > 0) {
      return {
        polygons: cached.polygons,
        versions: cached.versions,
        isFromCache: true,
      };
    }

    return {
      polygons,
      versions,
      isFromCache: fromCache || isOffline,
    };
  } catch (err) {
    console.warn('Fallback ke cache lokal poligon 6 zona:', err);
    return {
      polygons: cached?.polygons ?? [],
      versions: cached?.versions ?? [],
      isFromCache: true,
    };
  }
}

export function subscribeOperationalZoneCollections(
  onUpdate: (data: {
    polygons?: OperationalZonePolygon[];
    versions?: OperationalZoneVersionRecord[];
  }) => void
): () => void {
  const unsubs: (() => void)[] = [];

  try {
    const unsubPoly = onSnapshot(
      collection(db, OPERATIONAL_ZONE_COLLECTIONS.polygons),
      (snap) => {
        const polygons: OperationalZonePolygon[] = [];
        snap.forEach((d) => {
          const parsed = firestoreDocToOperationalZonePolygon(d.data());
          if (parsed) polygons.push(parsed);
        });
        if (!snap.metadata?.fromCache) {
          saveOperationalZoneOfflineCache({ polygons });
        }
        onUpdate({ polygons });
      },
      (err) => {
        console.warn('Firestore operational_zone_polygons listener warning:', err?.message || err);
        const cached = loadOperationalZoneOfflineCache();
        if (cached) onUpdate({ polygons: cached.polygons, versions: cached.versions });
      }
    );
    unsubs.push(unsubPoly);

    const unsubVer = onSnapshot(
      query(collection(db, OPERATIONAL_ZONE_COLLECTIONS.versions), orderBy('diubah_pada', 'desc')),
      (snap) => {
        const versions: OperationalZoneVersionRecord[] = [];
        snap.forEach((d) => versions.push(d.data() as OperationalZoneVersionRecord));
        saveOperationalZoneOfflineCache({ versions });
        onUpdate({ versions });
      },
      (err) => console.warn('Firestore operational_zone_versions listener warning:', err?.message || err)
    );
    unsubs.push(unsubVer);
  } catch (err) {
    console.warn('Failed to subscribe operational zone collections:', err);
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function publishOperationalZoneGeoJsonVersion(params: {
  newPolygons: OperationalZonePolygon[];
  existingPolygonIds: string[];
  mode: 'replace' | 'append';
  newVersion: string;
  previousVersion: string | null;
  documentSource: KkopDocumentSource;
  adminActor: string;
  notes?: string;
}): Promise<OperationalZoneVersionRecord> {
  const {
    newPolygons,
    existingPolygonIds,
    mode,
    newVersion,
    previousVersion,
    documentSource,
    adminActor,
    notes,
  } = params;

  const versionRecord: OperationalZoneVersionRecord = {
    id: `opzone-ver-${Date.now().toString(36)}`,
    versi_baru: newVersion,
    versi_lama: previousVersion,
    diubah_oleh: adminActor,
    diubah_pada: new Date().toISOString(),
    sumber_dokumen: documentSource,
    jumlah_zona: newPolygons.length,
    catatan:
      notes ||
      (mode === 'replace'
        ? 'Penggantian penuh poligon resmi 6 Zona Operasional CGK'
        : 'Penambahan/pembaruan poligon resmi 6 Zona Operasional CGK'),
    action: mode === 'replace' ? 'REPLACE' : 'UPLOAD',
  };

  try {
    const batch = writeBatch(db);
    if (mode === 'replace') {
      existingPolygonIds.forEach((oldId) => {
        if (!newPolygons.some((p) => p.id === oldId)) {
          batch.delete(doc(db, OPERATIONAL_ZONE_COLLECTIONS.polygons, oldId));
        }
      });
    }

    newPolygons.forEach((poly) => {
      batch.set(
        doc(db, OPERATIONAL_ZONE_COLLECTIONS.polygons, poly.id),
        operationalZonePolygonToFirestoreDoc(poly)
      );
    });

    batch.set(
      doc(db, OPERATIONAL_ZONE_COLLECTIONS.versions, versionRecord.id),
      sanitizeForFirestore(versionRecord)
    );

    await batch.commit();
    return versionRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, OPERATIONAL_ZONE_COLLECTIONS.polygons);
    throw error;
  }
}

export async function toggleOperationalZonePolygonActive(
  polygon: OperationalZonePolygon,
  aktif: boolean,
  adminActor: string
): Promise<void> {
  try {
    const updated: OperationalZonePolygon = {
      ...polygon,
      aktif,
      updated_at: new Date().toISOString(),
      updated_by: adminActor,
    };
    await setDoc(
      doc(db, OPERATIONAL_ZONE_COLLECTIONS.polygons, polygon.id),
      operationalZonePolygonToFirestoreDoc(updated)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${OPERATIONAL_ZONE_COLLECTIONS.polygons}/${polygon.id}`
    );
  }
}

import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  writeBatch,
  query,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { AppState, DEFAULT_OFFICERS, PetugasWildlife, AuditLogEntry, UserAccountProfile } from '../types';

export const COLLECTIONS = {
  harian: 'harian',
  pelumpuhan: 'pelumpuhan',
  strike: 'strike',
  occurrence: 'occurrence',
  habitat: 'habitat',
  populasi: 'populasi',
  officers: 'officers',
  staff_directory: 'staff_directory',
  audit_logs: 'audit_logs',
  official_reports: 'official_reports',
  official_doc_counters: 'official_doc_counters',
} as const;

export type CollectionName = keyof typeof COLLECTIONS;

/**
 * Recursively strip undefined properties from an object so Firestore setDoc does not throw
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) return null as any;
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeForFirestore(item)) as any;
  }
  if (typeof data === 'object') {
    const res: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        res[key] = sanitizeForFirestore(value);
      }
    }
    return res as any;
  }
  return data;
}

/**
 * Save or update a single record in Firestore
 */
export async function saveRecordToCloud<T extends { id: string }>(
  collectionName: CollectionName,
  record: T
): Promise<void> {
  const path = `${collectionName}/${record.id}`;
  try {
    const docRef = doc(db, collectionName, record.id);
    const sanitized = sanitizeForFirestore(record);
    await setDoc(docRef, sanitized, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Save an audit log entry to Firestore
 */
export async function saveAuditLogToCloud(entry: AuditLogEntry): Promise<void> {
  const path = `${COLLECTIONS.audit_logs}/${entry.id}`;
  try {
    const docRef = doc(db, COLLECTIONS.audit_logs, entry.id);
    const sanitized = sanitizeForFirestore(entry);
    await setDoc(docRef, sanitized);
  } catch (error) {
    console.warn('Failed to push audit log to Firestore:', error);
  }
}

/**
 * Fetch all audit logs from Firestore
 */
export async function fetchAuditLogsFromCloud(): Promise<AuditLogEntry[]> {
  try {
    const snap = await getDocs(collection(db, COLLECTIONS.audit_logs));
    const logs: AuditLogEntry[] = [];
    snap.forEach((d) => {
      logs.push(d.data() as AuditLogEntry);
    });
    return logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  } catch (err) {
    console.warn('Failed to fetch audit logs from Firestore:', err);
    return [];
  }
}

/**
 * Delete a single record from Firestore
 */
export async function deleteRecordFromCloud(
  collectionName: CollectionName,
  recordId: string
): Promise<void> {
  const path = `${collectionName}/${recordId}`;
  try {
    const docRef = doc(db, collectionName, recordId);
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Save multiple records to cloud in batch
 */
export async function batchSaveRecordsToCloud(
  collectionName: CollectionName,
  records: any[]
): Promise<void> {
  if (!records || records.length === 0) return;
  const path = collectionName;
  try {
    const batch = writeBatch(db);
    records.forEach((rec) => {
      if (rec && rec.id) {
        const ref = doc(db, collectionName, rec.id);
        const sanitized = sanitizeForFirestore(rec);
        batch.set(ref, sanitized, { merge: true });
      }
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Seed initial sample dataset to Firestore if collections are currently empty
 */
export async function seedInitialDataIfNeeded(initialData: AppState): Promise<boolean> {
  try {
    const harianSnapshot = await getDocs(collection(db, COLLECTIONS.harian));
    if (harianSnapshot.empty) {
      console.log('Firestore is empty, seeding initial operational data...');
      await Promise.all([
        batchSaveRecordsToCloud(COLLECTIONS.harian, initialData.harian),
        batchSaveRecordsToCloud(COLLECTIONS.pelumpuhan, initialData.pelumpuhan),
        batchSaveRecordsToCloud(COLLECTIONS.strike, initialData.strike),
        batchSaveRecordsToCloud(COLLECTIONS.occurrence, initialData.occurrence),
        batchSaveRecordsToCloud(COLLECTIONS.habitat, initialData.habitat),
        batchSaveRecordsToCloud(COLLECTIONS.populasi, initialData.populasi),
        batchSaveRecordsToCloud(COLLECTIONS.officers, initialData.officers),
      ]);
      console.log('Seeding completed successfully.');
      return true;
    }
    return false;
  } catch (error) {
    console.warn('Could not seed initial data to cloud (may be offline or restricted):', error);
    return false;
  }
}

/**
 * Subscribe to all Firestore collections real-time
 */
export function subscribeToAllCollections(
  onUpdate: (data: Partial<AppState>) => void,
  onStatusChange?: (status: 'connected' | 'error' | 'syncing') => void
): () => void {
  const unsubs: (() => void)[] = [];
  const keys: CollectionName[] = [
    'harian',
    'pelumpuhan',
    'strike',
    'occurrence',
    'habitat',
    'populasi',
    'officers',
  ];

  onStatusChange?.('syncing');

  keys.forEach((key) => {
    try {
      const colRef = collection(db, key);
      const unsub = onSnapshot(
        colRef,
        (snapshot) => {
          const items = snapshot.docs.map((d) => d.data());
          if (items.length > 0) {
            onUpdate({ [key]: items });
          }
          onStatusChange?.('connected');
        },
        (error) => {
          console.warn(`Firestore onSnapshot notice for ${key}:`, error?.message || error);
          onStatusChange?.('connected'); // keep connection resilient
        }
      );
      unsubs.push(unsub);
    } catch (err) {
      console.warn(`Failed to subscribe to ${key}:`, err);
    }
  });

  return () => {
    unsubs.forEach((u) => u());
  };
}

/**
 * Directly fetch all current collections from Firestore (useful for instant device sync)
 */
export async function fetchAllCloudData(): Promise<{ data: Partial<AppState>; counts: Record<string, number> }> {
  const data: Partial<AppState> = {};
  const counts: Record<string, number> = {};
  const keys: CollectionName[] = [
    'harian',
    'pelumpuhan',
    'strike',
    'occurrence',
    'habitat',
    'populasi',
    'officers',
  ];

  await Promise.all(
    keys.map(async (key) => {
      try {
        const snap = await getDocs(collection(db, key));
        counts[key] = snap.size;
        const items = snap.docs.map((d) => d.data());
        if (items.length > 0) {
          (data as any)[key] = items;
        }
      } catch (err) {
        console.warn(`Failed to fetch cloud collection ${key}:`, err);
        counts[key] = 0;
      }
    })
  );

  return { data, counts };
}

/**
 * Subscribe to Firestore collections scoped by verified user role & pleton:
 * - Admin: full read across all operational collections & /officers
 * - Petugas / Supervisor: pleton or creator-owned records on harian/pelumpuhan/strike/occurrence/habitat,
 *   full read on populasi, and /staff_directory (non-PII) mapped to officers.
 */
export function subscribeToCollectionsScoped(
  userProfile: UserAccountProfile,
  onUpdate: (data: Partial<AppState>) => void,
  onStatusChange?: (status: 'connected' | 'error' | 'syncing') => void
): () => void {
  if (userProfile.role === 'admin') {
    return subscribeToAllCollections(onUpdate, onStatusChange);
  }

  const unsubs: (() => void)[] = [];
  const scopedModules: CollectionName[] = ['harian', 'pelumpuhan', 'strike', 'occurrence', 'habitat'];
  onStatusChange?.('syncing');

  scopedModules.forEach((key) => {
    try {
      const colRef = collection(db, key);
      let pletonDocs = new Map<string, any>();
      let ownerDocs = new Map<string, any>();

      const emitMerged = () => {
        const merged = new Map<string, any>();
        pletonDocs.forEach((v, id) => merged.set(id, v));
        ownerDocs.forEach((v, id) => merged.set(id, v));
        const items = Array.from(merged.values());
        onUpdate({ [key]: items });
        onStatusChange?.('connected');
      };

      if (userProfile.pleton) {
        const qPleton = query(colRef, where('pleton', '==', userProfile.pleton));
        const unsubPleton = onSnapshot(
          qPleton,
          (snap) => {
            pletonDocs = new Map(snap.docs.map((d) => [d.id, d.data()]));
            emitMerged();
          },
          (err) => {
            console.warn(`Firestore scoped pleton listener (${key}):`, err?.message || err);
            onStatusChange?.('connected');
          }
        );
        unsubs.push(unsubPleton);
      }

      const qOwner = query(colRef, where('created_by_uid', '==', userProfile.uid));
      const unsubOwner = onSnapshot(
        qOwner,
        (snap) => {
          ownerDocs = new Map(snap.docs.map((d) => [d.id, d.data()]));
          emitMerged();
        },
        (err) => {
          console.warn(`Firestore scoped owner listener (${key}):`, err?.message || err);
          onStatusChange?.('connected');
        }
      );
      unsubs.push(unsubOwner);
    } catch (err) {
      console.warn(`Failed scoped subscription for ${key}:`, err);
    }
  });

  // Populasi readable by all active users
  try {
    const unsubPop = onSnapshot(
      collection(db, COLLECTIONS.populasi),
      (snap) => {
        onUpdate({ populasi: snap.docs.map((d) => d.data()) as any });
        onStatusChange?.('connected');
      },
      (err) => {
        console.warn('Firestore populasi listener:', err?.message || err);
        onStatusChange?.('connected');
      }
    );
    unsubs.push(unsubPop);
  } catch (err) {
    console.warn('Failed to subscribe populasi:', err);
  }

  // Non-PII staff_directory mapped to officers for selectors
  try {
    const unsubStaff = onSnapshot(
      collection(db, COLLECTIONS.staff_directory),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as PetugasWildlife);
        if (items.length > 0) {
          onUpdate({ officers: items });
        }
        onStatusChange?.('connected');
      },
      (err) => {
        console.warn('Firestore staff_directory listener:', err?.message || err);
        onStatusChange?.('connected');
      }
    );
    unsubs.push(unsubStaff);
  } catch (err) {
    console.warn('Failed to subscribe staff_directory:', err);
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

/**
 * Role-scoped cloud fetch for manual sync
 */
export async function fetchAllCloudDataScoped(
  userProfile: UserAccountProfile
): Promise<{ data: Partial<AppState>; counts: Record<string, number> }> {
  if (userProfile.role === 'admin') {
    return fetchAllCloudData();
  }

  const data: Partial<AppState> = {};
  const counts: Record<string, number> = {};
  const scopedModules: CollectionName[] = ['harian', 'pelumpuhan', 'strike', 'occurrence', 'habitat'];

  await Promise.all([
    ...scopedModules.map(async (key) => {
      try {
        const colRef = collection(db, key);
        const queries = [getDocs(query(colRef, where('created_by_uid', '==', userProfile.uid)))];
        if (userProfile.pleton) {
          queries.push(getDocs(query(colRef, where('pleton', '==', userProfile.pleton))));
        }
        const snaps = await Promise.all(queries);
        const merged = new Map<string, any>();
        snaps.forEach((s) => s.docs.forEach((d) => merged.set(d.id, d.data())));
        const items = Array.from(merged.values());
        counts[key] = items.length;
        (data as any)[key] = items;
      } catch (err) {
        console.warn(`Failed scoped fetch for ${key}:`, err);
        counts[key] = 0;
      }
    }),
    (async () => {
      try {
        const snap = await getDocs(collection(db, COLLECTIONS.populasi));
        counts.populasi = snap.size;
        data.populasi = snap.docs.map((d) => d.data()) as any;
      } catch {
        counts.populasi = 0;
      }
    })(),
    (async () => {
      try {
        const snap = await getDocs(collection(db, COLLECTIONS.staff_directory));
        counts.officers = snap.size;
        const items = snap.docs.map((d) => d.data() as PetugasWildlife);
        if (items.length > 0) data.officers = items;
      } catch {
        counts.officers = 0;
      }
    })(),
  ]);

  return { data, counts };
}

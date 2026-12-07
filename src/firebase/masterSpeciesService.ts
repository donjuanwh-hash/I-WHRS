import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { sanitizeForFirestore } from './firestoreService';
import {
  CustomSpeciesReviewItem,
  DEFAULT_OFFICIAL_REPORT_SETTINGS,
  MASTER_BURUNG_BAB2_SEED,
  MasterBurungBab2Item,
  OfficialReportSettings,
  sortMasterSpeciesAlphabetical,
} from '../data/masterBurungBab2';

export const MASTER_BURUNG_BAB2_COLLECTION = 'master_burung_bab2';
export const CUSTOM_SPECIES_REVIEWS_COLLECTION = 'custom_species_reviews';
export const OFFICIAL_REPORT_SETTINGS_COLLECTION = 'official_report_settings';

export function subscribeMasterBurungBab2(
  onUpdate: (items: MasterBurungBab2Item[], loaded: boolean) => void
): () => void {
  const colRef = collection(db, MASTER_BURUNG_BAB2_COLLECTION);
  return onSnapshot(
    colRef,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as MasterBurungBab2Item);
      onUpdate(sortMasterSpeciesAlphabetical(items), true);
    },
    (err) => {
      console.warn('master_burung_bab2 listener error:', err?.message || err);
      onUpdate([], true);
    }
  );
}

export async function fetchMasterBurungBab2Once(): Promise<MasterBurungBab2Item[]> {
  try {
    const snap = await getDocs(collection(db, MASTER_BURUNG_BAB2_COLLECTION));
    return sortMasterSpeciesAlphabetical(
      snap.docs.map((d) => d.data() as MasterBurungBab2Item)
    );
  } catch (err) {
    console.warn('Failed to fetch master_burung_bab2:', err);
    return [];
  }
}

/**
 * Admin-only bulk import of the exact 60 BAB 2 species into Firestore.
 */
export async function importMasterBurungBab2Seed(actorName: string): Promise<number> {
  const path = MASTER_BURUNG_BAB2_COLLECTION;
  try {
    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();
    MASTER_BURUNG_BAB2_SEED.forEach((item) => {
      const ref = doc(db, MASTER_BURUNG_BAB2_COLLECTION, item.kode);
      batch.set(
        ref,
        sanitizeForFirestore({
          ...item,
          updatedAt: nowIso,
          updatedBy: actorName,
        }),
        { merge: true }
      );
    });
    await batch.commit();
    return MASTER_BURUNG_BAB2_SEED.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return 0;
  }
}

export async function saveMasterBurungBab2Item(
  item: MasterBurungBab2Item,
  actorName: string
): Promise<void> {
  const path = `${MASTER_BURUNG_BAB2_COLLECTION}/${item.kode}`;
  try {
    const ref = doc(db, MASTER_BURUNG_BAB2_COLLECTION, item.kode);
    await setDoc(
      ref,
      sanitizeForFirestore({
        ...item,
        updatedAt: new Date().toISOString(),
        updatedBy: actorName,
      }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCustomSpeciesReviews(
  onUpdate: (items: CustomSpeciesReviewItem[]) => void
): () => void {
  const colRef = collection(db, CUSTOM_SPECIES_REVIEWS_COLLECTION);
  return onSnapshot(
    colRef,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as CustomSpeciesReviewItem)
        .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
      onUpdate(items);
    },
    (err) => {
      console.warn('custom_species_reviews listener error:', err?.message || err);
    }
  );
}

export async function submitCustomSpeciesForAdminReview(
  item: CustomSpeciesReviewItem
): Promise<void> {
  const path = `${CUSTOM_SPECIES_REVIEWS_COLLECTION}/${item.id}`;
  try {
    const ref = doc(db, CUSTOM_SPECIES_REVIEWS_COLLECTION, item.id);
    await setDoc(ref, sanitizeForFirestore(item), { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeOfficialReportSettings(
  onUpdate: (settings: OfficialReportSettings) => void
): () => void {
  const ref = doc(db, OFFICIAL_REPORT_SETTINGS_COLLECTION, 'default');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<OfficialReportSettings>;
        onUpdate({
          id: 'default',
          weatherExpiryMinutes: Number(data.weatherExpiryMinutes) > 0 ? Number(data.weatherExpiryMinutes) : 60,
          worPeriodicIntervalMinutes:
            Number(data.worPeriodicIntervalMinutes) > 0 ? Number(data.worPeriodicIntervalMinutes) : 30,
          updatedAtIso: data.updatedAtIso || '',
          updatedBy: data.updatedBy || 'Administrator',
        });
      } else {
        onUpdate(DEFAULT_OFFICIAL_REPORT_SETTINGS);
      }
    },
    () => {
      onUpdate(DEFAULT_OFFICIAL_REPORT_SETTINGS);
    }
  );
}

export async function saveOfficialReportSettings(
  settings: OfficialReportSettings
): Promise<void> {
  const path = `${OFFICIAL_REPORT_SETTINGS_COLLECTION}/default`;
  try {
    const ref = doc(db, OFFICIAL_REPORT_SETTINGS_COLLECTION, 'default');
    await setDoc(ref, sanitizeForFirestore({ ...settings, id: 'default' }), { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

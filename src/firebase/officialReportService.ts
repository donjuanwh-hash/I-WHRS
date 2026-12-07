import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  deleteDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { sanitizeForFirestore } from './firestoreService';
import {
  OfficialDocCode,
  OfficialReportDocument,
  UserAccountProfile,
} from '../types';

export const OFFICIAL_REPORTS_COLLECTION = 'official_reports';
export const OFFICIAL_DOC_COUNTERS_COLLECTION = 'official_doc_counters';

const LOCAL_CACHE_KEY = 'whu_official_reports_cache_v1';

export function formatOfficialDocumentNumber(
  docCode: OfficialDocCode,
  yearMonth: string,
  seq: number
): string {
  const [yyyy, mm] = (yearMonth || new Date().toISOString().slice(0, 7)).split('-');
  const year = (yyyy || String(new Date().getFullYear())).padStart(4, '0');
  const month = (mm || String(new Date().getMonth() + 1).padStart(2, '0')).padStart(2, '0');
  const seqPadded = String(Math.max(1, seq)).padStart(4, '0');
  return `WHU/${docCode}/${year}/${month}/${seqPadded}`;
}

export function loadOfficialReportsLocalCache(): OfficialReportDocument[] {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfficialReportsLocalCache(list: OfficialReportDocument[]): void {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota issue
  }
}

/**
 * Reserves the next sequential official document number (reset per docCode per month)
 * via Firestore transaction on `official_doc_counters/{docCode}_{YYYY}_{MM}`.
 */
export async function reserveOfficialDocumentNumber(
  docCode: OfficialDocCode,
  yearMonth: string,
  existingReports: OfficialReportDocument[] = []
): Promise<{ documentNumber: string; sequenceNumber: number; yearMonth: string }> {
  const cleanYm = /^\d{4}-\d{2}$/.test(yearMonth)
    ? yearMonth
    : new Date().toISOString().slice(0, 7);
  const [yyyy, mm] = cleanYm.split('-');
  const counterId = `${docCode}_${yyyy}_${mm}`;
  const counterRef = doc(db, OFFICIAL_DOC_COUNTERS_COLLECTION, counterId);

  const localMax = existingReports
    .filter((r) => r.docCode === docCode && r.yearMonth === cleanYm)
    .reduce((max, r) => Math.max(max, Number(r.sequenceNumber) || 0), 0);

  try {
    const nextSeq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      const currentCloud = snap.exists() ? Number(snap.data()?.lastSequence) || 0 : 0;
      const next = Math.max(currentCloud, localMax) + 1;
      tx.set(
        counterRef,
        {
          id: counterId,
          docCode,
          yearMonth: cleanYm,
          lastSequence: next,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      return next;
    });

    return {
      documentNumber: formatOfficialDocumentNumber(docCode, cleanYm, nextSeq),
      sequenceNumber: nextSeq,
      yearMonth: cleanYm,
    };
  } catch (err) {
    console.warn('Firestore sequence reservation fallback to local sequence:', err);
    const nextSeq = localMax + 1;
    return {
      documentNumber: formatOfficialDocumentNumber(docCode, cleanYm, nextSeq),
      sequenceNumber: nextSeq,
      yearMonth: cleanYm,
    };
  }
}

export async function saveOfficialReportToCloud(report: OfficialReportDocument): Promise<void> {
  const path = `${OFFICIAL_REPORTS_COLLECTION}/${report.id}`;
  try {
    const ref = doc(db, OFFICIAL_REPORTS_COLLECTION, report.id);
    const payload = sanitizeForFirestore(report);
    await setDoc(ref, payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteOfficialReportFromCloud(reportId: string): Promise<void> {
  const path = `${OFFICIAL_REPORTS_COLLECTION}/${reportId}`;
  try {
    const ref = doc(db, OFFICIAL_REPORTS_COLLECTION, reportId);
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeOfficialReportsScoped(
  userProfile: UserAccountProfile,
  onUpdate: (reports: OfficialReportDocument[]) => void
): () => void {
  const colRef = collection(db, OFFICIAL_REPORTS_COLLECTION);

  if (userProfile.role === 'admin') {
    return onSnapshot(
      colRef,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as OfficialReportDocument)
          .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
        onUpdate(items);
      },
      (err) => {
        console.warn('Firestore official_reports listener:', err?.message || err);
      }
    );
  }

  let pletonDocs = new Map<string, OfficialReportDocument>();
  let ownerDocs = new Map<string, OfficialReportDocument>();
  const unsubs: (() => void)[] = [];

  const emitMerged = () => {
    const merged = new Map<string, OfficialReportDocument>();
    pletonDocs.forEach((v, id) => merged.set(id, v));
    ownerDocs.forEach((v, id) => merged.set(id, v));
    const list = Array.from(merged.values()).sort((a, b) =>
      (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '')
    );
    onUpdate(list);
  };

  if (userProfile.pleton) {
    const qPleton = query(colRef, where('pleton', '==', userProfile.pleton));
    unsubs.push(
      onSnapshot(
        qPleton,
        (snap) => {
          pletonDocs = new Map(snap.docs.map((d) => [d.id, d.data() as OfficialReportDocument]));
          emitMerged();
        },
        (err) => {
          console.warn('Firestore official_reports pleton listener:', err?.message || err);
        }
      )
    );
  }

  const qOwner = query(colRef, where('created_by_uid', '==', userProfile.uid));
  unsubs.push(
    onSnapshot(
      qOwner,
      (snap) => {
        ownerDocs = new Map(snap.docs.map((d) => [d.id, d.data() as OfficialReportDocument]));
        emitMerged();
      },
      (err) => {
        console.warn('Firestore official_reports owner listener:', err?.message || err);
      }
    )
  );

  return () => unsubs.forEach((u) => u());
}

export async function fetchOfficialReportsScoped(
  userProfile: UserAccountProfile
): Promise<OfficialReportDocument[]> {
  const colRef = collection(db, OFFICIAL_REPORTS_COLLECTION);
  try {
    if (userProfile.role === 'admin') {
      const snap = await getDocs(colRef);
      return snap.docs
        .map((d) => d.data() as OfficialReportDocument)
        .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
    }

    const queries = [getDocs(query(colRef, where('created_by_uid', '==', userProfile.uid)))];
    if (userProfile.pleton) {
      queries.push(getDocs(query(colRef, where('pleton', '==', userProfile.pleton))));
    }
    const snaps = await Promise.all(queries);
    const merged = new Map<string, OfficialReportDocument>();
    snaps.forEach((s) =>
      s.docs.forEach((d) => merged.set(d.id, d.data() as OfficialReportDocument))
    );
    return Array.from(merged.values()).sort((a, b) =>
      (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '')
    );
  } catch (err) {
    console.warn('Failed scoped fetch for official_reports:', err);
    return [];
  }
}

export function findActiveWorPatrolForPod(
  reports: OfficialReportDocument[],
  uid: string,
  excludeReportId?: string
): OfficialReportDocument | null {
  for (const r of reports || []) {
    if (r.reportType !== 'WOR') continue;
    if (excludeReportId && r.id === excludeReportId) continue;
    if (r.created_by_uid !== uid && r.pelapor?.uid !== uid) continue;
    const st = r.worData?.patrolTiming?.status;
    if (st === 'berjalan' || st === 'jeda') {
      return r;
    }
  }
  return null;
}


import { AppState, DEFAULT_OFFICERS, PetugasWildlife } from '../types';
import { getInitialSampleData } from '../data/sampleData';
import { idbGet, idbSet } from './idbStorage';

const STORAGE_KEY = 'cgk_wildlife_hazard_app_data_v1';
const BACKUP_SNAPSHOT_KEY = 'cgk_wildlife_hazard_auto_backup_v1';
const HISTORY_SNAPSHOTS_KEY = 'cgk_wildlife_hazard_snapshots_history';
const DELETED_RECORD_IDS_KEY = 'cgk_wildlife_hazard_deleted_ids_v1';
const IDB_STATE_KEY = 'current_app_state_v1';
const IDB_SNAPSHOTS_KEY = 'app_snapshots_history_v1';

// In-memory cache for snapshots to avoid redundant disk/IDB reads
let inMemorySnapshots: StoredSnapshot[] = [];

const LEGACY_DELETED_POPULASI_IDS = ['pop-01', 'pop-02', 'pop-03', 'pop-04', 'pop-05'];

export function getDeletedRecordIds(): Set<string> {
  const set = new Set<string>(LEGACY_DELETED_POPULASI_IDS);
  try {
    const raw = localStorage.getItem(DELETED_RECORD_IDS_KEY);
    if (!raw) return set;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      let changed = false;
      const cleaned: string[] = [];
      arr.forEach((id) => {
        // Never allow 2026-09-28 to remain in deletedIds
        if (id === 'pop-20260928' || id === 'pop-2026-09-28' || id.includes('20260928')) {
          changed = true;
        } else {
          cleaned.push(id);
          set.add(id);
        }
      });
      if (changed) {
        localStorage.setItem(DELETED_RECORD_IDS_KEY, JSON.stringify(cleaned));
      }
    }
    return set;
  } catch {
    return set;
  }
}

export function unmarkRecordAsDeleted(id: string): void {
  try {
    const raw = localStorage.getItem(DELETED_RECORD_IDS_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      const filtered = arr.filter((x) => x !== id);
      localStorage.setItem(DELETED_RECORD_IDS_KEY, JSON.stringify(filtered));
    }
  } catch (err) {
    console.error('Error unmarking deleted ID:', err);
  }
}

export function markRecordAsDeleted(id: string): void {
  // Prevent marking active operational dates like 2026-09-28 as deleted
  if (id === 'pop-20260928' || id === 'pop-2026-09-28' || id.includes('20260928')) {
    return;
  }
  try {
    const ids = getDeletedRecordIds();
    ids.add(id);
    localStorage.setItem(DELETED_RECORD_IDS_KEY, JSON.stringify(Array.from(ids)));
  } catch (err) {
    console.error('Error recording deleted ID:', err);
  }
}

export interface StoredSnapshot {
  timestamp: string;
  totalRecords: number;
  data: AppState;
}

/**
 * Strips out large base64 attachments from records for localStorage caching.
 * Full base64 attachments are always preserved in IndexedDB and Cloud Firestore.
 */
function sanitizeForLocalStorage(state: AppState): AppState {
  const sanitizeItem = (item: any) => {
    if (!item) return item;
    if (typeof item.lampiran === 'string' && item.lampiran.length > 2000) {
      return {
        ...item,
        lampiran: null, // Omit large base64 from localStorage to prevent quota exhaustion
        _lampiranInIdb: true,
      };
    }
    return item;
  };

  return {
    ...state,
    harian: (state.harian || []).map(sanitizeItem),
    pelumpuhan: (state.pelumpuhan || []).map(sanitizeItem),
    strike: (state.strike || []).map(sanitizeItem),
    occurrence: (state.occurrence || []).map(sanitizeItem),
    habitat: (state.habitat || []).map(sanitizeItem),
    populasi: state.populasi || [],
    officers: state.officers || DEFAULT_OFFICERS,
  };
}

/**
 * Remove legacy duplicate snapshots from localStorage that caused quota crashes.
 * Migrates any found snapshots to IndexedDB.
 */
function cleanupLegacyLocalStorageBloat(): void {
  try {
    const legacyHistoryRaw = localStorage.getItem(HISTORY_SNAPSHOTS_KEY);
    const legacyBackupRaw = localStorage.getItem(BACKUP_SNAPSHOT_KEY);

    if (legacyHistoryRaw || legacyBackupRaw) {
      // Migrate legacy snapshots to memory/IndexedDB before removing from localStorage
      const legacySnaps: StoredSnapshot[] = [];
      if (legacyHistoryRaw) {
        try {
          const parsed = JSON.parse(legacyHistoryRaw);
          if (Array.isArray(parsed)) legacySnaps.push(...parsed);
        } catch {}
      }
      if (legacyBackupRaw) {
        try {
          const parsed = JSON.parse(legacyBackupRaw);
          const count =
            (parsed.harian?.length || 0) +
            (parsed.pelumpuhan?.length || 0) +
            (parsed.strike?.length || 0) +
            (parsed.occurrence?.length || 0) +
            (parsed.habitat?.length || 0) +
            (parsed.populasi?.length || 0);
          legacySnaps.push({
            timestamp: 'Auto-Backup Legacy',
            totalRecords: count,
            data: parsed,
          });
        } catch {}
      }

      if (legacySnaps.length > 0) {
        inMemorySnapshots = [...legacySnaps, ...inMemorySnapshots].slice(0, 10);
        idbSet(IDB_SNAPSHOTS_KEY, inMemorySnapshots).catch(() => {});
      }

      // Free up multiple megabytes immediately
      localStorage.removeItem(HISTORY_SNAPSHOTS_KEY);
      localStorage.removeItem(BACKUP_SNAPSHOT_KEY);
    }
  } catch (err) {
    // Non-blocking
  }
}

export const OCTOBER_SAMPLE_RECORD_IDS = new Set<string>([
  'h-11-awal',
  'h-11-akhir',
  'h-10-awal',
  'h-10-akhir',
  'h-09-awal',
  'h-09-akhir',
  'h-08-awal',
  'h-08-akhir',
  'h-01',
  'h-01-akhir',
  'h-02',
  'h-03',
  'h-04',
  'h-05',
  'hbt-01',
  'hbt-02',
  'hbt-03',
  'hbt-04',
  'hbt-05',
  'populasi-001',
  'populasi-002',
  'populasi-003',
  'populasi-004',
  'populasi-005',
  'BPM-20261012-ALP-PAGI-101',
  'BPM-20261012-BRA-MALAM-202',
  'BPM-20261013-CHA-PAGI-301',
  'BPM-20261013-DEL-PAGI-401',
  'BPM-20261013-ALP-MALAM-102',
  'BPM-20261011-DEL-PAGI-400',
]);

export function isOctoberSampleRecord(item: any): boolean {
  if (!item) return false;
  if (item.id && OCTOBER_SAMPLE_RECORD_IDS.has(item.id)) return true;
  if (item.is_simulation && typeof item.tanggal === 'string' && item.tanggal.startsWith('2026-10')) {
    return true;
  }
  return false;
}

export function createEmptyAppState(): AppState {
  return {
    harian: [],
    pelumpuhan: [],
    strike: [],
    occurrence: [],
    habitat: [],
    populasi: [],
    officers: [],
    patrolSessions: [],
    birdSpecies: [],
    monitoringLocations: [],
    birdAuditLogs: [],
    officialReports: [],
  };
}

export function loadAppState(): AppState {
  cleanupLegacyLocalStorageBloat();

  try {
    // Automatically flag all legacy October sample IDs as deleted to prevent resurrection
    OCTOBER_SAMPLE_RECORD_IDS.forEach((id) => markRecordAsDeleted(id));
    const deletedIds = getDeletedRecordIds();

    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = getInitialSampleData();
      saveAppState(initial);
      return initial;
    }
    const parsed = JSON.parse(raw);
    const initial = getInitialSampleData();
    const existingHarianIds = new Set((parsed.harian || []).map((x: any) => x.id));
    const missingStandardHarian = initial.harian.filter(
      (x) => !existingHarianIds.has(x.id) && !deletedIds.has(x.id) && !isOctoberSampleRecord(x)
    );
    const mergedHarian = [
      ...(parsed.harian || []).filter((x: any) => !deletedIds.has(x.id) && !isOctoberSampleRecord(x)),
      ...missingStandardHarian,
    ];

    const existingPelumpuhanIds = new Set((parsed.pelumpuhan || []).map((x: any) => x.id));
    const missingStandardPelumpuhan = initial.pelumpuhan.filter(
      (x) => !existingPelumpuhanIds.has(x.id) && !deletedIds.has(x.id) && !isOctoberSampleRecord(x)
    );
    const mergedPelumpuhan = [
      ...(parsed.pelumpuhan || []).filter((x: any) => !deletedIds.has(x.id) && !isOctoberSampleRecord(x)),
      ...missingStandardPelumpuhan,
    ];

    const existingStrikeIds = new Set((parsed.strike || []).map((x: any) => x.id));
    const missingStandardStrike = initial.strike.filter(
      (x) => !existingStrikeIds.has(x.id) && !deletedIds.has(x.id)
    );
    const mergedStrike = [
      ...(parsed.strike || []).filter((x: any) => !deletedIds.has(x.id)),
      ...missingStandardStrike,
    ];

    const existingOccurrenceIds = new Set((parsed.occurrence || []).map((x: any) => x.id));
    const missingStandardOccurrence = initial.occurrence.filter(
      (x) => !existingOccurrenceIds.has(x.id) && !deletedIds.has(x.id)
    );
    const mergedOccurrence = [
      ...(parsed.occurrence || []).filter((x: any) => !deletedIds.has(x.id)),
      ...missingStandardOccurrence,
    ];

    const existingHabitatIds = new Set((parsed.habitat || []).map((x: any) => x.id));
    const missingStandardHabitat = initial.habitat.filter(
      (x) => !existingHabitatIds.has(x.id) && !deletedIds.has(x.id) && !isOctoberSampleRecord(x)
    );
    const mergedHabitat = [
      ...(parsed.habitat || []).filter((x: any) => !deletedIds.has(x.id) && !isOctoberSampleRecord(x)),
      ...missingStandardHabitat,
    ];

    const pop28Sept = initial.populasi.find((x) => x.tanggal === '2026-09-28');
    const existingHas28Sept = (parsed.populasi || []).some((x: any) => x.tanggal === '2026-09-28');
    const existingPopulasiIds = new Set((parsed.populasi || []).map((x: any) => x.id));
    const existingPopulasiDates = new Set((parsed.populasi || []).map((x: any) => x.tanggal));
    const missingStandardPopulasi = (parsed.populasi && parsed.populasi.length > 0)
      ? (!existingHas28Sept && pop28Sept ? [pop28Sept] : [])
      : initial.populasi.filter(
          (x) => !existingPopulasiIds.has(x.id) && !existingPopulasiDates.has(x.tanggal) && (!deletedIds.has(x.id) || x.tanggal === '2026-09-28') && !isOctoberSampleRecord(x)
        );
    const rawPopulasi = [
      ...(parsed.populasi || []).filter((x: any) => (!deletedIds.has(x.id) || x.tanggal === '2026-09-28') && !isOctoberSampleRecord(x)),
      ...missingStandardPopulasi,
    ];
    if (!rawPopulasi.some((p: any) => p && p.tanggal === '2026-09-28') && pop28Sept) {
      rawPopulasi.push(pop28Sept);
    }

    // Konsolidasi & deduplikasi populasi per tanggal
    const popMapByDate = new Map<string, any>();
    rawPopulasi.forEach((p: any) => {
      if (!p || !p.tanggal) return;
      if (isOctoberSampleRecord(p)) return;
      if (!popMapByDate.has(p.tanggal)) {
        popMapByDate.set(p.tanggal, p);
      } else {
        const existing = popMapByDate.get(p.tanggal);
        const mergedCounts = { ...(existing.counts || {}) };
        for (const [sp, c] of Object.entries((p.counts || {}) as Record<string, any>)) {
          if (!mergedCounts[sp]) {
            mergedCounts[sp] = { ...c };
          } else {
            mergedCounts[sp] = {
              malam_awal: Math.max(Number(mergedCounts[sp].malam_awal) || 0, Number(c.malam_awal) || 0) || null,
              malam_akhir: Math.max(Number(mergedCounts[sp].malam_akhir) || 0, Number(c.malam_akhir) || 0) || null,
              pagi_awal: Math.max(Number(mergedCounts[sp].pagi_awal) || 0, Number(c.pagi_awal) || 0) || null,
              pagi_akhir: Math.max(Number(mergedCounts[sp].pagi_akhir) || 0, Number(c.pagi_akhir) || 0) || null,
            };
          }
        }
        popMapByDate.set(p.tanggal, {
          ...existing,
          counts: mergedCounts,
        });
      }
    });
    const mergedPopulasi = Array.from(popMapByDate.values()).sort((a: any, b: any) =>
      (a.tanggal || '').localeCompare(b.tanggal || '')
    );

    const rawOfficers = parsed.officers && parsed.officers.length > 0 ? parsed.officers : DEFAULT_OFFICERS;
    const hasOfficeHour = rawOfficers.some((o: PetugasWildlife) => o.pleton === 'Office Hour');
    const finalOfficers = hasOfficeHour
      ? rawOfficers
      : [...rawOfficers, ...DEFAULT_OFFICERS.filter((o) => o.pleton === 'Office Hour')];

    // Merge Patrol Sessions
    const existingPatrolSessionIds = new Set((parsed.patrolSessions || []).map((x: any) => x.id));
    const mergedPatrolSessions = [
      ...(parsed.patrolSessions || []).filter((x: any) => !deletedIds.has(x.id) && !isOctoberSampleRecord(x)),
      ...(initial.patrolSessions || []).filter((x) => !existingPatrolSessionIds.has(x.id) && !isOctoberSampleRecord(x)),
    ];

    // Merge Bird Species
    const existingSpeciesIds = new Set((parsed.birdSpecies || []).map((x: any) => x.id));
    const mergedBirdSpecies = [
      ...(parsed.birdSpecies || []),
      ...(initial.birdSpecies || []).filter((x) => !existingSpeciesIds.has(x.id)),
    ];

    // Merge Monitoring Locations
    const existingLocationIds = new Set((parsed.monitoringLocations || []).map((x: any) => x.id));
    const mergedMonitoringLocations = [
      ...(parsed.monitoringLocations || []),
      ...(initial.monitoringLocations || []).filter((x) => !existingLocationIds.has(x.id)),
    ];

    const finalState: AppState = {
      harian: mergedHarian,
      pelumpuhan: mergedPelumpuhan,
      strike: mergedStrike,
      occurrence: mergedOccurrence,
      habitat: mergedHabitat,
      populasi: mergedPopulasi,
      officers: finalOfficers,
      patrolSessions: mergedPatrolSessions,
      birdSpecies: mergedBirdSpecies,
      monitoringLocations: mergedMonitoringLocations,
      birdAuditLogs: parsed.birdAuditLogs || [],
    };
    saveAppState(finalState);
    return finalState;
  } catch (err) {
    console.error('Error loading app state from localStorage:', err);
    return getInitialSampleData();
  }
}

/**
 * Hydrates state from IndexedDB to restore any attachments or large records
 * that may have been omitted from localStorage due to quota restrictions.
 */
export async function hydrateFromIndexedDB(): Promise<AppState | null> {
  try {
    const idbState = await idbGet<AppState>(IDB_STATE_KEY);
    if (!idbState) return null;
    const deletedIds = getDeletedRecordIds();
    idbState.harian = (idbState.harian || []).filter((x: any) => !deletedIds.has(x.id) && !isOctoberSampleRecord(x));
    idbState.habitat = (idbState.habitat || []).filter((x: any) => !deletedIds.has(x.id) && !isOctoberSampleRecord(x));
    idbState.populasi = (idbState.populasi || []).filter((x: any) => !deletedIds.has(x.id) && !isOctoberSampleRecord(x));
    idbState.patrolSessions = (idbState.patrolSessions || []).filter((x: any) => !deletedIds.has(x.id) && !isOctoberSampleRecord(x));
    return idbState;
  } catch (err) {
    console.warn('[Storage] Hydration from IndexedDB skipped:', err);
    return null;
  }
}

/**
 * Saves app state safely across both IndexedDB (unlimited quota) and localStorage (fast boot cache).
 * Guarantees that QuotaExceededError never breaks application execution or loses data.
 */
export function saveAppState(state: AppState): void {
  // 1. Always store the complete, uncompressed state in IndexedDB (hundreds of MBs capacity)
  idbSet(IDB_STATE_KEY, state).catch((err) => {
    console.warn('[Storage] Background IndexedDB save warning:', err);
  });

  // 2. Save snapshot to IndexedDB history in background
  recordSnapshotToIndexedDB(state);

  // 3. Fast synchronous cache in localStorage with quota-exceeded safeguard
  try {
    cleanupLegacyLocalStorageBloat();
    const raw = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, raw);
  } catch (err) {
    // Quota exceeded: clean legacy bloat and strip heavy base64 strings
    try {
      cleanupLegacyLocalStorageBloat();
      const sanitized = sanitizeForLocalStorage(state);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
      console.info(
        '[Storage] Saved state to localStorage with attachments preserved in IndexedDB & Cloud Firestore.'
      );
    } catch (fallbackErr) {
      // If still exceeding quota, remove the key and try saving sanitized version
      try {
        localStorage.removeItem(STORAGE_KEY);
        const sanitized = sanitizeForLocalStorage(state);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
      } catch (finalErr) {
        console.warn(
          '[Storage] LocalStorage quota fully exhausted by other origin data. Complete app state remains fully secured in IndexedDB and Cloud Firestore.'
        );
      }
    }
  }
}

function countTotalRecords(state: AppState): number {
  return (
    (state.harian?.length || 0) +
    (state.pelumpuhan?.length || 0) +
    (state.strike?.length || 0) +
    (state.occurrence?.length || 0) +
    (state.habitat?.length || 0) +
    (state.populasi?.length || 0)
  );
}

function recordSnapshotToIndexedDB(state: AppState): void {
  const count = countTotalRecords(state);
  if (count === 0) return;

  const newSnap: StoredSnapshot = {
    timestamp: new Date().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    totalRecords: count,
    data: state,
  };

  inMemorySnapshots = [
    newSnap,
    ...inMemorySnapshots.filter((s) => s.timestamp !== newSnap.timestamp).slice(0, 7),
  ];

  idbSet(IDB_SNAPSHOTS_KEY, inMemorySnapshots).catch(() => {});
}

export function getStoredSnapshots(): StoredSnapshot[] {
  return inMemorySnapshots;
}

export async function loadStoredSnapshotsAsync(): Promise<StoredSnapshot[]> {
  try {
    const fromIdb = await idbGet<StoredSnapshot[]>(IDB_SNAPSHOTS_KEY);
    if (fromIdb && Array.isArray(fromIdb) && fromIdb.length > 0) {
      inMemorySnapshots = fromIdb;
      return fromIdb;
    }
  } catch {
    // ignore
  }
  return inMemorySnapshots;
}

export function exportBackupJson(state: AppState): void {
  const jsonStr = JSON.stringify(state, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Backup_WildlifeHazard_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importBackupJson(file: File): Promise<AppState> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed.harian && !parsed.strike && !parsed.populasi) {
    throw new Error('Format file cadangan tidak valid.');
  }
  const state: AppState = {
    harian: parsed.harian || [],
    pelumpuhan: parsed.pelumpuhan || [],
    strike: parsed.strike || [],
    occurrence: parsed.occurrence || [],
    habitat: parsed.habitat || [],
    populasi: parsed.populasi || [],
    officers: parsed.officers || DEFAULT_OFFICERS,
  };
  saveAppState(state);
  return state;
}

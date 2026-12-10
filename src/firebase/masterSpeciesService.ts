import { authFetch } from './config';
import {
  CustomSpeciesReviewItem,
  DEFAULT_OFFICIAL_REPORT_SETTINGS,
  MasterBurungBab2Item,
  OfficialReportSettings,
  sortMasterSpeciesAlphabetical,
} from '../data/masterBurungBab2';

export const MASTER_BURUNG_BAB2_COLLECTION = 'master_burung_bab2';
export const CUSTOM_SPECIES_REVIEWS_COLLECTION = 'custom_species_reviews';
export const OFFICIAL_REPORT_SETTINGS_COLLECTION = 'official_report_settings';

type Listener<T> = (val: T) => void;
const masterListeners = new Set<(items: MasterBurungBab2Item[], loaded: boolean) => void>();
const reviewListeners = new Set<Listener<CustomSpeciesReviewItem[]>>();
const settingsListeners = new Set<Listener<OfficialReportSettings>>();

export async function fetchMasterBurungBab2Once(): Promise<MasterBurungBab2Item[]> {
  try {
    const resp = await authFetch('/api/master-burung', { method: 'GET' });
    if (!resp.ok) return [];
    const data = await resp.json().catch(() => ({}));
    return sortMasterSpeciesAlphabetical(
      Array.isArray(data?.items) ? (data.items as MasterBurungBab2Item[]) : []
    );
  } catch (err) {
    console.warn('Failed to fetch master_burung_bab2 from server:', err);
    return [];
  }
}

export function subscribeMasterBurungBab2(
  onUpdate: (items: MasterBurungBab2Item[], loaded: boolean) => void
): () => void {
  masterListeners.add(onUpdate);
  let active = true;
  fetchMasterBurungBab2Once().then((items) => {
    if (active) onUpdate(items, true);
  });
  return () => {
    active = false;
    masterListeners.delete(onUpdate);
  };
}

function notifyMasterListeners(items: MasterBurungBab2Item[]) {
  const sorted = sortMasterSpeciesAlphabetical(items);
  masterListeners.forEach((cb) => cb(sorted, true));
}

/**
 * Admin-only bulk import/sync of the exact 60 BAB 2 species via server API.
 */
export async function importMasterBurungBab2Seed(_actorName: string): Promise<number> {
  const resp = await authFetch('/api/master-burung/import-seed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal mengimpor master 60 jenis burung BAB 2.');
  }
  const items = Array.isArray(data.items) ? (data.items as MasterBurungBab2Item[]) : [];
  notifyMasterListeners(items);
  return Number(data.count || items.length);
}

export async function saveMasterBurungBab2Item(
  item: MasterBurungBab2Item,
  _actorName: string
): Promise<void> {
  const resp = await authFetch(`/api/master-burung/${encodeURIComponent(item.kode)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ aktif: item.aktif }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal memperbarui status spesies BAB 2.');
  }
  const latest = await fetchMasterBurungBab2Once();
  notifyMasterListeners(latest);
}

export async function fetchCustomSpeciesReviewsOnce(): Promise<CustomSpeciesReviewItem[]> {
  try {
    const resp = await authFetch('/api/custom-species-reviews', { method: 'GET' });
    if (!resp.ok) return [];
    const data = await resp.json().catch(() => ({}));
    return Array.isArray(data?.items) ? (data.items as CustomSpeciesReviewItem[]) : [];
  } catch {
    return [];
  }
}

export function subscribeCustomSpeciesReviews(
  onUpdate: (items: CustomSpeciesReviewItem[]) => void
): () => void {
  reviewListeners.add(onUpdate);
  let active = true;
  fetchCustomSpeciesReviewsOnce().then((items) => {
    if (active) onUpdate(items);
  });
  return () => {
    active = false;
    reviewListeners.delete(onUpdate);
  };
}

export async function submitCustomSpeciesForAdminReview(
  item: CustomSpeciesReviewItem
): Promise<void> {
  const isAdminReview = item.statusReview === 'Disetujui' || item.statusReview === 'Ditolak';
  if (isAdminReview && item.id) {
    const resp = await authFetch(`/api/custom-species-reviews/${encodeURIComponent(item.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        statusReview: item.statusReview,
        catatanAdmin: item.catatanAdmin,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      throw new Error(data?.error || 'Gagal meninjau usulan spesies.');
    }
  } else {
    const resp = await authFetch('/api/custom-species-reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        namaInput: item.namaInput,
        reportId: item.reportId,
        documentNumber: item.documentNumber,
        reportType: item.reportType,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      throw new Error(data?.error || 'Gagal mengirim usulan spesies baru.');
    }
  }
  const latest = await fetchCustomSpeciesReviewsOnce();
  reviewListeners.forEach((cb) => cb(latest));
}

export async function fetchOfficialReportSettingsOnce(): Promise<OfficialReportSettings> {
  try {
    const resp = await authFetch('/api/official-report-settings', { method: 'GET' });
    if (!resp.ok) return DEFAULT_OFFICIAL_REPORT_SETTINGS;
    const data = await resp.json().catch(() => ({}));
    return (data?.settings as OfficialReportSettings) || DEFAULT_OFFICIAL_REPORT_SETTINGS;
  } catch {
    return DEFAULT_OFFICIAL_REPORT_SETTINGS;
  }
}

export function subscribeOfficialReportSettings(
  onUpdate: (settings: OfficialReportSettings) => void
): () => void {
  settingsListeners.add(onUpdate);
  let active = true;
  fetchOfficialReportSettingsOnce().then((s) => {
    if (active) onUpdate(s);
  });
  return () => {
    active = false;
    settingsListeners.delete(onUpdate);
  };
}

export async function saveOfficialReportSettings(
  settings: OfficialReportSettings
): Promise<void> {
  const resp = await authFetch('/api/official-report-settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      weatherExpiryMinutes: settings.weatherExpiryMinutes,
      worPeriodicIntervalMinutes: settings.worPeriodicIntervalMinutes,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.settings) {
    throw new Error(data?.error || 'Gagal menyimpan pengaturan laporan resmi.');
  }
  settingsListeners.forEach((cb) => cb(data.settings as OfficialReportSettings));
}

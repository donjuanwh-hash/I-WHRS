import { authFetch } from './config';
import {
  OfficialDocCode,
  OfficialReportDocument,
  OfficialReportType,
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
 * Creates a new official report on the server with atomic monthly sequential document numbering.
 * Month & year follow `activityDate` (tanggal kegiatan in WIB), never device time.
 */
export async function createOfficialReportOnServer(params: {
  reportType: OfficialReportType;
  activityDate?: string;
  pleton?: string;
  zoneConfigVersion?: string;
}): Promise<OfficialReportDocument> {
  const resp = await authFetch('/api/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.report) {
    throw new Error(data?.error || 'Gagal membuat dokumen resmi di server.');
  }
  return data.report as OfficialReportDocument;
}

export async function saveOfficialReportToCloud(
  report: OfficialReportDocument,
  options?: { revisionReason?: string }
): Promise<OfficialReportDocument> {
  const resp = await authFetch(`/api/reports/${encodeURIComponent(report.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status: report.status,
      worData: report.worData,
      wsrData: report.wsrData,
      whrData: report.whrData,
      revisionReason: options?.revisionReason,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.report) {
    throw new Error(data?.error || 'Gagal menyimpan dokumen resmi ke server.');
  }
  return data.report as OfficialReportDocument;
}

export async function deleteOfficialReportFromCloud(reportId: string): Promise<void> {
  const resp = await authFetch(`/api/reports/${encodeURIComponent(reportId)}`, {
    method: 'DELETE',
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal menghapus dokumen resmi dari server.');
  }
}

export async function fetchOfficialReportsScoped(
  _userProfile?: UserAccountProfile
): Promise<OfficialReportDocument[]> {
  try {
    const resp = await authFetch('/api/reports', { method: 'GET' });
    if (!resp.ok) return [];
    const data = await resp.json().catch(() => ({}));
    const list = Array.isArray(data?.reports) ? (data.reports as OfficialReportDocument[]) : [];
    saveOfficialReportsLocalCache(list);
    return list;
  } catch (err) {
    console.warn('Failed server fetch for official_reports:', err);
    return [];
  }
}

export function subscribeOfficialReportsScoped(
  userProfile: UserAccountProfile,
  onUpdate: (reports: OfficialReportDocument[]) => void
): () => void {
  let active = true;
  const refresh = () => {
    fetchOfficialReportsScoped(userProfile).then((list) => {
      if (active) onUpdate(list);
    });
  };
  refresh();
  const timer = window.setInterval(refresh, 30_000);
  return () => {
    active = false;
    window.clearInterval(timer);
  };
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

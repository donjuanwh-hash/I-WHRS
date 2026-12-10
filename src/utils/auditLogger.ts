import { AuditActionType, AuditLogEntry, AppState } from '../types';
import { saveAuditLogToCloud, fetchAuditLogsFromCloud } from '../firebase/firestoreService';
import { auth, authFetch } from '../firebase/config';

const LOCAL_STORAGE_KEY = 'cgk_wildlife_audit_logs_v1';

/**
 * Get device platform info
 */
function getDevicePlatform(): string {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent;
  let os = 'Unknown OS';
  if (ua.includes('Win')) os = 'Windows PC';
  else if (ua.includes('Android')) os = 'Android Mobile';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS Device';
  else if (ua.includes('Mac')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux Terminal';

  let browser = 'Browser';
  if (ua.includes('Chrome')) browser = 'Chrome';
  else if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Safari')) browser = 'Safari';
  else if (ua.includes('Edge')) browser = 'Edge';

  return `${os} (${browser})`;
}

/**
 * Get locally cached audit logs
 */
export function getLocalAuditLogs(): AuditLogEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('Failed to parse local audit logs:', err);
    return [];
  }
}

/**
 * Save locally cached audit logs
 */
function saveLocalAuditLogs(logs: AuditLogEntry[]) {
  try {
    const trimmed = logs.slice(0, 500);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(trimmed));
  } catch (err) {
    console.warn('Failed to store local audit logs:', err);
  }
}

/**
 * Record a user action (SAVE, EDIT, DELETE, BATCH_IMPORT, etc.)
 */
export async function recordAuditAction(
  params: {
    action: AuditActionType;
    module: string;
    recordId: string;
    recordSummary: string;
  },
  currentUser?: { uid?: string | null; email?: string | null; displayName?: string | null } | null
): Promise<AuditLogEntry> {
  const timestamp = new Date().toISOString();
  const id = `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const deviceInfo = getDevicePlatform();

  const entry: AuditLogEntry = {
    id,
    timestamp,
    action: params.action,
    module: params.module,
    recordId: params.recordId,
    recordSummary: params.recordSummary,
    userEmail: currentUser?.email || 'system@whu.internal',
    userName: currentUser?.displayName || (currentUser?.email ? currentUser.email.split('@')[0] : 'Personel WHU'),
    actorUid: currentUser?.uid || undefined,
    deviceInfo,
    syncStatus: auth.currentUser ? 'synced' : 'local',
  };

  // 1. Save to local storage
  const currentLogs = getLocalAuditLogs();
  const updatedLogs = [entry, ...currentLogs];
  saveLocalAuditLogs(updatedLogs);

  // 2. Push to Firestore only if Firebase client session is authenticated
  if (auth.currentUser) {
    saveAuditLogToCloud(entry).catch((err) => {
      console.warn('Could not sync audit log to cloud immediately, kept in local audit trail:', err);
    });
  }

  return entry;
}

/**
 * Generate baseline audit logs from existing appState records if audit log is sparse
 */
export function generateBaselineAuditLogsFromState(appState: AppState): AuditLogEntry[] {
  const baseline: AuditLogEntry[] = [];
  const deviceInfo = 'CGK Airside System (Database Init)';

  const add = (
    module: string,
    id: string,
    summary: string,
    dateStr?: string,
    pic?: string
  ) => {
    const ts = dateStr && !isNaN(new Date(dateStr).getTime())
      ? new Date(dateStr + 'T08:00:00.000Z').toISOString()
      : '2026-09-01T08:00:00.000Z';

    baseline.push({
      id: `baseline-${module}-${id}`,
      timestamp: ts,
      action: 'SAVE',
      module,
      recordId: id,
      recordSummary: summary,
      userEmail: 'donjuanwh@gmail.com',
      userName: pic || 'Administrator Wildlife',
      deviceInfo,
      syncStatus: 'synced',
    });
  };

  (appState.strike || []).forEach((s) => {
    add(
      'strike',
      s.nomor || s.id,
      `Insiden Strike: ${s.maskapai || '-'} (${s.aircraft_type || '-'}) dengan ${s.jenis_satwa || 'satwa'}. Runway ${s.runway || '-'}`,
      s.tanggal,
      s.personel
    );
  });

  (appState.pelumpuhan || []).forEach((p) => {
    add(
      'pelumpuhan',
      p.id,
      `Pelumpuhan/Relokasi: ${p.jenis_satwa || 'Satwa'} (${p.jumlah || 1} ekor) di ${p.lokasi || '-'}. Metode: ${p.metode || '-'}`,
      p.tanggal,
      p.petugas
    );
  });

  (appState.harian || []).forEach((h) => {
    add(
      'harian',
      h.id,
      `Patroli Harian: ${h.jenis_patroli || 'Patroli'} shift ${h.shift || '-'}. Temuan: ${h.temuan || '-'}`,
      h.tanggal,
      h.pic
    );
  });

  (appState.occurrence || []).forEach((o) => {
    add(
      'occurrence',
      o.nomor || o.id,
      `Occurrence: ${o.jenis || 'Satwa'} (${o.jumlah || 1}). Lokasi: ${o.lokasi || '-'}`,
      o.tanggal,
      o.personel
    );
  });

  (appState.habitat || []).forEach((hb) => {
    add(
      'habitat',
      hb.nomor || hb.id,
      `Habitat Management: ${hb.lokasi || '-'}. Luas: ${hb.luas || '-'}`,
      hb.tanggal,
      hb.personel
    );
  });

  (appState.officers || []).forEach((off) => {
    add(
      'officers',
      off.id,
      `Registrasi Petugas: ${off.nama} (${off.pleton})`,
      undefined,
      'Admin CGK'
    );
  });

  return baseline;
}

export async function fetchServerSecurityAuditLogs(): Promise<AuditLogEntry[]> {
  try {
    const resp = await authFetch('/api/audit-logs?limit=300', { method: 'GET' });
    if (!resp.ok) return [];
    const data = await resp.json().catch(() => null);
    if (!data?.ok || !Array.isArray(data.logs)) return [];
    return data.logs.map((ev: any) => ({
      id: ev.id,
      timestamp: ev.timestamp_iso || ev.waktu_wib,
      action: ev.aksi as AuditActionType,
      module: ev.modul || 'security',
      recordId: ev.record_id || ev.nik_masked || '••••',
      recordSummary: ev.detail || ev.aksi,
      userEmail: ev.nik_masked ? `NIK ${ev.nik_masked}` : 'system@whu.internal',
      userName: ev.nama || (ev.nik_masked ? `Akun ${ev.nik_masked}` : 'Sistem Server'),
      deviceInfo: ev.ip_address ? `WIB: ${ev.waktu_wib || '-'} | IP: ${ev.ip_address}` : `WIB: ${ev.waktu_wib || '-'}`,
      syncStatus: 'synced' as const,
    }));
  } catch {
    return [];
  }
}

/**
 * Fetch and merge audit logs from immutable Server SQLite, Firestore, and LocalStorage
 */
export async function getAllAuditLogs(
  appState?: AppState,
  includeSecurityEvents: boolean = false
): Promise<AuditLogEntry[]> {
  const localLogs = getLocalAuditLogs();
  let cloudLogs: AuditLogEntry[] = [];
  let serverSecLogs: AuditLogEntry[] = [];

  try {
    const [cloudRes, secRes] = await Promise.all([
      auth.currentUser ? fetchAuditLogsFromCloud() : Promise.resolve([]),
      includeSecurityEvents ? fetchServerSecurityAuditLogs() : Promise.resolve([]),
    ]);
    cloudLogs = cloudRes;
    serverSecLogs = secRes;
  } catch (err) {
    console.warn('Could not retrieve audit logs:', err);
  }

  const map = new Map<string, AuditLogEntry>();

  if (appState && cloudLogs.length === 0 && localLogs.length === 0 && serverSecLogs.length === 0) {
    const baselines = generateBaselineAuditLogsFromState(appState);
    baselines.forEach((b) => map.set(b.id, b));
  }

  // Cloud & server security logs take precedence
  serverSecLogs.forEach((s) => {
    if (s && s.id) map.set(s.id, s);
  });
  cloudLogs.forEach((c) => {
    if (c && c.id) map.set(c.id, c);
  });

  // Local logs filled in
  localLogs.forEach((l) => {
    if (l && l.id && !map.has(l.id)) {
      map.set(l.id, l);
    }
  });

  const merged = Array.from(map.values());

  // Sort descending by timestamp
  return merged.sort((a, b) => {
    const tA = new Date(a.timestamp).getTime();
    const tB = new Date(b.timestamp).getTime();
    return tB - tA;
  });
}

/**
 * Export array of AuditLogEntry items to a CSV file and trigger browser download
 */
export function exportAuditLogsToCsv(logs: AuditLogEntry[], filenamePrefix = 'wildlife_hazard_audit_log'): number {
  if (!logs || logs.length === 0) {
    return 0;
  }

  // Helper to escape CSV field values
  const escapeCsv = (val: any): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const headers = [
    'ID Log',
    'Waktu Timestamp (ISO)',
    'Waktu Lokal (WIB)',
    'Tindakan (Action)',
    'Modul',
    'ID Laporan / Record',
    'Ringkasan Aktivitas',
    'Email Akun',
    'Nama Pengguna / Petugas',
    'Perangkat & Platform',
    'Status Sinkronisasi',
  ];

  const rows = logs.map((log) => {
    let localTimeStr = log.timestamp;
    try {
      localTimeStr = new Date(log.timestamp).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      // fallback
    }

    return [
      escapeCsv(log.id),
      escapeCsv(log.timestamp),
      escapeCsv(localTimeStr),
      escapeCsv(log.action),
      escapeCsv(log.module.toUpperCase()),
      escapeCsv(log.recordId),
      escapeCsv(log.recordSummary),
      escapeCsv(log.userEmail),
      escapeCsv(log.userName),
      escapeCsv(log.deviceInfo),
      escapeCsv(log.syncStatus),
    ].join(',');
  });

  // UTF-8 BOM (\uFEFF) ensures Excel correctly displays Indonesian characters and UTF-8 symbols
  const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filenamePrefix}_${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return logs.length;
}

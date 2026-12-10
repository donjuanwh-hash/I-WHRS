import { authFetch } from '../firebase/config';
import {
  OfficialReportDocument,
  PatrolTimingState,
  WeatherSnapshot,
} from '../types/officialReports';

export interface ServerTimeSnapshot {
  serverEpochMs: number;
  serverIso: string;
  timezone: 'Asia/Jakarta';
  dateWib: string;
  timeWib: string;
  fullWibLabel: string;
}

let serverClockOffsetMs = 0;
let lastServerSyncAtMs = 0;

/**
 * Computes authoritative current time corrected by server clock offset
 * so manipulated device clocks cannot skew official timestamps.
 */
export function getServerAdjustedNow(): Date {
  return new Date(Date.now() + serverClockOffsetMs);
}

export function hasSyncedServerClock(): boolean {
  return lastServerSyncAtMs > 0;
}

export async function syncServerWibTime(): Promise<ServerTimeSnapshot> {
  const t0 = Date.now();
  const resp = await authFetch('/api/time', { method: 'GET' });
  const t1 = Date.now();
  if (!resp.ok) {
    throw new Error('Gagal menyinkronkan waktu server WIB');
  }
  const data = (await resp.json()) as ServerTimeSnapshot & { ok: boolean };
  const rttHalf = Math.round((t1 - t0) / 2);
  serverClockOffsetMs = data.serverEpochMs + rttHalf - t1;
  lastServerSyncAtMs = t1;
  return data;
}

export async function fetchOfficialWeatherSnapshot(params?: {
  targetIso?: string;
  expiryMinutes?: number;
}): Promise<WeatherSnapshot> {
  const qs = new URLSearchParams();
  if (params?.targetIso) qs.set('targetIso', params.targetIso);
  if (params?.expiryMinutes) qs.set('expiryMinutes', String(params.expiryMinutes));
  const url = `/api/weather/snapshot${qs.toString() ? `?${qs.toString()}` : ''}`;

  const resp = await authFetch(url, { method: 'GET' });
  if (!resp.ok) {
    return {
      available: false,
      sumber: null,
      jenisData: null,
      kondisiCuaca: '',
      suhuC: null,
      kelembabanPct: null,
      anginText: '',
      jarakPandangText: '',
      jamDataIso: getServerAdjustedNow().toISOString(),
      jamDataWib: '',
      tanggalDataWib: '',
      deltaMinutes: null,
      isStale: true,
      reason: 'Cuaca belum tersedia',
      capturedAtIso: getServerAdjustedNow().toISOString(),
    };
  }
  const json = await resp.json();
  return {
    available: Boolean(json.available),
    sumber: json.sumber || null,
    jenisData: json.jenisData || null,
    kondisiCuaca: json.kondisiCuaca || '',
    suhuC: typeof json.suhuC === 'number' ? json.suhuC : null,
    kelembabanPct: typeof json.kelembabanPct === 'number' ? json.kelembabanPct : null,
    anginText: json.anginText || '',
    jarakPandangText: json.jarakPandangText || '',
    jamDataIso: json.jamDataIso || '',
    jamDataWib: json.jamDataWib || '',
    tanggalDataWib: json.tanggalDataWib || '',
    deltaMinutes: typeof json.deltaMinutes === 'number' ? json.deltaMinutes : null,
    isStale: Boolean(json.isStale),
    reason: json.reason || undefined,
    rawMetar: json.rawMetar || null,
    capturedAtIso: json.capturedAtIso || getServerAdjustedNow().toISOString(),
  };
}

export interface ServerPatrolActionResult {
  ok: boolean;
  patrolTiming: PatrolTimingState;
  report?: OfficialReportDocument;
  shiftDinas?: 'Dinas Pagi' | 'Dinas Malam';
  tanggalPatroli?: string;
  waktuPatroliMulai?: string;
  waktuPatroliSelesai?: string;
  durasiPatroliMenit?: number;
}

export async function callServerPatrolAction(payload: {
  action: 'start' | 'pause' | 'resume' | 'finish';
  reportId: string;
  shiftDinas?: '' | 'Dinas Pagi' | 'Dinas Malam';
  tanggalPatroli?: string;
}): Promise<ServerPatrolActionResult> {
  const resp = await authFetch('/api/patrol/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal memperbarui status waktu patroli di server.');
  }
  return data as ServerPatrolActionResult;
}

export async function correctPatrolTimeOnServer(params: {
  reportId: string;
  tanggalPatroli?: string;
  waktuPatroliMulai: string;
  waktuPatroliSelesai: string;
  reason: string;
}): Promise<OfficialReportDocument> {
  const resp = await authFetch(
    `/api/reports/${encodeURIComponent(params.reportId)}/correct-patrol-time`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tanggalPatroli: params.tanggalPatroli,
        waktuPatroliMulai: params.waktuPatroliMulai,
        waktuPatroliSelesai: params.waktuPatroliSelesai,
        reason: params.reason,
      }),
    }
  );
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.report) {
    throw new Error(data?.error || 'Gagal menerapkan koreksi waktu patroli di server.');
  }
  return data.report as OfficialReportDocument;
}

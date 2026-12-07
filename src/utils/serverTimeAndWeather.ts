import { getAuthFetchHeaders } from '../firebase/config';
import { PatrolTimingState, WeatherSnapshot } from '../types/officialReports';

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
  const headers = await getAuthFetchHeaders();
  const t0 = Date.now();
  const resp = await fetch('/api/time', { headers });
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
  const headers = await getAuthFetchHeaders();
  const qs = new URLSearchParams();
  if (params?.targetIso) qs.set('targetIso', params.targetIso);
  if (params?.expiryMinutes) qs.set('expiryMinutes', String(params.expiryMinutes));
  const url = `/api/weather/snapshot${qs.toString() ? `?${qs.toString()}` : ''}`;

  const resp = await fetch(url, { headers });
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
    capturedAtIso: getServerAdjustedNow().toISOString(),
  };
}

export interface ServerPatrolActionResult {
  ok: boolean;
  patrolTiming: PatrolTimingState;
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
  currentTiming?: PatrolTimingState;
}): Promise<ServerPatrolActionResult> {
  const headers = await getAuthFetchHeaders({ 'Content-Type': 'application/json' });
  const resp = await fetch('/api/patrol/action', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal memperbarui status waktu patroli di server.');
  }
  return data as ServerPatrolActionResult;
}

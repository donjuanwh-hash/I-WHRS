import * as XLSX from 'xlsx';
import { signOut as firebaseSignOut } from 'firebase/auth';
import { auth, authFetch } from './config';
import {
  ADMIN_EMAIL,
  AuthPolicySettings,
  DEFAULT_PLETON_LIST,
  DinasAktifSummary,
  JadwalDinasEntry,
  JenisPenugasanType,
  PenugasanHarianEntry,
  PetugasWildlife,
  PletonDefinition,
  RosterConfig,
  RosterModeType,
  ShiftDinasType,
  TipePenugasanHarian,
  UserAccountProfile,
  UserRole,
  isUnactivatedAccountStatus,
} from '../types';

export const DEFAULT_AUTH_POLICY: AuthPolicySettings = {
  min_password_length: 10,
  activation_window_days: 3,
  max_failed_attempts: 5,
  unactivated_max_failed_attempts: 3,
  lockout_minutes: 15,
  ip_rate_window_minutes: 15,
  ip_max_attempts: 20,
  ip_unactivated_max_attempts: 6,
  idle_timeout_minutes: 480,
  absolute_timeout_hours: 12,
};

export const AUTH_IDLE_TIMEOUT_MS = 8 * 60 * 60 * 1000;
export const INITIAL_PASSWORD_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MINUTES = 15;

export function normalizeNik(raw?: string | null): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .trim()
    .toUpperCase();
}

export function nikToInternalEmail(nik: string): string {
  const clean = normalizeNik(nik).toLowerCase();
  return `${clean}@whu.internal`;
}

export function maskNik(nik?: string | null): string {
  const clean = normalizeNik(nik);
  if (!clean) return '••••';
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

export function isInitialPasswordExpired(
  profile?: UserAccountProfile | null,
  policy: AuthPolicySettings = DEFAULT_AUTH_POLICY
): boolean {
  if (!profile) return false;
  if (typeof profile.activationExpired === 'boolean') {
    return profile.activationExpired;
  }
  const status = profile.accountStatus || profile.status;
  if (!profile.mustChangePassword && !isUnactivatedAccountStatus(status)) {
    return false;
  }
  if (profile.batas_aktivasi_at) {
    const deadlineMs = Date.parse(profile.batas_aktivasi_at);
    if (!Number.isNaN(deadlineMs)) {
      return Date.now() > deadlineMs;
    }
  }
  const refTime = profile.initialPasswordSetAt || profile.createdAt;
  if (!refTime) return false;
  const parsed = Date.parse(refTime);
  if (Number.isNaN(parsed)) return false;
  return Date.now() - parsed > policy.activation_window_days * 24 * 60 * 60 * 1000;
}

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
  strengthScore: number; // 0..4
  strengthLabel: 'Sangat Lemah' | 'Lemah' | 'Cukup' | 'Kuat' | 'Sangat Kuat';
}

export interface PasswordValidationOptions {
  nik?: string | null;
  username?: string | null;
  nama?: string | null;
  minLength?: number;
}

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'password1234',
  '12345678',
  '123456789',
  '1234567890',
  '87654321',
  '0987654321',
  'qwerty123',
  'qwerty1234',
  'qwertyui',
  'qwertyuiop',
  'abcdefgh',
  'abcdefghij',
  'admin123',
  'admin12345',
  'angkasapura',
  'soekarnohatta',
  'whucgk123',
  'whucgk2026',
  'wildlife123',
  'indonesia',
  'cgkairport',
]);

function hasSimpleSequenceOrRepeat(pwd: string): boolean {
  const lower = pwd.toLowerCase();
  if (/^(.)\1+$/.test(lower) || /(.)\1{4,}/.test(lower)) {
    return true;
  }
  for (let i = 0; i <= lower.length - 5; i++) {
    let asc = true;
    let desc = true;
    for (let j = 0; j < 4; j++) {
      const c1 = lower.charCodeAt(i + j);
      const c2 = lower.charCodeAt(i + j + 1);
      if (c2 !== c1 + 1) asc = false;
      if (c2 !== c1 - 1) desc = false;
    }
    if (asc || desc) return true;
  }
  const keyboardWalks = ['qwerty', 'asdfgh', 'zxcvbn', 'poiuyt', 'lkjhgf'];
  if (keyboardWalks.some((w) => lower.includes(w))) return true;
  return false;
}

export function validateStrongPassword(
  password: string,
  nikOrOptions?: string | PasswordValidationOptions
): PasswordValidationResult {
  const opts: PasswordValidationOptions =
    !nikOrOptions || typeof nikOrOptions === 'string'
      ? { nik: typeof nikOrOptions === 'string' ? nikOrOptions : undefined }
      : nikOrOptions;

  const minLength = Math.max(10, Number(opts.minLength || DEFAULT_AUTH_POLICY.min_password_length));
  const errors: string[] = [];
  const pwd = password || '';
  const cleanNik = normalizeNik(opts.nik).toLowerCase();
  const cleanUsername = String(opts.username || '').trim().toLowerCase();
  const lower = pwd.toLowerCase();

  if (pwd.length < minLength) {
    errors.push(`Minimal ${minLength} karakter.`);
  }
  if (cleanNik && cleanNik.length >= 4) {
    if (lower === cleanNik || lower.includes(cleanNik)) {
      errors.push('Kata sandi tidak boleh sama dengan atau mengandung NIK Anda.');
    }
    if (cleanNik.length >= 6 && lower.includes(cleanNik.slice(-6))) {
      errors.push('Kata sandi tidak boleh mengandung 6 digit terakhir NIK Anda.');
    }
  }
  if (cleanUsername && cleanUsername.length >= 4 && lower.includes(cleanUsername)) {
    errors.push('Kata sandi tidak boleh mengandung username akun Anda.');
  }
  if (opts.nama) {
    const cleanNama = opts.nama.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const lowerAlphaNum = lower.replace(/[^a-z0-9]/g, '');
    if (cleanNama.length >= 4 && lowerAlphaNum.includes(cleanNama)) {
      errors.push('Kata sandi tidak boleh mengandung nama lengkap Anda.');
    }
    const tokens = opts.nama
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/[^a-z0-9]/g, ''))
      .filter((t) => t.length >= 4);
    if (tokens.some((tok) => lowerAlphaNum.includes(tok))) {
      errors.push('Kata sandi tidak boleh mengandung bagian nama Anda.');
    }
  }
  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    errors.push('Kata sandi terlalu umum dan mudah ditebak.');
  }
  if (pwd.length >= 6 && hasSimpleSequenceOrRepeat(pwd)) {
    errors.push('Hindari urutan sederhana (mis. 123456, abcdef, qwerty) atau karakter berulang.');
  }

  let score = 0;
  if (pwd.length >= minLength) score++;
  if (pwd.length >= minLength + 2) score++;
  if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) score++;
  if (/\d/.test(pwd) && /[^a-zA-Z0-9]/.test(pwd)) score++;
  if (errors.length > 0) {
    score = Math.min(score, 1);
  }

  const labels: PasswordValidationResult['strengthLabel'][] = [
    'Sangat Lemah',
    'Lemah',
    'Cukup',
    'Kuat',
    'Sangat Kuat',
  ];

  return {
    valid: errors.length === 0,
    errors,
    strengthScore: score,
    strengthLabel: labels[score] || 'Lemah',
  };
}

export interface ServerSessionMeResponse {
  ok: boolean;
  authenticated: boolean;
  user: UserAccountProfile | null;
  policy?: AuthPolicySettings;
  code?: string;
}

export async function fetchCurrentSessionMe(): Promise<ServerSessionMeResponse> {
  try {
    const resp = await authFetch('/api/auth/me', {
      method: 'GET',
      cache: 'no-store',
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data?.authenticated) {
      return {
        ok: false,
        authenticated: false,
        user: null,
        policy: data?.policy || DEFAULT_AUTH_POLICY,
        code: data?.code,
      };
    }
    return {
      ok: true,
      authenticated: true,
      user: data.user as UserAccountProfile,
      policy: data.policy || DEFAULT_AUTH_POLICY,
    };
  } catch {
    return {
      ok: false,
      authenticated: false,
      user: null,
      policy: DEFAULT_AUTH_POLICY,
    };
  }
}

export interface LoginServerResponse {
  ok: boolean;
  user?: UserAccountProfile;
  policy?: AuthPolicySettings;
  error?: string;
  code?: string;
  lockedUntil?: string | null;
  remainingMinutes?: number;
  activationExpired?: boolean;
  status?: string;
}

export async function loginWithNikAndPassword(
  nik: string,
  password: string
): Promise<LoginServerResponse> {
  const resp = await authFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nik, password }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    return {
      ok: false,
      error: data?.error || 'NIK atau kata sandi salah.',
      code: data?.code,
      lockedUntil: data?.lockedUntil || null,
      remainingMinutes: data?.remainingMinutes,
      activationExpired: Boolean(data?.activationExpired),
      status: data?.status,
    };
  }
  return {
    ok: true,
    user: data.user as UserAccountProfile,
    policy: data.policy || DEFAULT_AUTH_POLICY,
  };
}

export async function loginWithGoogleOwnerToken(idToken: string): Promise<LoginServerResponse> {
  const resp = await authFetch('/api/auth/google-owner', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ idToken }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    return {
      ok: false,
      error: data?.error || 'Gagal memverifikasi sesi Administrator Utama.',
      code: data?.code,
    };
  }
  return {
    ok: true,
    user: data.user as UserAccountProfile,
    policy: data.policy || DEFAULT_AUTH_POLICY,
  };
}

export async function changePasswordOnServer(
  currentPassword: string,
  newPassword: string
): Promise<{
  ok: boolean;
  user?: UserAccountProfile;
  policy?: AuthPolicySettings;
  error?: string;
  details?: string[];
  message?: string;
}> {
  const resp = await authFetch('/api/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    return {
      ok: false,
      error: data?.error || 'Gagal mengganti kata sandi.',
      details: Array.isArray(data?.details) ? data.details : undefined,
    };
  }
  return {
    ok: true,
    user: data.user as UserAccountProfile,
    policy: data.policy,
    message: data.message,
  };
}

export async function logoutFromServer(): Promise<void> {
  try {
    await authFetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
  } catch {
    // Non-blocking
  }
  try {
    await firebaseSignOut(auth);
  } catch {
    // Non-blocking
  }
}

export async function fetchAuthPolicySettings(): Promise<AuthPolicySettings> {
  const resp = await authFetch('/api/auth/settings', { method: 'GET' });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok || !data?.settings) {
    throw new Error(data?.error || 'Gagal memuat pengaturan kebijakan autentikasi.');
  }
  return data.settings as AuthPolicySettings;
}

export async function updateAuthPolicySettings(
  updates: Partial<AuthPolicySettings>
): Promise<AuthPolicySettings> {
  const resp = await authFetch('/api/auth/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.settings) {
    throw new Error(data?.error || 'Gagal menyimpan pengaturan kebijakan autentikasi.');
  }
  return data.settings as AuthPolicySettings;
}

export async function fetchServerOfficers(): Promise<PetugasWildlife[]> {
  const resp = await authFetch('/api/officers', { method: 'GET' });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal memuat daftar personel Pleton.');
  }
  return (data.officers || []) as PetugasWildlife[];
}

export async function fetchServerStaffDirectory(): Promise<PetugasWildlife[]> {
  const resp = await authFetch('/api/staff-directory', { method: 'GET' });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok) return [];
  return (data.staff || []) as PetugasWildlife[];
}

export async function createOfficerOnServer(payload: {
  nama: string;
  nik?: string;
  pleton: string;
  jabatan?: string;
  peran: UserRole[];
  jenis_penugasan: JenisPenugasanType;
  nip_laporan?: string | null;
}): Promise<PetugasWildlife> {
  const resp = await authFetch('/api/officers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.officer) {
    throw new Error(data?.error || 'Gagal menambahkan personel.');
  }
  return data.officer as PetugasWildlife;
}

export async function updateOfficerOnServer(
  id: string,
  payload: Partial<{
    nama: string;
    nik: string | null;
    pleton: string;
    jabatan: string;
    peran: UserRole[];
    jenis_penugasan: JenisPenugasanType;
    nip_laporan: string | null;
    status: string;
  }>
): Promise<PetugasWildlife> {
  const resp = await authFetch(`/api/officers/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.officer) {
    throw new Error(data?.error || 'Gagal memperbarui data personel.');
  }
  return data.officer as PetugasWildlife;
}

export async function deactivateOfficerOnServer(id: string): Promise<PetugasWildlife> {
  const resp = await authFetch(`/api/officers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.officer) {
    throw new Error(data?.error || 'Gagal menonaktifkan akun personel.');
  }
  return data.officer as PetugasWildlife;
}

export async function resetOfficerPasswordOnServer(
  id: string
): Promise<{ officer: PetugasWildlife; message: string }> {
  const resp = await authFetch(`/api/officers/${encodeURIComponent(id)}/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.officer) {
    throw new Error(data?.error || 'Gagal mereset kata sandi personel.');
  }
  return {
    officer: data.officer as PetugasWildlife,
    message: data.message || 'Kata sandi direset ke NIK karyawan.',
  };
}

export async function unlockOfficerAccount(officer: PetugasWildlife): Promise<PetugasWildlife> {
  const resp = await authFetch(`/api/officers/${encodeURIComponent(officer.id)}/unlock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.officer) {
    throw new Error(data?.error || 'Gagal membuka kunci akun personel.');
  }
  return data.officer as PetugasWildlife;
}

export async function importOfficersOnServer(rows: ImportedOfficerRow[]): Promise<{
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  officers: PetugasWildlife[];
}> {
  const resp = await authFetch('/api/officers/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal mengimpor data personel.');
  }
  return {
    createdCount: data.createdCount || 0,
    updatedCount: data.updatedCount || 0,
    skippedCount: data.skippedCount || 0,
    officers: (data.officers || []) as PetugasWildlife[],
  };
}

export async function verifyOfficialReportOnServer(payload: {
  reportId: string;
  reportType?: string;
  documentNumber?: string;
  pelaporUid?: string;
  pelaporNip?: string;
}): Promise<{
  ok: boolean;
  verifikator: {
    uid: string;
    nama: string;
    nip: string;
    jabatan: string;
    verifiedAtIso: string;
    verifiedAtWib: string;
  };
  verifiedAtWib: string;
  verifiedAtIso: string;
  report?: import('../types').OfficialReportDocument;
  error?: string;
}> {
  const resp = await authFetch('/api/reports/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Verifikasi laporan ditolak oleh server.');
  }
  return {
    ...data,
    verifiedAtIso: data?.verifikator?.verifiedAtIso || data?.verifiedAtIso || '',
    verifiedAtWib: data?.verifikator?.verifiedAtWib || data?.verifiedAtWib || '',
  };
}

export function isOwnerEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

export interface ImportedOfficerRow {
  nik: string;
  nama: string;
  pleton: string;
  role: UserRole;
  peran?: UserRole[];
  jenis_penugasan?: JenisPenugasanType;
  jabatan?: string;
}

function normalizeImportedRoles(raw: unknown): UserRole[] {
  const tokens = String(raw || '')
    .split(/[,;|/]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  const roles = new Set<UserRole>();
  for (const s of tokens) {
    if (s === 'admin' || s === 'administrator') roles.add('admin');
    else if (s.includes('department') || s.includes('dept')) roles.add('department_head');
    else if (s.includes('supervisor') || s.includes('komandan') || s.includes('commander'))
      roles.add('supervisor');
    else if (s.includes('petugas') || s.includes('operator') || s.includes('officer'))
      roles.add('petugas');
  }
  if (roles.size === 0) roles.add('petugas');
  return Array.from(roles);
}

function normalizeImportedJenisPenugasan(raw: unknown): JenisPenugasanType {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('dinamis')) return 'Dinamis';
  return 'Tetap';
}

function normalizeImportedPleton(raw: unknown): string {
  const s = String(raw || '').trim();
  const lower = s.toLowerCase();
  for (const p of DEFAULT_PLETON_LIST) {
    if (p.toLowerCase() === lower || (p.toLowerCase().includes(lower) && lower.length >= 4)) {
      return p;
    }
  }
  if (lower === 'alpha' || lower === 'a') return 'Pleton Alpha';
  if (lower === 'bravo' || lower === 'b') return 'Pleton Bravo';
  if (lower === 'charlie' || lower === 'c') return 'Pleton Charlie';
  if (lower === 'delta' || lower === 'd') return 'Pleton Delta';
  if (lower.includes('office')) return 'Office Hour';
  return s || 'Pleton Alpha';
}

export async function parseOfficersExcelFile(file: File): Promise<ImportedOfficerRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  if (!firstSheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet, { defval: '' });

  const parsed: ImportedOfficerRow[] = [];
  for (const row of rows) {
    const entries = Object.entries(row);
    const getVal = (candidates: string[]) => {
      for (const [k, v] of entries) {
        const keyLower = k.trim().toLowerCase();
        if (candidates.some((c) => keyLower === c || keyLower.includes(c))) {
          return String(v ?? '').trim();
        }
      }
      return '';
    };

    const rawNik = getVal(['nik', 'nip', 'nrp', 'username', 'id karyawan']);
    const nama = getVal(['nama', 'name', 'personel']);
    const pletonRaw = getVal(['pleton', 'regu', 'tim', 'unit']);
    const roleRaw = getVal(['peran', 'role', 'hak akses', 'level']);
    const penugasanRaw = getVal(['penugasan', 'jenis penugasan', 'assignment']);
    const jabatan = getVal(['jabatan', 'posisi']);

    const cleanNik = normalizeNik(rawNik);
    if (!cleanNik || !nama) continue;

    const peran = normalizeImportedRoles(roleRaw);
    parsed.push({
      nik: cleanNik,
      nama,
      pleton: normalizeImportedPleton(pletonRaw),
      role: peran[0],
      peran,
      jenis_penugasan: normalizeImportedJenisPenugasan(penugasanRaw),
      jabatan: jabatan || undefined,
    });
  }
  return parsed;
}

export function downloadOfficersImportTemplate(): void {
  const ws = XLSX.utils.json_to_sheet([
    {
      NIK: '20240001',
      Nama: 'Contoh Petugas Lapangan',
      Pleton: 'Pleton Alpha',
      Peran: 'Petugas',
      Jenis_Penugasan: 'Tetap',
      Jabatan: 'WILDLIFE HAZARD OFFICER',
    },
    {
      NIK: '20240002',
      Nama: 'Contoh Koordinator Dinamis',
      Pleton: 'Office Hour',
      Peran: 'Admin, Petugas',
      Jenis_Penugasan: 'Dinamis',
      Jabatan: 'ADMIN & WILDLIFE HAZARD OFFICER',
    },
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar_Pleton');
  XLSX.writeFile(wb, 'Template_Import_Personel_Pleton_WHU.xlsx');
}

export function clearOperationalLocalCache(): void {
  try {
    localStorage.removeItem('cgk_wildlife_hazard_app_data_v1');
    localStorage.removeItem('whu_admin_mode');
    localStorage.removeItem('whu_kkop_offline_cache_v1');
    localStorage.removeItem('whu_weather_offline_cache_v1');
    localStorage.removeItem('whu_opzone_offline_cache_v1');
    localStorage.removeItem('whu_official_reports_cache_v1');
    localStorage.removeItem('cgk_wildlife_audit_logs_v1');
  } catch {
    // non-blocking
  }
  if (typeof indexedDB !== 'undefined') {
    try {
      indexedDB.deleteDatabase('whu_operational_idb_v1');
    } catch {
      // non-blocking
    }
  }
}

// =========================================================================
// FASE 2: PLETON, ROSTER, JADWAL DINAS & DINAS AKTIF CLIENT WRAPPERS
// =========================================================================

export interface ComputedJadwalPreviewSlot {
  tanggal_dinas: string;
  shift_dinas: ShiftDinasType;
  pleton: string | null;
  statusJadwal: 'terjadwal' | 'pola_usulan' | 'belum_diisi';
  entryId: string | null;
  sumber: string | null;
  catatan: string | null;
}

export interface JadwalDinasMonthResponse {
  ok: boolean;
  month: string;
  from: string;
  to: string;
  config: RosterConfig;
  entries: JadwalDinasEntry[];
  penugasan: PenugasanHarianEntry[];
  computedPreview: ComputedJadwalPreviewSlot[];
}

export async function fetchServerPletons(): Promise<{
  pletons: PletonDefinition[];
  members: PetugasWildlife[];
}> {
  const resp = await authFetch('/api/pletons', { method: 'GET', cache: 'no-store' });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal memuat daftar pleton.');
  }
  return {
    pletons: (data.pletons || []) as PletonDefinition[],
    members: (data.members || []) as PetugasWildlife[],
  };
}

export async function fetchDinasAktif(): Promise<DinasAktifSummary> {
  const resp = await authFetch('/api/dinas/aktif', { method: 'GET', cache: 'no-store' });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok || !data?.dinas) {
    throw new Error(data?.error || 'Gagal memuat status dinas aktif dari server.');
  }
  return data.dinas as DinasAktifSummary;
}

export async function fetchRosterConfig(): Promise<RosterConfig> {
  const resp = await authFetch('/api/roster/config', { method: 'GET', cache: 'no-store' });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok || !data?.config) {
    throw new Error(data?.error || 'Gagal memuat konfigurasi roster.');
  }
  return data.config as RosterConfig;
}

export async function updateRosterConfigOnServer(
  updates: Partial<{
    mode: RosterModeType;
    auto_resolve: boolean;
    anchor_date: string | null;
    pleton_order: string[];
    jam_pagi_mulai: string;
    jam_pagi_selesai: string;
    jam_malam_mulai: string;
    jam_malam_selesai: string;
    office_hour_mulai: string;
    office_hour_selesai: string;
    status_verifikasi: string;
    catatan: string;
  }>
): Promise<RosterConfig> {
  const resp = await authFetch('/api/roster/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.config) {
    throw new Error(data?.error || 'Gagal menyimpan konfigurasi roster.');
  }
  return data.config as RosterConfig;
}

export async function fetchJadwalDinasMonth(month?: string): Promise<JadwalDinasMonthResponse> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  const resp = await authFetch(`/api/jadwal-dinas${qs}`, { method: 'GET', cache: 'no-store' });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal memuat jadwal dinas bulanan.');
  }
  return data as JadwalDinasMonthResponse;
}

export async function saveJadwalDinasSlot(payload: {
  tanggal_dinas: string;
  shift_dinas: ShiftDinasType;
  pleton: string;
  catatan?: string | null;
}): Promise<JadwalDinasEntry> {
  const resp = await authFetch('/api/jadwal-dinas', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.entry) {
    throw new Error(data?.error || 'Gagal menyimpan jadwal dinas.');
  }
  return data.entry as JadwalDinasEntry;
}

export async function deleteJadwalDinasSlot(id: string): Promise<void> {
  const resp = await authFetch(`/api/jadwal-dinas/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal menghapus slot jadwal dinas.');
  }
}

export async function generateJadwalDinasMonth(payload: {
  month: string;
  mode: RosterModeType;
  anchorDate: string;
  pletonOrder?: string[];
  overwrite?: boolean;
}): Promise<{ created: number; updated: number; skipped: number; totalSlots: number }> {
  const resp = await authFetch('/api/jadwal-dinas/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.summary) {
    throw new Error(data?.error || 'Gagal membuat jadwal bulanan dari pola usulan.');
  }
  return data.summary;
}

export async function savePenugasanHarian(payload: {
  tanggal_dinas: string;
  shift_dinas: ShiftDinasType | 'Office Hour';
  user_id: string;
  pleton_tugas: string;
  tipe_penugasan: TipePenugasanHarian;
  catatan?: string | null;
}): Promise<PenugasanHarianEntry> {
  const resp = await authFetch('/api/penugasan-harian', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok || !data?.penugasan) {
    throw new Error(data?.error || 'Gagal menyimpan penugasan dinamis/harian.');
  }
  return data.penugasan as PenugasanHarianEntry;
}

export async function deletePenugasanHarian(id: string): Promise<void> {
  const resp = await authFetch(`/api/penugasan-harian/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Gagal menghapus penugasan harian.');
  }
}


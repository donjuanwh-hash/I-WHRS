import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import * as XLSX from 'xlsx';
import { db, auth, getSecondaryProvisioningAuth, getAuthFetchHeaders } from './config';
import { sanitizeForFirestore } from './firestoreService';
import {
  ADMIN_EMAIL,
  AccountStatusType,
  DEFAULT_PLETON_LIST,
  PetugasWildlife,
  UserAccountProfile,
  UserRole,
} from '../types';

export const AUTH_IDLE_TIMEOUT_MS = 8 * 60 * 60 * 1000; // 8 jam tidak aktif
export const INITIAL_PASSWORD_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari batas ganti sandi awal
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

export function isInitialPasswordExpired(profile?: UserAccountProfile | null): boolean {
  if (!profile) return false;
  if (!profile.mustChangePassword && profile.accountStatus !== 'belum_diaktifkan') {
    return false;
  }
  const refTime = profile.initialPasswordSetAt || profile.createdAt;
  if (!refTime) return false;
  const parsed = Date.parse(refTime);
  if (Number.isNaN(parsed)) return false;
  return Date.now() - parsed > INITIAL_PASSWORD_MAX_AGE_MS;
}

export function isInitialPasswordOver7Days(
  mustChangePassword?: boolean,
  initialPasswordSetAt?: string
): boolean {
  if (!mustChangePassword || !initialPasswordSetAt) return false;
  const parsed = Date.parse(initialPasswordSetAt);
  if (Number.isNaN(parsed)) return false;
  return Date.now() - parsed > INITIAL_PASSWORD_MAX_AGE_MS;
}

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
  strengthScore: number; // 0..4
  strengthLabel: 'Sangat Lemah' | 'Lemah' | 'Cukup' | 'Kuat' | 'Sangat Kuat';
}

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  '87654321',
  '0987654321',
  'qwerty123',
  'qwertyui',
  'qwertyuiop',
  'abcdefgh',
  'admin123',
  'angkasapura',
  'soekarnohatta',
  'whucgk123',
  'wildlife123',
  'indonesia',
]);

function hasSimpleSequenceOrRepeat(pwd: string): boolean {
  const lower = pwd.toLowerCase();
  // Repeated identical char across entire password or >= 5 identical chars in a row
  if (/^(.)\1+$/.test(lower) || /(.)\1{4,}/.test(lower)) {
    return true;
  }
  // Ascending or descending run of >= 5 characters (digits or letters)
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
  // Keyboard walks
  const keyboardWalks = ['qwerty', 'asdfgh', 'zxcvbn', 'poiuyt', 'lkjhgf'];
  if (keyboardWalks.some((w) => lower.includes(w))) return true;
  return false;
}

export function validateStrongPassword(password: string, nik?: string): PasswordValidationResult {
  const errors: string[] = [];
  const pwd = password || '';
  const cleanNik = normalizeNik(nik).toLowerCase();
  const lower = pwd.toLowerCase();

  if (pwd.length < 8) {
    errors.push('Minimal 8 karakter.');
  }
  if (cleanNik && cleanNik.length >= 4) {
    if (lower === cleanNik || lower.includes(cleanNik)) {
      errors.push('Kata sandi tidak boleh sama dengan atau mengandung NIK Anda.');
    }
    if (cleanNik.length >= 6 && lower.includes(cleanNik.slice(-6))) {
      errors.push('Kata sandi tidak boleh mengandung 6 digit terakhir NIK Anda.');
    }
  }
  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    errors.push('Kata sandi terlalu umum dan mudah ditebak.');
  }
  if (pwd.length >= 6 && hasSimpleSequenceOrRepeat(pwd)) {
    errors.push('Hindari urutan sederhana (mis. 123456, abcdef, qwerty) atau karakter berulang.');
  }

  let score = 0;
  if (pwd.length >= 8) score++;
  if (pwd.length >= 12) score++;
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

export function generateOneTimeTempPassword(excludeNik?: string): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  const cleanNik = normalizeNik(excludeNik).toLowerCase();

  for (let attempt = 0; attempt < 10; attempt++) {
    const buf = new Uint32Array(12);
    crypto.getRandomValues(buf);
    const chars = [
      upper[buf[0] % upper.length],
      lower[buf[1] % lower.length],
      digits[buf[2] % digits.length],
      symbols[buf[3] % symbols.length],
    ];
    for (let i = 4; i < 10; i++) {
      chars.push(all[buf[i] % all.length]);
    }
    // Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i--) {
      const j = buf[i % buf.length] % (i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const candidate = chars.join('');
    if (!cleanNik || !candidate.toLowerCase().includes(cleanNik)) {
      return candidate;
    }
  }
  return `Whu#${Math.random().toString(36).slice(2, 8).toUpperCase()}9`;
}

export async function fetchUserProfile(uid: string): Promise<UserAccountProfile | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return snap.data() as UserAccountProfile;
}

export async function fetchAllUserProfilesForAdmin(): Promise<UserAccountProfile[]> {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => d.data() as UserAccountProfile);
}

export async function ensureOwnerBootstrapProfile(
  uid: string,
  email: string,
  displayName?: string | null
): Promise<UserAccountProfile> {
  const existing = await fetchUserProfile(uid);
  const nowIso = new Date().toISOString();
  if (existing) {
    const updated: UserAccountProfile = {
      ...existing,
      role: 'admin',
      accountStatus: 'aktif',
      mustChangePassword: false,
      lastLoginAt: nowIso,
      updatedAt: nowIso,
    };
    await setDoc(doc(db, 'users', uid), sanitizeForFirestore(updated), { merge: true });
    return updated;
  }

  const profile: UserAccountProfile = {
    uid,
    officerId: `owner-${uid.slice(0, 12)}`,
    nik: 'ADMINUTAMA',
    nama: displayName || 'Administrator Utama WHU',
    pleton: 'Office Hour',
    jabatan: 'Airport Wildlife Hazard Administrator',
    role: 'admin',
    accountStatus: 'aktif',
    mustChangePassword: false,
    lastLoginAt: nowIso,
    email,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await setDoc(doc(db, 'users', uid), sanitizeForFirestore(profile));
  return profile;
}

export async function syncStaffDirectoryEntry(officer: PetugasWildlife): Promise<void> {
  if (!officer.id) return;
  const active = officer.isActive !== false && officer.accountStatus !== 'nonaktif';
  await setDoc(
    doc(db, 'staff_directory', officer.id),
    sanitizeForFirestore({
      id: officer.id,
      nama: officer.nama,
      pleton: officer.pleton,
      jabatan: officer.jabatan || '',
      isActive: active,
    }),
    { merge: true }
  );
}

export interface ProvisionResult {
  success: boolean;
  uid?: string;
  officer: PetugasWildlife;
  temporaryPassword?: string;
  warning?: string;
  error?: string;
}

/**
 * Provision Firebase Auth account + /users/{uid} + /officers/{id} + /staff_directory/{id}
 * using a secondary Firebase App instance so the Administrator stays logged in.
 * Initial password equals normalized NIK (or provided custom temporary password).
 */
export async function provisionOfficerAccount(
  officerInput: PetugasWildlife,
  options: { customInitialPassword?: string } = {}
): Promise<ProvisionResult> {
  const cleanNik = normalizeNik(officerInput.nik || officerInput.nip);
  if (!cleanNik || cleanNik.length < 4) {
    return {
      success: false,
      officer: officerInput,
      error: 'NIK karyawan wajib diisi (minimal 4 karakter huruf/angka).',
    };
  }

  const nowIso = new Date().toISOString();
  const role: UserRole = officerInput.role || 'petugas';
  const email = nikToInternalEmail(cleanNik);
  const initialPassword = options.customInitialPassword || cleanNik;
  const officerId =
    officerInput.id || `off-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  let uid = officerInput.uid;
  let warning: string | undefined;

  if (!uid) {
    const secondaryAuth = getSecondaryProvisioningAuth();
    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, email, initialPassword);
      uid = cred.user.uid;
      await firebaseSignOut(secondaryAuth).catch(() => {});
    } catch (err: any) {
      await firebaseSignOut(secondaryAuth).catch(() => {});
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        return {
          success: false,
          officer: officerInput,
          error:
            'Login Email/Password belum diaktifkan di Firebase Console (Authentication -> Sign-in method -> Email/Password). Aktifkan terlebih dahulu agar akun NIK dapat dibuat.',
        };
      }
      if (code === 'auth/email-already-in-use') {
        return {
          success: false,
          officer: officerInput,
          error: `Akun dengan NIK ${cleanNik} sudah pernah dibuat di Firebase Authentication. Untuk membuat kata sandi sementara baru pada proyek Starter Tier, hapus pengguna "${email}" terlebih dahulu di Firebase Console (Authentication -> Users) lalu simpan atau reset ulang.`,
        };
      }
      return {
        success: false,
        officer: officerInput,
        error: err?.message || 'Gagal membuat akun login Firebase.',
      };
    }
  }

  const nextStatus: AccountStatusType =
    officerInput.accountStatus || 'belum_diaktifkan';
  const mustChange =
    officerInput.mustChangePassword !== undefined
      ? officerInput.mustChangePassword
      : nextStatus === 'belum_diaktifkan';

  const finalOfficer: PetugasWildlife = {
    ...officerInput,
    id: officerId,
    nik: cleanNik,
    role,
    uid,
    accountStatus: nextStatus,
    mustChangePassword: mustChange,
    initialPasswordSetAt: officerInput.initialPasswordSetAt || nowIso,
    isActive: nextStatus !== 'nonaktif',
  };

  const userDoc: UserAccountProfile = {
    uid,
    officerId,
    nik: cleanNik,
    nama: finalOfficer.nama,
    pleton: finalOfficer.pleton,
    jabatan: finalOfficer.jabatan || '',
    role,
    accountStatus: nextStatus,
    mustChangePassword: mustChange,
    initialPasswordSetAt: finalOfficer.initialPasswordSetAt,
    lastLoginAt: finalOfficer.lastLoginAt,
    lockedUntil: finalOfficer.lockedUntil || null,
    email,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await Promise.all([
    setDoc(doc(db, 'users', uid), sanitizeForFirestore(userDoc), { merge: true }),
    setDoc(doc(db, 'officers', officerId), sanitizeForFirestore(finalOfficer), { merge: true }),
    syncStaffDirectoryEntry(finalOfficer),
  ]);

  return {
    success: true,
    uid,
    officer: finalOfficer,
    temporaryPassword: options.customInitialPassword,
    warning,
  };
}

export async function updateOfficerAccountMetadata(
  officer: PetugasWildlife,
  updates: Partial<UserAccountProfile>
): Promise<PetugasWildlife> {
  const nowIso = new Date().toISOString();
  const cleanNik = normalizeNik(officer.nik || officer.nip);
  const nextOfficer: PetugasWildlife = {
    ...officer,
    nik: cleanNik || officer.nik,
    role: updates.role || officer.role || 'petugas',
    accountStatus: updates.accountStatus || officer.accountStatus || 'aktif',
    mustChangePassword:
      updates.mustChangePassword !== undefined
        ? updates.mustChangePassword
        : officer.mustChangePassword,
    initialPasswordSetAt:
      updates.initialPasswordSetAt !== undefined
        ? updates.initialPasswordSetAt
        : officer.initialPasswordSetAt,
    lockedUntil: updates.lockedUntil !== undefined ? updates.lockedUntil : officer.lockedUntil,
    isActive: (updates.accountStatus || officer.accountStatus) !== 'nonaktif',
  };

  const tasks: Promise<any>[] = [
    setDoc(doc(db, 'officers', nextOfficer.id), sanitizeForFirestore(nextOfficer), { merge: true }),
    syncStaffDirectoryEntry(nextOfficer),
  ];

  if (nextOfficer.uid) {
    tasks.push(
      setDoc(
        doc(db, 'users', nextOfficer.uid),
        sanitizeForFirestore({
          uid: nextOfficer.uid,
          officerId: nextOfficer.id,
          nik: cleanNik,
          nama: nextOfficer.nama,
          pleton: nextOfficer.pleton,
          jabatan: nextOfficer.jabatan || '',
          role: nextOfficer.role,
          accountStatus: nextOfficer.accountStatus,
          mustChangePassword: Boolean(nextOfficer.mustChangePassword),
          initialPasswordSetAt: nextOfficer.initialPasswordSetAt || nowIso,
          lockedUntil: nextOfficer.lockedUntil ?? null,
          email: nikToInternalEmail(cleanNik),
          updatedAt: nowIso,
          ...updates,
        }),
        { merge: true }
      )
    );
  }

  await Promise.all(tasks);
  return nextOfficer;
}

export async function unlockOfficerAccount(officer: PetugasWildlife): Promise<PetugasWildlife> {
  const cleanNik = normalizeNik(officer.nik || officer.nip);
  try {
    const headers = await getAuthFetchHeaders({ 'Content-Type': 'application/json' });
    await fetch('/api/auth/unlock', {
      method: 'POST',
      headers,
      body: JSON.stringify({ nik: cleanNik }),
    });
  } catch (err) {
    console.warn('Server unlock notice:', err);
  }

  const targetStatus: AccountStatusType = officer.mustChangePassword ? 'belum_diaktifkan' : 'aktif';
  return updateOfficerAccountMetadata(officer, {
    accountStatus: targetStatus,
    failedLoginAttempts: 0,
    lockedUntil: null,
    initialPasswordSetAt: officer.mustChangePassword ? new Date().toISOString() : officer.initialPasswordSetAt,
  });
}

export async function activateSelfAccountAfterPasswordChange(
  uid: string
): Promise<UserAccountProfile | null> {
  const nowIso = new Date().toISOString();
  const userRef = doc(db, 'users', uid);
  await updateDoc(userRef, {
    accountStatus: 'aktif',
    mustChangePassword: false,
    passwordChangedAt: nowIso,
    lastLoginAt: nowIso,
    failedLoginAttempts: 0,
    lockedUntil: null,
    updatedAt: nowIso,
  });
  const snap = await getDoc(userRef);
  return snap.exists() ? (snap.data() as UserAccountProfile) : null;
}

export async function lockExpiredSelfAccount(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      accountStatus: 'terkunci',
      lockedUntil: null,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Non-blocking if already locked
  }
}

export async function recordSelfLoginTimestamp(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastLoginAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Non-blocking
  }
}

export function isOwnerEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

export interface ImportedOfficerRow {
  nik: string;
  nama: string;
  pleton: string;
  role: UserRole;
  jabatan?: string;
}

function normalizeImportedRole(raw: unknown): UserRole {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'admin' || s === 'administrator') return 'admin';
  if (s.includes('supervisor') || s.includes('komandan') || s.includes('commander')) return 'supervisor';
  return 'petugas';
}

function normalizeImportedPleton(raw: unknown): string {
  const s = String(raw || '').trim();
  const lower = s.toLowerCase();
  for (const p of DEFAULT_PLETON_LIST) {
    if (p.toLowerCase() === lower || p.toLowerCase().includes(lower) && lower.length >= 4) {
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
    const jabatan = getVal(['jabatan', 'posisi']);

    const cleanNik = normalizeNik(rawNik);
    if (!cleanNik || !nama) continue;

    parsed.push({
      nik: cleanNik,
      nama,
      pleton: normalizeImportedPleton(pletonRaw),
      role: normalizeImportedRole(roleRaw),
      jabatan: jabatan || undefined,
    });
  }
  return parsed;
}

export function downloadOfficersImportTemplate(): void {
  const ws = XLSX.utils.json_to_sheet([
    {
      NIK: '19950101001',
      Nama: 'Contoh Petugas Lapangan',
      Pleton: 'Pleton Alpha',
      Peran: 'Petugas',
      Jabatan: 'Wildlife Patrol Officer',
    },
    {
      NIK: '19880412002',
      Nama: 'Contoh Komandan Pleton',
      Pleton: 'Pleton Alpha',
      Peran: 'Supervisor',
      Jabatan: 'Pleton Commander',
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
  // Note: active authenticated session in memory will re-populate from Firestore
  void auth;
}

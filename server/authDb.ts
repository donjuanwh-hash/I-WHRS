import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { DatabaseSync } from 'node:sqlite';
import { MASTER_BURUNG_BAB2_SEED } from '../src/data/masterBurungBab2';

export type ServerUserRole = 'petugas' | 'supervisor' | 'department_head' | 'admin';
export type ServerAccountStatus = 'belum_aktif' | 'aktif' | 'nonaktif' | 'terkunci';
export type JenisPenugasan = 'Tetap' | 'Dinamis';

export interface AuthUserRow {
  id: string;
  nik: string | null;
  username: string | null;
  nama: string;
  jabatan: string;
  pleton: string;
  peran: ServerUserRole[];
  jenis_penugasan: JenisPenugasan;
  nip_laporan: string | null;
  hash_password: string | null;
  status: ServerAccountStatus;
  wajib_ganti_password: boolean;
  batas_aktivasi_at: string | null;
  initial_password_set_at: string | null;
  login_gagal_berturut: number;
  terkunci_hingga: string | null;
  terakhir_login_at: string | null;
  password_changed_at: string | null;
  email: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuthSettings {
  id: string;
  min_password_length: number;
  activation_window_days: number;
  max_failed_attempts: number;
  unactivated_max_failed_attempts: number;
  lockout_minutes: number;
  ip_rate_window_minutes: number;
  ip_max_attempts: number;
  ip_unactivated_max_attempts: number;
  idle_timeout_minutes: number;
  absolute_timeout_hours: number;
  updated_at: string;
  updated_by: string | null;
}

export interface SessionRecord {
  sid_hash: string;
  user_id: string;
  csrf_token: string;
  idle_expires_at: number;
  absolute_expires_at: number;
  last_activity_at: number;
  created_at: number;
  ip_address: string | null;
  user_agent: string | null;
  revoked: number;
}

export interface AuditLogRow {
  id: string;
  waktu_wib: string;
  timestamp_iso: string;
  user_id: string | null;
  nik_masked: string;
  nama: string | null;
  aksi: string;
  modul: string;
  record_id: string | null;
  detail: string;
  ip_address: string | null;
  user_agent: string | null;
}

export const VALID_ROLES: ServerUserRole[] = ['petugas', 'supervisor', 'department_head', 'admin'];
export const VALID_STATUSES: ServerAccountStatus[] = ['belum_aktif', 'aktif', 'nonaktif', 'terkunci'];

const configuredRounds = Number(process.env.WHU_BCRYPT_ROUNDS || 12);
export const BCRYPT_ROUNDS =
  Number.isFinite(configuredRounds) && configuredRounds >= 10 && configuredRounds <= 14
    ? Math.floor(configuredRounds)
    : 12;

// Constant-time dummy hash so unknown NIK / inactive / expired checks run bcrypt.compare equivalently
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('__whu_cgk_constant_time_dummy_secret__', BCRYPT_ROUNDS);

export function normalizeNik(raw?: unknown): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .trim()
    .toUpperCase();
}

export function maskNik(nik?: string | null): string {
  const clean = normalizeNik(nik);
  if (!clean || clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

export function normalizeRoles(input: unknown, fallback: ServerUserRole[] = ['petugas']): ServerUserRole[] {
  const arr = Array.isArray(input) ? input : typeof input === 'string' ? [input] : [];
  const valid = new Set<ServerUserRole>();
  for (const item of arr) {
    const r = String(item || '').trim().toLowerCase() as ServerUserRole;
    if ((VALID_ROLES as string[]).includes(r)) {
      valid.add(r);
    }
  }
  if (valid.size === 0) {
    return [...fallback];
  }
  return Array.from(valid);
}

export function normalizeJenisPenugasan(raw: unknown): JenisPenugasan {
  return String(raw || '').trim().toLowerCase() === 'dinamis' ? 'Dinamis' : 'Tetap';
}

export function formatWibDateTime(date: Date = new Date()): string {
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
  return `${formatted.replace(', ', ' ')} WIB`;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string | null | undefined): Promise<boolean> {
  if (!hash) {
    await bcrypt.compare(plain || '', DUMMY_PASSWORD_HASH);
    return false;
  }
  return bcrypt.compare(plain || '', hash);
}

export async function dummyPasswordVerify(plain: string): Promise<void> {
  await bcrypt.compare(plain || '', DUMMY_PASSWORD_HASH);
}

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'password1234',
  '12345678',
  '123456789',
  '1234567890',
  '0123456789',
  '87654321',
  '0987654321',
  'qwerty123',
  'qwerty1234',
  'qwertyuiop',
  'abcdefghij',
  'admin12345',
  'administrator',
  'angkasapura',
  'soekarnohatta',
  'whucgk2026',
  'wildlifecgk',
  'indonesia',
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
  return keyboardWalks.some((w) => lower.includes(w));
}

export async function validatePasswordPolicy(
  password: string,
  opts: {
    nik?: string | null;
    username?: string | null;
    nama?: string | null;
    minLength?: number;
    disallowedHashes?: string[];
  }
): Promise<{ valid: boolean; errors: string[] }> {
  const errors: string[] = [];
  const pwd = typeof password === 'string' ? password : '';
  const minLen = Math.max(8, Math.min(64, opts.minLength ?? 10));
  const lower = pwd.toLowerCase();

  if (pwd.length < minLen) {
    errors.push(`Kata sandi minimal ${minLen} karakter.`);
  }
  if (pwd.length > 128) {
    errors.push('Kata sandi maksimal 128 karakter.');
  }

  const cleanNik = normalizeNik(opts.nik).toLowerCase();
  if (cleanNik && cleanNik.length >= 4) {
    if (lower === cleanNik || lower.includes(cleanNik)) {
      errors.push('Kata sandi tidak boleh sama dengan atau mengandung NIK.');
    }
    if (cleanNik.length >= 6 && lower.includes(cleanNik.slice(-6))) {
      errors.push('Kata sandi tidak boleh mengandung bagian NIK.');
    }
  }

  const cleanUsername = String(opts.username || '').trim().toLowerCase();
  if (cleanUsername && cleanUsername.length >= 4 && (lower === cleanUsername || lower.includes(cleanUsername))) {
    errors.push('Kata sandi tidak boleh sama dengan atau mengandung username.');
  }

  const cleanName = String(opts.nama || '').trim().toLowerCase();
  if (cleanName) {
    const compactName = cleanName.replace(/[^a-z0-9]/g, '');
    if (compactName.length >= 4 && lower.replace(/[^a-z0-9]/g, '').includes(compactName)) {
      errors.push('Kata sandi tidak boleh mengandung nama lengkap Anda.');
    }
    const nameTokens = cleanName
      .split(/[\s.,/-]+/)
      .map((t) => t.replace(/[^a-z0-9]/g, ''))
      .filter((t) => t.length >= 4);
    for (const token of nameTokens) {
      if (lower.includes(token)) {
        errors.push('Kata sandi tidak boleh mengandung bagian nama Anda.');
        break;
      }
    }
  }

  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    errors.push('Kata sandi terlalu umum dan mudah ditebak.');
  }
  if (pwd.length >= 6 && hasSimpleSequenceOrRepeat(pwd)) {
    errors.push('Hindari urutan karakter sederhana (mis. 12345, abcde, qwerty) atau karakter berulang.');
  }

  if (Array.isArray(opts.disallowedHashes)) {
    for (const h of opts.disallowedHashes) {
      if (h && (await bcrypt.compare(pwd, h))) {
        errors.push('Kata sandi baru tidak boleh sama dengan kata sandi sebelumnya.');
        break;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

let dbInstance: DatabaseSync | null = null;
let dbInstancePath: string | null = null;

function resolveDbPath(): string {
  return process.env.WHU_DB_PATH
    ? path.resolve(process.env.WHU_DB_PATH)
    : path.join(process.cwd(), 'data', 'whu.sqlite');
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      nik TEXT UNIQUE,
      username TEXT UNIQUE,
      nama TEXT NOT NULL,
      jabatan TEXT NOT NULL DEFAULT 'Wildlife Hazard Officer',
      pleton TEXT NOT NULL DEFAULT 'Office Hour',
      peran_json TEXT NOT NULL DEFAULT '["petugas"]',
      jenis_penugasan TEXT NOT NULL DEFAULT 'Tetap',
      nip_laporan TEXT,
      hash_password TEXT,
      status TEXT NOT NULL DEFAULT 'belum_aktif',
      wajib_ganti_password INTEGER NOT NULL DEFAULT 1,
      batas_aktivasi_at TEXT,
      initial_password_set_at TEXT,
      login_gagal_berturut INTEGER NOT NULL DEFAULT 0,
      terkunci_hingga TEXT,
      terakhir_login_at TEXT,
      password_changed_at TEXT,
      email TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      hash_password TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sessions (
      sid_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      csrf_token TEXT NOT NULL,
      idle_expires_at INTEGER NOT NULL,
      absolute_expires_at INTEGER NOT NULL,
      last_activity_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      revoked INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS auth_settings (
      id TEXT PRIMARY KEY,
      min_password_length INTEGER NOT NULL DEFAULT 10,
      activation_window_days INTEGER NOT NULL DEFAULT 3,
      max_failed_attempts INTEGER NOT NULL DEFAULT 5,
      unactivated_max_failed_attempts INTEGER NOT NULL DEFAULT 3,
      lockout_minutes INTEGER NOT NULL DEFAULT 15,
      ip_rate_window_minutes INTEGER NOT NULL DEFAULT 15,
      ip_max_attempts INTEGER NOT NULL DEFAULT 20,
      ip_unactivated_max_attempts INTEGER NOT NULL DEFAULT 6,
      idle_timeout_minutes INTEGER NOT NULL DEFAULT 480,
      absolute_timeout_hours INTEGER NOT NULL DEFAULT 12,
      updated_at TEXT NOT NULL,
      updated_by TEXT
    );

    CREATE TABLE IF NOT EXISTS ip_login_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip TEXT NOT NULL,
      bucket TEXT NOT NULL DEFAULT 'general',
      attempted_at_ms INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ip_attempts_lookup ON ip_login_attempts(ip, bucket, attempted_at_ms);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      waktu_wib TEXT NOT NULL,
      timestamp_iso TEXT NOT NULL,
      user_id TEXT,
      nik_masked TEXT NOT NULL,
      nama TEXT,
      aksi TEXT NOT NULL,
      modul TEXT NOT NULL,
      record_id TEXT,
      detail TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_audit_logs_ts ON audit_logs(timestamp_iso DESC);

    CREATE TRIGGER IF NOT EXISTS prevent_audit_logs_update
    BEFORE UPDATE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'audit_logs is append-only');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_audit_logs_delete
    BEFORE DELETE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'audit_logs is append-only');
    END;

    CREATE TABLE IF NOT EXISTS pletons (
      id TEXT PRIMARY KEY,
      nama TEXT UNIQUE NOT NULL,
      kode TEXT NOT NULL,
      tipe TEXT NOT NULL DEFAULT 'regu_shift',
      jam_mulai TEXT NOT NULL DEFAULT '08:00',
      keterangan TEXT,
      aktif INTEGER NOT NULL DEFAULT 1,
      urutan INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS roster_config (
      id TEXT PRIMARY KEY,
      mode TEXT NOT NULL DEFAULT 'manual',
      auto_resolve INTEGER NOT NULL DEFAULT 0,
      anchor_date TEXT,
      pleton_order_json TEXT NOT NULL DEFAULT '["Pleton Alpha","Pleton Bravo","Pleton Charlie","Pleton Delta"]',
      jam_pagi_mulai TEXT NOT NULL DEFAULT '08:00',
      jam_pagi_selesai TEXT NOT NULL DEFAULT '20:00',
      jam_malam_mulai TEXT NOT NULL DEFAULT '20:00',
      jam_malam_selesai TEXT NOT NULL DEFAULT '08:00',
      office_hour_mulai TEXT NOT NULL DEFAULT '08:00',
      office_hour_selesai TEXT NOT NULL DEFAULT '17:00',
      status_verifikasi TEXT NOT NULL DEFAULT 'BELUM_TERKONFIRMASI_PERUSAHAAN',
      catatan TEXT,
      updated_at TEXT NOT NULL,
      updated_by TEXT
    );

    CREATE TABLE IF NOT EXISTS jadwal_dinas (
      id TEXT PRIMARY KEY,
      tanggal_dinas TEXT NOT NULL,
      shift_dinas TEXT NOT NULL,
      pleton TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'terjadwal',
      sumber TEXT NOT NULL DEFAULT 'manual',
      catatan TEXT,
      created_by TEXT,
      updated_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(tanggal_dinas, shift_dinas)
    );

    CREATE INDEX IF NOT EXISTS idx_jadwal_dinas_tanggal ON jadwal_dinas(tanggal_dinas, shift_dinas);

    CREATE TABLE IF NOT EXISTS penugasan_harian (
      id TEXT PRIMARY KEY,
      tanggal_dinas TEXT NOT NULL,
      shift_dinas TEXT NOT NULL,
      user_id TEXT NOT NULL,
      pleton_tugas TEXT NOT NULL,
      tipe_penugasan TEXT NOT NULL,
      catatan TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(tanggal_dinas, shift_dinas, user_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_penugasan_harian_tgl ON penugasan_harian(tanggal_dinas, shift_dinas);

    CREATE TABLE IF NOT EXISTS official_doc_counters (
      id TEXT PRIMARY KEY,
      doc_code TEXT NOT NULL,
      year_month TEXT NOT NULL,
      last_sequence INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS official_reports (
      id TEXT PRIMARY KEY,
      report_type TEXT NOT NULL,
      doc_code TEXT NOT NULL,
      document_number TEXT NOT NULL UNIQUE,
      year_month TEXT NOT NULL,
      sequence_number INTEGER NOT NULL,
      status TEXT NOT NULL,
      pleton TEXT NOT NULL DEFAULT '',
      created_by_uid TEXT NOT NULL,
      pelapor_json TEXT NOT NULL,
      verifikator_json TEXT,
      payload_json TEXT NOT NULL,
      is_frozen INTEGER NOT NULL DEFAULT 0,
      frozen_at_iso TEXT,
      frozen_at_wib TEXT,
      frozen_data_json TEXT,
      revision_logs_json TEXT NOT NULL DEFAULT '[]',
      waktu_laporan_wib TEXT NOT NULL,
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_official_reports_type_ym ON official_reports(doc_code, year_month, sequence_number);
    CREATE INDEX IF NOT EXISTS idx_official_reports_pleton ON official_reports(pleton);
    CREATE INDEX IF NOT EXISTS idx_official_reports_creator ON official_reports(created_by_uid);

    CREATE TABLE IF NOT EXISTS master_burung_bab2 (
      kode TEXT PRIMARY KEY,
      no_bab2 INTEGER NOT NULL,
      nama_latin TEXT NOT NULL,
      nama_lokal TEXT NOT NULL,
      likelihood TEXT NOT NULL,
      level_kemungkinan TEXT NOT NULL,
      konsekuensi TEXT NOT NULL,
      level_dampak INTEGER NOT NULL,
      skor_risiko INTEGER NOT NULL,
      kategori_risiko TEXT NOT NULL,
      ejaan_perlu_verifikasi TEXT NOT NULL DEFAULT '',
      aktif INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT,
      updated_by TEXT
    );

    CREATE TABLE IF NOT EXISTS custom_species_reviews (
      id TEXT PRIMARY KEY,
      nama_input TEXT NOT NULL,
      nama_normalized TEXT NOT NULL,
      report_id TEXT NOT NULL,
      document_number TEXT NOT NULL,
      report_type TEXT NOT NULL,
      pelapor_nama TEXT NOT NULL,
      pelapor_nip TEXT NOT NULL,
      pleton TEXT NOT NULL,
      status_review TEXT NOT NULL DEFAULT 'Menunggu review admin',
      catatan_admin TEXT,
      created_at_iso TEXT NOT NULL,
      reviewed_at_iso TEXT,
      reviewed_by TEXT
    );

    CREATE TABLE IF NOT EXISTS official_report_settings (
      id TEXT PRIMARY KEY,
      weather_expiry_minutes INTEGER NOT NULL DEFAULT 60,
      wor_periodic_interval_minutes INTEGER NOT NULL DEFAULT 30,
      updated_at_iso TEXT NOT NULL,
      updated_by TEXT NOT NULL
    );
  `);
}

function seedSettingsIfEmpty(db: DatabaseSync) {
  const nowIso = new Date().toISOString();
  const existing = db.prepare(`SELECT id FROM auth_settings WHERE id = 'default'`).get();
  if (!existing) {
    db.prepare(`
      INSERT INTO auth_settings (
        id, min_password_length, activation_window_days, max_failed_attempts,
        unactivated_max_failed_attempts, lockout_minutes, ip_rate_window_minutes,
        ip_max_attempts, ip_unactivated_max_attempts, idle_timeout_minutes,
        absolute_timeout_hours, updated_at, updated_by
      ) VALUES ('default', 10, 3, 5, 3, 15, 15, 20, 6, 480, 12, ?, 'system_seed')
    `).run(nowIso);
  }

  const pletonCount = db.prepare(`SELECT COUNT(*) AS cnt FROM pletons`).get() as { cnt: number };
  if (!pletonCount || pletonCount.cnt === 0) {
    const defaultPletons = [
      { id: 'pleton-alpha', nama: 'Pleton Alpha', kode: 'A', tipe: 'regu_shift', jam: '08:00 / 20:00', ket: 'Regu Operasional Shift 12 Jam', urutan: 1 },
      { id: 'pleton-bravo', nama: 'Pleton Bravo', kode: 'B', tipe: 'regu_shift', jam: '08:00 / 20:00', ket: 'Regu Operasional Shift 12 Jam', urutan: 2 },
      { id: 'pleton-charlie', nama: 'Pleton Charlie', kode: 'C', tipe: 'regu_shift', jam: '08:00 / 20:00', ket: 'Regu Operasional Shift 12 Jam', urutan: 3 },
      { id: 'pleton-delta', nama: 'Pleton Delta', kode: 'D', tipe: 'regu_shift', jam: '08:00 / 20:00', ket: 'Regu Operasional Shift 12 Jam', urutan: 4 },
      { id: 'office-hour', nama: 'Office Hour', kode: 'OH', tipe: 'office_hour', jam: '08:00 - 17:00', ket: 'Manajemen, Dept Head & Dukungan Staf (Senin–Jumat)', urutan: 5 },
    ];
    const stmt = db.prepare(`
      INSERT INTO pletons (id, nama, kode, tipe, jam_mulai, keterangan, aktif, urutan, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    for (const p of defaultPletons) {
      stmt.run(p.id, p.nama, p.kode, p.tipe, p.jam, p.ket, p.urutan, nowIso);
    }
  }

  const existingRoster = db.prepare(`SELECT id FROM roster_config WHERE id = 'default'`).get();
  if (!existingRoster) {
    db.prepare(`
      INSERT INTO roster_config (
        id, mode, auto_resolve, anchor_date, pleton_order_json,
        jam_pagi_mulai, jam_pagi_selesai, jam_malam_mulai, jam_malam_selesai,
        office_hour_mulai, office_hour_selesai, status_verifikasi, catatan, updated_at, updated_by
      ) VALUES (
        'default', 'manual', 0, NULL,
        '["Pleton Alpha","Pleton Bravo","Pleton Charlie","Pleton Delta"]',
        '08:00', '20:00', '20:00', '08:00', '08:00', '17:00',
        'BELUM_TERKONFIRMASI_PERUSAHAAN',
        'Pola rotasi resmi 4 pleton CGK belum dikonfirmasi perusahaan [VERIFIKASI]. Gunakan jadwal manual atau aktifkan pola (USULAN).',
        ?, 'system_seed'
      )
    `).run(nowIso);
  }

  const existingReportSettings = db.prepare(`SELECT id FROM official_report_settings WHERE id = 'default'`).get();
  if (!existingReportSettings) {
    db.prepare(`
      INSERT INTO official_report_settings (
        id, weather_expiry_minutes, wor_periodic_interval_minutes, updated_at_iso, updated_by
      ) VALUES ('default', 60, 30, ?, 'Sistem Default')
    `).run(nowIso);
  }

  const bab2Count = db.prepare(`SELECT COUNT(*) AS cnt FROM master_burung_bab2`).get() as { cnt: number };
  if (!bab2Count || bab2Count.cnt === 0) {
    const insertBab2 = db.prepare(`
      INSERT INTO master_burung_bab2 (
        kode, no_bab2, nama_latin, nama_lokal, likelihood, level_kemungkinan,
        konsekuensi, level_dampak, skor_risiko, kategori_risiko, ejaan_perlu_verifikasi,
        aktif, updated_at, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const sp of MASTER_BURUNG_BAB2_SEED) {
      insertBab2.run(
        sp.kode,
        sp.no_bab2,
        sp.nama_latin,
        sp.nama_lokal,
        sp.likelihood,
        sp.level_kemungkinan,
        sp.konsekuensi,
        sp.level_dampak,
        sp.skor_risiko,
        sp.kategori_risiko,
        sp.ejaan_perlu_verifikasi || '',
        sp.aktif === false ? 0 : 1,
        nowIso,
        'Sistem Seed BAB 2'
      );
    }
  }
}

function seedRealPersonnelIfEmpty(db: DatabaseSync) {
  const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM users`).get() as { cnt: number };
  if (countRow && countRow.cnt > 0) return;

  const nowIso = new Date().toISOString();
  const realPersonnel: Array<{
    id: string;
    nik: string | null;
    nama: string;
    jabatan: string;
    pleton: string;
    peran: ServerUserRole[];
    jenis_penugasan: JenisPenugasan;
    nip_laporan: string | null;
    status: ServerAccountStatus;
    wajib_ganti_password: number;
  }> = [
    {
      id: 'cgk-rachmaditya',
      nik: null, // [VERIFIKASI] NIK login belum dikonfirmasi perusahaan; nip_laporan dokumen 20242233
      nama: 'RACHMADITYA',
      jabatan: 'WILDLIFE HAZARD DEPARTMENT HEAD',
      pleton: 'Office Hour',
      peran: ['department_head'],
      jenis_penugasan: 'Tetap',
      nip_laporan: '20242233',
      status: 'belum_aktif',
      wajib_ganti_password: 1,
    },
    {
      id: 'cgk-danil',
      nik: null, // [VERIFIKASI]
      nama: 'MOHAMAD DANIL',
      jabatan: 'WILDLIFE HAZARD SUPERVISOR',
      pleton: 'Pleton Alpha',
      peran: ['supervisor'],
      jenis_penugasan: 'Tetap',
      nip_laporan: null,
      status: 'belum_aktif',
      wajib_ganti_password: 1,
    },
    {
      id: 'cgk-kukuh',
      nik: null, // [VERIFIKASI]
      nama: 'KUKUH BRILIYANDHI',
      jabatan: 'WILDLIFE HAZARD SUPERVISOR',
      pleton: 'Pleton Bravo',
      peran: ['supervisor'],
      jenis_penugasan: 'Tetap',
      nip_laporan: null,
      status: 'belum_aktif',
      wajib_ganti_password: 1,
    },
    {
      id: 'cgk-nurjaya',
      nik: null, // [VERIFIKASI]
      nama: 'NURJAYA',
      jabatan: 'WILDLIFE HAZARD OFFICER',
      pleton: 'Pleton Alpha',
      peran: ['petugas'],
      jenis_penugasan: 'Tetap',
      nip_laporan: null,
      status: 'belum_aktif',
      wajib_ganti_password: 1,
    },
    {
      id: 'cgk-yudha',
      nik: null, // [VERIFIKASI]
      nama: 'YUDHA ABADI',
      jabatan: 'WILDLIFE HAZARD OFFICER',
      pleton: 'Pleton Bravo',
      peran: ['petugas'],
      jenis_penugasan: 'Tetap',
      nip_laporan: null,
      status: 'belum_aktif',
      wajib_ganti_password: 1,
    },
    {
      id: 'cgk-riski',
      nik: null, // [VERIFIKASI]
      nama: 'M. RISKI R. SIREGAR',
      jabatan: 'WILDLIFE HAZARD OFFICER',
      pleton: 'Pleton Charlie',
      peran: ['petugas'],
      jenis_penugasan: 'Tetap',
      nip_laporan: null,
      status: 'belum_aktif',
      wajib_ganti_password: 1,
    },
    {
      id: 'cgk-syafrizal',
      nik: null, // [VERIFIKASI]
      nama: 'M. SYAFRIZAL L. TOBING',
      jabatan: 'WILDLIFE HAZARD OFFICER',
      pleton: 'Pleton Charlie',
      peran: ['petugas'],
      jenis_penugasan: 'Tetap',
      nip_laporan: null,
      status: 'belum_aktif',
      wajib_ganti_password: 1,
    },
    {
      id: 'cgk-yudistira',
      nik: null, // [VERIFIKASI]
      nama: 'YUDISTIRA ADY PERMANA',
      jabatan: 'WILDLIFE HAZARD OFFICER',
      pleton: 'Pleton Delta',
      peran: ['petugas'],
      jenis_penugasan: 'Tetap',
      nip_laporan: null,
      status: 'belum_aktif',
      wajib_ganti_password: 1,
    },
    {
      id: 'cgk-rio',
      nik: '20243777',
      nama: 'RIO WIJAYANTO',
      jabatan: 'AIRCRAFT RFF SENIOR CHIEF',
      pleton: 'Office Hour',
      peran: ['admin', 'petugas'],
      jenis_penugasan: 'Dinamis',
      nip_laporan: '20243777',
      status: 'belum_aktif', // Diaktifkan via CLI setup-admin dengan password pilihan Admin (tidak pernah password = NIK)
      wajib_ganti_password: 1,
    },
  ];

  const insertStmt = db.prepare(`
    INSERT INTO users (
      id, nik, username, nama, jabatan, pleton, peran_json, jenis_penugasan,
      nip_laporan, hash_password, status, wajib_ganti_password,
      batas_aktivasi_at, initial_password_set_at, email, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, NULL, NULL, ?, ?, ?)
  `);

  for (const p of realPersonnel) {
    const cleanNik = p.nik ? normalizeNik(p.nik) : null;
    const username = cleanNik ? cleanNik.toLowerCase() : null;
    const email = username ? `${username}@whu.internal` : null;
    insertStmt.run(
      p.id,
      cleanNik,
      username,
      p.nama,
      p.jabatan,
      p.pleton,
      JSON.stringify(p.peran),
      p.jenis_penugasan,
      p.nip_laporan,
      p.status,
      p.wajib_ganti_password,
      email,
      nowIso,
      nowIso
    );
  }
}

export function getAuthDb(): DatabaseSync {
  const targetPath = resolveDbPath();
  if (dbInstance && dbInstancePath === targetPath) {
    return dbInstance;
  }
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close error
    }
  }
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(targetPath);
  initSchema(db);
  seedSettingsIfEmpty(db);
  seedRealPersonnelIfEmpty(db);
  dbInstance = db;
  dbInstancePath = targetPath;
  return db;
}

export function mapUserRow(raw: any): AuthUserRow | null {
  if (!raw) return null;
  let peran: ServerUserRole[] = ['petugas'];
  try {
    peran = normalizeRoles(JSON.parse(raw.peran_json || '["petugas"]'));
  } catch {
    peran = ['petugas'];
  }
  return {
    id: String(raw.id),
    nik: raw.nik ? String(raw.nik) : null,
    username: raw.username ? String(raw.username) : null,
    nama: String(raw.nama || ''),
    jabatan: String(raw.jabatan || ''),
    pleton: String(raw.pleton || ''),
    peran,
    jenis_penugasan: normalizeJenisPenugasan(raw.jenis_penugasan),
    nip_laporan: raw.nip_laporan ? String(raw.nip_laporan) : null,
    hash_password: raw.hash_password ? String(raw.hash_password) : null,
    status: (VALID_STATUSES.includes(raw.status) ? raw.status : 'belum_aktif') as ServerAccountStatus,
    wajib_ganti_password: Boolean(raw.wajib_ganti_password),
    batas_aktivasi_at: raw.batas_aktivasi_at ? String(raw.batas_aktivasi_at) : null,
    initial_password_set_at: raw.initial_password_set_at ? String(raw.initial_password_set_at) : null,
    login_gagal_berturut: Number(raw.login_gagal_berturut) || 0,
    terkunci_hingga: raw.terkunci_hingga ? String(raw.terkunci_hingga) : null,
    terakhir_login_at: raw.terakhir_login_at ? String(raw.terakhir_login_at) : null,
    password_changed_at: raw.password_changed_at ? String(raw.password_changed_at) : null,
    email: raw.email ? String(raw.email) : null,
    created_at: String(raw.created_at),
    updated_at: String(raw.updated_at),
  };
}

export function serializePublicUser(u: AuthUserRow) {
  const cleanNik = u.nik || null;
  const expiredActivation =
    u.status === 'belum_aktif' &&
    Boolean(u.batas_aktivasi_at) &&
    Date.now() > Date.parse(u.batas_aktivasi_at!);

  return {
    uid: u.id,
    officerId: u.id,
    id: u.id,
    nik: cleanNik || '',
    username: u.username || '',
    nama: u.nama,
    jabatan: u.jabatan,
    pleton: u.pleton,
    role: u.peran[0] || 'petugas',
    peran: u.peran,
    jenis_penugasan: u.jenis_penugasan,
    nip_laporan: u.nip_laporan,
    accountStatus: u.status,
    status: u.status,
    mustChangePassword: u.wajib_ganti_password,
    wajib_ganti_password: u.wajib_ganti_password,
    batas_aktivasi_at: u.batas_aktivasi_at,
    initialPasswordSetAt: u.initial_password_set_at,
    activationExpired: expiredActivation,
    hasPassword: Boolean(u.hash_password),
    needsNikVerification: !cleanNik,
    failedLoginAttempts: u.login_gagal_berturut,
    lockedUntil: u.terkunci_hingga,
    lastLoginAt: u.terakhir_login_at,
    passwordChangedAt: u.password_changed_at,
    email: u.email || (cleanNik ? `${cleanNik.toLowerCase()}@whu.internal` : ''),
    createdAt: u.created_at,
    updatedAt: u.updated_at,
  };
}

export function serializeStaffDirectoryUser(u: AuthUserRow) {
  return {
    id: u.id,
    nama: u.nama,
    jabatan: u.jabatan,
    pleton: u.pleton,
    jenis_penugasan: u.jenis_penugasan,
    peran: u.peran,
    nip_laporan: u.nip_laporan || undefined,
    isActive: u.status === 'aktif',
  };
}

export function getAuthSettings(): AuthSettings {
  const db = getAuthDb();
  const row = db.prepare(`SELECT * FROM auth_settings WHERE id = 'default'`).get() as any;
  return {
    id: 'default',
    min_password_length: Number(row?.min_password_length) || 10,
    activation_window_days: Number(row?.activation_window_days) || 3,
    max_failed_attempts: Number(row?.max_failed_attempts) || 5,
    unactivated_max_failed_attempts: Number(row?.unactivated_max_failed_attempts) || 3,
    lockout_minutes: Number(row?.lockout_minutes) || 15,
    ip_rate_window_minutes: Number(row?.ip_rate_window_minutes) || 15,
    ip_max_attempts: Number(row?.ip_max_attempts) || 20,
    ip_unactivated_max_attempts: Number(row?.ip_unactivated_max_attempts) || 6,
    idle_timeout_minutes: Number(row?.idle_timeout_minutes) || 480,
    absolute_timeout_hours: Math.max(12, Number(row?.absolute_timeout_hours) || 12),
    updated_at: String(row?.updated_at || new Date().toISOString()),
    updated_by: row?.updated_by ? String(row.updated_by) : null,
  };
}

export function updateAuthSettings(
  updates: Partial<{
    min_password_length: number;
    activation_window_days: number;
    max_failed_attempts: number;
    unactivated_max_failed_attempts: number;
    lockout_minutes: number;
    ip_rate_window_minutes: number;
    ip_max_attempts: number;
    ip_unactivated_max_attempts: number;
    idle_timeout_minutes: number;
    absolute_timeout_hours: number;
  }>,
  actorId: string
): AuthSettings {
  const db = getAuthDb();
  const current = getAuthSettings();
  const clamp = (val: unknown, min: number, max: number, fallback: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  const next: AuthSettings = {
    id: 'default',
    min_password_length: clamp(updates.min_password_length, 8, 32, current.min_password_length),
    activation_window_days: clamp(updates.activation_window_days, 1, 30, current.activation_window_days),
    max_failed_attempts: clamp(updates.max_failed_attempts, 3, 20, current.max_failed_attempts),
    unactivated_max_failed_attempts: clamp(
      updates.unactivated_max_failed_attempts,
      2,
      10,
      current.unactivated_max_failed_attempts
    ),
    lockout_minutes: clamp(updates.lockout_minutes, 1, 1440, current.lockout_minutes),
    ip_rate_window_minutes: clamp(updates.ip_rate_window_minutes, 1, 120, current.ip_rate_window_minutes),
    ip_max_attempts: clamp(updates.ip_max_attempts, 5, 200, current.ip_max_attempts),
    ip_unactivated_max_attempts: clamp(
      updates.ip_unactivated_max_attempts,
      3,
      50,
      current.ip_unactivated_max_attempts
    ),
    idle_timeout_minutes: clamp(updates.idle_timeout_minutes, 5, 1440, current.idle_timeout_minutes),
    // Strict minimum 12 hours absolute session expiry
    absolute_timeout_hours: clamp(updates.absolute_timeout_hours, 12, 168, current.absolute_timeout_hours),
    updated_at: new Date().toISOString(),
    updated_by: actorId,
  };

  db.prepare(`
    UPDATE auth_settings SET
      min_password_length = ?,
      activation_window_days = ?,
      max_failed_attempts = ?,
      unactivated_max_failed_attempts = ?,
      lockout_minutes = ?,
      ip_rate_window_minutes = ?,
      ip_max_attempts = ?,
      ip_unactivated_max_attempts = ?,
      idle_timeout_minutes = ?,
      absolute_timeout_hours = ?,
      updated_at = ?,
      updated_by = ?
    WHERE id = 'default'
  `).run(
    next.min_password_length,
    next.activation_window_days,
    next.max_failed_attempts,
    next.unactivated_max_failed_attempts,
    next.lockout_minutes,
    next.ip_rate_window_minutes,
    next.ip_max_attempts,
    next.ip_unactivated_max_attempts,
    next.idle_timeout_minutes,
    next.absolute_timeout_hours,
    next.updated_at,
    next.updated_by
  );

  return next;
}

export function findUserByNik(nikRaw: string): AuthUserRow | null {
  const clean = normalizeNik(nikRaw);
  if (!clean) return null;
  const db = getAuthDb();
  const row = db.prepare(`SELECT * FROM users WHERE nik = ? OR username = ?`).get(clean, clean.toLowerCase());
  return mapUserRow(row);
}

export function findUserById(id: string): AuthUserRow | null {
  if (!id) return null;
  const db = getAuthDb();
  const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id);
  return mapUserRow(row);
}

export function listAllUsers(): AuthUserRow[] {
  const db = getAuthDb();
  const rows = db.prepare(`SELECT * FROM users ORDER BY pleton ASC, nama ASC`).all() as any[];
  return rows.map((r) => mapUserRow(r)!).filter(Boolean);
}

export function getRecentPasswordHashes(userId: string, limit: number = 5): string[] {
  const db = getAuthDb();
  const user = findUserById(userId);
  const rows = db
    .prepare(`SELECT hash_password FROM password_history WHERE user_id = ? ORDER BY id DESC LIMIT ?`)
    .all(userId, limit) as Array<{ hash_password: string }>;
  const set = new Set<string>();
  if (user?.hash_password) set.add(user.hash_password);
  rows.forEach((r) => {
    if (r?.hash_password) set.add(r.hash_password);
  });
  return Array.from(set);
}

export function savePasswordHashHistory(userId: string, hash: string) {
  const db = getAuthDb();
  db.prepare(`INSERT INTO password_history (user_id, hash_password, created_at) VALUES (?, ?, ?)`)
    .run(userId, hash, new Date().toISOString());
}

export function writeAuditLog(params: {
  userId?: string | null;
  nik?: string | null;
  nama?: string | null;
  aksi: string;
  modul: string;
  recordId?: string | null;
  detail: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): AuditLogRow {
  const db = getAuthDb();
  const now = new Date();
  const entry: AuditLogRow = {
    id: `aud-${now.getTime().toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
    waktu_wib: formatWibDateTime(now),
    timestamp_iso: now.toISOString(),
    user_id: params.userId || null,
    nik_masked: maskNik(params.nik),
    nama: params.nama || null,
    aksi: params.aksi,
    modul: params.modul,
    record_id: params.recordId || null,
    detail: params.detail,
    ip_address: params.ipAddress || null,
    user_agent: params.userAgent ? String(params.userAgent).slice(0, 200) : null,
  };

  db.prepare(`
    INSERT INTO audit_logs (
      id, waktu_wib, timestamp_iso, user_id, nik_masked, nama,
      aksi, modul, record_id, detail, ip_address, user_agent
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    entry.id,
    entry.waktu_wib,
    entry.timestamp_iso,
    entry.user_id,
    entry.nik_masked,
    entry.nama,
    entry.aksi,
    entry.modul,
    entry.record_id,
    entry.detail,
    entry.ip_address,
    entry.user_agent
  );

  return entry;
}

export function queryAuditLogs(opts?: { aksi?: string; modul?: string; limit?: number }): AuditLogRow[] {
  const db = getAuthDb();
  const limit = Math.max(1, Math.min(2000, opts?.limit ?? 500));
  const clauses: string[] = [];
  const params: any[] = [];
  if (opts?.aksi && opts.aksi !== 'ALL') {
    clauses.push('aksi = ?');
    params.push(opts.aksi);
  }
  if (opts?.modul && opts.modul !== 'ALL') {
    clauses.push('modul = ?');
    params.push(opts.modul);
  }
  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const sql = `SELECT * FROM audit_logs ${whereSql} ORDER BY timestamp_iso DESC LIMIT ?`;
  return db.prepare(sql).all(...params, limit) as unknown as AuditLogRow[];
}

export function createSession(
  userId: string,
  settings: AuthSettings,
  ipAddress?: string | null,
  userAgent?: string | null
): { rawSid: string; sidHash: string; csrfToken: string; idleExpiresAt: number; absoluteExpiresAt: number } {
  const db = getAuthDb();
  const now = Date.now();
  const rawSid = crypto.randomBytes(32).toString('hex');
  const sidHash = hashToken(rawSid);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const idleExpiresAt = now + settings.idle_timeout_minutes * 60 * 1000;
  const absoluteExpiresAt = now + settings.absolute_timeout_hours * 60 * 60 * 1000;

  db.prepare(`
    INSERT INTO sessions (
      sid_hash, user_id, csrf_token, idle_expires_at, absolute_expires_at,
      last_activity_at, created_at, ip_address, user_agent, revoked
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    sidHash,
    userId,
    csrfToken,
    idleExpiresAt,
    absoluteExpiresAt,
    now,
    now,
    ipAddress || null,
    userAgent ? String(userAgent).slice(0, 200) : null
  );

  return { rawSid, sidHash, csrfToken, idleExpiresAt, absoluteExpiresAt };
}

export function rotateSession(
  oldRawSid: string | null | undefined,
  userId: string,
  settings: AuthSettings,
  ipAddress?: string | null,
  userAgent?: string | null
) {
  const db = getAuthDb();
  if (oldRawSid) {
    db.prepare(`UPDATE sessions SET revoked = 1 WHERE sid_hash = ?`).run(hashToken(oldRawSid));
  }
  return createSession(userId, settings, ipAddress, userAgent);
}

export function getSessionByRawSid(rawSid: string): SessionRecord | null {
  if (!rawSid) return null;
  const db = getAuthDb();
  const row = db.prepare(`SELECT * FROM sessions WHERE sid_hash = ?`).get(hashToken(rawSid)) as any;
  if (!row) return null;
  return row as SessionRecord;
}

export function touchSessionActivity(sidHash: string, settings: AuthSettings) {
  const db = getAuthDb();
  const now = Date.now();
  const idleExpiresAt = now + settings.idle_timeout_minutes * 60 * 1000;
  db.prepare(`UPDATE sessions SET last_activity_at = ?, idle_expires_at = ? WHERE sid_hash = ?`)
    .run(now, idleExpiresAt, sidHash);
}

export function revokeSessionByRawSid(rawSid: string) {
  if (!rawSid) return;
  const db = getAuthDb();
  db.prepare(`UPDATE sessions SET revoked = 1 WHERE sid_hash = ?`).run(hashToken(rawSid));
}

export function revokeSessionByHash(sidHash: string) {
  const db = getAuthDb();
  db.prepare(`UPDATE sessions SET revoked = 1 WHERE sid_hash = ?`).run(sidHash);
}

export function revokeAllUserSessions(userId: string) {
  const db = getAuthDb();
  db.prepare(`UPDATE sessions SET revoked = 1 WHERE user_id = ?`).run(userId);
}

export function checkAndRecordIpRateLimit(
  ip: string,
  bucket: 'general' | 'unactivated',
  settings: AuthSettings,
  recordNow: boolean = true
): { allowed: boolean; retryAfterSec: number; count: number } {
  const db = getAuthDb();
  const now = Date.now();
  const windowMs = settings.ip_rate_window_minutes * 60 * 1000;
  const cutoff = now - windowMs;
  const maxAttempts =
    bucket === 'unactivated' ? settings.ip_unactivated_max_attempts : settings.ip_max_attempts;

  db.prepare(`DELETE FROM ip_login_attempts WHERE attempted_at_ms < ?`).run(cutoff);

  const rows = db
    .prepare(
      `SELECT attempted_at_ms FROM ip_login_attempts WHERE ip = ? AND bucket = ? AND attempted_at_ms >= ? ORDER BY attempted_at_ms ASC`
    )
    .all(ip, bucket, cutoff) as Array<{ attempted_at_ms: number }>;

  if (rows.length >= maxAttempts) {
    const oldest = Number(rows[0].attempted_at_ms);
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec, count: rows.length };
  }

  if (recordNow) {
    db.prepare(`INSERT INTO ip_login_attempts (ip, bucket, attempted_at_ms) VALUES (?, ?, ?)`)
      .run(ip, bucket, now);
  }

  return { allowed: true, retryAfterSec: 0, count: rows.length + (recordNow ? 1 : 0) };
}

// =========================================================================
// FASE 2: PLETON, ROSTER, JADWAL DINAS & PENENTUAN DINAS AKTIF (WIB)
// =========================================================================

export type ServerShiftDinas = 'Dinas Pagi' | 'Dinas Malam';
export type ServerRosterMode = 'manual' | 'siklus_1p1m2l' | 'siklus_2p2m4l';
export type ServerTipePenugasanHarian = 'DINAMIS_TUGAS' | 'BKO_TAMBAHAN' | 'TUKAR_JAGA' | 'IZIN_LEPAS';

export interface ServerPletonRow {
  id: string;
  nama: string;
  kode: string;
  tipe: 'regu_shift' | 'office_hour';
  jam_mulai: string;
  keterangan: string | null;
  aktif: boolean;
  urutan: number;
}

export interface ServerRosterConfig {
  id: string;
  mode: ServerRosterMode;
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
  updated_at: string;
  updated_by: string | null;
}

export interface ServerJadwalDinasRow {
  id: string;
  tanggal_dinas: string;
  shift_dinas: ServerShiftDinas;
  pleton: string;
  status: 'terjadwal' | 'selesai' | 'dibatalkan';
  sumber: 'manual' | 'generator_usulan' | 'pola_usulan';
  catatan: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServerPenugasanHarianRow {
  id: string;
  tanggal_dinas: string;
  shift_dinas: ServerShiftDinas | 'Office Hour';
  user_id: string;
  pleton_tugas: string;
  tipe_penugasan: ServerTipePenugasanHarian;
  catatan: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

const VALID_SHIFT_PLETONS = ['Pleton Alpha', 'Pleton Bravo', 'Pleton Charlie', 'Pleton Delta'];
const VALID_ROSTER_MODES: ServerRosterMode[] = ['manual', 'siklus_1p1m2l', 'siklus_2p2m4l'];
const VALID_TIPE_PENUGASAN: ServerTipePenugasanHarian[] = [
  'DINAMIS_TUGAS',
  'BKO_TAMBAHAN',
  'TUKAR_JAGA',
  'IZIN_LEPAS',
];

export function isValidIsoDate(d: unknown): d is string {
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.trim());
}

export function isValidHhMm(t: unknown): t is string {
  if (typeof t !== 'string') return false;
  const m = t.trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  return Boolean(m);
}

function parseHhMmToMinutes(hhmm: string, fallbackMins: number): number {
  if (!isValidHhMm(hhmm)) return fallbackMins;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function getWibPartsFull(date: Date = new Date()): {
  dateWib: string;
  timeWib: string;
  timeFullWib: string;
  hour: number;
  minute: number;
  dayOfWeek: number; // 0=Min .. 6=Sab
  fullWibLabel: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const yyyy = get('year');
  const mm = get('month');
  const dd = get('day');
  const hh = get('hour') === '24' ? '00' : get('hour');
  const min = get('minute');
  const sec = get('second');
  const dateWib = `${yyyy}-${mm}-${dd}`;
  const timeWib = `${hh}:${min}`;
  const timeFullWib = `${hh}:${min}:${sec}`;
  const weekdayFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
  }).format(date);
  const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    dateWib,
    timeWib,
    timeFullWib,
    hour: Number(hh),
    minute: Number(min),
    dayOfWeek: dayMap[weekdayFmt] ?? 1,
    fullWibLabel: `${dateWib} ${timeWib} WIB`,
  };
}

export function shiftWibDateDays(dateWib: string, deltaDays: number): string {
  const ms = Date.parse(`${dateWib}T12:00:00+07:00`) + deltaDays * 24 * 60 * 60 * 1000;
  return getWibPartsFull(new Date(ms)).dateWib;
}

function diffWibDays(targetDate: string, anchorDate: string): number {
  const msTarget = Date.parse(`${targetDate}T12:00:00+07:00`);
  const msAnchor = Date.parse(`${anchorDate}T12:00:00+07:00`);
  return Math.round((msTarget - msAnchor) / (24 * 60 * 60 * 1000));
}

export function listPletons(): ServerPletonRow[] {
  const db = getAuthDb();
  const rows = db.prepare(`SELECT * FROM pletons ORDER BY urutan ASC`).all() as any[];
  return rows.map((r) => ({
    id: String(r.id),
    nama: String(r.nama),
    kode: String(r.kode),
    tipe: r.tipe === 'office_hour' ? 'office_hour' : 'regu_shift',
    jam_mulai: String(r.jam_mulai),
    keterangan: r.keterangan ? String(r.keterangan) : null,
    aktif: Boolean(r.aktif),
    urutan: Number(r.urutan) || 1,
  }));
}

export function getRosterConfig(): ServerRosterConfig {
  const db = getAuthDb();
  const row = db.prepare(`SELECT * FROM roster_config WHERE id = 'default'`).get() as any;
  let pletonOrder = [...VALID_SHIFT_PLETONS];
  try {
    const parsed = JSON.parse(row?.pleton_order_json || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      const cleaned = parsed
        .map((x) => String(x || '').trim())
        .filter((x) => VALID_SHIFT_PLETONS.includes(x));
      if (cleaned.length > 0) pletonOrder = cleaned;
    }
  } catch {
    // keep default
  }
  const modeRaw = String(row?.mode || 'manual') as ServerRosterMode;
  return {
    id: 'default',
    mode: VALID_ROSTER_MODES.includes(modeRaw) ? modeRaw : 'manual',
    auto_resolve: Boolean(row?.auto_resolve),
    anchor_date: row?.anchor_date && isValidIsoDate(row.anchor_date) ? row.anchor_date : null,
    pleton_order: pletonOrder,
    jam_pagi_mulai: isValidHhMm(row?.jam_pagi_mulai) ? row.jam_pagi_mulai : '08:00',
    jam_pagi_selesai: isValidHhMm(row?.jam_pagi_selesai) ? row.jam_pagi_selesai : '20:00',
    jam_malam_mulai: isValidHhMm(row?.jam_malam_mulai) ? row.jam_malam_mulai : '20:00',
    jam_malam_selesai: isValidHhMm(row?.jam_malam_selesai) ? row.jam_malam_selesai : '08:00',
    office_hour_mulai: isValidHhMm(row?.office_hour_mulai) ? row.office_hour_mulai : '08:00',
    office_hour_selesai: isValidHhMm(row?.office_hour_selesai) ? row.office_hour_selesai : '17:00',
    status_verifikasi: String(row?.status_verifikasi || 'BELUM_TERKONFIRMASI_PERUSAHAAN'),
    catatan: String(row?.catatan || ''),
    updated_at: String(row?.updated_at || new Date().toISOString()),
    updated_by: row?.updated_by ? String(row.updated_by) : null,
  };
}

export function updateRosterConfig(
  updates: Partial<{
    mode: ServerRosterMode;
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
  }>,
  actorId: string
): ServerRosterConfig {
  const cur = getRosterConfig();
  const nextMode: ServerRosterMode =
    updates.mode && VALID_ROSTER_MODES.includes(updates.mode) ? updates.mode : cur.mode;
  const nextOrder =
    Array.isArray(updates.pleton_order) && updates.pleton_order.length > 0
      ? updates.pleton_order.filter((p) => VALID_SHIFT_PLETONS.includes(p))
      : cur.pleton_order;
  const finalOrder = nextOrder.length > 0 ? nextOrder : [...VALID_SHIFT_PLETONS];
  const nextAnchor =
    updates.anchor_date === null
      ? null
      : isValidIsoDate(updates.anchor_date)
      ? updates.anchor_date
      : cur.anchor_date;

  const jamPagiMulai = isValidHhMm(updates.jam_pagi_mulai) ? updates.jam_pagi_mulai : cur.jam_pagi_mulai;
  const jamPagiSelesai = isValidHhMm(updates.jam_pagi_selesai) ? updates.jam_pagi_selesai : cur.jam_pagi_selesai;
  const jamMalamMulai = isValidHhMm(updates.jam_malam_mulai) ? updates.jam_malam_mulai : jamPagiSelesai;
  const jamMalamSelesai = isValidHhMm(updates.jam_malam_selesai) ? updates.jam_malam_selesai : jamPagiMulai;
  const ohMulai = isValidHhMm(updates.office_hour_mulai) ? updates.office_hour_mulai : cur.office_hour_mulai;
  const ohSelesai = isValidHhMm(updates.office_hour_selesai) ? updates.office_hour_selesai : cur.office_hour_selesai;

  const nextAutoResolve =
    typeof updates.auto_resolve === 'boolean' ? updates.auto_resolve : cur.auto_resolve;
  const nowIso = new Date().toISOString();

  const db = getAuthDb();
  db.prepare(`
    UPDATE roster_config SET
      mode = ?, auto_resolve = ?, anchor_date = ?, pleton_order_json = ?,
      jam_pagi_mulai = ?, jam_pagi_selesai = ?, jam_malam_mulai = ?, jam_malam_selesai = ?,
      office_hour_mulai = ?, office_hour_selesai = ?,
      status_verifikasi = ?, catatan = ?, updated_at = ?, updated_by = ?
    WHERE id = 'default'
  `).run(
    nextMode,
    nextAutoResolve ? 1 : 0,
    nextAnchor,
    JSON.stringify(finalOrder),
    jamPagiMulai,
    jamPagiSelesai,
    jamMalamMulai,
    jamMalamSelesai,
    ohMulai,
    ohSelesai,
    updates.status_verifikasi ? String(updates.status_verifikasi).slice(0, 80) : cur.status_verifikasi,
    updates.catatan !== undefined ? String(updates.catatan || '').slice(0, 500) : cur.catatan,
    nowIso,
    actorId
  );

  return getRosterConfig();
}

export function resolvePatternPleton(
  tanggalDinas: string,
  shiftDinas: ServerShiftDinas,
  cfg: Pick<ServerRosterConfig, 'mode' | 'anchor_date' | 'pleton_order'>
): string | null {
  if (cfg.mode === 'manual' || !cfg.anchor_date || cfg.pleton_order.length === 0) {
    return null;
  }
  const order = cfg.pleton_order;
  const n = order.length;
  const dayDiff = diffWibDays(tanggalDinas, cfg.anchor_date);

  if (cfg.mode === 'siklus_1p1m2l') {
    const idxRaw = shiftDinas === 'Dinas Pagi' ? dayDiff : dayDiff - 1;
    const idx = ((idxRaw % n) + n) % n;
    return order[idx] || null;
  }

  if (cfg.mode === 'siklus_2p2m4l') {
    const blockIdx = shiftDinas === 'Dinas Pagi' ? Math.floor(dayDiff / 2) : Math.floor((dayDiff - 2) / 2);
    const idx = ((blockIdx % n) + n) % n;
    return order[idx] || null;
  }

  return null;
}

export function upsertJadwalDinas(params: {
  tanggal_dinas: string;
  shift_dinas: ServerShiftDinas;
  pleton: string;
  sumber?: 'manual' | 'generator_usulan';
  catatan?: string | null;
  actorId: string;
}): ServerJadwalDinasRow {
  const db = getAuthDb();
  const cleanShift: ServerShiftDinas = params.shift_dinas === 'Dinas Malam' ? 'Dinas Malam' : 'Dinas Pagi';
  const shiftKey = cleanShift === 'Dinas Pagi' ? 'pagi' : 'malam';
  const id = `${params.tanggal_dinas}_${shiftKey}`;
  const nowIso = new Date().toISOString();
  const sumber = params.sumber === 'generator_usulan' ? 'generator_usulan' : 'manual';

  db.prepare(`
    INSERT INTO jadwal_dinas (
      id, tanggal_dinas, shift_dinas, pleton, status, sumber, catatan,
      created_by, updated_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'terjadwal', ?, ?, ?, ?, ?, ?)
    ON CONFLICT(tanggal_dinas, shift_dinas) DO UPDATE SET
      pleton = excluded.pleton,
      status = 'terjadwal',
      sumber = excluded.sumber,
      catatan = excluded.catatan,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at
  `).run(
    id,
    params.tanggal_dinas,
    cleanShift,
    params.pleton,
    sumber,
    params.catatan || null,
    params.actorId,
    params.actorId,
    nowIso,
    nowIso
  );

  return db.prepare(`SELECT * FROM jadwal_dinas WHERE id = ?`).get(id) as unknown as ServerJadwalDinasRow;
}

export function deleteJadwalDinasById(id: string): ServerJadwalDinasRow | null {
  const db = getAuthDb();
  const row = db.prepare(`SELECT * FROM jadwal_dinas WHERE id = ?`).get(id) as unknown as ServerJadwalDinasRow | undefined;
  if (!row) return null;
  db.prepare(`DELETE FROM jadwal_dinas WHERE id = ?`).run(id);
  return row;
}

export function generateMonthlyScheduleFromPattern(params: {
  month: string; // YYYY-MM
  mode: ServerRosterMode;
  anchorDate: string;
  pletonOrder: string[];
  overwrite: boolean;
  actorId: string;
}): { created: number; updated: number; skipped: number; totalSlots: number } {
  const [y, m] = params.month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const db = getAuthDb();

  let created = 0;
  let updated = 0;
  let skipped = 0;
  const shifts: ServerShiftDinas[] = ['Dinas Pagi', 'Dinas Malam'];

  for (let d = 1; d <= daysInMonth; d++) {
    const tanggal = `${params.month}-${String(d).padStart(2, '0')}`;
    for (const shift of shifts) {
      const pleton = resolvePatternPleton(tanggal, shift, {
        mode: params.mode,
        anchor_date: params.anchorDate,
        pleton_order: params.pletonOrder,
      });
      if (!pleton) continue;

      const existing = db
        .prepare(`SELECT id FROM jadwal_dinas WHERE tanggal_dinas = ? AND shift_dinas = ?`)
        .get(tanggal, shift) as { id: string } | undefined;

      if (existing && !params.overwrite) {
        skipped++;
        continue;
      }

      upsertJadwalDinas({
        tanggal_dinas: tanggal,
        shift_dinas: shift,
        pleton,
        sumber: 'generator_usulan',
        catatan: `Dibuat dari pola usulan (${params.mode})`,
        actorId: params.actorId,
      });
      if (existing) updated++;
      else created++;
    }
  }

  return { created, updated, skipped, totalSlots: daysInMonth * 2 };
}

export function queryJadwalDinasRange(fromDate: string, toDate: string): {
  entries: ServerJadwalDinasRow[];
  penugasan: Array<ServerPenugasanHarianRow & { nama: string; pleton_asal: string; jabatan: string; peran: ServerUserRole[] }>;
} {
  const db = getAuthDb();
  const entries = db
    .prepare(
      `SELECT * FROM jadwal_dinas WHERE tanggal_dinas >= ? AND tanggal_dinas <= ? ORDER BY tanggal_dinas ASC, shift_dinas ASC`
    )
    .all(fromDate, toDate) as unknown as ServerJadwalDinasRow[];

  const rawPenugasan = db
    .prepare(`
      SELECT ph.*, u.nama AS u_nama, u.pleton AS u_pleton, u.jabatan AS u_jabatan, u.peran_json AS u_peran_json
      FROM penugasan_harian ph
      JOIN users u ON u.id = ph.user_id
      WHERE ph.tanggal_dinas >= ? AND ph.tanggal_dinas <= ?
      ORDER BY ph.tanggal_dinas ASC, ph.shift_dinas ASC, u.nama ASC
    `)
    .all(fromDate, toDate) as any[];

  const penugasan = rawPenugasan.map((r) => ({
    id: String(r.id),
    tanggal_dinas: String(r.tanggal_dinas),
    shift_dinas: String(r.shift_dinas) as ServerShiftDinas | 'Office Hour',
    user_id: String(r.user_id),
    pleton_tugas: String(r.pleton_tugas),
    tipe_penugasan: (VALID_TIPE_PENUGASAN.includes(r.tipe_penugasan)
      ? r.tipe_penugasan
      : 'DINAMIS_TUGAS') as ServerTipePenugasanHarian,
    catatan: r.catatan ? String(r.catatan) : null,
    created_by: r.created_by ? String(r.created_by) : null,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
    nama: String(r.u_nama || ''),
    pleton_asal: String(r.u_pleton || ''),
    jabatan: String(r.u_jabatan || ''),
    peran: normalizeRoles((() => { try { return JSON.parse(r.u_peran_json || '[]'); } catch { return []; } })()),
  }));

  return { entries, penugasan };
}

export function upsertPenugasanHarian(params: {
  tanggal_dinas: string;
  shift_dinas: ServerShiftDinas | 'Office Hour';
  user_id: string;
  pleton_tugas: string;
  tipe_penugasan: ServerTipePenugasanHarian;
  catatan?: string | null;
  actorId: string;
}): ServerPenugasanHarianRow {
  const db = getAuthDb();
  const id = `ph-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO penugasan_harian (
      id, tanggal_dinas, shift_dinas, user_id, pleton_tugas, tipe_penugasan,
      catatan, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(tanggal_dinas, shift_dinas, user_id) DO UPDATE SET
      pleton_tugas = excluded.pleton_tugas,
      tipe_penugasan = excluded.tipe_penugasan,
      catatan = excluded.catatan,
      updated_at = excluded.updated_at
  `).run(
    id,
    params.tanggal_dinas,
    params.shift_dinas,
    params.user_id,
    params.pleton_tugas,
    params.tipe_penugasan,
    params.catatan || null,
    params.actorId,
    nowIso,
    nowIso
  );

  return db
    .prepare(
      `SELECT * FROM penugasan_harian WHERE tanggal_dinas = ? AND shift_dinas = ? AND user_id = ?`
    )
    .get(params.tanggal_dinas, params.shift_dinas, params.user_id) as unknown as ServerPenugasanHarianRow;
}

export function deletePenugasanHarianById(id: string): ServerPenugasanHarianRow | null {
  const db = getAuthDb();
  const row = db.prepare(`SELECT * FROM penugasan_harian WHERE id = ?`).get(id) as unknown as
    | ServerPenugasanHarianRow
    | undefined;
  if (!row) return null;
  db.prepare(`DELETE FROM penugasan_harian WHERE id = ?`).run(id);
  return row;
}

export function computeDinasAktif(
  currentUser: AuthUserRow,
  nowDate: Date = new Date()
) {
  const cfg = getRosterConfig();
  const wib = getWibPartsFull(nowDate);
  const mins = wib.hour * 60 + wib.minute;

  const pagiStart = parseHhMmToMinutes(cfg.jam_pagi_mulai, 8 * 60);
  const pagiEnd = parseHhMmToMinutes(cfg.jam_pagi_selesai, 20 * 60);
  const ohStart = parseHhMmToMinutes(cfg.office_hour_mulai, 8 * 60);
  const ohEnd = parseHhMmToMinutes(cfg.office_hour_selesai, 17 * 60);

  let shiftAktif: ServerShiftDinas = 'Dinas Pagi';
  let tanggalDinas = wib.dateWib;
  let lintasTengahMalam = false;

  if (mins >= pagiStart && mins < pagiEnd) {
    shiftAktif = 'Dinas Pagi';
    tanggalDinas = wib.dateWib;
  } else if (mins >= pagiEnd) {
    shiftAktif = 'Dinas Malam';
    tanggalDinas = wib.dateWib;
  } else {
    // 00:00 .. 07:59 WIB belongs to Dinas Malam that started yesterday
    shiftAktif = 'Dinas Malam';
    tanggalDinas = shiftWibDateDays(wib.dateWib, -1);
    lintasTengahMalam = true;
  }

  const shiftWindowLabel =
    shiftAktif === 'Dinas Pagi'
      ? `${cfg.jam_pagi_mulai}–${cfg.jam_pagi_selesai} WIB`
      : `${cfg.jam_malam_mulai}–${cfg.jam_malam_selesai} WIB`;

  const db = getAuthDb();
  const scheduled = db
    .prepare(
      `SELECT * FROM jadwal_dinas WHERE tanggal_dinas = ? AND shift_dinas = ? AND status != 'dibatalkan'`
    )
    .get(tanggalDinas, shiftAktif) as unknown as ServerJadwalDinasRow | undefined;

  let pletonBertugas: string | null = null;
  let statusJadwal: 'terjadwal' | 'pola_usulan' | 'belum_diisi' = 'belum_diisi';
  let catatanJadwal: string | null = null;

  if (scheduled && scheduled.pleton) {
    pletonBertugas = scheduled.pleton;
    statusJadwal = scheduled.sumber === 'generator_usulan' ? 'pola_usulan' : 'terjadwal';
    catatanJadwal = scheduled.catatan || null;
  } else if (cfg.auto_resolve && cfg.anchor_date && cfg.mode !== 'manual') {
    const computed = resolvePatternPleton(tanggalDinas, shiftAktif, cfg);
    if (computed) {
      pletonBertugas = computed;
      statusJadwal = 'pola_usulan';
      catatanJadwal = `Diturunkan otomatis dari pola ${cfg.mode} (USULAN)`;
    }
  }

  const allActiveUsers = listAllUsers().filter((u) => u.status !== 'nonaktif');
  const overrides = db
    .prepare(`SELECT * FROM penugasan_harian WHERE tanggal_dinas = ? AND shift_dinas = ?`)
    .all(tanggalDinas, shiftAktif) as unknown as ServerPenugasanHarianRow[];

  const overrideByUser = new Map<string, ServerPenugasanHarianRow>();
  for (const ov of overrides) {
    overrideByUser.set(ov.user_id, ov);
  }

  const personelBertugas: Array<{
    id: string;
    nama: string;
    jabatan: string;
    pleton: string;
    peran: ServerUserRole[];
    jenis_penugasan: JenisPenugasan;
    nip_laporan: string | null;
    sumber_penugasan: 'pleton_tetap' | ServerTipePenugasanHarian;
    catatan: string | null;
  }> = [];

  const personelIzinLepas: typeof personelBertugas = [];
  const personelDinamisSiaga: typeof personelBertugas = [];
  const personelOfficeHour: typeof personelBertugas = [];

  const addedToBertugas = new Set<string>();

  for (const u of allActiveUsers) {
    const ov = overrideByUser.get(u.id);
    if (ov) {
      if (ov.tipe_penugasan === 'IZIN_LEPAS') {
        personelIzinLepas.push({
          id: u.id,
          nama: u.nama,
          jabatan: u.jabatan,
          pleton: u.pleton,
          peran: u.peran,
          jenis_penugasan: u.jenis_penugasan,
          nip_laporan: u.nip_laporan,
          sumber_penugasan: 'IZIN_LEPAS',
          catatan: ov.catatan || null,
        });
        continue;
      }

      personelBertugas.push({
        id: u.id,
        nama: u.nama,
        jabatan: u.jabatan,
        pleton: ov.pleton_tugas || u.pleton,
        peran: u.peran,
        jenis_penugasan: u.jenis_penugasan,
        nip_laporan: u.nip_laporan,
        sumber_penugasan: ov.tipe_penugasan,
        catatan: ov.catatan || null,
      });
      addedToBertugas.add(u.id);
      continue;
    }

    if (pletonBertugas && u.pleton === pletonBertugas && u.jenis_penugasan === 'Tetap') {
      personelBertugas.push({
        id: u.id,
        nama: u.nama,
        jabatan: u.jabatan,
        pleton: u.pleton,
        peran: u.peran,
        jenis_penugasan: u.jenis_penugasan,
        nip_laporan: u.nip_laporan,
        sumber_penugasan: 'pleton_tetap',
        catatan: null,
      });
      addedToBertugas.add(u.id);
    }
  }

  for (const u of allActiveUsers) {
    if (u.jenis_penugasan === 'Dinamis' && !addedToBertugas.has(u.id)) {
      personelDinamisSiaga.push({
        id: u.id,
        nama: u.nama,
        jabatan: u.jabatan,
        pleton: u.pleton,
        peran: u.peran,
        jenis_penugasan: u.jenis_penugasan,
        nip_laporan: u.nip_laporan,
        sumber_penugasan: 'DINAMIS_TUGAS',
        catatan: 'Penugasan Dinamis (lintas pleton/fleksibel)',
      });
    }
    if (u.pleton === 'Office Hour') {
      personelOfficeHour.push({
        id: u.id,
        nama: u.nama,
        jabatan: u.jabatan,
        pleton: u.pleton,
        peran: u.peran,
        jenis_penugasan: u.jenis_penugasan,
        nip_laporan: u.nip_laporan,
        sumber_penugasan: 'pleton_tetap',
        catatan: null,
      });
    }
  }

  const officeHourAktif = wib.dayOfWeek >= 1 && wib.dayOfWeek <= 5 && mins >= ohStart && mins < ohEnd;

  // Determine currently logged-in user's duty status
  const myOverride = overrideByUser.get(currentUser.id);
  let currentUserDuty: {
    userId: string;
    nama: string;
    pletonAsal: string;
    jenisPenugasan: JenisPenugasan;
    sedangBerdinas: boolean;
    kodeStatus:
      | 'BERDINAS_AKTIF'
      | 'BERDINAS_DINAMIS'
      | 'PERSONEL_DINAMIS_SIAGA'
      | 'OFFICE_HOUR'
      | 'IZIN_LEPAS'
      | 'DI_LUAR_JADWAL_PLETON'
      | 'BELUM_DIJADWALKAN';
    labelStatus: string;
  };

  if (myOverride?.tipe_penugasan === 'IZIN_LEPAS') {
    currentUserDuty = {
      userId: currentUser.id,
      nama: currentUser.nama,
      pletonAsal: currentUser.pleton,
      jenisPenugasan: currentUser.jenis_penugasan,
      sedangBerdinas: false,
      kodeStatus: 'IZIN_LEPAS',
      labelStatus: 'Izin / Lepas Jaga pada shift ini',
    };
  } else if (myOverride) {
    currentUserDuty = {
      userId: currentUser.id,
      nama: currentUser.nama,
      pletonAsal: currentUser.pleton,
      jenisPenugasan: currentUser.jenis_penugasan,
      sedangBerdinas: true,
      kodeStatus: 'BERDINAS_DINAMIS',
      labelStatus: `Berdinas (${myOverride.tipe_penugasan.replace('_', ' ')} · ${myOverride.pleton_tugas})`,
    };
  } else if (currentUser.jenis_penugasan === 'Dinamis') {
    currentUserDuty = {
      userId: currentUser.id,
      nama: currentUser.nama,
      pletonAsal: currentUser.pleton,
      jenisPenugasan: currentUser.jenis_penugasan,
      sedangBerdinas: true,
      kodeStatus: 'PERSONEL_DINAMIS_SIAGA',
      labelStatus: 'Personel Dinamis (Aktif Lintas Pleton)',
    };
  } else if (pletonBertugas && currentUser.pleton === pletonBertugas) {
    currentUserDuty = {
      userId: currentUser.id,
      nama: currentUser.nama,
      pletonAsal: currentUser.pleton,
      jenisPenugasan: currentUser.jenis_penugasan,
      sedangBerdinas: true,
      kodeStatus: 'BERDINAS_AKTIF',
      labelStatus: `Berdinas Aktif (${pletonBertugas} · ${shiftAktif})`,
    };
  } else if (currentUser.pleton === 'Office Hour') {
    currentUserDuty = {
      userId: currentUser.id,
      nama: currentUser.nama,
      pletonAsal: currentUser.pleton,
      jenisPenugasan: currentUser.jenis_penugasan,
      sedangBerdinas: officeHourAktif,
      kodeStatus: 'OFFICE_HOUR',
      labelStatus: officeHourAktif
        ? `Office Hour Aktif (${cfg.office_hour_mulai}–${cfg.office_hour_selesai} WIB)`
        : `Office Hour (Di luar jam kerja ${cfg.office_hour_mulai}–${cfg.office_hour_selesai} WIB)`,
    };
  } else if (!pletonBertugas) {
    currentUserDuty = {
      userId: currentUser.id,
      nama: currentUser.nama,
      pletonAsal: currentUser.pleton,
      jenisPenugasan: currentUser.jenis_penugasan,
      sedangBerdinas: false,
      kodeStatus: 'BELUM_DIJADWALKAN',
      labelStatus: 'Jadwal pleton shift ini belum diisi [VERIFIKASI]',
    };
  } else {
    currentUserDuty = {
      userId: currentUser.id,
      nama: currentUser.nama,
      pletonAsal: currentUser.pleton,
      jenisPenugasan: currentUser.jenis_penugasan,
      sedangBerdinas: false,
      kodeStatus: 'DI_LUAR_JADWAL_PLETON',
      labelStatus: `Sedang Lepas Jaga (Bertugas: ${pletonBertugas})`,
    };
  }

  return {
    serverEpochMs: nowDate.getTime(),
    serverIso: nowDate.toISOString(),
    timezone: 'Asia/Jakarta' as const,
    dateWib: wib.dateWib,
    timeWib: wib.timeWib,
    timeFullWib: wib.timeFullWib,
    fullWibLabel: wib.fullWibLabel,
    shiftAktif,
    shiftWindowLabel,
    tanggalDinas,
    lintasTengahMalam,
    pletonBertugas,
    statusJadwal,
    catatanJadwal,
    officeHourAktif,
    personelBertugas,
    personelIzinLepas,
    personelDinamisSiaga,
    personelOfficeHour,
    currentUserDuty,
    rosterConfig: cfg,
  };
}


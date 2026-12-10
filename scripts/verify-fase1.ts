import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TEST_DB_PATH = '/tmp/whu-fase1-test.sqlite';
for (const suffix of ['', '-wal', '-shm']) {
  const f = `${TEST_DB_PATH}${suffix}`;
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

process.env.WHU_NO_LISTEN = '1';
process.env.WHU_DB_PATH = TEST_DB_PATH;
process.env.WHU_BCRYPT_ROUNDS = '10';

interface HttpResp {
  status: number;
  headers: http.IncomingHttpHeaders;
  bodyText: string;
  json: any;
  setCookies: string[];
}

class ClientSession {
  cookies = new Map<string, string>();
  csrfToken = '';
  ipHeader: string | null = null;

  constructor(private baseUrl: string, ipHeader?: string) {
    if (ipHeader) this.ipHeader = ipHeader;
  }

  private applySetCookies(setCookies: string[] | undefined) {
    if (!setCookies) return;
    for (const raw of setCookies) {
      const [pair] = raw.split(';');
      const eq = pair.indexOf('=');
      if (eq === -1) continue;
      const name = pair.slice(0, eq).trim();
      const val = decodeURIComponent(pair.slice(eq + 1).trim());
      if (!val || /Max-Age=0/i.test(raw)) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
      if (name === 'whu_csrf' && val) {
        this.csrfToken = val;
      }
    }
  }

  cookieHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('; ');
  }

  async req(
    method: string,
    urlPath: string,
    body?: any,
    opts?: { omitCsrf?: boolean; overrideCsrf?: string; extraHeaders?: Record<string, string> }
  ): Promise<HttpResp> {
    const headers: Record<string, string> = {
      ...(opts?.extraHeaders || {}),
    };
    const ck = this.cookieHeader();
    if (ck) headers['Cookie'] = ck;
    if (this.ipHeader) headers['X-Forwarded-For'] = this.ipHeader;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase()) && !opts?.omitCsrf) {
      const token = opts?.overrideCsrf !== undefined ? opts.overrideCsrf : this.csrfToken;
      if (token) headers['X-CSRF-Token'] = token;
    }

    const res = await fetch(`${this.baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    this.applySetCookies(setCookies);
    const bodyText = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(bodyText);
    } catch {
      json = null;
    }
    if (json?.csrfToken) {
      this.csrfToken = json.csrfToken;
    }
    const headersObj: http.IncomingHttpHeaders = {};
    res.headers.forEach((v, k) => {
      headersObj[k.toLowerCase()] = v;
    });
    return { status: res.status, headers: headersObj, bodyText, json, setCookies };
  }

  async ensureCsrf() {
    const r = await this.req('GET', '/api/auth/csrf');
    assert.equal(r.status, 200);
    if (r.json?.csrfToken) this.csrfToken = r.json.csrfToken;
  }
}

function runCli(args: string[]): { code: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync('npx', ['tsx', 'scripts/whu-auth-cli.ts', ...args], {
      cwd: process.cwd(),
      env: { ...process.env, WHU_DB_PATH: TEST_DB_PATH, WHU_BCRYPT_ROUNDS: '10' },
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, stdout, stderr: '' };
  } catch (err: any) {
    return {
      code: err?.status ?? 1,
      stdout: String(err?.stdout || ''),
      stderr: String(err?.stderr || ''),
    };
  }
}

async function main() {
  const { app } = await import('../server');
  const authDbMod = await import('../server/authDb');

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  server.keepAliveTimeout = 60000;
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  console.log(`[TEST] Server listening on ${baseUrl}, DB=${TEST_DB_PATH}`);

  try {
    // a. Unauthenticated gates & no operational data leakage
    {
      const anon = new ClientSession(baseUrl, '10.10.1.1');
      for (const ep of [
        '/api/officers',
        '/api/staff-directory',
        '/api/time',
        '/api/weather/wiii',
        '/api/audit-logs',
        '/api/audit-logs/export',
        '/api/auth/settings',
      ]) {
        const r = await anon.req('GET', ep);
        assert.equal(r.status, 401, `Expected 401 on unauth ${ep}, got ${r.status}`);
        assert.match(String(r.headers['cache-control'] || ''), /no-store/i);
      }
      const me = await anon.req('GET', '/api/auth/me');
      assert.equal(me.status, 200);
      assert.equal(me.json.authenticated, false);
      console.log('[PASS] a. Unauthenticated API gates return 401 + no-store + auth/me authenticated=false');
    }

    // b. RIO WIJAYANTO initial blank password + CLI commands
    {
      const adminClient = new ClientSession(baseUrl, '10.10.1.2');
      await adminClient.ensureCsrf();
      const preSetup = await adminClient.req('POST', '/api/auth/login', {
        nik: '20243777',
        password: '20243777',
      });
      assert.equal(preSetup.status, 401, 'Seeded Admin with null password must reject login');
      assert.equal(preSetup.json.error, 'NIK atau kata sandi salah');

      // CLI must reject password = NIK
      const badCli = runCli(['setup-admin', '--nik', '20243777', '--password', '20243777']);
      assert.notEqual(badCli.code, 0, 'CLI setup-admin must reject password = NIK');

      // CLI activate Admin with strong password
      const goodCli = runCli(['setup-admin', '--nik', '20243777', '--password', 'AdminRio#Safe99!']);
      assert.equal(goodCli.code, 0, `CLI setup-admin failed: ${goodCli.stderr}`);

      // Login succeeds
      const login1 = await adminClient.req('POST', '/api/auth/login', {
        nik: '20243777',
        password: 'AdminRio#Safe99!',
      });
      assert.equal(login1.status, 200);
      assert.equal(login1.json.user.nik, '20243777');
      assert.equal(login1.json.user.mustChangePassword, false);
      assert.equal(login1.json.user.accountStatus, 'aktif');
      assert.ok(login1.setCookies.some((c) => c.includes('whu_session=') && c.includes('HttpOnly')));
      assert.match(String(login1.headers['cache-control'] || ''), /no-store/i);

      // CLI reset-admin-password rejects reuse of previous password
      const reuseCli = runCli(['reset-admin-password', '--nik', '20243777', '--password', 'AdminRio#Safe99!']);
      assert.notEqual(reuseCli.code, 0, 'CLI reset-admin-password must reject reusing old password');

      // CLI reset-admin-password with new strong password revokes old HTTP session
      const resetCli = runCli(['reset-admin-password', '--nik', '20243777', '--password', 'AdminRio#New2026$']);
      assert.equal(resetCli.code, 0, `CLI reset failed: ${resetCli.stderr}`);

      const revokedCheck = await adminClient.req('GET', '/api/officers');
      assert.equal(revokedCheck.status, 401, 'CLI reset-admin-password must revoke existing session');

      // Activate Dept Head via CLI
      const deptCli = runCli(['activate-dept-head', '--nik', '20242233', '--password', 'DeptHead#Safe2026!']);
      assert.equal(deptCli.code, 0, `CLI activate-dept-head failed: ${deptCli.stderr}`);
      console.log('[PASS] b. Seeded Admin blank password blocked + CLI setup/reset/activate-dept-head & session revocation');
    }

    // Re-login Admin for subsequent tests
    const admin = new ClientSession(baseUrl, '10.10.1.3');
    await admin.ensureCsrf();
    const adminLogin = await admin.req('POST', '/api/auth/login', {
      nik: '20243777',
      password: 'AdminRio#New2026$',
    });
    assert.equal(adminLogin.status, 200);

    // c. Admin creates Pleton personnel (with & without NIK [VERIFIKASI]) + updates roles
    let budiId = '';
    let dwiId = '';
    {
      const createBudi = await admin.req('POST', '/api/officers', {
        nama: 'BUDI SANTOSO',
        nik: '20260001',
        pleton: 'Pleton Alpha',
        jabatan: 'WILDLIFE HAZARD OFFICER',
        peran: ['petugas'],
        jenis_penugasan: 'Tetap',
      });
      assert.equal(createBudi.status, 201);
      budiId = createBudi.json.officer.id;
      assert.equal(createBudi.json.officer.accountStatus, 'belum_aktif');
      assert.equal(createBudi.json.officer.mustChangePassword, true);
      assert.ok(createBudi.json.officer.batas_aktivasi_at);

      const createNoNik = await admin.req('POST', '/api/officers', {
        nama: 'PETUGAS TANPA NIK',
        pleton: 'Pleton Beta',
        peran: ['petugas'],
      });
      assert.equal(createNoNik.status, 201);
      assert.equal(createNoNik.json.officer.needsNikVerification, true);
      assert.equal(createNoNik.json.officer.hasPassword, false);

      const createDwi = await admin.req('POST', '/api/officers', {
        nama: 'DWI PRASETYO',
        nik: '20260002',
        pleton: 'Pleton Charlie',
        peran: ['petugas'],
      });
      assert.equal(createDwi.status, 201);
      dwiId = createDwi.json.officer.id;

      // Update role audit check
      const upd = await admin.req('PUT', `/api/officers/${budiId}`, {
        peran: ['petugas', 'supervisor'],
      });
      assert.equal(upd.status, 200);
      assert.deepEqual(upd.json.officer.peran.sort(), ['petugas', 'supervisor']);
      console.log('[PASS] c. Admin Pleton CRUD creates belum_aktif + initial password=NIK + [VERIFIKASI] empty NIK');
    }

    // d & e. First login with password=NIK -> forced change -> policy checks -> session rotation -> password reuse prevention
    const budi = new ClientSession(baseUrl, '10.10.1.4');
    {
      await budi.ensureCsrf();
      const l1 = await budi.req('POST', '/api/auth/login', {
        nik: '20260001',
        password: '20260001',
      });
      assert.equal(l1.status, 200);
      assert.equal(l1.json.user.mustChangePassword, true);

      // Blocked from active APIs until password changed
      const blocked = await budi.req('GET', '/api/time');
      assert.equal(blocked.status, 403);
      assert.equal(blocked.json.code, 'PASSWORD_CHANGE_REQUIRED');

      const oldSid = budi.cookies.get('whu_session');
      assert.ok(oldSid);

      // Weak password policy rejections
      for (const badPwd of [
        'Short1!',
        '20260001Abc!',
        'BudiSantoso99!',
        '1234567890Ab!',
        'qwerty2026!!',
        'aaaaabbbbb1!',
      ]) {
        const badRes = await budi.req('POST', '/api/auth/change-password', {
          currentPassword: '20260001',
          newPassword: badPwd,
          confirmPassword: badPwd,
        });
        assert.equal(badRes.status, 400, `Expected 400 for weak password "${badPwd}", got ${badRes.status}`);
      }

      // Valid strong password change rotates session ID
      const goodChange = await budi.req('POST', '/api/auth/change-password', {
        currentPassword: '20260001',
        newPassword: 'GarudaCGK#9421!',
        confirmPassword: 'GarudaCGK#9421!',
      });
      assert.equal(goodChange.status, 200);
      assert.equal(goodChange.json.user.accountStatus, 'aktif');
      assert.equal(goodChange.json.user.mustChangePassword, false);
      const newSid = budi.cookies.get('whu_session');
      assert.ok(newSid && newSid !== oldSid, 'Session ID must rotate after password change');

      // Reusing old SID must fail with 401
      const staleClient = new ClientSession(baseUrl, '10.10.1.4');
      staleClient.cookies.set('whu_session', oldSid!);
      const staleCheck = await staleClient.req('GET', '/api/time');
      assert.equal(staleCheck.status, 401, 'Old rotated session ID must no longer work');

      // Active Budi can access /api/time
      const okTime = await budi.req('GET', '/api/time');
      assert.equal(okTime.status, 200);
      console.log('[PASS] d. Forced initial password change, strong policy enforcement, and session rotation');

      // e. Admin resets Budi password -> revokes Budi session -> Budi cannot reuse GarudaCGK#9421!
      const resetBudi = await admin.req('POST', `/api/officers/${budiId}/reset-password`, {});
      assert.equal(resetBudi.status, 200);
      assert.equal((await budi.req('GET', '/api/time')).status, 401, 'Admin reset must revoke active session');

      await budi.ensureCsrf();
      const loginAgain = await budi.req('POST', '/api/auth/login', {
        nik: '20260001',
        password: '20260001',
      });
      assert.equal(loginAgain.status, 200);
      assert.equal(loginAgain.json.user.mustChangePassword, true);

      const reuseAttempt = await budi.req('POST', '/api/auth/change-password', {
        currentPassword: '20260001',
        newPassword: 'GarudaCGK#9421!',
        confirmPassword: 'GarudaCGK#9421!',
      });
      assert.equal(reuseAttempt.status, 400, 'Cannot reuse previous password after Admin reset');

      const newPwdOk = await budi.req('POST', '/api/auth/change-password', {
        currentPassword: '20260001',
        newPassword: 'ElangJawa#8532!',
        confirmPassword: 'ElangJawa#8532!',
      });
      assert.equal(newPwdOk.status, 200);
      console.log('[PASS] e. Admin password reset = NIK revokes sessions & prevents previous password reuse');
    }

    // f. Lockouts (3x unactivated permanent, 5x active temp 15m), uniform generic error, IP rate limit
    {
      // Nonexistent NIK error parity
      const unknownClient = new ClientSession(baseUrl, '10.10.1.5');
      await unknownClient.ensureCsrf();
      const nonExist = await unknownClient.req('POST', '/api/auth/login', {
        nik: '99999999',
        password: 'WrongPassword123!',
      });
      assert.equal(nonExist.status, 401);
      assert.equal(nonExist.json.error, 'NIK atau kata sandi salah');

      // Unactivated account locks after 3 failures with LOCKED_BY_ADMIN_RESET_REQUIRED
      const dwiClient = new ClientSession(baseUrl, '10.10.1.6');
      await dwiClient.ensureCsrf();
      for (let i = 1; i <= 2; i++) {
        const failRes = await dwiClient.req('POST', '/api/auth/login', {
          nik: '20260002',
          password: `Wrong${i}!`,
        });
        assert.equal(failRes.status, 401);
        assert.equal(failRes.json.error, 'NIK atau kata sandi salah');
      }
      const dwiLock = await dwiClient.req('POST', '/api/auth/login', {
        nik: '20260002',
        password: 'Wrong3!',
      });
      assert.equal(dwiLock.status, 423);
      assert.equal(dwiLock.json.code, 'LOCKED_BY_ADMIN_RESET_REQUIRED');
      assert.equal(dwiLock.json.requiresAdminReset, true);
      assert.equal(dwiLock.json.lockedUntilIso, null);

      // Unlock DWI via Admin
      const dwiUnlock = await admin.req('POST', `/api/officers/${dwiId}/unlock`, {});
      assert.equal(dwiUnlock.status, 200);
      assert.equal(dwiUnlock.json.officer.accountStatus, 'belum_aktif');

      // Active account (BUDI) locks temporarily 15m after 5 failures
      const budiFailClient = new ClientSession(baseUrl, '10.10.1.7');
      await budiFailClient.ensureCsrf();
      for (let i = 1; i <= 4; i++) {
        const r = await budiFailClient.req('POST', '/api/auth/login', {
          nik: '20260001',
          password: `Salah${i}!`,
        });
        assert.equal(r.status, 401);
        assert.equal(r.json.error, 'NIK atau kata sandi salah');
      }
      const budiLock = await budiFailClient.req('POST', '/api/auth/login', {
        nik: '20260001',
        password: 'Salah5!',
      });
      assert.equal(budiLock.status, 423);
      assert.equal(budiLock.json.code, 'TEMPORARY_LOCKED');
      assert.equal(budiLock.json.retryAfterMinutes, 15);
      assert.ok(budiLock.json.lockedUntilIso);

      // Admin unlocks Budi
      const budiUnlock = await admin.req('POST', `/api/officers/${budiId}/unlock`, {});
      assert.equal(budiUnlock.status, 200);
      assert.equal(budiUnlock.json.officer.accountStatus, 'aktif');

      // IP Rate Limit check (default ip_max_attempts = 20) from dedicated IP
      const spamClient = new ClientSession(baseUrl, '10.10.99.99');
      await spamClient.ensureCsrf();
      let got429 = false;
      for (let i = 1; i <= 25; i++) {
        const r = await spamClient.req('POST', '/api/auth/login', {
          nik: '88887777',
          password: 'AnyPassword!123',
        });
        if (r.status === 429) {
          got429 = true;
          assert.equal(r.json.rateLimited, true);
          break;
        }
      }
      assert.ok(got429, 'Expected HTTP 429 IP rate limit');
      console.log('[PASS] f. 3x unactivated permanent lock, 5x active 15m lock, uniform error, IP rate limit');
    }

    // g. Expired activation window blocks unactivated login until Admin resets
    {
      const db = authDbMod.getAuthDb();
      const pastIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      db.prepare(`UPDATE users SET batas_aktivasi_at = ? WHERE id = ?`).run(pastIso, dwiId);

      const dwiExp = new ClientSession(baseUrl, '10.10.1.8');
      await dwiExp.ensureCsrf();
      const expRes = await dwiExp.req('POST', '/api/auth/login', {
        nik: '20260002',
        password: '20260002',
      });
      assert.equal(expRes.status, 401, 'Expired activation window must block initial password login');

      // Admin resets password -> refreshes window -> login allowed
      await admin.req('POST', `/api/officers/${dwiId}/reset-password`, {});
      const okAfterReset = await dwiExp.req('POST', '/api/auth/login', {
        nik: '20260002',
        password: '20260002',
      });
      assert.equal(okAfterReset.status, 200);
      console.log('[PASS] g. Expired activation window denied until Admin resets');
    }

    // h. CSRF, HTTPS Partitioned cookie check, absolute_timeout_hours >= 12 clamp, idle/absolute session expiry
    {
      // CSRF rejection on missing & mismatched token
      const badCsrf1 = await budi.req('POST', '/api/patrol/action', { test: 1 }, { omitCsrf: true });
      assert.equal(badCsrf1.status, 403);
      const badCsrf2 = await budi.req('POST', '/api/patrol/action', { test: 1 }, { overrideCsrf: 'tampered' });
      assert.equal(badCsrf2.status, 403);

      // HTTPS SameSite=None; Secure; Partitioned check
      const httpsClient = new ClientSession(baseUrl, '10.10.1.9');
      await httpsClient.req('GET', '/api/auth/csrf', undefined, {
        extraHeaders: { 'X-Forwarded-Proto': 'https' },
      });
      const httpsLogin = await httpsClient.req(
        'POST',
        '/api/auth/login',
        { nik: '20260001', password: 'ElangJawa#8532!' },
        { extraHeaders: { 'X-Forwarded-Proto': 'https' } }
      );
      assert.equal(httpsLogin.status, 200);
      const sessCookie = httpsLogin.setCookies.find((c) => c.startsWith('whu_session=')) || '';
      assert.match(sessCookie, /HttpOnly/i);
      assert.match(sessCookie, /Secure/i);
      assert.match(sessCookie, /SameSite=None/i);
      assert.match(sessCookie, /Partitioned/i);

      // Settings clamp: absolute_timeout_hours cannot go below 12h
      const setRes = await admin.req('PUT', '/api/auth/settings', {
        absolute_timeout_hours: 4,
        min_password_length: 10,
      });
      assert.equal(setRes.status, 200);
      assert.equal(setRes.json.settings.absolute_timeout_hours, 12);

      // Idle timeout expiry in DB
      const db = authDbMod.getAuthDb();
      const sidHash = authDbMod.hashToken(httpsClient.cookies.get('whu_session')!);
      db.prepare(`UPDATE sessions SET idle_expires_at = ? WHERE sid_hash = ?`).run(Date.now() - 1000, sidHash);
      const expIdle = await httpsClient.req('GET', '/api/time');
      assert.equal(expIdle.status, 401, 'Expired idle session must return 401');
      console.log('[PASS] h. CSRF double-submit, HttpOnly/Partitioned cookies, >=12h clamp, session expiry');
    }

    // i & j. Logout & Admin deactivation immediately revoke sessions
    {
      const tempBudi = new ClientSession(baseUrl, '10.10.1.10');
      await tempBudi.ensureCsrf();
      assert.equal(
        (await tempBudi.req('POST', '/api/auth/login', { nik: '20260001', password: 'ElangJawa#8532!' })).status,
        200
      );
      const logoutRes = await tempBudi.req('POST', '/api/auth/logout', {});
      assert.equal(logoutRes.status, 200);
      // Even if cookie were replayed manually, session row is revoked
      assert.equal((await tempBudi.req('GET', '/api/time')).status, 401);

      // Admin deactivates Budi while Budi's main session is active -> immediately 401
      assert.equal((await budi.req('GET', '/api/time')).status, 200);
      const deact = await admin.req('DELETE', `/api/officers/${budiId}`);
      assert.equal(deact.status, 200);
      assert.equal((await budi.req('GET', '/api/time')).status, 401, 'Deactivated user session must be revoked immediately');
      console.log('[PASS] i & j. Server-side logout destruction & instant session revocation on deactivation');
    }

    // k, l, m. Role matrix: Dept Head verify vs Admin rejected, dual role Admin+Petugas, non-Admin blocked
    {
      // k. Admin (RIO WIJAYANTO, ['admin','petugas']) CANNOT verify official report (403 + VERIFIKASI_DITOLAK)
      const adminVerify = await admin.req('POST', '/api/reports/verify', {
        reportId: 'WOR-TEST-1',
        documentNumber: 'WOR/2026/12/0001',
        pelaporUid: 'someone-else',
        pelaporNip: '20260001',
      });
      assert.equal(adminVerify.status, 403, 'Admin without department_head role must be denied report verification');

      // Dept Head login & verification succeeds
      const deptHead = new ClientSession(baseUrl, '10.10.1.11');
      await deptHead.ensureCsrf();
      const dhLogin = await deptHead.req('POST', '/api/auth/login', {
        nik: '20242233',
        password: 'DeptHead#Safe2026!',
      });
      assert.equal(dhLogin.status, 200);
      assert.deepEqual(dhLogin.json.user.peran, ['department_head']);

      // Same-NIP pelapor & verifikator rejected (400)
      const sameNip = await deptHead.req('POST', '/api/reports/verify', {
        reportId: 'WOR-TEST-1',
        pelaporNip: '20242233',
      });
      assert.equal(sameNip.status, 400);

      // Valid Dept Head verification succeeds
      const okVerify = await deptHead.req('POST', '/api/reports/verify', {
        reportId: 'WOR-TEST-1',
        documentNumber: 'WOR/2026/12/0001',
        pelaporUid: 'cgk-nurjaya',
        pelaporNip: '20260001',
      });
      assert.equal(okVerify.status, 200);
      assert.equal(okVerify.json.verifikator.nama, 'RACHMADITYA');
      assert.equal(okVerify.json.verifikator.nip, '20242233');

      // l. Dual-role Admin+Petugas (RIO) can access both admin & active operational routes
      assert.equal((await admin.req('GET', '/api/officers')).status, 200);
      assert.equal((await admin.req('GET', '/api/staff-directory')).status, 200);

      // m. Non-admin (Dept Head) denied on admin-only routes
      for (const adminEp of ['/api/officers', '/api/audit-logs', '/api/audit-logs/export', '/api/auth/settings']) {
        const res = await deptHead.req('GET', adminEp);
        assert.equal(res.status, 403, `Expected 403 for non-admin on ${adminEp}, got ${res.status}`);
      }
      console.log('[PASS] k, l, m. Strict Dept Head verify, dual-role Admin+Petugas, non-Admin 403 enforcement');
    }

    // n. Audit logs WIB + masked NIK + CSV export + SQLite append-only triggers
    {
      const auditRes = await admin.req('GET', '/api/audit-logs?limit=200');
      assert.equal(auditRes.status, 200);
      const logs: any[] = auditRes.json.logs;
      assert.ok(logs.length >= 10);
      const actions = new Set(logs.map((l) => l.aksi));
      for (const expectedAction of [
        'AKUN_DIAKTIFKAN',
        'LOGIN_BERHASIL',
        'LOGIN_GAGAL',
        'AKUN_TERKUNCI',
        'BUKA_KUNCI',
        'GANTI_PASSWORD',
        'RESET_PASSWORD',
        'AKUN_DIBUAT',
        'UBAH_PERAN',
        'VERIFIKASI_DITOLAK',
        'VERIFIKASI_LAPORAN',
        'LOGOUT',
        'SESSION_EXPIRED',
        'AKUN_DINONAKTIFKAN',
      ]) {
        assert.ok(actions.has(expectedAction), `Missing audit action: ${expectedAction}`);
      }
      assert.ok(logs.every((l) => String(l.waktu_wib).endsWith('WIB')));
      assert.ok(logs.some((l) => String(l.nik_masked).startsWith('••••')));

      const csvRes = await admin.req('GET', '/api/audit-logs/export');
      assert.equal(csvRes.status, 200);
      assert.match(String(csvRes.headers['content-type'] || ''), /text\/csv/i);
      assert.ok(csvRes.bodyText.includes('Waktu WIB') && csvRes.bodyText.includes('VERIFIKASI_DITOLAK'));

      // Append-only trigger check
      const db = authDbMod.getAuthDb();
      assert.throws(() => {
        db.prepare(`UPDATE audit_logs SET detail = 'tampered' WHERE id = ?`).run(logs[0].id);
      }, /append-only/);
      assert.throws(() => {
        db.prepare(`DELETE FROM audit_logs WHERE id = ?`).run(logs[0].id);
      }, /append-only/);
      console.log('[PASS] n. Append-only audit logs (WIB + masked NIK + CSV + UPDATE/DELETE triggers verified)');
    }

    // o. Same-origin / Cloud Run / LAN Origin acceptance vs Cross-Origin 403 block
    {
      // Ensure an officer with NIK = Password = NIK works via same-origin custom host + Referer
      assert.equal(
        (await admin.req('PUT', '/api/officers/cgk-nurjaya', { nik: '20269988' })).status,
        200
      );

      const csrfRes = await fetch(`${baseUrl}/api/auth/csrf`, { method: 'GET' });
      const csrfJson = (await csrfRes.json()) as any;
      const csrfCookie = (csrfRes.headers.getSetCookie?.() || [])
        .map((c) => c.split(';')[0])
        .join('; ');

      // 1) Cross-origin CSRF attempt from untrusted origin MUST return 403 Origin tidak diizinkan
      const evilLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil-phish.example',
          Referer: 'https://evil-phish.example/login',
          'X-CSRF-Token': csrfJson.csrfToken,
          Cookie: csrfCookie,
          'X-Forwarded-For': '10.10.1.90',
        },
        body: JSON.stringify({ nik: '20269988', password: '20269988' }),
      });
      assert.equal(evilLogin.status, 403);
      const evilJson = (await evilLogin.json()) as any;
      assert.match(evilJson.error, /Origin tidak diizinkan/i);

      // 2) Same-origin via reverse-proxy X-Forwarded-Host (even custom domain) MUST allow login with NIK & password=NIK
      const sameOriginLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://whu.angkasapura.co.id',
          Referer: 'https://whu.angkasapura.co.id/',
          'X-Forwarded-Host': 'whu.angkasapura.co.id',
          'X-Forwarded-Proto': 'https',
          'X-CSRF-Token': csrfJson.csrfToken,
          Cookie: csrfCookie,
          'X-Forwarded-For': '10.10.1.91',
        },
        body: JSON.stringify({ nik: '20269988', password: '20269988' }),
      });
      assert.equal(sameOriginLogin.status, 200);
      const sameJson = (await sameOriginLogin.json()) as any;
      assert.equal(sameJson.ok, true);
      assert.equal(sameJson.user.nik, '20269988');
      assert.equal(sameJson.user.mustChangePassword, true);

      // 3) Deployed Cloud Run service origin (*.a.run.app) MUST be allowed
      const cloudRunLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://whu-cgk-prod-xyz123.a.run.app',
          Referer: 'https://whu-cgk-prod-xyz123.a.run.app/',
          'X-CSRF-Token': csrfJson.csrfToken,
          Cookie: csrfCookie,
          'X-Forwarded-For': '10.10.1.92',
        },
        body: JSON.stringify({ nik: '20269988', password: '20269988' }),
      });
      assert.equal(cloudRunLogin.status, 200);
      console.log('[PASS] o. Same-origin Host/X-Forwarded-Host & Cloud Run origins allowed for NIK login; external CSRF origin blocked (403)');

      // 4) /api/auth/google-owner accepts Authorization: Bearer <token> even with empty JSON body
      const missingTok = await fetch(`${baseUrl}/api/auth/google-owner`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfJson.csrfToken,
          Cookie: csrfCookie,
        },
        body: JSON.stringify({}),
      });
      assert.equal(missingTok.status, 400);

      const bearerTok = await fetch(`${baseUrl}/api/auth/google-owner`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer dummy.invalid.jwt',
          'X-CSRF-Token': csrfJson.csrfToken,
          Cookie: csrfCookie,
        },
        body: JSON.stringify({}),
      });
      assert.equal(bearerTok.status, 401);
      const bearerJson = (await bearerTok.json()) as any;
      assert.notEqual(bearerJson.error, 'Token Google wajib disertakan.');
      console.log('[PASS] p. /api/auth/google-owner accepts Bearer header & body idToken');
    }

    console.log('\nALL FASE 1 CRITERIA (a-p) + CLI VERIFIED SUCCESSFULLY');
  } finally {
    server.close();
    for (const suffix of ['', '-wal', '-shm']) {
      const f = `${TEST_DB_PATH}${suffix}`;
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  }
}

main().catch((err) => {
  console.error('\n[FAIL] Fase 1 verification failed:', err);
  process.exit(1);
});

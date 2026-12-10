import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';

const TEST_DB_PATH = '/tmp/whu-fase2-test.sqlite';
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
    opts?: { omitCsrf?: boolean; overrideCsrf?: string }
  ): Promise<HttpResp> {
    const headers: Record<string, string> = {};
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
  console.log(`[TEST] Fase 2 server listening on ${baseUrl}, DB=${TEST_DB_PATH}`);

  try {
    // a. Unauthenticated gates on all Fase 2 endpoints
    {
      const anon = new ClientSession(baseUrl, '10.20.1.1');
      for (const [method, ep] of [
        ['GET', '/api/pletons'],
        ['GET', '/api/dinas/aktif'],
        ['GET', '/api/roster/config'],
        ['GET', '/api/jadwal-dinas?month=2026-12'],
        ['PUT', '/api/roster/config'],
        ['PUT', '/api/jadwal-dinas'],
        ['DELETE', '/api/jadwal-dinas/test'],
        ['POST', '/api/jadwal-dinas/generate'],
        ['POST', '/api/penugasan-harian'],
        ['DELETE', '/api/penugasan-harian/test'],
      ] as const) {
        const r = await anon.req(method, ep, method === 'GET' ? undefined : {});
        assert.equal(r.status, 401, `Expected 401 on unauth ${method} ${ep}, got ${r.status}`);
        assert.match(String(r.headers['cache-control'] || ''), /no-store/i);
      }
      console.log('[PASS] a. Unauthenticated requests blocked (401 + no-store) on all Fase 2 endpoints');
    }

    // Activate Admin (RIO WIJAYANTO) & Dept Head (RACHMADITYA) via CLI
    assert.equal(
      runCli(['setup-admin', '--nik', '20243777', '--password', 'AdminRio#Safe99!']).code,
      0
    );
    assert.equal(
      runCli(['activate-dept-head', '--nik', '20242233', '--password', 'DeptHead#Safe2026!']).code,
      0
    );

    const admin = new ClientSession(baseUrl, '10.20.1.2');
    await admin.ensureCsrf();
    const adminLogin = await admin.req('POST', '/api/auth/login', {
      nik: '20243777',
      password: 'AdminRio#Safe99!',
    });
    assert.equal(adminLogin.status, 200);

    // Give NURJAYA (cgk-nurjaya, Pleton Alpha, Tetap) a NIK & activate him as non-admin Petugas
    const updNurjaya = await admin.req('PUT', '/api/officers/cgk-nurjaya', {
      nik: '20261111',
    });
    assert.equal(updNurjaya.status, 200);

    const petugasClient = new ClientSession(baseUrl, '10.20.1.3');
    await petugasClient.ensureCsrf();
    const petLogin1 = await petugasClient.req('POST', '/api/auth/login', {
      nik: '20261111',
      password: '20261111',
    });
    assert.equal(petLogin1.status, 200);
    assert.equal(petLogin1.json.user.mustChangePassword, true);
    const petChangePwd = await petugasClient.req('POST', '/api/auth/change-password', {
      currentPassword: '20261111',
      newPassword: 'GarudaCGK#9421!',
      confirmPassword: 'GarudaCGK#9421!',
    });
    assert.equal(petChangePwd.status, 200);

    const deptHead = new ClientSession(baseUrl, '10.20.1.4');
    await deptHead.ensureCsrf();
    assert.equal(
      (
        await deptHead.req('POST', '/api/auth/login', {
          nik: '20242233',
          password: 'DeptHead#Safe2026!',
        })
      ).status,
      200
    );

    // b. /api/pletons returns 5 pletons & 9 real CGK personnel, zero fake names
    {
      const pRes = await petugasClient.req('GET', '/api/pletons');
      assert.equal(pRes.status, 200);
      const pletons: any[] = pRes.json.pletons;
      const members: any[] = pRes.json.members;
      assert.equal(pletons.length, 5);
      assert.deepEqual(
        pletons.map((p) => p.nama),
        ['Pleton Alpha', 'Pleton Bravo', 'Pleton Charlie', 'Pleton Delta', 'Office Hour']
      );
      assert.equal(members.length, 9);
      const joinedNames = members.map((m) => m.nama).join(' | ');
      assert.ok(!joinedNames.includes('Bambang Sutedjo'), 'No fake placeholder names allowed');
      assert.ok(!joinedNames.includes('Andi Pratama'), 'No fake placeholder names allowed');
      assert.ok(joinedNames.includes('RIO WIJAYANTO'));
      assert.ok(joinedNames.includes('RACHMADITYA'));
      assert.ok(joinedNames.includes('NURJAYA'));
      const rio = members.find((m) => m.id === 'cgk-rio');
      assert.equal(rio.jenis_penugasan, 'Dinamis');
      console.log('[PASS] b. /api/pletons returns 5 regu + 9 real CGK personnel (zero fake names)');
    }

    // c. Default roster_config & unscheduled dinas/aktif => pletonBertugas=null, statusJadwal='belum_diisi'
    let activeTanggalDinas = '';
    let activeShift: 'Dinas Pagi' | 'Dinas Malam' = 'Dinas Pagi';
    {
      const cfgRes = await admin.req('GET', '/api/roster/config');
      assert.equal(cfgRes.status, 200);
      assert.equal(cfgRes.json.config.mode, 'manual');
      assert.equal(cfgRes.json.config.auto_resolve, false);
      assert.equal(cfgRes.json.config.status_verifikasi, 'BELUM_TERKONFIRMASI_PERUSAHAAN');
      assert.equal(cfgRes.json.config.jam_pagi_mulai, '08:00');
      assert.equal(cfgRes.json.config.jam_pagi_selesai, '20:00');

      const dRes = await admin.req('GET', '/api/dinas/aktif');
      assert.equal(dRes.status, 200);
      const dinas = dRes.json.dinas;
      assert.equal(dinas.timezone, 'Asia/Jakarta');
      assert.equal(dinas.pletonBertugas, null, 'Unscheduled shift must not fabricate pleton');
      assert.equal(dinas.statusJadwal, 'belum_diisi');
      assert.equal(dinas.personelBertugas.length, 0);
      activeTanggalDinas = dinas.tanggalDinas;
      activeShift = dinas.shiftAktif;

      const monthRes = await petugasClient.req('GET', '/api/jadwal-dinas?month=2026-12');
      assert.equal(monthRes.status, 200);
      assert.equal(monthRes.json.computedPreview.length, 62); // 31 days * 2 shifts
      assert.ok(
        monthRes.json.computedPreview.every(
          (s: any) => s.pleton === null && s.statusJadwal === 'belum_diisi'
        ),
        'All unscheduled Dec 2026 slots must show null / belum_diisi'
      );
      console.log('[PASS] c. Default manual roster_config & honest belum_diisi without fabrication');
    }

    // d. Server WIB clock & midnight-crossover unit checks on computeDinasAktif
    {
      const rioRow = authDbMod.findUserById('cgk-rio')!;
      const pagiTue = authDbMod.computeDinasAktif(rioRow, new Date('2026-12-08T10:00:00+07:00'));
      assert.equal(pagiTue.shiftAktif, 'Dinas Pagi');
      assert.equal(pagiTue.tanggalDinas, '2026-12-08');
      assert.equal(pagiTue.lintasTengahMalam, false);
      assert.equal(pagiTue.officeHourAktif, true);

      const malamSameDay = authDbMod.computeDinasAktif(rioRow, new Date('2026-12-08T21:30:00+07:00'));
      assert.equal(malamSameDay.shiftAktif, 'Dinas Malam');
      assert.equal(malamSameDay.tanggalDinas, '2026-12-08');
      assert.equal(malamSameDay.lintasTengahMalam, false);
      assert.equal(malamSameDay.officeHourAktif, false);

      const malamPastMidnight = authDbMod.computeDinasAktif(
        rioRow,
        new Date('2026-12-09T02:15:00+07:00')
      );
      assert.equal(malamPastMidnight.shiftAktif, 'Dinas Malam');
      assert.equal(malamPastMidnight.tanggalDinas, '2026-12-08');
      assert.equal(malamPastMidnight.lintasTengahMalam, true);
      assert.equal(malamPastMidnight.officeHourAktif, false);

      const satMorning = authDbMod.computeDinasAktif(rioRow, new Date('2026-12-12T10:00:00+07:00'));
      assert.equal(satMorning.shiftAktif, 'Dinas Pagi');
      assert.equal(satMorning.officeHourAktif, false, 'Saturday is outside Mon-Fri Office Hour');
      console.log('[PASS] d. Server WIB shift transition, midnight crossover, and Office Hour weekday check');
    }

    // e. Admin assigns active slot to Pleton Alpha -> dinas/aktif resolves Pleton Alpha Tetap personnel
    let assignedEntryId = '';
    {
      const putRes = await admin.req('PUT', '/api/jadwal-dinas', {
        tanggal_dinas: activeTanggalDinas,
        shift_dinas: activeShift,
        pleton: 'Pleton Alpha',
        catatan: 'Uji penetapan manual Pleton Alpha',
      });
      assert.equal(putRes.status, 200);
      assignedEntryId = putRes.json.entry.id;
      assert.equal(putRes.json.entry.pleton, 'Pleton Alpha');

      const dPetugas = await petugasClient.req('GET', '/api/dinas/aktif');
      assert.equal(dPetugas.status, 200);
      const d = dPetugas.json.dinas;
      assert.equal(d.pletonBertugas, 'Pleton Alpha');
      assert.equal(d.statusJadwal, 'terjadwal');
      const names = d.personelBertugas.map((p: any) => p.nama);
      assert.ok(names.includes('MOHAMAD DANIL'));
      assert.ok(names.includes('NURJAYA'));
      assert.ok(!names.includes('RIO WIJAYANTO'), 'Dinamis officer is not auto-added unless assigned');
      assert.equal(d.currentUserDuty.kodeStatus, 'BERDINAS_AKTIF');
      assert.equal(d.currentUserDuty.sedangBerdinas, true);
      assert.ok(d.personelDinamisSiaga.some((p: any) => p.id === 'cgk-rio'));
      console.log('[PASS] e. Manual schedule sets active pleton & Tetap members + Dinamis standby list');
    }

    // f. Penugasan harian overrides: DINAMIS_TUGAS, IZIN_LEPAS, BKO_TAMBAHAN, and DELETE
    {
      const phRio = await admin.req('POST', '/api/penugasan-harian', {
        tanggal_dinas: activeTanggalDinas,
        shift_dinas: activeShift,
        user_id: 'cgk-rio',
        pleton_tugas: 'Pleton Alpha',
        tipe_penugasan: 'DINAMIS_TUGAS',
        catatan: 'Tugas dinamis mendampingi Pleton Alpha',
      });
      assert.equal(phRio.status, 201);
      const phRioId = phRio.json.penugasan.id;

      const phIzin = await admin.req('POST', '/api/penugasan-harian', {
        tanggal_dinas: activeTanggalDinas,
        shift_dinas: activeShift,
        user_id: 'cgk-nurjaya',
        pleton_tugas: 'Pleton Alpha',
        tipe_penugasan: 'IZIN_LEPAS',
        catatan: 'Cuti tahunan',
      });
      assert.equal(phIzin.status, 201);
      const phIzinId = phIzin.json.penugasan.id;

      const phBko = await admin.req('POST', '/api/penugasan-harian', {
        tanggal_dinas: activeTanggalDinas,
        shift_dinas: activeShift,
        user_id: 'cgk-yudha',
        pleton_tugas: 'Pleton Alpha',
        tipe_penugasan: 'BKO_TAMBAHAN',
        catatan: 'BKO dari Pleton Bravo',
      });
      assert.equal(phBko.status, 201);
      const phBkoId = phBko.json.penugasan.id;

      // Check Admin (RIO) duty status & rosters
      const dAdmin = (await admin.req('GET', '/api/dinas/aktif')).json.dinas;
      assert.equal(dAdmin.currentUserDuty.kodeStatus, 'BERDINAS_DINAMIS');
      assert.ok(dAdmin.personelBertugas.some((p: any) => p.id === 'cgk-rio' && p.sumber_penugasan === 'DINAMIS_TUGAS'));
      assert.ok(dAdmin.personelBertugas.some((p: any) => p.id === 'cgk-yudha' && p.sumber_penugasan === 'BKO_TAMBAHAN'));
      assert.ok(!dAdmin.personelBertugas.some((p: any) => p.id === 'cgk-nurjaya'));
      assert.ok(dAdmin.personelIzinLepas.some((p: any) => p.id === 'cgk-nurjaya'));

      // Check NURJAYA sees his own IZIN_LEPAS status
      const dNur = (await petugasClient.req('GET', '/api/dinas/aktif')).json.dinas;
      assert.equal(dNur.currentUserDuty.kodeStatus, 'IZIN_LEPAS');
      assert.equal(dNur.currentUserDuty.sedangBerdinas, false);

      // Delete overrides cleanly
      assert.equal((await admin.req('DELETE', `/api/penugasan-harian/${phRioId}`)).status, 200);
      assert.equal((await admin.req('DELETE', `/api/penugasan-harian/${phIzinId}`)).status, 200);
      assert.equal((await admin.req('DELETE', `/api/penugasan-harian/${phBkoId}`)).status, 200);

      const dAfterDel = (await petugasClient.req('GET', '/api/dinas/aktif')).json.dinas;
      assert.equal(dAfterDel.currentUserDuty.kodeStatus, 'BERDINAS_AKTIF');
      console.log('[PASS] f. Daily overrides (DINAMIS_TUGAS, IZIN_LEPAS, BKO_TAMBAHAN, DELETE) verified');
    }

    // g. Pattern config (USULAN) + generator (siklus_1p1m2l & siklus_2p2m4l) + delete slot
    {
      // Save manual slot on 2027-01-01 Dinas Pagi = Pleton Delta to verify overwrite=false preserves it
      const manualJan1 = await admin.req('PUT', '/api/jadwal-dinas', {
        tanggal_dinas: '2027-01-01',
        shift_dinas: 'Dinas Pagi',
        pleton: 'Pleton Delta',
        catatan: 'Manual prioritas',
      });
      assert.equal(manualJan1.status, 200);
      const manualJan1Id = manualJan1.json.entry.id;

      // Update roster config to siklus_1p1m2l with auto_resolve=true
      const cfgUpd = await admin.req('PUT', '/api/roster/config', {
        mode: 'siklus_1p1m2l',
        auto_resolve: true,
        anchor_date: '2027-01-01',
        pleton_order: ['Pleton Alpha', 'Pleton Bravo', 'Pleton Charlie', 'Pleton Delta'],
        jam_pagi_mulai: '08:00',
        jam_pagi_selesai: '20:00',
      });
      assert.equal(cfgUpd.status, 200);
      assert.equal(cfgUpd.json.config.mode, 'siklus_1p1m2l');
      assert.equal(cfgUpd.json.config.auto_resolve, true);

      // Preview 2027-02 via auto_resolve (without generated rows yet)
      const febPreview = await petugasClient.req('GET', '/api/jadwal-dinas?month=2027-02');
      assert.equal(febPreview.status, 200);
      assert.equal(febPreview.json.entries.length, 0);
      assert.ok(
        febPreview.json.computedPreview.every(
          (s: any) => s.pleton !== null && s.statusJadwal === 'pola_usulan'
        )
      );

      // Generate 2027-01 with overwrite=false (62 slots total -> 1 skipped manual slot, 61 created)
      const gen1 = await admin.req('POST', '/api/jadwal-dinas/generate', {
        month: '2027-01',
        mode: 'siklus_1p1m2l',
        anchorDate: '2027-01-01',
        overwrite: false,
      });
      assert.equal(gen1.status, 200);
      assert.equal(gen1.json.summary.totalSlots, 62);
      assert.equal(gen1.json.summary.skipped, 1);
      assert.equal(gen1.json.summary.created, 61);

      const janCheck = await admin.req('GET', '/api/jadwal-dinas?month=2027-01');
      const jan1Pagi = janCheck.json.computedPreview.find(
        (s: any) => s.tanggal_dinas === '2027-01-01' && s.shift_dinas === 'Dinas Pagi'
      );
      assert.equal(jan1Pagi.pleton, 'Pleton Delta', 'Manual slot preserved when overwrite=false');
      const jan1Malam = janCheck.json.computedPreview.find(
        (s: any) => s.tanggal_dinas === '2027-01-01' && s.shift_dinas === 'Dinas Malam'
      );
      // In 1p1m2l with anchor 2027-01-01: day 0 Dinas Malam uses idxRaw = -1 -> Delta (worked Pagi yesterday conceptually)
      assert.equal(jan1Malam.pleton, 'Pleton Delta');
      const jan2Pagi = janCheck.json.computedPreview.find(
        (s: any) => s.tanggal_dinas === '2027-01-02' && s.shift_dinas === 'Dinas Pagi'
      );
      const jan2Malam = janCheck.json.computedPreview.find(
        (s: any) => s.tanggal_dinas === '2027-01-02' && s.shift_dinas === 'Dinas Malam'
      );
      assert.equal(jan2Pagi.pleton, 'Pleton Bravo');
      assert.equal(jan2Malam.pleton, 'Pleton Alpha', 'Alpha goes Pagi day0 -> Malam day1 (1P-1M-2L)');

      // Generate 2027-03 using siklus_2p2m4l with overwrite=true
      const gen2 = await admin.req('POST', '/api/jadwal-dinas/generate', {
        month: '2027-03',
        mode: 'siklus_2p2m4l',
        anchorDate: '2027-03-01',
        overwrite: true,
      });
      assert.equal(gen2.status, 200);
      assert.equal(gen2.json.summary.totalSlots, 62);
      const marCheck = await admin.req('GET', '/api/jadwal-dinas?month=2027-03');
      const mar1P = marCheck.json.computedPreview.find(
        (s: any) => s.tanggal_dinas === '2027-03-01' && s.shift_dinas === 'Dinas Pagi'
      );
      const mar2P = marCheck.json.computedPreview.find(
        (s: any) => s.tanggal_dinas === '2027-03-02' && s.shift_dinas === 'Dinas Pagi'
      );
      const mar3M = marCheck.json.computedPreview.find(
        (s: any) => s.tanggal_dinas === '2027-03-03' && s.shift_dinas === 'Dinas Malam'
      );
      assert.equal(mar1P.pleton, 'Pleton Alpha');
      assert.equal(mar2P.pleton, 'Pleton Alpha');
      assert.equal(mar3M.pleton, 'Pleton Alpha');

      // Delete manualJan1Id & assignedEntryId
      assert.equal((await admin.req('DELETE', `/api/jadwal-dinas/${manualJan1Id}`)).status, 200);
      assert.equal((await admin.req('DELETE', `/api/jadwal-dinas/${assignedEntryId}`)).status, 200);
      assert.equal((await admin.req('DELETE', `/api/jadwal-dinas/${manualJan1Id}`)).status, 404);
      console.log('[PASS] g. Roster config (USULAN), 1P-1M-2L & 2P-2M-4L generator, overwrite=false, delete slot');
    }

    // h. RBAC Matrix: non-Admin GET 200 on Fase 2 read endpoints, 403 on ALL Fase 2 write endpoints & /api/officers
    {
      for (const nonAdmin of [petugasClient, deptHead]) {
        assert.equal((await nonAdmin.req('GET', '/api/pletons')).status, 200);
        assert.equal((await nonAdmin.req('GET', '/api/dinas/aktif')).status, 200);
        assert.equal((await nonAdmin.req('GET', '/api/roster/config')).status, 200);
        assert.equal((await nonAdmin.req('GET', '/api/jadwal-dinas?month=2026-12')).status, 200);

        assert.equal((await nonAdmin.req('PUT', '/api/roster/config', { mode: 'manual' })).status, 403);
        assert.equal(
          (
            await nonAdmin.req('PUT', '/api/jadwal-dinas', {
              tanggal_dinas: '2026-12-20',
              shift_dinas: 'Dinas Pagi',
              pleton: 'Pleton Alpha',
            })
          ).status,
          403
        );
        assert.equal((await nonAdmin.req('DELETE', '/api/jadwal-dinas/any-id')).status, 403);
        assert.equal(
          (
            await nonAdmin.req('POST', '/api/jadwal-dinas/generate', {
              month: '2026-12',
              mode: 'siklus_1p1m2l',
              anchorDate: '2026-12-01',
            })
          ).status,
          403
        );
        assert.equal(
          (
            await nonAdmin.req('POST', '/api/penugasan-harian', {
              tanggal_dinas: '2026-12-20',
              shift_dinas: 'Dinas Pagi',
              user_id: 'cgk-rio',
              pleton_tugas: 'Pleton Alpha',
              tipe_penugasan: 'DINAMIS_TUGAS',
            })
          ).status,
          403
        );
        assert.equal((await nonAdmin.req('DELETE', '/api/penugasan-harian/any-id')).status, 403);
        assert.equal((await nonAdmin.req('GET', '/api/officers')).status, 403);
      }
      console.log('[PASS] h. RBAC server-side check: non-Admin read=200, all Fase 2 mutations & /api/officers=403');
    }

    // i. Audit logs record all Fase 2 actions with WIB timestamps
    {
      const auditRes = await admin.req('GET', '/api/audit-logs?limit=200');
      assert.equal(auditRes.status, 200);
      const logs: any[] = auditRes.json.logs;
      const actions = new Set(logs.map((l) => l.aksi));
      for (const expected of [
        'UBAH_ROSTER_CONFIG',
        'ATUR_JADWAL_DINAS',
        'GENERATE_JADWAL_DINAS',
        'HAPUS_JADWAL_DINAS',
        'ATUR_PENUGASAN_DINAS',
        'HAPUS_PENUGASAN_DINAS',
      ]) {
        assert.ok(actions.has(expected), `Missing Fase 2 audit log action: ${expected}`);
      }
      assert.ok(logs.every((l) => String(l.waktu_wib).endsWith('WIB')));
      console.log('[PASS] i. All Fase 2 audit actions recorded cleanly in append-only audit_logs (WIB)');
    }

    console.log('\nALL FASE 2 CRITERIA (a-i) VERIFIED SUCCESSFULLY');
  } finally {
    server.close();
    for (const suffix of ['', '-wal', '-shm']) {
      const f = `${TEST_DB_PATH}${suffix}`;
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  }
}

main().catch((err) => {
  console.error('\n[FAIL] Fase 2 verification failed:', err);
  process.exit(1);
});

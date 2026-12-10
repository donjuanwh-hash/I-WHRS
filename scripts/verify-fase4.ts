import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';

const TEST_DB_PATH = '/tmp/whu-fase4-test.sqlite';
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
  const { getAuthDb } = await import('../server/authDb');
  const officialTypes = await import('../src/types/officialReports');
  const validator = await import('../src/utils/officialReportValidator');

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  server.keepAliveTimeout = 60000;
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  console.log(`[TEST] Fase 4 server listening on ${baseUrl}, DB=${TEST_DB_PATH}`);

  try {
    // 1. Unauthenticated 401 + no-store gates on all Fase 4 endpoints
    {
      const anon = new ClientSession(baseUrl, '10.40.1.1');
      for (const [method, ep] of [
        ['GET', '/api/time'],
        ['GET', '/api/weather/wiii'],
        ['GET', '/api/weather/snapshot'],
        ['POST', '/api/patrol/action'],
        ['POST', '/api/reports/rep-1/correct-patrol-time'],
      ] as const) {
        const r = await anon.req(method, ep, method === 'GET' ? undefined : {});
        assert.equal(r.status, 401, `Expected 401 on unauth ${method} ${ep}, got ${r.status}`);
        assert.match(String(r.headers['cache-control'] || ''), /no-store/i);
      }
      console.log('[PASS] 1. All Fase 4 endpoints enforce 401 + Cache-Control: no-store when unauthenticated');
    }

    // Activate Admin, Dept Head, Petugas Alpha, Supervisor Alpha
    assert.equal(
      runCli(['setup-admin', '--nik', '20243777', '--password', 'AdminRio#Safe99!']).code,
      0
    );
    assert.equal(
      runCli(['activate-dept-head', '--nik', '20242233', '--password', 'DeptHead#Safe2026!']).code,
      0
    );

    const admin = new ClientSession(baseUrl, '10.40.1.2');
    await admin.ensureCsrf();
    assert.equal(
      (await admin.req('POST', '/api/auth/login', { nik: '20243777', password: 'AdminRio#Safe99!' })).status,
      200
    );

    // Assign NIK to Petugas Alpha (cgk-nurjaya) and Supervisor Alpha (cgk-andri)
    assert.equal((await admin.req('PUT', '/api/officers/cgk-nurjaya', { nik: '20261111' })).status, 200);
    assert.equal(
      (
        await admin.req('PUT', '/api/officers/cgk-danil', {
          nik: '20263333',
          peran: ['supervisor'],
        })
      ).status,
      200
    );

    const petugasAlpha = new ClientSession(baseUrl, '10.40.1.3');
    await petugasAlpha.ensureCsrf();
    assert.equal(
      (await petugasAlpha.req('POST', '/api/auth/login', { nik: '20261111', password: '20261111' })).status,
      200
    );
    assert.equal(
      (
        await petugasAlpha.req('POST', '/api/auth/change-password', {
          currentPassword: '20261111',
          newPassword: 'AlphaWhu#2026Safe!',
          confirmPassword: 'AlphaWhu#2026Safe!',
        })
      ).status,
      200
    );

    const supAlpha = new ClientSession(baseUrl, '10.40.1.4');
    await supAlpha.ensureCsrf();
    assert.equal(
      (await supAlpha.req('POST', '/api/auth/login', { nik: '20263333', password: '20263333' })).status,
      200
    );
    assert.equal(
      (
        await supAlpha.req('POST', '/api/auth/change-password', {
          currentPassword: '20263333',
          newPassword: 'SupWhu#2026Safe!',
          confirmPassword: 'SupWhu#2026Safe!',
        })
      ).status,
      200
    );

    const deptHead = new ClientSession(baseUrl, '10.40.1.5');
    await deptHead.ensureCsrf();
    assert.equal(
      (await deptHead.req('POST', '/api/auth/login', { nik: '20242233', password: 'DeptHead#Safe2026!' })).status,
      200
    );

    // Seed BAB 2 species for WOR validation
    const seedRes = await admin.req('POST', '/api/master-burung/import-seed', {});
    assert.equal(seedRes.status, 200);
    const brg01Item = seedRes.json.items.find((x: any) => x.kode === 'BRG-001') || seedRes.json.items[0];
    assert.ok(brg01Item);

    // 2. Authoritative /api/time WIB endpoint
    {
      const timeRes = await petugasAlpha.req('GET', '/api/time');
      assert.equal(timeRes.status, 200);
      assert.match(String(timeRes.headers['cache-control'] || ''), /no-store/i);
      assert.equal(timeRes.json.timezone, 'Asia/Jakarta');
      assert.match(timeRes.json.dateWib, /^\d{4}-\d{2}-\d{2}$/);
      assert.match(timeRes.json.timeWib, /^\d{2}:\d{2}$/);
      assert.match(timeRes.json.fullWibLabel, /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+WIB$/);
      assert.ok(typeof timeRes.json.serverEpochMs === 'number' && timeRes.json.serverEpochMs > 1700000000000);
      console.log('[PASS] 2. /api/time returns authoritative Asia/Jakarta WIB clock + Cache-Control: no-store');
    }

    // 3. Server-persisted /api/patrol/action lifecycle, SQLite overlap 409, tamper protection, CSRF
    let wor1Id = '';
    let wor2Id = '';
    {
      const r1 = await petugasAlpha.req('POST', '/api/reports', { reportType: 'WOR' });
      assert.equal(r1.status, 201);
      wor1Id = r1.json.report.id;

      const r2 = await petugasAlpha.req('POST', '/api/reports', { reportType: 'WOR' });
      assert.equal(r2.status, 201);
      wor2Id = r2.json.report.id;

      // Missing CSRF must be 403
      const noCsrf = await petugasAlpha.req(
        'POST',
        '/api/patrol/action',
        { action: 'start', reportId: wor1Id },
        { omitCsrf: true }
      );
      assert.equal(noCsrf.status, 403);

      // Start WOR 1
      const startRes = await petugasAlpha.req('POST', '/api/patrol/action', {
        action: 'start',
        reportId: wor1Id,
      });
      assert.equal(startRes.status, 200);
      assert.match(String(startRes.headers['cache-control'] || ''), /no-store/i);
      assert.equal(startRes.json.patrolTiming.status, 'berjalan');
      assert.ok(startRes.json.report?.id === wor1Id);
      assert.equal(startRes.json.report.worData.patrolTiming.status, 'berjalan');
      assert.match(startRes.json.waktuPatroliMulai, /^\d{2}:\d{2}$/);

      // Overlap on WOR 2 from same POD must return 409 PATROL_OVERLAP from SQLite
      const overlapRes = await petugasAlpha.req('POST', '/api/patrol/action', {
        action: 'start',
        reportId: wor2Id,
      });
      assert.equal(overlapRes.status, 409);
      assert.equal(overlapRes.json.code, 'PATROL_OVERLAP');
      assert.equal(overlapRes.json.activeReportId, wor1Id);

      // Pause WOR 1 (send tampered currentTiming in body — server MUST ignore it)
      const pauseRes = await petugasAlpha.req('POST', '/api/patrol/action', {
        action: 'pause',
        reportId: wor1Id,
        currentTiming: {
          status: 'berjalan',
          startedAtIso: '2020-01-01T00:00:00.000Z',
          breaks: [{ startIso: '2020-01-01T00:05:00.000Z', endIso: '2020-01-01T01:05:00.000Z' }],
        },
      });
      assert.equal(pauseRes.status, 200);
      assert.equal(pauseRes.json.patrolTiming.status, 'jeda');
      assert.notEqual(pauseRes.json.patrolTiming.startedAtIso, '2020-01-01T00:00:00.000Z');
      assert.equal(pauseRes.json.patrolTiming.breaks.length, 1);

      // Resume WOR 1
      const resumeRes = await petugasAlpha.req('POST', '/api/patrol/action', {
        action: 'resume',
        reportId: wor1Id,
      });
      assert.equal(resumeRes.status, 200);
      assert.equal(resumeRes.json.patrolTiming.status, 'berjalan');
      assert.ok(resumeRes.json.patrolTiming.breaks[0].endIso);

      // Finish WOR 1
      const finishRes = await petugasAlpha.req('POST', '/api/patrol/action', {
        action: 'finish',
        reportId: wor1Id,
      });
      assert.equal(finishRes.status, 200);
      assert.equal(finishRes.json.patrolTiming.status, 'selesai');
      assert.ok(
        finishRes.json.durasiPatroliMenit >= 1 && finishRes.json.durasiPatroliMenit < 10,
        `Expected realistic short test duration (ignoring 2020 spoof), got ${finishRes.json.durasiPatroliMenit}`
      );

      // Tampering via PUT /api/reports/:id by petugas must NOT overwrite server patrol timestamps/duration or inject correctedByDeptHead
      const dbBeforeTamper = await petugasAlpha.req('GET', '/api/reports');
      const currentWor1 = dbBeforeTamper.json.reports.find((x: any) => x.id === wor1Id);
      const origStart = currentWor1.worData.waktuPatroliMulai;
      const origDur = currentWor1.worData.durasiPatroliMenit;

      const spoofWor = structuredClone(currentWor1.worData);
      spoofWor.waktuPatroliMulai = '01:00';
      spoofWor.durasiPatroliMenit = 999;
      spoofWor.patrolTiming.diLuarJamDinasAlasan = 'Koordinasi runway malam';
      spoofWor.patrolTiming.correctedByDeptHead = {
        uid: petugasAlpha ? 'fake' : 'fake',
        nama: 'SPOOF',
        nip: '0000',
        reason: 'Fake bypass',
        correctedAtIso: '2026-01-01T00:00:00Z',
        correctedAtWib: '2026-01-01 07:00 WIB',
      };

      const tamperRes = await petugasAlpha.req('PUT', `/api/reports/${wor1Id}`, {
        worData: spoofWor,
      });
      assert.equal(tamperRes.status, 200);
      assert.equal(tamperRes.json.report.worData.waktuPatroliMulai, origStart);
      assert.equal(tamperRes.json.report.worData.durasiPatroliMenit, origDur);
      assert.equal(tamperRes.json.report.worData.patrolTiming.correctedByDeptHead, null);
      assert.equal(
        tamperRes.json.report.worData.patrolTiming.diLuarJamDinasAlasan,
        'Koordinasi runway malam'
      );

      console.log('[PASS] 3. Server-persisted /api/patrol/action lifecycle, SQLite PATROL_OVERLAP 409, and PUT tamper guard verified');
    }

    // 4. Admin Weather Settings clamping & Weather Contradiction enforcement (Client + Server)
    {
      const setRes = await admin.req('PUT', '/api/official-report-settings', {
        weatherExpiryMinutes: 15,
        worPeriodicIntervalMinutes: 10,
      });
      assert.equal(setRes.status, 200);
      assert.equal(setRes.json.settings.weatherExpiryMinutes, 15);
      assert.equal(setRes.json.settings.worPeriodicIntervalMinutes, 10);

      // Querying ?expiryMinutes=180 MUST be clamped to Admin's 15
      const snapRes = await petugasAlpha.req('GET', '/api/weather/snapshot?expiryMinutes=180');
      assert.equal(snapRes.status, 200);
      assert.match(String(snapRes.headers['cache-control'] || ''), /no-store/i);
      assert.equal(snapRes.json.expiryMinutesApplied, 15);
      if (snapRes.json.available) {
        assert.ok(snapRes.json.sumber === 'METAR WIII' || snapRes.json.sumber === 'BMKG');
      } else {
        assert.equal(snapRes.json.kondisiCuaca, '');
      }

      // Check weather contradiction validation on both client validator and server submit
      const curList = await petugasAlpha.req('GET', '/api/reports');
      const worDoc = curList.json.reports.find((x: any) => x.id === wor1Id);
      const badWor = structuredClone(worDoc.worData);
      badWor.kendaraanUnit = officialTypes.createValueTriState('WHU-01');
      badWor.personelBertugas = ['NURJAYA'];
      badWor.kondisiCuaca = officialTypes.createValueTriState('Cerah');
      badWor.jarakPandang = officialTypes.createValueTriState('500 m');
      badWor.statusHabitatGenanganVegetasi = officialTypes.createValueTriState('Terkendali');
      badWor.kondisiVegetasiRumput = officialTypes.createValueTriState('Terkendali');
      badWor.selectiveLethal = {
        status: 'tidak_dilakukan',
        spesies: '',
        jumlah: null,
        metode: '',
        izinPelaksana: '',
      };
      badWor.nihilTemuanKeseluruhan = false;
      badWor.kesimpulanNarasi = 'Patroli selesai.';
      badWor.tindakLanjutMitigasi = 'Tidak ada tambahan.';
      badWor.zones = badWor.zones.map((z: any, i: number) =>
        i === 0
          ? {
              ...z,
              statusPengamatan: 'Sudah diamati',
              nihilTemuan: false,
              upayaMenit: 15,
              spesiesList: [
                {
                  id: 'sp-1',
                  spesies: `${brg01Item.nama_lokal} (${brg01Item.nama_latin})`,
                  jumlah: 2,
                },
              ],
            }
          : z
      );

      // Client validator: Cerah + 500 m contradiction
      const clientCheckCerah = validator.validateOfficialReport({ ...worDoc, worData: badWor });
      assert.ok(
        clientCheckCerah.contradictions.some((c) => /Cerah\/Clear/i.test(c)),
        'Client validator should flag Cerah + < 1 km visibility'
      );

      // Server transition must reject Cerah + 500 m with 400
      const srvRejectCerah = await petugasAlpha.req('PUT', `/api/reports/${wor1Id}`, {
        status: 'Menunggu Verifikasi',
        worData: badWor,
      });
      assert.equal(srvRejectCerah.status, 400);
      assert.match(srvRejectCerah.json.error, /Cerah\/Clear/i);

      // Extreme temp (70°C) + Manual without reason must be rejected
      badWor.kondisiCuaca = officialTypes.createValueTriState('Berawan');
      badWor.jarakPandang = officialTypes.createValueTriState('8 km');
      badWor.weatherSnapshots = [
        {
          available: true,
          sumber: 'Manual',
          jenisData: 'Manual',
          kondisiCuaca: 'Berawan',
          suhuC: 70,
          kelembabanPct: null,
          anginText: '10 kt',
          jarakPandangText: '8 km',
          jamDataIso: new Date().toISOString(),
          jamDataWib: '10:00 WIB',
          tanggalDataWib: badWor.tanggalPatroli,
          deltaMinutes: 0,
          isStale: false,
          alasanManual: '',
        },
      ];
      const clientCheckTemp = validator.validateOfficialReport({ ...worDoc, worData: badWor });
      assert.ok(clientCheckTemp.contradictions.some((c) => /5°C–55°C/.test(c)));
      assert.ok(clientCheckTemp.missingFields.some((m) => /Alasan pengisian cuaca manual/i.test(m)));

      const srvRejectTemp = await petugasAlpha.req('PUT', `/api/reports/${wor1Id}`, {
        status: 'Menunggu Verifikasi',
        worData: badWor,
      });
      assert.equal(srvRejectTemp.status, 400);

      // Kabut Tebal + 10 km contradiction
      badWor.weatherSnapshots[0].suhuC = 30;
      badWor.weatherSnapshots[0].alasanManual = 'METAR lokal tertunda';
      badWor.weatherSnapshots[0].kondisiCuaca = 'Kabut Tebal';
      badWor.weatherSnapshots[0].jarakPandangText = '10 km';
      badWor.kondisiCuaca = officialTypes.createValueTriState('Kabut Tebal');
      badWor.jarakPandang = officialTypes.createValueTriState('10 km');

      const srvRejectFog = await petugasAlpha.req('PUT', `/api/reports/${wor1Id}`, {
        status: 'Menunggu Verifikasi',
        worData: badWor,
      });
      assert.equal(srvRejectFog.status, 400);
      assert.match(srvRejectFog.json.error, /Kabut Tebal/i);

      // Fix weather cleanly so document can freeze
      badWor.weatherSnapshots[0].kondisiCuaca = 'Berawan';
      badWor.weatherSnapshots[0].jarakPandangText = '8 km';
      badWor.kondisiCuaca = officialTypes.createValueTriState('Berawan');
      badWor.jarakPandang = officialTypes.createValueTriState('8 km');

      // 5. Data Freeze & Revision Workflow
      const freezeRes = await petugasAlpha.req('PUT', `/api/reports/${wor1Id}`, {
        status: 'Menunggu Verifikasi',
        worData: badWor,
      });
      assert.equal(freezeRes.status, 200);
      assert.equal(freezeRes.json.report.isFrozen, true);
      assert.ok(freezeRes.json.report.frozenAtWib);
      assert.ok(freezeRes.json.report.frozenData?.worData);

      // Modifying frozen payload without revisionReason MUST return 400
      const editedWorNoReason = structuredClone(freezeRes.json.report.worData);
      editedWorNoReason.kesimpulanNarasi = 'Perubahan tanpa alasan.';
      const rejNoReason = await supAlpha.req('PUT', `/api/reports/${wor1Id}`, {
        worData: editedWorNoReason,
      });
      assert.equal(rejNoReason.status, 400);
      assert.match(rejNoReason.json.error, /Alasan revisi wajib/i);

      // Modifying frozen payload WITH revisionReason succeeds and logs revision + updates frozenData
      const okRevision = await supAlpha.req('PUT', `/api/reports/${wor1Id}`, {
        worData: editedWorNoReason,
        revisionReason: 'Menambah rincian kesimpulan pengamatan runway.',
      });
      assert.equal(okRevision.status, 200);
      assert.equal(okRevision.json.report.revisionLogs.length, 1);
      assert.equal(
        okRevision.json.report.revisionLogs[0].reason,
        'Menambah rincian kesimpulan pengamatan runway.'
      );
      assert.equal(okRevision.json.report.revisionLogs[0].actorNip, '20263333');
      assert.equal(
        okRevision.json.report.frozenData.worData.kesimpulanNarasi,
        'Perubahan tanpa alasan.'
      );

      console.log('[PASS] 4. Weather expiry clamping, contradictions, freeze lock & logged revision workflow verified');
    }

    // 6. Dept Head Patrol Time Correction RBAC + Frozen Doc Sync + Audit Trail
    {
      // Petugas & Supervisor rejected 403
      for (const session of [petugasAlpha, supAlpha]) {
        const deny = await session.req('POST', `/api/reports/${wor1Id}/correct-patrol-time`, {
          tanggalPatroli: '2026-12-08',
          waktuPatroliMulai: '23:30',
          waktuPatroliSelesai: '01:15',
          reason: 'Coba koreksi tanpa hak',
        });
        assert.equal(deny.status, 403);
      }

      // First shift document into Dinas Malam for overnight wrap test, or test normal/overnight via Dept Head
      // Update shiftDinas to Dinas Malam with revisionReason first
      const cur = await deptHead.req('GET', '/api/reports');
      const doc = cur.json.reports.find((x: any) => x.id === wor1Id);
      const malamWor = structuredClone(doc.worData);
      malamWor.shiftDinas = 'Dinas Malam';
      const setMalam = await deptHead.req('PUT', `/api/reports/${wor1Id}`, {
        worData: malamWor,
        revisionReason: 'Penyesuaian shift untuk uji dinas malam',
      });
      assert.equal(setMalam.status, 200);

      // Apply Dept Head correction across midnight (23:30 -> 01:15 = 105 mins on Dinas Malam)
      const corrRes = await deptHead.req('POST', `/api/reports/${wor1Id}/correct-patrol-time`, {
        tanggalPatroli: '2026-12-08',
        waktuPatroliMulai: '23:30',
        waktuPatroliSelesai: '01:15',
        reason: 'Koreksi gangguan jaringan POD saat selesai patroli malam',
      });
      assert.equal(corrRes.status, 200);
      assert.equal(corrRes.json.report.worData.waktuPatroliMulai, '23:30');
      assert.equal(corrRes.json.report.worData.waktuPatroliSelesai, '01:15');
      assert.equal(corrRes.json.report.worData.durasiPatroliMenit, 105);
      assert.equal(corrRes.json.report.worData.patrolTiming.correctedByDeptHead.nip, '20242233');
      assert.equal(corrRes.json.report.frozenData.worData.durasiPatroliMenit, 105);
      assert.ok(
        corrRes.json.report.revisionLogs.some((l: any) =>
          /Koreksi waktu patroli \(23:30–01:15 WIB\)/.test(l.reason)
        )
      );

      // Verify audit_logs contain Fase 4 actions
      const db = getAuthDb();
      const auditActions = (
        db.prepare(`SELECT DISTINCT aksi FROM audit_logs`).all() as { aksi: string }[]
      ).map((r) => r.aksi);
      for (const expectedAction of [
        'MULAI_PATROLI',
        'JEDA_PATROLI',
        'LANJUT_PATROLI',
        'SELESAI_PATROLI',
        'KOREKSI_WAKTU_PATROLI',
        'REVISI_LAPORAN_RESMI',
      ]) {
        assert.ok(
          auditActions.includes(expectedAction),
          `Missing expected audit_logs action: ${expectedAction}`
        );
      }

      console.log('[PASS] 5. Dept Head time correction RBAC, overnight duration, frozen snapshot sync & audit logs verified');
    }

    console.log('\nALL FASE 4 VERIFICATION CHECKS PASSED!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});

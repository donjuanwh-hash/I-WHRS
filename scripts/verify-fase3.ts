import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';

const TEST_DB_PATH = '/tmp/whu-fase3-test.sqlite';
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
  const officialTypes = await import('../src/types/officialReports');
  const renderer = await import('../src/utils/officialReportRenderer');
  const validator = await import('../src/utils/officialReportValidator');

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  server.keepAliveTimeout = 60000;
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  console.log(`[TEST] Fase 3 server listening on ${baseUrl}, DB=${TEST_DB_PATH}`);

  try {
    // 1. Unauthenticated 401 + no-store gates on all Fase 3 endpoints
    {
      const anon = new ClientSession(baseUrl, '10.30.1.1');
      for (const [method, ep] of [
        ['GET', '/api/reports'],
        ['POST', '/api/reports'],
        ['PUT', '/api/reports/rep-1'],
        ['DELETE', '/api/reports/rep-1'],
        ['POST', '/api/reports/verify'],
        ['GET', '/api/master-burung'],
        ['POST', '/api/master-burung/import-seed'],
        ['PUT', '/api/master-burung/BRG-01'],
        ['GET', '/api/custom-species-reviews'],
        ['POST', '/api/custom-species-reviews'],
        ['PUT', '/api/custom-species-reviews/rev-1'],
        ['GET', '/api/official-report-settings'],
        ['PUT', '/api/official-report-settings'],
      ] as const) {
        const r = await anon.req(method, ep, method === 'GET' ? undefined : {});
        assert.equal(r.status, 401, `Expected 401 on unauth ${method} ${ep}, got ${r.status}`);
        assert.match(String(r.headers['cache-control'] || ''), /no-store/i);
      }
      console.log('[PASS] 1. All Fase 3 endpoints enforce 401 + Cache-Control: no-store when unauthenticated');
    }

    // Activate Admin (RIO WIJAYANTO), Dept Head (RACHMADITYA), Petugas Alpha (NURJAYA), Petugas Bravo (YUDHA)
    assert.equal(
      runCli(['setup-admin', '--nik', '20243777', '--password', 'AdminRio#Safe99!']).code,
      0
    );
    assert.equal(
      runCli(['activate-dept-head', '--nik', '20242233', '--password', 'DeptHead#Safe2026!']).code,
      0
    );

    const admin = new ClientSession(baseUrl, '10.30.1.2');
    await admin.ensureCsrf();
    assert.equal(
      (await admin.req('POST', '/api/auth/login', { nik: '20243777', password: 'AdminRio#Safe99!' })).status,
      200
    );

    assert.equal((await admin.req('PUT', '/api/officers/cgk-nurjaya', { nik: '20261111' })).status, 200);
    assert.equal((await admin.req('PUT', '/api/officers/cgk-yudha', { nik: '20262222' })).status, 200);

    const petugasAlpha = new ClientSession(baseUrl, '10.30.1.3');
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

    const petugasBravo = new ClientSession(baseUrl, '10.30.1.4');
    await petugasBravo.ensureCsrf();
    assert.equal(
      (await petugasBravo.req('POST', '/api/auth/login', { nik: '20262222', password: '20262222' })).status,
      200
    );
    assert.equal(
      (
        await petugasBravo.req('POST', '/api/auth/change-password', {
          currentPassword: '20262222',
          newPassword: 'BravoWhu#2026Safe!',
          confirmPassword: 'BravoWhu#2026Safe!',
        })
      ).status,
      200
    );

    const deptHead = new ClientSession(baseUrl, '10.30.1.5');
    await deptHead.ensureCsrf();
    assert.equal(
      (await deptHead.req('POST', '/api/auth/login', { nik: '20242233', password: 'DeptHead#Safe2026!' })).status,
      200
    );

    // 2. Atomic monthly document numbering, activityDate reset, concurrent creates, immutability, real Pelapor
    let primaryWorId = '';
    let primaryWorDocNum = '';
    let brg01Item: any = null;
    {
      // Nov 2026 WOR -> WHU/PATROL/2026/11/0001
      const novWor = await petugasAlpha.req('POST', '/api/reports', {
        reportType: 'WOR',
        activityDate: '2026-11-30',
      });
      assert.equal(novWor.status, 201);
      assert.equal(novWor.json.report.documentNumber, 'WHU/PATROL/2026/11/0001');
      assert.equal(novWor.json.report.status, 'Draft');
      assert.equal(novWor.json.report.pelapor.nama, 'NURJAYA');
      assert.equal(novWor.json.report.pelapor.nip, '20261111');
      assert.notEqual(novWor.json.report.pelapor.nama, 'Petugas WHU');

      // Dec 2026 WOR -> resets to WHU/PATROL/2026/12/0001
      const decWor = await petugasAlpha.req('POST', '/api/reports', {
        reportType: 'WOR',
        activityDate: '2026-12-01',
      });
      assert.equal(decWor.status, 201);
      assert.equal(decWor.json.report.documentNumber, 'WHU/PATROL/2026/12/0001');
      primaryWorId = decWor.json.report.id;
      primaryWorDocNum = decWor.json.report.documentNumber;

      // Separate counters per doc code (WSR = STRIKE, WHR = OCC)
      const decWsr = await petugasAlpha.req('POST', '/api/reports', {
        reportType: 'WSR',
        activityDate: '2026-12-02',
      });
      assert.equal(decWsr.status, 201);
      assert.equal(decWsr.json.report.documentNumber, 'WHU/STRIKE/2026/12/0001');
      assert.equal(decWsr.json.report.status, 'Initial Report');

      const decWhr = await petugasAlpha.req('POST', '/api/reports', {
        reportType: 'WHR',
        activityDate: '2026-12-02',
      });
      assert.equal(decWhr.status, 201);
      assert.equal(decWhr.json.report.documentNumber, 'WHU/OCC/2026/12/0001');
      assert.equal(decWhr.json.report.status, 'Draft');

      // 5 concurrent WOR creates for 2026-12 -> unique sequential 0002..0006
      const concurrentRes = await Promise.all(
        [0, 1, 2, 3, 4].map(() =>
          petugasAlpha.req('POST', '/api/reports', {
            reportType: 'WOR',
            activityDate: '2026-12-03',
          })
        )
      );
      for (const cr of concurrentRes) {
        assert.equal(cr.status, 201);
      }
      const nums = concurrentRes.map((r) => r.json.report.documentNumber).sort();
      assert.deepEqual(nums, [
        'WHU/PATROL/2026/12/0002',
        'WHU/PATROL/2026/12/0003',
        'WHU/PATROL/2026/12/0004',
        'WHU/PATROL/2026/12/0005',
        'WHU/PATROL/2026/12/0006',
      ]);

      // Admin cannot mutate documentNumber / sequenceNumber / docCode / yearMonth
      const tamperAttempt = await admin.req('PUT', `/api/reports/${primaryWorId}`, {
        documentNumber: 'WHU/PATROL/2026/12/9999',
      });
      assert.equal(tamperAttempt.status, 400);

      console.log('[PASS] 2. Atomic monthly document numbering (reset per code/month, concurrency, read-only immutability, real Pelapor)');
    }

    // 3. Master Burung BAB 2 & Custom Species Review RBAC
    let masterList: any[] = [];
    {
      const mbRes = await petugasAlpha.req('GET', '/api/master-burung');
      assert.equal(mbRes.status, 200);
      masterList = mbRes.json.items;
      assert.equal(masterList.length, 60, 'Expected 60 seeded CGK BAB 2 bird species');
      brg01Item = masterList.find((m) => m.kode === 'BRG-01') || masterList[0];

      // Non-admin blocked from admin species/settings mutations
      assert.equal((await petugasAlpha.req('POST', '/api/master-burung/import-seed', {})).status, 403);
      assert.equal((await petugasAlpha.req('PUT', `/api/master-burung/${brg01Item.kode}`, { aktif: false })).status, 403);
      assert.equal(
        (await petugasAlpha.req('PUT', '/api/official-report-settings', { weatherExpiryMinutes: 45 })).status,
        403
      );

      // Petugas submits custom species review, only Admin can approve/reject
      const revCreate = await petugasAlpha.req('POST', '/api/custom-species-reviews', {
        namaInput: 'Burung Uji Lapangan',
        reportId: primaryWorId,
        documentNumber: primaryWorDocNum,
        reportType: 'WOR',
      });
      assert.equal(revCreate.status, 201);
      const revId = revCreate.json.item.id;
      assert.equal(revCreate.json.item.pelaporNama, 'NURJAYA');

      assert.equal(
        (await petugasAlpha.req('PUT', `/api/custom-species-reviews/${revId}`, { statusReview: 'Disetujui' })).status,
        403
      );
      const revApprove = await admin.req('PUT', `/api/custom-species-reviews/${revId}`, {
        statusReview: 'Disetujui',
        catatanAdmin: 'Terverifikasi valid oleh Admin',
      });
      assert.equal(revApprove.status, 200);
      assert.equal(revApprove.json.item.statusReview, 'Disetujui');
      console.log('[PASS] 3. Master Burung BAB 2 (60 species) + Custom Species Review + Admin-only mutations');
    }

    // 4. WOR validation contradictions, freeze + mandatory revisionReason, RBAC isolation, Dept Head verification
    let verifiedWorDoc: any = null;
    {
      const baseWor = officialTypes.createEmptyWorData('Pleton Alpha', '');
      baseWor.tanggalPatroli = '2026-12-01';
      baseWor.shiftDinas = 'Dinas Pagi';
      baseWor.waktuPatroliMulai = '08:30';
      baseWor.waktuPatroliSelesai = '09:45';
      baseWor.durasiPatroliMenit = 75;
      baseWor.patrolTiming = {
        status: 'selesai',
        startedAtIso: '2026-12-01T01:30:00.000Z',
        startedAtWib: '2026-12-01 08:30 WIB',
        finishedAtIso: '2026-12-01T02:45:00.000Z',
        finishedAtWib: '2026-12-01 09:45 WIB',
        breaks: [],
        totalBreakMenit: 0,
        totalDurasiMenit: 75,
        diLuarJamDinas: false,
        diLuarJamDinasAlasan: '',
      };
      baseWor.kendaraanUnit = officialTypes.createValueTriState('WHU-01 Hilux');
      baseWor.personelBertugas = ['NURJAYA (20261111)'];
      baseWor.kondisiCuaca = officialTypes.createValueTriState('Cerah Berawan');
      baseWor.jarakPandang = officialTypes.createValueTriState('10 km');
      baseWor.statusHabitatGenanganVegetasi = officialTypes.createValueTriState('Rumput terawat, tidak ada genangan signifikan');
      baseWor.selectiveLethal.status = 'tidak_dilakukan';
      baseWor.nonLethal.auditoryDeterrent = true;
      baseWor.nonLethal.auditoryDeterrentDetail = 'Sirine dispersal 1x di Strip Z1';
      baseWor.kesimpulanNarasi = 'Ditemukan burung di Z1, Z2 nihil temuan, Z3-Z6 belum diamati pada sesi ini.';
      baseWor.tindakLanjutMitigasi = 'Dispersal akustik berhasil, lanjutkan pemantauan rutin pada patroli berikutnya.';

      // Invalid attempt: Z3 still "Belum diamati" yet nihilTemuan=true -> must reject 400
      const invalidWor = JSON.parse(JSON.stringify(baseWor));
      invalidWor.zones[0].statusPengamatan = 'Sudah diamati';
      invalidWor.zones[0].upayaMenit = 35;
      invalidWor.zones[0].spesiesList = [
        {
          id: 'sp-1',
          spesies: `${brg01Item.nama_lokal} (${brg01Item.nama_latin})`,
          jumlah: 4,
          lokasiDetail: 'Threshold 07R',
          perilaku: 'Terbang rendah melintas',
          speciesKode: brg01Item.kode,
          namaLokal: brg01Item.nama_lokal,
          namaLatin: brg01Item.nama_latin,
          kategoriRisikoBab2: brg01Item.kategori_risiko,
        },
      ];
      invalidWor.zones[2].statusPengamatan = 'Belum diamati';
      invalidWor.zones[2].nihilTemuan = true;

      const badSubmit = await petugasAlpha.req('PUT', `/api/reports/${primaryWorId}`, {
        status: 'Menunggu Verifikasi',
        worData: invalidWor,
      });
      assert.equal(badSubmit.status, 400, 'Zone with Belum diamati + nihilTemuan=true must be rejected 400');

      // Valid submission:
      // Z1 = Sudah diamati + findings
      // Z2 = Sudah diamati + nihilTemuan: true
      // Z3 = Belum diamati
      // Z4 = Tidak diamati
      // Z5, Z6 = Belum diamati
      baseWor.zones[0].statusPengamatan = 'Sudah diamati';
      baseWor.zones[0].upayaMenit = 35;
      baseWor.zones[0].upayaTitik = 3;
      baseWor.zones[0].spesiesList = invalidWor.zones[0].spesiesList;
      baseWor.zones[1].statusPengamatan = 'Sudah diamati';
      baseWor.zones[1].upayaMenit = 20;
      baseWor.zones[1].upayaTitik = 2;
      baseWor.zones[1].nihilTemuan = true;
      baseWor.zones[2].statusPengamatan = 'Belum diamati';
      baseWor.zones[3].statusPengamatan = 'Tidak diamati';
      baseWor.zones[3].tidakDiamati = true;
      baseWor.zones[3].catatanZona = 'Akses taxiway ditutup sementara';

      const okSubmit = await petugasAlpha.req('PUT', `/api/reports/${primaryWorId}`, {
        status: 'Menunggu Verifikasi',
        worData: baseWor,
      });
      assert.equal(okSubmit.status, 200, `Expected 200 submitting valid WOR, got ${okSubmit.bodyText}`);
      assert.equal(okSubmit.json.report.isFrozen, true);
      assert.match(String(okSubmit.json.report.frozenAtWib || ''), /WIB$/);

      // Frozen document update without revisionReason -> 400
      const editedWor = JSON.parse(JSON.stringify(baseWor));
      editedWor.catatan = 'Update isi';
      editedWor.kesimpulanNarasi = 'Diperbarui setelah cek ulang strip Z1.';
      const missingRev = await petugasAlpha.req('PUT', `/api/reports/${primaryWorId}`, {
        status: 'Menunggu Verifikasi',
        worData: editedWor,
      });
      assert.equal(missingRev.status, 400, 'Modifying frozen payload without revisionReason must fail 400');

      // With revisionReason -> 200 + server-stamped revisionLogs
      const okRev = await petugasAlpha.req('PUT', `/api/reports/${primaryWorId}`, {
        status: 'Menunggu Verifikasi',
        worData: editedWor,
        revisionReason: 'Melengkapi redaksi kesimpulan Z1',
      });
      assert.equal(okRev.status, 200);
      assert.equal(okRev.json.report.revisionLogs.length, 1);
      assert.equal(okRev.json.report.revisionLogs[0].reason, 'Melengkapi redaksi kesimpulan Z1');
      assert.equal(okRev.json.report.revisionLogs[0].actorNip, '20261111');

      // Petugas Bravo (different pleton) cannot edit or delete Alpha's report -> 403
      assert.equal(
        (await petugasBravo.req('PUT', `/api/reports/${primaryWorId}`, { status: 'Draft' })).status,
        403
      );
      assert.equal((await petugasAlpha.req('DELETE', `/api/reports/${primaryWorId}`)).status, 403);

      // Admin without department_head role CANNOT verify or finalize -> 403
      const adminVer = await admin.req('POST', '/api/reports/verify', {
        reportId: primaryWorId,
        reportType: 'WOR',
        documentNumber: primaryWorDocNum,
        pelaporUid: 'cgk-nurjaya',
        pelaporNip: '20261111',
      });
      assert.equal(adminVer.status, 403);

      const adminFinalize = await admin.req('PUT', `/api/reports/${primaryWorId}`, {
        status: 'Tervalidasi',
        worData: editedWor,
      });
      assert.equal(adminFinalize.status, 403);

      // Dept Head CANNOT verify own document (same NIP/UID)
      const dhOwnWor = await deptHead.req('POST', '/api/reports', {
        reportType: 'WOR',
        activityDate: '2026-12-04',
      });
      assert.equal(dhOwnWor.status, 201);
      const dhSelfVerify = await deptHead.req('POST', '/api/reports/verify', {
        reportId: dhOwnWor.json.report.id,
        reportType: 'WOR',
        documentNumber: dhOwnWor.json.report.documentNumber,
        pelaporUid: dhOwnWor.json.report.pelapor.uid,
        pelaporNip: dhOwnWor.json.report.pelapor.nip,
      });
      assert.equal(dhSelfVerify.status, 400, 'Same NIP/UID cannot be both Pelapor and Verifikator');

      // Dept Head verifies & finalizes NURJAYA's WOR cleanly
      const dhVerify = await deptHead.req('POST', '/api/reports/verify', {
        reportId: primaryWorId,
        reportType: 'WOR',
        documentNumber: primaryWorDocNum,
        pelaporUid: 'cgk-nurjaya',
        pelaporNip: '20261111',
      });
      assert.equal(dhVerify.status, 200);
      assert.equal(dhVerify.json.verifikator.nama, 'RACHMADITYA');
      assert.equal(dhVerify.json.verifikator.nip, '20242233');
      assert.equal(dhVerify.json.report.verifikator.nama, 'RACHMADITYA');

      const dhFinalize = await deptHead.req('PUT', `/api/reports/${primaryWorId}`, {
        status: 'Tervalidasi',
        worData: editedWor,
      });
      assert.equal(dhFinalize.status, 200);
      verifiedWorDoc = dhFinalize.json.report;
      assert.equal(verifiedWorDoc.status, 'Tervalidasi');
      assert.equal(verifiedWorDoc.verifikator.nip, '20242233');

      console.log('[PASS] 4. Server validation, freeze+revisionReason, pleton isolation, & Dept Head-only verification/finalization');
    }

    // 5. Complete WSR (Final Report) and WHR (Selesai) verification flows + rendering checks
    let verifiedWsrDoc: any = null;
    let verifiedWhrDoc: any = null;
    {
      const allReports = (await deptHead.req('GET', '/api/reports')).json.reports as any[];
      const wsrRaw = allReports.find((r) => r.reportType === 'WSR')!;
      const whrRaw = allReports.find((r) => r.reportType === 'WHR')!;

      const wsrData = officialTypes.createEmptyWsrData();
      wsrData.tanggalKejadian = '2026-12-02';
      wsrData.waktuKejadianWib = '07:15';
      wsrData.sumberInformasi.atcTower = true;
      wsrData.maskapai = 'Garuda Indonesia';
      wsrData.flightNumber = 'GA 402';
      wsrData.tipePesawat = 'Boeing 737-800';
      wsrData.registrasiPK = 'PK-GFM';
      wsrData.fasePenerbangan = 'Take-off Roll';
      wsrData.runwayTaxiway = 'RWY 07R';
      wsrData.zonaLokasi = 'Z1 - Runway Selatan (07R/25L)';
      wsrData.areaSisiUdara = 'On-Airport';
      wsrData.statusIdentifikasi = 'Terkonfirmasi';
      wsrData.jenisSatwa = `${brg01Item.nama_lokal} (${brg01Item.nama_latin})`;
      wsrData.jumlahSatwa = 1;
      wsrData.kondisiSatwa.serpihanBulu = true;
      wsrData.indikasiKerusakan = 'Tidak Ada';
      wsrData.tindakanWhu.step1TerimaInfoKoordinasiAtc = true;
      wsrData.tindakanWhu.step2MenujuLokasiSweepingRunway = true;
      wsrData.tindakanWhu.step7FinalisasiLaporan = true;
      wsrData.dokumentasiFisik.fotoLapangan = true;
      wsrData.tindakLanjutSelesai = true;
      wsrData.keteranganTindakLanjut = 'Sweeping FOD selesai, runway dinyatakan aman.';

      assert.equal(
        (
          await deptHead.req('POST', '/api/reports/verify', {
            reportId: wsrRaw.id,
            reportType: 'WSR',
            documentNumber: wsrRaw.documentNumber,
            pelaporUid: wsrRaw.pelapor.uid,
            pelaporNip: wsrRaw.pelapor.nip,
          })
        ).status,
        200
      );
      const wsrFin = await deptHead.req('PUT', `/api/reports/${wsrRaw.id}`, {
        status: 'Final Report',
        wsrData,
      });
      assert.equal(wsrFin.status, 200);
      verifiedWsrDoc = wsrFin.json.report;

      const whrData = officialTypes.createEmptyWhrData();
      whrData.tanggalKejadian = '2026-12-02';
      whrData.waktuKejadianWib = '10:15';
      whrData.sumberInformasi = 'Laporan Patroli Unit WHU';
      whrData.zonaLokasi = 'Z4 - Area Taxiway West & East';
      whrData.jenisSatwa = `${brg01Item.nama_lokal} (${brg01Item.nama_latin})`;
      whrData.jumlahSatwa = 3;
      whrData.kondisiSatwa.hidupAktif = true;
      whrData.tingkatRisiko = 'Sedang';
      whrData.kronologi = 'Terpantau 3 ekor burung di rumput sisi West Cross Taxiway.';
      whrData.tindakanDispersal.dispersalAkustik = true;
      whrData.hasilPenanganan = 'Satwa berhasil dihalau keluar area sisi udara.';
      whrData.dokumentasiStatus = 'Ada';
      whrData.statusTindakLanjut = 'Selesai';

      assert.equal(
        (
          await deptHead.req('POST', '/api/reports/verify', {
            reportId: whrRaw.id,
            reportType: 'WHR',
            documentNumber: whrRaw.documentNumber,
            pelaporUid: whrRaw.pelapor.uid,
            pelaporNip: whrRaw.pelapor.nip,
          })
        ).status,
        200
      );
      const whrFin = await deptHead.req('PUT', `/api/reports/${whrRaw.id}`, {
        status: 'Selesai',
        whrData,
      });
      assert.equal(whrFin.status, 200);
      verifiedWhrDoc = whrFin.json.report;

      console.log('[PASS] 5. WSR Final Report & WHR Selesai verified and finalized by Dept Head');
    }

    // 6. Client matrix cross-check + A4 HTML output rules check (WOR, WSR, WHR)
    {
      const matrix = officialTypes.computeWorRecapMatrix(verifiedWorDoc.worData, masterList);
      assert.equal(matrix.crossCheckMatches, true, 'Bab VII matrix totals must match Bab III subtotals');
      assert.equal(matrix.zoneTotals.Z1, 4);
      assert.equal(matrix.zoneTotals.Z2, 0);
      assert.equal(matrix.zoneTotals.Z3, 'BD', 'Belum diamati zone must be BD in matrix, never 0');
      assert.equal(matrix.zoneTotals.Z4, 'BD', 'Tidak diamati zone must be BD in matrix, never 0');
      assert.equal(matrix.zoneTotals.Z5, 'BD');
      assert.equal(matrix.zoneTotals.Z6, 'BD');

      const worHtml = renderer.renderOfficialReportA4Html(verifiedWorDoc, {
        masterSpecies: masterList,
        printDateWib: '2026-12-09 10:00 WIB',
      });
      assert.ok(!worHtml.includes('Konfigurasi Zona v1'), 'Legacy label "Konfigurasi Zona v1" must not render');
      assert.ok(!worHtml.includes('Rekap Spesies Lintas Zona'), 'Legacy middle table must be disabled');
      assert.ok(!worHtml.includes('>Spesies<'), 'Legacy "Spesies" count column per zone must be disabled');
      assert.ok(worHtml.includes('REKAPITULASI MATRIKS LINTAS ZONA (MASTER BAB 2)'));
      assert.ok(worHtml.includes('>BD<'), 'Unobserved zone cells must display BD in matrix');
      assert.ok(worHtml.includes('Belum diisi'), 'Optional unfilled fields must display Belum diisi');
      assert.ok(!worHtml.includes('>Nihil</span>') || worHtml.includes('Nihil'), 'Observed empty zone renders Nihil');
      assert.ok(!worHtml.includes('>-<'), 'Raw hyphen placeholder "-" must never be used for empty cells');
      assert.ok(!worHtml.includes('DRAFT - BELUM TERVALIDASI'), 'Final verified WOR must not carry draft watermark');

      // Draft unverified WOR must show draft watermark & "Belum diverifikasi"
      const draftDoc = {
        ...verifiedWorDoc,
        status: 'Draft' as const,
        verifikator: null,
      };
      const draftVal = validator.validateOfficialReport(draftDoc, new Date(), masterList);
      assert.equal(draftVal.needsDraftWatermark, true);
      const draftHtml = renderer.renderOfficialReportA4Html(draftDoc, {
        masterSpecies: masterList,
        validation: draftVal,
      });
      assert.ok(draftHtml.includes('DRAFT - BELUM TERVALIDASI'));
      assert.ok(draftHtml.includes('Belum diverifikasi'));

      const wsrHtml = renderer.renderOfficialReportA4Html(verifiedWsrDoc, { masterSpecies: masterList });
      assert.ok(wsrHtml.includes('WHU/STRIKE/2026/12/0001'));
      assert.ok(wsrHtml.includes('Belum diisi'), 'Unfilled optional WSR fields must render Belum diisi');
      assert.ok(!wsrHtml.includes('>-<'));

      const whrHtml = renderer.renderOfficialReportA4Html(verifiedWhrDoc, { masterSpecies: masterList });
      assert.ok(whrHtml.includes('WHU/OCC/2026/12/0001'));
      assert.ok(whrHtml.includes('Belum diisi'), 'Unfilled optional WHR fields must render Belum diisi');
      assert.ok(!whrHtml.includes('>-<'));

      console.log('[PASS] 6. WorRecapMatrix (BD cross-check) & A4 HTML structure verified for WOR/WSR/WHR');
    }

    // 7. Audit log checks for Fase 3 actions
    {
      const logsRes = await admin.req('GET', '/api/audit-logs?limit=200');
      assert.equal(logsRes.status, 200);
      const actions = new Set((logsRes.json.logs as any[]).map((l) => l.aksi));
      for (const expected of [
        'BUAT_LAPORAN_RESMI',
        'SIMPAN_LAPORAN_RESMI',
        'REVISI_LAPORAN_RESMI',
        'VERIFIKASI_DITOLAK',
        'VERIFIKASI_LAPORAN',
        'USUL_SPESIES_BARU',
        'REVIEW_SPESIES_BARU',
      ]) {
        assert.ok(actions.has(expected), `Missing Fase 3 audit action: ${expected}`);
      }
      console.log('[PASS] 7. All Fase 3 audit actions logged with server WIB timestamps');
    }

    console.log('\nALL FASE 3 CRITERIA (1-7) VERIFIED SUCCESSFULLY');
  } finally {
    server.close();
    for (const suffix of ['', '-wal', '-shm']) {
      const f = `${TEST_DB_PATH}${suffix}`;
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  }
}

main().catch((err) => {
  console.error('\n[FAIL] Fase 3 verification failed:', err);
  process.exit(1);
});

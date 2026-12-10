import crypto from 'crypto';
import {
  AuthUserRow,
  computeDinasAktif,
  getAuthDb,
  getWibPartsFull,
  isValidIsoDate,
  normalizeNik,
} from './authDb';
import {
  CustomSpeciesReviewItem,
  MASTER_BURUNG_BAB2_SEED,
  MasterBurungBab2Item,
  OfficialReportSettings,
  sortMasterSpeciesAlphabetical,
} from '../src/data/masterBurungBab2';
import {
  OfficialDocCode,
  OfficialReportDocument,
  OfficialReportRevisionLog,
  OfficialReportStatus,
  OfficialReportType,
  OfficialVerifier,
  PatrolTimingState,
  WeatherSnapshot,
  WhrReportData,
  WorReportData,
  WsrReportData,
  computeWorRecapMatrix,
  computeWorSummary,
  createEmptyPatrolTiming,
  createEmptyWhrData,
  createEmptyWorData,
  createEmptyWsrData,
  getDocCodeForReportType,
} from '../src/types/officialReports';

const FINAL_STATUSES = new Set<OfficialReportStatus>(['Tervalidasi', 'Final Report', 'Selesai']);
const FREEZE_STATUSES = new Set<OfficialReportStatus>([
  'Menunggu Verifikasi',
  'Preliminary Report',
  'Tervalidasi',
  'Final Report',
  'Selesai',
]);

const ALLOWED_STATUSES_BY_TYPE: Record<OfficialReportType, Set<OfficialReportStatus>> = {
  WOR: new Set(['Draft', 'Menunggu Verifikasi', 'Tervalidasi']),
  WSR: new Set(['Draft', 'Initial Report', 'Preliminary Report', 'Final Report']),
  WHR: new Set(['Draft', 'Menunggu Verifikasi', 'Selesai', 'Dalam Monitoring', 'Perlu Tindak Lanjut']),
};

export function isServerReportFinalStatus(status: OfficialReportStatus): boolean {
  return FINAL_STATUSES.has(status);
}

export function formatServerOfficialDocumentNumber(
  docCode: OfficialDocCode,
  yearMonth: string,
  seq: number
): string {
  const [yyyy, mm] = yearMonth.split('-');
  const seqPadded = String(Math.max(1, seq)).padStart(4, '0');
  return `WHU/${docCode}/${yyyy}/${mm}/${seqPadded}`;
}

export function listMasterBurungBab2Server(): MasterBurungBab2Item[] {
  const db = getAuthDb();
  const rows = db.prepare(`SELECT * FROM master_burung_bab2 ORDER BY no_bab2 ASC`).all() as any[];
  const mapped: MasterBurungBab2Item[] = rows.map((r) => ({
    kode: String(r.kode),
    no_bab2: Number(r.no_bab2),
    nama_latin: String(r.nama_latin),
    nama_lokal: String(r.nama_lokal),
    likelihood: String(r.likelihood),
    level_kemungkinan: String(r.level_kemungkinan),
    konsekuensi: String(r.konsekuensi),
    level_dampak: Number(r.level_dampak),
    skor_risiko: Number(r.skor_risiko),
    kategori_risiko: String(r.kategori_risiko),
    ejaan_perlu_verifikasi: String(r.ejaan_perlu_verifikasi || ''),
    aktif: Boolean(r.aktif),
    updatedAt: r.updated_at ? String(r.updated_at) : undefined,
    updatedBy: r.updated_by ? String(r.updated_by) : undefined,
  }));
  return sortMasterSpeciesAlphabetical(mapped);
}

export function importMasterBurungBab2SeedServer(actorName: string): MasterBurungBab2Item[] {
  const db = getAuthDb();
  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    const stmt = db.prepare(`
      INSERT INTO master_burung_bab2 (
        kode, no_bab2, nama_latin, nama_lokal, likelihood, level_kemungkinan,
        konsekuensi, level_dampak, skor_risiko, kategori_risiko, ejaan_perlu_verifikasi,
        aktif, updated_at, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(kode) DO UPDATE SET
        no_bab2 = excluded.no_bab2,
        nama_latin = excluded.nama_latin,
        nama_lokal = excluded.nama_lokal,
        likelihood = excluded.likelihood,
        level_kemungkinan = excluded.level_kemungkinan,
        konsekuensi = excluded.konsekuensi,
        level_dampak = excluded.level_dampak,
        skor_risiko = excluded.skor_risiko,
        kategori_risiko = excluded.kategori_risiko,
        ejaan_perlu_verifikasi = excluded.ejaan_perlu_verifikasi,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by
    `);
    for (const sp of MASTER_BURUNG_BAB2_SEED) {
      stmt.run(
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
        actorName
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
  return listMasterBurungBab2Server();
}

export function updateMasterBurungBab2ItemServer(
  kode: string,
  updates: Partial<MasterBurungBab2Item>,
  actorName: string
): MasterBurungBab2Item | null {
  const db = getAuthDb();
  const existing = db.prepare(`SELECT * FROM master_burung_bab2 WHERE kode = ?`).get(kode) as any;
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  const nextAktif = typeof updates.aktif === 'boolean' ? (updates.aktif ? 1 : 0) : Number(existing.aktif);
  db.prepare(`
    UPDATE master_burung_bab2
    SET aktif = ?, updated_at = ?, updated_by = ?
    WHERE kode = ?
  `).run(nextAktif, nowIso, actorName, kode);
  const updated = db.prepare(`SELECT * FROM master_burung_bab2 WHERE kode = ?`).get(kode) as any;
  return {
    kode: String(updated.kode),
    no_bab2: Number(updated.no_bab2),
    nama_latin: String(updated.nama_latin),
    nama_lokal: String(updated.nama_lokal),
    likelihood: String(updated.likelihood),
    level_kemungkinan: String(updated.level_kemungkinan),
    konsekuensi: String(updated.konsekuensi),
    level_dampak: Number(updated.level_dampak),
    skor_risiko: Number(updated.skor_risiko),
    kategori_risiko: String(updated.kategori_risiko),
    ejaan_perlu_verifikasi: String(updated.ejaan_perlu_verifikasi || ''),
    aktif: Boolean(updated.aktif),
    updatedAt: updated.updated_at ? String(updated.updated_at) : undefined,
    updatedBy: updated.updated_by ? String(updated.updated_by) : undefined,
  };
}

export function listCustomSpeciesReviewsServer(): CustomSpeciesReviewItem[] {
  const db = getAuthDb();
  const rows = db.prepare(`SELECT * FROM custom_species_reviews ORDER BY created_at_iso DESC`).all() as any[];
  return rows.map((r) => ({
    id: String(r.id),
    namaInput: String(r.nama_input),
    namaNormalized: String(r.nama_normalized),
    reportId: String(r.report_id),
    documentNumber: String(r.document_number),
    reportType: String(r.report_type) as OfficialReportType,
    pelaporNama: String(r.pelapor_nama),
    pelaporNip: String(r.pelapor_nip),
    pleton: String(r.pleton),
    statusReview: (r.status_review || 'Menunggu review admin') as CustomSpeciesReviewItem['statusReview'],
    catatanAdmin: r.catatan_admin ? String(r.catatan_admin) : undefined,
    createdAtIso: String(r.created_at_iso),
    reviewedAtIso: r.reviewed_at_iso ? String(r.reviewed_at_iso) : undefined,
    reviewedBy: r.reviewed_by ? String(r.reviewed_by) : undefined,
  }));
}

export function createCustomSpeciesReviewServer(
  params: {
    namaInput: string;
    reportId: string;
    documentNumber: string;
    reportType: OfficialReportType;
  },
  actor: AuthUserRow
): CustomSpeciesReviewItem {
  const db = getAuthDb();
  const clean = params.namaInput.trim();
  const nowIso = new Date().toISOString();
  const id = `revsp-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const pelaporNip = actor.nip_laporan || actor.nik || '';
  db.prepare(`
    INSERT INTO custom_species_reviews (
      id, nama_input, nama_normalized, report_id, document_number, report_type,
      pelapor_nama, pelapor_nip, pleton, status_review, created_at_iso
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu review admin', ?)
  `).run(
    id,
    clean,
    clean.toLowerCase(),
    params.reportId,
    params.documentNumber,
    params.reportType,
    actor.nama,
    pelaporNip,
    actor.pleton,
    nowIso
  );
  return {
    id,
    namaInput: clean,
    namaNormalized: clean.toLowerCase(),
    reportId: params.reportId,
    documentNumber: params.documentNumber,
    reportType: params.reportType,
    pelaporNama: actor.nama,
    pelaporNip,
    pleton: actor.pleton,
    statusReview: 'Menunggu review admin',
    createdAtIso: nowIso,
  };
}

export function reviewCustomSpeciesServer(
  id: string,
  statusReview: 'Disetujui' | 'Ditolak',
  catatanAdmin: string | undefined,
  actorName: string
): CustomSpeciesReviewItem | null {
  const db = getAuthDb();
  const existing = db.prepare(`SELECT * FROM custom_species_reviews WHERE id = ?`).get(id) as any;
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE custom_species_reviews
    SET status_review = ?, catatan_admin = ?, reviewed_at_iso = ?, reviewed_by = ?
    WHERE id = ?
  `).run(statusReview, catatanAdmin || null, nowIso, actorName, id);
  const updated = db.prepare(`SELECT * FROM custom_species_reviews WHERE id = ?`).get(id) as any;
  return {
    id: String(updated.id),
    namaInput: String(updated.nama_input),
    namaNormalized: String(updated.nama_normalized),
    reportId: String(updated.report_id),
    documentNumber: String(updated.document_number),
    reportType: String(updated.report_type) as OfficialReportType,
    pelaporNama: String(updated.pelapor_nama),
    pelaporNip: String(updated.pelapor_nip),
    pleton: String(updated.pleton),
    statusReview: updated.status_review as CustomSpeciesReviewItem['statusReview'],
    catatanAdmin: updated.catatan_admin ? String(updated.catatan_admin) : undefined,
    createdAtIso: String(updated.created_at_iso),
    reviewedAtIso: updated.reviewed_at_iso ? String(updated.reviewed_at_iso) : undefined,
    reviewedBy: updated.reviewed_by ? String(updated.reviewed_by) : undefined,
  };
}

export function getOfficialReportSettingsServer(): OfficialReportSettings {
  const db = getAuthDb();
  const row = db.prepare(`SELECT * FROM official_report_settings WHERE id = 'default'`).get() as any;
  return {
    id: 'default',
    weatherExpiryMinutes: Number(row?.weather_expiry_minutes) > 0 ? Number(row.weather_expiry_minutes) : 60,
    worPeriodicIntervalMinutes:
      Number(row?.wor_periodic_interval_minutes) > 0 ? Number(row.wor_periodic_interval_minutes) : 30,
    updatedAtIso: String(row?.updated_at_iso || ''),
    updatedBy: String(row?.updated_by || 'Sistem Default'),
  };
}

export function updateOfficialReportSettingsServer(
  updates: { weatherExpiryMinutes?: number; worPeriodicIntervalMinutes?: number },
  actorName: string
): OfficialReportSettings {
  const db = getAuthDb();
  const cur = getOfficialReportSettingsServer();
  const nextExp = Math.max(10, Math.min(360, Number(updates.weatherExpiryMinutes) || cur.weatherExpiryMinutes));
  const nextPer = Math.max(
    5,
    Math.min(180, Number(updates.worPeriodicIntervalMinutes) || cur.worPeriodicIntervalMinutes)
  );
  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE official_report_settings
    SET weather_expiry_minutes = ?, wor_periodic_interval_minutes = ?, updated_at_iso = ?, updated_by = ?
    WHERE id = 'default'
  `).run(nextExp, nextPer, nowIso, actorName);
  return getOfficialReportSettingsServer();
}

function mapReportRow(row: any): OfficialReportDocument | null {
  if (!row) return null;
  const pelapor = JSON.parse(row.pelapor_json || '{}');
  const verifikator = row.verifikator_json ? JSON.parse(row.verifikator_json) : null;
  const payload = JSON.parse(row.payload_json || '{}');
  const frozenData = row.frozen_data_json ? JSON.parse(row.frozen_data_json) : undefined;
  const revisionLogs = JSON.parse(row.revision_logs_json || '[]');

  return {
    id: String(row.id),
    reportType: String(row.report_type) as OfficialReportType,
    docCode: String(row.doc_code) as OfficialDocCode,
    documentNumber: String(row.document_number),
    yearMonth: String(row.year_month),
    sequenceNumber: Number(row.sequence_number),
    status: String(row.status) as OfficialReportStatus,
    createdAtIso: String(row.created_at_iso),
    updatedAtIso: String(row.updated_at_iso),
    waktuLaporanWib: String(row.waktu_laporan_wib),
    pelapor,
    verifikator,
    pleton: String(row.pleton || ''),
    created_by_uid: String(row.created_by_uid),
    worData: payload.worData,
    wsrData: payload.wsrData,
    whrData: payload.whrData,
    isFrozen: Boolean(row.is_frozen),
    frozenAtIso: row.frozen_at_iso ? String(row.frozen_at_iso) : undefined,
    frozenAtWib: row.frozen_at_wib ? String(row.frozen_at_wib) : undefined,
    frozenData,
    revisionLogs: Array.isArray(revisionLogs) ? revisionLogs : [],
  };
}

export function getOfficialReportByIdServer(id: string): OfficialReportDocument | null {
  const db = getAuthDb();
  const row = db.prepare(`SELECT * FROM official_reports WHERE id = ?`).get(id);
  return mapReportRow(row);
}

export function listOfficialReportsForActorServer(actor: AuthUserRow): OfficialReportDocument[] {
  const db = getAuthDb();
  if (actor.peran.includes('admin') || actor.peran.includes('department_head')) {
    const rows = db.prepare(`SELECT * FROM official_reports ORDER BY updated_at_iso DESC`).all() as any[];
    return rows.map(mapReportRow).filter(Boolean) as OfficialReportDocument[];
  }

  const allowedPletons = new Set<string>();
  if (actor.pleton) allowedPletons.add(actor.pleton);
  try {
    const dinas = computeDinasAktif(actor);
    if (dinas.pletonBertugas && dinas.currentUserDuty?.sedangBerdinas) {
      allowedPletons.add(dinas.pletonBertugas);
    }
  } catch {
    // ignore dinas lookup issue
  }

  const rows = db.prepare(`SELECT * FROM official_reports ORDER BY updated_at_iso DESC`).all() as any[];
  return rows
    .map(mapReportRow)
    .filter((doc): doc is OfficialReportDocument => {
      if (!doc) return false;
      if (doc.created_by_uid === actor.id) return true;
      if (doc.pelapor?.uid === actor.id) return true;
      if (doc.pleton && allowedPletons.has(doc.pleton)) return true;
      return false;
    });
}

function parseWibTs(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const cleanTime = timeStr && /^\d{2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : '00:00';
  const parsed = Date.parse(`${dateStr}T${cleanTime}:00+07:00`);
  return Number.isNaN(parsed) ? null : parsed;
}

function toMins(hhmm?: string): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function checkWeatherContradictionsServer(
  weatherDesc: string,
  visibilityText: string,
  snapshot: WeatherSnapshot | null | undefined,
  contradictions: string[],
  missingFields: string[]
) {
  const combinedWeather = `${weatherDesc || ''} ${snapshot?.kondisiCuaca || ''}`.toLowerCase();
  const visRaw = `${visibilityText || ''} ${snapshot?.jarakPandangText || ''}`.trim().toLowerCase();

  if (snapshot?.sumber === 'Manual' && !snapshot.alasanManual?.trim()) {
    missingFields.push('Alasan pengisian cuaca manual (wajib karena bukan dari METAR WIII/BMKG)');
  }

  if (
    snapshot?.suhuC !== null &&
    snapshot?.suhuC !== undefined &&
    Number.isFinite(snapshot.suhuC) &&
    (snapshot.suhuC < 5 || snapshot.suhuC > 55)
  ) {
    contradictions.push(
      `Kontradiksi cuaca: Suhu ${snapshot.suhuC}°C berada di luar rentang realistis operasional CGK (5°C–55°C).`
    );
  }

  if (visRaw) {
    const kmMatch = visRaw.match(/(\d+(?:[.,]\d+)?)\s*km/);
    const mMatch = visRaw.match(/(\d+)\s*m(?!\w)/);
    let visMeters: number | null = null;
    if (kmMatch) visMeters = Number(kmMatch[1].replace(',', '.')) * 1000;
    else if (mMatch) visMeters = Number(mMatch[1]);

    if (
      visMeters !== null &&
      /kabut tebal|dense fog|\bfog\b|badai petir|hujan lebat/.test(combinedWeather) &&
      visMeters >= 10000
    ) {
      contradictions.push(
        'Kontradiksi cuaca: Kondisi Kabut Tebal/Hujan Lebat/Badai tidak konsisten dengan jarak pandang >= 10 km.'
      );
    }
    if (
      visMeters !== null &&
      /\bcerah\b|\bclear\b|\bcavok\b/.test(combinedWeather) &&
      !/kabut|hujan|fog|mist|haze|asap/.test(combinedWeather) &&
      visMeters < 1000
    ) {
      contradictions.push(
        'Kontradiksi cuaca: Kondisi Cerah/Clear tidak konsisten dengan jarak pandang < 1 km.'
      );
    }
  }
}

export function validateOfficialReportServer(
  doc: OfficialReportDocument,
  nowDate: Date = new Date(),
  masterSpecies: MasterBurungBab2Item[] = listMasterBurungBab2Server()
): { missingFields: string[]; contradictions: string[]; valid: boolean } {
  const missingFields: string[] = [];
  const contradictions: string[] = [];
  const nowMs = nowDate.getTime();
  const todayWib = getWibPartsFull(nowDate).dateWib;

  if (!doc.documentNumber || !/^WHU\/(PATROL|STRIKE|OCC)\/\d{4}\/\d{2}\/\d{4}$/.test(doc.documentNumber)) {
    missingFields.push('Nomor Dokumen resmi (WHU/<KODE>/<TAHUN>/<BULAN>/<URUT>)');
  }
  if (!doc.pelapor?.nama?.trim() || doc.pelapor.nama.trim().toLowerCase() === 'petugas whu') {
    missingFields.push('Nama Pelapor dari akun login aktif');
  }
  if (!doc.pelapor?.nip?.trim()) {
    missingFields.push('NIP / NIK Pelapor dari akun login aktif');
  }
  if (!doc.waktuLaporanWib?.trim()) {
    missingFields.push('Waktu Laporan (WIB)');
  }

  if (doc.verifikator) {
    if (!doc.verifikator.nama?.trim() || !doc.verifikator.nip?.trim()) {
      contradictions.push('Data Verifikator Department Head tidak lengkap.');
    }
    const pNip = normalizeNik(doc.pelapor?.nip);
    const vNip = normalizeNik(doc.verifikator.nip);
    if ((pNip && vNip && pNip === vNip) || (doc.verifikator.uid && doc.verifikator.uid === doc.pelapor?.uid)) {
      contradictions.push('Satu NIP/akun tidak boleh menjadi Pelapor dan Verifikator sekaligus pada satu dokumen.');
    }
  }

  const wm = doc.waktuLaporanWib?.match(/(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/);
  const reportTimeMs = wm ? parseWibTs(wm[1], wm[2]) : null;

  if (doc.reportType === 'WOR') {
    const wor = doc.worData;
    if (!wor) {
      missingFields.push('Data formulir WOR');
    } else {
      if (!wor.tanggalPatroli) missingFields.push('Tanggal Patroli');
      if (!wor.shiftDinas) missingFields.push('Shift Dinas');
      if (!wor.pleton?.trim()) missingFields.push('Pleton');
      if (!wor.waktuPatroliMulai) missingFields.push('Waktu Mulai Patroli (WIB)');
      if (!wor.waktuPatroliSelesai) missingFields.push('Waktu Selesai Patroli (WIB)');
      if (wor.durasiPatroliMenit === null || wor.durasiPatroliMenit <= 0) {
        missingFields.push('Durasi Patroli (menit)');
      }
      if (wor.patrolTiming) {
        if (wor.patrolTiming.status === 'berjalan' || wor.patrolTiming.status === 'jeda') {
          contradictions.push('Patroli belum diselesaikan — selesaikan patroli sebelum pengajuan.');
        }
        if (wor.patrolTiming.diLuarJamDinas && !wor.patrolTiming.diLuarJamDinasAlasan?.trim()) {
          missingFields.push('Alasan tertulis patroli di luar jam dinas');
        }
      }
      if (!wor.kendaraanUnit || wor.kendaraanUnit.mode === 'unfilled') {
        missingFields.push('Kendaraan / Unit Patroli');
      }
      if (!wor.personelBertugas || wor.personelBertugas.length === 0) {
        missingFields.push('Personel Bertugas');
      }

      const firstSnap = wor.weatherSnapshots?.[0] || null;
      const hasWeatherData =
        (wor.kondisiCuaca && wor.kondisiCuaca.mode !== 'unfilled') ||
        Boolean(firstSnap && firstSnap.available && firstSnap.kondisiCuaca);
      if (!hasWeatherData) missingFields.push('Kondisi Cuaca');
      if ((!wor.jarakPandang || wor.jarakPandang.mode === 'unfilled') && !firstSnap?.jarakPandangText) {
        missingFields.push('Jarak Pandang (Visibility)');
      }

      for (const snap of wor.weatherSnapshots || []) {
        checkWeatherContradictionsServer(
          wor.kondisiCuaca?.value || '',
          wor.jarakPandang?.value || '',
          snap,
          contradictions,
          missingFields
        );
      }
      if ((wor.weatherSnapshots || []).length === 0) {
        checkWeatherContradictionsServer(
          wor.kondisiCuaca?.value || '',
          wor.jarakPandang?.value || '',
          null,
          contradictions,
          missingFields
        );
      }

      const hasHabitatInfo =
        (wor.statusHabitatGenanganVegetasi && wor.statusHabitatGenanganVegetasi.mode !== 'unfilled') ||
        (wor.kondisiVegetasiRumput && wor.kondisiVegetasiRumput.mode !== 'unfilled') ||
        (wor.kondisiDrainaseGenangan && wor.kondisiDrainaseGenangan.mode !== 'unfilled');
      if (!hasHabitatInfo) {
        missingFields.push('Monitoring Habitat / Vegetasi / Drainase');
      }

      if (wor.tanggalPatroli) {
        if (wor.tanggalPatroli > todayWib) {
          contradictions.push('Tanggal Patroli tidak boleh berada di masa depan.');
        }
        const pStart = parseWibTs(wor.tanggalPatroli, wor.waktuPatroliMulai || '00:00');
        if (pStart !== null && pStart > nowMs + 120_000) {
          contradictions.push('Waktu Mulai Patroli melebihi waktu server saat ini.');
        }
      }

      const mStart = toMins(wor.waktuPatroliMulai);
      const mEnd = toMins(wor.waktuPatroliSelesai);
      if (mStart !== null && mEnd !== null && wor.shiftDinas === 'Dinas Pagi' && mEnd < mStart) {
        contradictions.push('Pada Dinas Pagi, Waktu Selesai Patroli tidak boleh lebih awal dari Waktu Mulai.');
      }

      const summary = computeWorSummary(wor);
      if (summary.observedZoneCount === 0) {
        missingFields.push('Minimal 1 zona berstatus "Sudah diamati"');
      }

      (wor.zones || []).forEach((z) => {
        const zoneCount = (z.spesiesList || []).reduce((acc, s) => acc + (Number(s.jumlah) || 0), 0);
        (z.spesiesList || []).forEach((item) => {
          const qty = Number(item.jumlah);
          if (!Number.isInteger(qty) || qty < 1) {
            contradictions.push(`${z.zoneCode} (${item.spesies || 'Spesies'}): Jumlah satwa wajib bilangan bulat >= 1.`);
          }
          if (item.isUnregistered && !item.spesies?.trim()) {
            missingFields.push(`${z.zoneCode}: Nama jenis satwa manual belum diketik.`);
          }
        });

        if (z.statusPengamatan === 'Tidak diamati' || z.tidakDiamati) {
          if (zoneCount > 0) {
            contradictions.push(`${z.zoneCode}: Ditandai "Tidak diamati" namun memiliki ${zoneCount} ekor temuan.`);
          }
        } else if (z.statusPengamatan === 'Belum diamati') {
          if (z.nihilTemuan) {
            contradictions.push(`${z.zoneCode}: Status masih "Belum diamati" sehingga tidak boleh dinyatakan "Nihil temuan".`);
          }
          if (zoneCount > 0) {
            contradictions.push(`${z.zoneCode}: Memiliki temuan (${zoneCount} ekor) tetapi status masih "Belum diamati".`);
          }
        } else {
          if (z.nihilTemuan && zoneCount > 0) {
            contradictions.push(`${z.zoneCode}: Ditandai "Nihil temuan" namun terdapat ${zoneCount} ekor satwa.`);
          }
          if (!z.nihilTemuan && zoneCount === 0) {
            missingFields.push(`${z.zoneCode}: Isi temuan spesies atau pilih "Nyatakan Nihil".`);
          }
          if (z.upayaMenit === null || z.upayaMenit < 0) {
            missingFields.push(`${z.zoneCode}: Durasi upaya pengamatan (menit)`);
          }
        }
      });

      const matrix = computeWorRecapMatrix(wor, masterSpecies);
      if (!matrix.crossCheckMatches) {
        contradictions.push('Ketidaksesuaian subtotal Bab III dengan matriks Rekapitulasi Bab VII.');
      }

      if (wor.selectiveLethal.status === 'unselected') {
        missingFields.push('Status Tindakan Selective Lethal');
      } else if (wor.selectiveLethal.status === 'dilakukan') {
        if (!wor.selectiveLethal.spesies.trim()) missingFields.push('Spesies Tindakan Selective Lethal');
        if (
          wor.selectiveLethal.jumlah === null ||
          !Number.isInteger(Number(wor.selectiveLethal.jumlah)) ||
          wor.selectiveLethal.jumlah <= 0
        ) {
          missingFields.push('Jumlah ekor Selective Lethal (>= 1)');
        }
        if (!wor.selectiveLethal.metode.trim()) missingFields.push('Metode Selective Lethal');
      }

      if (wor.nihilTemuanKeseluruhan) {
        if (summary.unobservedZoneCount > 0) {
          contradictions.push(`Kesimpulan "Nihil Temuan" tidak sah karena masih ada ${summary.unobservedZoneCount} zona "Belum diamati".`);
        }
        if (summary.totalIndividuObserved > 0) {
          contradictions.push(`Kesimpulan "Nihil Temuan" bertentangan dengan total ${summary.totalIndividuObserved} ekor.`);
        }
      }
      if (!wor.nihilTemuanKeseluruhan && !wor.kesimpulanNarasi.trim()) {
        missingFields.push('Kesimpulan Patroli');
      }
      if (!wor.tindakLanjutMitigasi.trim() && summary.totalIndividuObserved > 0) {
        missingFields.push('Tindak Lanjut / Mitigasi');
      }
    }
  } else if (doc.reportType === 'WSR') {
    const wsr = doc.wsrData;
    if (!wsr) {
      missingFields.push('Data formulir WSR');
    } else {
      if (!wsr.tanggalKejadian) missingFields.push('Tanggal Kejadian');
      if (!wsr.waktuKejadianWib) missingFields.push('Waktu Kejadian (WIB)');
      if (wsr.tanggalKejadian) {
        if (wsr.tanggalKejadian > todayWib) contradictions.push('Tanggal Kejadian Strike berada di masa depan.');
        const strikeMs = parseWibTs(wsr.tanggalKejadian, wsr.waktuKejadianWib || '00:00');
        if (strikeMs !== null && strikeMs > nowMs + 120_000) contradictions.push('Waktu Kejadian Strike berada di masa depan.');
        if (reportTimeMs !== null && strikeMs !== null && reportTimeMs < strikeMs) {
          contradictions.push('Waktu Laporan (WIB) tidak boleh lebih awal dari Waktu Kejadian Strike.');
        }
      }
      if (wsr.weatherSnapshot) {
        checkWeatherContradictionsServer(
          wsr.weatherSnapshot.kondisiCuaca,
          wsr.weatherSnapshot.jarakPandangText,
          wsr.weatherSnapshot,
          contradictions,
          missingFields
        );
      }
      const hasSource =
        wsr.sumberInformasi.atcTower ||
        wsr.sumberInformasi.pilot ||
        wsr.sumberInformasi.groundHandling ||
        wsr.sumberInformasi.patroliWhu ||
        (wsr.sumberInformasi.lainnyaChecked && Boolean(wsr.sumberInformasi.lainnyaText.trim()));
      if (!hasSource) missingFields.push('Sumber Informasi');
      if (wsr.sumberInformasi.lainnyaChecked && !wsr.sumberInformasi.lainnyaText.trim()) {
        missingFields.push('Rincian Sumber Informasi Lainnya');
      }
      if (!wsr.maskapai.trim()) missingFields.push('Maskapai');
      if (!wsr.flightNumber.trim()) missingFields.push('Flight Number');
      if (!wsr.tipePesawat.trim()) missingFields.push('Tipe Pesawat');
      if (!wsr.registrasiPK.trim()) missingFields.push('Registrasi (PK)');
      if (!wsr.fasePenerbangan.trim()) missingFields.push('Fase Penerbangan');
      if (!wsr.runwayTaxiway.trim()) missingFields.push('Runway / Taxiway');
      if (!wsr.zonaLokasi.trim()) missingFields.push('Zona / Lokasi Kejadian');
      if (!wsr.areaSisiUdara) missingFields.push('Klasifikasi Area');
      if (!wsr.statusIdentifikasi) missingFields.push('Status Identifikasi Satwa');

      const anyPhys =
        wsr.kondisiSatwa.bangkaiUtuh ||
        wsr.kondisiSatwa.serpihanBulu ||
        wsr.kondisiSatwa.darahJejak ||
        wsr.kondisiSatwa.satwaHidupTerlihat;
      const anyCond = anyPhys || wsr.kondisiSatwa.tidakDitemukanBuktiFisik;
      if (!anyCond) missingFields.push('Kondisi / Bukti Satwa');
      if (
        wsr.kondisiSatwa.tidakDitemukanBuktiFisik &&
        (wsr.kondisiSatwa.bangkaiUtuh || wsr.kondisiSatwa.serpihanBulu || wsr.kondisiSatwa.darahJejak)
      ) {
        contradictions.push('Kontradiksi bukti satwa.');
      }
      if (anyPhys && !wsr.jenisSatwa.trim() && wsr.statusIdentifikasi !== 'Belum Teridentifikasi') {
        missingFields.push('Jenis Satwa');
      }
      if (wsr.statusIdentifikasi === 'Terkonfirmasi' && !wsr.jenisSatwa.trim()) {
        contradictions.push('Status Terkonfirmasi wajib disertai Jenis Satwa.');
      }
      if (
        wsr.jumlahSatwa !== null &&
        (!Number.isInteger(Number(wsr.jumlahSatwa)) || Number(wsr.jumlahSatwa) < 1)
      ) {
        contradictions.push('Jumlah satwa pada WSR wajib bilangan bulat >= 1.');
      }
      if (!wsr.indikasiKerusakan) {
        missingFields.push('Indikasi Kerusakan Pesawat');
      } else if (wsr.indikasiKerusakan === 'Ada' && !wsr.bagianKerusakan.trim()) {
        missingFields.push('Bagian Kerusakan Pesawat');
      } else if (wsr.indikasiKerusakan === 'Tidak Ada' && wsr.bagianKerusakan.trim()) {
        contradictions.push('Indikasi Kerusakan Tidak Ada tidak boleh mengisi Bagian Kerusakan.');
      }
      const anyDok =
        wsr.dokumentasiFisik.fotoLapangan ||
        wsr.dokumentasiFisik.fotoSampel ||
        wsr.dokumentasiFisik.rekamanKoordinat ||
        wsr.dokumentasiFisik.beritaAcaraAirlineAmc;
      if (doc.status === 'Final Report' || wsr.tindakLanjutSelesai) {
        if (!anyDok) missingFields.push('Bukti Dokumentasi Fisik (wajib untuk Final Report)');
        if (!wsr.tindakLanjutSelesai) missingFields.push('Status Penyelesaian Tindak Lanjut');
        if (!wsr.keteranganTindakLanjut.trim()) missingFields.push('Keterangan Tindak Lanjut Final');
      }
    }
  } else if (doc.reportType === 'WHR') {
    const whr = doc.whrData;
    if (!whr) {
      missingFields.push('Data formulir WHR');
    } else {
      if (!whr.tanggalKejadian) missingFields.push('Tanggal Kejadian');
      if (!whr.waktuKejadianWib) missingFields.push('Waktu Kejadian (WIB)');
      if (!whr.sumberInformasi.trim()) missingFields.push('Sumber Informasi');
      if (!whr.zonaLokasi.trim()) missingFields.push('Zona / Lokasi');
      if (whr.tanggalKejadian) {
        if (whr.tanggalKejadian > todayWib) contradictions.push('Tanggal Kejadian WHR berada di masa depan.');
        const occMs = parseWibTs(whr.tanggalKejadian, whr.waktuKejadianWib || '00:00');
        if (occMs !== null && occMs > nowMs + 120_000) contradictions.push('Waktu Kejadian WHR berada di masa depan.');
        if (reportTimeMs !== null && occMs !== null && reportTimeMs < occMs) {
          contradictions.push('Waktu Laporan (WIB) tidak boleh lebih awal dari Waktu Kejadian WHR.');
        }
      }
      if (whr.weatherSnapshot) {
        checkWeatherContradictionsServer(
          whr.weatherSnapshot.kondisiCuaca,
          whr.weatherSnapshot.jarakPandangText,
          whr.weatherSnapshot,
          contradictions,
          missingFields
        );
      }
      if (!whr.jumlahNihil) {
        if (
          whr.jumlahSatwa === null ||
          !Number.isInteger(Number(whr.jumlahSatwa)) ||
          whr.jumlahSatwa < 1
        ) {
          missingFields.push('Jumlah Satwa (bilangan bulat >= 1, atau Nihil)');
        }
        if (!whr.jenisSatwa.trim()) missingFields.push('Jenis Satwa');
      }
      const anyCond =
        whr.kondisiSatwa.hidupAktif ||
        whr.kondisiSatwa.terluka ||
        whr.kondisiSatwa.mati ||
        whr.kondisiSatwa.berkelompok;
      if ((whr.jumlahNihil || whr.jumlahSatwa === 0) && anyCond) {
        contradictions.push('Jumlah satwa = 0 / Nihil tidak boleh mencentang kondisi satwa.');
      }
      if (!whr.tingkatRisiko) missingFields.push('Tingkat Risiko');
      if (!whr.kronologi.trim()) missingFields.push('Kronologi Kejadian');
      if (!whr.dokumentasiStatus) missingFields.push('Status Dokumentasi');
      if (!whr.statusTindakLanjut) missingFields.push('Status Tindak Lanjut');
      if ((whr.statusTindakLanjut === 'Selesai' || doc.status === 'Selesai') && !whr.hasilPenanganan.trim()) {
        missingFields.push('Hasil Penanganan (wajib untuk status Selesai)');
      }
      if (doc.status === 'Selesai' && whr.statusTindakLanjut && whr.statusTindakLanjut !== 'Selesai') {
        contradictions.push('Status dokumen Selesai tidak konsisten dengan Status Tindak Lanjut.');
      }
    }
  }

  return {
    missingFields,
    contradictions,
    valid: missingFields.length === 0 && contradictions.length === 0,
  };
}

export function createOfficialReportServer(
  params: {
    reportType: OfficialReportType;
    activityDate?: string; // YYYY-MM-DD (tanggal kegiatan; Dinas Malam = tanggal mulai dinas)
    pleton?: string;
    zoneConfigVersion?: string;
    worData?: WorReportData;
    wsrData?: WsrReportData;
    whrData?: WhrReportData;
  },
  actor: AuthUserRow
): { ok: true; report: OfficialReportDocument } | { ok: false; status: number; error: string } {
  if (!['WOR', 'WSR', 'WHR'].includes(params.reportType)) {
    return { ok: false, status: 400, error: 'Jenis laporan resmi harus WOR, WSR, atau WHR.' };
  }

  const actorNip = (actor.nip_laporan || actor.nik || '').trim();
  if (!actor.nama?.trim() || actor.nama.trim().toLowerCase() === 'petugas whu' || !actorNip) {
    return {
      ok: false,
      status: 400,
      error: 'Akun login belum memiliki Nama dan NIP/NIK yang sah untuk penandatanganan dokumen.',
    };
  }

  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const wib = getWibPartsFull(nowDate);

  // Determine activity date for numbering month/year (Rule 5.1)
  const inferredActivityDate =
    (params.activityDate && isValidIsoDate(params.activityDate) ? params.activityDate : '') ||
    (params.worData?.tanggalPatroli && isValidIsoDate(params.worData.tanggalPatroli)
      ? params.worData.tanggalPatroli
      : '') ||
    (params.wsrData?.tanggalKejadian && isValidIsoDate(params.wsrData.tanggalKejadian)
      ? params.wsrData.tanggalKejadian
      : '') ||
    (params.whrData?.tanggalKejadian && isValidIsoDate(params.whrData.tanggalKejadian)
      ? params.whrData.tanggalKejadian
      : '') ||
    wib.dateWib;

  const yearMonth = inferredActivityDate.slice(0, 7);
  const [yyyy, mm] = yearMonth.split('-');
  const docCode = getDocCodeForReportType(params.reportType);
  const counterId = `${docCode}_${yyyy}_${mm}`;

  let resolvedPleton = (params.pleton || actor.pleton || '').trim();
  try {
    const dinas = computeDinasAktif(actor, nowDate);
    if (actor.jenis_penugasan === 'Dinamis' && dinas.pletonBertugas && dinas.currentUserDuty?.sedangBerdinas) {
      resolvedPleton = params.pleton?.trim() || dinas.pletonBertugas;
    }
  } catch {
    // keep actor pleton
  }

  const initialStatus: OfficialReportStatus = params.reportType === 'WSR' ? 'Initial Report' : 'Draft';
  const id = `offrep-${docCode.toLowerCase()}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

  const pelapor = {
    uid: actor.id,
    nama: actor.nama,
    nip: actorNip,
    pleton: actor.pleton || resolvedPleton,
    jabatan: actor.jabatan || 'Wildlife Hazard Officer',
    peranLabel: 'Pelapor',
  };

  const worData =
    params.reportType === 'WOR'
      ? params.worData || createEmptyWorData(resolvedPleton, params.zoneConfigVersion || '')
      : undefined;
  if (worData && params.activityDate && isValidIsoDate(params.activityDate) && !worData.tanggalPatroli) {
    worData.tanggalPatroli = params.activityDate;
  }

  const wsrData = params.reportType === 'WSR' ? params.wsrData || createEmptyWsrData() : undefined;
  if (wsrData && params.activityDate && isValidIsoDate(params.activityDate) && !wsrData.tanggalKejadian) {
    wsrData.tanggalKejadian = params.activityDate;
  }

  const whrData = params.reportType === 'WHR' ? params.whrData || createEmptyWhrData() : undefined;
  if (whrData && params.activityDate && isValidIsoDate(params.activityDate) && !whrData.tanggalKejadian) {
    whrData.tanggalKejadian = params.activityDate;
  }

  const db = getAuthDb();
  let finalSeq = 1;
  let documentNumber = formatServerOfficialDocumentNumber(docCode, yearMonth, 1);

  db.exec('BEGIN IMMEDIATE');
  try {
    const counterRow = db
      .prepare(`SELECT last_sequence FROM official_doc_counters WHERE id = ?`)
      .get(counterId) as { last_sequence: number } | undefined;
    const maxReportRow = db
      .prepare(`SELECT MAX(sequence_number) AS max_seq FROM official_reports WHERE doc_code = ? AND year_month = ?`)
      .get(docCode, yearMonth) as { max_seq: number | null } | undefined;

    finalSeq = Math.max(Number(counterRow?.last_sequence) || 0, Number(maxReportRow?.max_seq) || 0) + 1;
    documentNumber = formatServerOfficialDocumentNumber(docCode, yearMonth, finalSeq);

    // Extra uniqueness check loop against document_number
    while (db.prepare(`SELECT id FROM official_reports WHERE document_number = ?`).get(documentNumber)) {
      finalSeq += 1;
      documentNumber = formatServerOfficialDocumentNumber(docCode, yearMonth, finalSeq);
    }

    db.prepare(`
      INSERT INTO official_doc_counters (id, doc_code, year_month, last_sequence, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        last_sequence = excluded.last_sequence,
        updated_at = excluded.updated_at
    `).run(counterId, docCode, yearMonth, finalSeq, nowIso);

    db.prepare(`
      INSERT INTO official_reports (
        id, report_type, doc_code, document_number, year_month, sequence_number,
        status, pleton, created_by_uid, pelapor_json, verifikator_json, payload_json,
        is_frozen, frozen_at_iso, frozen_at_wib, frozen_data_json, revision_logs_json,
        waktu_laporan_wib, created_at_iso, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 0, NULL, NULL, NULL, '[]', ?, ?, ?)
    `).run(
      id,
      params.reportType,
      docCode,
      documentNumber,
      yearMonth,
      finalSeq,
      initialStatus,
      resolvedPleton,
      actor.id,
      JSON.stringify(pelapor),
      JSON.stringify({ worData, wsrData, whrData }),
      wib.fullWibLabel,
      nowIso,
      nowIso
    );

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }

  const created = getOfficialReportByIdServer(id)!;
  return { ok: true, report: created };
}

export function updateOfficialReportServer(
  id: string,
  body: any,
  actor: AuthUserRow
): { ok: true; report: OfficialReportDocument } | { ok: false; status: number; error: string } {
  const existing = getOfficialReportByIdServer(id);
  if (!existing) {
    return { ok: false, status: 404, error: 'Dokumen resmi tidak ditemukan.' };
  }

  // Enforce strict immutability of document number fields (Rule 5.3)
  if (
    (body?.documentNumber !== undefined && String(body.documentNumber) !== existing.documentNumber) ||
    (body?.sequenceNumber !== undefined && Number(body.sequenceNumber) !== existing.sequenceNumber) ||
    (body?.docCode !== undefined && String(body.docCode) !== existing.docCode) ||
    (body?.yearMonth !== undefined && String(body.yearMonth) !== existing.yearMonth)
  ) {
    return {
      ok: false,
      status: 400,
      error: 'Nomor Dokumen bersifat read-only permanen dan tidak dapat diubah oleh siapa pun termasuk Administrator.',
    };
  }

  const isAdmin = actor.peran.includes('admin');
  const isDeptHead = actor.peran.includes('department_head');
  const isSupervisor = actor.peran.includes('supervisor');
  const isOwner = existing.created_by_uid === actor.id || existing.pelapor?.uid === actor.id;
  const isSamePleton = Boolean(actor.pleton && existing.pleton && actor.pleton === existing.pleton);
  const existingFinal = isServerReportFinalStatus(existing.status);

  if (!isAdmin && !isDeptHead) {
    if (isSupervisor) {
      if (!isOwner && !isSamePleton) {
        return { ok: false, status: 403, error: 'Akses ditolak: Dokumen milik pleton lain.' };
      }
    } else {
      if (!isOwner || existingFinal) {
        return {
          ok: false,
          status: 403,
          error: 'Akses ditolak: Petugas hanya dapat mengubah dokumen miliknya sebelum disahkan final.',
        };
      }
    }
  }

  const targetStatus = (
    body?.status !== undefined ? String(body.status) : existing.status
  ) as OfficialReportStatus;

  if (!ALLOWED_STATUSES_BY_TYPE[existing.reportType].has(targetStatus)) {
    return {
      ok: false,
      status: 400,
      error: `Status "${targetStatus}" tidak valid untuk jenis laporan ${existing.reportType}.`,
    };
  }

  const targetFinal = isServerReportFinalStatus(targetStatus);
  if (targetFinal && !isDeptHead) {
    return {
      ok: false,
      status: 403,
      error: 'Akses ditolak: Hanya akun Department Head yang berwenang mengesahkan status final.',
    };
  }

  if (targetFinal && !existing.verifikator) {
    return {
      ok: false,
      status: 400,
      error: 'Dokumen wajib diverifikasi Department Head terlebih dahulu sebelum status final.',
    };
  }

  let nextWor = body?.worData !== undefined ? (body.worData as WorReportData) : existing.worData;
  if (existing.reportType === 'WOR' && nextWor && existing.worData) {
    const existingTiming = existing.worData.patrolTiming;
    if (!isDeptHead && !isAdmin) {
      if (existingTiming && existingTiming.status !== 'belum_mulai') {
        nextWor = {
          ...nextWor,
          tanggalPatroli: existing.worData.tanggalPatroli,
          waktuPatroliMulai: existing.worData.waktuPatroliMulai,
          waktuPatroliSelesai: existing.worData.waktuPatroliSelesai,
          durasiPatroliMenit: existing.worData.durasiPatroliMenit,
          patrolTiming: {
            ...existingTiming,
            diLuarJamDinasAlasan:
              nextWor.patrolTiming?.diLuarJamDinasAlasan ?? existingTiming.diLuarJamDinasAlasan ?? '',
          },
        };
      } else if (nextWor.patrolTiming?.correctedByDeptHead) {
        nextWor = {
          ...nextWor,
          patrolTiming: {
            ...nextWor.patrolTiming,
            correctedByDeptHead: existingTiming?.correctedByDeptHead ?? null,
          },
        };
      }
    }
  }
  const nextWsr = body?.wsrData !== undefined ? (body.wsrData as WsrReportData) : existing.wsrData;
  const nextWhr = body?.whrData !== undefined ? (body.whrData as WhrReportData) : existing.whrData;
  const nextPleton =
    (nextWor?.pleton && nextWor.pleton.trim()) || existing.pleton || '';

  const candidateDoc: OfficialReportDocument = {
    ...existing,
    status: targetStatus,
    pleton: nextPleton,
    worData: nextWor,
    wsrData: nextWsr,
    whrData: nextWhr,
  };

  const isNonDraftTarget = targetStatus !== 'Draft' && targetStatus !== 'Initial Report';
  if (isNonDraftTarget || targetFinal) {
    const validation = validateOfficialReportServer(candidateDoc, new Date());
    if (!validation.valid) {
      return {
        ok: false,
        status: 400,
        error:
          validation.contradictions[0] ||
          `Field wajib belum lengkap: ${validation.missingFields.slice(0, 3).join(', ')}`,
      };
    }
  }

  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const wib = getWibPartsFull(nowDate);
  const revisionReason = typeof body?.revisionReason === 'string' ? body.revisionReason.trim() : '';

  let nextRevisionLogs: OfficialReportRevisionLog[] = [...(existing.revisionLogs || [])];
  if (existing.isFrozen) {
    // Allow Department Head transitioning status to final without editing payload if just approving,
    // OR require explicit revision reason when payload changes on frozen doc
    const payloadChanged =
      JSON.stringify({ worData: existing.worData, wsrData: existing.wsrData, whrData: existing.whrData }) !==
      JSON.stringify({ worData: nextWor, wsrData: nextWsr, whrData: nextWhr });

    if (payloadChanged && !revisionReason) {
      return {
        ok: false,
        status: 400,
        error: 'Dokumen sudah dibekukan. Alasan revisi wajib diisi saat mengubah isi dokumen.',
      };
    }

    if (revisionReason) {
      nextRevisionLogs.push({
        id: `rev-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
        timestampIso: nowIso,
        timestampWib: wib.fullWibLabel,
        actorUid: actor.id,
        actorNama: actor.nama,
        actorNip: actor.nip_laporan || actor.nik || '',
        reason: revisionReason,
        previousStatus: existing.status,
        nextStatus: targetStatus,
      });
    }
  }

  const shouldFreeze = Boolean(existing.isFrozen) || FREEZE_STATUSES.has(targetStatus);
  const nextFrozenAtIso = shouldFreeze
    ? existing.isFrozen && !revisionReason
      ? existing.frozenAtIso || nowIso
      : nowIso
    : null;
  const nextFrozenAtWib = shouldFreeze
    ? existing.isFrozen && !revisionReason
      ? existing.frozenAtWib || wib.fullWibLabel
      : wib.fullWibLabel
    : null;
  const nextFrozenData = shouldFreeze
    ? existing.isFrozen && !revisionReason && existing.frozenData
      ? existing.frozenData
      : {
          waktuLaporanWib: existing.waktuLaporanWib,
          worData: nextWor,
          wsrData: nextWsr,
          whrData: nextWhr,
        }
    : null;

  const db = getAuthDb();
  db.prepare(`
    UPDATE official_reports SET
      status = ?,
      pleton = ?,
      payload_json = ?,
      is_frozen = ?,
      frozen_at_iso = ?,
      frozen_at_wib = ?,
      frozen_data_json = ?,
      revision_logs_json = ?,
      updated_at_iso = ?
    WHERE id = ?
  `).run(
    targetStatus,
    nextPleton,
    JSON.stringify({ worData: nextWor, wsrData: nextWsr, whrData: nextWhr }),
    shouldFreeze ? 1 : 0,
    nextFrozenAtIso,
    nextFrozenAtWib,
    nextFrozenData ? JSON.stringify(nextFrozenData) : null,
    JSON.stringify(nextRevisionLogs),
    nowIso,
    id
  );

  return { ok: true, report: getOfficialReportByIdServer(id)! };
}

export function verifyOfficialReportInDbServer(
  reportId: string,
  actor: AuthUserRow
):
  | { ok: true; verifikator: OfficialVerifier; report?: OfficialReportDocument }
  | { ok: false; status: number; error: string } {
  if (!actor.peran.includes('department_head')) {
    return {
      ok: false,
      status: 403,
      error:
        'Akses ditolak: Hanya Department Head yang berwenang memverifikasi laporan resmi. Administrator tidak dapat memverifikasi laporan.',
    };
  }

  const verifierNip = (actor.nip_laporan || actor.nik || '').trim();
  if (!verifierNip || !actor.nama?.trim()) {
    return {
      ok: false,
      status: 400,
      error: 'Profil akun Department Head belum memiliki Nama dan NIP/NIK yang valid.',
    };
  }

  const existing = reportId ? getOfficialReportByIdServer(reportId) : null;
  if (existing) {
    const pelaporNipNorm = normalizeNik(existing.pelapor?.nip);
    const verifierNipNorm = normalizeNik(verifierNip);
    if (
      existing.created_by_uid === actor.id ||
      existing.pelapor?.uid === actor.id ||
      (pelaporNipNorm && verifierNipNorm && pelaporNipNorm === verifierNipNorm)
    ) {
      return {
        ok: false,
        status: 400,
        error: 'Ditolak: Satu NIP/akun tidak boleh menjadi Pelapor sekaligus Verifikator pada satu dokumen.',
      };
    }
  }

  const nowDate = new Date();
  const wib = getWibPartsFull(nowDate);
  const verifikator: OfficialVerifier = {
    uid: actor.id,
    nama: actor.nama,
    nip: verifierNip,
    jabatan: actor.jabatan || 'Wildlife Hazard Department Head',
    verifiedAtIso: nowDate.toISOString(),
    verifiedAtWib: wib.fullWibLabel,
  };

  if (existing) {
    const db = getAuthDb();
    db.prepare(`
      UPDATE official_reports
      SET verifikator_json = ?, updated_at_iso = ?
      WHERE id = ?
    `).run(JSON.stringify(verifikator), nowDate.toISOString(), reportId);
    return { ok: true, verifikator, report: getOfficialReportByIdServer(reportId)! };
  }

  return { ok: true, verifikator };
}

export function deleteOfficialReportServer(
  id: string,
  actor: AuthUserRow
): { ok: true; deleted: OfficialReportDocument } | { ok: false; status: number; error: string } {
  const existing = getOfficialReportByIdServer(id);
  if (!existing) {
    return { ok: false, status: 404, error: 'Dokumen resmi tidak ditemukan.' };
  }
  const isAdmin = actor.peran.includes('admin');
  const isOwner = existing.created_by_uid === actor.id || existing.pelapor?.uid === actor.id;
  const isDraft = existing.status === 'Draft' || existing.status === 'Initial Report';

  if (!isAdmin && (!isOwner || existing.isFrozen || !isDraft)) {
    return {
      ok: false,
      status: 403,
      error: 'Akses ditolak: Hanya Admin atau pembuat draft belum beku yang dapat menghapus dokumen.',
    };
  }

  const db = getAuthDb();
  db.prepare(`DELETE FROM official_reports WHERE id = ?`).run(id);
  return { ok: true, deleted: existing };
}

export function handlePatrolActionServer(
  params: {
    action: 'start' | 'pause' | 'resume' | 'finish';
    reportId: string;
    shiftDinas?: '' | 'Dinas Pagi' | 'Dinas Malam';
    tanggalPatroli?: string;
  },
  actor: AuthUserRow,
  evaluateShiftScheduleFn: (
    now: Date,
    requestedShift?: '' | 'Dinas Pagi' | 'Dinas Malam',
    existingTanggalPatroli?: string
  ) => {
    shiftDinas: 'Dinas Pagi' | 'Dinas Malam';
    tanggalPatroli: string;
    diLuarJamDinas: boolean;
  }
):
  | {
      ok: true;
      patrolTiming: PatrolTimingState;
      report: OfficialReportDocument;
      shiftDinas?: 'Dinas Pagi' | 'Dinas Malam';
      tanggalPatroli?: string;
      waktuPatroliMulai?: string;
      waktuPatroliSelesai?: string;
      durasiPatroliMenit?: number;
      pletonBertugas?: string | null;
      statusJadwal?: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
      code?: string;
      activeReportId?: string;
    } {
  const db = getAuthDb();
  const now = new Date();
  const nowIso = now.toISOString();
  const wib = getWibPartsFull(now);

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare(`SELECT * FROM official_reports WHERE id = ?`).get(params.reportId) as any;
    const existing = mapReportRow(row);
    if (!existing) {
      db.exec('ROLLBACK');
      return { ok: false, status: 404, error: 'Dokumen WOR tidak ditemukan.' };
    }
    if (existing.reportType !== 'WOR' || !existing.worData) {
      db.exec('ROLLBACK');
      return { ok: false, status: 400, error: 'Kontrol timer patroli hanya berlaku untuk laporan WOR.' };
    }

    const isAdmin = actor.peran.includes('admin');
    const isDeptHead = actor.peran.includes('department_head');
    const isSupervisor = actor.peran.includes('supervisor');
    const isOwner = existing.created_by_uid === actor.id || existing.pelapor?.uid === actor.id;
    const isSamePleton = Boolean(actor.pleton && existing.pleton && actor.pleton === existing.pleton);
    if (!isAdmin && !isDeptHead && !isOwner && !(isSupervisor && isSamePleton)) {
      db.exec('ROLLBACK');
      return { ok: false, status: 403, error: 'Akses ditolak untuk mengontrol waktu patroli dokumen ini.' };
    }

    if (existing.isFrozen || isServerReportFinalStatus(existing.status)) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        status: 400,
        error: 'Dokumen sudah dibekukan/final. Gunakan koreksi waktu resmi jika diperlukan.',
      };
    }

    const wor = existing.worData;
    const currentTiming: PatrolTimingState = wor.patrolTiming
      ? { ...createEmptyPatrolTiming(), ...wor.patrolTiming }
      : createEmptyPatrolTiming();

    if (params.action === 'start') {
      if (currentTiming.status !== 'belum_mulai') {
        db.exec('ROLLBACK');
        return { ok: false, status: 400, error: 'Patroli pada dokumen ini sudah dimulai sebelumnya.' };
      }

      const otherRows = db
        .prepare(`SELECT * FROM official_reports WHERE report_type = 'WOR' AND id != ?`)
        .all(existing.id) as any[];
      for (const r of otherRows) {
        const otherDoc = mapReportRow(r);
        if (!otherDoc || isServerReportFinalStatus(otherDoc.status)) continue;
        const samePod = otherDoc.created_by_uid === actor.id || otherDoc.pelapor?.uid === actor.id;
        const st = otherDoc.worData?.patrolTiming?.status;
        if (samePod && (st === 'berjalan' || st === 'jeda')) {
          db.exec('ROLLBACK');
          return {
            ok: false,
            status: 409,
            code: 'PATROL_OVERLAP',
            activeReportId: otherDoc.id,
            error: `Masih terdapat patroli aktif pada POD Anda (${otherDoc.documentNumber}). Selesaikan patroli sebelumnya sebelum memulai patroli baru.`,
          };
        }
      }

      const sched = evaluateShiftScheduleFn(now, params.shiftDinas, undefined);
      const dinasAktif = computeDinasAktif(actor, now);
      const nextTiming: PatrolTimingState = {
        status: 'berjalan',
        startedAtIso: nowIso,
        startedAtWib: wib.timeWib,
        finishedAtIso: '',
        finishedAtWib: '',
        breaks: [],
        totalBreakMenit: 0,
        totalDurasiMenit: 0,
        diLuarJamDinas: sched.diLuarJamDinas,
        diLuarJamDinasAlasan: '',
      };

      const nextWor: WorReportData = {
        ...wor,
        shiftDinas: sched.shiftDinas,
        tanggalPatroli: sched.tanggalPatroli,
        waktuPatroliMulai: wib.timeWib,
        durasiPatroliMenit: 0,
        patrolTiming: nextTiming,
      };

      db.prepare(`UPDATE official_reports SET payload_json = ?, updated_at_iso = ? WHERE id = ?`).run(
        JSON.stringify({ worData: nextWor, wsrData: existing.wsrData, whrData: existing.whrData }),
        nowIso,
        existing.id
      );
      db.exec('COMMIT');

      return {
        ok: true,
        patrolTiming: nextTiming,
        report: getOfficialReportByIdServer(existing.id)!,
        shiftDinas: sched.shiftDinas,
        tanggalPatroli: sched.tanggalPatroli,
        waktuPatroliMulai: wib.timeWib,
        pletonBertugas: dinasAktif.pletonBertugas,
        statusJadwal: dinasAktif.statusJadwal,
      };
    }

    const breaks: { startIso: string; endIso?: string }[] = Array.isArray(currentTiming.breaks)
      ? currentTiming.breaks.map((b) => ({ ...b }))
      : [];

    if (params.action === 'pause') {
      if (currentTiming.status !== 'berjalan') {
        db.exec('ROLLBACK');
        return { ok: false, status: 400, error: 'Patroli hanya dapat dijeda saat sedang berjalan.' };
      }
      if (!breaks.some((b) => !b.endIso)) {
        breaks.push({ startIso: nowIso });
      }
      const nextTiming: PatrolTimingState = {
        ...currentTiming,
        status: 'jeda',
        breaks,
      };
      const nextWor: WorReportData = {
        ...wor,
        patrolTiming: nextTiming,
      };
      db.prepare(`UPDATE official_reports SET payload_json = ?, updated_at_iso = ? WHERE id = ?`).run(
        JSON.stringify({ worData: nextWor, wsrData: existing.wsrData, whrData: existing.whrData }),
        nowIso,
        existing.id
      );
      db.exec('COMMIT');
      return {
        ok: true,
        patrolTiming: nextTiming,
        report: getOfficialReportByIdServer(existing.id)!,
      };
    }

    if (params.action === 'resume') {
      if (currentTiming.status !== 'jeda') {
        db.exec('ROLLBACK');
        return { ok: false, status: 400, error: 'Patroli tidak dalam kondisi jeda.' };
      }
      const openIdx = breaks.findIndex((b) => !b.endIso);
      if (openIdx >= 0) {
        breaks[openIdx] = { ...breaks[openIdx], endIso: nowIso };
      }
      let totalBreakMs = 0;
      for (const b of breaks) {
        const bs = Date.parse(b.startIso);
        const be = Date.parse(b.endIso || nowIso);
        if (Number.isFinite(bs) && Number.isFinite(be) && be > bs) {
          totalBreakMs += be - bs;
        }
      }
      const nextTiming: PatrolTimingState = {
        ...currentTiming,
        status: 'berjalan',
        breaks,
        totalBreakMenit: Math.round(totalBreakMs / 60000),
      };
      const nextWor: WorReportData = {
        ...wor,
        patrolTiming: nextTiming,
      };
      db.prepare(`UPDATE official_reports SET payload_json = ?, updated_at_iso = ? WHERE id = ?`).run(
        JSON.stringify({ worData: nextWor, wsrData: existing.wsrData, whrData: existing.whrData }),
        nowIso,
        existing.id
      );
      db.exec('COMMIT');
      return {
        ok: true,
        patrolTiming: nextTiming,
        report: getOfficialReportByIdServer(existing.id)!,
      };
    }

    // finish
    if (currentTiming.status !== 'berjalan' && currentTiming.status !== 'jeda') {
      db.exec('ROLLBACK');
      return { ok: false, status: 400, error: 'Patroli belum dimulai atau sudah selesai.' };
    }
    const startedAtMs = Date.parse(currentTiming.startedAtIso || '');
    if (!Number.isFinite(startedAtMs)) {
      db.exec('ROLLBACK');
      return { ok: false, status: 400, error: 'Waktu mulai patroli tidak valid di database server.' };
    }
    const finalizedBreaks = breaks.map((b) => (b.endIso ? b : { ...b, endIso: nowIso }));
    let totalBreakMs = 0;
    for (const b of finalizedBreaks) {
      const bs = Date.parse(b.startIso);
      const be = Date.parse(b.endIso || nowIso);
      if (Number.isFinite(bs) && Number.isFinite(be) && be > bs) {
        totalBreakMs += be - bs;
      }
    }
    const activeMs = Math.max(60_000, now.getTime() - startedAtMs - totalBreakMs);
    const totalBreakMenit = Math.round(totalBreakMs / 60000);
    const totalDurasiMenit = Math.max(1, Math.round(activeMs / 60000));

    const sched = evaluateShiftScheduleFn(
      now,
      params.shiftDinas || wor.shiftDinas,
      wor.tanggalPatroli || params.tanggalPatroli || undefined
    );
    const diLuarJamDinas = Boolean(currentTiming.diLuarJamDinas) || sched.diLuarJamDinas;

    const nextTiming: PatrolTimingState = {
      ...currentTiming,
      status: 'selesai',
      finishedAtIso: nowIso,
      finishedAtWib: wib.timeWib,
      breaks: finalizedBreaks,
      totalBreakMenit,
      totalDurasiMenit,
      diLuarJamDinas,
    };

    const nextWor: WorReportData = {
      ...wor,
      waktuPatroliSelesai: wib.timeWib,
      durasiPatroliMenit: totalDurasiMenit,
      patrolTiming: nextTiming,
    };
    db.prepare(`UPDATE official_reports SET payload_json = ?, updated_at_iso = ? WHERE id = ?`).run(
      JSON.stringify({ worData: nextWor, wsrData: existing.wsrData, whrData: existing.whrData }),
      nowIso,
      existing.id
    );
    db.exec('COMMIT');

    return {
      ok: true,
      patrolTiming: nextTiming,
      report: getOfficialReportByIdServer(existing.id)!,
      waktuPatroliSelesai: wib.timeWib,
      durasiPatroliMenit: totalDurasiMenit,
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export function correctPatrolTimeServer(
  reportId: string,
  params: {
    tanggalPatroli?: string;
    waktuPatroliMulai?: string;
    waktuPatroliSelesai?: string;
    reason?: string;
  },
  actor: AuthUserRow
): { ok: true; report: OfficialReportDocument } | { ok: false; status: number; error: string } {
  if (!actor.peran.includes('department_head') && !actor.peran.includes('admin')) {
    return {
      ok: false,
      status: 403,
      error: 'Akses ditolak: Hanya Department Head atau Admin yang dapat mengoreksi waktu patroli.',
    };
  }

  const existing = getOfficialReportByIdServer(reportId);
  if (!existing) {
    return { ok: false, status: 404, error: 'Dokumen WOR tidak ditemukan.' };
  }
  if (existing.reportType !== 'WOR' || !existing.worData) {
    return { ok: false, status: 400, error: 'Koreksi waktu patroli hanya berlaku untuk laporan WOR.' };
  }

  const tanggalPatroli = String(params.tanggalPatroli || existing.worData.tanggalPatroli || '').trim();
  const waktuMulai = String(params.waktuPatroliMulai || '').trim();
  const waktuSelesai = String(params.waktuPatroliSelesai || '').trim();
  const reason = String(params.reason || '').trim();

  if (!isValidIsoDate(tanggalPatroli) || !/^\d{2}:\d{2}$/.test(waktuMulai) || !/^\d{2}:\d{2}$/.test(waktuSelesai) || !reason) {
    return {
      ok: false,
      status: 400,
      error: 'Tanggal patroli (YYYY-MM-DD), jam mulai/selesai (HH:mm), dan alasan koreksi wajib diisi.',
    };
  }

  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const wib = getWibPartsFull(nowDate);
  if (tanggalPatroli > wib.dateWib) {
    return { ok: false, status: 400, error: 'Tanggal patroli koreksi tidak boleh berada di masa depan.' };
  }

  const [h1, m1] = waktuMulai.split(':').map(Number);
  const [h2, m2] = waktuSelesai.split(':').map(Number);
  let diff = h2 * 60 + m2 - (h1 * 60 + m1);
  if (diff < 0 && existing.worData.shiftDinas === 'Dinas Malam') {
    diff += 24 * 60;
  }
  if (diff <= 0) {
    return { ok: false, status: 400, error: 'Waktu selesai harus setelah waktu mulai patroli.' };
  }

  const baseTiming = existing.worData.patrolTiming
    ? { ...createEmptyPatrolTiming(), ...existing.worData.patrolTiming }
    : createEmptyPatrolTiming();
  const netDuration = Math.max(1, diff - (baseTiming.totalBreakMenit || 0));
  const actorNip = (actor.nip_laporan || actor.nik || '').trim();

  const nextTiming: PatrolTimingState = {
    ...baseTiming,
    status: 'selesai',
    startedAtWib: waktuMulai,
    finishedAtWib: waktuSelesai,
    totalDurasiMenit: netDuration,
    correctedByDeptHead: {
      uid: actor.id,
      nama: actor.nama,
      nip: actorNip,
      reason,
      correctedAtIso: nowIso,
      correctedAtWib: wib.fullWibLabel,
    },
  };

  const nextWor: WorReportData = {
    ...existing.worData,
    tanggalPatroli,
    waktuPatroliMulai: waktuMulai,
    waktuPatroliSelesai: waktuSelesai,
    durasiPatroliMenit: netDuration,
    patrolTiming: nextTiming,
  };

  const nextRevisionLogs: OfficialReportRevisionLog[] = [...(existing.revisionLogs || [])];
  if (existing.isFrozen) {
    nextRevisionLogs.push({
      id: `rev-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      timestampIso: nowIso,
      timestampWib: wib.fullWibLabel,
      actorUid: actor.id,
      actorNama: actor.nama,
      actorNip,
      reason: `Koreksi waktu patroli (${waktuMulai}–${waktuSelesai} WIB): ${reason}`,
      previousStatus: existing.status,
      nextStatus: existing.status,
    });
  }

  const nextFrozenAtIso = existing.isFrozen ? nowIso : null;
  const nextFrozenAtWib = existing.isFrozen ? wib.fullWibLabel : null;
  const nextFrozenData = existing.isFrozen
    ? {
        waktuLaporanWib: existing.waktuLaporanWib,
        worData: nextWor,
        wsrData: existing.wsrData,
        whrData: existing.whrData,
      }
    : null;

  const db = getAuthDb();
  db.prepare(`
    UPDATE official_reports SET
      payload_json = ?,
      frozen_at_iso = COALESCE(?, frozen_at_iso),
      frozen_at_wib = COALESCE(?, frozen_at_wib),
      frozen_data_json = COALESCE(?, frozen_data_json),
      revision_logs_json = ?,
      updated_at_iso = ?
    WHERE id = ?
  `).run(
    JSON.stringify({ worData: nextWor, wsrData: existing.wsrData, whrData: existing.whrData }),
    nextFrozenAtIso,
    nextFrozenAtWib,
    nextFrozenData ? JSON.stringify(nextFrozenData) : null,
    JSON.stringify(nextRevisionLogs),
    nowIso,
    reportId
  );

  return { ok: true, report: getOfficialReportByIdServer(reportId)! };
}

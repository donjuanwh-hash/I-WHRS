import {
  MasterBurungBab2Item,
  findMasterSpeciesMatch,
  formatMasterSpeciesLabel,
} from '../data/masterBurungBab2';
import {
  OfficialReportDocument,
  OfficialReportType,
  SpeciesSelectionMeta,
  TriStateField,
  WhrReportData,
  WorReportData,
  WorZoneCode,
  WorZoneSpeciesItem,
  WsrReportData,
  computeWorSummary,
  createEmptyWhrData,
  createEmptyWorData,
  createEmptyWsrData,
  createUnfilledTriState,
  createValueTriState,
  mergeZoneSpeciesRows,
} from '../types/officialReports';

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback to hidden textarea selection copy
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

function triText(field?: TriStateField | null): string {
  if (!field) return 'Belum diisi';
  if (field.mode === 'nihil') return 'Nihil';
  if (field.mode === 'value' && field.value?.trim()) return field.value.trim();
  return 'Belum diisi';
}

function strOrUnfilled(val?: string | null): string {
  const s = String(val || '').trim();
  return s ? s : 'Belum diisi';
}

function formatSpeciesWithBab2Note(
  name: string,
  meta?: { isUnregistered?: boolean; statusReview?: string | null } | null
): string {
  const clean = strOrUnfilled(name);
  if (clean === 'Belum diisi') return clean;
  if (meta?.isUnregistered) {
    return `${clean} [Di luar Master BAB 2]`;
  }
  return clean;
}

export function getOfficialReportWhatsAppTemplate(reportType: OfficialReportType): string {
  if (reportType === 'WOR') {
    return [
      '*WOR — WILDLIFE OBSERVATION REPORT*',
      'Tanggal Patroli: YYYY-MM-DD',
      'Shift: Dinas Pagi / Dinas Malam',
      'Pleton: Pleton Alpha',
      'Kendaraan/Unit: WHMU 4x4 Patrol',
      'Personel: Nama Petugas 1, Nama Petugas 2',
      'Rute Area: Perimeter Airside / Runway 07L-25R',
      'Fokus Grid: Grid Runway & Taxiway',
      'Kondisi Cuaca: Cerah Berawan',
      'Jarak Pandang: >= 10 km',
      'Suhu/Kelembaban: 30°C / 75%',
      'Angin: 090° / 8 kt',
      'Situasi Operasional: Aman terkendali',
      'Temuan Zona:',
      '- Z1: Blekok Sawah 4 ekor; Kuntul Kecil 2 ekor',
      '- Z2: Nihil temuan',
      '- Z3: Belum diamati',
      '- Z4: Nihil temuan',
      '- Z5: Belum diamati',
      '- Z6: Belum diamati',
      'Tindakan Non-Lethal: Mobile Dispersal, Klakson/Sirene',
      'Kesimpulan: Patroli berjalan aman, tidak ada potensi bahaya aktif.',
      'Tindak Lanjut: Monitoring lanjutan saat shift berikutnya.',
    ].join('\n');
  }

  if (reportType === 'WSR') {
    return [
      '*WSR — WILDLIFE STRIKE REPORT*',
      'Tanggal Kejadian: YYYY-MM-DD',
      'Waktu Kejadian (WIB): HH:MM WIB',
      'Sumber Informasi: ATC Tower, Pilot',
      'Maskapai: Nama Maskapai',
      'No. Penerbangan: JT-123',
      'Tipe Pesawat: B738',
      'Registrasi PK: PK-XXX',
      'Rute: CGK - SUB',
      'Fase Penerbangan: Take-off / Landing / Approach',
      'Runway/Taxiway: Runway 07R',
      'Zona: Zona 1',
      'Sub-area: Runway 07R-25L',
      'Koordinat GPS: Belum diisi',
      'Jenis Satwa: Blekok Sawah',
      'Jumlah Satwa: 1',
      'Status Identifikasi: Terkonfirmasi',
      'Kondisi Satwa: Bangkai Utuh',
      'Indikasi Kerusakan: Tidak Ada',
      'Bagian Kerusakan: Nihil',
      'Dampak Operasional: Runway sempat diperiksa 5 menit, operasi normal kembali.',
      'Catatan Tindakan: Sweeping runway & pembersihan FOD selesai.',
    ].join('\n');
  }

  return [
    '*WHR — WILDLIFE HAZARD REPORT*',
    'Tanggal Kejadian: YYYY-MM-DD',
    'Waktu Kejadian (WIB): HH:MM WIB',
    'Sumber Informasi: Laporan ATC / Patroli WHU',
    'Zona: Zona 2',
    'Sub-area: Grass Strip & Drainase',
    'Koordinat GPS: Belum diisi',
    'Jenis Satwa: Blekok Sawah',
    'Jumlah Satwa: 5',
    'Kondisi Satwa: Hidup Aktif / Berkelompok',
    'Tingkat Risiko: Sedang',
    'Potensi Dampak Penerbangan: Berisiko crossing jalur approach jika tidak dihalau',
    'Kronologi: Terlihat kawanan satwa mencari makan di tepi drainase sisi udara.',
    'Tindakan Dispersal: Dispersal Akustik, Monitoring Berkelanjutan',
    'Hasil Penanganan: Kawanan menjauh ke luar perimeter sisi udara.',
    'Status Tindak Lanjut: Selesai / Terkendali',
  ].join('\n');
}

export function formatOfficialReportForWhatsApp(
  doc: OfficialReportDocument,
  _masterSpecies: MasterBurungBab2Item[] = []
): string {
  const effectiveWaktuLaporan =
    doc.isFrozen && doc.frozenData?.waktuLaporanWib
      ? doc.frozenData.waktuLaporanWib
      : doc.waktuLaporanWib;

  const lines: string[] = [];

  if (doc.reportType === 'WOR') {
    const wor = (doc.isFrozen && doc.frozenData?.worData) || doc.worData;
    const summary = wor ? computeWorSummary(wor) : null;
    lines.push('*WOR — WILDLIFE OBSERVATION REPORT*');
    lines.push(`No. Dokumen: ${strOrUnfilled(doc.documentNumber)}`);
    lines.push(`Status: ${doc.status}${doc.isFrozen ? ' [Data Dibekukan]' : ''}`);
    lines.push(`Waktu Laporan (WIB): ${strOrUnfilled(effectiveWaktuLaporan)}`);
    lines.push(
      `Pelapor: ${strOrUnfilled(doc.pelapor?.nama)} (NIP: ${strOrUnfilled(doc.pelapor?.nip)})`
    );
    lines.push(`Pleton: ${strOrUnfilled(wor?.pleton || doc.pleton)}`);

    if (!wor) {
      lines.push('Data WOR: Belum diisi');
    } else {
      lines.push(`Tanggal Patroli: ${strOrUnfilled(wor.tanggalPatroli || doc.tanggalPatroli)}`);
      lines.push(`Shift: ${strOrUnfilled(wor.shiftDinas || doc.shiftDinas)}`);
      const durasi =
        typeof wor.durasiPatroliMenit === 'number' && Number.isFinite(wor.durasiPatroliMenit)
          ? ` (${wor.durasiPatroliMenit} menit)`
          : '';
      const waktuPatroli =
        wor.waktuPatroliMulai || wor.waktuPatroliSelesai
          ? `${strOrUnfilled(wor.waktuPatroliMulai)} – ${strOrUnfilled(wor.waktuPatroliSelesai)} WIB${durasi}`
          : 'Belum diisi';
      lines.push(`Waktu Patroli: ${waktuPatroli}`);
      lines.push(`Kendaraan/Unit: ${triText(wor.kendaraanUnit)}`);
      lines.push(
        `Personel: ${
          wor.personelBertugas && wor.personelBertugas.length > 0
            ? wor.personelBertugas.join(', ')
            : 'Belum diisi'
        }`
      );
      lines.push(`Rute Area: ${triText(wor.ruteAreaPatroli)}`);
      lines.push(`Fokus Grid: ${triText(wor.fokusGrid)}`);
      lines.push(`Kondisi Cuaca: ${triText(wor.kondisiCuaca)}`);
      lines.push(`Jarak Pandang: ${triText(wor.jarakPandang)}`);
      lines.push(`Suhu/Kelembaban: ${triText(wor.suhuKelembaban)}`);
      lines.push(`Angin: ${triText(wor.angin)}`);
      lines.push(`Situasi Operasional: ${triText(wor.situasiOperasional)}`);

      lines.push('');
      lines.push('*Temuan Zona (1–6):*');
      if (wor.nihilTemuanKeseluruhan) {
        lines.push('Nihil temuan satwa di seluruh zona yang diamati.');
      }
      for (const z of wor.zones || []) {
        if (z.statusPengamatan !== 'Sudah diamati') {
          lines.push(`- ${z.zoneCode}: ${z.statusPengamatan || 'Belum diamati'}`);
          continue;
        }
        const rows = (z.spesiesList || []).filter((s) => (s.spesies || '').trim() && Number(s.jumlah) > 0);
        if (rows.length > 0) {
          const detail = rows
            .map(
              (s) =>
                `${formatSpeciesWithBab2Note(s.spesies, s)} ${s.jumlah} ekor${
                  s.perilaku ? ` (${s.perilaku})` : ''
                }`
            )
            .join('; ');
          lines.push(`- ${z.zoneCode}: ${detail}`);
        } else if (z.nihilTemuan) {
          lines.push(`- ${z.zoneCode}: Nihil temuan`);
        } else {
          lines.push(`- ${z.zoneCode}: Sudah diamati (Belum diisi rincian)`);
        }
      }

      if (summary) {
        lines.push(
          `Total Rekap: ${summary.totalIndividuObserved} ekor · ${summary.observedZoneCount}/6 zona diamati`
        );
      }

      const nlFlags: string[] = [];
      if (wor.nonLethal?.mobileDispersal) nlFlags.push('Mobile Dispersal');
      if (wor.nonLethal?.auditoryDeterrent) nlFlags.push('Auditory Deterrent');
      if (wor.nonLethal?.visualDeterrent) nlFlags.push('Visual Deterrent');
      if (wor.nonLethal?.flywayMonitoring) nlFlags.push('Flyway Monitoring');
      if (wor.nonLethal?.klaksonSirene) nlFlags.push('Klakson/Sirene');
      if (wor.nonLethal?.pyrotechnic) nlFlags.push('Pyrotechnic');
      if (wor.nonLethal?.penangkapanRelokasi) nlFlags.push('Penangkapan/Relokasi');
      if (wor.nonLethal?.lainnyaChecked && wor.nonLethal?.lainnyaDetail) {
        nlFlags.push(wor.nonLethal.lainnyaDetail);
      }
      lines.push(`Tindakan Non-Lethal: ${nlFlags.length > 0 ? nlFlags.join(', ') : 'Belum diisi'}`);

      if (wor.selectiveLethal?.status === 'dilakukan') {
        lines.push(
          `Selective Lethal: Dilakukan — ${strOrUnfilled(wor.selectiveLethal.spesies)} (${
            wor.selectiveLethal.jumlah ?? 'Belum diisi'
          } ekor, ${strOrUnfilled(wor.selectiveLethal.metode)})`
        );
      } else if (wor.selectiveLethal?.status === 'tidak_dilakukan') {
        lines.push('Selective Lethal: Tidak dilakukan');
      }

      lines.push(`Kesimpulan: ${strOrUnfilled(wor.kesimpulanNarasi)}`);
      lines.push(`Tindak Lanjut: ${strOrUnfilled(wor.tindakLanjutMitigasi)}`);
    }
  } else if (doc.reportType === 'WSR') {
    const wsr = (doc.isFrozen && doc.frozenData?.wsrData) || doc.wsrData;
    lines.push('*WSR — WILDLIFE STRIKE REPORT*');
    lines.push(`No. Dokumen: ${strOrUnfilled(doc.documentNumber)}`);
    lines.push(`Status: ${doc.status}${doc.isFrozen ? ' [Data Dibekukan]' : ''}`);
    lines.push(`Waktu Laporan (WIB): ${strOrUnfilled(effectiveWaktuLaporan)}`);
    lines.push(
      `Pelapor: ${strOrUnfilled(doc.pelapor?.nama)} (NIP: ${strOrUnfilled(doc.pelapor?.nip)})`
    );

    if (!wsr) {
      lines.push('Data WSR: Belum diisi');
    } else {
      const sumberList: string[] = [];
      if (wsr.sumberInformasi?.atcTower) sumberList.push('ATC Tower');
      if (wsr.sumberInformasi?.pilot) sumberList.push('Pilot');
      if (wsr.sumberInformasi?.groundHandling) sumberList.push('Ground Handling');
      if (wsr.sumberInformasi?.patroliWhu) sumberList.push('Patroli WHU');
      if (wsr.sumberInformasi?.lainnyaChecked && wsr.sumberInformasi?.lainnyaText) {
        sumberList.push(wsr.sumberInformasi.lainnyaText);
      }
      lines.push(`Tanggal Kejadian: ${strOrUnfilled(wsr.tanggalKejadian)}`);
      lines.push(
        `Waktu Kejadian (WIB): ${
          wsr.waktuKejadianWib ? `${wsr.waktuKejadianWib} WIB` : 'Belum diisi'
        }`
      );
      lines.push(`Sumber Informasi: ${sumberList.length > 0 ? sumberList.join(', ') : 'Belum diisi'}`);
      lines.push(`Maskapai: ${strOrUnfilled(wsr.maskapai)}`);
      lines.push(`No. Penerbangan: ${strOrUnfilled(wsr.flightNumber)}`);
      lines.push(`Tipe Pesawat: ${strOrUnfilled(wsr.tipePesawat)}`);
      lines.push(`Registrasi PK: ${strOrUnfilled(wsr.registrasiPK)}`);
      lines.push(`Rute: ${strOrUnfilled(wsr.ruteAsalTujuan)}`);
      lines.push(`Fase Penerbangan: ${strOrUnfilled(wsr.fasePenerbangan)}`);
      lines.push(`Runway/Taxiway: ${strOrUnfilled(wsr.runwayTaxiway)}`);
      lines.push(`Zona: ${strOrUnfilled(wsr.zonaLokasi)}`);
      lines.push(`Sub-area: ${strOrUnfilled(wsr.subArea)}`);
      lines.push(`Koordinat GPS: ${strOrUnfilled(wsr.koordinatGps)}`);
      lines.push(`Jenis Satwa: ${formatSpeciesWithBab2Note(wsr.jenisSatwa, wsr.speciesMeta)}`);
      lines.push(
        `Jumlah Satwa: ${
          typeof wsr.jumlahSatwa === 'number' && Number.isFinite(wsr.jumlahSatwa)
            ? `${wsr.jumlahSatwa} ekor`
            : 'Belum diisi'
        }`
      );
      lines.push(`Status Identifikasi: ${strOrUnfilled(wsr.statusIdentifikasi)}`);

      const conds: string[] = [];
      if (wsr.kondisiSatwa?.bangkaiUtuh) conds.push('Bangkai Utuh');
      if (wsr.kondisiSatwa?.serpihanBulu) conds.push('Serpihan Bulu');
      if (wsr.kondisiSatwa?.darahJejak) conds.push('Darah/Jejak');
      if (wsr.kondisiSatwa?.satwaHidupTerlihat) conds.push('Satwa Hidup Terlihat');
      if (wsr.kondisiSatwa?.tidakDitemukanBuktiFisik) conds.push('Tidak Ditemukan Bukti Fisik');
      lines.push(`Kondisi Satwa: ${conds.length > 0 ? conds.join(', ') : 'Belum diisi'}`);

      lines.push(`Indikasi Kerusakan: ${strOrUnfilled(wsr.indikasiKerusakan)}`);
      lines.push(`Bagian Kerusakan: ${strOrUnfilled(wsr.bagianKerusakan)}`);
      lines.push(`Dampak Operasional: ${triText(wsr.dampakOperasional)}`);
      if (wsr.weatherSnapshot?.available) {
        lines.push(
          `Cuaca (${wsr.weatherSnapshot.sumber || 'Resmi'}): ${strOrUnfilled(
            wsr.weatherSnapshot.kondisiCuaca
          )}, ${
            wsr.weatherSnapshot.suhuC !== null ? `${wsr.weatherSnapshot.suhuC}°C` : 'Belum diisi'
          }, Angin ${strOrUnfilled(wsr.weatherSnapshot.anginText)}, Vis ${strOrUnfilled(
            wsr.weatherSnapshot.jarakPandangText
          )}`
        );
      } else {
        lines.push('Cuaca: Belum diisi');
      }
      lines.push(`Catatan Tindakan: ${strOrUnfilled(wsr.catatanTindakan)}`);
    }
  } else {
    const whr = (doc.isFrozen && doc.frozenData?.whrData) || doc.whrData;
    lines.push('*WHR — WILDLIFE HAZARD REPORT*');
    lines.push(`No. Dokumen: ${strOrUnfilled(doc.documentNumber)}`);
    lines.push(`Status: ${doc.status}${doc.isFrozen ? ' [Data Dibekukan]' : ''}`);
    lines.push(`Waktu Laporan (WIB): ${strOrUnfilled(effectiveWaktuLaporan)}`);
    lines.push(
      `Pelapor: ${strOrUnfilled(doc.pelapor?.nama)} (NIP: ${strOrUnfilled(doc.pelapor?.nip)})`
    );

    if (!whr) {
      lines.push('Data WHR: Belum diisi');
    } else {
      lines.push(`Tanggal Kejadian: ${strOrUnfilled(whr.tanggalKejadian)}`);
      lines.push(
        `Waktu Kejadian (WIB): ${
          whr.waktuKejadianWib ? `${whr.waktuKejadianWib} WIB` : 'Belum diisi'
        }`
      );
      lines.push(`Sumber Informasi: ${strOrUnfilled(whr.sumberInformasi)}`);
      lines.push(`Zona: ${strOrUnfilled(whr.zonaLokasi)}`);
      lines.push(`Sub-area: ${strOrUnfilled(whr.subArea)}`);
      lines.push(`Koordinat GPS: ${strOrUnfilled(whr.koordinatGps)}`);
      lines.push(`Jenis Satwa: ${formatSpeciesWithBab2Note(whr.jenisSatwa, whr.speciesMeta)}`);
      lines.push(
        `Jumlah Satwa: ${
          whr.jumlahNihil
            ? 'Nihil (0 ekor)'
            : typeof whr.jumlahSatwa === 'number' && Number.isFinite(whr.jumlahSatwa)
            ? `${whr.jumlahSatwa} ekor`
            : 'Belum diisi'
        }`
      );
      const conds: string[] = [];
      if (whr.kondisiSatwa?.hidupAktif) conds.push('Hidup Aktif');
      if (whr.kondisiSatwa?.terluka) conds.push('Terluka');
      if (whr.kondisiSatwa?.mati) conds.push('Mati');
      if (whr.kondisiSatwa?.berkelompok) conds.push('Berkelompok');
      lines.push(`Kondisi Satwa: ${conds.length > 0 ? conds.join(', ') : 'Belum diisi'}`);
      lines.push(`Tingkat Risiko: ${strOrUnfilled(whr.tingkatRisiko)}`);
      lines.push(`Potensi Dampak Penerbangan: ${strOrUnfilled(whr.potensiDampakPenerbangan)}`);
      if (whr.weatherSnapshot?.available) {
        lines.push(
          `Cuaca (${whr.weatherSnapshot.sumber || 'Resmi'}): ${strOrUnfilled(
            whr.weatherSnapshot.kondisiCuaca
          )}, ${
            whr.weatherSnapshot.suhuC !== null ? `${whr.weatherSnapshot.suhuC}°C` : 'Belum diisi'
          }, Angin ${strOrUnfilled(whr.weatherSnapshot.anginText)}, Vis ${strOrUnfilled(
            whr.weatherSnapshot.jarakPandangText
          )}`
        );
      } else {
        lines.push('Cuaca: Belum diisi');
      }
      lines.push(`Kronologi: ${strOrUnfilled(whr.kronologi)}`);

      const disps: string[] = [];
      if (whr.tindakanDispersal?.dispersalAkustik) disps.push('Dispersal Akustik');
      if (whr.tindakanDispersal?.dispersalPyrotechnic) disps.push('Dispersal Pyrotechnic');
      if (whr.tindakanDispersal?.penangkapanRelokasi) disps.push('Penangkapan/Relokasi');
      if (whr.tindakanDispersal?.monitoringBerkelanjutan) disps.push('Monitoring Berkelanjutan');
      lines.push(`Tindakan Dispersal: ${disps.length > 0 ? disps.join(', ') : 'Belum diisi'}`);
      lines.push(`Hasil Penanganan: ${strOrUnfilled(whr.hasilPenanganan)}`);
      lines.push(`Status Tindak Lanjut: ${strOrUnfilled(whr.statusTindakLanjut)}`);
    }
  }

  lines.push('');
  lines.push(
    doc.verifikator?.nama
      ? `Verifikator (Dept. Head): ${doc.verifikator.nama} (${doc.verifikator.verifiedAtWib})`
      : 'Verifikator: Belum diverifikasi'
  );

  return lines.join('\n');
}

export function detectWhatsAppReportType(text: string): OfficialReportType {
  const upper = String(text || '').toUpperCase();
  if (
    /\bWSR\b|WILDLIFE\s+STRIKE|BIRD\s*STRIKE|REGISTRASI\s*PK|NO\.?\s*PENERBANGAN|FASE\s+PENERBANGAN|INDIKASI\s+KERUSAKAN/.test(
      upper
    )
  ) {
    return 'WSR';
  }
  if (
    /\bWHR\b|WILDLIFE\s+HAZARD\s+REPORT|OCCURRENCE|POTENSI\s+DAMPAK|TINGKAT\s+RISIKO|DISPERSAL\s+AKUSTIK/.test(
      upper
    )
  ) {
    return 'WHR';
  }
  return 'WOR';
}

function cleanInputVal(raw?: string): string {
  if (!raw) return '';
  const val = raw.replace(/\s+/g, ' ').trim();
  if (!val || /^belum diisi$/i.test(val) || /^belum diamati$/i.test(val) || val === '-' || /^YYYY-MM-DD/i.test(val) || /^HH:MM/i.test(val)) {
    return '';
  }
  return val;
}

function extractKeyValues(text: string): Record<string, string> {
  const map: Record<string, string> = {};
  const lines = String(text || '').split(/\r?\n/);
  for (const line of lines) {
    const cleanedLine = line.replace(/^\s*[-•*]\s*/, '').replace(/\*/g, '').trim();
    const colonIdx = cleanedLine.indexOf(':');
    if (colonIdx > 1 && colonIdx < 40) {
      const key = cleanedLine.slice(0, colonIdx).trim().toLowerCase();
      const val = cleanedLine.slice(colonIdx + 1).trim();
      if (key && val) {
        map[key] = val;
      }
    }
  }
  return map;
}

function findKv(kv: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    const lower = k.toLowerCase();
    for (const [mk, mv] of Object.entries(kv)) {
      if (mk === lower || mk.startsWith(lower)) {
        const cleaned = cleanInputVal(mv);
        if (cleaned) return cleaned;
      }
    }
  }
  return '';
}

function parseIsoDateFromText(raw: string): string {
  const m = raw.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  return m ? m[1] : '';
}

function parseHhMmFromText(raw: string): string {
  const m = raw.match(/\b([01]\d|2[0-3])[:.]([0-5]\d)\b/);
  return m ? `${m[1]}:${m[2]}` : '';
}

function resolveSpeciesSelection(
  rawName: string,
  masterSpecies: MasterBurungBab2Item[]
): { displayName: string; meta: SpeciesSelectionMeta } {
  const cleaned = rawName.trim();
  const matched = findMasterSpeciesMatch(masterSpecies, undefined, cleaned) ||
    masterSpecies.find((m) => {
      const n = cleaned.toLowerCase();
      return (
        m.nama_lokal.toLowerCase().includes(n) ||
        n.includes(m.nama_lokal.toLowerCase()) ||
        m.nama_latin.toLowerCase() === n
      );
    });

  if (matched) {
    return {
      displayName: formatMasterSpeciesLabel(matched),
      meta: {
        kode: matched.kode,
        namaLokal: matched.nama_lokal,
        namaLatin: matched.nama_latin,
        kategoriRisiko: matched.kategori_risiko,
        skorRisiko: matched.skor_risiko,
        isUnregistered: false,
        statusReview: null,
      },
    };
  }

  return {
    displayName: cleaned,
    meta: {
      kode: null,
      namaLokal: cleaned,
      namaLatin: '',
      kategoriRisiko: 'Belum Dinilai',
      skorRisiko: null,
      isUnregistered: true,
      statusReview: 'Menunggu review admin',
    },
  };
}

function extractSpeciesFromSegment(
  segment: string,
  masterSpecies: MasterBurungBab2Item[],
  unmatchedWarnings: string[]
): WorZoneSpeciesItem[] {
  const items: WorZoneSpeciesItem[] = [];
  const parts = segment
    .split(/[;,\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (/^(nihil|aman|kosong|tidak ada|belum diamati|belum diisi)/i.test(part)) continue;

    // Match patterns like "Blekok Sawah 4 ekor (mencari makan)" or "2 ekor Biawak"
    let spRaw = '';
    let qty = 1;
    let perilaku = '';

    const parenMatch = part.match(/\(([^)]+)\)/);
    let cleanPart = part;
    if (parenMatch) {
      const inside = parenMatch[1].trim();
      // Ignore Latin scientific names inside parentheses if matched cleanly later; keep behavior if non-latin
      if (/makan|terbang|melintas|bertengger|istirahat|mencari|berkumpul|lari/i.test(inside)) {
        perilaku = inside;
        cleanPart = part.replace(parenMatch[0], '').trim();
      }
    }

    const tailQty = cleanPart.match(/^(.+?)\s+(\d+)\s*(?:ekor|ind|individu)?$/i);
    const headQty = cleanPart.match(/^(\d+)\s*(?:ekor|ind|individu)?\s+(.+)$/i);
    if (tailQty) {
      spRaw = tailQty[1].trim();
      qty = Math.max(1, parseInt(tailQty[2], 10));
    } else if (headQty) {
      qty = Math.max(1, parseInt(headQty[1], 10));
      spRaw = headQty[2].trim();
    } else {
      spRaw = cleanPart.replace(/\s+\[Di luar Master BAB 2\]$/i, '').trim();
    }

    spRaw = spRaw.replace(/^[-•\s]+/, '').trim();
    if (!spRaw || spRaw.length < 2) continue;

    const resolved = resolveSpeciesSelection(spRaw, masterSpecies);
    if (resolved.meta.isUnregistered) {
      unmatchedWarnings.push(spRaw);
    }

    items.push({
      id: `wa-sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      spesies: resolved.displayName,
      jumlah: qty,
      perilaku: perilaku || undefined,
      speciesKode: resolved.meta.kode,
      namaLokal: resolved.meta.namaLokal,
      namaLatin: resolved.meta.namaLatin,
      kategoriRisikoBab2: resolved.meta.kategoriRisiko,
      isUnregistered: resolved.meta.isUnregistered,
      statusReview: resolved.meta.statusReview,
    });
  }

  return items;
}

export interface ParsedWhatsAppReportResult {
  reportType: OfficialReportType;
  activityDate: string;
  pleton: string;
  worData?: WorReportData;
  wsrData?: WsrReportData;
  whrData?: WhrReportData;
  extractedSummary: string[];
  matchedFieldsCount: number;
  unmatchedSpeciesWarnings: string[];
}

export function parseWhatsAppToOfficialReportPatch(
  rawText: string,
  requestedType: OfficialReportType | 'AUTO' = 'AUTO',
  masterSpecies: MasterBurungBab2Item[] = [],
  defaultPleton: string = ''
): ParsedWhatsAppReportResult {
  const text = String(rawText || '').trim();
  const reportType: OfficialReportType =
    requestedType === 'AUTO' ? detectWhatsAppReportType(text) : requestedType;
  const kv = extractKeyValues(text);
  const extractedSummary: string[] = [];
  const unmatchedSpeciesWarnings: string[] = [];
  let matchedFieldsCount = 0;

  const rawDateField = findKv(kv, ['tanggal patroli', 'tanggal kejadian', 'tanggal', 'tgl']);
  const activityDate = parseIsoDateFromText(rawDateField || text);
  const pletonRaw =
    findKv(kv, ['pleton', 'grup', 'regu']) ||
    (text.match(/\b(Pleton\s+(?:Alpha|Bravo|Charlie|Delta|[A-Za-z0-9]+))\b/i)?.[1] || '');
  const pleton = pletonRaw || defaultPleton;

  if (reportType === 'WOR') {
    const wor = createEmptyWorData(pleton);
    if (activityDate) {
      wor.tanggalPatroli = activityDate;
      extractedSummary.push(`Tanggal Patroli: ${activityDate}`);
      matchedFieldsCount++;
    }
    if (pletonRaw) {
      wor.pleton = pletonRaw;
      extractedSummary.push(`Pleton: ${pletonRaw}`);
      matchedFieldsCount++;
    }

    const shiftRaw = findKv(kv, ['shift', 'dinas']) || text;
    if (/dinas\s*pagi|shift\s*pagi/i.test(shiftRaw)) {
      wor.shiftDinas = 'Dinas Pagi';
      extractedSummary.push('Shift: Dinas Pagi');
      matchedFieldsCount++;
    } else if (/dinas\s*malam|shift\s*malam/i.test(shiftRaw)) {
      wor.shiftDinas = 'Dinas Malam';
      extractedSummary.push('Shift: Dinas Malam');
      matchedFieldsCount++;
    }

    const unit = findKv(kv, ['kendaraan/unit', 'kendaraan', 'unit', 'armada']);
    if (unit) {
      wor.kendaraanUnit = createValueTriState(unit);
      extractedSummary.push(`Kendaraan/Unit: ${unit}`);
      matchedFieldsCount++;
    }

    const personelRaw = findKv(kv, ['personel', 'petugas']);
    if (personelRaw) {
      wor.personelBertugas = personelRaw
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (wor.personelBertugas.length > 0) {
        extractedSummary.push(`Personel: ${wor.personelBertugas.join(', ')}`);
        matchedFieldsCount++;
      }
    }

    const rute = findKv(kv, ['rute area', 'rute']);
    if (rute) {
      wor.ruteAreaPatroli = createValueTriState(rute);
      matchedFieldsCount++;
    }
    const grid = findKv(kv, ['fokus grid', 'grid']);
    if (grid) {
      wor.fokusGrid = createValueTriState(grid);
      matchedFieldsCount++;
    }
    const situasi = findKv(kv, ['situasi operasional', 'situasi']);
    if (situasi) {
      wor.situasiOperasional = createValueTriState(situasi);
      matchedFieldsCount++;
    }
    const cuaca = findKv(kv, ['kondisi cuaca', 'cuaca']);
    if (cuaca) {
      wor.kondisiCuaca = createValueTriState(cuaca);
      extractedSummary.push(`Cuaca: ${cuaca}`);
      matchedFieldsCount++;
    }
    const vis = findKv(kv, ['jarak pandang', 'visibility']);
    if (vis) {
      wor.jarakPandang = createValueTriState(vis);
      matchedFieldsCount++;
    }
    const suhu = findKv(kv, ['suhu/kelembaban', 'suhu']);
    if (suhu) {
      wor.suhuKelembaban = createValueTriState(suhu);
      matchedFieldsCount++;
    }
    const angin = findKv(kv, ['angin']);
    if (angin) {
      wor.angin = createValueTriState(angin);
      matchedFieldsCount++;
    }

    // Parse Zona 1..6 lines ("- Z1: ...", "Zona 1: ...", or inline "Zona 1 Blekok 4 ekor")
    const zoneCodes: WorZoneCode[] = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'];
    const lines = text.split(/\r?\n/);
    for (const zCode of zoneCodes) {
      const zNum = zCode.slice(1);
      const matchingLines = lines.filter((l) =>
        new RegExp(`(?:^|\\s|-|•)(?:${zCode}|zona\\s*${zNum})\\b\\s*[:\\-]?`, 'i').test(l)
      );
      if (matchingLines.length === 0) continue;

      const idx = wor.zones.findIndex((z) => z.zoneCode === zCode);
      if (idx < 0) continue;

      for (const ml of matchingLines) {
        const afterColon = ml
          .replace(
            new RegExp(`^.*?(?:${zCode}|zona\\s*${zNum})\\b\\s*[:\\-]?\\s*`, 'i'),
            ''
          )
          .trim();
        if (!afterColon || /^belum diamati$/i.test(afterColon)) continue;

        wor.zones[idx].statusPengamatan = 'Sudah diamati';
        if (/nihil/i.test(afterColon)) {
          wor.zones[idx].nihilTemuan = true;
          matchedFieldsCount++;
        } else {
          const parsedSp = extractSpeciesFromSegment(
            afterColon,
            masterSpecies,
            unmatchedSpeciesWarnings
          );
          if (parsedSp.length > 0) {
            let nextList = wor.zones[idx].spesiesList || [];
            for (const spItem of parsedSp) {
              nextList = mergeZoneSpeciesRows(nextList, spItem);
            }
            wor.zones[idx].spesiesList = nextList;
            wor.zones[idx].nihilTemuan = false;
            matchedFieldsCount++;
          }
        }
      }
    }

    // Also handle global Nihil temuan phrase if no species extracted
    if (/nihil temuan.*seluruh zona/i.test(text)) {
      wor.nihilTemuanKeseluruhan = true;
      matchedFieldsCount++;
    }

    // Non-Lethal flags
    const nlRaw = findKv(kv, ['tindakan non-lethal', 'tindakan']) || text;
    if (/mobile\s*dispersal|penghalauan\s*kendaraan/i.test(nlRaw)) {
      wor.nonLethal.mobileDispersal = true;
      matchedFieldsCount++;
    }
    if (/auditory|akustik/i.test(nlRaw)) {
      wor.nonLethal.auditoryDeterrent = true;
      matchedFieldsCount++;
    }
    if (/visual\s*deterrent|laser|lampu/i.test(nlRaw)) {
      wor.nonLethal.visualDeterrent = true;
      matchedFieldsCount++;
    }
    if (/flyway/i.test(nlRaw)) {
      wor.nonLethal.flywayMonitoring = true;
      matchedFieldsCount++;
    }
    if (/klakson|sirene/i.test(nlRaw)) {
      wor.nonLethal.klaksonSirene = true;
      matchedFieldsCount++;
    }
    if (/pyrotechnic|mercon|suar/i.test(nlRaw)) {
      wor.nonLethal.pyrotechnic = true;
      matchedFieldsCount++;
    }
    if (/relokasi|penangkapan/i.test(nlRaw)) {
      wor.nonLethal.penangkapanRelokasi = true;
      matchedFieldsCount++;
    }

    const kesimpulan = findKv(kv, ['kesimpulan']);
    if (kesimpulan) {
      wor.kesimpulanNarasi = kesimpulan;
      matchedFieldsCount++;
    }
    const tindakLanjut = findKv(kv, ['tindak lanjut']);
    if (tindakLanjut) {
      wor.tindakLanjutMitigasi = tindakLanjut;
      matchedFieldsCount++;
    }

    const sum = computeWorSummary(wor);
    if (sum.observedZoneCount > 0 || sum.totalIndividuObserved > 0) {
      extractedSummary.push(
        `Zona Diamati: ${sum.observedZoneCount}/6 (${sum.totalIndividuObserved} ekor teramati)`
      );
    }

    return {
      reportType: 'WOR',
      activityDate,
      pleton: wor.pleton,
      worData: wor,
      extractedSummary,
      matchedFieldsCount,
      unmatchedSpeciesWarnings,
    };
  }

  if (reportType === 'WSR') {
    const wsr = createEmptyWsrData();
    if (activityDate) {
      wsr.tanggalKejadian = activityDate;
      extractedSummary.push(`Tanggal Kejadian: ${activityDate}`);
      matchedFieldsCount++;
    }
    const waktuStr = findKv(kv, ['waktu kejadian (wib)', 'waktu kejadian', 'jam kejadian', 'waktu']);
    const hhmm = parseHhMmFromText(waktuStr || text);
    if (hhmm) {
      wsr.waktuKejadianWib = hhmm;
      extractedSummary.push(`Waktu Kejadian: ${hhmm} WIB`);
      matchedFieldsCount++;
    }

    const sumber = findKv(kv, ['sumber informasi', 'sumber']) || text;
    if (/atc|tower/i.test(sumber)) wsr.sumberInformasi.atcTower = true;
    if (/pilot|aircrew/i.test(sumber)) wsr.sumberInformasi.pilot = true;
    if (/ground\s*handling/i.test(sumber)) wsr.sumberInformasi.groundHandling = true;
    if (/patroli\s*whu/i.test(sumber)) wsr.sumberInformasi.patroliWhu = true;

    const maskapai = findKv(kv, ['maskapai', 'airline']);
    if (maskapai) {
      wsr.maskapai = maskapai;
      extractedSummary.push(`Maskapai: ${maskapai}`);
      matchedFieldsCount++;
    }
    const flightNo =
      findKv(kv, ['no. penerbangan', 'flight number', 'flight']) ||
      (text.match(/\b([A-Z]{2,3}[-\s]?\d{2,4})\b/)?.[1] || '');
    if (flightNo) {
      wsr.flightNumber = flightNo.toUpperCase();
      extractedSummary.push(`Flight: ${wsr.flightNumber}`);
      matchedFieldsCount++;
    }
    const tipePesawat = findKv(kv, ['tipe pesawat', 'aircraft']);
    if (tipePesawat) {
      wsr.tipePesawat = tipePesawat;
      matchedFieldsCount++;
    }
    const regPk =
      findKv(kv, ['registrasi pk', 'registrasi', 'reg']) ||
      (text.match(/\b(PK-[A-Z0-9]{2,4})\b/i)?.[1] || '');
    if (regPk) {
      wsr.registrasiPK = regPk.toUpperCase();
      extractedSummary.push(`Registrasi: ${wsr.registrasiPK}`);
      matchedFieldsCount++;
    }
    const rute = findKv(kv, ['rute asal/tujuan', 'rute']);
    if (rute) {
      wsr.ruteAsalTujuan = rute;
      matchedFieldsCount++;
    }
    const fase = findKv(kv, ['fase penerbangan', 'fase']);
    if (fase) {
      wsr.fasePenerbangan = fase;
      extractedSummary.push(`Fase: ${fase}`);
      matchedFieldsCount++;
    }
    const rwy =
      findKv(kv, ['runway/taxiway', 'runway', 'taxiway']) ||
      (text.match(/\b(Runway\s*0?[67][LR]|0[67][LR]|2[45][LR]|TWY\s*[A-Z0-9]+)\b/i)?.[1] || '');
    if (rwy) {
      wsr.runwayTaxiway = rwy;
      extractedSummary.push(`Runway/TWY: ${rwy}`);
      matchedFieldsCount++;
    }
    const zona =
      findKv(kv, ['zona lokasi', 'zona']) ||
      (text.match(/\b(Zona\s*[1-6]|Z[1-6])\b/i)?.[1] || '');
    if (zona) {
      wsr.zonaLokasi = zona;
      matchedFieldsCount++;
    }
    const subArea = findKv(kv, ['sub-area', 'subarea', 'lokasi detail']);
    if (subArea) {
      wsr.subArea = subArea;
      matchedFieldsCount++;
    }
    const gps = findKv(kv, ['koordinat gps', 'koordinat']);
    if (gps) {
      wsr.koordinatGps = gps;
      matchedFieldsCount++;
    }

    const spRaw = findKv(kv, ['jenis satwa', 'spesies', 'satwa']);
    if (spRaw) {
      const cleanedSp = spRaw.replace(/\s+\[Di luar Master BAB 2\]$/i, '').trim();
      const resolved = resolveSpeciesSelection(cleanedSp, masterSpecies);
      wsr.jenisSatwa = resolved.displayName;
      wsr.speciesMeta = resolved.meta;
      if (resolved.meta.isUnregistered) unmatchedSpeciesWarnings.push(cleanedSp);
      extractedSummary.push(`Satwa: ${resolved.displayName}`);
      matchedFieldsCount++;
    }

    const qtyRaw = findKv(kv, ['jumlah satwa', 'jumlah']);
    if (qtyRaw) {
      const n = parseInt(qtyRaw.replace(/[^0-9]/g, ''), 10);
      if (Number.isFinite(n) && n > 0) {
        wsr.jumlahSatwa = n;
        matchedFieldsCount++;
      }
    }

    const statusId = findKv(kv, ['status identifikasi']);
    if (statusId) {
      wsr.statusIdentifikasi = statusId;
      matchedFieldsCount++;
    }

    const condRaw = findKv(kv, ['kondisi satwa']) || '';
    if (/bangkai\s*utuh/i.test(condRaw)) wsr.kondisiSatwa.bangkaiUtuh = true;
    if (/bulu|serpihan/i.test(condRaw)) wsr.kondisiSatwa.serpihanBulu = true;
    if (/darah|jejak/i.test(condRaw)) wsr.kondisiSatwa.darahJejak = true;
    if (/hidup/i.test(condRaw)) wsr.kondisiSatwa.satwaHidupTerlihat = true;
    if (/tidak ditemukan bukti/i.test(condRaw)) wsr.kondisiSatwa.tidakDitemukanBuktiFisik = true;

    const kerusakan = findKv(kv, ['indikasi kerusakan', 'kerusakan']);
    if (kerusakan) {
      wsr.indikasiKerusakan = /tidak/i.test(kerusakan)
        ? 'Tidak Ada'
        : /ada/i.test(kerusakan)
        ? 'Ada'
        : kerusakan;
      matchedFieldsCount++;
    }
    const bagianKerusakan = findKv(kv, ['bagian kerusakan']);
    if (bagianKerusakan) {
      wsr.bagianKerusakan = bagianKerusakan;
      matchedFieldsCount++;
    }
    const dampak = findKv(kv, ['dampak operasional', 'dampak']);
    if (dampak) {
      wsr.dampakOperasional = createValueTriState(dampak);
      matchedFieldsCount++;
    }
    const catatan = findKv(kv, ['catatan tindakan', 'tindakan']);
    if (catatan) {
      wsr.catatanTindakan = catatan;
      matchedFieldsCount++;
    }

    return {
      reportType: 'WSR',
      activityDate,
      pleton,
      wsrData: wsr,
      extractedSummary,
      matchedFieldsCount,
      unmatchedSpeciesWarnings,
    };
  }

  // WHR
  const whr = createEmptyWhrData();
  if (activityDate) {
    whr.tanggalKejadian = activityDate;
    extractedSummary.push(`Tanggal Kejadian: ${activityDate}`);
    matchedFieldsCount++;
  }
  const waktuStr = findKv(kv, ['waktu kejadian (wib)', 'waktu kejadian', 'jam kejadian', 'waktu']);
  const hhmm = parseHhMmFromText(waktuStr || text);
  if (hhmm) {
    whr.waktuKejadianWib = hhmm;
    extractedSummary.push(`Waktu Kejadian: ${hhmm} WIB`);
    matchedFieldsCount++;
  }
  const sumber = findKv(kv, ['sumber informasi', 'sumber']);
  if (sumber) {
    whr.sumberInformasi = sumber;
    matchedFieldsCount++;
  }
  const zona =
    findKv(kv, ['zona lokasi', 'zona']) ||
    (text.match(/\b(Zona\s*[1-6]|Z[1-6])\b/i)?.[1] || '');
  if (zona) {
    whr.zonaLokasi = zona;
    extractedSummary.push(`Zona: ${zona}`);
    matchedFieldsCount++;
  }
  const subArea = findKv(kv, ['sub-area', 'subarea', 'lokasi detail', 'lokasi']);
  if (subArea) {
    whr.subArea = subArea;
    matchedFieldsCount++;
  }
  const gps = findKv(kv, ['koordinat gps', 'koordinat']);
  if (gps) {
    whr.koordinatGps = gps;
    matchedFieldsCount++;
  }

  const spRaw = findKv(kv, ['jenis satwa', 'spesies', 'satwa']);
  if (spRaw) {
    const cleanedSp = spRaw.replace(/\s+\[Di luar Master BAB 2\]$/i, '').trim();
    const resolved = resolveSpeciesSelection(cleanedSp, masterSpecies);
    whr.jenisSatwa = resolved.displayName;
    whr.speciesMeta = resolved.meta;
    if (resolved.meta.isUnregistered) unmatchedSpeciesWarnings.push(cleanedSp);
    extractedSummary.push(`Satwa: ${resolved.displayName}`);
    matchedFieldsCount++;
  }

  const qtyRaw = findKv(kv, ['jumlah satwa', 'jumlah']);
  if (qtyRaw) {
    if (/nihil/i.test(qtyRaw)) {
      whr.jumlahNihil = true;
      whr.jumlahSatwa = 0;
      matchedFieldsCount++;
    } else {
      const n = parseInt(qtyRaw.replace(/[^0-9]/g, ''), 10);
      if (Number.isFinite(n) && n > 0) {
        whr.jumlahSatwa = n;
        extractedSummary.push(`Jumlah: ${n} ekor`);
        matchedFieldsCount++;
      }
    }
  }

  const condRaw = findKv(kv, ['kondisi satwa']) || '';
  if (/hidup/i.test(condRaw)) whr.kondisiSatwa.hidupAktif = true;
  if (/luka/i.test(condRaw)) whr.kondisiSatwa.terluka = true;
  if (/mati/i.test(condRaw)) whr.kondisiSatwa.mati = true;
  if (/kelompok|kawanan/i.test(condRaw)) whr.kondisiSatwa.berkelompok = true;

  const risiko = findKv(kv, ['tingkat risiko', 'risiko']);
  if (risiko) {
    whr.tingkatRisiko = /tinggi|high|ekstrem/i.test(risiko)
      ? 'Tinggi'
      : /sedang|medium/i.test(risiko)
      ? 'Sedang'
      : /rendah|low/i.test(risiko)
      ? 'Rendah'
      : risiko;
    extractedSummary.push(`Tingkat Risiko: ${whr.tingkatRisiko}`);
    matchedFieldsCount++;
  }

  const potensi = findKv(kv, ['potensi dampak penerbangan', 'potensi dampak']);
  if (potensi) {
    whr.potensiDampakPenerbangan = potensi;
    matchedFieldsCount++;
  }
  const kronologi = findKv(kv, ['kronologi']);
  if (kronologi) {
    whr.kronologi = kronologi;
    matchedFieldsCount++;
  }

  const dispRaw = findKv(kv, ['tindakan dispersal', 'tindakan']) || text;
  if (/akustik|klakson|sirene/i.test(dispRaw)) {
    whr.tindakanDispersal.dispersalAkustik = true;
    matchedFieldsCount++;
  }
  if (/pyrotechnic|mercon|suar/i.test(dispRaw)) {
    whr.tindakanDispersal.dispersalPyrotechnic = true;
    matchedFieldsCount++;
  }
  if (/relokasi|tangkap|penangkapan/i.test(dispRaw)) {
    whr.tindakanDispersal.penangkapanRelokasi = true;
    matchedFieldsCount++;
  }
  if (/monitoring/i.test(dispRaw)) {
    whr.tindakanDispersal.monitoringBerkelanjutan = true;
    matchedFieldsCount++;
  }

  const hasil = findKv(kv, ['hasil penanganan', 'hasil']);
  if (hasil) {
    whr.hasilPenanganan = hasil;
    matchedFieldsCount++;
  }
  const statusTindak = findKv(kv, ['status tindak lanjut']);
  if (statusTindak) {
    whr.statusTindakLanjut = statusTindak;
    matchedFieldsCount++;
  }

  return {
    reportType: 'WHR',
    activityDate,
    pleton,
    whrData: whr,
    extractedSummary,
    matchedFieldsCount,
    unmatchedSpeciesWarnings,
  };
}

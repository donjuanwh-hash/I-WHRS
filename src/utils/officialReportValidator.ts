import {
  OfficialReportDocument,
  OfficialReportStatus,
  WeatherSnapshot,
  computeWorRecapMatrix,
  computeWorSummary,
} from '../types/officialReports';
import { MasterBurungBab2Item } from '../data/masterBurungBab2';
import { getServerAdjustedNow } from './serverTimeAndWeather';

export interface OfficialReportValidationResult {
  missingFields: string[];
  contradictions: string[];
  isReadyForSubmission: boolean;
  isReadyForValidation: boolean;
  needsDraftWatermark: boolean;
  watermarkReason: string;
}

const FINAL_STATUSES = new Set<OfficialReportStatus>(['Tervalidasi', 'Final Report', 'Selesai']);

export function isOfficialReportFinalStatus(status: OfficialReportStatus): boolean {
  return FINAL_STATUSES.has(status);
}

/**
 * Compute WIB current date (YYYY-MM-DD) and HH:mm using Asia/Jakarta
 * corrected against server clock when synced.
 */
export function getCurrentWibDateAndTime(now: Date = getServerAdjustedNow()): {
  dateStr: string;
  timeStr: string;
  fullWibLabel: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hour = get('hour') === '24' ? '00' : get('hour');
  const minute = get('minute');

  const dateStr = `${year}-${month}-${day}`;
  const timeStr = `${hour}:${minute}`;
  return {
    dateStr,
    timeStr,
    fullWibLabel: `${dateStr} ${timeStr} WIB`,
  };
}

function parseWibTimestamp(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const cleanTime = timeStr && /^\d{2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : '00:00';
  const parsed = Date.parse(`${dateStr}T${cleanTime}:00+07:00`);
  return Number.isNaN(parsed) ? null : parsed;
}

function parseWaktuLaporanMs(waktuLaporanWib?: string): number | null {
  if (!waktuLaporanWib) return null;
  const m = waktuLaporanWib.match(/(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/);
  if (!m) return null;
  return parseWibTimestamp(m[1], m[2]);
}

function toMinutes(hhmm?: string): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function checkWeatherContradictions(
  weatherDesc: string,
  visibilityText: string,
  snapshot: WeatherSnapshot | null | undefined,
  contradictions: string[],
  missingFields: string[]
) {
  const combinedWeather = `${weatherDesc || ''} ${snapshot?.kondisiCuaca || ''}`.toLowerCase();
  const visRaw = `${visibilityText || ''} ${snapshot?.jarakPandangText || ''}`.trim().toLowerCase();

  // Check manual weather required reason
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

  // Detect visibility contradiction (e.g. Kabut/Hujan Lebat/Badai paired with >= 10 km or clear sky paired with < 1 km)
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

export function validateOfficialReport(
  doc: OfficialReportDocument,
  now: Date = getServerAdjustedNow(),
  masterSpecies: MasterBurungBab2Item[] = []
): OfficialReportValidationResult {
  const missingFields: string[] = [];
  const contradictions: string[] = [];
  const nowMs = now.getTime();
  const { dateStr: todayWib } = getCurrentWibDateAndTime(now);

  // 1. Common Identity & Anti-Self-Verification Checks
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
      contradictions.push('Data Verifikator Department Head tidak lengkap (Nama dan NIP wajib terisi).');
    }
    const pelaporNip = (doc.pelapor?.nip || '').trim().toUpperCase();
    const verifNip = (doc.verifikator.nip || '').trim().toUpperCase();
    if (
      (pelaporNip && verifNip && pelaporNip === verifNip) ||
      (doc.verifikator.uid && doc.verifikator.uid === doc.pelapor?.uid)
    ) {
      contradictions.push(
        'Satu NIP/akun tidak boleh menjadi Pelapor dan Verifikator sekaligus pada satu dokumen.'
      );
    }
  }

  const reportTimeMs = parseWaktuLaporanMs(doc.waktuLaporanWib);

  // 2. Report-Type Specific Rules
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

      // Server patrol state check
      if (wor.patrolTiming) {
        if (
          wor.patrolTiming.status === 'berjalan' ||
          wor.patrolTiming.status === 'jeda'
        ) {
          contradictions.push('Patroli belum diselesaikan — klik "Selesai Patroli" sebelum pengajuan.');
        }
        if (wor.patrolTiming.diLuarJamDinas && !wor.patrolTiming.diLuarJamDinasAlasan?.trim()) {
          missingFields.push('Alasan tertulis patroli di luar jam dinas');
        }
      }

      if (wor.kendaraanUnit.mode === 'unfilled') missingFields.push('Kendaraan / Unit Patroli');
      if (!wor.personelBertugas || wor.personelBertugas.length === 0) {
        missingFields.push('Personel Bertugas');
      }

      // Weather & Habitat checks
      const firstSnap = wor.weatherSnapshots?.[0] || null;
      const hasWeatherData =
        wor.kondisiCuaca.mode !== 'unfilled' ||
        Boolean(firstSnap && firstSnap.available && firstSnap.kondisiCuaca);
      if (!hasWeatherData) missingFields.push('Kondisi Cuaca');
      if (wor.jarakPandang.mode === 'unfilled' && !firstSnap?.jarakPandangText) {
        missingFields.push('Jarak Pandang (Visibility)');
      }

      for (const snap of wor.weatherSnapshots || []) {
        checkWeatherContradictions(
          wor.kondisiCuaca.value || '',
          wor.jarakPandang.value || '',
          snap,
          contradictions,
          missingFields
        );
      }
      if ((wor.weatherSnapshots || []).length === 0) {
        checkWeatherContradictions(
          wor.kondisiCuaca.value || '',
          wor.jarakPandang.value || '',
          null,
          contradictions,
          missingFields
        );
      }

      const hasHabitatInfo =
        wor.statusHabitatGenanganVegetasi.mode !== 'unfilled' ||
        (wor.kondisiVegetasiRumput && wor.kondisiVegetasiRumput.mode !== 'unfilled') ||
        (wor.kondisiDrainaseGenangan && wor.kondisiDrainaseGenangan.mode !== 'unfilled');
      if (!hasHabitatInfo) {
        missingFields.push('Monitoring Habitat / Vegetasi / Drainase');
      }

      // Date/Time checks
      if (wor.tanggalPatroli) {
        if (wor.tanggalPatroli > todayWib) {
          contradictions.push('Tanggal Patroli tidak boleh berada di masa depan.');
        }
        const patrolStartMs = parseWibTimestamp(
          wor.tanggalPatroli,
          wor.waktuPatroliMulai || '00:00'
        );
        if (patrolStartMs !== null && patrolStartMs > nowMs + 120_000) {
          contradictions.push('Waktu Mulai Patroli melebihi waktu saat ini (masa depan).');
        }
        // Only enforce Waktu Laporan >= Start if report wasn't initialized before patrol start
        if (
          wor.patrolTiming?.finishedAtIso &&
          Date.parse(wor.patrolTiming.finishedAtIso) > nowMs + 120_000
        ) {
          contradictions.push('Waktu Selesai Patroli melebihi waktu server saat ini.');
        }
      }

      const mStart = toMinutes(wor.waktuPatroliMulai);
      const mEnd = toMinutes(wor.waktuPatroliSelesai);
      if (mStart !== null && mEnd !== null && wor.shiftDinas === 'Dinas Pagi' && mEnd < mStart) {
        contradictions.push('Pada Dinas Pagi, Waktu Selesai Patroli tidak boleh lebih awal dari Waktu Mulai.');
      }

      // Section III Zones & Species Integrity Checks
      const summary = computeWorSummary(wor);
      if (summary.observedZoneCount === 0) {
        missingFields.push('Minimal 1 zona berstatus "Sudah diamati" pada Hasil Observasi');
      }

      (wor.zones || []).forEach((z) => {
        const zoneCount = (z.spesiesList || []).reduce(
          (acc, s) => acc + (Number(s.jumlah) || 0),
          0
        );

        // Positive integer validation >= 1 for each row
        (z.spesiesList || []).forEach((item) => {
          const qty = Number(item.jumlah);
          if (!Number.isInteger(qty) || qty < 1) {
            contradictions.push(
              `${z.zoneCode} (${item.spesies || 'Spesies'}): Jumlah satwa wajib bilangan bulat minimal 1 ekor.`
            );
          }
          if (item.isUnregistered && !item.spesies?.trim()) {
            missingFields.push(`${z.zoneCode}: Nama jenis satwa manual belum diketik.`);
          }
        });

        if (z.statusPengamatan === 'Tidak diamati' || z.tidakDiamati) {
          if (zoneCount > 0) {
            contradictions.push(
              `${z.zoneCode} (${z.zoneName}): Ditandai "Tidak diamati" namun memiliki ${zoneCount} ekor temuan.`
            );
          }
        } else if (z.statusPengamatan === 'Belum diamati') {
          if (z.nihilTemuan) {
            contradictions.push(
              `${z.zoneCode} (${z.zoneName}): Status masih "Belum diamati" sehingga tidak boleh dinyatakan "Nihil temuan".`
            );
          }
          if (zoneCount > 0) {
            contradictions.push(
              `${z.zoneCode} (${z.zoneName}): Memiliki data temuan satwa (${zoneCount} ekor) tetapi status zona masih "Belum diamati".`
            );
          }
        } else {
          if (z.nihilTemuan && zoneCount > 0) {
            contradictions.push(
              `${z.zoneCode} (${z.zoneName}): Ditandai "Nihil temuan" namun terdapat ${zoneCount} ekor satwa pada daftar spesies.`
            );
          }
          if (!z.nihilTemuan && zoneCount === 0) {
            missingFields.push(
              `${z.zoneCode} (${z.zoneName}): Isi temuan spesies atau pilih "Nyatakan Nihil" karena zona berstatus "Sudah diamati"`
            );
          }
          if (z.upayaMenit === null || z.upayaMenit < 0) {
            missingFields.push(`${z.zoneCode}: Durasi upaya pengamatan (menit)`);
          }
        }
      });

      // Strict Bab III vs Bab VII Cross-Check
      const matrix = computeWorRecapMatrix(wor, masterSpecies);
      if (!matrix.crossCheckMatches) {
        contradictions.push(
          'Ketidaksesuaian perhitungan antara subtotal Bab III per zona dengan matriks Rekapitulasi Bab VII.'
        );
      }

      // Selective Lethal checks
      if (wor.selectiveLethal.status === 'unselected') {
        missingFields.push('Status Tindakan Selective Lethal (Belum dipilih)');
      } else if (wor.selectiveLethal.status === 'dilakukan') {
        if (!wor.selectiveLethal.spesies.trim())
          missingFields.push('Spesies pada Tindakan Selective Lethal');
        if (
          wor.selectiveLethal.jumlah === null ||
          !Number.isInteger(Number(wor.selectiveLethal.jumlah)) ||
          wor.selectiveLethal.jumlah <= 0
        ) {
          missingFields.push('Jumlah ekor (bilangan bulat >= 1) pada Tindakan Selective Lethal');
        }
        if (!wor.selectiveLethal.metode.trim())
          missingFields.push('Metode Tindakan Selective Lethal');
      }

      // Section VI Conclusion checks
      if (wor.nihilTemuanKeseluruhan) {
        if (summary.unobservedZoneCount > 0) {
          contradictions.push(
            `Kesimpulan "Nihil Temuan" tidak sah karena masih ada ${summary.unobservedZoneCount} zona berstatus "Belum diamati".`
          );
        }
        if (summary.totalIndividuObserved > 0) {
          contradictions.push(
            `Kesimpulan "Nihil Temuan" bertentangan dengan total observasi ${summary.totalIndividuObserved} ekor satwa.`
          );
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
        if (wsr.tanggalKejadian > todayWib) {
          contradictions.push('Tanggal Kejadian Strike tidak boleh berada di masa depan.');
        }
        const strikeMs = parseWibTimestamp(wsr.tanggalKejadian, wsr.waktuKejadianWib || '00:00');
        if (strikeMs !== null && strikeMs > nowMs + 120_000) {
          contradictions.push('Waktu Kejadian Strike berada di masa depan.');
        }
        if (reportTimeMs !== null && strikeMs !== null && reportTimeMs < strikeMs) {
          contradictions.push('Waktu Laporan (WIB) tidak boleh lebih awal dari Waktu Kejadian Strike.');
        }
      }

      if (wsr.weatherSnapshot) {
        checkWeatherContradictions(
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
      if (!hasSource) missingFields.push('Sumber Informasi (centang minimal satu)');
      if (wsr.sumberInformasi.lainnyaChecked && !wsr.sumberInformasi.lainnyaText.trim()) {
        missingFields.push('Rincian Sumber Informasi Lainnya');
      }

      if (!wsr.maskapai.trim()) missingFields.push('Maskapai');
      if (!wsr.flightNumber.trim()) missingFields.push('Nomor Penerbangan (Flight Number)');
      if (!wsr.tipePesawat.trim()) missingFields.push('Tipe Pesawat');
      if (!wsr.registrasiPK.trim()) missingFields.push('Registrasi Pesawat (PK-...)');
      if (!wsr.fasePenerbangan.trim()) missingFields.push('Fase Penerbangan');
      if (!wsr.runwayTaxiway.trim()) missingFields.push('Runway / Taxiway');
      if (!wsr.zonaLokasi.trim()) missingFields.push('Zona / Lokasi Kejadian');
      if (!wsr.areaSisiUdara) missingFields.push('Klasifikasi Area (On-Airport / Off-Airport)');
      if (!wsr.statusIdentifikasi) missingFields.push('Status Identifikasi Satwa');

      const anyPhysicalEvidence =
        wsr.kondisiSatwa.bangkaiUtuh ||
        wsr.kondisiSatwa.serpihanBulu ||
        wsr.kondisiSatwa.darahJejak ||
        wsr.kondisiSatwa.satwaHidupTerlihat;
      const anyConditionChecked =
        anyPhysicalEvidence || wsr.kondisiSatwa.tidakDitemukanBuktiFisik;

      if (!anyConditionChecked) {
        missingFields.push('Kondisi / Bukti Satwa (centang minimal satu)');
      }

      if (
        wsr.kondisiSatwa.tidakDitemukanBuktiFisik &&
        (wsr.kondisiSatwa.bangkaiUtuh ||
          wsr.kondisiSatwa.serpihanBulu ||
          wsr.kondisiSatwa.darahJejak)
      ) {
        contradictions.push(
          'Kontradiksi bukti satwa: "Tidak ditemukan bukti fisik" tidak dapat dicentang bersamaan dengan Bangkai/Serpihan/Darah.'
        );
      }

      if (
        anyPhysicalEvidence &&
        !wsr.jenisSatwa.trim() &&
        wsr.statusIdentifikasi !== 'Belum Teridentifikasi'
      ) {
        missingFields.push('Jenis Satwa (atau pilih status "Belum Teridentifikasi")');
      }
      if (wsr.statusIdentifikasi === 'Terkonfirmasi' && !wsr.jenisSatwa.trim()) {
        contradictions.push('Status Identifikasi "Terkonfirmasi" wajib disertai Jenis Satwa.');
      }
      if (
        wsr.jumlahSatwa !== null &&
        (!Number.isInteger(Number(wsr.jumlahSatwa)) || Number(wsr.jumlahSatwa) < 1)
      ) {
        contradictions.push('Jumlah satwa pada WSR wajib bilangan bulat minimal 1 ekor.');
      }

      if (!wsr.indikasiKerusakan) {
        missingFields.push('Indikasi Kerusakan Pesawat');
      } else if (wsr.indikasiKerusakan === 'Ada' && !wsr.bagianKerusakan.trim()) {
        missingFields.push('Bagian Kerusakan Pesawat (wajib karena Indikasi Kerusakan = Ada)');
      } else if (wsr.indikasiKerusakan === 'Tidak Ada' && wsr.bagianKerusakan.trim()) {
        contradictions.push(
          'Indikasi Kerusakan dipilih "Tidak Ada", namun kolom Bagian Kerusakan terisi.'
        );
      }

      const anyDokFisik =
        wsr.dokumentasiFisik.fotoLapangan ||
        wsr.dokumentasiFisik.fotoSampel ||
        wsr.dokumentasiFisik.rekamanKoordinat ||
        wsr.dokumentasiFisik.beritaAcaraAirlineAmc;

      if (doc.status === 'Final Report' || wsr.tindakLanjutSelesai) {
        if (!anyDokFisik) {
          missingFields.push('Bukti Dokumentasi Fisik (wajib untuk Final Report)');
        }
        if (!wsr.tindakLanjutSelesai) {
          missingFields.push('Status Penyelesaian Tindak Lanjut (wajib dicentang untuk Final Report)');
        }
        if (!wsr.keteranganTindakLanjut.trim()) {
          missingFields.push('Keterangan Tindak Lanjut Final');
        }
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
        if (whr.tanggalKejadian > todayWib) {
          contradictions.push('Tanggal Kejadian WHR tidak boleh berada di masa depan.');
        }
        const occMs = parseWibTimestamp(whr.tanggalKejadian, whr.waktuKejadianWib || '00:00');
        if (occMs !== null && occMs > nowMs + 120_000) {
          contradictions.push('Waktu Kejadian WHR berada di masa depan.');
        }
        if (reportTimeMs !== null && occMs !== null && reportTimeMs < occMs) {
          contradictions.push('Waktu Laporan (WIB) tidak boleh lebih awal dari Waktu Kejadian WHR.');
        }
      }

      if (whr.weatherSnapshot) {
        checkWeatherContradictions(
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
          missingFields.push('Jumlah Satwa (bilangan bulat minimal 1 ekor, atau nyatakan Nihil)');
        }
        if (!whr.jenisSatwa.trim()) {
          missingFields.push('Jenis Satwa');
        }
      }

      const anyWhrCondition =
        whr.kondisiSatwa.hidupAktif ||
        whr.kondisiSatwa.terluka ||
        whr.kondisiSatwa.mati ||
        whr.kondisiSatwa.berkelompok;

      if ((whr.jumlahNihil || whr.jumlahSatwa === 0) && anyWhrCondition) {
        contradictions.push(
          'Jumlah satwa = 0 / Nihil tidak boleh mencentang kondisi satwa (Hidup/Terluka/Mati/Berkelompok).'
        );
      }

      if (!whr.tingkatRisiko) missingFields.push('Tingkat Risiko');
      if (!whr.kronologi.trim()) missingFields.push('Kronologi Kejadian');
      if (!whr.dokumentasiStatus) missingFields.push('Status Dokumentasi');
      if (!whr.statusTindakLanjut) missingFields.push('Status Tindak Lanjut');

      if (
        (whr.statusTindakLanjut === 'Selesai' || doc.status === 'Selesai') &&
        !whr.hasilPenanganan.trim()
      ) {
        missingFields.push('Hasil Penanganan (wajib untuk status Selesai)');
      }
      if (
        doc.status === 'Selesai' &&
        whr.statusTindakLanjut &&
        whr.statusTindakLanjut !== 'Selesai'
      ) {
        contradictions.push(
          `Status dokumen "Selesai" tidak konsisten dengan Status Tindak Lanjut "${whr.statusTindakLanjut}".`
        );
      }
    }
  }

  const isReadyForSubmission = contradictions.length === 0 && missingFields.length === 0;
  const hasVerifier = Boolean(
    doc.verifikator && doc.verifikator.nama?.trim() && doc.verifikator.nip?.trim()
  );
  const isFinal = isOfficialReportFinalStatus(doc.status);
  const isReadyForValidation = isReadyForSubmission && hasVerifier;

  let watermarkReason = '';
  if (!isFinal) {
    watermarkReason = `Status dokumen masih "${doc.status}" (belum final/tervalidasi).`;
  } else if (!hasVerifier) {
    watermarkReason = 'Belum ditandatangani Verifikator Department Head.';
  } else if (contradictions.length > 0) {
    watermarkReason = 'Terdapat kontradiksi data yang perlu diperbaiki.';
  } else if (missingFields.length > 0) {
    watermarkReason = 'Masih terdapat field wajib yang belum lengkap.';
  }

  const needsDraftWatermark =
    !isFinal || !hasVerifier || contradictions.length > 0 || missingFields.length > 0;

  return {
    missingFields,
    contradictions,
    isReadyForSubmission,
    isReadyForValidation,
    needsDraftWatermark,
    watermarkReason,
  };
}

/**
 * Deterministic language & punctuation polish without adding, guessing, or altering any facts.
 */
export function polishIndonesianNarrative(rawText: string): string {
  if (!rawText || !rawText.trim()) return rawText;
  const collapsed = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => {
      const cleaned = line
        .replace(/\s+/g, ' ')
        .replace(/\s+([.,;:!?])/g, '$1')
        .trim();
      if (!cleaned) return '';
      const cap = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
      return /[.!?]$/.test(cap) ? cap : `${cap}.`;
    })
    .filter(Boolean)
    .join('\n');
  return collapsed;
}

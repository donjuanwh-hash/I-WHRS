import { PetugasWildlife, DEFAULT_OFFICERS } from '../types';

export function getActivityPrefix(moduleKey: string): string {
  switch (moduleKey) {
    case 'harian':
      return 'WLH';
    case 'pelumpuhan':
      return 'WLL';
    case 'strike':
      return 'WLS';
    case 'occurrence':
      return 'WLSC';
    case 'habitat':
      return 'WLPH';
    case 'populasi':
      return 'WLPB';
    default:
      return 'WLH';
  }
}

export function getActivityModuleLabel(moduleKey: string): string {
  switch (moduleKey) {
    case 'harian':
      return 'Inspeksi & Patroli Harian';
    case 'pelumpuhan':
      return 'Tindakan Pelumpuhan Selektif';
    case 'strike':
      return 'Insiden Wildlife Strike';
    case 'occurrence':
      return 'Wildlife Occurrence';
    case 'habitat':
      return 'Pengelolaan Habitat & Vegetasi';
    case 'populasi':
      return 'Sensus Populasi Satwa';
    default:
      return 'Laporan Operasional';
  }
}

export function getActivityDocTitle(moduleKey: string): {
  mainTitle: string;
  subTitle: string;
  standardDoc: string;
} {
  switch (moduleKey) {
    case 'harian':
      return {
        mainTitle: 'BERITA ACARA & LAPORAN INSPEKSI PATROLI HARIAN WILDLIFE HAZARD',
        subTitle: 'Formulir Pemantauan Rutin Satwa Liar Sisi Udara (Airside Runway & Strip)',
        standardDoc: 'ICAO Doc 9137 Part 3 & Perdirjen Hubud KP 438 Tahun 2013',
      };
    case 'pelumpuhan':
      return {
        mainTitle: 'BERITA ACARA TINDAKAN PELUMPUHAN SELEKTIF SATWA LIAR (LETHAL CONTROL)',
        subTitle: 'Dokumentasi Eliminasi & Dispersal Target Kritis Pencegah Bahaya Tabrakan Pesawat',
        standardDoc: 'Manual SKEP/WHMP & Standar Prosedur Operasi ARFF Bandara Soekarno-Hatta',
      };
    case 'strike':
      return {
        mainTitle: 'BERITA ACARA INSIDEN TABRAKAN SATWA LIAR DENGAN PESAWAT (WILDLIFE STRIKE)',
        subTitle: 'Formulir Investigasi Resmi Kejadian Tabrakan & Pengambilan Sampel DNA Sisi Udara',
        standardDoc: 'ICAO IBIS (ICAO Bird Strike Information System) & PM 95/2021',
      };
    case 'occurrence':
      return {
        mainTitle: 'BERITA ACARA LAPORAN KEJADIAN BAHAYA SATWA LIAR (WILDLIFE OCCURRENCE)',
        subTitle: 'Dokumentasi Tindak Lanjut Hazard Report dari Tower ATC / AMC / Maskapai',
        standardDoc: 'Safety Management System (SMS) Airside Safety Incident Report',
      };
    case 'habitat':
      return {
        mainTitle: 'BERITA ACARA MONITORING PENGELOLAAN HABITAT & VEGETASI SISI UDARA',
        subTitle: 'Laporan Pemeliharaan Lingkungan, Mowing Rumput & Pengendalian Drainase Airside',
        standardDoc: 'WHMP Habitat Modification Guideline & ICAO Doc 9137 Chapter 8',
      };
    default:
      return {
        mainTitle: 'BERITA ACARA & LAPORAN KEGIATAN OPERASIONAL SISI UDARA',
        subTitle: 'Unit Wildlife Hazard Management — Divisi ARFF Bandara Soekarno-Hatta',
        standardDoc: 'ICAO Doc 9137 Part 3',
      };
  }
}

/**
 * Generate an ordered sequential document number for an activity:
 * Format:
 * Harian:      WLH-YYYYMM-XXX  (e.g., WLH-202609-001)
 * Pelumpuhan:  WLL-YYYYMM-XXX  (e.g., WLL-202609-001)
 * Strike:      WLS-YYYY-XXX    (e.g., WLS-2026-001)
 * Occurrence:  WLSC-YYYY-XXX   (e.g., WLSC-2026-001)
 * Habitat:     WLPH-YYYYMM-XXX (e.g., WLPH-202609-001)
 */
export function getActivityDocSequentialNumber(
  moduleKey: string,
  record: any,
  indexInSortedPeriod: number = 0
): string {
  // If record already has a clean formatted nomor, use it
  if (record && record.nomor && typeof record.nomor === 'string' && record.nomor.trim().length > 3) {
    return record.nomor.trim();
  }

  const prefix = getActivityPrefix(moduleKey);
  const tanggal = record?.tanggal || new Date().toISOString().slice(0, 10);
  const [yearStr, monthStr] = tanggal.split('-');
  const year = yearStr || new Date().getFullYear().toString();
  const month = monthStr || String(new Date().getMonth() + 1).padStart(2, '0');

  const seqStr = String(indexInSortedPeriod + 1).padStart(3, '0');

  if (moduleKey === 'strike' || moduleKey === 'occurrence') {
    return `${prefix}-${year}-${seqStr}`;
  }
  return `${prefix}-${year}${month}-${seqStr}`;
}

/**
 * Generate formal enterprise reference code for letterhead
 * e.g., BA-001/WHMP-ARFF/CGK/09/2026
 */
export function getActivityFormalReferenceNumber(
  moduleKey: string,
  docNumber: string,
  tanggal?: string
): string {
  const d = tanggal ? new Date(tanggal) : new Date();
  const year = isNaN(d.getFullYear()) ? new Date().getFullYear() : d.getFullYear();
  const month = String(isNaN(d.getMonth()) ? new Date().getMonth() + 1 : d.getMonth() + 1).padStart(2, '0');

  const seq = docNumber.split('-').pop() || '001';
  const prefix = getActivityPrefix(moduleKey);

  return `BA-${seq}/${prefix}-ARFF/CGK/${month}/${year}`;
}

export interface OfficerDutyValidationInfo {
  nama: string;
  nip: string;
  jabatan: string;
  pleton: string;
  shift: string;
  statusDinas: string;
  danru: string;
  validationTimestamp: string;
  verificationCode: string;
  qrPayload: string;
}

export function getOfficerDutyValidation(
  record: any,
  officersList?: PetugasWildlife[]
): OfficerDutyValidationInfo {
  const pool = (officersList && officersList.length > 0) ? officersList : DEFAULT_OFFICERS;

  const rawName = (
    record?.pic ||
    record?.petugas ||
    record?.personel ||
    ''
  ).trim();

  // Look for match in officers pool
  const matched = pool.find(
    (o) =>
      o.nama.toLowerCase() === rawName.toLowerCase() ||
      rawName.toLowerCase().includes(o.nama.toLowerCase()) ||
      o.nama.toLowerCase().includes(rawName.toLowerCase())
  );

  const officerName = matched?.nama || rawName || 'Petugas Berdinas WHU';
  const pleton = record?.pleton || matched?.pleton || 'Pleton Alpha';
  const officerJabatan = matched?.jabatan || 'Petugas Pelaksana Wildlife Hazard Sisi Udara';
  const shift = record?.shift || 'Dinas Pagi (08.00 - 20.00 WIB)';

  const now = new Date();
  const timeFormatted = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')} WIB`;
  const dateFormatted = record?.tanggal
    ? new Date(record.tanggal).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

  const hashId = (record?.id || Math.random().toString(36).slice(2, 8)).toUpperCase();
  const verificationCode = `WHMP-CGK-${(record?.nomor || 'VAL').replace(/[^a-zA-Z0-9]/g, '')}-${hashId.slice(0, 4)}`;

  return {
    nama: officerName,
    nip: '',
    jabatan: officerJabatan,
    pleton,
    shift,
    statusDinas: 'TERVALIDASI BERDINAS (ON-DUTY VERIFIED)',
    danru: `Komandan ${pleton}`,
    validationTimestamp: `${dateFormatted}, ${record?.waktu || timeFormatted}`,
    verificationCode,
    qrPayload: `PT ANGKASA PURA INDONESIA - WHMP CGK - DOKUMEN SAH TERVALIDASI - ${verificationCode} - PELAKSANA: ${officerName} (${pleton}) - STATUS: VALID RESMI SAAT DINAS`,
  };
}

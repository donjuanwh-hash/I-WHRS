import {
  MasterBurungBab2Item,
  findMasterSpeciesMatch,
  formatMasterSpeciesLabel,
} from '../data/masterBurungBab2';

export type OfficialReportType = 'WOR' | 'WSR' | 'WHR';
export type OfficialDocCode = 'PATROL' | 'STRIKE' | 'OCC';

export type WorStatus = 'Draft' | 'Menunggu Verifikasi' | 'Tervalidasi';
export type WsrStatus = 'Draft' | 'Initial Report' | 'Preliminary Report' | 'Final Report';
export type WhrStatus =
  | 'Draft'
  | 'Menunggu Verifikasi'
  | 'Selesai'
  | 'Dalam Monitoring'
  | 'Perlu Tindak Lanjut';

export type OfficialReportStatus = WorStatus | WsrStatus | WhrStatus;

export type TriStateMode = 'unfilled' | 'value' | 'nihil';

export interface TriStateField {
  mode: TriStateMode;
  value: string;
}

export function createUnfilledTriState(): TriStateField {
  return { mode: 'unfilled', value: '' };
}

export function createValueTriState(val: string): TriStateField {
  const trimmed = (val || '').trim();
  if (!trimmed) return { mode: 'unfilled', value: '' };
  if (trimmed.toLowerCase() === 'nihil') return { mode: 'nihil', value: 'Nihil' };
  return { mode: 'value', value: trimmed };
}

export interface OfficialSignatory {
  uid: string;
  nama: string;
  nip: string;
  pleton: string;
  jabatan: string;
  peranLabel: string;
}

export interface OfficialVerifier {
  uid: string;
  nama: string;
  nip: string;
  jabatan: string;
  verifiedAtIso: string;
  verifiedAtWib: string;
}

export interface WeatherSnapshot {
  available: boolean;
  sumber: 'METAR WIII' | 'BMKG' | 'Manual' | null;
  jenisData: 'Observasi' | 'Prakiraan' | 'Manual' | null;
  kondisiCuaca: string;
  suhuC: number | null;
  kelembabanPct: number | null;
  anginText: string;
  jarakPandangText: string;
  jamDataIso: string;
  jamDataWib: string;
  tanggalDataWib?: string;
  deltaMinutes: number | null;
  isStale: boolean;
  reason?: string;
  alasanManual?: string;
  rawMetar?: string | null;
  capturedAtIso?: string;
  label?: 'Awal' | 'Berkala' | 'Akhir' | 'Kejadian';
}

export interface PatrolTimingBreak {
  startIso: string;
  endIso?: string;
}

export interface PatrolTimingCorrection {
  uid: string;
  nama: string;
  nip: string;
  reason: string;
  correctedAtIso: string;
  correctedAtWib: string;
}

export interface PatrolTimingState {
  status: 'belum_mulai' | 'berjalan' | 'jeda' | 'selesai';
  startedAtIso: string;
  startedAtWib: string;
  finishedAtIso: string;
  finishedAtWib: string;
  breaks: PatrolTimingBreak[];
  totalBreakMenit: number;
  totalDurasiMenit: number | null;
  diLuarJamDinas: boolean;
  diLuarJamDinasAlasan: string;
  correctedByDeptHead?: PatrolTimingCorrection | null;
}

export interface SpeciesSelectionMeta {
  kode: string | null;
  namaLokal: string;
  namaLatin: string;
  kategoriRisiko: string;
  skorRisiko: number | null;
  isUnregistered: boolean;
  statusReview: 'Menunggu review admin' | null;
}

export interface WorZoneSpeciesItem {
  id: string;
  spesies: string;
  jumlah: number;
  lokasiDetail?: string;
  perilaku?: string;
  speciesKode?: string | null;
  namaLokal?: string;
  namaLatin?: string;
  kategoriRisikoBab2?: string;
  isUnregistered?: boolean;
  statusReview?: 'Menunggu review admin' | null;
}

export type ZoneObservationStatus = 'Belum diamati' | 'Sudah diamati' | 'Tidak diamati';
export type WorZoneCode = 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5' | 'Z6';

export interface WorZoneEntry {
  zoneCode: WorZoneCode;
  zoneName: string;
  isZonaKritis?: boolean;
  statusPengamatan: ZoneObservationStatus;
  upayaMenit: number | null;
  upayaTitik: number | null;
  nihilTemuan: boolean;
  tidakDiamati?: boolean;
  spesiesList: WorZoneSpeciesItem[];
  catatanZona: string;
}

export interface WorZoneMasterDef {
  zoneCode: WorZoneCode;
  zoneName: string;
  facilityCode: string;
  subAreaHint: string;
  isZonaKritis: boolean;
}

export const WOR_OFFICIAL_ZONES: WorZoneMasterDef[] = [
  {
    zoneCode: 'Z1',
    zoneName: 'Runway Selatan (07R/25L)',
    facilityCode: 'A01',
    subAreaHint: 'Z1-01 s.d. Z1-06 (Runway 1, Ujung 07R/25L, Shoulder, Strip, Drainase)',
    isZonaKritis: true,
  },
  {
    zoneCode: 'Z2',
    zoneName: 'Runway Tengah (07L/25R)',
    facilityCode: 'A02',
    subAreaHint: 'Z2-01 s.d. Z2-06 (Runway 2, Ujung 07L/25R, Shoulder, Strip, Drainase)',
    isZonaKritis: true,
  },
  {
    zoneCode: 'Z3',
    zoneName: 'Runway Utara (06/24)',
    facilityCode: 'A03',
    subAreaHint: 'Z3-01 s.d. Z3-06 (Runway 3, Ujung 06/24, Shoulder, Strip, Drainase)',
    isZonaKritis: true,
  },
  {
    zoneCode: 'Z4',
    zoneName: 'Area Taxiway West & East',
    facilityCode: 'TXW',
    subAreaHint: 'West Cross & East Cross Taxiway',
    isZonaKritis: false,
  },
  {
    zoneCode: 'Z5',
    zoneName: 'MFS, Apron J, GMF, GSO, Asset, TOD M1 & Pertamina',
    facilityCode: 'WSF',
    subAreaHint: 'Fasilitas Pendukung Sisi Barat',
    isZonaKritis: false,
  },
  {
    zoneCode: 'Z6',
    zoneName: 'Terminal 1–3, Apron A–I, Kargo, Golf & VVIP',
    facilityCode: 'CAA',
    subAreaHint: 'Area Terminal, Apron A-I, Kargo, Golf & VVIP',
    isZonaKritis: false,
  },
];

export interface WorReportData {
  // I. Data Kegiatan & Operasional
  tanggalPatroli: string; // YYYY-MM-DD (mengikuti tanggal mulai shift dinas)
  shiftDinas: '' | 'Dinas Pagi' | 'Dinas Malam';
  pleton: string;
  waktuPatroliMulai: string; // HH:mm
  waktuPatroliSelesai: string; // HH:mm
  durasiPatroliMenit: number | null; // auto-calculated
  patrolTiming?: PatrolTimingState;
  weatherSnapshots?: WeatherSnapshot[];
  kendaraanUnit: TriStateField;
  personelBertugas: string[];
  situasiOperasional?: TriStateField;

  // II. Rute Patroli & Pemeriksaan Geospasial + Kondisi Lingkungan
  kondisiCuaca: TriStateField;
  jarakPandang: TriStateField;
  suhuKelembaban: TriStateField;
  angin: TriStateField;
  statusHabitatGenanganVegetasi: TriStateField;
  ruteAreaPatroli?: TriStateField;
  fokusGrid?: TriStateField;
  koordLatLong?: TriStateField;
  radiusAktif?: TriStateField;
  kondisiVegetasiRumput?: TriStateField;
  kondisiDrainaseGenangan?: TriStateField;
  potensiAttractant?: TriStateField;
  habitatManagement?: TriStateField;
  areaPerhatianKhusus?: TriStateField;

  // III. Hasil Observasi Per Zona (Z1 - Z6)
  zoneConfigVersion?: string;
  zones: WorZoneEntry[];

  // V. Tindakan Pengendalian
  nonLethal: {
    mobileDispersal?: boolean;
    mobileDispersalDetail?: string;
    auditoryDeterrent?: boolean;
    auditoryDeterrentDetail?: string;
    visualDeterrent?: boolean;
    visualDeterrentDetail?: string;
    flywayMonitoring?: boolean;
    flywayMonitoringDetail?: string;
    klaksonSirene: boolean;
    pyrotechnic: boolean;
    penangkapanRelokasi: boolean;
    lainnyaChecked: boolean;
    lainnyaDetail: string;
  };
  selectiveLethal: {
    status: 'unselected' | 'tidak_dilakukan' | 'dilakukan';
    spesies: string;
    jumlah: number | null;
    metode: string;
    izinPelaksana: string;
  };

  // VI. Kesimpulan & Rekomendasi Mitigasi
  nihilTemuanKeseluruhan: boolean;
  kesimpulanNarasi: string;
  tindakLanjutMitigasi: string;
}

export interface WsrReportData {
  // I. Identitas & Waktu
  tanggalKejadian: string; // YYYY-MM-DD
  waktuKejadianWib: string; // HH:mm
  weatherSnapshot?: WeatherSnapshot | null;

  // II. Sumber Informasi
  sumberInformasi: {
    atcTower: boolean;
    pilot: boolean;
    groundHandling: boolean;
    patroliWhu: boolean;
    lainnyaChecked: boolean;
    lainnyaText: string;
  };

  // III. Data Penerbangan
  maskapai: string;
  flightNumber: string;
  tipePesawat: string;
  registrasiPK: string;
  ruteAsalTujuan: string;
  fasePenerbangan: string;
  runwayTaxiway: string;

  // IV. Lokasi & Koordinat
  zonaLokasi: string;
  subArea: string;
  koordinatGps: string;
  areaSisiUdara: '' | 'On-Airport' | 'Off-Airport';

  // V. Data Satwa & Kondisi
  jenisSatwa: string;
  speciesMeta?: SpeciesSelectionMeta | null;
  statusIdentifikasi: '' | 'Terkonfirmasi' | 'Belum Teridentifikasi';
  jumlahSatwa: number | null;
  kondisiSatwa: {
    bangkaiUtuh: boolean;
    serpihanBulu: boolean;
    darahJejak: boolean;
    satwaHidupTerlihat: boolean;
    tidakDitemukanBuktiFisik: boolean;
  };

  // VI. Dampak & Kerusakan
  indikasiKerusakan: '' | 'Tidak Ada' | 'Ada' | 'Belum Diketahui';
  bagianKerusakan: string;
  dampakOperasional: TriStateField;

  // VII. Tindakan WHU (7 Langkah)
  tindakanWhu: {
    step1TerimaInfoKoordinasiAtc: boolean;
    step2MenujuLokasiSweepingRunway: boolean;
    step3AmankanBuktiFotoKoordinat: boolean;
    step4PembersihanFodBangkai: boolean;
    step5IdentifikasiAtauKirimSampel: boolean;
    step6KoordinasiAirlineAmcMaintenance: boolean;
    step7FinalisasiLaporan: boolean;
  };
  catatanTindakan: string;

  // VIII. Bukti & Tindak Lanjut
  dokumentasiFisik: {
    fotoLapangan: boolean;
    fotoSampel: boolean;
    rekamanKoordinat: boolean;
    beritaAcaraAirlineAmc: boolean;
  };
  jumlahFoto: number | null;
  referensiLampiran: string;
  tindakLanjutSelesai: boolean;
  keteranganTindakLanjut: string;
}

export interface WhrReportData {
  // I. Identitas Kejadian
  tanggalKejadian: string; // YYYY-MM-DD
  waktuKejadianWib: string; // HH:mm
  sumberInformasi: string;
  weatherSnapshot?: WeatherSnapshot | null;

  // II. Lokasi & Satwa
  zonaLokasi: string;
  subArea: string;
  koordinatGps: string;
  jenisSatwa: string;
  speciesMeta?: SpeciesSelectionMeta | null;
  jumlahSatwa: number | null;
  jumlahNihil: boolean;
  kondisiSatwa: {
    hidupAktif: boolean;
    terluka: boolean;
    mati: boolean;
    berkelompok: boolean;
  };

  // III. Penilaian Bahaya & Kronologi
  tingkatRisiko: '' | 'Rendah' | 'Sedang' | 'Tinggi' | 'Kritis';
  potensiDampakPenerbangan: string;
  kronologi: string;

  // IV. Tindakan & Dokumentasi
  tindakanDispersal: {
    dispersalAkustik: boolean;
    dispersalPyrotechnic: boolean;
    penangkapanRelokasi: boolean;
    monitoringBerkelanjutan: boolean;
  };
  hasilPenanganan: string;
  dokumentasiStatus: '' | 'Ada' | 'Tidak Ada';
  keteranganDokumentasi: string;

  // V. Status Tindak Lanjut
  statusTindakLanjut: '' | 'Selesai' | 'Dalam Monitoring' | 'Perlu Tindak Lanjut';
}

export interface OfficialReportRevisionLog {
  id: string;
  timestampIso: string;
  timestampWib: string;
  actorUid: string;
  actorNama: string;
  actorNip: string;
  reason: string;
  previousStatus: string;
  nextStatus: string;
}

export interface OfficialReportFrozenSnapshot {
  waktuLaporanWib: string;
  worData?: WorReportData;
  wsrData?: WsrReportData;
  whrData?: WhrReportData;
}

export interface OfficialReportDocument {
  id: string;
  reportType: OfficialReportType;
  docCode: OfficialDocCode;
  documentNumber: string; // WHU/<KODE>/<YYYY>/<MM>/<NNNN>
  yearMonth: string; // YYYY-MM
  sequenceNumber: number;
  status: OfficialReportStatus;
  createdAtIso: string;
  updatedAtIso: string;
  waktuLaporanWib: string; // YYYY-MM-DD HH:mm WIB
  pelapor: OfficialSignatory;
  verifikator?: OfficialVerifier | null;
  pleton: string;
  created_by_uid: string;
  worData?: WorReportData;
  wsrData?: WsrReportData;
  whrData?: WhrReportData;
  isFrozen?: boolean;
  frozenAtIso?: string;
  frozenAtWib?: string;
  frozenData?: OfficialReportFrozenSnapshot;
  revisionLogs?: OfficialReportRevisionLog[];
}

export interface WorSpeciesRecapItem {
  spesies: string;
  totalEkor: number;
  zonesFound: string[];
}

export interface WorComputedSummary {
  observedZoneCount: number;
  unobservedZoneCount: number;
  observedZonesWithFindings: number;
  observedZonesNihil: number;
  totalIndividuObserved: number;
  totalUpayaMenit: number;
  totalUpayaTitik: number;
  speciesRecap: WorSpeciesRecapItem[];
}

export interface WorRecapMatrixRow {
  speciesKey: string;
  displayLabel: string;
  speciesKode: string | null;
  kategoriRisikoBab2: string;
  isUnregistered: boolean;
  countsByZone: Record<WorZoneCode, number | 'BD'>;
  totalEkor: number;
}

export interface WorRecapMatrix {
  rows: WorRecapMatrixRow[];
  zoneTotals: Record<WorZoneCode, number | 'BD'>;
  zoneStatus: Record<WorZoneCode, ZoneObservationStatus>;
  totalPopulasiTeramati: number;
  distinctSpeciesCount: number;
  observedZoneCount: number;
  unobservedZoneCount: number;
  crossCheckMatches: boolean;
  usedBmkgSource: boolean;
}

export function getDocCodeForReportType(reportType: OfficialReportType): OfficialDocCode {
  switch (reportType) {
    case 'WOR':
      return 'PATROL';
    case 'WSR':
      return 'STRIKE';
    case 'WHR':
      return 'OCC';
  }
}

export function getReportTypeTitle(reportType: OfficialReportType): string {
  switch (reportType) {
    case 'WOR':
      return 'WOR — WILDLIFE OBSERVATION REPORT';
    case 'WSR':
      return 'WSR — WILDLIFE STRIKE REPORT';
    case 'WHR':
      return 'WHR — WILDLIFE HAZARD REPORT';
  }
}

export function getOperationalStandardLine(reportType: OfficialReportType): string {
  switch (reportType) {
    case 'WOR':
      return 'Standar Operasional: ICAO Annex 14 Vol. I · ICAO Doc 9137 Part 3 · KP 438/2013 · WHMP CGK';
    case 'WSR':
      return 'Standar Operasional: ICAO Annex 14 · ICAO Doc 9137 Part 3 · ICAO IBIS · PM 95/2021 · CASR 139';
    case 'WHR':
      return 'Standar Operasional: ICAO Annex 14 · ICAO Doc 9137 Part 3 · Safety Management System (SMS) CGK';
  }
}

export function getAccentTheme(reportType: OfficialReportType): {
  primaryHex: string;
  softHex: string;
  borderHex: string;
  textHex: string;
  badgeClass: string;
} {
  switch (reportType) {
    case 'WOR':
      return {
        primaryHex: '#1D4ED8',
        softHex: '#EFF6FF',
        borderHex: '#93C5FD',
        textHex: '#1E40AF',
        badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
      };
    case 'WSR':
      return {
        primaryHex: '#B91C1C',
        softHex: '#FEF2F2',
        borderHex: '#FCA5A5',
        textHex: '#991B1B',
        badgeClass: 'bg-red-50 text-red-800 border-red-200',
      };
    case 'WHR':
      return {
        primaryHex: '#C2410C',
        softHex: '#FFF7ED',
        borderHex: '#FDBA74',
        textHex: '#9A3412',
        badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
      };
  }
}

export function createEmptyPatrolTiming(): PatrolTimingState {
  return {
    status: 'belum_mulai',
    startedAtIso: '',
    startedAtWib: '',
    finishedAtIso: '',
    finishedAtWib: '',
    breaks: [],
    totalBreakMenit: 0,
    totalDurasiMenit: null,
    diLuarJamDinas: false,
    diLuarJamDinasAlasan: '',
    correctedByDeptHead: null,
  };
}

export function createEmptyWorData(pleton: string, zoneConfigVersion = ''): WorReportData {
  return {
    tanggalPatroli: '',
    shiftDinas: '',
    pleton: pleton || '',
    waktuPatroliMulai: '',
    waktuPatroliSelesai: '',
    durasiPatroliMenit: null,
    patrolTiming: createEmptyPatrolTiming(),
    weatherSnapshots: [],
    kendaraanUnit: createUnfilledTriState(),
    personelBertugas: [],
    situasiOperasional: createUnfilledTriState(),
    kondisiCuaca: createUnfilledTriState(),
    jarakPandang: createUnfilledTriState(),
    suhuKelembaban: createUnfilledTriState(),
    angin: createUnfilledTriState(),
    statusHabitatGenanganVegetasi: createUnfilledTriState(),
    ruteAreaPatroli: createUnfilledTriState(),
    fokusGrid: createUnfilledTriState(),
    kondisiVegetasiRumput: createUnfilledTriState(),
    kondisiDrainaseGenangan: createUnfilledTriState(),
    potensiAttractant: createUnfilledTriState(),
    habitatManagement: createUnfilledTriState(),
    areaPerhatianKhusus: createUnfilledTriState(),
    zoneConfigVersion: zoneConfigVersion || '',
    zones: WOR_OFFICIAL_ZONES.map((z) => ({
      zoneCode: z.zoneCode,
      zoneName: z.zoneName,
      isZonaKritis: z.isZonaKritis,
      statusPengamatan: 'Belum diamati',
      upayaMenit: null,
      upayaTitik: null,
      nihilTemuan: false,
      spesiesList: [],
      catatanZona: '',
    })),
    nonLethal: {
      mobileDispersal: false,
      auditoryDeterrent: false,
      visualDeterrent: false,
      flywayMonitoring: false,
      klaksonSirene: false,
      pyrotechnic: false,
      penangkapanRelokasi: false,
      lainnyaChecked: false,
      lainnyaDetail: '',
    },
    selectiveLethal: {
      status: 'unselected',
      spesies: '',
      jumlah: null,
      metode: '',
      izinPelaksana: '',
    },
    nihilTemuanKeseluruhan: false,
    kesimpulanNarasi: '',
    tindakLanjutMitigasi: '',
  };
}

export function createEmptyWsrData(): WsrReportData {
  return {
    tanggalKejadian: '',
    waktuKejadianWib: '',
    weatherSnapshot: null,
    sumberInformasi: {
      atcTower: false,
      pilot: false,
      groundHandling: false,
      patroliWhu: false,
      lainnyaChecked: false,
      lainnyaText: '',
    },
    maskapai: '',
    flightNumber: '',
    tipePesawat: '',
    registrasiPK: '',
    ruteAsalTujuan: '',
    fasePenerbangan: '',
    runwayTaxiway: '',
    zonaLokasi: '',
    subArea: '',
    koordinatGps: '',
    areaSisiUdara: '',
    jenisSatwa: '',
    speciesMeta: null,
    statusIdentifikasi: '',
    jumlahSatwa: null,
    kondisiSatwa: {
      bangkaiUtuh: false,
      serpihanBulu: false,
      darahJejak: false,
      satwaHidupTerlihat: false,
      tidakDitemukanBuktiFisik: false,
    },
    indikasiKerusakan: '',
    bagianKerusakan: '',
    dampakOperasional: createUnfilledTriState(),
    tindakanWhu: {
      step1TerimaInfoKoordinasiAtc: false,
      step2MenujuLokasiSweepingRunway: false,
      step3AmankanBuktiFotoKoordinat: false,
      step4PembersihanFodBangkai: false,
      step5IdentifikasiAtauKirimSampel: false,
      step6KoordinasiAirlineAmcMaintenance: false,
      step7FinalisasiLaporan: false,
    },
    catatanTindakan: '',
    dokumentasiFisik: {
      fotoLapangan: false,
      fotoSampel: false,
      rekamanKoordinat: false,
      beritaAcaraAirlineAmc: false,
    },
    jumlahFoto: null,
    referensiLampiran: '',
    tindakLanjutSelesai: false,
    keteranganTindakLanjut: '',
  };
}

export function createEmptyWhrData(): WhrReportData {
  return {
    tanggalKejadian: '',
    waktuKejadianWib: '',
    sumberInformasi: '',
    weatherSnapshot: null,
    zonaLokasi: '',
    subArea: '',
    koordinatGps: '',
    jenisSatwa: '',
    speciesMeta: null,
    jumlahSatwa: null,
    jumlahNihil: false,
    kondisiSatwa: {
      hidupAktif: false,
      terluka: false,
      mati: false,
      berkelompok: false,
    },
    tingkatRisiko: '',
    potensiDampakPenerbangan: '',
    kronologi: '',
    tindakanDispersal: {
      dispersalAkustik: false,
      dispersalPyrotechnic: false,
      penangkapanRelokasi: booleanFalse(),
      monitoringBerkelanjutan: false,
    },
    hasilPenanganan: '',
    dokumentasiStatus: '',
    keteranganDokumentasi: '',
    statusTindakLanjut: '',
  };
}

function booleanFalse(): boolean {
  return false;
}

/**
 * Normalizes species identity key so duplicate entries for the same species within a zone
 * are reliably merged into a single row.
 */
export function getSpeciesIdentityKey(item: Pick<WorZoneSpeciesItem, 'speciesKode' | 'spesies' | 'isUnregistered'>): string {
  if (item.speciesKode && !item.isUnregistered) {
    return `KODE:${item.speciesKode.trim().toUpperCase()}`;
  }
  return `NAME:${(item.spesies || '').trim().toLowerCase()}`;
}

/**
 * Enforces "1 species = 1 row per zone" and integer count >= 1.
 */
export function mergeZoneSpeciesRows(
  existingList: WorZoneSpeciesItem[],
  incoming: WorZoneSpeciesItem
): WorZoneSpeciesItem[] {
  const qty = Math.floor(Number(incoming.jumlah) || 0);
  if (qty < 1 || !incoming.spesies.trim()) {
    return existingList;
  }

  const incomingKey = getSpeciesIdentityKey(incoming);
  const incomingLoc = (incoming.lokasiDetail || '').trim().toLowerCase();
  const incomingBeh = (incoming.perilaku || '').trim().toLowerCase();
  const idx = existingList.findIndex(
    (row) =>
      getSpeciesIdentityKey(row) === incomingKey &&
      (row.lokasiDetail || '').trim().toLowerCase() === incomingLoc &&
      (row.perilaku || '').trim().toLowerCase() === incomingBeh
  );

  if (idx < 0) {
    return [
      ...existingList,
      {
        ...incoming,
        jumlah: qty,
      },
    ];
  }

  const prev = existingList[idx];
  const next = [...existingList];
  next[idx] = {
    ...prev,
    jumlah: Math.floor(Number(prev.jumlah) || 0) + qty,
    lokasiDetail: prev.lokasiDetail || incoming.lokasiDetail || undefined,
    perilaku: prev.perilaku || incoming.perilaku || undefined,
    speciesKode: prev.speciesKode || incoming.speciesKode || null,
    namaLokal: prev.namaLokal || incoming.namaLokal,
    namaLatin: prev.namaLatin || incoming.namaLatin,
    kategoriRisikoBab2: prev.kategoriRisikoBab2 || incoming.kategoriRisikoBab2,
    isUnregistered: prev.isUnregistered ?? incoming.isUnregistered,
    statusReview: prev.statusReview ?? incoming.statusReview,
  };
  return next;
}

export function computeWorSummary(wor: WorReportData): WorComputedSummary {
  const observedZones = (wor.zones || []).filter((z) => z.statusPengamatan === 'Sudah diamati');
  const unobservedZones = (wor.zones || []).filter((z) => z.statusPengamatan !== 'Sudah diamati');

  let totalIndividuObserved = 0;
  let totalUpayaMenit = 0;
  let totalUpayaTitik = 0;
  let observedZonesWithFindings = 0;
  let observedZonesNihil = 0;

  const speciesMap = new Map<string, { totalEkor: number; zones: Set<string> }>();

  observedZones.forEach((z) => {
    totalUpayaMenit += Number(z.upayaMenit) || 0;
    totalUpayaTitik += Number(z.upayaTitik) || 0;

    let zoneTotal = 0;
    (z.spesiesList || []).forEach((item) => {
      const sp = (item.spesies || '').trim();
      const qty = Number(item.jumlah) || 0;
      if (sp && qty > 0) {
        zoneTotal += qty;
        const key = sp.toUpperCase();
        const entry = speciesMap.get(key) || { totalEkor: 0, zones: new Set<string>() };
        entry.totalEkor += qty;
        entry.zones.add(z.zoneCode);
        speciesMap.set(key, entry);
      }
    });

    if (zoneTotal > 0) {
      observedZonesWithFindings += 1;
      totalIndividuObserved += zoneTotal;
    } else if (z.nihilTemuan) {
      observedZonesNihil += 1;
    }
  });

  const speciesRecap: WorSpeciesRecapItem[] = Array.from(speciesMap.entries())
    .map(([spesies, info]) => ({
      spesies,
      totalEkor: info.totalEkor,
      zonesFound: Array.from(info.zones),
    }))
    .sort((a, b) => b.totalEkor - a.totalEkor);

  return {
    observedZoneCount: observedZones.length,
    unobservedZoneCount: unobservedZones.length,
    observedZonesWithFindings,
    observedZonesNihil,
    totalIndividuObserved,
    totalUpayaMenit,
    totalUpayaTitik,
    speciesRecap,
  };
}

/**
 * Computes Bab VII Rekapitulasi matrix from Bab III zone entries.
 * - Unobserved zones are strictly 'BD' (never 0)
 * - Kategori Risiko comes read-only from Master BAB 2 (never recalculated from count)
 * - Strictly cross-checks that Bab VII totals equal Bab III subtotals
 */
export function computeWorRecapMatrix(
  wor: WorReportData,
  masterSpecies: MasterBurungBab2Item[] = []
): WorRecapMatrix {
  const zoneCodes: WorZoneCode[] = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'];
  const zoneMap = new Map<WorZoneCode, WorZoneEntry>();
  (wor.zones || []).forEach((z) => zoneMap.set(z.zoneCode, z));

  const zoneStatus = {} as Record<WorZoneCode, ZoneObservationStatus>;
  const zoneTotalsFromBab3 = {} as Record<WorZoneCode, number | 'BD'>;

  const rowAcc = new Map<
    string,
    {
      speciesKey: string;
      displayLabel: string;
      speciesKode: string | null;
      kategoriRisikoBab2: string;
      isUnregistered: boolean;
      counts: Record<WorZoneCode, number>;
    }
  >();

  let observedZoneCount = 0;
  let unobservedZoneCount = 0;

  for (const code of zoneCodes) {
    const z = zoneMap.get(code);
    const status: ZoneObservationStatus =
      z?.statusPengamatan === 'Sudah diamati'
        ? 'Sudah diamati'
        : z?.statusPengamatan === 'Tidak diamati' || z?.tidakDiamati
        ? 'Tidak diamati'
        : 'Belum diamati';
    zoneStatus[code] = status;

    if (status !== 'Sudah diamati') {
      unobservedZoneCount += 1;
      zoneTotalsFromBab3[code] = 'BD';
      continue;
    }

    observedZoneCount += 1;
    let bab3Sub = 0;

    for (const item of z?.spesiesList || []) {
      const qty = Number(item.jumlah) || 0;
      if (qty <= 0 || !item.spesies?.trim()) continue;
      bab3Sub += qty;

      const matched = item.isUnregistered
        ? undefined
        : findMasterSpeciesMatch(masterSpecies, item.speciesKode, item.spesies);
      const isUnreg = Boolean(item.isUnregistered || (!matched && !item.speciesKode));
      const speciesKey = matched
        ? `KODE:${matched.kode}`
        : getSpeciesIdentityKey(item);
      const displayLabel = matched
        ? formatMasterSpeciesLabel(matched)
        : item.spesies.trim();
      const kategori = matched
        ? matched.kategori_risiko
        : isUnreg
        ? 'Belum diklasifikasikan'
        : item.kategoriRisikoBab2 || 'Belum diklasifikasikan';

      let existing = rowAcc.get(speciesKey);
      if (!existing) {
        existing = {
          speciesKey,
          displayLabel,
          speciesKode: matched?.kode || item.speciesKode || null,
          kategoriRisikoBab2: kategori,
          isUnregistered: isUnreg,
          counts: { Z1: 0, Z2: 0, Z3: 0, Z4: 0, Z5: 0, Z6: 0 },
        };
        rowAcc.set(speciesKey, existing);
      }
      existing.counts[code] += qty;
    }

    zoneTotalsFromBab3[code] = bab3Sub;
  }

  const rows: WorRecapMatrixRow[] = Array.from(rowAcc.values())
    .map((entry) => {
      const countsByZone = {} as Record<WorZoneCode, number | 'BD'>;
      let totalEkor = 0;
      for (const code of zoneCodes) {
        if (zoneStatus[code] !== 'Sudah diamati') {
          countsByZone[code] = 'BD';
        } else {
          countsByZone[code] = entry.counts[code];
          totalEkor += entry.counts[code];
        }
      }
      return {
        speciesKey: entry.speciesKey,
        displayLabel: entry.displayLabel,
        speciesKode: entry.speciesKode,
        kategoriRisikoBab2: entry.kategoriRisikoBab2,
        isUnregistered: entry.isUnregistered,
        countsByZone,
        totalEkor,
      };
    })
    .sort((a, b) => {
      if (b.totalEkor !== a.totalEkor) return b.totalEkor - a.totalEkor;
      return a.displayLabel.localeCompare(b.displayLabel, 'id', { sensitivity: 'base' });
    });

  // Strict cross-check Bab VII matrix sums vs Bab III zone subtotals
  let crossCheckMatches = true;
  let totalPopulasiTeramati = 0;
  for (const code of zoneCodes) {
    const b3 = zoneTotalsFromBab3[code];
    if (b3 === 'BD') continue;
    const matrixZoneSum = rows.reduce((sum, r) => {
      const cell = r.countsByZone[code];
      return sum + (typeof cell === 'number' ? cell : 0);
    }, 0);
    if (matrixZoneSum !== b3) {
      crossCheckMatches = false;
    }
    totalPopulasiTeramati += b3;
  }
  const rowGrandTotal = rows.reduce((sum, r) => sum + r.totalEkor, 0);
  if (rowGrandTotal !== totalPopulasiTeramati) {
    crossCheckMatches = false;
  }

  const usedBmkgSource = Boolean(
    (wor.weatherSnapshots || []).some((w) => w?.sumber === 'BMKG')
  );

  return {
    rows,
    zoneTotals: zoneTotalsFromBab3,
    zoneStatus,
    totalPopulasiTeramati,
    distinctSpeciesCount: rows.length,
    observedZoneCount,
    unobservedZoneCount,
    crossCheckMatches,
    usedBmkgSource,
  };
}

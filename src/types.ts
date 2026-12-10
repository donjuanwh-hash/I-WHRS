export const ADMIN_EMAIL = 'donjuanwh@gmail.com';

export const SHIFT_OPTIONS = [
  'Dinas Pagi 08.00 - 20.00',
  'Dinas Malam 20.00 - 08.00',
] as const;

export type ShiftType =
  | 'Dinas Pagi 08.00 - 20.00'
  | 'Dinas Malam 20.00 - 08.00'
  | 'Dinas Pagi'
  | 'Dinas Malam'
  | 'Dina Malam 20.00 - 08.00'
  | string;

export function normalizeShift(shift?: string): string {
  if (!shift) return 'Dinas Pagi 08.00 - 20.00';
  const s = shift.toLowerCase();
  if (s.includes('malam')) return 'Dinas Malam 20.00 - 08.00';
  if (s.includes('pagi')) return 'Dinas Pagi 08.00 - 20.00';
  return shift;
}

export function isMorningShift(shift?: string): boolean {
  if (!shift) return true;
  return shift.toLowerCase().includes('pagi');
}
export type JenisPatroli = 'Patroli Awal' | 'Patroli Akhir';
export type StatusType = 'Open' | 'On Progress' | 'Closed';
export type KriteriaType = 'Safe' | 'Unsafe' | 'Safe Condition' | 'Unsafe Condition';
export type KonfirmasiType = 'Terkonfirmasi' | 'Tidak terkonfirmasi';
export type KerusakanType = 'Yes' | 'No';

export type WeatherConditionKey =
  | 'hujan_lebat'
  | 'hujan_ringan'
  | 'mendung'
  | 'cerah_panas'
  | 'angin_kencang';

export interface KegiatanHarian {
  id: string;
  nomor?: string; // WLH-YYYYMM-XXX
  tanggal: string; // YYYY-MM-DD
  shift: ShiftType;
  jenis_patroli: JenisPatroli;
  waktu: string;
  zona: string;
  cuaca?: string; // Kondisi cuaca operasional lapangan (Hujan, Cerah, Mendung, dll)
  temuan: string;
  risiko_awal_p: number;
  risiko_awal_s: number;
  risiko_awal: string;
  tindak_lanjut: string;
  kriteria: 'Safe' | 'Unsafe';
  risiko_akhir_p: number;
  risiko_akhir_s: number;
  risiko_akhir: string;
  status: StatusType;
  pic: string;
  pleton?: string;
  has_pelumpuhan?: boolean;
  pelumpuhan_id?: string;
  pelumpuhan_data?: {
    jenis_satwa: string;
    jumlah: number;
    metode?: string;
    status_akhir?: string;
    keterangan?: string;
    item_satwa?: ItemSatwaPelumpuhan[];
  };
  populasi_data?: Record<string, number>; // Rincian spesies & ekor teramati pada slot patroli ini (terintegrasi real-time)
  lampiran?: string; // base64 data URL (image / pdf)
  lampiran_nama?: string;
  lampiran_tipe?: 'image' | 'pdf' | string;
  lampiran_ukuran?: number;
  lampiran_keterangan?: string;
  // Standardized 6 Operational Zones Spatial Attribution
  zone_id?: OperationalZoneId;
  zone_name?: string;
  subarea_id?: string;
  subarea_name?: string;
  operational_category?: OperationalZoneCategory | string;
  latitude?: number;
  longitude?: number;
  created_by_uid?: string;
  created_by_nama?: string;
  verified_by_nama?: string;
  verified_by_nip?: string;
  verified_at?: string;
  // Optional structured WOR fields (100% backward-compatible with legacy records)
  waktu_mulai?: string;
  waktu_selesai?: string;
  durasi_menit?: number | null;
  suhu?: string;
  situasi_operasional?: string;
  rute_area?: string;
  fokus_grid?: string;
  radius_aktif?: string;
  wor_zones?: import('./types/officialReports').WorZoneEntry[];
  kondisi_vegetasi?: string;
  kondisi_drainase?: string;
  potensi_attractant?: string;
  habitat_management?: string;
  area_perhatian_khusus?: string;
  non_lethal?: {
    mobileDispersal?: boolean;
    mobileDispersalDetail?: string;
    auditoryDeterrent?: boolean;
    auditoryDeterrentDetail?: string;
    visualDeterrent?: boolean;
    visualDeterrentDetail?: string;
    flywayMonitoring?: boolean;
    flywayMonitoringDetail?: string;
    klaksonSirene?: boolean;
    pyrotechnic?: boolean;
    penangkapanRelokasi?: boolean;
    lainnyaDetail?: string;
  };
  selective_lethal?: {
    status?: 'unselected' | 'tidak_dilakukan' | 'dilakukan';
    spesies?: string;
    jumlah?: number | null;
    metode?: string;
    izinPelaksana?: string;
  };
  kesimpulan_shift?: string;
  rencana_mitigasi?: string;
}

export interface ItemSatwaPelumpuhan {
  id?: string;
  jenis_satwa: string;
  jumlah: number;
  metode?: string;
  status_akhir?: string;
  perlu_dilengkapi?: boolean;
  keterangan?: string;
}

export interface KegiatanPelumpuhan {
  id: string;
  nomor?: string; // WLL-YYYYMM-XXX
  linked_harian_id?: string; // ID Kegiatan Harian terkait untuk integrasi real-time
  tanggal: string;
  waktu?: string;
  shift?: ShiftType; // 'Dinas Pagi' | 'Dinas Malam'
  jenis_patroli?: JenisPatroli; // 'Patroli Awal' | 'Patroli Akhir'
  lokasi: string;
  jenis_satwa: string; // Deskripsi rangkuman ragam satwa
  jumlah: number; // Total ekor satwa liar yang dilumpuhkan dalam sesi patroli ini
  metode?: string; // Metode pelumpuhan (senapan angin, jaring, perangkap, penangkapan manual, dll.)
  status_akhir?: string; // Status akhir (dilepasliarkan, diserahkan ke BKSDA, dimusnahkan, dll.)
  perlu_dilengkapi?: boolean; // Flag jika metode atau status_akhir belum lengkap
  perlu_dilengkapi_fields?: string[]; // Daftar field yang perlu dilengkapi
  item_satwa?: ItemSatwaPelumpuhan[]; // Rincian ragam spesies yang dilumpuhkan dalam satu kegiatan patroli
  risiko_awal_p: number;
  risiko_awal_s: number;
  risiko_awal: string;
  tindak_lanjut: string;
  kriteria: 'Safe Condition' | 'Unsafe Condition';
  risiko_akhir_p: number;
  risiko_akhir_s: number;
  risiko_akhir: string;
  status: StatusType;
  petugas: string;
  pleton?: string;
  lampiran?: string;
  lampiran_nama?: string;
  lampiran_tipe?: 'image' | 'pdf' | string;
  lampiran_ukuran?: number;
  lampiran_keterangan?: string;
  // Standardized 6 Operational Zones Spatial Attribution
  zone_id?: OperationalZoneId;
  zone_name?: string;
  subarea_id?: string;
  subarea_name?: string;
  operational_category?: OperationalZoneCategory | string;
  latitude?: number;
  longitude?: number;
  created_by_uid?: string;
  created_by_nama?: string;
  verified_by_nama?: string;
  verified_at?: string;
}

export interface WildlifeStrike {
  id: string;
  nomor: string; // WLS-YYYY-XXX
  tanggal: string;
  waktu: string;
  fase: string; // Take-off, Landing, Approach, Taxi, Climbing
  maskapai: string;
  aircraft_type: string;
  rute: string;
  runway: string;
  lokasi: string;
  waktu_terkonfirmasi: KonfirmasiType;
  jenis_satwa: string;
  kerusakan: KerusakanType;
  deskripsi_kerusakan: string;
  tindakan_awal: string;
  waktu_tindakan_awal: string;
  jenis_sampel: string;
  jumlah_sampel: string;
  personel: string;
  keterangan: string;
  lampiran?: string;
  lampiran_nama?: string;
  lampiran_tipe?: 'image' | 'pdf' | string;
  lampiran_ukuran?: number;
  lampiran_keterangan?: string;
  latitude?: number;
  longitude?: number;
  kkop_info?: ReportKkopMetadata;
  // Standardized 6 Operational Zones Spatial Attribution
  zone_id?: OperationalZoneId;
  zone_name?: string;
  subarea_id?: string;
  subarea_name?: string;
  operational_category?: OperationalZoneCategory | string;
  pleton?: string;
  status?: string;
  created_by_uid?: string;
  created_by_nama?: string;
  verified_by_nama?: string;
  verified_at?: string;
}

export interface WildlifeOccurrence {
  id: string;
  nomor: string; // WLSC-YYYY-XXX
  tanggal: string;
  waktu: string;
  sumber: string;
  jenis: string;
  jumlah: string;
  lokasi: string;
  tindakan: string;
  hasil: string;
  personel: string;
  lampiran?: string;
  lampiran_nama?: string;
  lampiran_tipe?: 'image' | 'pdf' | string;
  lampiran_ukuran?: number;
  lampiran_keterangan?: string;
  latitude?: number;
  longitude?: number;
  kkop_info?: ReportKkopMetadata;
  // Standardized 6 Operational Zones Spatial Attribution
  zone_id?: OperationalZoneId;
  zone_name?: string;
  subarea_id?: string;
  subarea_name?: string;
  operational_category?: OperationalZoneCategory | string;
  pleton?: string;
  status?: string;
  created_by_uid?: string;
  created_by_nama?: string;
  verified_by_nama?: string;
  verified_at?: string;
}

export interface MonitoringHabitat {
  id: string;
  nomor: string; // WLPH-YYYY-XXX
  tanggal: string;
  lokasi: string;
  luas: string;
  dokumentasi: string;
  personel: string;
  lampiran?: string;
  lampiran_nama?: string;
  lampiran_tipe?: 'image' | 'pdf' | string;
  lampiran_ukuran?: number;
  lampiran_keterangan?: string;
  // Geolocation & Interactive Map Marker Sync
  latitude?: number;
  longitude?: number;
  kategori?:
    | 'genangan_air'
    | 'sarang_satwa'
    | 'vegetasi_tinggi'
    | 'pembuangan_sampah'
    | 'pohon_tinggi'
    | 'aktivitas_drone'
    | 'halangan_lainnya'
    | 'lainnya'
    | string;
  kondisi?: 'Aktif / Perlu Tindakan' | 'Dalam Penanganan' | 'Tuntas / Kering' | 'Steril' | string;
  waktu_pantau?: string;
  kkop_info?: ReportKkopMetadata;
  // Standardized 6 Operational Zones Spatial Attribution
  zone_id?: OperationalZoneId;
  zone_name?: string;
  subarea_id?: string;
  subarea_name?: string;
  operational_category?: OperationalZoneCategory | string;
  pleton?: string;
  status?: string;
  created_by_uid?: string;
  created_by_nama?: string;
  verified_by_nama?: string;
  verified_at?: string;
}

export interface PatrolCounts {
  malam_awal?: number | null;
  malam_akhir?: number | null;
  pagi_awal?: number | null;
  pagi_akhir?: number | null;
}

export interface PopulasiBurungRecord {
  id: string;
  tanggal: string;
  counts: Record<string, PatrolCounts>;
}

export type AccountStatusType =
  | 'belum_aktif'
  | 'belum_diaktifkan'
  | 'aktif'
  | 'nonaktif'
  | 'terkunci';

export type JenisPenugasanType = 'Tetap' | 'Dinamis';

export interface AuthPolicySettings {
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
  updated_at?: string;
  updated_by?: string | null;
}

export interface UserAccountProfile {
  uid: string;
  id?: string;
  officerId: string;
  nik: string | null;
  username?: string | null;
  nama: string;
  pleton: string;
  jabatan?: string;
  role: UserRole;
  peran?: UserRole[];
  jenis_penugasan?: JenisPenugasanType;
  nip_laporan?: string | null;
  accountStatus: AccountStatusType;
  status?: AccountStatusType;
  mustChangePassword: boolean;
  wajib_ganti_password?: boolean;
  initialPasswordSetAt?: string | null;
  batas_aktivasi_at?: string | null;
  activationExpired?: boolean;
  hasPassword?: boolean;
  needsNikVerification?: boolean;
  passwordChangedAt?: string | null;
  lastLoginAt?: string | null;
  failedLoginAttempts?: number;
  lockedUntil?: string | null;
  email?: string | null;
  isOwnerGoogle?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PetugasWildlife {
  id: string;
  nama: string;
  nik?: string | null;
  username?: string | null;
  nip?: string | null;
  nip_laporan?: string | null;
  pleton: 'Pleton Alpha' | 'Pleton Bravo' | 'Pleton Charlie' | 'Pleton Delta' | 'Office Hour' | string;
  jabatan?: string;
  role?: UserRole;
  peran?: UserRole[];
  jenis_penugasan?: JenisPenugasanType;
  accountStatus?: AccountStatusType;
  status?: AccountStatusType;
  uid?: string;
  lastLoginAt?: string | null;
  mustChangePassword?: boolean;
  wajib_ganti_password?: boolean;
  initialPasswordSetAt?: string | null;
  batas_aktivasi_at?: string | null;
  activationExpired?: boolean;
  hasPassword?: boolean;
  needsNikVerification?: boolean;
  lockedUntil?: string | null;
  failedLoginAttempts?: number;
  isActive?: boolean;
}

export type ShiftDinasType = 'Dinas Pagi' | 'Dinas Malam';
export type RosterModeType = 'manual' | 'siklus_1p1m2l' | 'siklus_2p2m4l';
export type TipePenugasanHarian = 'DINAMIS_TUGAS' | 'BKO_TAMBAHAN' | 'TUKAR_JAGA' | 'IZIN_LEPAS';

export interface PletonDefinition {
  id: string;
  nama: string;
  kode: string;
  tipe: 'regu_shift' | 'office_hour';
  jam_mulai: string;
  keterangan?: string | null;
  aktif: boolean;
  urutan: number;
}

export interface RosterConfig {
  id: string;
  mode: RosterModeType;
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
  updated_at?: string;
  updated_by?: string | null;
}

export interface JadwalDinasEntry {
  id: string;
  tanggal_dinas: string;
  shift_dinas: ShiftDinasType;
  pleton: string;
  status: 'terjadwal' | 'selesai' | 'dibatalkan';
  sumber: 'manual' | 'generator_usulan' | 'pola_usulan';
  catatan?: string | null;
  updated_at?: string;
}

export interface PenugasanHarianEntry {
  id: string;
  tanggal_dinas: string;
  shift_dinas: ShiftDinasType | 'Office Hour';
  user_id: string;
  nama?: string;
  pleton_asal?: string;
  jabatan?: string;
  peran?: UserRole[];
  pleton_tugas: string;
  tipe_penugasan: TipePenugasanHarian;
  catatan?: string | null;
  updated_at?: string;
}

export interface DinasPersonelMember {
  id: string;
  nama: string;
  jabatan: string;
  pleton: string;
  peran: UserRole[];
  jenis_penugasan: JenisPenugasanType;
  nip_laporan?: string | null;
  sumber_penugasan: 'pleton_tetap' | TipePenugasanHarian;
  catatan?: string | null;
}

export interface DinasAktifSummary {
  serverEpochMs: number;
  serverIso: string;
  timezone: 'Asia/Jakarta';
  dateWib: string;
  timeWib: string;
  timeFullWib: string;
  fullWibLabel: string;
  shiftAktif: ShiftDinasType;
  shiftWindowLabel: string;
  tanggalDinas: string;
  lintasTengahMalam: boolean;
  pletonBertugas: string | null;
  statusJadwal: 'terjadwal' | 'pola_usulan' | 'belum_diisi';
  catatanJadwal: string | null;
  officeHourAktif: boolean;
  personelBertugas: DinasPersonelMember[];
  personelIzinLepas: DinasPersonelMember[];
  personelDinamisSiaga: DinasPersonelMember[];
  personelOfficeHour: DinasPersonelMember[];
  currentUserDuty: {
    userId: string;
    nama: string;
    pletonAsal: string;
    jenisPenugasan: JenisPenugasanType;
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
  rosterConfig: RosterConfig;
}

export const DEFAULT_PLETON_LIST = [
  'Pleton Alpha',
  'Pleton Bravo',
  'Pleton Charlie',
  'Pleton Delta',
  'Office Hour',
] as const;

export const DEFAULT_OFFICERS: PetugasWildlife[] = [
  {
    id: 'cgk-rachmaditya',
    nama: 'RACHMADITYA',
    nik: null,
    nip_laporan: '20242233',
    pleton: 'Office Hour',
    jabatan: 'WILDLIFE HAZARD DEPARTMENT HEAD',
    role: 'department_head',
    peran: ['department_head'],
    jenis_penugasan: 'Tetap',
    needsNikVerification: true,
    isActive: true,
  },
  {
    id: 'cgk-danil',
    nama: 'MOHAMAD DANIL',
    nik: null,
    pleton: 'Pleton Alpha',
    jabatan: 'WILDLIFE HAZARD SUPERVISOR',
    role: 'supervisor',
    peran: ['supervisor'],
    jenis_penugasan: 'Tetap',
    needsNikVerification: true,
    isActive: true,
  },
  {
    id: 'cgk-kukuh',
    nama: 'KUKUH BRILIYANDHI',
    nik: null,
    pleton: 'Pleton Bravo',
    jabatan: 'WILDLIFE HAZARD SUPERVISOR',
    role: 'supervisor',
    peran: ['supervisor'],
    jenis_penugasan: 'Tetap',
    needsNikVerification: true,
    isActive: true,
  },
  {
    id: 'cgk-nurjaya',
    nama: 'NURJAYA',
    nik: null,
    pleton: 'Pleton Alpha',
    jabatan: 'WILDLIFE HAZARD OFFICER',
    role: 'petugas',
    peran: ['petugas'],
    jenis_penugasan: 'Tetap',
    needsNikVerification: true,
    isActive: true,
  },
  {
    id: 'cgk-yudha',
    nama: 'YUDHA ABADI',
    nik: null,
    pleton: 'Pleton Bravo',
    jabatan: 'WILDLIFE HAZARD OFFICER',
    role: 'petugas',
    peran: ['petugas'],
    jenis_penugasan: 'Tetap',
    needsNikVerification: true,
    isActive: true,
  },
  {
    id: 'cgk-riski',
    nama: 'M. RISKI R. SIREGAR',
    nik: null,
    pleton: 'Pleton Charlie',
    jabatan: 'WILDLIFE HAZARD OFFICER',
    role: 'petugas',
    peran: ['petugas'],
    jenis_penugasan: 'Tetap',
    needsNikVerification: true,
    isActive: true,
  },
  {
    id: 'cgk-syafrizal',
    nama: 'M. SYAFRIZAL L. TOBING',
    nik: null,
    pleton: 'Pleton Charlie',
    jabatan: 'WILDLIFE HAZARD OFFICER',
    role: 'petugas',
    peran: ['petugas'],
    jenis_penugasan: 'Tetap',
    needsNikVerification: true,
    isActive: true,
  },
  {
    id: 'cgk-yudistira',
    nama: 'YUDISTIRA ADY PERMANA',
    nik: null,
    pleton: 'Pleton Delta',
    jabatan: 'WILDLIFE HAZARD OFFICER',
    role: 'petugas',
    peran: ['petugas'],
    jenis_penugasan: 'Tetap',
    needsNikVerification: true,
    isActive: true,
  },
  {
    id: 'cgk-rio',
    nama: 'RIO WIJAYANTO',
    nik: '20243777',
    nip_laporan: '20243777',
    pleton: 'Office Hour',
    jabatan: 'AIRCRAFT RFF SENIOR CHIEF',
    role: 'admin',
    peran: ['admin', 'petugas'],
    jenis_penugasan: 'Dinamis',
    needsNikVerification: false,
    isActive: true,
  },
];

export interface AppState {
  harian: KegiatanHarian[];
  pelumpuhan: KegiatanPelumpuhan[];
  strike: WildlifeStrike[];
  occurrence: WildlifeOccurrence[];
  habitat: MonitoringHabitat[];
  populasi: PopulasiBurungRecord[];
  officers?: PetugasWildlife[];
  patrolSessions?: PatrolSession[];
  birdSpecies?: BirdSpecies[];
  monitoringLocations?: MonitoringLocation[];
  birdAuditLogs?: BirdPatrolAuditLog[];
  kkopSurfaces?: KkopSurface[];
  kkopConfigs?: KkopSurfaceTypeConfig[];
  kkopVersions?: KkopVersionRecord[];
  weatherObservations?: WeatherObservation[];
  weatherThresholds?: WeatherAlertThresholdConfig | null;
  operationalZonePolygons?: OperationalZonePolygon[];
  operationalZoneVersions?: OperationalZoneVersionRecord[];
  officialReports?: import('./types/officialReports').OfficialReportDocument[];
}

export const SPECIES_LIST: string[] = [
  'CANGAK ABU',
  'CANGAK MERAH',
  'KUNTUL',
  'BLEKOK SAWAH',
  'PECUK ULAR ASIA',
  'CABAK KOTA',
  'BIAWAK',
  'BIAWAK AIR (VARANUS SALVATOR)',
  'GARANGAN',
  'GARANGAN JAWA (HERPESTES JAVANICUS)',
  'ANJING',
  'ANJING LIAR',
  'KUCING',
  'KUCING LIAR',
  'TIKUS GOT',
  'TIKUS SAWAH / WUKUK',
  'ULAR',
  'ULAR KOBRA',
  'ULAR SENDOK JAWA (NAJA SPUTATRIX)',
  'ULAR PITON',
  'ULAR SANCA KEMBANG',
  'ULAR WELANG',
  'ULAR KOROS / JALI',
  'ULAR PUCUK',
  'ULAR KADUT AIR',
  'ELANG',
  'ELANG TIKUS',
  'ELANG BONDOL',
  'BURUNG DARA',
  'BURUNG MERPATI',
  'GEREJA EURASIA',
  'BURUNG GEREJA',
  'KOREO PADI',
  'TRINIL',
  'TRINIL PANTAI',
  'KOWAK ABU',
  'KOKOKAN LAUT',
  'KELELAWAR',
  'KELELAWAR / CODOT',
  'BELIBIS',
  'BEBEK / ITIK LIAR',
  'BURUNG HANTU',
  'BURUNG HANTU (TYTO ALBA)',
  'BURUNG HANTU (SERAK JAWA)',
  'KERAK KERBAU',
  'BERANG-BERANG',
  'WALET LINCI',
  'BURUNG WALET',
  'BAMBANGAN MERAH',
  'BUBUT JAWA',
  'ALAP ALAP SAPI',
  'TEKUKUR',
  'BURUNG PERKUTUT JAWA',
  'MANDAR BATU',
  'MUSANG',
  'MUSANG LUWAK',
  'BANGAU BLUWOK',
  'LAYANG LAYANG API',
  'BURUNG LAYANG-LAYANG',
  'KODOK / KATAK SAWAH',
  'BELALANG KEMBARA',
];

export const NOCTURNAL_SPECIES: string[] = [
  'CABAK KOTA',
  'BURUNG HANTU',
  'BURUNG HANTU (TYTO ALBA)',
  'BURUNG HANTU (SERAK JAWA)',
  'KELELAWAR',
  'KELELAWAR / CODOT',
];

/**
 * Normalisasi nama spesies ke entitas standar tunggal:
 * - "burung blekok sawah", "blekok sawah", "burung blekok", "blekok" -> "BLEKOK SAWAH"
 * - "burung kuntul", "kuntul", "burung kuntul kerbau", "kuntul kerbau" -> "KUNTUL"
 * - "burung cabak kota", "cabak kota", "burung cabak", "cabak" -> "CABAK KOTA"
 */
export function normalizeSpeciesName(name?: string): string {
  if (!name || typeof name !== 'string') return '';
  const trimmed = name.trim();
  const lower = trimmed.toLowerCase();

  // Blekok Sawah unification
  if (
    lower === 'burung blekok sawah' ||
    lower === 'blekok sawah' ||
    lower === 'burung blekok' ||
    lower === 'blekok' ||
    lower.startsWith('burung blekok') ||
    lower.startsWith('blekok sawah') ||
    lower.includes('ardeola')
  ) {
    return 'BLEKOK SAWAH';
  }

  // Kuntul unification
  if (
    lower === 'burung kuntul' ||
    lower === 'kuntul' ||
    lower === 'burung kuntul kerbau' ||
    lower === 'kuntul kerbau' ||
    lower.startsWith('burung kuntul') ||
    lower.startsWith('kuntul') ||
    lower.includes('egretta')
  ) {
    return 'KUNTUL';
  }

  // Cabak Kota unification
  if (
    lower === 'burung cabak kota' ||
    lower === 'cabak kota' ||
    lower === 'burung cabak' ||
    lower === 'cabak' ||
    lower.startsWith('burung cabak') ||
    lower.startsWith('cabak') ||
    lower.includes('caprimulgus')
  ) {
    return 'CABAK KOTA';
  }

  return trimmed.toUpperCase();
}

/**
 * Normalisasi dan penggabungan counts populasi jika ada duplikasi varian nama spesies
 */
export function normalizePopulasiCounts(
  counts?: Record<string, PatrolCounts> | null
): Record<string, PatrolCounts> {
  if (!counts) return {};
  const normalized: Record<string, PatrolCounts> = {};

  for (const [rawSpecies, pc] of Object.entries(counts)) {
    if (!pc) continue;
    const canonical = normalizeSpeciesName(rawSpecies);
    if (!canonical) continue;

    if (!normalized[canonical]) {
      normalized[canonical] = {
        malam_awal: null,
        malam_akhir: null,
        pagi_awal: null,
        pagi_akhir: null,
      };
    }
    const target = normalized[canonical];

    (['malam_awal', 'malam_akhir', 'pagi_awal', 'pagi_akhir'] as (keyof PatrolCounts)[]).forEach(
      (slot) => {
        const val = pc[slot];
        if (val !== null && val !== undefined && (val as unknown) !== '') {
          const num = Number(val);
          if (!isNaN(num)) {
            if (target[slot] === null || target[slot] === undefined) {
              target[slot] = num;
            } else {
              target[slot] = Math.max(Number(target[slot]), num);
            }
          }
        }
      }
    );
  }

  return normalized;
}

export const BULAN_ID: string[] = [
  'JANUARI',
  'FEBRUARI',
  'MARET',
  'APRIL',
  'MEI',
  'JUNI',
  'JULI',
  'AGUSTUS',
  'SEPTEMBER',
  'OKTOBER',
  'NOVEMBER',
  'DESEMBER',
];

export interface AirsideZoneMeta {
  id: string; // 'Zona 1', 'Zona 2', etc.
  zoneId: OperationalZoneId;
  nomor: number;
  name: string;
  code: string;
  alias: string;
  operationalCategory: OperationalZoneCategory;
  coverage: string;
  description: string;
  color: string; // Exact InJourney brand hex color for operational area
  softBg: string; // Soft surface tint
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
}

export const AIRSIDE_ZONES_LIST: AirsideZoneMeta[] = [
  {
    id: 'Zona 1',
    zoneId: 'ZONA_1',
    nomor: 1,
    name: 'Zona 1 (Runway 1 – 07R/25L)',
    code: 'Z1',
    alias: 'Runway 1 (07R/25L)',
    operationalCategory: 'Runway Corridor',
    coverage: 'Runway 1 (07R/25L), Taxiway SP1–SP2, Taxiway S1–S9, Taxiway SC1–SC9',
    description: 'Koridor Runway 1 (07R/25L) beserta taxiway SP1–SP2, S1–S9, dan SC1–SC9',
    color: '#79CDD0', // Turquoise
    softBg: '#E8F7F7',
    badgeBg: 'bg-[#E8F7F7]',
    badgeBorder: 'border-[#79CDD0]',
    badgeText: 'text-[#0E6B6E]',
  },
  {
    id: 'Zona 2',
    zoneId: 'ZONA_2',
    nomor: 2,
    name: 'Zona 2 (Runway 2 – 07L/25R)',
    code: 'Z2',
    alias: 'Runway 2 (07L/25R)',
    operationalCategory: 'Runway Corridor',
    coverage: 'Runway 2 (07L/25R), Taxiway N1–N9',
    description: 'Koridor Runway 2 (07L/25R) beserta taxiway N1–N9',
    color: '#FCB040', // Orange
    softBg: '#FFF4E5',
    badgeBg: 'bg-[#FFF4E5]',
    badgeBorder: 'border-[#FCB040]',
    badgeText: 'text-[#9A5B00]',
  },
  {
    id: 'Zona 3',
    zoneId: 'ZONA_3',
    nomor: 3,
    name: 'Zona 3 (Runway 3 – 06/24)',
    code: 'Z3',
    alias: 'Runway 3 (06/24)',
    operationalCategory: 'Runway Corridor',
    coverage: 'Runway 3 (06/24), Taxiway NP3, M1–M2, M7–M8, N3M, N4M, N6M, N7M, N8M',
    description: 'Koridor Runway 3 (06/24) beserta taxiway NP3, M1–M2, M7–M8, dan N3M–N8M',
    color: '#A2C02F', // Green
    softBg: '#F2F7E8',
    badgeBg: 'bg-[#F2F7E8]',
    badgeBorder: 'border-[#A2C02F]',
    badgeText: 'text-[#4C660C]',
  },
  {
    id: 'Zona 4',
    zoneId: 'ZONA_4',
    nomor: 4,
    name: 'Zona 4 (West Cross / East Cross)',
    code: 'Z4',
    alias: 'West Cross / East Cross',
    operationalCategory: 'Cross Taxiway Corridor',
    coverage: 'Koridor Taxiway West Cross, Koridor Taxiway East Cross, Area Penghubung Barat & Timur',
    description: 'Koridor Taxiway West Cross, East Cross, dan area penghubung sisi barat dan timur',
    color: '#F26657', // Red
    softBg: '#FFF0EE',
    badgeBg: 'bg-[#FFF0EE]',
    badgeBorder: 'border-[#F26657]',
    badgeText: 'text-[#B92B1C]',
  },
  {
    id: 'Zona 5',
    zoneId: 'ZONA_5',
    nomor: 5,
    name: 'Zona 5 (West Side Operational Facilities)',
    code: 'Z5',
    alias: 'West Side Facilities',
    operationalCategory: 'West Side Support Facilities',
    coverage: 'Gudang Asset, Main Fire Station, Pertamina SHIPS, Apron J, GSO, GMF, TOD M1',
    description: 'Fasilitas operasional sisi barat: Gudang Asset, MFS, Pertamina SHIPS, Apron J, GSO, GMF, TOD M1',
    color: '#2878A8', // Corporate Blue
    softBg: '#EAF4FA',
    badgeBg: 'bg-[#EAF4FA]',
    badgeBorder: 'border-[#2878A8]/50',
    badgeText: 'text-[#164E70]',
  },
  {
    id: 'Zona 6',
    zoneId: 'ZONA_6',
    nomor: 6,
    name: 'Zona 6 (Central Airport Area)',
    code: 'Z6',
    alias: 'Central Airport Area',
    operationalCategory: 'Central Terminal & Apron',
    coverage: 'Terminal Penumpang, Apron A–I, Area Kargo, Area VVIP, Fasilitas Operasional Tengah',
    description: 'Area tengah bandara: Terminal penumpang, Apron A–I, Area Kargo, VVIP, dan fasilitas tengah',
    color: '#267D78', // Deep Teal
    softBg: '#E7F4F3',
    badgeBg: 'bg-[#E7F4F3]',
    badgeBorder: 'border-[#267D78]/50',
    badgeText: 'text-[#134E4A]',
  },
];

export const AIRPORT_ZONES = AIRSIDE_ZONES_LIST.map((z) => z.name) as readonly string[];

export function getAirsideZoneByQuery(q: string): AirsideZoneMeta | undefined {
  if (!q) return undefined;
  const lower = q.toLowerCase().trim();
  return AIRSIDE_ZONES_LIST.find(
    (z) =>
      lower === z.zoneId.toLowerCase() ||
      lower.includes(z.id.toLowerCase()) ||
      lower.includes(z.name.toLowerCase()) ||
      lower.includes(z.alias.toLowerCase()) ||
      lower === z.code.toLowerCase() ||
      lower === `zona ${z.nomor}` ||
      lower === `zone ${z.nomor}`
  );
}

export function parseSelectedAirsideZones(zonaString?: string): string[] {
  if (!zonaString || !zonaString.trim()) {
    return [];
  }

  const s = zonaString.trim();
  const lower = s.toLowerCase();

  if (lower === 'unassigned' || lower === 'unassigned zone' || lower.includes('belum terpetakan')) {
    return ['Unassigned Zone'];
  }

  // If user or system specifies Zona 1 s.d 6 / seluruh zona
  if (
    /zona\s*1\s*(?:s\.?d\.?|-|\/|sampai(?:\s+dengan)?)\s*6/i.test(s) ||
    /\b1\s*(?:s\.?d\.?|-|\/)\s*6\b/i.test(s) ||
    lower.includes('seluruh zona') ||
    lower.includes('all zones')
  ) {
    return AIRSIDE_ZONES_LIST.map((z) => z.name);
  }

  // Check canonical zone labels, explicit Zona N / ZONA_N tokens, and canonical CGK spatial keywords
  const matched: string[] = [];
  for (const zone of AIRSIDE_ZONES_LIST) {
    const isExplicitZoneRef =
      s.includes(zone.name) ||
      s.includes(zone.id) ||
      lower.includes(zone.zoneId.toLowerCase()) ||
      new RegExp(`\\bZona\\s*${zone.nomor}\\b`, 'i').test(s) ||
      new RegExp(`\\bZone\\s*${zone.nomor}\\b`, 'i').test(s) ||
      new RegExp(`\\b${zone.code}\\b`, 'i').test(s);

    const isKeywordMatched =
      (zone.nomor === 1 &&
        (s.includes('07R') ||
          s.includes('25L') ||
          /\b(runway\s*1|rwy\s*1|sp1|sp2|s1|s2|s3|s4|s5|s6|s7|s8|s9|sc1|sc2|sc3|sc4|sc5|sc6|sc7|sc8|sc9|ir\s*07r|ir\s*25l|sierra|selatan)\b/i.test(s))) ||
      (zone.nomor === 2 &&
        (s.includes('07L') ||
          s.includes('25R') ||
          /\b(runway\s*2|rwy\s*2|n1|n2|n3|n4|n5|n6|n7|n8|n9|np1|np2|ir\s*07l|ir\s*25r|november|utara\s*\(north\))\b/i.test(s))) ||
      (zone.nomor === 3 &&
        (s.includes('06/24') ||
          s.includes('06 / 24') ||
          /\b(runway\s*3|rwy\s*3|cl\s*r\/?w\s*24|r\/?w\s*24|runway\s*24|06\s*[\/\-]\s*24|np3|m2|m7|m8|n3m|n4m|n6m|n7m|n8m|ir\s*m8)\b/i.test(s) ||
          (/\bm1\b/i.test(s) && !/\btod\s*m1\b/i.test(s)))) ||
      (zone.nomor === 4 &&
        /\b(west\s*cross|east\s*cross|wc1|wc2|ec1|ec2|ir\s*wc|ir\s*ec|ir\s*ec2|cross\s*taxiway|penghubung\s*barat|penghubung\s*timur)\b/i.test(s)) ||
      (zone.nomor === 5 &&
        /\b(gudang\s*asset|main\s*fire\s*station|mfs|pertamina|ships|fuel\s*farm|apron\s*j|gso|gmf|tod\s*m1|sisi\s*barat|west\s*side)\b/i.test(s)) ||
      (zone.nomor === 6 &&
        /\b(terminal\s*[1-3]?|apron\s*[a-i]|kargo|cargo|vvip|central\s*airport|area\s*tengah|remote\s*apron|stilling\s*basin)\b/i.test(s));

    if ((isExplicitZoneRef || isKeywordMatched) && !matched.includes(zone.name)) {
      matched.push(zone.name);
    }
  }

  if (matched.length > 0) return matched;

  const parts = zonaString.split(',').map((p) => p.trim()).filter(Boolean);
  return parts.length > 0 ? parts : [];
}

export function formatSelectedAirsideZones(zones: string[]): string {
  if (!zones || zones.length === 0) return 'Unassigned Zone';
  return zones.join(', ');
}

export interface PatrolSessionTimes {
  jamMulai: string; // 'HH:MM'
  jamSelesai: string; // 'HH:MM'
}

export interface IntegratedTimeStructure {
  patroliAwal: PatrolSessionTimes;
  patroliAkhir: PatrolSessionTimes;
  shiftType: 'Dinas Pagi' | 'Dinas Malam' | '';
  shiftDetectedBy: 'keyword' | 'patrol_time' | 'manual';
  shiftConflictOrAmbiguous: boolean;
  tanggalLaporan: string; // YYYY-MM-DD (Authoritative locked start date for Dinas Malam)
  tanggalMulaiDinas: string; // YYYY-MM-DD
  tanggalSelesaiDinas?: string; // YYYY-MM-DD
  timeWarnings: string[];
}

export interface IntegratedReportResult {
  officersAndPleton: {
    pleton: string;
    petugasNames: string[];
    formattedString: string;
    shift: ShiftType;
    jenis_patroli: JenisPatroli;
  };
  kegiatanHarian: KegiatanHarian | null;
  kegiatanPelumpuhan: KegiatanPelumpuhan[];
  populasiBurung: {
    tanggal: string;
    shiftSlot: 'pagi_awal' | 'pagi_akhir' | 'malam_awal' | 'malam_akhir';
    speciesCounts: Record<string, number>;
    totalEkor: number;
  } | null;
  summary: {
    hasHarian: boolean;
    hasPelumpuhan: boolean;
    hasPopulasi: boolean;
    hasPleton: boolean;
    notes: string[];
  };
  rawText: string;
  timeStructure?: IntegratedTimeStructure;
}

// Data structures for annual / multi-month PDF Trend Analysis
export interface TrendMonthlyPoint {
  monthIndex: number; // 1 to 12
  monthName: string; // 'JANUARI', 'FEBRUARI', etc.
  yearMonth: string; // 'YYYY-MM'
  strikes: number;
  occurrences: number;
  pelumpuhan: number;
  patroli: number;
  aircraftMovements: number;
  strikeRate: number; // per 10,000 movements
  topSpecies: Array<{ name: string; count: number }>;
  highlightIncident?: string;
  dominantZone: string;
  weatherCondition: string;
}

export interface TrendSpeciesPoint {
  species: string;
  monthlyCounts: Record<string, number>; // { JANUARI: 45, FEBRUARI: 52, ... }
  total: number;
  trendDirection: 'up' | 'down' | 'stable';
}

export interface TrendZoneHotspot {
  zone: string;
  incidentCount: number;
  percentage: number;
  riskLevel: 'Low' | 'Medium' | 'High';
}

export interface AutomatedMitigationAction {
  id: string;
  category: 'operasional_segera' | 'pengelolaan_habitat' | 'koordinasi_atc_maskapai' | 'penugasan_personel';
  priority: 'Urgent' | 'High' | 'Medium';
  title: string;
  problemObserved: string;
  recommendedAction: string;
  targetZone: string;
  targetSpecies: string;
  estimatedImpact: string;
  timeframe: string;
  status?: 'pending' | 'applied' | 'in_progress';
}

export interface HistoricalTrendAiAnalysis {
  analyzedAt: string;
  periodAnalyzed: string;
  totalRecordsEvaluated: number;
  executiveSummary: string;
  incidentPatterns: {
    temporalHotspots: string[];
    spatialHotspots: string[];
    speciesBehaviorTriggers: string[];
    weatherClimateCorrelation: string;
  };
  safetyRiskIndex: {
    projectedStrikeRate: number;
    icaoComplianceStatus: 'COMPLIANT & SAFE' | 'ATTENTION REQUIRED' | 'CRITICAL RISK';
    overallRiskRating: 'Low' | 'Medium' | 'High' | 'Extreme';
    primaryThreatVectors: string[];
  };
  automatedMitigations: AutomatedMitigationAction[];
  modelUsed: string;
  fallbackUsed?: boolean;
  userFocusPrompt?: string;
}

export interface TrendAiInsights {
  executiveSummary: string;
  keyFindings: string[];
  criticalAnomalies: string[];
  seasonalCorrelation: string;
  q4Recommendations: string[];
  historicalAiAnalysis?: HistoricalTrendAiAnalysis;
}

export interface ExtractionDiagnosticLog {
  id: string;
  category: 'strike' | 'pelumpuhan' | 'patroli' | 'populasi' | 'pergerakan' | 'format_pdf' | 'sistem';
  title: string;
  status: 'success' | 'warning' | 'unidentified' | 'info';
  message: string;
  rawPreviewSnippet?: string;
  affectedMonths?: string[];
  remedyHint?: string;
  detectedConfidence?: number;
}

export interface ExtractionDiagnostics {
  qualityScore: number; // 0 to 100
  totalSectionsIdentified: number;
  totalSectionsExpected: number;
  statusSummary: string;
  detectedFormat?: string;
  unparsedNotes?: string;
  rawTextPreviewSnippet?: string;
  identifiedSections: {
    strikeData: 'IDENTIFIED' | 'PARTIAL' | 'NOT_FOUND';
    pelumpuhanData: 'IDENTIFIED' | 'PARTIAL' | 'NOT_FOUND';
    patroliData: 'IDENTIFIED' | 'PARTIAL' | 'NOT_FOUND';
    populasiData: 'IDENTIFIED' | 'PARTIAL' | 'NOT_FOUND';
    aircraftMovements: 'IDENTIFIED' | 'ESTIMATED' | 'NOT_FOUND';
  };
  recommendedPdfFormat: {
    idealColumns: string[];
    exampleRows: string[];
    tips: string[];
  };
  logs: ExtractionDiagnosticLog[];
}

export interface TrendAnalysisResult {
  year: number;
  period: string; // e.g. 'Tahunan (Januari - Desember)' or custom period
  pdfFileName?: string;
  processedAt?: string;
  source?: string;
  totalStrikes: number;
  totalOccurrences: number;
  totalPelumpuhan: number;
  totalPatroli: number;
  averageStrikeRate: number;
  safetyStatus: string;
  monthlyData: TrendMonthlyPoint[];
  speciesTrends: TrendSpeciesPoint[];
  zoneHotspots: TrendZoneHotspot[];
  aiInsights: TrendAiInsights;
  historicalAiAnalysis?: HistoricalTrendAiAnalysis;
  extractionDiagnostics?: ExtractionDiagnostics;
  extractedRecords?: {
    harian?: KegiatanHarian[];
    pelumpuhan?: KegiatanPelumpuhan[];
    strike?: WildlifeStrike[];
    occurrence?: WildlifeOccurrence[];
    populasi?: PopulasiBurungRecord[];
  };
}

export interface MetodePenangananKategori {
  kategori: string;
  deskripsi: string;
  items: string[];
}

export const METODE_PENANGANAN_OPTIONS: MetodePenangananKategori[] = [
  {
    kategori: 'Senapan Angin (Air Rifle / Lethal & Dispersal)',
    deskripsi: 'Pengendalian terukur dengan senapan angin berperedam kaliber 4.5mm sesuai standar ICAO Doc 9137 Part 3 & Peraturan Kepolisian',
    items: [
      'Senapan Angin (Air Rifle Berperedam)',
      'Senapan Angin PCP Kaliber 4.5mm',
      'Senapan Angin - Selective Lethal Control',
      'Senapan Angin - Pengusiran Akustik (Non-Lethal)',
      'Senapan Angin Teleskopik Target Jarak Jauh',
    ],
  },
  {
    kategori: 'Alat Tangkap Fisik & Rescue (Non-Lethal)',
    deskripsi: 'Alat tangkap fisik mekanis untuk penangkapan dan evakuasi satwa tanpa membahayakan petugas',
    items: [
      'Snare Pole (Tongkat Jerat)',
      'Snake Hook & Karung Rescue',
      'Kandang Perangkap (Box Trap)',
      'Jaring Rescue (Hand Net / Mist Net)',
      'Penangkapan Fisik Manual & Sarung Tangan Tebal',
    ],
  },
  {
    kategori: 'Metode Pengusiran Aktif (Dispersal)',
    deskripsi: 'Pengusiran aktif untuk mengalihkan kawanan satwa keluar dari area pergerakan pesawat',
    items: [
      'Dispersal Pyrotechnic / Bird Scarer Cartridge',
      'Sirene & Klakson Kendaraan Armada Patroli',
      'Pencegahan Kimia / Pengusiran Relokasi',
    ],
  },
];

export const ALL_METODE_PENANGANAN: string[] = [
  'Senapan Angin (Air Rifle Berperedam)',
  'Senapan Angin PCP Kaliber 4.5mm',
  'Senapan Angin - Selective Lethal Control',
  'Senapan Angin - Pengusiran Akustik (Non-Lethal)',
  'Senapan Angin Teleskopik Target Jarak Jauh',
  'Snare Pole (Tongkat Jerat)',
  'Snake Hook & Karung Rescue',
  'Kandang Perangkap (Box Trap)',
  'Jaring Rescue (Hand Net)',
  'Penangkapan Fisik Manual',
  'Dispersal Pyrotechnic',
  'Sirene Kendaraan Patroli',
];

export type AuditActionType =
  | 'SAVE'
  | 'EDIT'
  | 'UPDATE'
  | 'DELETE'
  | 'BATCH_IMPORT'
  | 'IMPORT_TREND'
  | 'CLOUD_SYNC'
  | 'RESTORE'
  | 'RESET'
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'ACCOUNT_LOCKED'
  | 'ACCOUNT_UNLOCKED'
  | 'PASSWORD_CHANGE'
  | 'PASSWORD_RESET'
  | 'ROLE_CHANGE'
  | 'ACCOUNT_STATUS_CHANGE'
  | 'LOGOUT'
  | 'SESSION_TIMEOUT'
  | 'LOGIN_BERHASIL'
  | 'LOGIN_GAGAL'
  | 'AKUN_TERKUNCI'
  | 'BUKA_KUNCI'
  | 'GANTI_PASSWORD'
  | 'RESET_PASSWORD'
  | 'AKUN_DIBUAT'
  | 'AKUN_DIAKTIFKAN'
  | 'AKUN_DINONAKTIFKAN'
  | 'UBAH_PERAN'
  | 'UBAH_PENGATURAN_AUTH'
  | 'VERIFIKASI_DITOLAK'
  | 'VERIFIKASI_LAPORAN'
  | 'SESSION_EXPIRED'
  | 'UBAH_ROSTER_CONFIG'
  | 'ATUR_JADWAL_DINAS'
  | 'HAPUS_JADWAL_DINAS'
  | 'GENERATE_JADWAL_DINAS'
  | 'ATUR_PENUGASAN_DINAS'
  | 'HAPUS_PENUGASAN_DINAS';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: AuditActionType;
  module: string;
  recordId: string;
  recordSummary: string;
  userEmail: string;
  userName: string;
  actorUid?: string;
  deviceInfo: string;
  syncStatus: 'synced' | 'local';
}

/**
 * =====================================================================
 * TIPE DOKUMEN DRAFT LAPORAN BULANAN (FORMAT JSON SIAP INTEGRASI WORD/PDF)
 * Sesuai format standar Laporan Bulanan Wildlife Hazard Management ARFF
 * PT Angkasa Pura Indonesia - Kantor Cabang Bandar Udara Soekarno-Hatta
 * Terdiri dari 12 Bab Operasional Lengkap + Placeholder Tag Integrasi
 * =====================================================================
 */

export interface ReportAirportSpec {
  nama_bandara: string;
  lokasi: string;
  status_penggunaan: string;
  koordinat_arp: {
    latitude: string;
    longitude: string;
  };
  penyelenggara: string;
  dimensi_runway: Array<{
    runway: string;
    dimensi: string;
    pcr: string;
  }>;
  kode_referensi_bandar_udara: string;
  tipe_runway: Array<{
    runway: string;
    tipe: string;
  }>;
  tipe_pesawat_udara_terkritis: string;
  kategori_pkp_pk: string;
  jam_operasi: string;
  nomor_sertifikat_bandar_udara: string;
  pengecualian_exemption: string;
}

export interface ReportPersonnelItem {
  no: number;
  nama: string;
  nip: string;
  grade: string | number;
  jabatan: string;
  keterangan: string;
}

export interface ReportEquipmentItem {
  no: number;
  nama_barang: string;
  jumlah: number;
  satuan: string;
  merk_jenis: string;
  kondisi_laik_operasi: boolean;
  kondisi_tidak_laik_operasi: boolean;
}

export interface ReportDailyInspectionSession {
  sesi: string;
  waktu: string;
  temuan_satwa: Array<{
    nama: string;
    jumlah: number;
    keterangan?: string;
  }>;
  tindakan_non_lethal: string[];
  tindakan_lethal_selective: Array<{
    nama: string;
    jumlah: number;
  }>;
}

export interface ReportDailyLogItem {
  no: number;
  hari_tanggal: string;
  tanggal_iso: string;
  waktu_inspeksi: string;
  zona: string;
  hasil_inspeksi_temuan: string;
  nilai_risiko_sebelum: string; // '5D'
  tindak_lanjut_temuan: string;
  kriteria: string; // 'Safe Condition'
  nilai_risiko_sesudah: string; // '3C'
  status: string; // 'Closed'
  detail_sesi?: ReportDailyInspectionSession[];
}

export interface ReportLethalDailyItem {
  no: number;
  tanggal: string;
  hari_tanggal: string;
  kegiatan_lokasi: string;
  jenis_satwa_rincian: string;
  total_ekor: number;
  nilai_risiko_sebelum: string; // '5D'
  tindak_lanjut_mitigasi: string; // 'Pelumpuhan'
  kriteria: string; // 'Safe Condition'
  nilai_risiko_sesudah: string; // '3B'
  status: string; // 'Closed'
}

export interface ReportLethalSpeciesSummary {
  no: number;
  jenis_satwa_liar: string;
  jumlah_individu_dilumpuhkan: number;
  persentase: number;
  keterangan_lokasi_tindakan: string;
}

export interface ReportWildlifeStrikeItem {
  no: number;
  nomor_laporan: string;
  tanggal: string;
  strike_time: string;
  strike_phase: string;
  maskapai_registrasi: string;
  aircraft_type: string;
  rute_pesawat: string;
  runway_in_use: string;
  lokasi_terkonfirmasi: string;
  waktu_terkonfirmasi: string;
  jenis_satwa: string;
  kerusakan_pesawat: string;
  deskripsi_kerusakan: string;
  keterangan: string;
}

export interface ReportWildlifeOccurrenceItem {
  no: number;
  nomor_laporan: string;
  tanggal: string;
  waktu: string;
  sumber_informasi: string;
  jenis_wildlife_hazard: string;
  jumlah_wildlife_hazard: string;
  lokasi_hazard: string;
  tindakan: string;
  hasil_tindakan: string;
  personel: string;
}

export interface ReportHabitatMonitoringItem {
  no: number;
  nomor_laporan: string;
  tanggal: string;
  hari_tanggal: string;
  lokasi: string;
  luas_jumlah: string;
  luas_ha_est: number;
  dokumentasi: string;
  personel: string;
}

export interface MonthlyReportDraftDocument {
  metadata: {
    judul: string;
    subjudul: string;
    periode_bulan: string; // e.g. "Agustus 2026"
    periode_ym: string; // e.g. "2026-08"
    tahun: number;
    instansi: string;
    bandar_udara: string;
    unit_organisasi: string;
    tanggal_generate: string;
    doc_version: string;
    format_standar: string;
    target_engine_compatibility: string[];
  };

  ringkasan_eksekutif_cepat: {
    total_patroli_harian: number;
    total_pelumpuhan_ekor: number;
    total_kegiatan_pelumpuhan: number;
    total_wildlife_strike: number;
    total_wildlife_occurrence: number;
    total_luas_potong_rumput_ha: number;
    total_populasi_terpantau: number;
    strike_rate_per_10k: number;
    status_keselamatan_icao: string;
  };

  bab_1_data_bandar_udara: ReportAirportSpec;

  bab_2_data_personel: {
    daftar_personel: ReportPersonnelItem[];
    rangkuman_kondisi_sdm: {
      struktur_personel_operasional: string;
      ketergantungan_personel_perbantuan: string;
      kecukupan_radius_13km: string;
      kesimpulan: string;
    };
  };

  bab_3_data_inventaris_peralatan: {
    daftar_inventaris: ReportEquipmentItem[];
    total_alat_laik: number;
    total_alat_tidak_laik: number;
    kesimpulan_umum: string;
  };

  bab_4_populasi_satwa_liar: {
    populasi_bulanan: Array<{
      jenis_satwa: string;
      total: number;
      persentase: number;
    }>;
    total_populasi_bulan_ini: number;
    riwayat_populasi_12_bulan: Array<{
      bulan: string;
      total: number;
      rincian?: Record<string, number>;
    }>;
    perbandingan_3_bulan_terakhir: string;
    tiga_langkah_sms: {
      identifikasi_hazard: string[];
      penilaian_risiko: string[];
      rencana_pengelolaan_whmp: Array<{
        no: number;
        kegiatan: string;
        tujuan_deskripsi: string;
      }>;
    };
  };

  bab_5_zona_mapping_wildlife: {
    daftar_zona: Array<{
      zona: number;
      kode: string;
      nama_area: string;
      jenis_hewan_dominan: string[];
      deskripsi_potensi: string;
    }>;
  };

  bab_6_log_wildlife_hazard_daily: {
    total_hari: number;
    total_sesi: number;
    log_harian: ReportDailyLogItem[];
    analisa_laporan_harian: {
      ringkasan_umum: string;
      pola_pagi_05_10: string;
      pola_siang_basking_biawak: string;
      pola_sore_flyway_roosting: string;
      pola_malam_nokturnal_cabak_kota: string;
      evaluasi_efektivitas_inspeksi: string;
    };
  };

  bab_7_lethal_control_activity: {
    total_kegiatan: number;
    total_individu_dilumpuhkan: number;
    rincian_harian: ReportLethalDailyItem[];
  };

  bab_8_data_lethal_bulanan: {
    rekap_spesies: ReportLethalSpeciesSummary[];
    total_pelumpuhan_hewan: number;
    analisis_evaluasi_lethal: string;
  };

  bab_9_wildlife_strike_periode: {
    total_kejadian: number;
    rincian_kejadian: ReportWildlifeStrikeItem[];
    rekapitulasi_tahunan_strike: Array<{
      periode: string;
      birdstrike: number;
      others_wildlife_strike: number;
      total: number;
    }>;
    sebaran_lokasi_strike: Array<{
      bulan: string;
      on_airport: number;
      off_airport: number;
      total: number;
    }>;
    analisis_tren_mom: string;
  };

  bab_10_laporan_kejadian_bahaya_satwa_liar: {
    total_kejadian: number;
    rincian_kejadian: ReportWildlifeOccurrenceItem[];
    rekapitulasi_tahunan_occurrence: Array<{
      periode: string;
      total_laporan: number;
    }>;
    analisis_tren_mom: string;
  };

  bab_11_monitoring_pengelolaan_habitat: {
    total_kegiatan: number;
    total_luas_hektar: number;
    rincian_kegiatan: ReportHabitatMonitoringItem[];
    rangkuman_naratif: string;
  };

  bab_12_kesimpulan_trend_bulanan: {
    a_dinamika_populasi_migrasi: string;
    b_dampak_kondisi_cuaca: string;
    c_efektivitas_mitigasi_operasional: string[];
    d_optimalisasi_sdm_inventaris: string;
    e_evaluasi_strategis: string;
    pengesahan: {
      tempat_dan_tanggal: string; // e.g. "Tangerang, 03 September 2026"
      pejabat_mengetahui: {
        jabatan: string;
        nama: string;
        nip?: string;
      };
      pejabat_department_head: {
        jabatan: string;
        nama: string;
        nip?: string;
      };
    };
  };

  /**
   * Kumpulan key-value flat untuk mail-merge / docxtemplater Word
   * Tags siap pakai: {nama_bandara}, {periode_bulan}, {total_strike}, dll
   */
  template_placeholders: Record<string, string | number>;
}

/* =========================================================================
 * BIRD POPULATION PATROL MONITORING TYPES (ICAO DOC 9137 / INJOURNEY CGK)
 * ========================================================================= */

export type UserRole = 'petugas' | 'supervisor' | 'department_head' | 'admin';

export function isUnactivatedAccountStatus(status?: string | null): boolean {
  return status === 'belum_aktif' || status === 'belum_diaktifkan';
}

export function normalizeUserRoles(
  profile?: { peran?: UserRole[] | null; role?: UserRole | null } | null
): UserRole[] {
  if (!profile) return ['petugas'];
  const valid: UserRole[] = ['petugas', 'supervisor', 'department_head', 'admin'];
  const list = Array.isArray(profile.peran) && profile.peran.length > 0
    ? profile.peran.filter((r): r is UserRole => valid.includes(r))
    : [];
  if (list.length > 0) return Array.from(new Set(list));
  if (profile.role && valid.includes(profile.role)) return [profile.role];
  return ['petugas'];
}

export function hasRole(
  profile: { peran?: UserRole[] | null; role?: UserRole | null } | null | undefined,
  role: UserRole
): boolean {
  if (!profile) return false;
  return normalizeUserRoles(profile).includes(role);
}

/**
 * Only users explicitly holding the 'department_head' role can verify/finalize official reports.
 * Admin-only accounts cannot perform Department Head verification unless they also have 'department_head'.
 */
export function canVerifyReports(
  profile?: { peran?: UserRole[] | null; role?: UserRole | null } | null
): boolean {
  return hasRole(profile, 'department_head');
}

export interface BirdSpecies {
  id: string; // e.g. 'sp-blekok-sawah'
  nama_umum: string; // e.g. 'Blekok Sawah'
  nama_lokal?: string; // e.g. 'Blekok, Kuntul Sawah'
  nama_ilmiah?: string; // e.g. 'Ardeola speciosa'
  kategori: string; // e.g. 'Burung Air (Waterbirds)'
  is_nocturnal: boolean;
  status_aktif: boolean;
  catatan_identifikasi?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MonitoringLocation {
  id: string; // e.g. 'loc-grid-01'
  kode_grid: string; // e.g. 'GRID-07L-N1'
  nama_lokasi: string; // e.g. 'Runway 07L/25R Shoulder Utara (Taxiway N1 - N3)'
  zona_pemantauan: string; // e.g. 'Zona 2 (Runway 2 – 07L/25R)'
  deskripsi: string;
  latitude?: number;
  longitude?: number;
  status_aktif: boolean;
  createdAt: string;
  // Standardized 6 Operational Zones Spatial Attribution
  zone_id?: OperationalZoneId;
  zone_name?: string;
  subarea_id?: string;
  subarea_name?: string;
  operational_category?: OperationalZoneCategory | string;
}

export type PatrolReportStatus =
  | 'draft'
  | 'menunggu_akhir'
  | 'menunggu_verifikasi'
  | 'disetujui'
  | 'dikembalikan';

export interface BirdObservationItem {
  id: string; // unique item id
  species_id: string;
  nama_umum: string;
  nama_ilmiah?: string;
  kategori?: string;
  jumlah_awal: number | null; // null jika belum teramati di awal
  jumlah_akhir: number | null; // null jika pengamatan akhir belum diisi
  perubahan_jumlah: number | null; // Akhir - Awal (bisa negatif, 0, atau positif)
  persentase_perubahan: string; // e.g. "+25.0%", "-50.0%", "0.0%", "N/A"
  catatan_petugas?: string;
  is_new_at_final?: boolean; // Burung yang baru muncul saat pengamatan akhir
}

export interface PatrolSession {
  id: string;
  nomor_laporan: string; // e.g. 'BPM-20261013-ALPHA-PAGI-001'
  tanggal: string; // YYYY-MM-DD
  pleton: 'Pleton Alpha' | 'Pleton Bravo' | 'Pleton Charlie' | 'Pleton Delta' | string;
  dinas: 'Dinas Pagi' | 'Dinas Malam' | string;
  waktu_mulai_patroli: string; // HH:mm
  waktu_pengamatan_awal: string; // HH:mm
  waktu_pengamatan_akhir?: string; // HH:mm
  waktu_selesai_patroli?: string; // HH:mm
  pod_nama: string; // Person on Duty / Petugas Lapangan
  kendaraan_operasional?: string;
  lokasi_id: string;
  lokasi_nama: string;
  kode_grid: string;
  zona_pemantauan: string;
  kondisi_cuaca: string;
  kondisi_habitat: string;
  status: PatrolReportStatus;
  alasan_koreksi?: string;
  total_individu_awal: number;
  total_individu_akhir: number;
  perubahan_total: number;
  jumlah_spesies_teramati: number;
  observations: BirdObservationItem[];
  created_by_uid?: string;
  created_by_nama: string;
  created_at: string;
  updated_at: string;
  verified_by_nama?: string;
  verified_at?: string;
  is_simulation?: boolean; // Menandai dataset SIMULASI
  // Standardized 6 Operational Zones Spatial Attribution
  zone_id?: OperationalZoneId;
  zone_name?: string;
  subarea_id?: string;
  subarea_name?: string;
  operational_category?: OperationalZoneCategory | string;
  latitude?: number;
  longitude?: number;
}

export interface BirdPatrolAuditLog {
  id: string;
  timestamp: string;
  user: string;
  role: string;
  action: 'CREATE' | 'UPDATE' | 'APPROVE' | 'REVISE' | 'RETURN' | 'DELETE' | 'IMPORT';
  module: 'patrol_session' | 'bird_species' | 'monitoring_location' | 'auth';
  record_id: string;
  details: string;
}

/**
 * Hitung perubahan populasi awal vs akhir secara akurat dengan kaidah statistik penerbangan:
 * Perubahan jumlah = Jumlah akhir - Jumlah awal
 * Persentase perubahan = ((Jumlah akhir - Jumlah awal) / Jumlah awal) * 100%
 * Menangani pembagian dengan nol secara aman (N/A)
 */
export function calculateObservationDelta(
  awal: number | null,
  akhir: number | null
): {
  perubahan_jumlah: number | null;
  persentase_perubahan: string;
} {
  if (awal === null && akhir === null) {
    return { perubahan_jumlah: null, persentase_perubahan: 'N/A' };
  }
  if (awal === null && akhir !== null) {
    return { perubahan_jumlah: akhir, persentase_perubahan: 'N/A (Baru Teramati)' };
  }
  if (awal !== null && akhir === null) {
    return { perubahan_jumlah: null, persentase_perubahan: 'Belum Akhir' };
  }
  const diff = (akhir ?? 0) - (awal ?? 0);
  if ((awal ?? 0) === 0) {
    return {
      perubahan_jumlah: diff,
      persentase_perubahan: diff === 0 ? '0.0%' : 'N/A',
    };
  }
  const pct = (diff / (awal ?? 1)) * 100;
  const sign = pct > 0 ? '+' : '';
  return {
    perubahan_jumlah: diff,
    persentase_perubahan: `${sign}${pct.toFixed(1)}%`,
  };
}

/**
 * Generator nomor laporan unik: BPM-YYYYMMDD-PLETON-SHIFT-RANDOM
 */
export function generatePatrolReportNumber(
  tanggal: string,
  pleton: string,
  dinas: string
): string {
  const cleanDate = (tanggal || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const pCode = pleton.toUpperCase().replace('PLETON ', '').slice(0, 3) || 'ALP';
  const dCode = dinas.toLowerCase().includes('malam') ? 'MALAM' : 'PAGI';
  const seq = Math.floor(100 + Math.random() * 900);
  return `BPM-${cleanDate}-${pCode}-${dCode}-${seq}`;
}

/**
 * Memeriksa apakah suatu laporan berstatus sudah terkirim atau disetujui.
 * Sesuai ketentuan keselamatan dan audit CGK:
 * - Laporan dengan status 'disetujui', 'closed', 'terkirim', 'menunggu_verifikasi',
 *   atau yang telah diverifikasi (memiliki verified_at / verified_by_nama)
 *   hanya dapat dihapus oleh Administrator (donjuanwh@gmail.com).
 * - Laporan yang masih berstatus 'draft', 'open', atau 'menunggu_akhir' (belum dikirim/diverifikasi)
 *   dapat dihapus/dibatalkan oleh petugas jika salah penginputan.
 */
export function isReportSubmittedOrApproved(record: any): boolean {
  if (!record) return false;
  const s = String(record.status || '').toLowerCase().trim();
  if (
    s === 'disetujui' ||
    s === 'approved' ||
    s === 'closed' ||
    s === 'terkirim' ||
    s === 'menunggu_verifikasi' ||
    s === 'submitted' ||
    s === 'selesai'
  ) {
    return true;
  }
  if (record.verified_at != null || record.verified_by_nama != null || record.disetujui_oleh != null) {
    return true;
  }
  return false;
}

/**
 * Tiga Pilar Pelaporan Keselamatan Satwa Liar Aerodrome
 * Standar ICAO Doc 9137 Part 3 & Doc 9981 / DGCA CASR 139:
 * 1. WOR — Wildlife Observation Report: observasi dan pengumpulan data satwa liar.
 * 2. WHR — Wildlife Hazard Report: identifikasi bahaya, evaluasi risiko, dan mitigasi.
 * 3. WSR — Wildlife Strike Report: pencatatan dugaan atau kejadian wildlife strike, bukti, dampak, dan status verifikasi.
 *
 * Prinsip Utama:
 * - Observasi (WOR) tidak otomatis menjadi hazard.
 * - Hazard (WHR) tidak harus berakhir menjadi strike.
 * - Strike (WSR) dapat dilaporkan secara langsung tanpa menunggu laporan lainnya.
 */
export type ReportPillarCode = 'WOR' | 'WHR' | 'WSR';

export interface ReportPillarMeta {
  code: ReportPillarCode;
  acronym: string;
  name: string;
  subtitle: string;
  description: string;
  principle: string;
  badgeClass: string;
  borderClass: string;
  bgLightClass: string;
  textClass: string;
  accentColor: string;
  modules: string[];
}

export const REPORT_PILLARS: Record<ReportPillarCode, ReportPillarMeta> = {
  WOR: {
    code: 'WOR',
    acronym: 'WOR',
    name: 'Wildlife Observation Report',
    subtitle: 'Patroli Harian & Sensus Satwa (Peak Count)',
    description: 'Patroli Harian (WOR) dan Sensus Satwa (Populasi Harian & Bulanan berdasarkan metode Peak Count) untuk inventarisasi spesies dan pemantauan zona aerodrome.',
    principle: 'Observasi tidak otomatis menjadi hazard — pencatatan Patroli Harian dan Sensus Satwa (Peak Count) menjadi baseline ilmiah sebelum terbukti menimbulkan potensi bahaya penerbangan.',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    borderClass: 'border-emerald-500',
    bgLightClass: 'bg-emerald-50',
    textClass: 'text-emerald-700',
    accentColor: '#10b981',
    modules: ['harian', 'populasi'],
  },
  WHR: {
    code: 'WHR',
    acronym: 'WHR',
    name: 'Wildlife Hazard Report',
    subtitle: 'Identifikasi Bahaya, Evaluasi Risiko & Mitigasi',
    description: 'Identifikasi bahaya (Occurrence Satwa), evaluasi matriks risiko 5x5 (Probabilitas x Keparahan), serta tindakan mitigasi terukur (pelumpuhan dan penataan habitat).',
    principle: 'Hazard tidak harus berakhir menjadi strike — deteksi dini bahaya dan intervensi mitigasi aktif bertujuan memutus rantai risiko sebelum terjadi insiden keselamatan.',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    borderClass: 'border-amber-500',
    bgLightClass: 'bg-amber-50',
    textClass: 'text-amber-700',
    accentColor: '#f59e0b',
    modules: ['pelumpuhan', 'occurrence', 'habitat'],
  },
  WSR: {
    code: 'WSR',
    acronym: 'WSR',
    name: 'Wildlife Strike Report',
    subtitle: 'Pencatatan Kejadian Strike, Bukti & Verifikasi',
    description: 'Pencatatan dugaan atau kejadian nyata wildlife strike, temuan bukti bangkai/DNA, dampak operasional/penerbangan, kerusakan pesawat, dan status verifikasi ICAO IBIS.',
    principle: 'Strike dapat dilaporkan secara langsung tanpa menunggu laporan lainnya — pelaporan mandiri dan langsung untuk respons cepat investigasi keselamatan penerbangan.',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    borderClass: 'border-rose-500',
    bgLightClass: 'bg-rose-50',
    textClass: 'text-rose-700',
    accentColor: '#ef4444',
    modules: ['strike'],
  },
};

export function getReportPillarForModule(moduleKey: string): ReportPillarMeta {
  if (moduleKey === 'harian' || moduleKey === 'populasi') return REPORT_PILLARS.WOR;
  if (moduleKey === 'strike') return REPORT_PILLARS.WSR;
  return REPORT_PILLARS.WHR;
}

/* =========================================================================
 * KKOP BANDARA SOEKARNO-HATTA (CGK) TYPES & CONFIGURATIONS
 * Catatan: Hanya mendefinisikan tipe & kategori. Geometri dan batas
 * ketinggian WAJIB berasal dari dokumen resmi KKOP CGK yang diunggah Admin.
 * ========================================================================= */

export const KKOP_OFFICIAL_DISCLAIMER =
  'Pemeriksaan awal, bukan penetapan resmi. Penetapan mengikuti proses dan otoritas yang berwenang.';

export type KkopRunwayCode = '06/24' | '07L/25R' | '07R/25L';

export const KKOP_RUNWAYS: KkopRunwayCode[] = ['06/24', '07L/25R', '07R/25L'];

export type KkopHeightUnit = 'm' | 'ft';
export type KkopHeightDatum = 'AGL' | 'MSL';
export type KkopObjectType = 'pohon' | 'bangunan' | 'menara' | 'drone' | 'balon' | 'lainnya';

export type KkopHatchPattern =
  | 'diagonal-right'
  | 'diagonal-left'
  | 'crosshatch'
  | 'dots'
  | 'horizontal'
  | 'vertical';

export interface KkopSurfaceTypeConfig {
  id: string;
  kode: string;
  nama: string;
  deskripsi?: string;
  warna: string;
  pola_arsir: KkopHatchPattern;
  aktif: boolean;
  urutan: number;
}

/**
 * Daftar konfigurasi jenis kawasan KKOP standar (tanpa angka dimensi/batas ketinggian asumsi).
 * Dapat diubah/ditambah oleh Administrator di Firestore `kkop_configs`.
 */
export const DEFAULT_KKOP_SURFACE_CONFIGS: KkopSurfaceTypeConfig[] = [
  {
    id: 'kkop-cfg-pendekatan-lepas-landas',
    kode: 'APP_TO',
    nama: 'Kawasan pendekatan dan lepas landas',
    deskripsi: 'Permukaan miring pada perpanjangan sumbu runway untuk lintasan pendekatan & lepas landas.',
    warna: '#D92D20',
    pola_arsir: 'diagonal-right',
    aktif: true,
    urutan: 1,
  },
  {
    id: 'kkop-cfg-bahaya-kecelakaan',
    kode: 'AHZ',
    nama: 'Kawasan kemungkinan bahaya kecelakaan',
    deskripsi: 'Zona risiko kritis di sekitar ujung runway sesuai penetapan resmi KKOP.',
    warna: '#B42318',
    pola_arsir: 'crosshatch',
    aktif: true,
    urutan: 2,
  },
  {
    id: 'kkop-cfg-transisi',
    kode: 'TRN',
    nama: 'Kawasan di bawah permukaan transisi',
    deskripsi: 'Permukaan miring di sisi kanan/kiri runway dan bagian pendekatan.',
    warna: '#F79009',
    pola_arsir: 'diagonal-left',
    aktif: true,
    urutan: 3,
  },
  {
    id: 'kkop-cfg-horizontal-dalam',
    kode: 'IHS',
    nama: 'Kawasan di bawah permukaan horizontal dalam',
    deskripsi: 'Bidang datar di sekitar bandar udara pada batas ketinggian yang ditetapkan dokumen resmi.',
    warna: '#1E6FD9',
    pola_arsir: 'horizontal',
    aktif: true,
    urutan: 4,
  },
  {
    id: 'kkop-cfg-kerucut',
    kode: 'CON',
    nama: 'Kawasan di bawah permukaan kerucut',
    deskripsi: 'Permukaan miring ke atas dan keluar dari tepi luar permukaan horizontal dalam.',
    warna: '#7A5AF8',
    pola_arsir: 'dots',
    aktif: true,
    urutan: 5,
  },
  {
    id: 'kkop-cfg-horizontal-luar',
    kode: 'OHS',
    nama: 'Kawasan di bawah permukaan horizontal luar',
    deskripsi: 'Bidang datar terluar KKOP bandar udara sesuai dokumen resmi.',
    warna: '#0E9BB5',
    pola_arsir: 'vertical',
    aktif: true,
    urutan: 6,
  },
];

export type KkopGeoJsonGeometry =
  | {
      type: 'Polygon';
      coordinates: number[][][]; // [ring][point][lng, lat]
    }
  | {
      type: 'MultiPolygon';
      coordinates: number[][][][]; // [polygon][ring][point][lng, lat]
    };

export interface KkopHeightLimit {
  nilai: number;
  satuan: KkopHeightUnit;
  datum_acuan: KkopHeightDatum;
}

export interface KkopDocumentSource {
  nomor: string;
  tanggal: string; // YYYY-MM-DD
  judul?: string;
}

export interface KkopSurface {
  id: string;
  jenis_kawasan: string;
  runway_terkait: KkopRunwayCode | KkopRunwayCode[] | string;
  geometry: KkopGeoJsonGeometry; // WGS84 GeoJSON ([lng, lat])
  batas_ketinggian: KkopHeightLimit;
  sumber_dokumen: KkopDocumentSource;
  versi: string;
  aktif: boolean;
  keterangan?: string;
  updated_at?: string;
  updated_by?: string;
}

export interface KkopVersionRecord {
  id: string;
  versi_baru: string;
  versi_lama?: string | null;
  diubah_oleh: string; // email / nama admin
  diubah_pada: string; // ISO timestamp
  sumber_dokumen: KkopDocumentSource;
  jumlah_permukaan: number;
  catatan?: string;
  action: 'UPLOAD' | 'REPLACE' | 'CONFIG_UPDATE' | 'TOGGLE_ACTIVE';
}

export interface KkopPointCheckInput {
  latitude: number;
  longitude: number;
  tinggi_objek_m: number;
  datum_input: KkopHeightDatum;
  elevasi_tanah_m_msl?: number | null;
  jenis_objek: KkopObjectType;
  margin_mendekati_m?: number; // ambang mendekati batas (default 5m)
}

export type KkopComplianceStatus =
  | 'di_bawah_batas'
  | 'mendekati_batas'
  | 'melebihi_batas'
  | 'di_luar_kkop'
  | 'perlu_elevasi_tanah';

export interface KkopMatchedSurfaceSummary {
  id: string;
  jenis_kawasan: string;
  runway_terkait: KkopRunwayCode[];
  batas_ketinggian_m: number;
  batas_ketinggian_asli: KkopHeightLimit;
  sumber_dokumen: KkopDocumentSource;
  versi: string;
}

export interface KkopPointCheckResult {
  koordinat: {
    latitude: number;
    longitude: number;
  };
  jenis_objek: KkopObjectType;
  tinggi_objek_input_m: number;
  datum_input: KkopHeightDatum;
  elevasi_tanah_m_msl?: number | null;
  di_dalam_kkop: boolean;
  kawasan_berlaku: KkopMatchedSurfaceSummary[];
  kawasan_paling_ketat: KkopMatchedSurfaceSummary | null;
  batas_paling_ketat_m: number | null;
  datum_batas: KkopHeightDatum | null;
  tinggi_objek_terkonversi_m: number | null;
  konversi_datum_catatan: string;
  perlu_konversi_datum: boolean;
  status: KkopComplianceStatus;
  selisih_m: number | null; // positif = sisa ruang di bawah batas, negatif = melebihi batas
  versi_kkop: string;
  disclaimer: string;
  diperiksa_pada: string;
}

export interface ReportKkopMetadata {
  di_dalam_kkop: boolean;
  kawasan_list: string[];
  kawasan_paling_ketat: string | null;
  runway_terkait: KkopRunwayCode[];
  batas_ketinggian_m: number | null;
  datum_acuan: KkopHeightDatum | null;
  versi_kkop: string;
  sumber_dokumen?: KkopDocumentSource;
  ditandai_pada: string;
}

/* =========================================================================
 * WEATHER MONITORING (WIII / SOEKARNO-HATTA) TYPES
 * ========================================================================= */

export type WeatherSourceId = 'BMKG' | 'METAR_WIII' | 'OPEN_METEO' | 'OPENWEATHER' | 'CACHE';

export type WeatherConnectionStatus = 'connected' | 'degraded' | 'disconnected' | 'error';

export type WeatherAlertLevel = 'NORMAL' | 'WARNING' | 'ALERT' | 'UNCONFIGURED';

export interface WeatherSourceStatusInfo {
  id: string;
  label: string;
  priority: number;
  status: 'ok' | 'error' | 'skipped';
  latencyMs?: number;
  message?: string;
  fetchedAtIso?: string;
}

export interface WeatherObservation {
  id: string; // bucketed e.g. wiii-20261202-1515
  icao: 'WIII';
  iata: 'CGK';
  airportName: string;
  location: string;
  timezone: 'Asia/Jakarta';
  timestampIso: string; // Observation time ISO UTC
  observedAtWib: string; // Formatted WIB string
  fetchedAtIso: string;
  fetchedAtWib: string;
  temperatureC: number | null;
  dewpointC?: number | null;
  humidityPct: number | null;
  windSpeedKt: number | null;
  windDirectionDeg: number | null;
  windDirectionCardinal: string;
  windGustKt: number | null;
  rainfallMm: number | null;
  visibilityM: number | null;
  visibilityKm: number | null;
  cloudCoveragePct: number | null;
  cloudOktas: number | null;
  pressureHpa: number | null;
  weatherCondition: string;
  weatherDescriptionId: string;
  thunderstorm: boolean;
  source: WeatherSourceId;
  sourceDetail: string;
  rawMetar?: string | null;
  rawTaf?: string | null;
  connectionStatus: WeatherConnectionStatus;
  isCachedFallback?: boolean;
  recordedBy?: string;
}

export interface WeatherForecastHourly {
  timestampIso: string;
  timeWib: string; // e.g. "14:00 WIB"
  dateWib: string; // YYYY-MM-DD
  temperatureC: number | null;
  humidityPct: number | null;
  windSpeedKt: number | null;
  windDirectionDeg: number | null;
  windDirectionCardinal: string;
  windGustKt: number | null;
  rainfallMm: number | null;
  visibilityM: number | null;
  cloudCoveragePct: number | null;
  cloudOktas: number | null;
  weatherCondition: string;
  thunderstorm: boolean;
  source: WeatherSourceId;
}

export interface WeatherForecastDaily {
  dateWib: string; // YYYY-MM-DD
  dayLabel: string; // e.g. "Kam, 03 Des"
  tempMinC: number | null;
  tempMaxC: number | null;
  humidityAvgPct: number | null;
  windSpeedMaxKt: number | null;
  windGustMaxKt: number | null;
  windDirectionDominantDeg: number | null;
  windDirectionCardinal: string;
  rainfallSumMm: number | null;
  weatherCondition: string;
  thunderstorm: boolean;
  source: WeatherSourceId;
}

export interface WeatherApiBundle {
  ok: boolean;
  icao: 'WIII';
  iata: 'CGK';
  airportName: string;
  location: string;
  timezone: 'Asia/Jakarta';
  connectionStatus: WeatherConnectionStatus;
  primarySource: WeatherSourceId | null;
  sourceLabel: string;
  fetchedAtIso: string;
  fetchedAtWib: string;
  current: WeatherObservation | null;
  hourly24h: WeatherForecastHourly[];
  daily7d: WeatherForecastDaily[];
  rawMetar: string | null;
  rawTaf: string | null;
  sources: WeatherSourceStatusInfo[];
  errorMessage?: string | null;
}

export interface WeatherAlertThresholdConfig {
  id: string; // 'wiii_cgk_default'
  windSpeedWarningKt: number;
  windSpeedAlertKt: number;
  windGustWarningKt: number;
  windGustAlertKt: number;
  rainfallWarningMm: number;
  rainfallAlertMm: number;
  visibilityWarningM: number; // Alert if visibility <= this threshold
  visibilityAlertM: number;
  tempHighWarningC: number;
  tempHighAlertC: number;
  humidityHighWarningPct: number;
  thunderstormAlert: boolean;
  isValidated: boolean; // Must be explicitly validated & saved by Admin
  validatedByAdmin: string;
  validatedAt: string;
  sopReference: string;
  notes: string;
  updatedAt: string;
}

export interface WeatherAlertEvaluation {
  level: WeatherAlertLevel;
  title: string;
  summary: string;
  triggeredFactors: Array<{
    parameter: string;
    observedValue: string;
    thresholdValue: string;
    severity: 'WARNING' | 'ALERT';
    wildlifeImplication: string;
  }>;
  recommendedActions: string[];
  isThresholdValidated: boolean;
  validatedByAdmin?: string;
  sopReference?: string;
}

/* =========================================================================
 * SIX OPERATIONAL ZONES (ZONA 1 – ZONA 6) SPATIAL CLASSIFICATION TYPES
 * Pembagian wilayah operasional internal WHU CGK (BUKAN tingkat risiko).
 * ========================================================================= */

export type OperationalZoneId =
  | 'ZONA_1'
  | 'ZONA_2'
  | 'ZONA_3'
  | 'ZONA_4'
  | 'ZONA_5'
  | 'ZONA_6'
  | 'UNASSIGNED';

export type OperationalZoneCategory =
  | 'Runway Corridor'
  | 'Cross Taxiway Corridor'
  | 'West Side Support Facilities'
  | 'Central Terminal & Apron'
  | 'Unassigned';

export interface OperationalSubarea {
  subarea_id: string; // e.g. 'Z1-01'
  subarea_name: string;
  zone_id: Exclude<OperationalZoneId, 'UNASSIGNED'>;
  operational_category: OperationalZoneCategory;
  keywords: string[];
}

export interface OperationalZonePolygon {
  id: string; // e.g. 'opzone-zona-1'
  zone_id: Exclude<OperationalZoneId, 'UNASSIGNED'>;
  zone_name: string;
  operational_category: OperationalZoneCategory;
  geometry: KkopGeoJsonGeometry; // WGS84 GeoJSON ([lng, lat])
  sumber_dokumen: KkopDocumentSource;
  versi: string;
  aktif: boolean;
  keterangan?: string;
  updated_at?: string;
  updated_by?: string;
}

export interface OperationalZoneVersionRecord {
  id: string;
  versi_baru: string;
  versi_lama?: string | null;
  diubah_oleh: string;
  diubah_pada: string;
  sumber_dokumen: KkopDocumentSource;
  jumlah_zona: number;
  catatan?: string;
  action: 'UPLOAD' | 'REPLACE' | 'TOGGLE_ACTIVE';
}

export interface ZoneAssignmentResult {
  zone_id: OperationalZoneId;
  zone_name: string;
  subarea_id?: string;
  subarea_name?: string;
  operational_category: OperationalZoneCategory;
  assigned_by: 'gps_polygon' | 'explicit_zone_id' | 'subarea' | 'legacy_keyword' | 'unassigned';
  matchedZonesCount?: number;
}

export interface AerodromeManualFeature {
  id: string;
  gridCode: 'A' | 'B' | 'C' | string;
  label: string;
  facilityType: 'Runway' | 'Taxiway' | 'Apron' | 'Support Facility';
  zone_id: Exclude<OperationalZoneId, 'UNASSIGNED'>;
  latitude: number;
  longitude: number;
  description: string;
}

export * from './types/officialReports';

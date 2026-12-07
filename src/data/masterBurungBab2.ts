export interface MasterBurungBab2Item {
  kode: string; // e.g. 'BRG-001'
  no_bab2: number;
  nama_latin: string;
  nama_lokal: string;
  likelihood: string;
  level_kemungkinan: string;
  konsekuensi: string;
  level_dampak: number;
  skor_risiko: number;
  kategori_risiko: string; // e.g. 'High', 'Moderate to High', 'Moderate', 'Low to Moderate', 'Low'
  ejaan_perlu_verifikasi: string;
  aktif: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface CustomSpeciesReviewItem {
  id: string;
  namaInput: string;
  namaNormalized: string;
  reportId: string;
  documentNumber: string;
  reportType: 'WOR' | 'WSR' | 'WHR';
  pelaporNama: string;
  pelaporNip: string;
  pleton: string;
  statusReview: 'Menunggu review admin' | 'Disetujui' | 'Ditolak';
  catatanAdmin?: string;
  createdAtIso: string;
  reviewedAtIso?: string;
  reviewedBy?: string;
}

export interface OfficialReportSettings {
  id: string; // 'default'
  weatherExpiryMinutes: number; // default 60
  worPeriodicIntervalMinutes: number; // default 30
  updatedAtIso: string;
  updatedBy: string;
}

export const DEFAULT_OFFICIAL_REPORT_SETTINGS: OfficialReportSettings = {
  id: 'default',
  weatherExpiryMinutes: 60,
  worPeriodicIntervalMinutes: 30,
  updatedAtIso: '',
  updatedBy: 'Sistem Default',
};

/**
 * Exact 60 species from official WHMP CGK BAB 2 (master_burung_bab2_81bfebc7.json).
 * Never auto-modified by field officers.
 */
export const MASTER_BURUNG_BAB2_SEED: MasterBurungBab2Item[] = [
  { kode: 'BRG-001', no_bab2: 1, nama_latin: 'Ardeola speciosa', nama_lokal: 'blekok sawah', likelihood: 'Sangat Besar', level_kemungkinan: 'E', konsekuensi: 'Berat', level_dampak: 4, skor_risiko: 22, kategori_risiko: 'High', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-002', no_bab2: 2, nama_latin: 'Ardea cinerea', nama_lokal: 'cangak abu', likelihood: 'Sangat Besar', level_kemungkinan: 'E', konsekuensi: 'Berat', level_dampak: 4, skor_risiko: 22, kategori_risiko: 'High', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-003', no_bab2: 3, nama_latin: 'Ardea purpurea', nama_lokal: 'cangak merah', likelihood: 'Sangat Besar', level_kemungkinan: 'E', konsekuensi: 'Berat', level_dampak: 4, skor_risiko: 22, kategori_risiko: 'High', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-004', no_bab2: 4, nama_latin: 'Egretta garzetta', nama_lokal: 'kuntul kecil', likelihood: 'Sangat Besar', level_kemungkinan: 'E', konsekuensi: 'Sangat Berat', level_dampak: 5, skor_risiko: 25, kategori_risiko: 'High', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-005', no_bab2: 5, nama_latin: 'Bubulcus ibis', nama_lokal: 'kuntul kerbau', likelihood: 'Sangat Besar', level_kemungkinan: 'E', konsekuensi: 'Sangat Berat', level_dampak: 5, skor_risiko: 25, kategori_risiko: 'High', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-006', no_bab2: 6, nama_latin: 'Anhinga melanogaster', nama_lokal: 'pecuk ular asia', likelihood: 'Besar', level_kemungkinan: 'D', konsekuensi: 'Berat', level_dampak: 4, skor_risiko: 19, kategori_risiko: 'Moderate to High', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-007', no_bab2: 7, nama_latin: 'Collocalia linchi', nama_lokal: 'walet linchi', likelihood: 'Besar', level_kemungkinan: 'D', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 9, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-008', no_bab2: 8, nama_latin: 'Anthus rufulus', nama_lokal: 'Apung sawah', likelihood: 'Sedang', level_kemungkinan: 'C', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 3, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-009', no_bab2: 9, nama_latin: 'Passer montanus', nama_lokal: 'Burung-gereja erasia', likelihood: 'Sedang', level_kemungkinan: 'C', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 8, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-010', no_bab2: 10, nama_latin: 'Caprimulgus affinis', nama_lokal: 'Cabak kota', likelihood: 'Sedang', level_kemungkinan: 'C', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 8, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-011', no_bab2: 11, nama_latin: 'Amaurornis phoenicurus', nama_lokal: 'kareo padi', likelihood: 'Sedang', level_kemungkinan: 'C', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 13, kategori_risiko: 'Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-012', no_bab2: 12, nama_latin: 'Prinia inornate', nama_lokal: 'perenjak padi', likelihood: 'Sedang', level_kemungkinan: 'C', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 3, kategori_risiko: 'Low', ejaan_perlu_verifikasi: 'Prinia inornata', aktif: true },
  { kode: 'BRG-013', no_bab2: 13, nama_latin: 'Spilopelia chinensis', nama_lokal: 'tekukur biasa', likelihood: 'Sedang', level_kemungkinan: 'C', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 13, kategori_risiko: 'Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-014', no_bab2: 14, nama_latin: 'Tringa glareola', nama_lokal: 'trinil semak', likelihood: 'Sedang', level_kemungkinan: 'C', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 8, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-015', no_bab2: 15, nama_latin: 'Ixobrychus cinnamomeus', nama_lokal: 'bambangan merah', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 11, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-016', no_bab2: 16, nama_latin: 'Gallinago megala', nama_lokal: 'berkik rawa', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 6, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-017', no_bab2: 17, nama_latin: 'Lonchura leucogastroides', nama_lokal: 'Bondol Jawa', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 11, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-018', no_bab2: 18, nama_latin: 'Lonchura punctulata', nama_lokal: 'bondol peking', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 11, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-019', no_bab2: 19, nama_latin: 'Mirofra javanica', nama_lokal: 'branjangan jawa', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 2, kategori_risiko: 'Low', ejaan_perlu_verifikasi: 'Mirafra javanica', aktif: true },
  { kode: 'BRG-020', no_bab2: 20, nama_latin: 'Pycnonotus aurigaster', nama_lokal: 'cucak kutilang', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 2, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-021', no_bab2: 21, nama_latin: 'Haliaeetus leucogaster', nama_lokal: 'elang laut perut putih', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Berat', level_dampak: 4, skor_risiko: 16, kategori_risiko: 'Moderate to High', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-022', no_bab2: 22, nama_latin: 'Corvus enca', nama_lokal: 'gagak hutan', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 11, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-023', no_bab2: 23, nama_latin: 'Corvus macrorhynchos', nama_lokal: 'gagak kampung', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 11, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-024', no_bab2: 24, nama_latin: 'Turnix suscicator', nama_lokal: 'gemak loreng', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 6, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-025', no_bab2: 25, nama_latin: 'Nycticorax nycticorax', nama_lokal: 'Kowak-malam abu', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Berat', level_dampak: 4, skor_risiko: 16, kategori_risiko: 'Moderate to High', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-026', no_bab2: 26, nama_latin: 'Lewinia striata', nama_lokal: 'mandar padi sintar', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 11, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-027', no_bab2: 27, nama_latin: 'Columba livia', nama_lokal: 'Merpati Batu', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Berat', level_dampak: 4, skor_risiko: 16, kategori_risiko: 'Moderate to High', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-028', no_bab2: 28, nama_latin: 'Geopelia striata', nama_lokal: 'perkutut jawa', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 11, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-029', no_bab2: 29, nama_latin: 'Gerygone sulphurea', nama_lokal: 'Remetuk laut', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 6, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-030', no_bab2: 30, nama_latin: 'Dicrurus macrocercus', nama_lokal: 'srigunting hitam', likelihood: 'Kecil', level_kemungkinan: 'B', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 2, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-031', no_bab2: 31, nama_latin: 'Falco peregrinus', nama_lokal: 'Alap-alap kawah', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Berat', level_dampak: 4, skor_risiko: 15, kategori_risiko: 'Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-032', no_bab2: 32, nama_latin: 'Falco moluccensis', nama_lokal: 'alap-alap sapi', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 10, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-033', no_bab2: 33, nama_latin: 'Mycteria cinerea', nama_lokal: 'Bangau bluwok', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Berat', level_dampak: 4, skor_risiko: 15, kategori_risiko: 'Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-034', no_bab2: 34, nama_latin: 'Lanius schach', nama_lokal: 'bentet kelabu', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 5, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-035', no_bab2: 35, nama_latin: 'Centropus bengalensis', nama_lokal: 'bubut alang-alang', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 5, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-036', no_bab2: 36, nama_latin: 'Centropus nigroforus', nama_lokal: 'Bubut jawa', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 10, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-037', no_bab2: 37, nama_latin: 'Clamator coromandus', nama_lokal: 'bubut pacar jambul', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 10, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-038', no_bab2: 38, nama_latin: 'Dicaeum trochileum', nama_lokal: 'cabai jawa', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 1, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-039', no_bab2: 39, nama_latin: 'Halcyon smyrnensis', nama_lokal: 'Cekakak Belukar', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 5, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-040', no_bab2: 40, nama_latin: 'Halcyon cyanoventris', nama_lokal: 'Cekakak jawa', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 5, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-041', no_bab2: 41, nama_latin: 'Anarhyncus javanicus', nama_lokal: 'Cerek jawa', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 5, kategori_risiko: 'Low', ejaan_perlu_verifikasi: 'Anarhynchus javanicus', aktif: true },
  { kode: 'BRG-042', no_bab2: 42, nama_latin: 'Charadrius dubius', nama_lokal: 'Cerek kalung-kecil', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 5, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-043', no_bab2: 43, nama_latin: 'Cisticola exilis', nama_lokal: 'cici merah', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 1, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-044', no_bab2: 44, nama_latin: 'Cisticola juncidis', nama_lokal: 'cici padi', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 1, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-045', no_bab2: 45, nama_latin: 'Orthotomus sepium', nama_lokal: 'cinenen jawa', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 1, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-046', no_bab2: 46, nama_latin: 'Aegithina tiphia', nama_lokal: 'Cipoh Kacat', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 1, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-047', no_bab2: 47, nama_latin: 'Apus nipalensis', nama_lokal: 'kapinis rumah', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 10, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-048', no_bab2: 48, nama_latin: 'Artamus leucorhyncus', nama_lokal: 'kekep babi', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 5, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-049', no_bab2: 49, nama_latin: 'Acridotheres javanicus', nama_lokal: 'Kerak kerbau', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 10, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-050', no_bab2: 50, nama_latin: 'Butorides striatus', nama_lokal: 'Kokokan laut', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 10, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-051', no_bab2: 51, nama_latin: 'Ardea intermedia', nama_lokal: 'Kuntul perak', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Berat', level_dampak: 4, skor_risiko: 15, kategori_risiko: 'Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-052', no_bab2: 52, nama_latin: 'Hirundo rustica', nama_lokal: 'layang-layang asia', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 10, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-053', no_bab2: 53, nama_latin: 'Hirundo javanica', nama_lokal: 'layang-layang batu', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 5, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-054', no_bab2: 54, nama_latin: 'Pycnonotus goiavier', nama_lokal: 'merbah cerukcuk', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Ringan', level_dampak: 2, skor_risiko: 5, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-055', no_bab2: 55, nama_latin: 'Trerons vernans', nama_lokal: 'punai gading', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 10, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: 'Treron vernans', aktif: true },
  { kode: 'BRG-056', no_bab2: 56, nama_latin: 'Alcedo coerulescens', nama_lokal: 'Raja udang biru', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 1, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-057', no_bab2: 57, nama_latin: 'Alcedo meninting', nama_lokal: 'Raja-udang meninting', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 1, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-058', no_bab2: 58, nama_latin: 'Pernis ptilorhyncus', nama_lokal: 'Sikep madu-asia', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sedang', level_dampak: 3, skor_risiko: 10, kategori_risiko: 'Low to Moderate', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-059', no_bab2: 59, nama_latin: 'Actitis hypoleucos', nama_lokal: 'trinil Pantai', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 1, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
  { kode: 'BRG-060', no_bab2: 60, nama_latin: 'Cacomantis merulinus', nama_lokal: 'wiwik kelabu', likelihood: 'Sangat Kecil', level_kemungkinan: 'A', konsekuensi: 'Sangat Ringan', level_dampak: 1, skor_risiko: 1, kategori_risiko: 'Low', ejaan_perlu_verifikasi: '', aktif: true },
];

export function formatMasterSpeciesLabel(item: Pick<MasterBurungBab2Item, 'nama_lokal' | 'nama_latin'>): string {
  return `${item.nama_lokal} (${item.nama_latin})`;
}

export function sortMasterSpeciesAlphabetical<T extends Pick<MasterBurungBab2Item, 'nama_lokal'>>(
  list: T[]
): T[] {
  return [...list].sort((a, b) =>
    (a.nama_lokal || '').localeCompare(b.nama_lokal || '', 'id', { sensitivity: 'base' })
  );
}

export function findMasterSpeciesMatch(
  list: MasterBurungBab2Item[],
  queryOrKode?: string | null,
  speciesName?: string | null
): MasterBurungBab2Item | undefined {
  if (queryOrKode) {
    const byKode = list.find((m) => m.kode.toUpperCase() === queryOrKode.trim().toUpperCase());
    if (byKode) return byKode;
  }
  if (!speciesName) return undefined;
  const norm = speciesName.trim().toLowerCase();
  if (!norm) return undefined;
  return list.find((m) => {
    const full = formatMasterSpeciesLabel(m).toLowerCase();
    return (
      full === norm ||
      m.nama_lokal.toLowerCase() === norm ||
      m.nama_latin.toLowerCase() === norm ||
      norm.startsWith(`${m.nama_lokal.toLowerCase()} (`)
    );
  });
}

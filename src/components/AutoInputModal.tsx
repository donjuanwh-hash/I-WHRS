import React, { useState } from 'react';
import {
  Sparkles,
  X,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Copy,
  ArrowRight,
  Database,
  Upload,
  Info,
  ShieldAlert,
  Users,
  Feather,
  Route,
  ChevronRight,
  SlidersHorizontal,
  Bot,
  Zap,
  Loader2,
  TrendingUp,
  Clock,
  Calendar,
  Sun,
  Moon,
  Lock,
  AlertTriangle,
} from 'lucide-react';
import {
  AppState,
  IntegratedReportResult,
  IntegratedTimeStructure,
  PatrolSessionTimes,
} from '../types';
import {
  parseFieldText,
  parseMultiLineLog,
  parseIntegratedDailyReport,
  detectIntegratedShiftAndTimes,
  validatePatrolTimes,
  syncIntegratedResultWithTimeStructure,
  ParsedResult,
} from '../utils/smartParser';
import { parseExcelFile } from '../utils/excelHandler';
import { getAuthFetchHeaders } from '../firebase/config';

interface AutoInputModalProps {
  isOpen: boolean;
  onClose: () => void;
  appState: AppState;
  onSaveParsedRecords: (targetModule: string, data: any) => void;
  onSaveIntegratedReport?: (result: IntegratedReportResult) => void;
  onBatchImportExcel: (imported: {
    harian: any[];
    pelumpuhan: any[];
    strike: any[];
    occurrence: any[];
    habitat: any[];
  }) => void;
  onResetSampleData: () => void;
  onOpenTrendAnalysis?: () => void;
}

export interface ExtractedTindakanSubPoints {
  nonLethalPoints: string[];
  selectiveLethalPoints: string[];
  selectiveLethalItems: { jenis_satwa: string; jumlah: number; metode: string; keterangan: string }[];
  formattedTindakLanjut: string;
}

export function extractTindakanPengendalianDetails(text: string): ExtractedTindakanSubPoints | null {
  const tindakanSectionMatch = text.match(
    /(?:(?:V\.?\s*)?TINDAKAN\s+PENGENDALIAN|PENGENDALIAN\s+SATWA)[:\-]?\s*([\s\S]+?)(?=(?:\b(?:VI\.|\bKESIMPULAN\b|\bPENUTUP\b|\bLAMPIRAN\b)\b|$))/i
  );
  if (!tindakanSectionMatch) return null;

  const rawSection = tindakanSectionMatch[1].trim();

  // 1. Sub-poin 5.1 Non-Lethal Control
  const nonLethalMatch = rawSection.match(
    /(?:(?:5\.1\s*)?Non-Lethal\s+Control|Tindakan\s+Non-Lethal)[:\-]?\s*([\s\S]+?)(?=(?:\b(?:5\.2\s*|Selective\s+Lethal|VI\.|\bKESIMPULAN\b|\bPENUTUP\b)|$))/i
  );
  const nonLethalText = nonLethalMatch ? nonLethalMatch[1].trim() : '';
  const nonLethalPoints: string[] = [];
  if (nonLethalText) {
    const lines = nonLethalText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const l of lines) {
      const clean = l.replace(/^[•\*\-\s\d\.\)]+/, '').trim();
      if (clean.length > 3) {
        nonLethalPoints.push(clean);
      }
    }
  }

  // 2. Sub-poin 5.2 Selective Lethal Control
  const selectiveMatch = rawSection.match(
    /(?:(?:5\.2\s*)?Selective\s+Lethal\s+Control|Tindakan\s+Selective\s+Lethal)[:\-]?\s*([\s\S]+?)(?=(?:\b(?:VI\.|\bKESIMPULAN\b|\bPENUTUP\b|\bLAMPIRAN\b)|$))/i
  );
  const selectiveText = selectiveMatch ? selectiveMatch[1].trim() : '';
  const selectiveLethalPoints: string[] = [];
  const selectiveLethalItems: { jenis_satwa: string; jumlah: number; metode: string; keterangan: string }[] = [];

  if (selectiveText) {
    const lines = selectiveText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const l of lines) {
      if (/total\s+selective/i.test(l)) continue;
      const clean = l.replace(/^[•\*\-\s\d\.\)]+/, '').trim();
      const m = clean.match(/^([A-Za-z\s\(\)\/\-]+?)\s*[:\-]\s*(\d+)\s*(?:ekor)?/i);
      if (m) {
        const rawName = m[1].trim();
        const count = parseInt(m[2], 10);
        if (!isNaN(count) && count > 0) {
          const lower = rawName.toLowerCase();
          let method = 'Selective Lethal - Air Rifle';
          let official = rawName.toUpperCase();
          if (lower.includes('ular')) {
            method = 'Snake Hook & Karung Rescue';
            official = 'ULAR';
          } else if (lower.includes('biawak')) {
            method = 'Snare Pole & Karung Rescue';
            official = 'BIAWAK';
          } else if (lower.includes('kuntul')) {
            official = 'KUNTUL';
          } else if (lower.includes('cangak merah')) {
            official = 'CANGAK MERAH';
          } else if (lower.includes('cangak abu')) {
            official = 'CANGAK ABU';
          }

          selectiveLethalItems.push({
            jenis_satwa: official,
            jumlah: count,
            metode: method,
            keterangan: 'Tindakan 5.2 Selective Lethal Control: Satwa liar diamankan dari area runway / perimeter',
          });
          selectiveLethalPoints.push(`${official} : ${count} ekor (${method})`);
        }
      } else if (clean.length > 10 && !/selective lethal/i.test(clean)) {
        selectiveLethalPoints.push(clean);
      }
    }
  }

  // Format terstruktur rapi untuk tindak_lanjut
  const formattedLines: string[] = [];
  formattedLines.push('V. TINDAKAN PENGENDALIAN:');
  if (nonLethalPoints.length > 0) {
    formattedLines.push('5.1 Non-Lethal Control:');
    nonLethalPoints.forEach((p) => formattedLines.push(`• ${p}`));
  } else if (nonLethalText) {
    formattedLines.push(`5.1 Non-Lethal Control:\n${nonLethalText}`);
  }

  if (selectiveLethalPoints.length > 0 || selectiveLethalItems.length > 0) {
    formattedLines.push('\n5.2 Selective Lethal Control:');
    const desc = selectiveLethalPoints.find((p) => p.toLowerCase().includes('tindakan selektif'));
    if (desc) {
      formattedLines.push(desc);
    } else {
      formattedLines.push('Dilakukan tindakan selektif terhadap satwa yang berpotensi tinggi membahayakan penerbangan dan tidak merespons pengusiran:');
    }
    if (selectiveLethalItems.length > 0) {
      selectiveLethalItems.forEach((it) => {
        formattedLines.push(`• ${it.jenis_satwa} : ${it.jumlah} ekor (${it.metode})`);
      });
      const total = selectiveLethalItems.reduce((acc, it) => acc + it.jumlah, 0);
      formattedLines.push(`* Total Selective Lethal : ${total} ekor`);
    } else if (selectiveText) {
      formattedLines.push(selectiveText);
    }
  }

  return {
    nonLethalPoints,
    selectiveLethalPoints,
    selectiveLethalItems,
    formattedTindakLanjut: formattedLines.join('\n'),
  };
}

export function applyDailyInspectionRules(
  result: IntegratedReportResult,
  text: string
): IntegratedReportResult {
  const clean = text.toLowerCase();
  const isInspectionReport =
    clean.includes('inspeksi') ||
    clean.includes('laporan kegiatan') ||
    clean.includes('rute patroli') ||
    clean.includes('temuan satwa') ||
    clean.includes('tindakan pengendalian') ||
    clean.includes('total populasi teramati');

  const totalPopulasi = result.populasiBurung?.totalEkor || 0;
  const isHighRisk = isInspectionReport || totalPopulasi >= 25 || clean.includes('extreme');

  // 1. Ekstraksi Tindakan Pengendalian (5.1 & 5.2 sub-poin)
  const tindakanDetails = extractTindakanPengendalianDetails(text);

  const updated: IntegratedReportResult = {
    ...result,
    officersAndPleton: { ...result.officersAndPleton },
    kegiatanHarian: result.kegiatanHarian ? { ...result.kegiatanHarian } : null,
    kegiatanPelumpuhan: Array.isArray(result.kegiatanPelumpuhan)
      ? result.kegiatanPelumpuhan.map((p) => ({
          ...p,
          item_satwa: p.item_satwa ? [...p.item_satwa] : [],
        }))
      : [],
    populasiBurung: result.populasiBurung ? { ...result.populasiBurung } : null,
    summary: { ...result.summary, notes: [...(result.summary?.notes || [])] },
  };

  // 2. Map Tindakan Pengendalian sub-points ke Kegiatan Harian
  if (updated.kegiatanHarian && tindakanDetails?.formattedTindakLanjut) {
    updated.kegiatanHarian.tindak_lanjut = tindakanDetails.formattedTindakLanjut;
  }

  // 3. Dynamic Risk Level setting: Initial = Extreme (16), Final = Medium (6)
  if (isHighRisk) {
    if (updated.kegiatanHarian) {
      updated.kegiatanHarian.risiko_awal_p = 4;
      updated.kegiatanHarian.risiko_awal_s = 4;
      updated.kegiatanHarian.risiko_awal = '16 - Extreme';
      updated.kegiatanHarian.kriteria = 'Unsafe';
      updated.kegiatanHarian.risiko_akhir_p = 2;
      updated.kegiatanHarian.risiko_akhir_s = 3;
      updated.kegiatanHarian.risiko_akhir = '6 - Medium';
      updated.kegiatanHarian.status = 'Closed';
    }

    if (updated.kegiatanPelumpuhan.length > 0) {
      updated.kegiatanPelumpuhan.forEach((p) => {
        p.risiko_awal_p = 4;
        p.risiko_awal_s = 4;
        p.risiko_awal = '16 - Extreme';
        p.kriteria = 'Safe Condition';
        p.risiko_akhir_p = 2;
        p.risiko_akhir_s = 3;
        p.risiko_akhir = '6 - Medium';
        p.status = 'Closed';
      });
    }

    if (!updated.summary.notes.some((n) => n.includes('Extreme'))) {
      updated.summary.notes.push('Tingkat risiko dinamis terpasang: Risiko Awal Extreme (16) → Risiko Akhir Medium (6).');
    }
  }

  // 4. Map sub-poin 5.2 Selective Lethal Control ke Kegiatan Pelumpuhan
  if (tindakanDetails && tindakanDetails.selectiveLethalItems.length > 0) {
    const existingCount = updated.kegiatanPelumpuhan.reduce((sum, p) => sum + p.jumlah, 0);
    const extractedTotal = tindakanDetails.selectiveLethalItems.reduce((sum, it) => sum + it.jumlah, 0);

    if (updated.kegiatanPelumpuhan.length === 0 || existingCount < extractedTotal) {
      const satwaSummary = tindakanDetails.selectiveLethalItems
        .map((it) => `${it.jumlah} ${it.jenis_satwa}`)
        .join(', ');

      const formattedPic =
        updated.officersAndPleton?.formattedString ||
        updated.kegiatanHarian?.pic ||
        'Petugas Lapangan';
      const pletonStr =
        updated.officersAndPleton?.pleton ||
        updated.kegiatanHarian?.pleton ||
        'Pleton Delta';

      updated.kegiatanPelumpuhan = [
        {
          id: `pelumpuhan-${Date.now()}`,
          tanggal: updated.kegiatanHarian?.tanggal || new Date().toISOString().slice(0, 10),
          waktu: updated.kegiatanHarian?.waktu || '17:55',
          shift: updated.kegiatanHarian?.shift || 'Dinas Pagi',
          jenis_patroli: updated.kegiatanHarian?.jenis_patroli || 'Patroli Akhir',
          lokasi: updated.kegiatanHarian?.zona || 'Area Perimeter Runway & Airside',
          jenis_satwa: satwaSummary,
          jumlah: extractedTotal,
          item_satwa: tindakanDetails.selectiveLethalItems,
          risiko_awal_p: 4,
          risiko_awal_s: 4,
          risiko_awal: '16 - Extreme',
          tindak_lanjut: `5.2 Selective Lethal Control: Dilakukan tindakan selektif terhadap satwa yang berpotensi tinggi membahayakan penerbangan dan tidak merespons pengusiran (${satwaSummary}). Satwa diamankan/dievakuasi.`,
          kriteria: 'Safe Condition',
          risiko_akhir_p: 2,
          risiko_akhir_s: 3,
          risiko_akhir: '6 - Medium',
          status: 'Closed',
          petugas: formattedPic,
          pleton: pletonStr,
        },
      ];
      updated.summary.hasPelumpuhan = true;
    } else {
      updated.kegiatanPelumpuhan.forEach((p) => {
        if (!p.item_satwa || p.item_satwa.length === 0) {
          p.item_satwa = tindakanDetails.selectiveLethalItems;
        }
        if (isHighRisk) {
          p.risiko_awal = '16 - Extreme';
          p.risiko_akhir = '6 - Medium';
        }
      });
    }

    if (!updated.summary.notes.some((n) => n.includes('Selective Lethal'))) {
      updated.summary.notes.push(
        `Tindakan 5.2 Selective Lethal dipetakan: ${tindakanDetails.selectiveLethalItems.length} ragam spesies (${extractedTotal} ekor) diamankan.`
      );
    }
  }

  return updated;
}

const INTEGRATED_TEMPLATES = [
  {
    title: 'Laporan Kegiatan Inspeksi Unit Wildlife Hazard (Pleton Delta - 15 September 2026)',
    desc: 'Laporan dinas pagi rute waypoint sisi udara (Zona 1 s.d 6), temuan 181 satwa liar, risiko dinamis (Extreme → Medium), dan tindakan 5.1 & 5.2',
    text: `*LAPORAN KEGIATAN INSPEKSI UNIT WILDLIFE HAZARD*

Assalamu’alaikum wr. wb.

Semangat Sore.

I. DATA KEGIATAN
Hari/Tanggal : Selasa, 15 September 2026
Pleton : Delta
Dinas : Pagi
Waktu Patroli : 16.10 – 17.55 WIB
Durasi : 1 jam 45 menit
Cuaca : Cerah, 31°C

II. RUTE PATROLI
MFS – WC2 – NP1 – Apron J – IR 07L – IR M8 – IR Utara – CL R/W 24 – M1 – Stilling Basin – Gardu T11 – IR 25R – IR EC2 – EC2 – EC1 – S1 – IR Selatan – IR 07R – S9 – SP1 – WC2 – MFS.

III. TEMUAN SATWA LIAR
• Blekok Sawah : 55 ekor
• Kuntul : 62 ekor
• Walet Linci : 50 ekor
• Biawak : 1 ekor
• Cangak Merah : 9 ekor
• Cangak Abu : 1 ekor
• Pecuk Ular Asia : 2 ekor
• Ular : 1 ekor
* Total Populasi Teramati : 181 ekor

IV. MONITORING HABITAT DAN VEGETASI
* Monitoring kondisi vegetasi, drainase, dan area yang berpotensi menjadi habitat maupun sumber pakan satwa liar.
* Pemantauan difokuskan pada area yang berpotensi menjadi feeding ground burung air.

V. TINDAKAN PENGENDALIAN
5.1 Non-Lethal Control
* Patroli mobile dan pemantauan berkala menggunakan kendaraan patroli di sepanjang perimeter dan runway.
* Pengusiran satwa menggunakan sirene, klakson, serta tembakan pyrotechnic (bird banger) untuk menjauhkan burung dari runway strip dan obstacle limitation surface (OLS).
* Pembersihan sisa makanan dan bangkai satwa guna memutus rantai pakan burung pemangsa / pemakan bangkai.

5.2 Selective Lethal Control
Dilakukan tindakan selektif terhadap satwa yang berpotensi tinggi membahayakan penerbangan dan tidak merespons pengusiran:
• Kuntul : 1 ekor
• Cangak Merah : 1 ekor
• Ular : 1 ekor
* Total Selective Lethal : 3 ekor`,
  },
  {
    title: 'Laporan Lengkap Pleton Alpha (Dinas Pagi - 2 Sesi: 08:15 & 17:30)',
    desc: 'Laporan shift pagi dengan 2 sesi patroli lengkap (Patroli Awal 08:15–09:30 & Patroli Akhir 17:30–18:45), pelumpuhan, dan populasi',
    text: `LAPORAN HARIAN WILDLIFE MANAGEMENT
Hari/Tanggal: 2026-09-08
Pleton: Alpha (Bambang Sutedjo, Andi Pratama, Dwi Santoso)
Dinas: Pagi
Patroli Awal Dinas: 08:15 – 09:30 WIB
Patroli Akhir Dinas: 17:30 – 18:45 WIB
Zona: Runway 07L / 25R (North)

1. KEGIATAN HARIAN:
Patroli rutin menyisir shoulder grass dan strip Runway 07L / 25R. Terpantau gerombolan burung di dekat Taxiway Echo. Dilakukan tindakan dispersal aktif penembakan bird banger pyrotechnic dan sirine armada patroli. Kawanan burung berhasil dihalau menjauhi runway. Kondisi aman terkendali.

2. KEGIATAN PELUMPUHAN / SELECTIVE LETHAL:
- 2 ekor Biawak di perimeter drainage canal Runway 07L (Snare Pole & Karung Rescue)
- 1 ekor Ular Kobra di dekat Box Culvert Perimeter (Snake Hook & Karung Rescue)
Semua satwa berhasil dilumpuhkan / diamankan dan diserahterimakan ke penampungan BKSDA.

3. POPULASI BURUNG & SATWA TERAMATI (PEAK COUNT):
- Kuntul: 18 ekor
- Blekok Sawah: 12 ekor
- Cangak Abu: 4 ekor
- Gereja Eurasia: 25 ekor`,
  },
  {
    title: 'Laporan Dinas Malam Pleton Bravo Lintas Tengah Malam (16 s.d. 17 Sept 2026)',
    desc: 'Dinas malam melewati tengah malam: Patroli Awal 20:15 WIB (Hari-H) & Patroli Akhir 05:20 WIB (Hari-H+1). Tanggal dikunci ke 16 Sept 2026.',
    text: `LAPORAN OPERASIONAL WILDLIFE UNIT
Hari/Tanggal: 16 s.d. 17 September 2026
Pleton: Bravo (Slamet Riyadi, Dani Hermawan)
Dinas: Malam
Patroli Awal Dinas: 20:15 – 21:30 WIB
Patroli Akhir Dinas: 05:20 – 06:40 WIB
Zona: Runway 07R / 25L (South)

1. KEGIATAN HARIAN:
Sweeping lampu sorot perimeter dan runway safety area. Monitoring titik genangan saluran air pada sesi patroli awal (20:15 WIB) dan sweeping subuh (05:20 WIB). Dilakukan pengusiran kawanan kelelawar dan burung malam dengan sirine armada. Area runway steril untuk operasional penerbangan subuh.

2. KEGIATAN PELUMPUHAN / SELECTIVE LETHAL:
Tindakan selective lethal dan pelumpuhan satwa liar berbahaya:
- 1 ekor Ular Kobra di dekat Box Culvert Perimeter Selatan (Snake Hook)
- 2 ekor Kucing Liar di Apron Terminal 3 (Kandang Perangkap Box Trap)
- 1 ekor Burung Kuntul di shoulder Runway 25L (Selective Lethal - Air Rifle)
Semua satwa berhasil dilumpuhkan dan dievakuasi keluar perimeter bandara.

3. POPULASI SATWA TERAMATI:
- Kelelawar: 14 ekor
- Kowak Abu: 5 ekor
- Burung Hantu (Tyto Alba): 2 ekor
- Tikus Got: 4 ekor`,
  },
  {
    title: 'Uji Coba: Laporan Lapangan Ambigu (Wajib Pilih Jenis Dinas Manual)',
    desc: 'Laporan tanpa kata kunci dinas dan tanpa jam pasti, menguji dropdown pilihan jenis dinas wajib user',
    text: `LAPORAN LAPANGAN WILDLIFE HAZARD
Tanggal: 2026-09-18
Pleton: Charlie (Hendra Gunawan, Eko Prasetyo)
Zona: Runway 06 / 24 Runway 3
Kegiatan: Patroli pengawasan runway strip dan pengusiran 20 ekor Kuntul dengan sirine armada.
Pelumpuhan: Berhasil mengamankan 1 ekor biawak di kanal perimeter barat. Kondisi kondusif.`,
  },
];

const SINGLE_EXAMPLES = [
  {
    title: 'Harian: Dinas Pagi (Patroli Awal - 06:30)',
    text: 'Patroli Awal Dinas Pagi jam 06:30 tanggal 2026-09-11 zona Runway 07L / 25R (North). Ditemukan kawanan Burung Kuntul (±16 ekor) bertengger di grass strip dekat Taxiway NC 4 pasca hujan subuh. Dilakukan aktivasi sirine kendaraan patroli armada 01 dan penembakan bird banger pyrotechnic 2 kali. Kawanan burung terbang menjauhi runway menuju kolam retensi luar perimeter. Kondisi safe, status closed. PIC: [Pleton Alpha] Bambang Sutedjo / Dani R.',
  },
  {
    title: 'Harian: Dinas Pagi (Patroli Akhir - 13:30)',
    text: 'Patroli Akhir Dinas Pagi jam 13:30 tanggal 2026-09-11 zona Runway 07L / 25R (North). Inspeksi penutup dinas pagi menyisir area runway shoulder, saluran drainase terbuka, dan perimeter fence menjelang serah terima dinas ke shift malam. Terdeteksi 2 ekor Biawak ukuran sedang berjemur di tanggul saluran terbuka dekat Runway 25R. Dilakukan pengusiran fisik dengan tongkat jerat dan pengecekan jeruji culvert. Memastikan seluruh runway strip steril sebelum handover. Kondisi safe, status closed. PIC: [Pleton Alpha] Bambang Sutedjo / Dani R.',
  },
  {
    title: 'Patroli Harian (Kuntul di Runway 25L)',
    text: 'Patroli Awal Dinas Pagi jam 08:15 tanggal 2026-09-08 zona Runway 25L. Ditemukan 15 ekor Burung Kuntul berkerumun di shoulder strip dekat Taxiway Echo. Dilakukan dispersal dengan pyrotechnic bird banger dan sirine armada. Kawanan burung bubar terbang ke arah selatan. Kondisi aman terkendali. PIC: [Pleton Alpha] Bambang Sutedjo.',
  },
  {
    title: 'Pelumpuhan / Selective Lethal Multi-Satwa (Biawak & Ular)',
    text: 'Kegiatan Pelumpuhan / Selective Lethal tgl 2026-09-08 dinas pagi patroli awal zona Runway 07L. Berhasil melumpuhkan 2 ekor Biawak dengan snare pole di drainage canal dan 1 ekor Ular Kobra dengan snake hook di perimeter. Satwa diserahkan ke penampungan BKSDA. Petugas: [Pleton Bravo] Slamet Riyadi & Dani.',
  },
  {
    title: 'Selective Lethal Burung (Kuntul di Runway 25L)',
    text: 'Tindakan Selective Lethal jam 10:30 tanggal 2026-09-08 dinas pagi patroli awal zona Runway 25L. Berhasil melumpuhkan 2 ekor Burung Kuntul menggunakan senapan berperedam air rifle setelah berulang kali membahayakan fase take-off pesawat. Petugas: [Pleton Alpha] Bambang Sutedjo.',
  },
  {
    title: 'Wildlife Strike (Burung Menabrak Radome)',
    text: 'Insiden Wildlife Strike jam 11:20 tanggal 2026-09-08 fase Landing Roll pesawat Garuda Indonesia B737-800 di Runway 25R. Tertabrak 1 ekor Burung Kuntul. Kerusakan nihil hanya noda darah di radome. Petugas sweep bangkai dan ambil 1 sampel bulu. Personel: [Pleton Alpha] Bambang S.',
  },
  {
    title: 'Wildlife Occurrence (Laporan ATC)',
    text: 'Laporan Tower ATC jam 15:30: Pilot GA-142 melaporkan bird flock kawanan blekok sawah melintas approach path Runway 07R pada ketinggian 300 kaki. Tim patroli meluncur tembakkan flare. Jalur aman. Personel: [Pleton Charlie] Hendra.',
  },
];

export const AutoInputModal: React.FC<AutoInputModalProps> = ({
  isOpen,
  onClose,
  appState,
  onSaveParsedRecords,
  onSaveIntegratedReport,
  onBatchImportExcel,
  onResetSampleData,
  onOpenTrendAnalysis,
}) => {
  const [activeTab, setActiveTab] = useState<'integrated' | 'single' | 'file' | 'sample'>('integrated');
  const [inputText, setInputText] = useState<string>('');

  // Integrated Parsing State
  const [integratedResult, setIntegratedResult] = useState<IntegratedReportResult | null>(null);

  // Single-module Parsing State
  const [singleResults, setSingleResults] = useState<ParsedResult[]>([]);

  // Toggles for selective integration
  const [enableHarian, setEnableHarian] = useState<boolean>(true);
  const [enablePelumpuhan, setEnablePelumpuhan] = useState<boolean>(true);
  const [enablePopulasi, setEnablePopulasi] = useState<boolean>(true);

  // AI State
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [parsedWithAi, setParsedWithAi] = useState<boolean>(false);

  // File upload state
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isProcessingFile, setIsProcessingFile] = useState<boolean>(false);

  if (!isOpen) return null;

  // Handle Integrated Parsing with Gemini AI or Local Fallback
  const handleParseIntegrated = async (useAi: boolean = true) => {
    if (!inputText.trim()) return;
    setAiNotice(null);

    if (!useAi) {
      const res = parseIntegratedDailyReport(inputText, appState);
      const calibratedRes = applyDailyInspectionRules(res, inputText);
      const ts = calibratedRes.timeStructure || detectIntegratedShiftAndTimes(inputText);
      const syncedRes = syncIntegratedResultWithTimeStructure(calibratedRes, ts);
      setIntegratedResult(syncedRes);
      setParsedWithAi(false);
      return;
    }

    setIsAiLoading(true);
    try {
      const authHeaders = await getAuthFetchHeaders({ 'Content-Type': 'application/json' });
      const resp = await fetch('/api/gemini/parse-integrated', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          text: inputText,
          referenceDate: new Date().toISOString().slice(0, 10),
        }),
      });

      const data = await resp.json();
      if (resp.ok && data.ok && data.data) {
        const aiData = data.data;
        // Enrich with local pattern detector if LLM sub-arrays were omitted
        const localEnrichment = parseIntegratedDailyReport(inputText, appState);
        if ((!aiData.kegiatanPelumpuhan || aiData.kegiatanPelumpuhan.length === 0) && localEnrichment.kegiatanPelumpuhan.length > 0) {
          aiData.kegiatanPelumpuhan = localEnrichment.kegiatanPelumpuhan;
          aiData.summary.hasPelumpuhan = true;
          aiData.summary.notes.push(`Pelumpuhan satwa terdeteksi (${localEnrichment.kegiatanPelumpuhan.length} insiden).`);
        }
        if (!aiData.populasiBurung && localEnrichment.populasiBurung) {
          aiData.populasiBurung = localEnrichment.populasiBurung;
          aiData.summary.hasPopulasi = true;
          aiData.summary.notes.push(`Populasi burung teramati terdeteksi (${localEnrichment.populasiBurung.totalEkor} ekor).`);
        }
        const calibratedData = applyDailyInspectionRules(aiData, inputText);
        // Robust time structure from unified parser
        const ts = calibratedData.timeStructure || localEnrichment.timeStructure || detectIntegratedShiftAndTimes(inputText);
        const syncedData = syncIntegratedResultWithTimeStructure(calibratedData, ts);
        setIntegratedResult(syncedData);
        setParsedWithAi(!data.fallbackUsed);
        setAiNotice(
          data.fallbackUsed
            ? (data.note || 'Mode Trafik Tinggi: Dianalisis menggunakan mesin pemroses data terkalibrasi.')
            : 'Dianalisis secara cerdas oleh Google Gemini AI.'
        );
      } else {
        // Graceful fallback to local rule-based engine
        const res = parseIntegratedDailyReport(inputText, appState);
        const calibratedRes = applyDailyInspectionRules(res, inputText);
        const ts = calibratedRes.timeStructure || detectIntegratedShiftAndTimes(inputText);
        const syncedRes = syncIntegratedResultWithTimeStructure(calibratedRes, ts);
        setIntegratedResult(syncedRes);
        setParsedWithAi(false);
        setAiNotice(
          data.error
            ? `Gemini AI: ${data.error}. Beralih ke parser lokal cepat.`
            : 'Beralih ke parser lokal cepat.'
        );
      }
    } catch (err: any) {
      console.warn('Fetch error calling Gemini parse, using local fallback:', err?.message || err);
      const res = parseIntegratedDailyReport(inputText, appState);
      const calibratedRes = applyDailyInspectionRules(res, inputText);
      const ts = calibratedRes.timeStructure || detectIntegratedShiftAndTimes(inputText);
      const syncedRes = syncIntegratedResultWithTimeStructure(calibratedRes, ts);
      setIntegratedResult(syncedRes);
      setParsedWithAi(false);
      setAiNotice('Koneksi AI tidak tersedia. Menggunakan parser pola lokal.');
    } finally {
      setIsAiLoading(false);
    }
  };

  // Handle Single-Module Parsing with Gemini AI or Local Fallback
  const handleParseSingle = async (useAi: boolean = true) => {
    if (!inputText.trim()) return;
    setAiNotice(null);

    if (!useAi) {
      const results = parseMultiLineLog(inputText, {
        strike: appState.strike,
        occurrence: appState.occurrence,
      });
      setSingleResults(results);
      setParsedWithAi(false);
      return;
    }

    setIsAiLoading(true);
    try {
      const authHeaders = await getAuthFetchHeaders({ 'Content-Type': 'application/json' });
      const resp = await fetch('/api/gemini/parse-single', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          text: inputText,
          referenceDate: new Date().toISOString().slice(0, 10),
        }),
      });

      const data = await resp.json();
      if (resp.ok && data.ok && data.data) {
        const parsed = data.data;
        const fieldResult = parseFieldText(inputText, {
          strike: appState.strike,
          occurrence: appState.occurrence,
        });
        fieldResult.targetModule = parsed.targetModule || fieldResult.targetModule;
        fieldResult.reason = `🤖 Gemini AI: ${parsed.reason || 'Dideteksi otomatis'}`;
        if (parsed.petugas && fieldResult.data) {
          if ('pic' in fieldResult.data) fieldResult.data.pic = parsed.petugas;
          if ('petugas' in fieldResult.data) fieldResult.data.petugas = parsed.petugas;
          if ('personel' in fieldResult.data) fieldResult.data.personel = parsed.petugas;
        }

        // Terapkan aturan inspeksi harian: risiko ekstrem & tindakan pengendalian
        if (fieldResult.targetModule === 'harian' && fieldResult.data) {
          const tindakan = extractTindakanPengendalianDetails(inputText);
          if (tindakan?.formattedTindakLanjut) {
            fieldResult.data.tindak_lanjut = tindakan.formattedTindakLanjut;
          }
          const clean = inputText.toLowerCase();
          const isHighRisk =
            clean.includes('inspeksi') ||
            clean.includes('temuan satwa') ||
            clean.includes('rute patroli') ||
            clean.includes('extreme');
          if (isHighRisk) {
            fieldResult.data.risiko_awal_p = 4;
            fieldResult.data.risiko_awal_s = 4;
            fieldResult.data.risiko_awal = '16 - Extreme';
            fieldResult.data.kriteria = 'Unsafe';
            fieldResult.data.risiko_akhir_p = 2;
            fieldResult.data.risiko_akhir_s = 3;
            fieldResult.data.risiko_akhir = '6 - Medium';
            fieldResult.data.status = 'Closed';
          }
        }

        setSingleResults([fieldResult]);
        setParsedWithAi(!data.fallbackUsed);
        setAiNotice(
          data.fallbackUsed
            ? (data.note || 'Mode Trafik Tinggi: Klasifikasi modul dialihkan ke mesin lokal cepat.')
            : 'Dianalisis secara cerdas oleh Google Gemini AI.'
        );
      } else {
        const results = parseMultiLineLog(inputText, {
          strike: appState.strike,
          occurrence: appState.occurrence,
        });
        setSingleResults(results);
        setParsedWithAi(false);
      }
    } catch {
      const results = parseMultiLineLog(inputText, {
        strike: appState.strike,
        occurrence: appState.occurrence,
      });
      setSingleResults(results);
      setParsedWithAi(false);
    } finally {
      setIsAiLoading(false);
    }
  };

  // Update Time Structure & Synchronize 4 Modules
  const handleUpdateTimeStructure = (
    updater: (prev: IntegratedTimeStructure) => IntegratedTimeStructure
  ) => {
    if (!integratedResult) return;
    const currentTs: IntegratedTimeStructure =
      integratedResult.timeStructure || detectIntegratedShiftAndTimes(inputText);
    const nextTs = updater({ ...currentTs });

    // Re-validate patrol times with calibrated rules
    const validation = validatePatrolTimes(nextTs.shiftType, nextTs.patroliAwal, nextTs.patroliAkhir);
    nextTs.timeWarnings = validation.warnings;

    // Synchronize full integratedResult
    const synced = syncIntegratedResultWithTimeStructure(integratedResult, nextTs);
    setIntegratedResult(synced);
  };

  // Update specific Pelumpuhan item in integrated result
  const handleUpdatePelumpuhanItem = (pIdx: number, updates: Record<string, any>) => {
    if (!integratedResult) return;
    const newPelumpuhan = [...integratedResult.kegiatanPelumpuhan];
    const item = { ...newPelumpuhan[pIdx], ...updates };
    const hasMetode = item.metode && item.metode !== 'Perlu dilengkapi';
    const hasStatus = item.status_akhir && item.status_akhir !== 'Perlu dilengkapi';
    if (hasMetode && hasStatus) {
      item.perlu_dilengkapi = false;
    }
    newPelumpuhan[pIdx] = item;
    setIntegratedResult({
      ...integratedResult,
      kegiatanPelumpuhan: newPelumpuhan,
    });
  };

  // Save Integrated Report
  const handleConfirmSaveIntegrated = () => {
    if (!integratedResult) return;

    // Shift must be explicitly known (no guessing if ambiguous)
    if (!integratedResult.timeStructure?.shiftType) {
      alert(
        'Harap tentukan Jenis Dinas (Dinas Pagi atau Dinas Malam) pada pilihan dropdown sebelum menyimpan data.'
      );
      return;
    }

    const ts = integratedResult.timeStructure;
    const syncedResult = syncIntegratedResultWithTimeStructure(integratedResult, ts);

    if (onSaveIntegratedReport) {
      // Build final result according to user toggles
      const finalResult: IntegratedReportResult = {
        ...syncedResult,
        kegiatanHarian: enableHarian ? syncedResult.kegiatanHarian : null,
        kegiatanPelumpuhan: enablePelumpuhan ? syncedResult.kegiatanPelumpuhan : [],
        populasiBurung: enablePopulasi ? syncedResult.populasiBurung : null,
      };
      onSaveIntegratedReport(finalResult);
    } else {
      // Fallback
      if (enableHarian && syncedResult.kegiatanHarian) {
        onSaveParsedRecords('harian', syncedResult.kegiatanHarian);
      }
      if (enablePelumpuhan && syncedResult.kegiatanPelumpuhan) {
        syncedResult.kegiatanPelumpuhan.forEach((p) => {
          onSaveParsedRecords('pelumpuhan', p);
        });
      }
    }

    setIntegratedResult(null);
    setInputText('');
    onClose();
  };

  // Save Single Result
  const handleSaveSingleResult = (res: ParsedResult) => {
    onSaveParsedRecords(res.targetModule, res.data);
    setSingleResults((prev) => prev.filter((item) => item !== res));
    if (singleResults.length <= 1) {
      setInputText('');
    }
  };

  const handleSaveAllSingle = () => {
    singleResults.forEach((res) => {
      onSaveParsedRecords(res.targetModule, res.data);
    });
    setSingleResults([]);
    setInputText('');
    onClose();
  };

  // File Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingFile(true);
    setImportStatus('Membaca dan memproses lembar kerja Excel...');
    try {
      const parsed = await parseExcelFile(file);
      const totalCount =
        parsed.harian.length +
        parsed.pelumpuhan.length +
        parsed.strike.length +
        parsed.occurrence.length;

      if (totalCount === 0) {
        setImportStatus('Tidak ditemukan baris data yang cocok pada file Excel ini.');
      } else {
        onBatchImportExcel(parsed);
        setImportStatus(
          `Berhasil mengimpor ${totalCount} baris data (${parsed.harian.length} Harian, ${parsed.pelumpuhan.length} Pelumpuhan, ${parsed.strike.length} Strike, ${parsed.occurrence.length} Occurrence).`
        );
      }
    } catch (err: any) {
      setImportStatus('Gagal membaca file: ' + (err.message || 'Format tidak dikenali'));
    } finally {
      setIsProcessingFile(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl border border-[#E5E7EB] overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="bg-[#E8F7F7] text-[#263238] px-5 py-4 flex items-center justify-between border-b-2 border-[#79CDD0]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#79CDD0]/50 text-[#0E6B6E] flex items-center justify-center font-bold shadow-2xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold tracking-tight text-[#263238]">
                  Input Data Otomatis &amp; Cerdas Terintegrasi
                </h3>
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50 uppercase">
                  4-in-1 Integration
                </span>
              </div>
              <p className="text-xs text-[#64748B]">
                1 Laporan Harian langsung terhubung ke: Kegiatan Harian, Kegiatan Pelumpuhan, Populasi Burung, serta Petugas &amp; Pleton
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[#64748B] hover:text-[#263238] p-1.5 rounded-xl hover:bg-white/70 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#E5E7EB] bg-[#F9FBFC] px-4 pt-2 text-xs font-semibold gap-1.5 overflow-x-auto">
          <button
            onClick={() => {
              setActiveTab('integrated');
              setSingleResults([]);
            }}
            className={`pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'integrated'
                ? 'border-[#0E6B6E] text-[#0E6B6E] font-bold bg-white rounded-t-xl shadow-2xs'
                : 'border-transparent text-[#64748B] hover:text-[#263238]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#9A5B00]" />
            <span>⚡ Integrasi Laporan Harian (4 Modul Sekaligus)</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('single');
              setIntegratedResult(null);
            }}
            className={`pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'single'
                ? 'border-[#0E6B6E] text-[#0E6B6E] font-bold bg-white rounded-t-xl shadow-2xs'
                : 'border-transparent text-[#64748B] hover:text-[#263238]'
            }`}
          >
            <Route className="w-3.5 h-3.5 text-[#0E6B6E]" />
            <span>Ekstraksi Log Tunggal (Per-Modul)</span>
          </button>

          <button
            onClick={() => setActiveTab('file')}
            className={`pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'file'
                ? 'border-[#0E6B6E] text-[#0E6B6E] font-bold bg-white rounded-t-xl shadow-2xs'
                : 'border-transparent text-[#64748B] hover:text-[#263238]'
            }`}
          >
            <Upload className="w-3.5 h-3.5 text-[#4A5D0E]" />
            <span>Import File Excel (.xlsx)</span>
          </button>

          <button
            onClick={() => setActiveTab('sample')}
            className={`pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'sample'
                ? 'border-[#0E6B6E] text-[#0E6B6E] font-bold bg-white rounded-t-xl shadow-2xs'
                : 'border-transparent text-[#64748B] hover:text-[#263238]'
            }`}
          >
            <Database className="w-3.5 h-3.5 text-[#0E6B6E]" />
            <span>Data Contoh CGK</span>
          </button>

          {onOpenTrendAnalysis && (
            <button
              onClick={() => {
                onClose();
                onOpenTrendAnalysis();
              }}
              className="pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap border-transparent text-[#9A5B00] hover:text-[#263238] font-bold bg-[#FFF4E5] hover:bg-[#FCB040]/25 rounded-t-xl shadow-2xs ml-auto"
              title="Buka Halaman Tren Analisis & Upload PDF Laporan"
            >
              <TrendingUp className="w-3.5 h-3.5 text-[#9A5B00]" />
              <span>📄 Tren Analisis</span>
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 bg-[#F5F7F9]">
          {/* TAB 1: INTEGRATED DAILY REPORT PARSER (Primary Feature) */}
          {activeTab === 'integrated' && (
            <div className="space-y-4">
              {/* Instructions banner */}
              <div className="bg-[#E8F7F7] border border-[#79CDD0]/60 rounded-xl p-3 text-xs text-[#263238] flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#0E6B6E] flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-[#263238]">
                    Integrasi 4 Modul Sekaligus dari Satu Laporan Operasional:
                  </p>
                  <p className="text-[#64748B] text-[11px] leading-relaxed">
                    Tempel teks log dinas harian (chat HT, memo dinas, atau WA regu). Sistem cerdas akan mengekstraksi:{' '}
                    <b className="text-[#263238]">Kegiatan Patroli Harian</b>, <b className="text-[#263238]">Satwa Dilumpuhkan (Ekor &amp; Jenis)</b>,{' '}
                    <b className="text-[#263238]">Populasi Burung (Peak Count)</b>, serta menetapkan <b className="text-[#263238]">Pleton &amp; Petugas Jaga</b> secara otomatis.
                  </p>
                </div>
              </div>

              {/* Text Input Area */}
              <div className="bg-white p-3.5 rounded-xl border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-[#263238] flex items-center gap-1.5">
                    <span>Tempel / Masukkan Laporan Operasional Harian:</span>
                  </label>
                  <span className="text-[11px] text-[#64748B]">
                    Mendukung format bebas, memo dinas, atau percakapan HT
                  </span>
                </div>
                <textarea
                  id="smart-integrated-input-text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Contoh: Laporan Harian Pleton Alpha tanggal 2026-09-08 jam 08:30 WIB dinas pagi Runway 07L. Dilakukan dispersal kawanan kuntul 18 ekor. Berhasil dilumpuhkan 2 ekor biawak di kanal perimeter diserahkan ke BKSDA. Petugas: Bambang Sutedjo & Andi."
                  rows={5}
                  className="w-full border border-[#E5E7EB] bg-[#F9FBFC] rounded-xl p-3 text-xs text-[#263238] leading-relaxed focus:outline-none focus:border-[#79CDD0] focus:ring-2 focus:ring-[#79CDD0]/25 focus:bg-white"
                />
              </div>

              {/* Quick Template Examples */}
              <div>
                <div className="text-[11px] font-semibold text-[#64748B] mb-1.5 flex items-center gap-1">
                  <Copy className="w-3.5 h-3.5 text-[#0E6B6E]" />
                  <span>Uji Coba Cepat dengan Template Laporan Lengkap:</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {INTEGRATED_TEMPLATES.map((tpl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setInputText(tpl.text);
                        setIntegratedResult(null);
                        setAiNotice(null);
                      }}
                      className="p-2.5 rounded-xl border border-[#E5E7EB] hover:border-[#79CDD0] bg-white hover:bg-[#E8F7F7]/50 transition text-left cursor-pointer group shadow-2xs"
                    >
                      <div className="font-bold text-xs text-[#263238] group-hover:text-[#0E6B6E] line-clamp-1">
                        {tpl.title}
                      </div>
                      <div className="text-[10px] text-[#64748B] mt-1 line-clamp-2">
                        {tpl.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Buttons & AI Controls */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center flex-wrap gap-2">
                  <button
                    id="btn-process-integrated-gemini"
                    onClick={() => handleParseIntegrated(true)}
                    disabled={!inputText.trim() || isAiLoading}
                    className="bg-[#79CDD0] hover:bg-[#64bfc3] disabled:opacity-50 text-[#263238] font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 transition shadow-xs cursor-pointer"
                  >
                    {isAiLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#263238]" />
                    ) : (
                      <Bot className="w-4 h-4 text-[#263238]" />
                    )}
                    <span>{isAiLoading ? 'Gemini AI Sedang Membaca...' : '✨ Ekstraksi Cerdas Gemini AI'}</span>
                  </button>

                  <button
                    id="btn-process-integrated-local"
                    onClick={() => handleParseIntegrated(false)}
                    disabled={!inputText.trim() || isAiLoading}
                    className="bg-white hover:bg-[#F9FBFC] text-[#263238] font-semibold px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-1.5 transition border border-[#E5E7EB] cursor-pointer"
                    title="Ekstraksi cepat tanpa koneksi AI (menggunakan pencocok pola lokal)"
                  >
                    <Zap className="w-3.5 h-3.5 text-[#9A5B00]" />
                    <span>⚡ Pola Cepat (Offline)</span>
                  </button>

                  {inputText && !isAiLoading && (
                    <button
                      onClick={() => {
                        setInputText('');
                        setIntegratedResult(null);
                        setAiNotice(null);
                      }}
                      className="text-xs text-[#64748B] hover:text-[#263238] px-3 py-2 rounded-xl hover:bg-white transition cursor-pointer ml-auto"
                    >
                      Bersihkan
                    </button>
                  )}
                </div>

                {/* AI Loading State Banner */}
                {isAiLoading && (
                  <div className="p-3 bg-[#E8F7F7] border border-[#79CDD0] rounded-xl flex items-center gap-3 text-xs text-[#263238] animate-pulse">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0E6B6E] flex-shrink-0" />
                    <div>
                      <p className="font-bold">Model Google Gemini 3.8 Flash sedang menganalisis laporan...</p>
                      <p className="text-[11px] text-[#64748B]">
                        Memahami konteks narasi, membedakan satwa dihalau vs dilumpuhkan, dan memetakan petugas &amp; zona.
                      </p>
                    </div>
                  </div>
                )}

                {/* AI Notice Banner */}
                {aiNotice && !isAiLoading && (
                  <div className="p-2.5 bg-white border border-[#E5E7EB] rounded-xl flex items-center gap-2 text-xs text-[#263238]">
                    <Info className="w-4 h-4 text-[#0E6B6E] flex-shrink-0" />
                    <span className="text-[11px] font-medium">{aiNotice}</span>
                  </div>
                )}
              </div>

              {/* INTEGRATED RESULT PREVIEW */}
              {integratedResult && (
                <div className="pt-4 border-t border-[#E5E7EB] space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50 flex items-center justify-center font-black text-xs">
                        ✓
                      </div>
                      <span className="text-xs font-bold text-[#263238]">
                        Hasil Integrasi Laporan Berhasil Dideteksi:
                      </span>
                      {parsedWithAi ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0] font-bold text-[10px] flex items-center gap-1">
                          <Bot className="w-3 h-3 text-[#0E6B6E]" />
                          <span>Gemini AI Engine</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-[#F9FBFC] text-[#64748B] border border-[#E5E7EB] font-semibold text-[10px] flex items-center gap-1">
                          <Zap className="w-3 h-3 text-[#9A5B00]" />
                          <span>Local Pattern Engine</span>
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#64748B] font-medium">
                      Periksa 4 modul berikut sebelum konfirmasi simpan
                    </span>
                  </div>

                  {/* Summary Pills */}
                  <div className="flex flex-wrap gap-2 bg-white p-2.5 rounded-xl border border-[#E5E7EB] text-xs">
                    {integratedResult.summary.notes.map((note, nIdx) => (
                      <span
                        key={nIdx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F9FBFC] border border-[#E5E7EB] font-semibold text-[#263238] text-[11px]"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#79CDD0]" />
                        <span>{note}</span>
                      </span>
                    ))}
                  </div>

                  {/* UNIFIED TIME STRUCTURE & SHIFT PANEL (Satu Form Identik untuk Dinas Pagi & Malam) */}
                  {integratedResult.timeStructure && (
                    <div className="bg-white rounded-2xl border-2 border-[#79CDD0]/70 p-4 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] flex items-center justify-center">
                            <Clock className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-[#263238] flex items-center gap-2 flex-wrap">
                              <span>Struktur Waktu &amp; Sesi Patroli Terpadu</span>
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-[#E8F7F7] border border-[#79CDD0]/50 text-[#0E6B6E]">
                                1 Form Identik Pagi &amp; Malam
                              </span>
                            </h4>
                            <p className="text-[11px] text-[#64748B]">
                              AI mengisi otomatis dari hasil ekstraksi; Anda dapat mengoreksi langsung lewat time picker.
                            </p>
                          </div>
                        </div>

                        {/* Jenis Dinas Status Indicator Badge */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {integratedResult.timeStructure.shiftConflictOrAmbiguous && !integratedResult.timeStructure.shiftType ? (
                            <span className="px-2.5 py-1 rounded-lg bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/50 font-bold text-xs flex items-center gap-1 animate-pulse">
                              <AlertCircle className="w-3.5 h-3.5 text-[#F26657]" />
                              <span>Wajib Pilih Jenis Dinas</span>
                            </span>
                          ) : integratedResult.timeStructure.shiftDetectedBy === 'keyword' ? (
                            <span className="px-2.5 py-1 rounded-lg bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50 font-semibold text-xs flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-[#A2C02F]" />
                              <span>Dideteksi dari Kata Kunci Teks</span>
                            </span>
                          ) : integratedResult.timeStructure.shiftDetectedBy === 'patrol_time' ? (
                            <span className="px-2.5 py-1 rounded-lg bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/60 font-semibold text-xs flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-[#79CDD0]" />
                              <span>Dideteksi dari Jam Patroli Awal ({integratedResult.timeStructure.patroliAwal.jamMulai})</span>
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-lg bg-[#F9FBFC] text-[#64748B] border border-[#E5E7EB] font-semibold text-xs flex items-center gap-1">
                              <span>Dipilih / Dikoreksi Manual</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Row 1: Jenis Dinas (Override Dropdown) & Tanggal Laporan (Locked to Start Date) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {/* Field 1: Jenis Dinas (Wajib jika ambigu) */}
                        <div
                          className={`p-3 rounded-xl border ${
                            !integratedResult.timeStructure.shiftType ||
                            integratedResult.timeStructure.shiftConflictOrAmbiguous
                              ? 'bg-[#FFF0EE] border-[#F26657] ring-2 ring-[#F26657]/25'
                              : 'bg-[#F9FBFC] border-[#E5E7EB]'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs font-bold text-[#263238] flex items-center gap-1.5">
                              {integratedResult.timeStructure.shiftType === 'Dinas Malam' ? (
                                <Moon className="w-3.5 h-3.5 text-[#0E6B6E]" />
                              ) : (
                                <Sun className="w-3.5 h-3.5 text-[#9A5B00]" />
                              )}
                              <span>Jenis Dinas Operasional</span>
                              <span className="text-[#F26657] font-black">*</span>
                            </label>
                            <span className="text-[10px] font-semibold text-[#64748B]">
                              {integratedResult.timeStructure.shiftType === 'Dinas Malam'
                                ? '20.00 – 08.00 WIB'
                                : integratedResult.timeStructure.shiftType === 'Dinas Pagi'
                                ? '08.00 – 20.00 WIB'
                                : 'Pilihan Wajib'}
                            </span>
                          </div>
                          <select
                            id="integrated-shift-type-select"
                            value={integratedResult.timeStructure.shiftType || ''}
                            onChange={(e) => {
                              const val = e.target.value as 'Dinas Pagi' | 'Dinas Malam' | '';
                              handleUpdateTimeStructure((prev) => ({
                                ...prev,
                                shiftType: val,
                                shiftDetectedBy: 'manual',
                                shiftConflictOrAmbiguous: false,
                              }));
                            }}
                            className={`w-full px-3 py-2 text-xs font-bold rounded-xl border focus:outline-none focus:ring-2 cursor-pointer ${
                              !integratedResult.timeStructure.shiftType
                                ? 'border-[#F26657] bg-white text-[#B92B1C] focus:ring-[#F26657]/30'
                                : 'border-[#E5E7EB] bg-white text-[#263238] focus:ring-[#79CDD0]'
                            }`}
                          >
                            <option value="">-- Wajib Pilih Jenis Dinas --</option>
                            <option value="Dinas Pagi">☀️ Dinas Pagi (08.00 – 20.00 WIB)</option>
                            <option value="Dinas Malam">🌙 Dinas Malam (20.00 – 08.00 WIB)</option>
                          </select>
                          {integratedResult.timeStructure.shiftConflictOrAmbiguous &&
                            !integratedResult.timeStructure.shiftType && (
                              <p className="text-[11px] font-bold text-[#B92B1C] mt-1.5 flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                                <span>
                                  Sinyal shift tidak ditemukan atau bertentangan. Harap tentukan dinas di atas.
                                </span>
                              </p>
                            )}
                        </div>

                        {/* Field 2: Tanggal Laporan (Locked to Start Date for Dinas Malam & Pagi) */}
                        <div className="bg-[#F9FBFC] p-3 rounded-xl border border-[#E5E7EB]">
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs font-bold text-[#263238] flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                              <span>Tanggal Laporan Lapangan</span>
                              <Lock className="w-3 h-3 text-[#9A5B00]" title="Dikunci ke tanggal mulai dinas" />
                            </label>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50">
                              {integratedResult.timeStructure.shiftType === 'Dinas Malam'
                                ? 'Terkunci Hari-H Mulai'
                                : 'Hari yang Sama'}
                            </span>
                          </div>
                          <input
                            type="date"
                            id="integrated-report-date-input"
                            value={integratedResult.timeStructure.tanggalLaporan}
                            onChange={(e) => {
                              const newDate = e.target.value;
                              handleUpdateTimeStructure((prev) => ({
                                ...prev,
                                tanggalLaporan: newDate,
                                tanggalMulaiDinas: newDate,
                              }));
                            }}
                            className="w-full px-3 py-1.5 text-xs font-bold rounded-xl border border-[#E5E7EB] bg-white text-[#263238] focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
                          />
                          <p className="text-[10px] text-[#64748B] mt-1 flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5 text-[#9A5B00] flex-shrink-0" />
                            <span>
                              {integratedResult.timeStructure.shiftType === 'Dinas Malam'
                                ? 'Dinas Malam melewati tengah malam: tanggal dikunci ke tanggal awal dinas (bukan esok paginya).'
                                : 'Dinas Pagi: seluruh sesi patroli berlangsung pada hari kalender yang sama.'}
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* Row 2: 2 Sesi Patroli (Total 4 Field Waktu Time Picker) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {/* Sesi 1: Patroli Awal Dinas (Jam Mulai & Jam Selesai) */}
                        <div className="bg-[#F9FBFC] p-3.5 rounded-xl border border-[#E5E7EB] space-y-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-[#FFF4E5] border border-[#FCB040]/50 text-[#9A5B00] text-[11px] font-black flex items-center justify-center">
                                1
                              </span>
                              <span className="text-xs font-black text-[#263238] uppercase tracking-wide">
                                Patroli Awal Dinas
                              </span>
                            </div>
                            <span className="text-[10px] font-semibold text-[#64748B]">
                              {integratedResult.timeStructure.shiftType === 'Dinas Malam'
                                ? 'Malam (Rentang wajar 19:45–22:00)'
                                : 'Pagi (Rentang wajar 07:45–10:00)'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-[11px] font-bold text-[#64748B] block mb-1">
                                Jam Mulai
                              </label>
                              <input
                                type="time"
                                id="patroli-awal-jam-mulai"
                                value={integratedResult.timeStructure.patroliAwal.jamMulai}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  handleUpdateTimeStructure((prev) => ({
                                    ...prev,
                                    patroliAwal: {
                                      ...prev.patroliAwal,
                                      jamMulai: val,
                                    },
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-[#E5E7EB] bg-white text-[#263238] focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-bold text-[#64748B] block mb-1">
                                Jam Selesai
                              </label>
                              <input
                                type="time"
                                id="patroli-awal-jam-selesai"
                                value={integratedResult.timeStructure.patroliAwal.jamSelesai}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  handleUpdateTimeStructure((prev) => ({
                                    ...prev,
                                    patroliAwal: {
                                      ...prev.patroliAwal,
                                      jamSelesai: val,
                                    },
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-[#E5E7EB] bg-white text-[#263238] focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Sesi 2: Patroli Akhir Dinas (Jam Mulai & Jam Selesai) */}
                        <div className="bg-[#F9FBFC] p-3.5 rounded-xl border border-[#E5E7EB] space-y-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] text-[11px] font-black flex items-center justify-center">
                                2
                              </span>
                              <span className="text-xs font-black text-[#263238] uppercase tracking-wide">
                                Patroli Akhir Dinas
                              </span>
                            </div>
                            <span className="text-[10px] font-semibold text-[#64748B]">
                              {integratedResult.timeStructure.shiftType === 'Dinas Malam'
                                ? 'Subuh H+1 (Rentang wajar 04:30–07:00)'
                                : 'Sore (Rentang wajar 17:00–19:30)'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-[11px] font-bold text-[#64748B] block mb-1">
                                Jam Mulai
                              </label>
                              <input
                                type="time"
                                id="patroli-akhir-jam-mulai"
                                value={integratedResult.timeStructure.patroliAkhir.jamMulai}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  handleUpdateTimeStructure((prev) => ({
                                    ...prev,
                                    patroliAkhir: {
                                      ...prev.patroliAkhir,
                                      jamMulai: val,
                                    },
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-[#E5E7EB] bg-white text-[#263238] focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-bold text-[#64748B] block mb-1">
                                Jam Selesai
                              </label>
                              <input
                                type="time"
                                id="patroli-akhir-jam-selesai"
                                value={integratedResult.timeStructure.patroliAkhir.jamSelesai}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  handleUpdateTimeStructure((prev) => ({
                                    ...prev,
                                    patroliAkhir: {
                                      ...prev.patroliAkhir,
                                      jamSelesai: val,
                                    },
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-[#E5E7EB] bg-white text-[#263238] focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Non-Blocking Validation Warnings */}
                      {integratedResult.timeStructure.timeWarnings &&
                        integratedResult.timeStructure.timeWarnings.length > 0 && (
                          <div className="bg-[#FFF4E5] border border-[#FCB040]/60 rounded-xl p-3 text-xs text-[#263238] flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-[#9A5B00] flex-shrink-0 mt-0.5" />
                            <div className="space-y-1">
                              <p className="font-bold text-[#9A5B00]">
                                Perhatian Rentang Waktu Patroli (Peringatan Non-Blocking):
                              </p>
                              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#263238]">
                                {integratedResult.timeStructure.timeWarnings.map((w, wIdx) => (
                                  <li key={wIdx}>{w}</li>
                                ))}
                              </ul>
                              <p className="text-[10px] text-[#64748B] italic">
                                * Tombol simpan tetap aktif jika jam patroli aktual di lapangan memang telah sesuai.
                              </p>
                            </div>
                          </div>
                        )}
                    </div>
                  )}

                  {/* 4 Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {/* CARD 1: PETUGAS & PLETON */}
                    <div className="bg-white rounded-2xl border border-[#79CDD0] p-3.5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-xl bg-[#E8F7F7] text-[#0E6B6E] flex items-center justify-center">
                            <Users className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B6E] block">
                              1. Regu &amp; Personel Jaga
                            </span>
                            <span className="text-xs font-bold text-[#263238]">
                              {integratedResult.officersAndPleton.pleton}
                            </span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/60">
                          {integratedResult.officersAndPleton.shift}
                        </span>
                      </div>

                      <div className="bg-[#F9FBFC] p-2.5 rounded-xl border border-[#E5E7EB] space-y-1.5 text-xs">
                        <div>
                          <span className="text-[10px] text-[#64748B] block font-semibold">
                            Personel yang Bertugas:
                          </span>
                          <span className="font-bold text-[#263238]">
                            {integratedResult.officersAndPleton.petugasNames.length > 0
                              ? integratedResult.officersAndPleton.petugasNames.join(', ')
                              : 'Anggota Pleton Bertugas'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-[#64748B] block font-semibold">
                            Format Roster Tersimpan:
                          </span>
                          <span className="text-[11px] text-[#0E6B6E] font-mono bg-white px-2 py-0.5 rounded-lg border border-[#E5E7EB] inline-block">
                            {integratedResult.officersAndPleton.formattedString}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* CARD 2: KEGIATAN HARIAN */}
                    <div className="bg-white rounded-2xl border border-[#79CDD0] p-3.5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-xl bg-[#E8F7F7] text-[#0E6B6E] flex items-center justify-center">
                            <Route className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B6E] block">
                              2. Kegiatan Patroli Harian
                            </span>
                            <span className="text-xs font-bold text-[#263238]">
                              {integratedResult.kegiatanHarian.tanggal} • {integratedResult.kegiatanHarian.waktu}
                            </span>
                          </div>
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-xs text-[#64748B] font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={enableHarian}
                            onChange={(e) => setEnableHarian(e.target.checked)}
                            className="rounded border-[#E5E7EB] accent-[#0E6B6E]"
                          />
                          <span>Aktif</span>
                        </label>
                      </div>

                      <div className="bg-[#F9FBFC] p-2.5 rounded-xl border border-[#E5E7EB] space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[#64748B] text-[11px] font-medium">Zona Runway:</span>
                          <span className="font-bold text-[#263238] text-[11px] bg-white px-2 py-0.5 rounded-lg border border-[#E5E7EB]">
                            {integratedResult.kegiatanHarian.zona}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-[#64748B] block font-semibold">
                            Temuan Lapangan / Rute Patroli:
                          </span>
                          <p className="text-[11px] text-[#263238] line-clamp-2">
                            {integratedResult.kegiatanHarian.temuan}
                          </p>
                        </div>
                        {integratedResult.kegiatanHarian.tindak_lanjut && (
                          <div className="pt-1.5 border-t border-[#E5E7EB] space-y-1">
                            <span className="text-[10px] text-[#0E6B6E] font-bold uppercase tracking-wider block">
                              V. Tindakan Pengendalian (Tindak Lanjut Terpetakan):
                            </span>
                            <div className="text-[11px] text-[#263238] bg-white p-2 rounded-lg border border-[#E5E7EB] max-h-36 overflow-y-auto whitespace-pre-line leading-relaxed font-sans">
                              {integratedResult.kegiatanHarian.tindak_lanjut}
                            </div>
                          </div>
                        )}
                        <div className="flex items-center flex-wrap gap-1.5 pt-1.5 border-t border-[#E5E7EB]">
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/50 flex items-center gap-1">
                            Awal: {integratedResult.kegiatanHarian.risiko_awal}
                          </span>
                          <span className="text-[#64748B] font-bold text-xs">→</span>
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50 flex items-center gap-1">
                            Akhir: {integratedResult.kegiatanHarian.risiko_akhir}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold ${
                            integratedResult.kegiatanHarian.kriteria.toLowerCase().includes('unsafe')
                              ? 'bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/40'
                              : 'bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50'
                          }`}>
                            Kriteria: {integratedResult.kegiatanHarian.kriteria}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-lg text-[10px] font-semibold bg-white border border-[#E5E7EB] text-[#64748B] ml-auto">
                            Status: {integratedResult.kegiatanHarian.status || 'Closed'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* CARD 3: KEGIATAN PELUMPUHAN / SELECTIVE LETHAL */}
                    <div className="bg-white rounded-2xl border border-[#FCB040] p-3.5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-xl bg-[#FFF4E5] border border-[#FCB040]/50 text-[#9A5B00] flex items-center justify-center font-bold">
                            <ShieldAlert className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9A5B00] block">
                              3. Kegiatan Pelumpuhan / Selective Lethal
                            </span>
                            <span className="text-xs font-bold text-[#263238]">
                              {integratedResult.kegiatanPelumpuhan.reduce(
                                (sum, p) => sum + p.jumlah,
                                0
                              )}{' '}
                              Ekor Satwa Dilumpuhkan / Selective Lethal
                            </span>
                          </div>
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-xs text-[#64748B] font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={enablePelumpuhan}
                            onChange={(e) => setEnablePelumpuhan(e.target.checked)}
                            className="rounded border-[#E5E7EB] accent-[#9A5B00]"
                          />
                          <span>Aktif</span>
                        </label>
                      </div>

                      {integratedResult.kegiatanPelumpuhan.length === 0 ? (
                        <div className="p-3 text-center text-xs text-[#64748B] bg-[#F9FBFC] rounded-xl border border-dashed border-[#E5E7EB]">
                          Nihil tindakan pelumpuhan / selective lethal pada laporan ini
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {integratedResult.kegiatanPelumpuhan.map((pel, pIdx) => (
                            <div
                              key={pIdx}
                              className="bg-[#FFF4E5]/60 border border-[#FCB040]/50 p-3 rounded-xl space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span className="font-bold text-[#263238] text-sm block">
                                    {pel.jenis_satwa}
                                  </span>
                                  <span className="text-[11px] text-[#64748B]">
                                    Lokasi: <span className="font-semibold text-[#263238]">{pel.lokasi}</span> • {pel.shift} ({pel.jenis_patroli})
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                  {(!pel.perlu_dilengkapi && pel.metode && pel.metode !== 'Perlu dilengkapi' && pel.status_akhir && pel.status_akhir !== 'Perlu dilengkapi') ? (
                                    <span className="px-2 py-0.5 rounded-lg bg-[#F2F7E8] text-[#4A5D0E] font-bold text-[10px] border border-[#A2C02F]/60 flex items-center gap-1">
                                      <CheckCircle2 className="w-3 h-3 text-[#4A5D0E]" />
                                      <span>Lengkap</span>
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-lg bg-[#FFF4E5] text-[#9A5B00] font-bold text-[10px] border border-[#FCB040] flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3 text-[#9A5B00]" />
                                      <span>Perlu Dilengkapi</span>
                                    </span>
                                  )}
                                  <span className="px-2.5 py-1 rounded-lg bg-[#FCB040] text-[#263238] font-black text-xs shadow-2xs">
                                    {pel.jumlah} Ekor
                                  </span>
                                </div>
                              </div>

                              {/* Alert jika perlu dilengkapi */}
                              {(pel.perlu_dilengkapi || !pel.metode || pel.metode === 'Perlu dilengkapi' || !pel.status_akhir || pel.status_akhir === 'Perlu dilengkapi') && (
                                <div className="bg-[#FFF4E5] border border-[#FCB040] rounded-xl p-2 text-[#9A5B00] flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 font-bold text-[11px]">
                                    <AlertTriangle className="w-3.5 h-3.5 text-[#9A5B00] flex-shrink-0" />
                                    <span>Detail Metode Alat atau Status Akhir Satwa Perlu Dilengkapi:</span>
                                  </div>
                                  <span className="text-[10px] text-[#9A5B00] font-medium">Klik pilihan cepat di bawah</span>
                                </div>
                              )}

                              {/* Interactive Form Controls for Metode & Status Akhir */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white p-2.5 rounded-xl border border-[#E5E7EB]">
                                <div>
                                  <label className="text-[11px] font-bold text-[#263238] block mb-1">
                                    Metode Pelumpuhan *
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="Metode penangkapan/pelumpuhan..."
                                    value={pel.metode || ''}
                                    onChange={(e) => handleUpdatePelumpuhanItem(pIdx, { metode: e.target.value })}
                                    className={`w-full border rounded-lg p-1.5 text-xs font-semibold ${
                                      !pel.metode || pel.metode === 'Perlu dilengkapi'
                                        ? 'border-[#FCB040] bg-[#FFF4E5] text-[#9A5B00]'
                                        : 'border-[#E5E7EB] bg-[#F9FBFC] text-[#263238]'
                                    }`}
                                  />
                                  <div className="space-y-1 mt-1.5">
                                    <div className="bg-[#FFF4E5]/70 p-1.5 rounded-lg border border-[#FCB040]/50">
                                      <span className="text-[10px] font-black text-[#9A5B00] block mb-1 flex items-center gap-1">
                                        <span>🎯</span>
                                        <span>Metode Senapan Angin (Air Rifle):</span>
                                      </span>
                                      <div className="flex flex-wrap gap-1">
                                        {[
                                          'Senapan Angin (Air Rifle Berperedam)',
                                          'Senapan Angin PCP Kaliber 4.5mm',
                                          'Senapan Angin - Selective Lethal Control',
                                          'Senapan Angin - Pengusiran Akustik (Non-Lethal)',
                                        ].map((mOpt) => (
                                          <button
                                            key={mOpt}
                                            type="button"
                                            onClick={() => handleUpdatePelumpuhanItem(pIdx, { metode: mOpt })}
                                            className={`px-1.5 py-0.5 rounded text-[10px] transition cursor-pointer ${
                                              pel.metode === mOpt
                                                ? 'bg-[#FCB040] text-[#263238] font-bold border border-[#FCB040] shadow-2xs'
                                                : 'bg-white hover:bg-[#FFF4E5] text-[#263238] border border-[#E5E7EB]'
                                            }`}
                                          >
                                            {mOpt}
                                          </button>
                                        ))}
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap gap-1">
                                      {[
                                        'Snare Pole (Tongkat Jerat)',
                                        'Snake Hook & Karung Rescue',
                                        'Kandang Perangkap (Box Trap)',
                                        'Jaring Rescue (Hand Net)',
                                        'Penangkapan Manual',
                                      ].map((mOpt) => (
                                        <button
                                          key={mOpt}
                                          type="button"
                                          onClick={() => handleUpdatePelumpuhanItem(pIdx, { metode: mOpt })}
                                          className={`px-1.5 py-0.5 rounded text-[10px] transition cursor-pointer ${
                                            pel.metode === mOpt
                                              ? 'bg-[#79CDD0] text-[#263238] font-bold border border-[#79CDD0]'
                                              : 'bg-[#F9FBFC] hover:bg-[#E8F7F7] text-[#263238] border border-[#E5E7EB]'
                                          }`}
                                        >
                                          {mOpt}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>

                                <div>
                                  <label className="text-[11px] font-bold text-[#263238] block mb-1">
                                    Status Akhir Satwa *
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="Status akhir satwa..."
                                    value={pel.status_akhir || ''}
                                    onChange={(e) => handleUpdatePelumpuhanItem(pIdx, { status_akhir: e.target.value })}
                                    className={`w-full border rounded-lg p-1.5 text-xs font-semibold ${
                                      !pel.status_akhir || pel.status_akhir === 'Perlu dilengkapi'
                                        ? 'border-[#FCB040] bg-[#FFF4E5] text-[#9A5B00]'
                                        : 'border-[#E5E7EB] bg-[#F9FBFC] text-[#263238]'
                                    }`}
                                  />
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {[
                                      'Diserahkan ke BKSDA',
                                      'Dilepasliarkan / Relokasi Aman',
                                      'Dimusnahkan',
                                      'Ditampung Sementara',
                                    ].map((sOpt) => (
                                      <button
                                        key={sOpt}
                                        type="button"
                                        onClick={() => handleUpdatePelumpuhanItem(pIdx, { status_akhir: sOpt })}
                                        className={`px-1.5 py-0.5 rounded text-[10px] transition cursor-pointer ${
                                          pel.status_akhir === sOpt
                                            ? 'bg-[#FCB040] text-[#263238] font-bold'
                                            : 'bg-[#F9FBFC] hover:bg-[#FFF4E5] text-[#263238] border border-[#E5E7EB]'
                                        }`}
                                      >
                                        {sOpt}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              {pel.item_satwa && pel.item_satwa.length > 0 && (
                                <div className="pt-2 border-t border-[#FCB040]/40 space-y-1.5">
                                  <span className="text-[10px] font-bold text-[#9A5B00] uppercase tracking-wider block">
                                    Rincian Spesies 5.2 Selective Lethal ({pel.item_satwa.length} Ragam Satwa):
                                  </span>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                    {pel.item_satwa.map((item, itIdx) => (
                                      <div
                                        key={itIdx}
                                        className="bg-white border border-[#E5E7EB] px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[11px]"
                                      >
                                        <div className="truncate">
                                          <span className="font-bold text-[#263238] block truncate">
                                            {item.jenis_satwa}
                                          </span>
                                          <span className="text-[10px] text-[#64748B] truncate block">
                                            {item.metode || 'Selective Lethal'}
                                          </span>
                                        </div>
                                        <span className="px-1.5 py-0.5 rounded bg-[#FFF4E5] text-[#9A5B00] font-extrabold text-[10px] flex-shrink-0">
                                          {item.jumlah} ekor
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <div className="flex items-center flex-wrap gap-1.5 pt-1 text-[10px]">
                                <span className="px-1.5 py-0.5 rounded-lg font-extrabold bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/40">
                                  Risiko Awal: {pel.risiko_awal || '16 - Extreme'}
                                </span>
                                <span className="text-[#64748B] font-bold">→</span>
                                <span className="px-1.5 py-0.5 rounded-lg font-extrabold bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50">
                                  Risiko Akhir: {pel.risiko_akhir || '6 - Medium'}
                                </span>
                                <span className="px-1.5 py-0.5 rounded-lg font-bold bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50 ml-auto">
                                  {pel.kriteria || 'Safe Condition'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* CARD 4: POPULASI BURUNG */}
                    <div className="bg-white rounded-2xl border border-[#79CDD0] p-3.5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-xl bg-[#E8F7F7] text-[#0E6B6E] flex items-center justify-center">
                            <Feather className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B6E] block">
                              4. Populasi Burung (Peak Count)
                            </span>
                            <span className="text-xs font-bold text-[#263238]">
                              {integratedResult.populasiBurung
                                ? `${integratedResult.populasiBurung.totalEkor} Ekor Teramati (${Object.keys(integratedResult.populasiBurung.speciesCounts).length} Jenis)`
                                : 'Nihil Pencatatan Populasi'}
                            </span>
                          </div>
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-xs text-[#64748B] font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={enablePopulasi}
                            onChange={(e) => setEnablePopulasi(e.target.checked)}
                            className="rounded border-[#E5E7EB] accent-[#0E6B6E]"
                          />
                          <span>Aktif</span>
                        </label>
                      </div>

                      {integratedResult.populasiBurung &&
                      Object.keys(integratedResult.populasiBurung.speciesCounts).length > 0 ? (
                        <div className="bg-[#F9FBFC] p-2.5 rounded-xl border border-[#E5E7EB] space-y-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[#64748B]">Slot Patroli:</span>
                            <span className="font-bold text-[#0E6B6E] bg-[#E8F7F7] border border-[#79CDD0]/50 px-2 py-0.5 rounded-lg">
                              {integratedResult.populasiBurung.shiftSlot}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {Object.entries(integratedResult.populasiBurung.speciesCounts).map(
                              ([sp, cnt]) => (
                                <span
                                  key={sp}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-semibold text-[#263238]"
                                >
                                  <span>{sp}:</span>
                                  <b className="text-[#0E6B6E]">{cnt} Ekor</b>
                                </span>
                              )
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 text-center text-xs text-[#64748B] bg-[#F9FBFC] rounded-xl border border-dashed border-[#E5E7EB]">
                          Tidak terdeteksi angka spesifik kawanan burung teramati
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Primary Save Action Button */}
                  <div className="pt-2">
                    <button
                      id="btn-confirm-save-integrated"
                      onClick={handleConfirmSaveIntegrated}
                      disabled={!integratedResult.timeStructure?.shiftType}
                      className={`w-full font-black py-3 px-5 rounded-xl shadow-sm flex items-center justify-center gap-2 text-sm transition ${
                        !integratedResult.timeStructure?.shiftType
                          ? 'bg-[#F5F7F9] text-[#64748B] border border-[#E5E7EB] cursor-not-allowed opacity-80'
                          : 'bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] cursor-pointer'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-5 h-5 ${
                          !integratedResult.timeStructure?.shiftType
                            ? 'text-[#64748B]'
                            : 'text-[#0E6B6E]'
                        }`}
                      />
                      <span>
                        {!integratedResult.timeStructure?.shiftType
                          ? '⚠️ Harap Pilih Jenis Dinas Terlebih Dahulu Sebelum Menyimpan'
                          : 'Simpan & Integrasikan ke Semua Modul Sekaligus (Harian + Pelumpuhan + Populasi + Pleton)'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SINGLE-MODULE PARSING */}
          {activeTab === 'single' && (
            <div className="space-y-4">
              <div className="bg-white p-3.5 rounded-xl border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-[#263238]">
                    Masukkan Catatan Lapangan Tunggal / Multi-Baris:
                  </label>
                  <span className="text-[11px] text-[#64748B]">
                    Deteksi per-kejadian untuk Wildlife Strike, Occurrence, atau Patroli
                  </span>
                </div>
                <textarea
                  id="smart-single-input-text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Contoh: Insiden Wildlife Strike jam 11:20 tanggal 2026-09-08 pesawat B737-800 di Runway 25R tertabrak 1 Kuntul. PIC: Bambang Sutedjo."
                  rows={4}
                  className="w-full border border-[#E5E7EB] bg-[#F9FBFC] rounded-xl p-3 text-xs text-[#263238] leading-relaxed focus:outline-none focus:border-[#79CDD0] focus:ring-2 focus:ring-[#79CDD0]/25 focus:bg-white"
                />
              </div>

              {/* Examples */}
              <div>
                <div className="text-[11px] font-semibold text-[#64748B] mb-1.5 flex items-center gap-1">
                  <Copy className="w-3 h-3 text-[#0E6B6E]" />
                  <span>Pilih Contoh Cepat:</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SINGLE_EXAMPLES.map((tpl, idx) => (
                    <button
                      key={idx}
                      onClick={() => setInputText(tpl.text)}
                      className="text-[11px] bg-white hover:bg-[#E8F7F7] text-[#263238] px-2.5 py-1 rounded-xl border border-[#E5E7EB] hover:border-[#79CDD0] transition text-left cursor-pointer"
                    >
                      {tpl.title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center flex-wrap gap-2">
                  <button
                    id="btn-process-single-gemini"
                    onClick={() => handleParseSingle(true)}
                    disabled={!inputText.trim() || isAiLoading}
                    className="bg-[#79CDD0] hover:bg-[#64bfc3] disabled:opacity-50 text-[#263238] font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                  >
                    {isAiLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#263238]" />
                    ) : (
                      <Bot className="w-3.5 h-3.5 text-[#263238]" />
                    )}
                    <span>{isAiLoading ? 'Menganalisis...' : '✨ Analisis Cerdas Gemini AI'}</span>
                  </button>

                  <button
                    id="btn-process-single-local"
                    onClick={() => handleParseSingle(false)}
                    disabled={!inputText.trim() || isAiLoading}
                    className="bg-white hover:bg-[#F9FBFC] text-[#263238] font-semibold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition border border-[#E5E7EB] cursor-pointer"
                  >
                    <Zap className="w-3 h-3 text-[#9A5B00]" />
                    <span>⚡ Pola Cepat</span>
                  </button>

                  {inputText && !isAiLoading && (
                    <button
                      onClick={() => {
                        setInputText('');
                        setSingleResults([]);
                        setAiNotice(null);
                      }}
                      className="text-xs text-[#64748B] hover:text-[#263238] px-3 py-2 rounded-xl hover:bg-white cursor-pointer ml-auto"
                    >
                      Bersihkan
                    </button>
                  )}
                </div>

                {isAiLoading && (
                  <div className="p-2.5 bg-[#E8F7F7] border border-[#79CDD0] rounded-xl flex items-center gap-2 text-xs text-[#263238] animate-pulse">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0E6B6E] flex-shrink-0" />
                    <span className="text-[11px] font-medium">Gemini 3.8 Flash sedang mendeteksi modul kejadian &amp; parameter...</span>
                  </div>
                )}
              </div>

              {/* Extraction Preview Cards */}
              {singleResults.length > 0 && (
                <div className="pt-3 border-t border-[#E5E7EB] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#263238] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#4A5D0E]" />
                      <span>Hasil Ekstraksi Otomatis ({singleResults.length} Data)</span>
                    </span>
                    {singleResults.length > 1 && (
                      <button
                        onClick={handleSaveAllSingle}
                        className="bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238] text-xs font-bold px-3 py-1.5 rounded-xl shadow-xs cursor-pointer transition"
                      >
                        Simpan Semua ke Sistem
                      </button>
                    )}
                  </div>

                  <div className="space-y-3">
                    {singleResults.map((item, idx) => (
                      <div
                        key={idx}
                        className="bg-white border border-[#E5E7EB] rounded-2xl p-4 text-xs space-y-2.5 relative hover:border-[#79CDD0] transition shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]"
                      >
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50 uppercase">
                              Modul: {item.targetModule}
                            </span>
                            <span className="text-[#64748B] text-[11px] font-medium">
                              {item.reason}
                            </span>
                          </div>
                          <button
                            onClick={() => handleSaveSingleResult(item)}
                            className="bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
                          >
                            <span>Konfirmasi &amp; Simpan</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Extracted Fields Matrix */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-[#F9FBFC] p-3 rounded-xl border border-[#E5E7EB]">
                          <div>
                            <span className="text-[10px] text-[#64748B] block">Tanggal &amp; Waktu</span>
                            <span className="font-semibold text-[#263238]">
                              {item.data.tanggal} {item.data.waktu}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-[#64748B] block">Zona / Lokasi</span>
                            <span className="font-semibold text-[#263238]">
                              {item.data.zona || item.data.lokasi || '-'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-[#64748B] block">Kriteria / Status</span>
                            <span className="font-semibold text-[#4A5D0E]">
                              {item.data.kriteria || 'Safe'} ({item.data.status || 'Closed'})
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-[#64748B] block">Skor Risiko (5x5)</span>
                            <span className="font-semibold text-[#263238]">
                              {item.data.risiko_awal} → {item.data.risiko_akhir}
                            </span>
                          </div>
                        </div>

                        {/* Observation & Action */}
                        <div className="text-[11px] text-[#64748B] bg-[#F9FBFC] p-2.5 rounded-xl border border-[#E5E7EB] space-y-1">
                          <div>
                            <b className="text-[#263238]">Temuan / Catatan:</b>{' '}
                            {item.data.temuan || item.data.jenis_satwa || item.rawText}
                          </div>
                          {item.data.tindak_lanjut && (
                            <div>
                              <b className="text-[#263238]">Tindak Lanjut:</b>{' '}
                              {item.data.tindak_lanjut}
                            </div>
                          )}
                          <div>
                            <b className="text-[#263238]">Petugas / PIC:</b>{' '}
                            {item.data.pic || item.data.petugas || item.data.personel}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: File Import */}
          {activeTab === 'file' && (
            <div className="space-y-4 py-4">
              <div className="border-2 border-dashed border-[#79CDD0] hover:border-[#0E6B6E] rounded-2xl p-8 text-center bg-white transition cursor-pointer relative shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <input
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileUpload}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                <FileSpreadsheet className="w-12 h-12 text-[#4A5D0E] mx-auto mb-3" />
                <h4 className="text-sm font-bold text-[#263238]">
                  Pilih atau Tarik File Excel Laporan (.xlsx)
                </h4>
                <p className="text-xs text-[#64748B] max-w-md mx-auto mt-1">
                  Mendukung template laporan bulanan resmi: Sheet 1.5 Kegiatan Harian, 1.6 Pelumpuhan, 1.8 Wildlife Strike, dan 1.10 Occurrence.
                </p>
                <button
                  type="button"
                  className="mt-4 inline-flex items-center gap-1.5 bg-[#79CDD0] text-[#263238] text-xs font-bold px-4 py-2 rounded-xl pointer-events-none"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Pilih File Dari Komputer</span>
                </button>
              </div>

              {importStatus && (
                <div className="bg-[#E8F7F7] border border-[#79CDD0] text-[#0E6B6E] p-3 rounded-xl text-xs flex items-center gap-2">
                  <Info className="w-4 h-4 flex-shrink-0" />
                  <span>{importStatus}</span>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Preset Sample Data */}
          {activeTab === 'sample' && (
            <div className="space-y-4 py-4">
              <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#FFF4E5] border border-[#FCB040]/50 text-[#9A5B00] flex items-center justify-center font-bold">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#263238]">
                      Muat Kumpulan Data Simulasi Bandara CGK
                    </h4>
                    <p className="text-xs text-[#64748B]">
                      Isi database dengan log lengkap patroli, kegiatan pelumpuhan, investigasi wildlife strike, dan populasi 33 spesies satwa liar.
                    </p>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    id="btn-load-sample-dataset"
                    onClick={() => {
                      onResetSampleData();
                      onClose();
                    }}
                    className="bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 transition shadow-xs cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Muat Data Standar Operasional Bandara</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

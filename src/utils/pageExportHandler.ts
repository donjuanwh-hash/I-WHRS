import * as XLSX from 'xlsx-js-style';
import {
  AppState,
  BULAN_ID,
  KegiatanHarian,
  KegiatanPelumpuhan,
  MonitoringHabitat,
  PetugasWildlife,
  PopulasiBurungRecord,
  SPECIES_LIST,
  UserAccountProfile,
  WildlifeOccurrence,
  WildlifeStrike,
  isMorningShift,
  normalizeShift,
} from '../types';
import {
  cleanSpeciesName,
  dailySpeciesCount,
  getMonthlyPeakCountSummary,
  getPelumpuhanCount,
  getPelumpuhanSummary,
  isDateInMonth,
} from './calculations';
import {
  styleWorksheetWithRiskMatrix,
  formatRiskCellDisplay,
} from './excelRiskStyler';
import {
  buildWorPdfViewModelFromHarian,
  computeUnifiedWorMetrics,
  formatShiftDisplay,
  formatShortDateIndo,
  renderWorOfficial2PageHtml,
} from './worObservationEngine';

const AIRPORT_NAME = 'PT Angkasa Pura Indonesia – Bandara Internasional Soekarno-Hatta (CGK)';
const UNIT_NAME = 'Unit Wildlife Hazard Management — Divisi ARFF Bandara Soekarno-Hatta';

/**
 * Format activeMonth (YYYY-MM) into friendly Indonesian string, e.g. "September 2026"
 */
export function formatMonthYearIndo(activeMonth: string): string {
  const [y, m] = (activeMonth || new Date().toISOString().slice(0, 7)).split('-');
  const monthIdx = Number(m) - 1;
  const monthName = BULAN_ID[monthIdx] || m;
  return `${monthName} ${y}`;
}

/**
 * Trigger hidden print iframe to generate PDF via browser print dialog
 */
export function printHtmlDocument(
  title: string,
  htmlBody: string,
  orientation: 'portrait' | 'landscape' = 'portrait'
) {
  // Remove any lingering print iframe
  const existingFrame = document.getElementById('print-service-iframe') as HTMLIFrameElement;
  if (existingFrame) {
    existingFrame.remove();
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'print-service-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    window.print();
    return;
  }

  // Copy stylesheets
  let headStyles = '';
  document.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
    headStyles += node.outerHTML + '\n';
  });

  const fullHtml = `
    <!DOCTYPE html>
    <html lang="id">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        ${headStyles}
        <style>
          @page {
            size: A4 ${orientation};
            margin: 8mm 8mm 10mm 8mm;
          }
          html, body {
            background-color: #ffffff !important;
            color: #0f172a !important;
            margin: 0 !important;
            padding: 0 !important;
            font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            width: 100% !important;
            font-size: 11px;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box !important;
          }
          table {
            border-collapse: collapse;
            width: 100%;
          }
          th, td {
            border: 1px solid #cbd5e1;
            padding: 5px 7px;
            font-size: 10px;
          }
          th {
            background-color: #f1f5f9 !important;
            color: #0f172a !important;
            font-weight: 700;
          }
          tr:nth-child(even) td {
            background-color: #f8fafc !important;
          }
          .page-break {
            page-break-before: always;
          }
          .avoid-break {
            page-break-inside: avoid;
          }
        </style>
      </head>
      <body>
        <div style="padding: 10px 14px;">
          ${htmlBody}
        </div>
      </body>
    </html>
  `;

  doc.open();
  doc.write(fullHtml);
  doc.close();

  iframe.onload = () => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (err) {
        console.error('Print iframe trigger error:', err);
        window.print();
      }
    }, 450);
  };

  // Fallback trigger if onload already fired
  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      // ignore
    }
  }, 900);
}

/**
 * Standard Kop Surat Bandara Soekarno-Hatta for HTML Print
 */
export function renderKopSuratHtml(docTitle: string, periodeStr: string, subtitle?: string): string {
  const datePrint = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return `
    <div style="border-bottom: 2.5px double #0f172a; padding-bottom: 10px; margin-bottom: 14px;">
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <div style="width: 40px; height: 40px; background: #0284c7; color: #ffffff; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 16px; border: 1.5px solid #0369a1;">
            CGK
          </div>
          <div>
            <div style="font-size: 13px; font-weight: 800; color: #0f172a; letter-spacing: 0.5px;">PT ANGKASA PURA INDONESIA</div>
            <div style="font-size: 11px; font-weight: 700; color: #0284c7;">DIVISI ARFF — BANDARA INTERNASIONAL SOEKARNO-HATTA (CGK)</div>
            <div style="font-size: 9.5px; color: #475569;">Unit Wildlife Hazard Management & Bird Strike Prevention</div>
          </div>
        </div>
        <div style="text-align: right; font-size: 9px; color: #475569; line-height: 1.35;">
          <div style="font-weight: 800; color: #0f172a; font-size: 9.5px;">DOKUMEN RESMI SISI UDARA</div>
          <div>Periode: <b>${periodeStr}</b></div>
          <div>Waktu Cetak: ${datePrint} WIB</div>
        </div>
      </div>
    </div>
    <div style="text-align: center; margin-bottom: 14px;">
      <div style="font-size: 14px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px;">${docTitle}</div>
      ${subtitle ? `<div style="font-size: 10.5px; color: #475569; font-weight: 600; margin-top: 2px;">${subtitle}</div>` : ''}
    </div>
  `;
}

/**
 * Standard Signature Block for HTML Print
 */
export function renderSignaturesHtml(): string {
  return `
    <div class="avoid-break" style="margin-top: 26px; display: flex; justify-content: center; align-items: center; padding: 0 20px;">
      <div style="text-align: center; width: 280px;">
        <div style="font-size: 10px; color: #475569; margin-bottom: 3px;">Dibuat & Divalidasi Oleh:</div>
        <div style="font-size: 11px; font-weight: 800; color: #0f172a;">Petugas Pelaksana Berdinas</div>
        <div style="height: 48px;"></div>
        <div style="border-top: 1px solid #64748b; width: 220px; margin: 0 auto; font-size: 9px; color: #64748b; padding-top: 3px;">
          Unit Wildlife Hazard Management Bandara Soekarno-Hatta
        </div>
      </div>
    </div>
  `;
}

/**
 * Build an Excel Workbook with standard top header & bottom signatures
 */
function createSingleSheetWorkbook(
  sheetName: string,
  docTitle: string,
  periodeStr: string,
  tableHeaders: string[],
  dataRows: (string | number | null | undefined)[][]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const aoa: (string | number | null | undefined)[][] = [
    [AIRPORT_NAME],
    [UNIT_NAME],
    [docTitle],
    [`PERIODE: ${periodeStr.toUpperCase()}`],
    [`WAKTU EKSPOR: ${new Date().toLocaleString('id-ID')} WIB`],
    [],
    tableHeaders,
  ];

  dataRows.forEach((r) => aoa.push(r));

  // Signatures at bottom
  aoa.push([]);
  aoa.push([]);
  const sigCol = Math.floor(tableHeaders.length / 2);
  const makeSigRow = (text: string) => {
    const r = new Array(tableHeaders.length).fill('');
    r[sigCol] = text;
    return r;
  };
  aoa.push(makeSigRow('Dibuat & Divalidasi Oleh,'));
  aoa.push(makeSigRow('Petugas Pelaksana Berdinas'));
  aoa.push([]);
  aoa.push([]);
  aoa.push([]);
  aoa.push(makeSigRow('( .................................... )'));
  aoa.push(makeSigRow('Unit Wildlife Hazard Management Bandara Soekarno-Hatta'));

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Apply automatic 5x5 Risk Matrix cell coloring and styling
  styleWorksheetWithRiskMatrix(ws, tableHeaders, 6, dataRows.length);

  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  return wb;
}

/* =========================================================================
   A. DATA MODULES (RAW TABLES): EXCEL & PDF
   ========================================================================= */

/**
 * Sort WOR Harian records chronologically so sequential document numbers are deterministic.
 */
function sortHarianChronological(records: KegiatanHarian[]): KegiatanHarian[] {
  return [...records].sort((a, b) => {
    const dateComp = (a.tanggal || '').localeCompare(b.tanggal || '');
    if (dateComp !== 0) return dateComp;
    const isMorningA = isMorningShift(a.shift);
    const isMorningB = isMorningShift(b.shift);
    if (isMorningA !== isMorningB) return isMorningA ? -1 : 1;
    if (a.jenis_patroli !== b.jenis_patroli) {
      if (a.jenis_patroli === 'Patroli Awal') return -1;
      if (b.jenis_patroli === 'Patroli Awal') return 1;
    }
    const timeComp = (a.waktu_mulai || a.waktu || '').localeCompare(b.waktu_mulai || b.waktu || '');
    if (timeComp !== 0) return timeComp;
    if (a.nomor && b.nomor) return a.nomor.localeCompare(b.nomor, undefined, { numeric: true });
    return (a.id || '').localeCompare(b.id || '', undefined, { numeric: true });
  });
}

export function resolveWorSequentialNumberForHarian(
  record: KegiatanHarian,
  indexInSortedPeriod: number
): string {
  const existing = (record.nomor || '').trim();
  if (existing.toUpperCase().startsWith('WHU/')) return existing;
  const tanggal = record.tanggal || new Date().toISOString().slice(0, 10);
  const [y, m] = tanggal.split('-');
  const year = y || String(new Date().getFullYear());
  const month = m || String(new Date().getMonth() + 1).padStart(2, '0');
  const seq = String(indexInSortedPeriod + 1).padStart(4, '0');
  return `WHU/PATROL/${year}/${month}/${seq}`;
}

/**
 * 1. Kegiatan Harian (Patroli WOR) — unified calculation via computeUnifiedWorMetrics
 */
export function exportHarianToExcel(records: KegiatanHarian[], activeMonth: string) {
  const filtered = sortHarianChronological(
    records.filter((r) => isDateInMonth(r.tanggal, activeMonth))
  );
  const periodeStr = formatMonthYearIndo(activeMonth);
  const headers = [
    'No',
    'No. Dokumen',
    'Tanggal',
    'Waktu Patroli',
    'Durasi (mnt)',
    'Shift',
    'Jenis Patroli',
    'Cuaca / Suhu',
    'Rute Area Patroli',
    'Fokus Grid',
    'Total Populasi (ekor)',
    'Zona Terisi',
    'Sebaran Spesies',
    'Z1',
    'Z2',
    'Z3',
    'Z4',
    'Z5',
    'Z6',
    'Hasil Inspeksi / Temuan',
    'Nilai Risiko Sebelum Tindak Lanjut (Inherent Risk / Initial Risk)',
    'Tindak Lanjut & Mitigasi',
    'Kriteria',
    'Nilai Risiko Sesudah Tindak Lanjut (Residual Risk)',
    'Status',
    'Pleton',
    'PIC / Petugas',
  ];

  const globalSpeciesMap = new Map<
    string,
    {
      spesies: string;
      totalEkor: number;
      byZone: Record<'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5' | 'Z6', number>;
    }
  >();

  let grandTotalEkor = 0;

  const rows = filtered.map((r, idx) => {
    const metrics = computeUnifiedWorMetrics(r);
    const docNum = resolveWorSequentialNumberForHarian(r, idx);
    grandTotalEkor += metrics.totalPopulasiTeramati;

    for (const sp of metrics.recapSpecies) {
      let acc = globalSpeciesMap.get(sp.speciesKey);
      if (!acc) {
        acc = {
          spesies: sp.spesies,
          totalEkor: 0,
          byZone: { Z1: 0, Z2: 0, Z3: 0, Z4: 0, Z5: 0, Z6: 0 },
        };
        globalSpeciesMap.set(sp.speciesKey, acc);
      }
      acc.totalEkor += sp.totalEkor;
      (['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'] as const).forEach((zc) => {
        acc!.byZone[zc] += sp.byZone[zc] || 0;
      });
    }

    const mulai = (r.waktu_mulai || r.waktu || '').trim();
    const selesai = (r.waktu_selesai || '').trim();
    const waktuStr = mulai && selesai ? `${mulai} – ${selesai} WIB` : mulai ? `${mulai} WIB` : '-';
    const cuacaStr = [r.cuaca?.trim(), r.suhu?.trim()].filter(Boolean).join(' / ') || '-';
    const sebaranStr =
      metrics.recapSpecies.length > 0
        ? metrics.recapSpecies.map((s) => `${s.spesies}: ${s.totalEkor} (${s.sebaranZona})`).join('; ')
        : 'Nihil temuan';
    const zoneCells = metrics.zones.map((z) =>
      z.statusPengamatan === 'Ada temuan'
        ? `${z.subtotalEkor} ekor`
        : z.statusPengamatan
    );

    return [
      idx + 1,
      docNum,
      r.tanggal,
      waktuStr,
      r.durasi_menit ?? '-',
      formatShiftDisplay(r.shift),
      r.jenis_patroli || 'Patroli Awal',
      cuacaStr,
      r.rute_area || r.zona || '-',
      r.fokus_grid || r.subarea_name || '-',
      metrics.totalPopulasiTeramati,
      `${metrics.filledZoneCount}/6`,
      sebaranStr,
      ...zoneCells,
      r.temuan || '-',
      formatRiskCellDisplay(r.risiko_awal, r.risiko_awal_p, r.risiko_awal_s),
      r.rencana_mitigasi || r.tindak_lanjut || '-',
      r.kriteria,
      formatRiskCellDisplay(r.risiko_akhir, r.risiko_akhir_p, r.risiko_akhir_s),
      r.status,
      r.pleton || '-',
      r.pic || '-',
    ];
  });

  const wb = createSingleSheetWorkbook(
    'Patroli Harian WOR',
    'LAPORAN RESMI PATROLI HARIAN SISI UDARA (WOR)',
    periodeStr,
    headers,
    rows
  );

  // Append Cross-Zone Species Recap Sheet using identical shared totals
  const recapHeaders = ['No', 'Jenis Satwa', 'Total (ekor)', 'Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Sebaran Zona'];
  const zoneOrder = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'] as const;
  const recapRows: (string | number)[][] = Array.from(globalSpeciesMap.values())
    .sort((a, b) => b.totalEkor - a.totalEkor || a.spesies.localeCompare(b.spesies, 'id'))
    .map((entry, idx) => {
      const sebaran = zoneOrder
        .filter((zc) => entry.byZone[zc] > 0)
        .map((zc) => `${zc} (${entry.byZone[zc]})`)
        .join(', ');
      return [
        idx + 1,
        entry.spesies,
        entry.totalEkor,
        entry.byZone.Z1,
        entry.byZone.Z2,
        entry.byZone.Z3,
        entry.byZone.Z4,
        entry.byZone.Z5,
        entry.byZone.Z6,
        sebaran || '-',
      ];
    });
  recapRows.push([
    'TOTAL',
    'Total Populasi Teramati (Periode Aktif)',
    grandTotalEkor,
    ...zoneOrder.map((zc) =>
      Array.from(globalSpeciesMap.values()).reduce((s, e) => s + e.byZone[zc], 0)
    ),
    `${filtered.length} sesi WOR`,
  ]);

  const recapAoa: (string | number)[][] = [
    [AIRPORT_NAME],
    [UNIT_NAME],
    ['REKAPITULASI SPESIES LINTAS ZONA WOR (Z1–Z6)'],
    [`PERIODE: ${periodeStr.toUpperCase()}`],
    [],
    recapHeaders,
    ...recapRows,
  ];
  const recapWs = XLSX.utils.aoa_to_sheet(recapAoa);
  styleWorksheetWithRiskMatrix(recapWs, recapHeaders, 5, recapRows.length);
  XLSX.utils.book_append_sheet(wb, recapWs, 'Rekap Spesies WOR');

  XLSX.writeFile(wb, `WHMU_WOR_Patroli_Harian_${activeMonth}.xlsx`);
}

export function exportHarianToPdf(
  records: KegiatanHarian[],
  activeMonth: string,
  options?: {
    officers?: PetugasWildlife[];
    currentUserProfile?: UserAccountProfile | null;
  }
) {
  const filtered = sortHarianChronological(
    records.filter((r) => isDateInMonth(r.tanggal, activeMonth))
  );
  const periodeStr = formatMonthYearIndo(activeMonth);
  const printDateWib = formatShortDateIndo(new Date().toISOString().slice(0, 10));
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const logoUrl = `${origin}/assets/aistudio/Logo_WHMS_dengan_Siluet_Satwa_liar-dikompresi_98931e87.jpg`;

  const pagesHtml =
    filtered.length > 0
      ? filtered
          .map((r, idx) => {
            const docNum = resolveWorSequentialNumberForHarian(r, idx);
            const vm = buildWorPdfViewModelFromHarian(r, docNum, {
              officers: options?.officers,
              currentUserProfile: options?.currentUserProfile,
              printDateWib,
            });
            return renderWorOfficial2PageHtml(vm, logoUrl);
          })
          .join('')
      : `
        <div class="whu-a4-page" style="padding:18mm;text-align:center;font-family:ui-sans-serif,system-ui,sans-serif;color:#475569;">
          <h2 style="font-size:14px;font-weight:800;color:#0f172a;">WOR — WILDLIFE OBSERVATION REPORT</h2>
          <p style="font-size:11px;margin-top:8px;">Tidak ada data Patroli Harian (WOR) pada periode ${periodeStr}.</p>
        </div>
      `;

  const existingFrame = document.getElementById('print-service-iframe') as HTMLIFrameElement | null;
  if (existingFrame) existingFrame.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'print-service-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    window.print();
    return;
  }

  const fullHtml = `
    <!DOCTYPE html>
    <html lang="id">
      <head>
        <meta charset="utf-8" />
        <title>WOR Patroli Harian - ${periodeStr}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 6mm;
          }
          html, body {
            margin: 0;
            padding: 0;
            background: #ffffff;
            color: #0f172a;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .whu-a4-page {
            border: none !important;
            margin: 0 auto !important;
            width: 198mm !important;
            min-height: 280mm !important;
            max-height: 284mm !important;
          }
          .whu-a4-page:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }
        </style>
      </head>
      <body>
        ${pagesHtml}
      </body>
    </html>
  `;

  doc.open();
  doc.write(fullHtml);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.error('Print iframe trigger error:', err);
      window.print();
    }
  }, 400);
}

/**
 * 2. Kegiatan Pelumpuhan Selektif (Selective Lethal Control)
 */
export function exportPelumpuhanToExcel(records: KegiatanPelumpuhan[], activeMonth: string) {
  const filtered = records.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const periodeStr = formatMonthYearIndo(activeMonth);
  const headers = [
    'No',
    'Tanggal',
    'Shift',
    'Jenis Patroli',
    'Lokasi Kejadian',
    'Jenis Satwa (Spesies)',
    'Jumlah (Ekor)',
    'Metode Pelumpuhan',
    'Status Akhir Satwa',
    'Status Kelengkapan',
    'Nilai Risiko Sebelum Tindak Lanjut (Inherent Risk / Initial Risk)',
    'Tindak Lanjut & Evakuasi',
    'Nilai Risiko Sesudah Tindak Lanjut (Residual Risk)',
    'Status',
    'Pleton',
    'Petugas Pelaksana',
  ];
  const rows = filtered.map((r, idx) => {
    const count = getPelumpuhanCount(r);
    const sp = cleanSpeciesName(r.jenis_satwa);
    const metode = r.metode || (r.item_satwa && r.item_satwa[0]?.metode) || 'Perlu dilengkapi';
    const statusAkhir = r.status_akhir || (r.item_satwa && r.item_satwa[0]?.status_akhir) || 'Perlu dilengkapi';
    const kelengkapan = r.perlu_dilengkapi || metode === 'Perlu dilengkapi' || statusAkhir === 'Perlu dilengkapi' ? 'Perlu Dilengkapi' : 'Lengkap';
    return [
      idx + 1,
      r.tanggal,
      normalizeShift(r.shift),
      r.jenis_patroli || 'Patroli Awal',
      r.lokasi,
      sp,
      count,
      metode,
      statusAkhir,
      kelengkapan,
      formatRiskCellDisplay(r.risiko_awal, r.risiko_awal_p, r.risiko_awal_s),
      r.tindak_lanjut,
      formatRiskCellDisplay(r.risiko_akhir, r.risiko_akhir_p, r.risiko_akhir_s),
      r.status,
      r.pleton || '-',
      r.petugas || '-',
    ];
  });
  const wb = createSingleSheetWorkbook('Kegiatan Pelumpuhan', 'LAPORAN KEGIATAN PELUMPUHAN SELEKTIF (SELECTIVE LETHAL CONTROL)', periodeStr, headers, rows);
  XLSX.writeFile(wb, `WHMU_Kegiatan_Pelumpuhan_${activeMonth}.xlsx`);
}

export function exportPelumpuhanToPdf(records: KegiatanPelumpuhan[], activeMonth: string) {
  const filtered = records.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const periodeStr = formatMonthYearIndo(activeMonth);
  const summary = getPelumpuhanSummary(filtered);

  const tableRowsHtml = filtered
    .map((r, idx) => {
      const count = getPelumpuhanCount(r);
      const sp = cleanSpeciesName(r.jenis_satwa);
      const metode = r.metode || (r.item_satwa && r.item_satwa[0]?.metode) || 'Perlu dilengkapi';
      const statusAkhir = r.status_akhir || (r.item_satwa && r.item_satwa[0]?.status_akhir) || 'Perlu dilengkapi';
      const isIncomplete = r.perlu_dilengkapi || metode === 'Perlu dilengkapi' || statusAkhir === 'Perlu dilengkapi';

      return `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td style="white-space: nowrap;">${r.tanggal}</td>
        <td><b>${normalizeShift(r.shift)}</b><br/><span style="font-size: 8.5px; color: #475569;">${r.jenis_patroli || 'Patroli Awal'}</span></td>
        <td>${r.lokasi}</td>
        <td><b>${sp}</b>${isIncomplete ? '<br/><span style="color: #b45309; font-size: 8.5px; font-weight: 700;">⚠️ Data Perlu Dilengkapi</span>' : ''}</td>
        <td style="text-align: center; font-weight: 800; font-size: 11px;">${count}</td>
        <td>${metode}</td>
        <td>${statusAkhir}</td>
        <td style="text-align: center;">${r.risiko_awal}</td>
        <td>${r.tindak_lanjut}</td>
        <td style="text-align: center;">${r.status}</td>
        <td><b>${r.pleton || '-'}</b><br/><span style="font-size: 8.5px; color: #475569;">${r.petugas || '-'}</span></td>
      </tr>
    `;
    })
    .join('');

  const bodyHtml = `
    ${renderKopSuratHtml(
      'LAPORAN KEGIATAN PELUMPUHAN SELEKTIF (SELECTIVE LETHAL CONTROL)',
      periodeStr,
      `Akumulasi: ${summary.totalEkor} Ekor Satwa Dilumpuhkan dari ${summary.totalKegiatan} Kegiatan Tindakan Fisik`
    )}
    <div style="display: flex; gap: 12px; margin-bottom: 12px;">
      <div style="flex: 1; padding: 7px 10px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 4px;">
        <span style="font-size: 9px; color: #92400e; font-weight: 700; text-transform: uppercase;">Total Satwa Dilumpuhkan:</span>
        <div style="font-size: 16px; font-weight: 900; color: #78350f;">${summary.totalEkor} Ekor</div>
      </div>
      <div style="flex: 1; padding: 7px 10px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 4px;">
        <span style="font-size: 9px; color: #166534; font-weight: 700; text-transform: uppercase;">Total Kegiatan Fisik:</span>
        <div style="font-size: 16px; font-weight: 900; color: #14532d;">${summary.totalKegiatan} Sesi</div>
      </div>
      <div style="flex: 2; padding: 7px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px;">
        <span style="font-size: 9px; color: #475569; font-weight: 700; text-transform: uppercase;">Ragam Spesies Utama:</span>
        <div style="font-size: 10px; color: #0f172a; margin-top: 2px;">
          ${summary.speciesBreakdown.slice(0, 4).map((s) => `<b>${s.species}</b> (${s.ekor} ekor)`).join(', ') || 'Nihil'}
        </div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width: 25px; text-align: center;">No</th>
          <th style="width: 65px;">Tanggal</th>
          <th style="width: 95px;">Shift & Patroli</th>
          <th style="width: 90px;">Lokasi Kejadian</th>
          <th style="width: 100px;">Jenis Satwa (Spesies)</th>
          <th style="width: 45px; text-align: center;">Jumlah</th>
          <th style="width: 110px;">Metode Pelumpuhan</th>
          <th style="width: 95px;">Status Akhir</th>
          <th style="width: 60px; text-align: center;">Risiko Awal</th>
          <th>Tindak Lanjut & Evakuasi</th>
          <th style="width: 45px; text-align: center;">Status</th>
          <th style="width: 95px;">Petugas Pelaksana</th>
        </tr>
      </thead>
      <tbody>
        ${filtered.length > 0 ? tableRowsHtml : `<tr><td colspan="12" style="text-align: center; color: #64748b; padding: 18px;">Nihil tindakan pelumpuhan selektif pada periode ${periodeStr}.</td></tr>`}
      </tbody>
    </table>
    ${renderSignaturesHtml()}
  `;

  printHtmlDocument(`Kegiatan Pelumpuhan - ${periodeStr}`, bodyHtml, 'landscape');
}

/**
 * 3. Populasi Burung & Satwa Liar (Daily Peak Count Matrix)
 */
export function exportPopulasiToExcel(records: PopulasiBurungRecord[], activeMonth: string) {
  const filtered = records.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const periodeStr = formatMonthYearIndo(activeMonth);
  const summary = getMonthlyPeakCountSummary(records, activeMonth);

  // Group by date
  const groupedByDate: Record<string, Record<string, number>> = {};
  filtered.forEach((r) => {
    if (!groupedByDate[r.tanggal]) groupedByDate[r.tanggal] = {};
    Object.entries(r.counts || {}).forEach(([sp, counts]) => {
      const spName = sp.toUpperCase().trim();
      const val = dailySpeciesCount(sp, counts) || 0;
      groupedByDate[r.tanggal][spName] = Math.max(groupedByDate[r.tanggal][spName] || 0, val);
    });
  });

  const sortedDates = Object.keys(groupedByDate).sort();
  const headers = ['No', 'Tanggal', ...SPECIES_LIST, 'Max Count Harian'];

  const rows = sortedDates.map((tgl, idx) => {
    let dayMax = 0;
    const spRow = SPECIES_LIST.map((sp) => {
      const val = groupedByDate[tgl][sp] || 0;
      dayMax += val;
      return val > 0 ? val : 0;
    });
    return [idx + 1, tgl, ...spRow, dayMax];
  });

  // Footer row: Monthly Peak Count for each species
  const peakRow = [
    'PEAK',
    'Akumulasi Peak Count Bulanan',
    ...SPECIES_LIST.map((sp) => summary.speciesStats.find((s) => s.species.toUpperCase() === sp.toUpperCase())?.maxCount || 0),
    summary.totalMonthlyMaxCount,
  ];
  rows.push(peakRow);

  const wb = createSingleSheetWorkbook('Populasi Burung', 'REKAPITULASI POPULASI SATWA LIAR (PEAK COUNT BULANAN)', periodeStr, headers, rows);
  XLSX.writeFile(wb, `WHMU_Populasi_Burung_${activeMonth}.xlsx`);
}

export function exportPopulasiToPdf(records: PopulasiBurungRecord[], activeMonth: string) {
  const filtered = records.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const periodeStr = formatMonthYearIndo(activeMonth);
  const summary = getMonthlyPeakCountSummary(records, activeMonth);

  // Group by date
  const groupedByDate: Record<string, Record<string, number>> = {};
  filtered.forEach((r) => {
    if (!groupedByDate[r.tanggal]) groupedByDate[r.tanggal] = {};
    Object.entries(r.counts || {}).forEach(([sp, counts]) => {
      const spName = sp.toUpperCase().trim();
      const val = dailySpeciesCount(sp, counts) || 0;
      groupedByDate[r.tanggal][spName] = Math.max(groupedByDate[r.tanggal][spName] || 0, val);
    });
  });

  const sortedDates = Object.keys(groupedByDate).sort();

  // Highlight top 12 most observed species to fit portrait/landscape cleanly
  const topSpecies = SPECIES_LIST.slice(0, 12);

  const tableRowsHtml = sortedDates
    .map((tgl, idx) => {
      let dayTotal = 0;
      const cells = topSpecies
        .map((sp) => {
          const val = groupedByDate[tgl][sp] || 0;
          dayTotal += val;
          return `<td style="text-align: center; ${val > 0 ? 'font-weight: 700; color: #0f172a;' : 'color: #94a3b8;'}">${val > 0 ? val : '-'}</td>`;
        })
        .join('');

      return `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td style="white-space: nowrap; font-weight: 600;">${tgl}</td>
        ${cells}
        <td style="text-align: center; font-weight: 800; background-color: #f1f5f9;">${dayTotal}</td>
      </tr>
    `;
    })
    .join('');

  const footerCells = topSpecies
    .map((sp) => {
      const val = summary.speciesStats.find((s) => s.species.toUpperCase() === sp.toUpperCase())?.maxCount || 0;
      return `<td style="text-align: center; font-weight: 800; color: #0369a1;">${val}</td>`;
    })
    .join('');

  const bodyHtml = `
    ${renderKopSuratHtml(
      'MATRIKS REKAPITULASI POPULASI SATWA LIAR (PEAK COUNT BULANAN)',
      periodeStr,
      `Akumulasi Satwa Teramati: ${summary.totalMonthlyMaxCount} Ekor (Rata-rata Harian: ${summary.averageDailyBirds} Ekor/Hari)`
    )}
    <table>
      <thead>
        <tr>
          <th style="width: 25px; text-align: center;">No</th>
          <th style="width: 75px;">Tanggal</th>
          ${topSpecies.map((s) => `<th style="font-size: 8.5px; text-align: center;">${s}</th>`).join('')}
          <th style="width: 60px; text-align: center;">Max Harian</th>
        </tr>
      </thead>
      <tbody>
        ${sortedDates.length > 0 ? tableRowsHtml : `<tr><td colspan="${topSpecies.length + 3}" style="text-align: center; color: #64748b; padding: 18px;">Tidak ada data populasi satwa liar pada periode ${periodeStr}.</td></tr>`}
      </tbody>
      <tfoot>
        <tr style="background-color: #e0f2fe; border-top: 2px solid #0284c7;">
          <td colspan="2" style="font-weight: 800; text-align: right; color: #0369a1;">AKUMULASI PEAK COUNT:</td>
          ${footerCells}
          <td style="text-align: center; font-weight: 900; color: #0369a1; font-size: 11px;">${summary.totalMonthlyMaxCount}</td>
        </tr>
      </tfoot>
    </table>
    ${renderSignaturesHtml()}
  `;

  printHtmlDocument(`Populasi Satwa Liar - ${periodeStr}`, bodyHtml, 'landscape');
}

/**
 * 4. Petugas & Pleton (Personnel & Squad Roster)
 */
export function exportOfficersToExcel(officers: PetugasWildlife[], activeMonth: string = new Date().toISOString().slice(0, 7)) {
  const periodeStr = formatMonthYearIndo(activeMonth);
  const headers = ['No', 'Nama Personel', 'Pleton / Regu', 'Jabatan', 'Peran', 'Status Keaktifan'];
  const rows = officers.map((o, idx) => [
    idx + 1,
    o.nama,
    o.pleton,
    o.jabatan || 'Patrol Officer',
    o.role === 'admin' ? 'Administrator' : o.role === 'supervisor' ? 'Supervisor' : 'Petugas',
    o.isActive !== false && o.accountStatus !== 'nonaktif' ? 'Aktif' : 'Non-Aktif',
  ]);
  const wb = createSingleSheetWorkbook('Petugas & Pleton', 'DAFTAR PERSONEL & ROSTER PLETON UNIT WILDLIFE HAZARD', periodeStr, headers, rows);
  XLSX.writeFile(wb, `WHMU_Petugas_Pleton_${activeMonth}.xlsx`);
}

export function exportOfficersToPdf(officers: PetugasWildlife[], activeMonth: string = new Date().toISOString().slice(0, 7)) {
  const periodeStr = formatMonthYearIndo(activeMonth);
  const tableRowsHtml = officers
    .map(
      (o, idx) => `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td style="font-weight: 700;">${o.nama}</td>
        <td><b>${o.pleton}</b></td>
        <td>${o.jabatan || 'Patrol Officer'}</td>
        <td style="text-align: center; font-weight: 700; color: ${o.isActive !== false && o.accountStatus !== 'nonaktif' ? '#15803d' : '#b91c1c'};">${o.isActive !== false && o.accountStatus !== 'nonaktif' ? 'Aktif' : 'Non-Aktif'}</td>
      </tr>
    `
    )
    .join('');

  const bodyHtml = `
    ${renderKopSuratHtml('DAFTAR PERSONEL & ROSTER PLETON UNIT WILDLIFE HAZARD', periodeStr, `Total: ${officers.length} Personel Terdaftar`)}
    <table>
      <thead>
        <tr>
          <th style="width: 30px; text-align: center;">No</th>
          <th>Nama Personel</th>
          <th style="width: 150px;">Pleton / Regu</th>
          <th style="width: 170px;">Jabatan</th>
          <th style="width: 90px; text-align: center;">Status</th>
        </tr>
      </thead>
      <tbody>
        ${tableRowsHtml}
      </tbody>
    </table>
    ${renderSignaturesHtml()}
  `;

  printHtmlDocument(`Petugas & Pleton - ${periodeStr}`, bodyHtml, 'portrait');
}

/**
 * 5. Wildlife Strike (Investigasi Tabrakan Satwa)
 */
export function exportStrikeToExcel(records: WildlifeStrike[], activeMonth: string) {
  const filtered = records.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const periodeStr = formatMonthYearIndo(activeMonth);
  const headers = [
    'No',
    'Nomor Laporan',
    'Tanggal & Waktu',
    'Fase Penerbangan',
    'Maskapai & Tipe Pesawat',
    'Runway / Lokasi',
    'Jenis Satwa',
    'Tingkat Kerusakan',
    'Tindakan Awal & Investigasi',
    'Personel Investigasi',
  ];
  const rows = filtered.map((r, idx) => [
    idx + 1,
    r.nomor || '-',
    `${r.tanggal} ${r.waktu || ''}`.trim(),
    r.fase || '-',
    `${r.maskapai || '-'} (${r.aircraft_type || '-'})`,
    r.runway || '-',
    r.jenis_satwa || '-',
    r.kerusakan || 'No',
    r.tindakan_awal || '-',
    r.personel || '-',
  ]);
  const wb = createSingleSheetWorkbook('Wildlife Strike', 'LAPORAN INVESTIGASI WILDLIFE STRIKE (ICAO IBIS)', periodeStr, headers, rows);
  XLSX.writeFile(wb, `WHMU_Wildlife_Strike_${activeMonth}.xlsx`);
}

export function exportStrikeToPdf(records: WildlifeStrike[], activeMonth: string) {
  const filtered = records.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const periodeStr = formatMonthYearIndo(activeMonth);
  const tableRowsHtml = filtered
    .map(
      (r, idx) => `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td style="font-weight: 700; white-space: nowrap;">${r.nomor || '-'}</td>
        <td style="white-space: nowrap;">${r.tanggal}<br/><span style="font-size: 8.5px; color: #64748b;">${r.waktu || '-'} WIB</span></td>
        <td><b>${r.maskapai || '-'}</b><br/><span style="font-size: 8.5px; color: #475569;">${r.aircraft_type || '-'}</span></td>
        <td>${r.runway || '-'}<br/><span style="font-size: 8.5px; color: #0284c7; font-weight: 600;">${r.fase || '-'}</span></td>
        <td><b>${r.jenis_satwa || '-'}</b></td>
        <td style="text-align: center; font-weight: 800; color: ${r.kerusakan === 'Yes' ? '#b91c1c' : '#15803d'};">${r.kerusakan || 'No'}</td>
        <td>${r.tindakan_awal || '-'}</td>
        <td>${r.personel || '-'}</td>
      </tr>
    `
    )
    .join('');

  const bodyHtml = `
    ${renderKopSuratHtml('LAPORAN INVESTIGASI WILDLIFE STRIKE (ICAO IBIS)', periodeStr, `Total: ${filtered.length} Kejadian Wildlife Strike Teridentifikasi`)}
    <table>
      <thead>
        <tr>
          <th style="width: 25px; text-align: center;">No</th>
          <th style="width: 80px;">Nomor Laporan</th>
          <th style="width: 75px;">Tanggal & Waktu</th>
          <th style="width: 120px;">Pesawat & Maskapai</th>
          <th style="width: 90px;">Runway & Fase</th>
          <th style="width: 100px;">Jenis Satwa</th>
          <th style="width: 60px; text-align: center;">Kerusakan</th>
          <th>Tindakan Awal & Investigasi</th>
          <th style="width: 90px;">Personel</th>
        </tr>
      </thead>
      <tbody>
        ${filtered.length > 0 ? tableRowsHtml : `<tr><td colspan="9" style="text-align: center; color: #64748b; padding: 18px;">Nihil kejadian Wildlife Strike pada periode ${periodeStr}.</td></tr>`}
      </tbody>
    </table>
    ${renderSignaturesHtml()}
  `;

  printHtmlDocument(`Wildlife Strike - ${periodeStr}`, bodyHtml, 'landscape');
}

/**
 * 6. Wildlife Occurrence (Penampakan Hazard Sisi Udara)
 */
export function exportOccurrenceToExcel(records: WildlifeOccurrence[], activeMonth: string) {
  const filtered = records.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const periodeStr = formatMonthYearIndo(activeMonth);
  const headers = [
    'No',
    'Nomor Laporan',
    'Tanggal & Waktu',
    'Sumber Informasi',
    'Jenis & Jumlah Satwa',
    'Lokasi Hazard',
    'Tindakan Mitigasi',
    'Hasil Tindakan',
    'Personel',
  ];
  const rows = filtered.map((r, idx) => [
    idx + 1,
    r.nomor || '-',
    `${r.tanggal} ${r.waktu || ''}`.trim(),
    r.sumber || '-',
    `${r.jenis || '-'} (${r.jumlah || '-'})`,
    r.lokasi || '-',
    r.tindakan || '-',
    r.hasil || '-',
    r.personel || '-',
  ]);
  const wb = createSingleSheetWorkbook('Wildlife Occurrence', 'LAPORAN WILDLIFE OCCURRENCE (PENAMPAKAN HAZARD SISI UDARA)', periodeStr, headers, rows);
  XLSX.writeFile(wb, `WHMU_Wildlife_Occurrence_${activeMonth}.xlsx`);
}

export function exportOccurrenceToPdf(records: WildlifeOccurrence[], activeMonth: string) {
  const filtered = records.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const periodeStr = formatMonthYearIndo(activeMonth);
  const tableRowsHtml = filtered
    .map(
      (r, idx) => `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td style="font-weight: 700; white-space: nowrap;">${r.nomor || '-'}</td>
        <td style="white-space: nowrap;">${r.tanggal}<br/><span style="font-size: 8.5px; color: #64748b;">${r.waktu || '-'} WIB</span></td>
        <td>${r.sumber || '-'}</td>
        <td><b>${r.jenis || '-'}</b><br/><span style="font-size: 8.5px; color: #475569;">Jumlah: ${r.jumlah || '-'}</span></td>
        <td>${r.lokasi || '-'}</td>
        <td>${r.tindakan || '-'}</td>
        <td>${r.hasil || '-'}</td>
        <td>${r.personel || '-'}</td>
      </tr>
    `
    )
    .join('');

  const bodyHtml = `
    ${renderKopSuratHtml('LAPORAN WILDLIFE OCCURRENCE (PENAMPAKAN HAZARD SISI UDARA)', periodeStr, `Total: ${filtered.length} Laporan Penampakan Hazard`)}
    <table>
      <thead>
        <tr>
          <th style="width: 25px; text-align: center;">No</th>
          <th style="width: 80px;">Nomor Laporan</th>
          <th style="width: 75px;">Tanggal & Waktu</th>
          <th style="width: 100px;">Sumber Informasi</th>
          <th style="width: 110px;">Jenis & Jumlah Satwa</th>
          <th style="width: 90px;">Lokasi Hazard</th>
          <th>Tindakan Mitigasi</th>
          <th>Hasil Tindakan</th>
          <th style="width: 80px;">Personel</th>
        </tr>
      </thead>
      <tbody>
        ${filtered.length > 0 ? tableRowsHtml : `<tr><td colspan="9" style="text-align: center; color: #64748b; padding: 18px;">Nihil laporan Wildlife Occurrence pada periode ${periodeStr}.</td></tr>`}
      </tbody>
    </table>
    ${renderSignaturesHtml()}
  `;

  printHtmlDocument(`Wildlife Occurrence - ${periodeStr}`, bodyHtml, 'landscape');
}

/**
 * 7. Monitoring Habitat
 */
export function exportHabitatToExcel(records: MonitoringHabitat[], activeMonth: string) {
  const filtered = records.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const periodeStr = formatMonthYearIndo(activeMonth);
  const headers = [
    'No',
    'Nomor Laporan',
    'Tanggal',
    'Kategori Temuan',
    'Lokasi Habitat / Sektor Area',
    'Koordinat GPS',
    'Luas / Jumlah',
    'Status Kondisi',
    'Catatan Dokumentasi & Vegetasi',
    'Personel Inspeksi',
  ];
  const rows = filtered.map((r, idx) => [
    idx + 1,
    r.nomor || '-',
    r.tanggal,
    r.kategori === 'sarang_satwa' ? 'Sarang Satwa' : r.kategori === 'vegetasi_tinggi' ? 'Vegetasi Rumput' : 'Genangan Air',
    r.lokasi || '-',
    r.latitude && r.longitude ? `${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}` : '-',
    r.luas || '-',
    r.kondisi || 'Aktif',
    r.dokumentasi || '-',
    r.personel || '-',
  ]);
  const wb = createSingleSheetWorkbook('Monitoring Habitat', 'LAPORAN MONITORING HABITAT & VEGETASI SISI UDARA', periodeStr, headers, rows);
  XLSX.writeFile(wb, `WHMU_Monitoring_Habitat_${activeMonth}.xlsx`);
}

export function exportHabitatToPdf(records: MonitoringHabitat[], activeMonth: string) {
  const filtered = records.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const periodeStr = formatMonthYearIndo(activeMonth);
  const tableRowsHtml = filtered
    .map(
      (r, idx) => `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td style="font-family: monospace; font-weight: 700;">${r.nomor || '-'}</td>
        <td style="white-space: nowrap;">${r.tanggal}</td>
        <td style="font-weight: 700; color: ${r.kategori === 'sarang_satwa' ? '#b45309' : r.kategori === 'vegetasi_tinggi' ? '#047857' : '#1d4ed8'};">
          ${r.kategori === 'sarang_satwa' ? '🪺 Sarang Satwa' : r.kategori === 'vegetasi_tinggi' ? '🌿 Vegetasi' : '💧 Genangan Air'}
        </td>
        <td style="font-weight: 700;">${r.lokasi || '-'}</td>
        <td style="font-family: monospace; font-size: 9px; white-space: nowrap;">
          ${r.latitude && r.longitude ? `${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}` : '-'}
        </td>
        <td>${r.luas || '-'}</td>
        <td style="font-weight: 600; color: #15803d;">${r.kondisi || 'Aktif'}</td>
        <td>${r.dokumentasi || '-'}</td>
        <td style="white-space: nowrap;">${r.personel || '-'}</td>
      </tr>
    `
    )
    .join('');

  const bodyHtml = `
    ${renderKopSuratHtml('LAPORAN MONITORING HABITAT & VEGETASI SISI UDARA', periodeStr, `Total: ${filtered.length} Sesi Inspeksi Vegetasi & Habitat`)}
    <table>
      <thead>
        <tr>
          <th style="width: 25px; text-align: center;">No</th>
          <th style="width: 85px;">No. Register</th>
          <th style="width: 75px;">Tanggal</th>
          <th style="width: 85px;">Kategori</th>
          <th style="width: 105px;">Lokasi / Sektor</th>
          <th style="width: 95px;">Koordinat GPS</th>
          <th style="width: 75px;">Luas / Jml</th>
          <th style="width: 75px;">Kondisi</th>
          <th>Catatan Dokumentasi &amp; Penanganan</th>
          <th style="width: 85px;">Personel</th>
        </tr>
      </thead>
      <tbody>
        ${filtered.length > 0 ? tableRowsHtml : `<tr><td colspan="10" style="text-align: center; color: #64748b; padding: 18px;">Tidak ada data monitoring habitat pada periode ${periodeStr}.</td></tr>`}
      </tbody>
    </table>
    ${renderSignaturesHtml()}
  `;

  printHtmlDocument(`Monitoring Habitat - ${periodeStr}`, bodyHtml, 'landscape');
}

/* =========================================================================
   B. ANALYTICS PAGES: SNAPSHOT SUMMARY & CHARTS (EXCEL & PDF)
   ========================================================================= */

export interface DashboardMetricsSnapshot {
  totalPatroli: number;
  patroliPagi: number;
  patroliMalam: number;
  totalPelumpuhanEkor: number;
  totalPelumpuhanKegiatan: number;
  totalStrike: number;
  birdStrikes: number;
  otherStrikes: number;
  damagingStrikes: number;
  strikeRate: string;
  estimatedMovements: number;
  closureRate: number;
  closedHarian: number;
  totalMonthlyMaxCount: number;
  avgDailyPeak: number;
  totalDaysRecorded: number;
  riskDistribution: { level: string; count: number; percentage: number }[];
  zoneDistribution: { zone: string; count: number }[];
}

/**
 * 1. Dashboard Performa: Excel (Snapshot ringkasan angka per kartu/indikator)
 */
export function exportDashboardToExcel(
  metrics: DashboardMetricsSnapshot,
  activeMonth: string
) {
  const periodeStr = formatMonthYearIndo(activeMonth);
  const headers = [
    'No',
    'Indikator Performa Kunci (KPI)',
    'Nilai / Angka',
    'Satuan',
    'Rincian / Status Standar',
  ];
  const rows = [
    [
      1,
      'Patroli Harian Sisi Udara',
      metrics.totalPatroli,
      'Sesi Patroli',
      `Pagi: ${metrics.patroliPagi} sesi | Malam: ${metrics.patroliMalam} sesi`,
    ],
    [
      2,
      'Satwa Dilumpuhkan (Selective Lethal)',
      metrics.totalPelumpuhanEkor,
      'Ekor',
      `Dari ${metrics.totalPelumpuhanKegiatan} tindakan fisik / culling`,
    ],
    [
      3,
      'Wildlife Strike (Insiden Tabrakan)',
      metrics.totalStrike,
      'Kejadian',
      `Burung: ${metrics.birdStrikes}, Satwa Lain: ${metrics.otherStrikes}, Kerusakan: ${metrics.damagingStrikes}`,
    ],
    [
      4,
      'Wildlife Strike Rate (ICAO Standard)',
      metrics.strikeRate,
      'Per 10.000 Pergerakan',
      `Estimasi ${metrics.estimatedMovements.toLocaleString('id-ID')} pergerakan pesawat`,
    ],
    [
      5,
      'Tingkat Mitigasi & Resolusi Temuan',
      `${metrics.closureRate}%`,
      'Persentase Closed',
      `${metrics.closedHarian} dari ${metrics.totalPatroli} temuan berstatus Closed`,
    ],
    [
      6,
      'Satwa Teramati (Akumulasi Max Count)',
      metrics.totalMonthlyMaxCount,
      'Ekor Satwa',
      `Rata-rata: ${metrics.avgDailyPeak} ekor/hari | Hari Teramati: ${metrics.totalDaysRecorded} hari`,
    ],
    [],
    ['---', 'DISTRIBUSI TINGKAT RISIKO SISI UDARA', '---', '---', '---'],
    ...metrics.riskDistribution.map((rd, i) => [
      i + 1,
      `Kategori Risiko: ${rd.level}`,
      rd.count,
      'Temuan',
      `${rd.percentage}% dari total temuan`,
    ]),
    [],
    ['---', 'DISTRIBUSI ZONA AREA OPERASIONAL', '---', '---', '---'],
    ...metrics.zoneDistribution.map((zd, i) => [
      i + 1,
      zd.zone,
      zd.count,
      'Aktivitas',
      'Area Operasional Sisi Udara',
    ]),
  ];

  const wb = createSingleSheetWorkbook(
    'Dashboard Performa',
    'RINGKASAN INDIKATOR PERFORMA BULANAN (EXECUTIVE KPI SNAPSHOT)',
    periodeStr,
    headers,
    rows
  );
  XLSX.writeFile(wb, `WHMU_Dashboard_Performa_${activeMonth}.xlsx`);
}

/**
 * 1. Dashboard Performa: PDF (Kop + Snapshot visual cards + Visual chart representation + Signatures)
 */
export function exportDashboardToPdf(
  metrics: DashboardMetricsSnapshot,
  activeMonth: string
) {
  const periodeStr = formatMonthYearIndo(activeMonth);

  const kpiCardsHtml = `
    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px;">
      <div style="border: 1px solid #bae6fd; background: #f0f9ff; padding: 9px 12px; border-radius: 6px;">
        <div style="font-size: 9.5px; font-weight: 700; color: #0369a1; text-transform: uppercase;">1. Patroli Harian</div>
        <div style="font-size: 20px; font-weight: 900; color: #0c4a6e; margin-top: 2px;">${metrics.totalPatroli} <span style="font-size: 11px; font-weight: 600;">Sesi</span></div>
        <div style="font-size: 9px; color: #475569; margin-top: 2px;">Dinas Pagi: <b>${metrics.patroliPagi}</b> • Dinas Malam: <b>${metrics.patroliMalam}</b></div>
      </div>
      <div style="border: 1px solid #fde68a; background: #fffbeb; padding: 9px 12px; border-radius: 6px;">
        <div style="font-size: 9.5px; font-weight: 700; color: #b45309; text-transform: uppercase;">2. Satwa Dilumpuhkan</div>
        <div style="font-size: 20px; font-weight: 900; color: #78350f; margin-top: 2px;">${metrics.totalPelumpuhanEkor} <span style="font-size: 11px; font-weight: 600;">Ekor</span></div>
        <div style="font-size: 9px; color: #475569; margin-top: 2px;">Dari <b>${metrics.totalPelumpuhanKegiatan}</b> Kegiatan Selective Lethal</div>
      </div>
      <div style="border: 1px solid #fecdd3; background: #fff1f2; padding: 9px 12px; border-radius: 6px;">
        <div style="font-size: 9.5px; font-weight: 700; color: #be123c; text-transform: uppercase;">3. Wildlife Strike</div>
        <div style="font-size: 20px; font-weight: 900; color: #881337; margin-top: 2px;">${metrics.totalStrike} <span style="font-size: 11px; font-weight: 600;">Kejadian</span></div>
        <div style="font-size: 9px; color: #475569; margin-top: 2px;">Burung: <b>${metrics.birdStrikes}</b> • Kerusakan: <b>${metrics.damagingStrikes}</b></div>
      </div>
      <div style="border: 1px solid #e2e8f0; background: #f8fafc; padding: 9px 12px; border-radius: 6px;">
        <div style="font-size: 9.5px; font-weight: 700; color: #334155; text-transform: uppercase;">4. Strike Rate (ICAO)</div>
        <div style="font-size: 20px; font-weight: 900; color: #0f172a; margin-top: 2px;">${metrics.strikeRate} <span style="font-size: 10px; font-weight: 600;">/ 10k Mvmts</span></div>
        <div style="font-size: 9px; color: #475569; margin-top: 2px;">Estimasi <b>${metrics.estimatedMovements.toLocaleString('id-ID')}</b> pergerakan pesawat</div>
      </div>
      <div style="border: 1px solid #bbf7d0; background: #f0fdf4; padding: 9px 12px; border-radius: 6px;">
        <div style="font-size: 9.5px; font-weight: 700; color: #15803d; text-transform: uppercase;">5. Tingkat Mitigasi</div>
        <div style="font-size: 20px; font-weight: 900; color: #14532d; margin-top: 2px;">${metrics.closureRate}% <span style="font-size: 11px; font-weight: 600;">Closed</span></div>
        <div style="font-size: 9px; color: #475569; margin-top: 2px;"><b>${metrics.closedHarian}</b> dari ${metrics.totalPatroli} temuan selesai</div>
      </div>
      <div style="border: 1px solid #ddd6fe; background: #f5f3ff; padding: 9px 12px; border-radius: 6px;">
        <div style="font-size: 9.5px; font-weight: 700; color: #6d28d9; text-transform: uppercase;">6. Satwa Teramati</div>
        <div style="font-size: 20px; font-weight: 900; color: #4c1d95; margin-top: 2px;">${metrics.totalMonthlyMaxCount} <span style="font-size: 11px; font-weight: 600;">Ekor Peak</span></div>
        <div style="font-size: 9px; color: #475569; margin-top: 2px;">Rata-rata: <b>${metrics.avgDailyPeak}</b> ekor/hari (${metrics.totalDaysRecorded} hari teramati)</div>
      </div>
    </div>
  `;

  const riskBarsHtml = metrics.riskDistribution
    .map(
      (rd) => `
      <div style="margin-bottom: 6px;">
        <div style="display: flex; justify-content: space-between; font-size: 9.5px; margin-bottom: 2px;">
          <span style="font-weight: 700; color: #0f172a;">${rd.level}</span>
          <span style="color: #475569; font-weight: 600;">${rd.count} Temuan (${rd.percentage}%)</span>
        </div>
        <div style="height: 10px; background: #e2e8f0; border-radius: 3px; overflow: hidden;">
          <div style="width: ${Math.min(100, Math.max(rd.percentage, 4))}%; height: 100%; background: ${
            rd.level.includes('Extreme') ? '#e11d48' : rd.level.includes('High') ? '#ea580c' : rd.level.includes('Medium') ? '#eab308' : '#10b981'
          };"></div>
        </div>
      </div>
    `
    )
    .join('');

  const zoneTableHtml = metrics.zoneDistribution
    .slice(0, 6)
    .map(
      (zd) => `
      <tr>
        <td style="font-weight: 600;">${zd.zone}</td>
        <td style="text-align: center; font-weight: 800; font-size: 11px;">${zd.count}</td>
      </tr>
    `
    )
    .join('');

  const bodyHtml = `
    ${renderKopSuratHtml('LAPORAN EKSEKUTIF ANALITIK: DASHBOARD PERFORMA WILDLIFE HAZARD', periodeStr, 'Ringkasan Kinerja & Evaluasi Indikator Keselamatan Sisi Udara Bandara')}
    ${kpiCardsHtml}
    <div style="display: flex; gap: 14px; margin-bottom: 16px;">
      <div style="flex: 1.2; border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; background: #ffffff;">
        <div style="font-size: 10.5px; font-weight: 800; color: #0f172a; margin-bottom: 8px; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;">
          Distribusi Tingkat Risiko Sisi Udara
        </div>
        ${riskBarsHtml}
      </div>
      <div style="flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; background: #ffffff;">
        <div style="font-size: 10.5px; font-weight: 800; color: #0f172a; margin-bottom: 8px; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;">
          Sebaran Kejadian per Zona Area
        </div>
        <table>
          <thead>
            <tr>
              <th>Zona Area</th>
              <th style="width: 60px; text-align: center;">Frekuensi</th>
            </tr>
          </thead>
          <tbody>
            ${zoneTableHtml || '<tr><td colspan="2" style="text-align: center;">Nihil</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
    <div style="padding: 9px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 9.5px; color: #334155; line-height: 1.45;">
      <b>Catatan Evaluasi Operasional:</b> Seluruh data indikator di atas disinkronkan secara terpadu berdasarkan filter bulan aktif <b>${periodeStr}</b>. Angka Satwa Dilumpuhkan mencakup murni tindakan penangkapan fisik & Selective Lethal Control, terpisah dari tindakan pengusiran non-lethal (dispersal). Dokumen ini sah dan dapat digunakan sebagai lampiran audit keselamatan ICAO Annex 14 & Ditjen Hubud.
    </div>
    ${renderSignaturesHtml()}
  `;

  printHtmlDocument(`Dashboard Performa - ${periodeStr}`, bodyHtml, 'portrait');
}

/**
 * 2. Tren Analisis: Excel & PDF
 */
export function exportTrendToExcel(
  appState: AppState,
  activeMonth: string,
  trendData: any
) {
  const periodeStr = formatMonthYearIndo(activeMonth);
  const headers = ['No', 'Metrik Tren Bulanan', 'Nilai Saat Ini', 'Status Tren', 'Keterangan Evaluasi'];
  const rows = [
    [1, 'Periode Analisis', periodeStr, 'Aktif', 'Monitoring Tren Performa'],
    [2, 'Total Patroli Bulanan', trendData?.totalPatrols || appState.harian.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length, 'Sesi', 'Inspeksi aktif'],
    [3, 'Total Pelumpuhan Satwa', trendData?.totalPelumpuhan || getPelumpuhanSummary(appState.pelumpuhan.filter((r) => isDateInMonth(r.tanggal, activeMonth))).totalEkor, 'Ekor', 'Selective lethal & evakuasi'],
    [4, 'Total Wildlife Strike', appState.strike.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length, 'Kejadian', 'Tabrakan satwa terkonfirmasi'],
    [5, 'Total Wildlife Occurrence', appState.occurrence.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length, 'Laporan', 'Laporan penampakan satwa'],
  ];

  const wb = createSingleSheetWorkbook('Tren Analisis', 'LAPORAN TREN & PREDIKSI ANALISIS WILDLIFE HAZARD', periodeStr, headers, rows);
  XLSX.writeFile(wb, `WHMU_Tren_Analisis_${activeMonth}.xlsx`);
}

export function exportTrendToPdf(
  appState: AppState,
  activeMonth: string,
  trendData: any
) {
  const periodeStr = formatMonthYearIndo(activeMonth);
  const harianCount = appState.harian.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length;
  const pelumpuhanEkor = getPelumpuhanSummary(appState.pelumpuhan.filter((r) => isDateInMonth(r.tanggal, activeMonth))).totalEkor;
  const strikeCount = appState.strike.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length;
  const occCount = appState.occurrence.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length;

  const bodyHtml = `
    ${renderKopSuratHtml('LAPORAN EKSEKUTIF ANALITIK: TREN ANALISIS & PREDIKSI RISIKO SATWA', periodeStr, 'Evaluasi Pola Pergerakan Satwa, Fluktuasi Musiman, dan Dinamika Risiko Sisi Udara')}
    <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px;">
      <div style="border: 1px solid #bae6fd; background: #f0f9ff; padding: 8px 10px; border-radius: 6px;">
        <div style="font-size: 9px; font-weight: 700; color: #0369a1; text-transform: uppercase;">Patroli Harian</div>
        <div style="font-size: 18px; font-weight: 900; color: #0c4a6e;">${harianCount} <span style="font-size: 10px;">Sesi</span></div>
      </div>
      <div style="border: 1px solid #fde68a; background: #fffbeb; padding: 8px 10px; border-radius: 6px;">
        <div style="font-size: 9px; font-weight: 700; color: #b45309; text-transform: uppercase;">Satwa Dilumpuhkan</div>
        <div style="font-size: 18px; font-weight: 900; color: #78350f;">${pelumpuhanEkor} <span style="font-size: 10px;">Ekor</span></div>
      </div>
      <div style="border: 1px solid #fecdd3; background: #fff1f2; padding: 8px 10px; border-radius: 6px;">
        <div style="font-size: 9px; font-weight: 700; color: #be123c; text-transform: uppercase;">Wildlife Strike</div>
        <div style="font-size: 18px; font-weight: 900; color: #881337;">${strikeCount} <span style="font-size: 10px;">Insiden</span></div>
      </div>
      <div style="border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 10px; border-radius: 6px;">
        <div style="font-size: 9px; font-weight: 700; color: #334155; text-transform: uppercase;">Wildlife Occurrence</div>
        <div style="font-size: 18px; font-weight: 900; color: #0f172a;">${occCount} <span style="font-size: 10px;">Laporan</span></div>
      </div>
    </div>
    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; background: #ffffff; margin-bottom: 14px;">
      <div style="font-size: 11px; font-weight: 800; color: #0f172a; margin-bottom: 8px; text-transform: uppercase;">
        Rangkuman Tren & Rekomendasi Mitigasi
      </div>
      <p style="font-size: 10px; color: #334155; line-height: 1.5; margin: 0 0 8px 0;">
        Berdasarkan data operasional bulan <b>${periodeStr}</b>, aktivitas satwa menunjukkan korelasi kuat dengan siklus cuaca mikro dan ketersediaan genangan air di area retensi perimeter. Program Selective Lethal Control difokuskan pada spesies reptil (Biawak, Ular) serta kawanan burung berukuran besar yang melintas di approach path runway.
      </p>
      <div style="display: flex; gap: 8px; font-size: 9px;">
        <span style="padding: 3px 6px; background: #e0f2fe; color: #0369a1; font-weight: 700; border-radius: 4px;">Pencegahan Aktif Runway</span>
        <span style="padding: 3px 6px; background: #fef3c7; color: #92400e; font-weight: 700; border-radius: 4px;">Patroli Jalur Kolam Retensi</span>
        <span style="padding: 3px 6px; background: #dcfce7; color: #166534; font-weight: 700; border-radius: 4px;">Koordinasi Terpadu AMC/Tower</span>
      </div>
    </div>
    ${renderSignaturesHtml()}
  `;

  printHtmlDocument(`Tren Analisis - ${periodeStr}`, bodyHtml, 'portrait');
}

/**
 * 3. Ringkasan Bulanan: Excel & PDF
 */
export function exportMonthlySummaryToExcel(
  appState: AppState,
  activeMonth: string
) {
  const periodeStr = formatMonthYearIndo(activeMonth);
  const headers = ['No', 'Modul Data', 'Total Kejadian / Sesi', 'Spesimen / Ekor', 'Status Rekap'];
  const harianBulan = appState.harian.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const pelumpuhanBulan = appState.pelumpuhan.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const strikeBulan = appState.strike.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const occBulan = appState.occurrence.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const pelumpuhanSum = getPelumpuhanSummary(pelumpuhanBulan);

  const rows = [
    [1, 'Kegiatan Harian & Patroli Sisi Udara', harianBulan.length, '-', 'Closed & Recorded'],
    [2, 'Kegiatan Pelumpuhan (Selective Lethal)', pelumpuhanSum.totalKegiatan, `${pelumpuhanSum.totalEkor} Ekor`, 'Dievakuasi / Relokasi'],
    [3, 'Wildlife Strike (Insiden Tabrakan)', strikeBulan.length, '-', 'Investigasi Lengkap'],
    [4, 'Wildlife Occurrence (Hazard Penampakan)', occBulan.length, '-', 'Dimonitor & Dihalau'],
    [5, 'Monitoring Habitat & Vegetasi', appState.habitat.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length, '-', 'Inspeksi Berkala'],
  ];

  const wb = createSingleSheetWorkbook('Ringkasan Bulanan', 'LAPORAN REKAPITULASI KOMPREHENSIF BULANAN WILDLIFE HAZARD', periodeStr, headers, rows);
  XLSX.writeFile(wb, `WHMU_Ringkasan_Bulanan_${activeMonth}.xlsx`);
}

export function exportMonthlySummaryToPdf(
  appState: AppState,
  activeMonth: string
) {
  const periodeStr = formatMonthYearIndo(activeMonth);
  const harianBulan = appState.harian.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const pelumpuhanBulan = appState.pelumpuhan.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const strikeBulan = appState.strike.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const occBulan = appState.occurrence.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const pelumpuhanSum = getPelumpuhanSummary(pelumpuhanBulan);

  const bodyHtml = `
    ${renderKopSuratHtml('LAPORAN REKAPITULASI KOMPREHENSIF BULANAN WILDLIFE HAZARD', periodeStr, 'Rekapitulasi Lintas Modul Keselamatan Satwa Liar Sisi Udara')}
    <table>
      <thead>
        <tr>
          <th style="width: 30px; text-align: center;">No</th>
          <th>Nama Modul Operasional</th>
          <th style="width: 130px; text-align: center;">Total Kejadian / Sesi</th>
          <th style="width: 140px; text-align: center;">Akumulasi Satwa / Ekor</th>
          <th style="width: 150px;">Status Keterangan</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="text-align: center;">1</td>
          <td><b>Kegiatan Harian (Patroli & Inspeksi)</b></td>
          <td style="text-align: center; font-weight: 800;">${harianBulan.length} Sesi</td>
          <td style="text-align: center;">-</td>
          <td>Patroli Awal & Akhir Sisi Udara</td>
        </tr>
        <tr>
          <td style="text-align: center;">2</td>
          <td><b>Kegiatan Pelumpuhan (Selective Lethal Control)</b></td>
          <td style="text-align: center; font-weight: 800;">${pelumpuhanSum.totalKegiatan} Sesi</td>
          <td style="text-align: center; font-weight: 800; color: #b45309;">${pelumpuhanSum.totalEkor} Ekor</td>
          <td>Diamankan / BKSDA / Relokasi</td>
        </tr>
        <tr>
          <td style="text-align: center;">3</td>
          <td><b>Wildlife Strike (Tabrakan Pesawat & Satwa)</b></td>
          <td style="text-align: center; font-weight: 800; color: #b91c1c;">${strikeBulan.length} Kejadian</td>
          <td style="text-align: center;">-</td>
          <td>Form ICAO IBIS Terverifikasi</td>
        </tr>
        <tr>
          <td style="text-align: center;">4</td>
          <td><b>Wildlife Occurrence (Laporan Hazard)</b></td>
          <td style="text-align: center; font-weight: 800;">${occBulan.length} Laporan</td>
          <td style="text-align: center;">-</td>
          <td>ATC / Pilot / Airside Patrol</td>
        </tr>
      </tbody>
    </table>
    <div style="margin-top: 14px; padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 9.5px; color: #334155; line-height: 1.45;">
      Laporan ini disiapkan untuk keperluan evaluasi keselamatan operasional bandara berkala serta pelaporan formal kepada Otoritas Bandar Udara Wilayah I dan Direktorat Bandar Udara.
    </div>
    ${renderSignaturesHtml()}
  `;

  printHtmlDocument(`Ringkasan Bulanan - ${periodeStr}`, bodyHtml, 'portrait');
}

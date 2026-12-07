import * as XLSX from 'xlsx-js-style';

export interface RiskLevelStyle {
  level: 'Low' | 'Medium' | 'High' | 'Extreme';
  score: number;
  bgHex: string;     // RGB hex without '#'
  textHex: string;   // RGB hex without '#'
  borderHex: string; // RGB hex without '#'
}

/**
 * Standard 5x5 Risk Matrix Color Palette conforming to ICAO Doc 9137 & Aerodrome Safety Standards:
 * - Low (Skor 1 - 4): Soft Pastel Green (#DCFCE7), Dark Green Text (#166534)
 * - Medium (Skor 5 - 9): Soft Pastel Amber/Yellow (#FEF3C7), Dark Amber Text (#92400E)
 * - High (Skor 10 - 14): Soft Pastel Orange (#FFEDD5), Dark Orange Text (#9A3412)
 * - Extreme (Skor 15 - 25): Soft Pastel Red/Pink (#FEE2E2), Dark Red Text (#991B1B)
 */
export function getRiskColorByScore(score: number): RiskLevelStyle {
  if (score >= 15) {
    return {
      level: 'Extreme',
      score,
      bgHex: 'FCA5A5', // Soft vivid Red
      textHex: '7F1D1D', // Dark Red
      borderHex: 'EF4444',
    };
  }
  if (score >= 10) {
    return {
      level: 'High',
      score,
      bgHex: 'FDBA74', // Soft vivid Orange
      textHex: '7C2D12', // Dark Orange
      borderHex: 'F97316',
    };
  }
  if (score >= 5) {
    return {
      level: 'Medium',
      score,
      bgHex: 'FEF08A', // Soft vivid Yellow
      textHex: '713F12', // Dark Amber
      borderHex: 'EAB308',
    };
  }
  return {
    level: 'Low',
    score: score > 0 ? score : 1,
    bgHex: 'BBF7D0', // Soft pastel Green
    textHex: '14532D', // Dark Green
    borderHex: '22C55E',
  };
}

/**
 * Parses any risk cell value (e.g. "12 - High", "High", "16", "P:4 S:3", "Low (2)")
 * and returns the appropriate 5x5 Risk Matrix color styling.
 */
export function parseRiskLevel(val: any, prob?: any, sev?: any): RiskLevelStyle {
  // If numerical probability and severity are provided:
  if (prob !== undefined && sev !== undefined) {
    const p = Number(prob);
    const s = Number(sev);
    if (!isNaN(p) && !isNaN(s) && p > 0 && s > 0) {
      return getRiskColorByScore(p * s);
    }
  }

  const str = String(val ?? '').toLowerCase().trim();

  // Pattern detection: P:4 S:3 or P4 S3 or 4x3 or 4*3
  const pxsMatch = str.match(/p[:\s]*(\d+)[\s,x*]+s[:\s]*(\d+)/i) || str.match(/^(\d+)\s*[x*]\s*(\d+)$/);
  if (pxsMatch) {
    const p = parseInt(pxsMatch[1], 10);
    const s = parseInt(pxsMatch[2], 10);
    if (!isNaN(p) && !isNaN(s) && p >= 1 && p <= 5 && s >= 1 && s <= 5) {
      return getRiskColorByScore(p * s);
    }
  }

  // Keyword-based detection
  if (str.includes('extreme') || str.includes('ekstrem') || str.includes('kritis') || str.includes('intolerable')) {
    return { level: 'Extreme', score: 16, bgHex: 'FCA5A5', textHex: '7F1D1D', borderHex: 'EF4444' };
  }
  if (str.includes('high') || str.includes('tinggi')) {
    return { level: 'High', score: 12, bgHex: 'FDBA74', textHex: '7C2D12', borderHex: 'F97316' };
  }
  if (str.includes('medium') || str.includes('sedang') || str.includes('moderat') || str.includes('moderate')) {
    return { level: 'Medium', score: 6, bgHex: 'FEF08A', textHex: '713F12', borderHex: 'EAB308' };
  }
  if (str.includes('low') || str.includes('rendah') || str.includes('tolerable')) {
    return { level: 'Low', score: 2, bgHex: 'BBF7D0', textHex: '14532D', borderHex: '22C55E' };
  }

  // Number extraction (e.g. "12 - High" -> 12, "Score: 16" -> 16, "15" -> 15)
  const numMatch = str.match(/\b(\d+)\b/);
  if (numMatch) {
    const scoreVal = parseInt(numMatch[1], 10);
    if (!isNaN(scoreVal) && scoreVal >= 1 && scoreVal <= 25) {
      return getRiskColorByScore(scoreVal);
    }
  }

  return { level: 'Low', score: 1, bgHex: 'BBF7D0', textHex: '14532D', borderHex: '22C55E' };
}

/**
 * Checks whether a column header represents Initial/Inherent Risk or Residual Risk.
 */
export function isRiskColumnHeader(header: string): boolean {
  if (!header) return false;
  const h = header.toLowerCase();
  return (
    h.includes('inherent risk') ||
    h.includes('initial risk') ||
    h.includes('residual risk') ||
    h.includes('sebelum tindak lanjut') ||
    h.includes('sesudah tindak lanjut') ||
    h.includes('risiko awal') ||
    h.includes('risiko akhir') ||
    h.includes('nilai risiko') ||
    h.includes('tingkat risiko') ||
    h.includes('kategori risiko') ||
    h.includes('level risiko') ||
    h.includes('risk score') ||
    h.includes('risk level') ||
    h.includes('matriks risiko')
  );
}

/**
 * Formats a risk value neatly for display (e.g., "12 - High", "4 - Low").
 */
export function formatRiskCellDisplay(val: any, prob?: any, sev?: any): string {
  if (val && typeof val === 'string' && val.includes('-')) {
    return val;
  }
  const parsed = parseRiskLevel(val, prob, sev);
  return `${parsed.score} - ${parsed.level}`;
}

/**
 * Applies full styling to an Excel worksheet:
 * - Special Ice Blue styling for Risk Column Headers
 * - Automatic 5x5 Risk Matrix cell background and text coloring for all data rows
 * - Professional borders, typography, and alignments across the entire table
 */
export function styleWorksheetWithRiskMatrix(
  ws: XLSX.WorkSheet,
  tableHeaders: string[],
  headerRowIndex: number,
  dataRowCount: number
): void {
  // 1. Identify which column indexes are risk columns
  const riskColIndices = new Set<number>();
  tableHeaders.forEach((h, colIdx) => {
    if (isRiskColumnHeader(h)) {
      riskColIndices.add(colIdx);
    }
  });

  // 2. Style Title & Subtitle Rows (0 to headerRowIndex - 1)
  for (let r = 0; r < headerRowIndex; r++) {
    const cellRef = XLSX.utils.encode_cell({ r, c: 0 });
    if (ws[cellRef]) {
      if (r === 0) {
        ws[cellRef].s = {
          font: { name: 'Calibri', sz: 12, bold: true, color: { rgb: '0B2545' } },
          alignment: { horizontal: 'left', vertical: 'center' },
        };
      } else if (r === 1) {
        ws[cellRef].s = {
          font: { name: 'Calibri', sz: 9.5, italic: true, color: { rgb: '475569' } },
          alignment: { horizontal: 'left', vertical: 'center' },
        };
      } else if (r === 2) {
        ws[cellRef].s = {
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '1E293B' } },
          alignment: { horizontal: 'left', vertical: 'center' },
        };
      } else if (r === 3 || r === 4) {
        ws[cellRef].s = {
          font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: '1E3A8A' } },
          alignment: { horizontal: 'left', vertical: 'center' },
        };
      }
    }
  }

  // 3. Style Table Headers (at headerRowIndex)
  tableHeaders.forEach((_, colIdx) => {
    const cellRef = XLSX.utils.encode_cell({ r: headerRowIndex, c: colIdx });
    if (!ws[cellRef]) {
      ws[cellRef] = { v: '', t: 's' };
    }

    const isRiskCol = riskColIndices.has(colIdx);

    if (isRiskCol) {
      // Soft Ice Blue header matching user's requested specification:
      // "Nilai Risiko Sebelum Tindak Lanjut (Inherent Risk / Initial Risk)"
      // "Nilai Risiko Sesudah Tindak Lanjut (Residual Risk)"
      ws[cellRef].s = {
        fill: {
          patternType: 'solid',
          fgColor: { rgb: 'BDD7EE' }, // Soft ice blue
        },
        font: {
          name: 'Calibri',
          sz: 10,
          bold: true,
          color: { rgb: '002060' }, // Dark navy text
        },
        alignment: {
          horizontal: 'center',
          vertical: 'center',
          wrapText: true,
        },
        border: {
          top: { style: 'medium', color: { rgb: '41719C' } },
          bottom: { style: 'medium', color: { rgb: '41719C' } },
          left: { style: 'thin', color: { rgb: '8EA9DB' } },
          right: { style: 'thin', color: { rgb: '8EA9DB' } },
        },
      };
    } else {
      // Professional dark navy header for standard columns
      ws[cellRef].s = {
        fill: {
          patternType: 'solid',
          fgColor: { rgb: '0B2545' }, // Navy blue
        },
        font: {
          name: 'Calibri',
          sz: 10,
          bold: true,
          color: { rgb: 'FFFFFF' },
        },
        alignment: {
          horizontal: 'center',
          vertical: 'center',
          wrapText: true,
        },
        border: {
          top: { style: 'thin', color: { rgb: '334155' } },
          bottom: { style: 'medium', color: { rgb: '0F172A' } },
          left: { style: 'thin', color: { rgb: '1E293B' } },
          right: { style: 'thin', color: { rgb: '1E293B' } },
        },
      };
    }
  });

  // 4. Style All Data Rows (from headerRowIndex + 1 to headerRowIndex + dataRowCount)
  for (let rowOffset = 0; rowOffset < dataRowCount; rowOffset++) {
    const r = headerRowIndex + 1 + rowOffset;
    const isEvenRow = rowOffset % 2 === 1;

    tableHeaders.forEach((header, colIdx) => {
      const cellRef = XLSX.utils.encode_cell({ r, c: colIdx });
      if (!ws[cellRef]) {
        ws[cellRef] = { v: '', t: 's' };
      }

      const cellVal = ws[cellRef].v;
      const isRiskCol = riskColIndices.has(colIdx);

      if (isRiskCol) {
        // AUTOMATIC 5x5 RISK MATRIX COLORING:
        const riskStyle = parseRiskLevel(cellVal);

        ws[cellRef].s = {
          fill: {
            patternType: 'solid',
            fgColor: { rgb: riskStyle.bgHex },
          },
          font: {
            name: 'Calibri',
            sz: 10,
            bold: true,
            color: { rgb: riskStyle.textHex },
          },
          alignment: {
            horizontal: 'center',
            vertical: 'center',
            wrapText: true,
          },
          border: {
            top: { style: 'thin', color: { rgb: riskStyle.borderHex } },
            bottom: { style: 'thin', color: { rgb: riskStyle.borderHex } },
            left: { style: 'thin', color: { rgb: riskStyle.borderHex } },
            right: { style: 'thin', color: { rgb: riskStyle.borderHex } },
          },
        };
      } else {
        // Standard column styling with light zebra striping
        const hLower = header.toLowerCase();
        const isCenterCol =
          hLower.includes('no') ||
          hLower.includes('tanggal') ||
          hLower.includes('waktu') ||
          hLower.includes('shift') ||
          hLower.includes('status') ||
          hLower.includes('kriteria') ||
          hLower.includes('criteria') ||
          hLower.includes('jumlah');

        ws[cellRef].s = {
          fill: isEvenRow
            ? { patternType: 'solid', fgColor: { rgb: 'F8FAFC' } }
            : { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } },
          font: {
            name: 'Calibri',
            sz: 9.5,
            color: { rgb: '0F172A' },
          },
          alignment: {
            horizontal: isCenterCol ? 'center' : 'left',
            vertical: 'center',
            wrapText: true,
          },
          border: {
            top: { style: 'thin', color: { rgb: 'E2E8F0' } },
            bottom: { style: 'thin', color: { rgb: 'E2E8F0' } },
            left: { style: 'thin', color: { rgb: 'E2E8F0' } },
            right: { style: 'thin', color: { rgb: 'E2E8F0' } },
          },
        };
      }
    });
  }

  // 5. Ensure column widths are properly formatted
  ws['!cols'] = tableHeaders.map((h, i) => {
    const isRiskCol = riskColIndices.has(i);
    if (isRiskCol) {
      return { wch: 32 }; // Generous width for risk columns with full titles
    }
    if (i === 0) return { wch: 6 }; // 'No' column
    return { wch: Math.max(h.length + 4, 18) };
  });
}

/**
 * Creates a dedicated, beautifully formatted 5x5 Risk Matrix Worksheet in Excel.
 * Contains:
 * - 5x5 Inherent Risk Matrix (Sebelum Tindak Lanjut)
 * - 5x5 Residual Risk Matrix (Sesudah Tindak Lanjut)
 * - ICAO Risk Tolerability Criteria & Acceptability Table
 */
export function create5x5RiskMatrixSheet(
  harianList: Array<{
    risiko_awal_p?: number;
    risiko_awal_s?: number;
    risiko_akhir_p?: number;
    risiko_akhir_s?: number;
  }>,
  periodeLabel: string,
  airportName: string = 'PT Angkasa Pura Indonesia – Bandara Internasional Soekarno-Hatta (CGK)'
): XLSX.WorkSheet {
  // Count distributions for Inherent and Residual risks
  // Rows: Likelihood 5 down to 1; Cols: Severity 1 to 5
  const initialCounts: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
  const residualCounts: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));

  harianList.forEach((r) => {
    const pAwal = Math.min(Math.max(Number(r.risiko_awal_p) || 3, 1), 5);
    const sAwal = Math.min(Math.max(Number(r.risiko_awal_s) || 3, 1), 5);
    initialCounts[5 - pAwal][sAwal - 1]++;

    const pAkhir = Math.min(Math.max(Number(r.risiko_akhir_p) || 1, 1), 5);
    const sAkhir = Math.min(Math.max(Number(r.risiko_akhir_s) || 2, 1), 5);
    residualCounts[5 - pAkhir][sAkhir - 1]++;
  });

  const ws: XLSX.WorkSheet = {};

  const setCell = (r: number, c: number, v: any, style: any = {}) => {
    const cellRef = XLSX.utils.encode_cell({ r, c });
    ws[cellRef] = {
      v: v ?? '',
      t: typeof v === 'number' ? 'n' : 's',
      s: style,
    };
  };

  let currentRow = 0;

  // Title Block
  setCell(currentRow, 0, airportName, {
    font: { name: 'Calibri', sz: 12, bold: true, color: { rgb: '0B2545' } },
  });
  currentRow++;
  setCell(currentRow, 0, 'Unit Wildlife Hazard Management — Divisi ARFF Bandara Soekarno-Hatta', {
    font: { name: 'Calibri', sz: 9.5, italic: true, color: { rgb: '475569' } },
  });
  currentRow++;
  setCell(currentRow, 0, 'MATRIKS PENILAIAN RISIKO KESELAMATAN 5X5 (ICAO DOC 9137 & DOC 9859)', {
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '1E293B' } },
  });
  currentRow++;
  setCell(currentRow, 0, `PERIODE: ${periodeLabel.toUpperCase()}`, {
    font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: '1E3A8A' } },
  });
  currentRow += 2;

  const severityHeaders = [
    'Probabilitas (Kemungkinan) / Tingkat Keparahan',
    '1 - Dapat Diabaikan (Negligible)',
    '2 - Kecil (Minor)',
    '3 - Sedang (Moderate)',
    '4 - Besar (Major)',
    '5 - Bencana (Catastrophic)',
  ];

  const probLabels = [
    { code: '5', label: '5 - Sering Terjadi (Frequent)' },
    { code: '4', label: '4 - Dapat Terjadi (Occasional)' },
    { code: '3', label: '3 - Jarang Terjadi (Remote)' },
    { code: '2', label: '2 - Sangat Jarang (Improbable)' },
    { code: '1', label: '1 - Hampir Mustahil (Extremely Impr.)' },
  ];

  // Helper to render a 5x5 matrix block
  const renderMatrixBlock = (title: string, subTitle: string, counts: number[][]) => {
    // Section Header
    setCell(currentRow, 0, title, {
      font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '0F172A' } },
    });
    currentRow++;
    setCell(currentRow, 0, subTitle, {
      font: { name: 'Calibri', sz: 9, italic: true, color: { rgb: '64748B' } },
    });
    currentRow++;

    // Table Header Row
    severityHeaders.forEach((h, cIdx) => {
      setCell(currentRow, cIdx, h, {
        fill: { patternType: 'solid', fgColor: { rgb: cIdx === 0 ? '0B2545' : '1E3A8A' } },
        font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: 'FFFFFF' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: {
          top: { style: 'thin', color: { rgb: '334155' } },
          bottom: { style: 'medium', color: { rgb: '0F172A' } },
          left: { style: 'thin', color: { rgb: '1E293B' } },
          right: { style: 'thin', color: { rgb: '1E293B' } },
        },
      });
    });
    currentRow++;

    // 5 Rows of the Matrix
    for (let rIdx = 0; rIdx < 5; rIdx++) {
      const pVal = 5 - rIdx;
      // Col 0: Probability Label
      setCell(currentRow, 0, probLabels[rIdx].label, {
        fill: { patternType: 'solid', fgColor: { rgb: 'F1F5F9' } },
        font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: '0F172A' } },
        alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
        border: {
          top: { style: 'thin', color: { rgb: 'CBD5E1' } },
          bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
          left: { style: 'thin', color: { rgb: 'CBD5E1' } },
          right: { style: 'thin', color: { rgb: 'CBD5E1' } },
        },
      });

      // Cols 1 to 5: Severity cells
      for (let cIdx = 0; cIdx < 5; cIdx++) {
        const sVal = cIdx + 1;
        const score = pVal * sVal;
        const count = counts[rIdx][cIdx];
        const riskStyle = getRiskColorByScore(score);

        const cellText = `Skor ${score} (${riskStyle.level})\n[ ${count} Temuan ]`;

        setCell(currentRow, cIdx + 1, cellText, {
          fill: { patternType: 'solid', fgColor: { rgb: riskStyle.bgHex } },
          font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: riskStyle.textHex } },
          alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
          border: {
            top: { style: 'thin', color: { rgb: riskStyle.borderHex } },
            bottom: { style: 'thin', color: { rgb: riskStyle.borderHex } },
            left: { style: 'thin', color: { rgb: riskStyle.borderHex } },
            right: { style: 'thin', color: { rgb: riskStyle.borderHex } },
          },
        });
      }
      currentRow++;
    }
    currentRow += 2;
  };

  // 1. Inherent Risk Matrix
  renderMatrixBlock(
    'A. MATRIKS RISIKO 5X5 SEBELUM TINDAK LANJUT (INHERENT / INITIAL RISK)',
    'Distribusi profil bahaya satwa liar awal saat inspeksi lapangan sebelum diterapkan tindakan pengendalian',
    initialCounts
  );

  // 2. Residual Risk Matrix
  renderMatrixBlock(
    'B. MATRIKS RISIKO 5X5 SESUDAH TINDAK LANJUT (RESIDUAL RISK)',
    'Distribusi profil bahaya satwa liar setelah tindakan mitigasi, penghalauan aktif, dan perbaikan lingkungan',
    residualCounts
  );

  // 3. ICAO Risk Tolerability Legend Table
  setCell(currentRow, 0, 'C. STANDAR KRITERIA PENERIMAAN RISIKO (ICAO DOC 9859 & DOC 9137 SMM)', {
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '0F172A' } },
  });
  currentRow++;

  const legendHeaders = [
    'Rentang Skor Risiko',
    'Tingkat Risiko (Level)',
    'Kode Warna Matriks',
    'Kriteria Penerimaan (Risk Tolerability)',
    'Tindakan Wajib Operasional',
  ];

  legendHeaders.forEach((lh, idx) => {
    setCell(currentRow, idx, lh, {
      fill: { patternType: 'solid', fgColor: { rgb: '0B2545' } },
      font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: 'FFFFFF' } },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
      border: {
        top: { style: 'thin', color: { rgb: '334155' } },
        bottom: { style: 'medium', color: { rgb: '0F172A' } },
        left: { style: 'thin', color: { rgb: '1E293B' } },
        right: { style: 'thin', color: { rgb: '1E293B' } },
      },
    });
  });
  currentRow++;

  const legendRows = [
    {
      range: '15 - 25',
      level: 'Ekstrem (Extreme Risk)',
      colorName: 'Merah (Red)',
      tolerability: 'Tidak Dapat Diterima (Intolerable)',
      action: 'Operasi dihentikan sementara pada runway/zona terkait; Wajib tindakan mitigasi & dispersal darurat segera sebelum pergerakan pesawat diizinkan.',
      score: 16,
    },
    {
      range: '10 - 14',
      level: 'Tinggi (High Risk)',
      colorName: 'Oranye (Orange)',
      tolerability: 'Perlu Pengendalian Ketat (Sub-Tolerable)',
      action: 'Tindakan pengendalian selektif prioritas tinggi; Peningkatan frekuensi patroli dan koordinasi intensif dengan ATC Tower.',
      score: 12,
    },
    {
      range: '5 - 9',
      level: 'Sedang (Medium Risk)',
      colorName: 'Kuning / Amber (Yellow)',
      tolerability: 'Dapat Diterima dengan Mitigasi (ALARP)',
      action: 'Dapat diterima dengan pengendalian memadai (As Low As Reasonably Practicable); Pemantauan berkala dan penertiban habitat rumput.',
      score: 6,
    },
    {
      range: '1 - 4',
      level: 'Rendah (Low Risk)',
      colorName: 'Hijau (Green)',
      tolerability: 'Dapat Diterima Penuh (Tolerable)',
      action: 'Risiko dapat diterima secara aman; Cukup dilanjutkan pemantauan rutin dan inspeksi berkala sesuai jadwal.',
      score: 2,
    },
  ];

  legendRows.forEach((lr) => {
    const riskStyle = getRiskColorByScore(lr.score);
    const border = {
      top: { style: 'thin', color: { rgb: riskStyle.borderHex } },
      bottom: { style: 'thin', color: { rgb: riskStyle.borderHex } },
      left: { style: 'thin', color: { rgb: riskStyle.borderHex } },
      right: { style: 'thin', color: { rgb: riskStyle.borderHex } },
    };

    setCell(currentRow, 0, lr.range, {
      fill: { patternType: 'solid', fgColor: { rgb: riskStyle.bgHex } },
      font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: riskStyle.textHex } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border,
    });
    setCell(currentRow, 1, lr.level, {
      fill: { patternType: 'solid', fgColor: { rgb: riskStyle.bgHex } },
      font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: riskStyle.textHex } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border,
    });
    setCell(currentRow, 2, lr.colorName, {
      fill: { patternType: 'solid', fgColor: { rgb: riskStyle.bgHex } },
      font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: riskStyle.textHex } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border,
    });
    setCell(currentRow, 3, lr.tolerability, {
      fill: { patternType: 'solid', fgColor: { rgb: riskStyle.bgHex } },
      font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: riskStyle.textHex } },
      alignment: { horizontal: 'left', vertical: 'center' },
      border,
    });
    setCell(currentRow, 4, lr.action, {
      fill: { patternType: 'solid', fgColor: { rgb: riskStyle.bgHex } },
      font: { name: 'Calibri', sz: 9.5, color: { rgb: riskStyle.textHex } },
      alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
      border,
    });
    currentRow++;
  });

  // Set column widths
  ws['!cols'] = [
    { wch: 36 }, // Probability Label / Col 0
    { wch: 22 }, // S1
    { wch: 22 }, // S2
    { wch: 22 }, // S3
    { wch: 22 }, // S4
    { wch: 42 }, // S5 / Actions
  ];

  return ws;
}

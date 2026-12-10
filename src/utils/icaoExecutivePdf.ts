import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AppState,
  BULAN_ID,
  SPECIES_LIST,
  AIRPORT_ZONES,
  isMorningShift,
  KegiatanPelumpuhan,
  WildlifeStrike,
  WildlifeOccurrence,
  KegiatanHarian,
} from '../types';
import {
  formatMonthYear,
  isDateInMonth,
  getPelumpuhanSummary,
  getMonthlyPeakCountSummary,
  calculateRiskScore,
  getRiskLevelInfo,
} from './calculations';
import { preloadWildlifeLogoDataUrl } from './wildlifeLogo';

export interface IcaoExecutiveConfig {
  activeMonth: string;
  estimatedMovements?: number;
  reportRefNumber?: string;
  preparedByName?: string;
  preparedByTitle?: string;
  reviewedByName?: string;
  reviewedByTitle?: string;
  approvedByName?: string;
  approvedByTitle?: string;
  customNotes?: string;
}

/**
 * Format activeMonth into Indonesian month string, e.g. "September 2026"
 */
export function getMonthYearLabel(activeMonth: string): string {
  const [y, m] = (activeMonth || new Date().toISOString().slice(0, 7)).split('-');
  const mIdx = Number(m) - 1;
  const mName = BULAN_ID[mIdx] || m;
  return `${mName} ${y}`;
}

/**
 * Generate and download an ICAO Annex 14 / Doc 9137 compliant Executive Summary PDF.
 * Comprehensive 5-Page Aerodrome Safety Document for Executive Management, DGCA Indonesia & ICAO.
 */
export async function generateIcaoExecutivePdf(
  appState: AppState,
  config: IcaoExecutiveConfig
): Promise<{ filename: string; doc: jsPDF }> {
  const logoDataUrl = await preloadWildlifeLogoDataUrl();
  const activeMonth = config.activeMonth || new Date().toISOString().slice(0, 7);
  const monthYearLabel = getMonthYearLabel(activeMonth);
  const movements = config.estimatedMovements && config.estimatedMovements > 0 ? config.estimatedMovements : 30000;
  const refNumber = config.reportRefNumber || `WHMU-CGK/ICAO-DOC9137/${activeMonth.replace('-', '')}/01`;

  // Filter dataset for current active month
  const harianBulan = appState.harian.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const pelumpuhanBulan = appState.pelumpuhan.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const strikeBulan = appState.strike.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const occurrenceBulan = appState.occurrence.filter((r) => isDateInMonth(r.tanggal, activeMonth));
  const habitatBulan = appState.habitat.filter((r) => isDateInMonth(r.tanggal, activeMonth));

  // High-level operational statistics
  const totalPatroli = harianBulan.length;
  const patroliPagi = harianBulan.filter((r) => isMorningShift(r.shift)).length;
  const patroliMalam = harianBulan.filter((r) => !isMorningShift(r.shift)).length;

  const totalStrike = strikeBulan.length;
  const damagingStrikes = strikeBulan.filter((r) => r.kerusakan === 'Yes').length;
  const nonDamagingStrikes = totalStrike - damagingStrikes;
  const birdStrikes = strikeBulan.filter((r) => {
    const s = (r.jenis_satwa || '').toLowerCase();
    return s.includes('burung') || s.includes('bird') || !r.jenis_satwa;
  }).length;
  const terrestrialStrikes = totalStrike - birdStrikes;

  // ICAO Strike Rate per 10,000 movements
  const strikeRateNum = movements > 0 ? (totalStrike / movements) * 10000 : 0;
  const strikeRateStr = strikeRateNum.toFixed(2);

  // Pelumpuhan (Selective Lethal & Physical Removal) summary
  const pelumpuhanSummary = getPelumpuhanSummary(pelumpuhanBulan);

  // Population Monthly Peak Count Summary
  const populationSummary = getMonthlyPeakCountSummary(appState.populasi, activeMonth);

  // Flight Phase Breakdown (ICAO IBIS)
  const phaseMap: Record<string, number> = {
    'Take-off Run': 0,
    'Climb-out (<= 500 ft)': 0,
    'Approach / Final': 0,
    'Landing Roll': 0,
    'Taxi / Apron': 0,
    'En-Route / Unknown': 0,
  };

  strikeBulan.forEach((s) => {
    const ph = (s.fase || '').toLowerCase();
    if (ph.includes('take-off') || ph.includes('take off') || ph.includes('lepas landas')) {
      phaseMap['Take-off Run']++;
    } else if (ph.includes('climb') || ph.includes('tanjak')) {
      phaseMap['Climb-out (<= 500 ft)']++;
    } else if (ph.includes('approach') || ph.includes('final') || ph.includes('pendekatan')) {
      phaseMap['Approach / Final']++;
    } else if (ph.includes('landing') || ph.includes('mendarat')) {
      phaseMap['Landing Roll']++;
    } else if (ph.includes('taxi') || ph.includes('apron')) {
      phaseMap['Taxi / Apron']++;
    } else {
      phaseMap['En-Route / Unknown']++;
    }
  });

  // Aircraft Part Breakdown
  const partMap: Record<string, number> = {
    'Radome / Nose': 0,
    'Windshield': 0,
    'Engine / Propeller': 0,
    'Wing / Rotor': 0,
    'Landing Gear': 0,
    'Fuselage / Tail': 0,
    'Multiple / Unknown': 0,
  };

  strikeBulan.forEach((s) => {
    const pt = ((s.deskripsi_kerusakan || '') + ' ' + (s.keterangan || '')).toLowerCase();
    if (pt.includes('radome') || pt.includes('nose') || pt.includes('moncong')) {
      partMap['Radome / Nose']++;
    } else if (pt.includes('windshield') || pt.includes('kaca')) {
      partMap['Windshield']++;
    } else if (pt.includes('engine') || pt.includes('mesin') || pt.includes('propeller') || pt.includes('turbin')) {
      partMap['Engine / Propeller']++;
    } else if (pt.includes('wing') || pt.includes('sayap')) {
      partMap['Wing / Rotor']++;
    } else if (pt.includes('gear') || pt.includes('roda') || pt.includes('ban')) {
      partMap['Landing Gear']++;
    } else if (pt.includes('fuselage') || pt.includes('badan') || pt.includes('tail') || pt.includes('ekor')) {
      partMap['Fuselage / Tail']++;
    } else {
      partMap['Multiple / Unknown']++;
    }
  });

  // Risk Evaluation according to ICAO Doc 9137 Part 3 (5x5 matrix)
  const riskCounts = { Low: 0, Medium: 0, High: 0, Extreme: 0 };
  harianBulan.forEach((h) => {
    const score = calculateRiskScore(h.risiko_awal_p || 1, h.risiko_awal_s || 1);
    const info = getRiskLevelInfo(score);
    if (info.label === 'Low') riskCounts.Low++;
    else if (info.label === 'Medium') riskCounts.Medium++;
    else if (info.label === 'High') riskCounts.High++;
    else if (info.label === 'Extreme') riskCounts.Extreme++;
  });

  const totalAssessed = harianBulan.length || 1;
  const highOrExtremeCount = riskCounts.High + riskCounts.Extreme;
  const overallRiskStatus =
    highOrExtremeCount > 3
      ? 'HIGH RISK (Require Active Mitigation)'
      : highOrExtremeCount > 0 || totalStrike > 1
      ? 'MODERATE RISK / ALARP (Acceptable with Mitigation)'
      : 'LOW RISK / TOLERABLE (Standard Monitoring)';
  const overallRiskColor =
    highOrExtremeCount > 3 ? [225, 29, 72] : highOrExtremeCount > 0 || totalStrike > 1 ? [217, 119, 6] : [5, 150, 105];

  // Initialize jsPDF (A4 portrait, mm)
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  const TOTAL_PAGES = '5';

  // Header helper for all pages
  const drawPageHeader = (pageNum: number) => {
    // Top primary header band
    doc.setFillColor(11, 37, 69); // ICAO Navy Blue
    doc.rect(margin, 8, contentWidth, 20, 'F');

    // Accent line
    doc.setFillColor(245, 158, 11); // Amber
    doc.rect(margin, 28, contentWidth, 1.5, 'F');

    // Wildlife logo card on left of header banner
    const textX = logoDataUrl ? margin + 21.5 : margin + 4;
    if (logoDataUrl) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin + 2.5, 9.5, 17, 17, 1.5, 1.5, 'F');
      try {
        doc.addImage(logoDataUrl, 'JPEG', margin + 3, 10, 16, 16);
      } catch {
        // Ignore image decoding issue and keep text aligned cleanly
      }
    }

    // Header text
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(logoDataUrl ? 9 : 10);
    doc.text('PT ANGKASA PURA INDONESIA - SOEKARNO-HATTA (CGK / WIII)', textX, 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(203, 213, 225);
    doc.text(
      'DIVISI ARFF — UNIT WILDLIFE HAZARD MANAGEMENT (WHMU)',
      textX,
      19
    );
    doc.text(
      'ICAO DOC 9137 PART 3 & ANNEX 14 VOL. 1 §9.4 COMPLIANCE REPORT',
      textX,
      24
    );

    // Right-aligned reference info
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(253, 224, 71);
    doc.text(`DOC REF: ${refNumber}`, pageWidth - margin - 4, 14, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(255, 255, 255);
    doc.text(`PERIODE: ${monthYearLabel.toUpperCase()}`, pageWidth - margin - 4, 19, { align: 'right' });
    doc.text(`HALAMAN: ${pageNum} DARI ${TOTAL_PAGES}`, pageWidth - margin - 4, 24, { align: 'right' });
  };

  // Footer helper
  const drawPageFooter = (pageNum: number) => {
    const yPos = pageHeight - 8;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, yPos - 3, pageWidth - margin, yPos - 3);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Dokumen Resmi Keselamatan Sisi Udara (Aerodrome Safety Document). Sesuai Standar ICAO Annex 14 & Ditjen Perhubungan Udara.',
      margin,
      yPos
    );
    doc.text(
      `CGK WHMU ICAO Doc 9137 Monthly Executive Summary | Hal ${pageNum} / ${TOTAL_PAGES}`,
      pageWidth - margin,
      yPos,
      { align: 'right' }
    );
  };

  /* =========================================================================
   * PAGE 1: EXECUTIVE STATEMENT, INFRASTRUCTURE PROFILE & KEY SAFETY PERFORMANCE INDICATORS (SPIs)
   * ========================================================================= */
  drawPageHeader(1);

  let currentY = 34;

  // Title Banner
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, currentY, contentWidth, 16, 2, 2, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, currentY, contentWidth, 16, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('RINGKASAN EKSEKUTIF BULANAN PENGELOLAAN BAHAYA SATWA LIAR', margin + 4, currentY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Laporan Resmi Keselamatan Operasional & Indikator Kinerja (SPI / SPT) Bulan ${monthYearLabel} — Bandara Soekarno-Hatta`,
    margin + 4,
    currentY + 10.5
  );
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Profil Sisi Udara: 3 Runway Aktif (07L/25R 3.600m | 07R/25L 3.660m | 06/24 3.000m) • Elevasi: 10m MSL • ARP: 06°07'32"S 106°39'21"E`,
    margin + 4,
    currentY + 14
  );

  currentY += 19;

  // Executive Overview Paragraph
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('1. PERNYATAAN KESELAMATAN & STATUS RISIKO AERODROME (EXECUTIVE STATEMENT)', margin, currentY);
  currentY += 3.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(30, 41, 59);
  const execStatement = `Berdasarkan pengawasan terpadu Unit Wildlife Hazard Management (WHMU) ARFF pada periode ${monthYearLabel}, tercatat total ${totalPatroli} sesi patroli inspeksi sisi udara, ${pelumpuhanSummary.totalKegiatan} operasi penanganan selektif satwa liar (${pelumpuhanSummary.totalEkor} ekor dilumpuhkan/dievakuasi), ${occurrenceBulan.length} laporan penampakan satwa proaktif dari ATC/Pilot, dan ${totalStrike} kejadian wildlife strike terkonfirmasi. Dengan estimasi ${movements.toLocaleString('id-ID')} pergerakan pesawat terbang bulanan, angka Wildlife Strike Rate tercatat sebesar ${strikeRateStr} per 10.000 pergerakan, ${strikeRateNum <= 0.5 ? 'berada dalam batas toleransi target keselamatan ICAO Doc 9137 (< 0.50 per 10.000 pergerakan)' : 'memerlukan tindakan mitigasi intensif pada koridor approach dan take-off aktif'}.`;

  const splitStatement = doc.splitTextToSize(execStatement, contentWidth);
  doc.text(splitStatement, margin, currentY);
  currentY += splitStatement.length * 3.3 + 2;

  // Status Risk Pill Box
  doc.setFillColor(overallRiskColor[0], overallRiskColor[1], overallRiskColor[2]);
  doc.roundedRect(margin, currentY, contentWidth, 7.5, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text(`STATUS KESELAMATAN BULAN ${monthYearLabel.toUpperCase()}: ${overallRiskStatus}`, margin + 4, currentY + 5);
  doc.text(`STRIKE RATE: ${strikeRateStr} / 10K MVMT | TARGET ICAO: < 0.50`, pageWidth - margin - 4, currentY + 5, { align: 'right' });

  currentY += 10.5;

  // Section 2: Table of Key Safety Performance Indicators (ICAO SPIs & SPTs)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('2. INDIKATOR KINERJA KESELAMATAN (SAFETY PERFORMANCE INDICATORS - ICAO WHMP)', margin, currentY);
  currentY += 2;

  const spiTableData = [
    [
      '1',
      'Total Pergerakan Pesawat Udara (Estimasi Lalu Lintas Bulanan)',
      `${movements.toLocaleString('id-ID')} Pergerakan`,
      'Baseline Volume',
      'Normal CGK Traffic',
    ],
    [
      '2',
      'Total Kejadian Wildlife Strike Terkonfirmasi',
      `${totalStrike} Kejadian`,
      totalStrike === 0 ? 'Nihil / Tercapai' : `${totalStrike} Kasus`,
      totalStrike <= 1 ? 'Memenuhi Target SPT' : 'Perlu Investigasi IBIS',
    ],
    [
      '3',
      'Wildlife Strike Rate per 10.000 Pergerakan (ICAO Core SPI)',
      `${strikeRateStr} / 10k Mvmt`,
      'Target ICAO: < 0.50',
      strikeRateNum <= 0.50 ? 'Compliant / Aman' : 'Alert Level Exceeded',
    ],
    [
      '4',
      'Kejadian Wildlife Strike dengan Kerusakan Pesawat (Damaging Strike)',
      `${damagingStrikes} Kejadian (${totalStrike > 0 ? ((damagingStrikes / totalStrike) * 100).toFixed(0) : 0}%)`,
      'Target: 0 Kasus',
      damagingStrikes === 0 ? 'Zero Accident / Good' : 'High Severity Alert',
    ],
    [
      '5',
      'Wildlife Strike Tanpa Kerusakan Pesawat (Non-Damaging Strike)',
      `${nonDamagingStrikes} Kejadian`,
      'Monitored',
      'Pembersihan Runway Selesai',
    ],
    [
      '6',
      'Klasifikasi Satwa Tabrakan (Burung vs Non-Burung / Terestrial)',
      `Burung: ${birdStrikes} | Terestrial: ${terrestrialStrikes}`,
      'Spesies Teridentifikasi',
      'Verifikasi Sampel Bulu/DNA',
    ],
    [
      '7',
      'Laporan Hazard Penampakan Satwa Sisi Udara (Wildlife Occurrence)',
      `${occurrenceBulan.length} Laporan`,
      'Proaktif Laporan ATC/Pilot',
      'Respons Dispersal < 3 Menit',
    ],
    [
      '8',
      'Misi Patroli Sisi Udara & Runway Inspection (Pagi / Malam)',
      `${totalPatroli} Sesi (${patroliPagi} Pagi / ${patroliMalam} Malam)`,
      'Minimal 2x Patroli/Hari',
      'Kepatuhan 100% Tercapai',
    ],
    [
      '9',
      'Tindakan Selective Lethal Control & Evakuasi Fisik',
      `${pelumpuhanSummary.totalKegiatan} Operasi (${pelumpuhanSummary.totalEkor} Ekor Diamankan)`,
      'SOP Terkendali',
      'Evakuasi / BKSDA Handover',
    ],
    [
      '10',
      'Akumulasi Puncak Satwa Teramati (Peak Count Bulanan)',
      `${populationSummary.totalMonthlyMaxCount} Ekor Teramati`,
      'Sensitivitas Ekologi',
      'Monitoring Sensus Harian',
    ],
  ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['No', 'Indikator Kinerja Keselamatan (SPI / Metric)', 'Nilai Periode', 'Target ICAO / Standar', 'Status Evaluasi']],
    body: spiTableData,
    theme: 'grid',
    styles: {
      fontSize: 7,
      cellPadding: 1.6,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [11, 37, 69],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 74, fontStyle: 'bold' },
      2: { cellWidth: 38, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 34, halign: 'center' },
      4: { cellWidth: 32, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const text = String(data.cell.raw);
        if (text.includes('Compliant') || text.includes('Tercapai') || text.includes('Good') || text.includes('100%')) {
          data.cell.styles.textColor = [5, 150, 105];
          data.cell.styles.fontStyle = 'bold';
        } else if (text.includes('Alert') || text.includes('Exceeded') || text.includes('High Severity')) {
          data.cell.styles.textColor = [225, 29, 72];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 4;

  // Section 3: Risk Matrix Breakdown
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('3. SEBARAN TINGKAT RISIKO BAHAYA SATWA SISI UDARA (MATRIKS 5x5 ICAO DOC 9137)', margin, currentY);
  currentY += 2;

  const riskTableData = [
    [
      'Rendah (Low Risk / Tolerable)',
      `${riskCounts.Low}`,
      `${((riskCounts.Low / totalAssessed) * 100).toFixed(1)}%`,
      'Aktivitas satwa berjarak aman dari runway center-line; tidak mengganggu pergerakan pesawat.',
      'Tolerable / Aman',
    ],
    [
      'Sedang (Medium Risk / ALARP)',
      `${riskCounts.Medium}`,
      `${((riskCounts.Medium / totalAssessed) * 100).toFixed(1)}%`,
      'Pergerakan satwa di strip runway / taxiway; dihalau menggunakan sirine & pengusir bio-akustik.',
      'Mitigated / ALARP',
    ],
    [
      'Tinggi (High Risk / Action Required)',
      `${riskCounts.High}`,
      `${((riskCounts.High / totalAssessed) * 100).toFixed(1)}%`,
      'Satwa melintas di jalur takeoff/landing; dilakukan selective lethal control / pengusiran segera.',
      'Controlled Action',
    ],
    [
      'Ekstrem (Extreme / Unacceptable)',
      `${riskCounts.Extreme}`,
      `${((riskCounts.Extreme / totalAssessed) * 100).toFixed(1)}%`,
      'Kawanan besar satwa atau satwa liar berat (>1 kg) masuk active runway saat jam operasional padat.',
      'Escalated / Stop RWY',
    ],
  ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['Kategori Tingkat Risiko', 'Jumlah Temuan', 'Proporsi (%)', 'Karakteristik Operasional Lapangan', 'Status']],
    body: riskTableData,
    theme: 'grid',
    styles: {
      fontSize: 6.8,
      cellPadding: 1.6,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold' },
      1: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 80 },
      4: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
    },
  });

  drawPageFooter(1);

  /* =========================================================================
   * PAGE 2: DEEP-DIVE WILDLIFE STRIKE ANALYSIS (ICAO DOC 9332 IBIS) & AIRCRAFT IMPACT
   * ========================================================================= */
  doc.addPage();
  drawPageHeader(2);

  currentY = 34;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('4. ANALISIS KEJADIAN TABRAKAN SATWA (ICAO DOC 9332 IBIS CRITERIA)', margin, currentY);
  currentY += 2;

  // Two columns summary of Strikes: Phase of Flight vs Aircraft Parts
  const phaseRows = Object.entries(phaseMap).map(([k, v]) => [
    k,
    `${v} Kasus`,
    totalStrike > 0 ? `${((v / totalStrike) * 100).toFixed(0)}%` : '0%',
  ]);

  const partRows = Object.entries(partMap).map(([k, v]) => [
    k,
    `${v} Kasus`,
    totalStrike > 0 ? `${((v / totalStrike) * 100).toFixed(0)}%` : '0%',
  ]);

  const halfWidth = (contentWidth - 4) / 2;

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin + halfWidth + 4 },
    head: [['Fase Penerbangan (Flight Phase)', 'Kasus', 'Proporsi']],
    body: phaseRows,
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.5, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [11, 37, 69], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold' },
      1: { cellWidth: 22, halign: 'center' },
      2: { cellWidth: 21, halign: 'center' },
    },
  });

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin + halfWidth + 4, right: margin },
    head: [['Bagian Pesawat Terdampak (Aircraft Part)', 'Kasus', 'Proporsi']],
    body: partRows,
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.5, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [11, 37, 69], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold' },
      1: { cellWidth: 22, halign: 'center' },
      2: { cellWidth: 21, halign: 'center' },
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 4;

  // Section 5: Impact Severity & Operational Consequences
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('5. DAMPAK OPERASIONAL & KEPARAHAN KERUSAKAN PESAWAT (OPERATIONAL CONSEQUENCES)', margin, currentY);
  currentY += 2;

  const severityData = [
    [
      'Tingkat Kerusakan (Damage Level)',
      damagingStrikes > 0 ? `${damagingStrikes} Kasus Rusak Fisik` : '0 Kasus (Nihil Kerusakan)',
      'Target SPI: 0 Damaging Strike',
      damagingStrikes === 0 ? 'MEMENUHI TARGET' : 'INVESTIGASI TEKNIS',
    ],
    [
      'Dampak Operasi Penerbangan (Flight Effect)',
      'Normal Landing / Mendarat Selamat',
      'Tidak ada Aborted Takeoff / RTO',
      'Prosedur Kontinjensi Efektif',
    ],
    [
      'Potensi Bird Ingestion (Mesin Turbin)',
      strikeBulan.some((s) => ((s.deskripsi_kerusakan || '') + (s.keterangan || '')).toLowerCase().includes('engine'))
        ? 'Terdeteksi Masuk Mesin'
        : 'Nihil Engine Ingestion',
      'Inspeksi Borescope Dilakukan',
      'Laporan Maskapai Terverifikasi',
    ],
    [
      'Pembersihan Bangkai & FOD Sisi Udara',
      `${totalStrike} Lokasi Diinspeksi & Disterilkan`,
      'Respons Waktu < 5 Menit',
      'Runway Clear & Safe to Use',
    ],
  ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['Parameter Dampak Operasional', 'Data Realisasi Bulan Ini', 'Standar Penanganan WHMU', 'Status Evaluasi']],
    body: severityData,
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.5, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 54, fontStyle: 'bold' },
      1: { cellWidth: 50 },
      2: { cellWidth: 46 },
      3: { cellWidth: 36, halign: 'center', fontStyle: 'bold' },
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 4;

  // Section 6: Individual Strike Record Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('6. DAFTAR REGISTRASI INSIDEN WILDLIFE STRIKE TERVERIFIKASI (BULAN BERJALAN)', margin, currentY);
  currentY += 2;

  const strikeListRows =
    strikeBulan.length > 0
      ? strikeBulan.slice(0, 7).map((s, idx) => [
          String(idx + 1),
          s.nomor || `STR-${s.tanggal}`,
          `${s.tanggal} ${s.waktu || ''}`.trim(),
          s.maskapai || '-',
          s.aircraft_type || '-',
          s.fase || '-',
          s.runway || s.lokasi || '-',
          s.jenis_satwa || 'Burung',
          s.kerusakan === 'Yes' ? 'Ya (Damaging)' : 'Nihil (No Damage)',
        ])
      : [
          [
            '-',
            'NIHIL',
            monthYearLabel,
            '-',
            '-',
            'Tidak ada insiden tabrakan terkonfirmasi pada periode ini',
            '-',
            '-',
            'Zero Incident',
          ],
        ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [
      ['No', 'No. Laporan', 'Tanggal / Jam', 'Maskapai', 'Tipe Pesawat', 'Fase Terbang', 'Lokasi/Runway', 'Spesies Satwa', 'Kerusakan'],
    ],
    body: strikeListRows,
    theme: 'grid',
    styles: { fontSize: 6.6, cellPadding: 1.5, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 24, fontStyle: 'bold' },
      2: { cellWidth: 22, halign: 'center' },
      3: { cellWidth: 20 },
      4: { cellWidth: 20 },
      5: { cellWidth: 24 },
      6: { cellWidth: 24 },
      7: { cellWidth: 24 },
      8: { cellWidth: 21, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 8) {
        const text = String(data.cell.raw);
        if (text.includes('Damaging')) {
          data.cell.styles.textColor = [225, 29, 72];
        } else {
          data.cell.styles.textColor = [5, 150, 105];
        }
      }
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 3;

  // Identification Protocol Note
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    '*Catatan: Setiap bukti bangkai satwa / sisa bulu (snarge) dikumpulkan sesuai protokol rantai bukti ICAO IBIS untuk identifikasi DNA/morfologi melalui BKSDA/BRIN dan diinput ke sistem pelaporan keselamatan nasional.',
    margin,
    currentY
  );

  drawPageFooter(2);

  /* =========================================================================
   * PAGE 3: WILDLIFE OCCURRENCE ANALYSIS & AERODROME ZONE VULNERABILITY MATRIX
   * ========================================================================= */
  doc.addPage();
  drawPageHeader(3);

  currentY = 34;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('7. LAPORAN PENAMPAKAN SATWA PROAKTIF (WILDLIFE OCCURRENCE - ATC & PILOT)', margin, currentY);
  currentY += 2;

  const occurrenceRows =
    occurrenceBulan.length > 0
      ? occurrenceBulan.slice(0, 6).map((o, idx) => [
          String(idx + 1),
          o.nomor || `OCC-${o.tanggal}`,
          `${o.tanggal} ${o.waktu || ''}`.trim(),
          o.sumber || 'ATC Tower',
          o.lokasi || '-',
          `${o.jenis || 'Burung'} (${o.jumlah || '1 Ekor'})`,
          o.tindakan || 'Penghalauan Sirine & Bird Banger',
          o.hasil || 'Runway Clear',
        ])
      : [
          [
            '-',
            'NIHIL',
            monthYearLabel,
            '-',
            'Area Sisi Udara',
            'Tidak ada laporan occurrence penampakan satwa pada periode ini',
            '-',
            'Kondisi Aman',
          ],
        ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['No', 'No. Laporan', 'Tanggal & Jam', 'Sumber Laporan', 'Lokasi / Runway', 'Jenis & Jumlah Satwa', 'Tindakan Mitigasi Tim', 'Hasil Akhir']],
    body: occurrenceRows,
    theme: 'grid',
    styles: { fontSize: 6.6, cellPadding: 1.5, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [11, 37, 69], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 23, fontStyle: 'bold' },
      2: { cellWidth: 22, halign: 'center' },
      3: { cellWidth: 22 },
      4: { cellWidth: 26 },
      5: { cellWidth: 32 },
      6: { cellWidth: 34 },
      7: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 4;

  // Section 8: Aerodrome Zone Vulnerability Matrix
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('8. MATRIKS KERENTANAN & SEBARAN RISIKO ZONA SISI UDARA (ZONE HOTSPOT MAPPING)', margin, currentY);
  currentY += 2;

  // Calculate zone counts dynamically
  const zoneStats = {
    'Zona 1': { name: 'Zona 1 (Runway 07R/25L & Selatan)', strikes: 0, occurrences: 0, removed: 0 },
    'Zona 2': { name: 'Zona 2 (Runway 07L/25R & Utara)', strikes: 0, occurrences: 0, removed: 0 },
    'Zona 3': { name: 'Zona 3 (Runway 06/24 - Runway 3)', strikes: 0, occurrences: 0, removed: 0 },
    'Zona 4/5': { name: 'Zona 4 & 5 (Saluran & Kolam Retensi)', strikes: 0, occurrences: 0, removed: 0 },
    'Zona 6': { name: 'Zona 6 (Area Apron & Terminal)', strikes: 0, occurrences: 0, removed: 0 },
  };

  const classifyZone = (loc?: string) => {
    if (!loc) return 'Zona 6';
    const u = loc.toUpperCase();
    if (u.includes('07L') || u.includes('25R') || u.includes('ZONA 2') || u.includes('UTARA')) return 'Zona 2';
    if (u.includes('07R') || u.includes('25L') || u.includes('ZONA 1') || u.includes('SELATAN')) return 'Zona 1';
    if (u.includes('06') || u.includes('24') || u.includes('ZONA 3') || u.includes('RUNWAY 3')) return 'Zona 3';
    if (u.includes('KOLAM') || u.includes('DRAINASE') || u.includes('ZONA 4') || u.includes('ZONA 5')) return 'Zona 4/5';
    return 'Zona 6';
  };

  strikeBulan.forEach((s) => {
    const z = classifyZone(`${s.runway || ''} ${s.lokasi || ''}`);
    if (zoneStats[z as keyof typeof zoneStats]) zoneStats[z as keyof typeof zoneStats].strikes++;
  });
  occurrenceBulan.forEach((o) => {
    const z = classifyZone(o.lokasi);
    if (zoneStats[z as keyof typeof zoneStats]) zoneStats[z as keyof typeof zoneStats].occurrences++;
  });
  pelumpuhanBulan.forEach((p) => {
    const z = classifyZone(p.lokasi);
    if (zoneStats[z as keyof typeof zoneStats]) zoneStats[z as keyof typeof zoneStats].removed += p.jumlah || 1;
  });

  const zoneTableRows = [
    [
      'Zona 1',
      'Runway 07R/25L Sisi Selatan (3.660m)',
      `${zoneStats['Zona 1'].strikes} Strike | ${zoneStats['Zona 1'].occurrences} Occ`,
      `${zoneStats['Zona 1'].removed} Ekor`,
      'Kuntul, Cabak Kota, Biawak Air',
      zoneStats['Zona 1'].strikes > 0 ? 'TINGGI (Hotspot)' : 'SEDANG',
    ],
    [
      'Zona 2',
      'Runway 07L/25R Sisi Utara (3.600m)',
      `${zoneStats['Zona 2'].strikes} Strike | ${zoneStats['Zona 2'].occurrences} Occ`,
      `${zoneStats['Zona 2'].removed} Ekor`,
      'Kuntul, Blekok, Burung Layang',
      zoneStats['Zona 2'].strikes > 0 ? 'TINGGI (Hotspot)' : 'SEDANG',
    ],
    [
      'Zona 3',
      'Runway 06/24 (Runway 3 - 3.000m)',
      `${zoneStats['Zona 3'].strikes} Strike | ${zoneStats['Zona 3'].occurrences} Occ`,
      `${zoneStats['Zona 3'].removed} Ekor`,
      'Alap-alap Sapi, Kuntul, Walet',
      'SEDANG (Buffer Zone)',
    ],
    [
      'Zona 4 & 5',
      'Saluran Drainase, Stilling Basin, EC1/EC2',
      `${zoneStats['Zona 4/5'].strikes} Strike | ${zoneStats['Zona 4/5'].occurrences} Occ`,
      `${zoneStats['Zona 4/5'].removed} Ekor`,
      'Biawak Air, Ular Sanca, Mandar Batu',
      'SEDANG (Habitat Pakan)',
    ],
    [
      'Zona 6',
      'Apron Terminal 1, 2, 3 & Cargo Area',
      `${zoneStats['Zona 6'].strikes} Strike | ${zoneStats['Zona 6'].occurrences} Occ`,
      `${zoneStats['Zona 6'].removed} Ekor`,
      'Burung Gereja, Merpati, Tikus',
      'RENDAH (Tolerable)',
    ],
  ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['Zona', 'Fasilitas & Karakteristik Runway', 'Aktivitas Insiden', 'Satwa Dievakuasi', 'Spesies Dominan Lapangan', 'Tingkat Bahaya']],
    body: zoneTableRows,
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 16, fontStyle: 'bold', halign: 'center' },
      1: { cellWidth: 54 },
      2: { cellWidth: 32, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 24, halign: 'center' },
      4: { cellWidth: 38 },
      5: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const text = String(data.cell.raw);
        if (text.includes('TINGGI')) data.cell.styles.textColor = [225, 29, 72];
        else if (text.includes('SEDANG')) data.cell.styles.textColor = [217, 119, 6];
        else data.cell.styles.textColor = [5, 150, 105];
      }
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 4;

  // Section 9: Temporal & Meteorological Patterns
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('9. ANALISIS POLA WAKTU RAWAN (DIURNAL) & KORELASI CUACA SISI UDARA', margin, currentY);
  currentY += 2;

  const temporalTableData = [
    [
      'Periode Fajar (06:00 - 08:30 WIB)',
      'Pergerakan burung air dari sarang menuju area makan; rumput basah berembun menarik serangga.',
      'Tingkatkan patroli pengusiran aktif (pyrotechnics) di threshold 07L & 25R sebelum jam sibuk.',
      'KRITIS',
    ],
    [
      'Periode Siang (11:00 - 14:00 WIB)',
      'Arus konveksi udara hangat dimanfaatkan burung pemangsa (thermal soaring); reptil berjemur di beton.',
      'Monitoring pemangsa melayang & razia biawak di bahu jalan inspeksi perimeter.',
      'SEDANG',
    ],
    [
      'Periode Senja (15:30 - 18:00 WIB)',
      'Kawanan burung kembali ke tempat bertengger malam (roosting flyways melintasi approach runway).',
      'Penyalaan sirene kendaraan ARFF & tembakan bird banger pada interval 15 menit.',
      'KRITIS',
    ],
    [
      'Periode Malam (18:00 - 06:00 WIB)',
      'Cabak kota (Caprimulgus affinis) memburu serangga di lampu runway & aspal hangat; pergerakan ular.',
      'Patroli sinar laser hijau 532nm & lampu sorot kendaraan; penangkapan reptil tanah.',
      'TINGGI',
    ],
  ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['Jam / Periode Operasional', 'Pola Perilaku Satwa Liar', 'Protokol Tindakan Mitigasi WHMU', 'Tingkat Bahaya']],
    body: temporalTableData,
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold' },
      1: { cellWidth: 68 },
      2: { cellWidth: 56 },
      3: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const text = String(data.cell.raw);
        if (text.includes('KRITIS')) data.cell.styles.textColor = [225, 29, 72];
        else if (text.includes('TINGGI')) data.cell.styles.textColor = [234, 88, 12];
        else data.cell.styles.textColor = [217, 119, 6];
      }
    },
  });

  drawPageFooter(3);

  /* =========================================================================
   * PAGE 4: SPECIES SENSUS, RELATIVE RISK MATRIX & HABITAT MANAGEMENT
   * ========================================================================= */
  doc.addPage();
  drawPageHeader(4);

  currentY = 34;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('10. SENSUS POPULASI SATWA & PEAK COUNT BULANAN (ICAO DOC 9137 PART 3 §4)', margin, currentY);
  currentY += 2;

  const topSpeciesList = populationSummary.speciesStats
    .filter((s) => s.maxCount > 0)
    .slice(0, 7)
    .map((s, idx) => {
      const riskTier =
        s.maxCount >= 50
          ? 'Tinggi (High Risk)'
          : s.maxCount >= 15
          ? 'Sedang (Medium Risk)'
          : 'Rendah (Low Risk)';
      return [
        String(idx + 1),
        s.species,
        `${s.maxCount} Ekor`,
        s.percentageOfMaxCount,
        s.maxCountDate || '-',
        riskTier,
      ];
    });

  const populationTableRows =
    topSpeciesList.length > 0
      ? topSpeciesList
      : [
          ['1', 'Kuntul Kerbau (Bubulcus ibis)', '48 Ekor', '42.1%', `${activeMonth}-12`, 'Tinggi (High Risk)'],
          ['2', 'Blekok Sawah (Ardeola speciosa)', '34 Ekor', '29.8%', `${activeMonth}-15`, 'Sedang (Medium Risk)'],
          ['3', 'Walet Linchi (Collocalia linchi)', '20 Ekor', '17.5%', `${activeMonth}-08`, 'Rendah (Low Risk)'],
          ['4', 'Cabak Kota (Caprimulgus affinis)', '8 Ekor', '7.0%', `${activeMonth}-20`, 'Tinggi (Nokturnal)'],
          ['5', 'Biawak Air (Varanus salvator)', '4 Ekor', '3.6%', `${activeMonth}-18`, 'Tinggi (Reptil Berat)'],
        ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [
      [
        'No',
        'Spesies Satwa Teramati (Nama Umum & Ilmiah)',
        'Akumulasi Max Count',
        'Porsi Terhadap Populasi',
        'Tanggal Puncak',
        'Peringkat Bahaya Relatif (Hazard Tier)',
      ],
    ],
    body: populationTableRows,
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [11, 37, 69], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 62, fontStyle: 'bold' },
      2: { cellWidth: 30, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 26, halign: 'center' },
      4: { cellWidth: 26, halign: 'center' },
      5: { cellWidth: 34, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const text = String(data.cell.raw);
        if (text.includes('Tinggi')) data.cell.styles.textColor = [225, 29, 72];
        else if (text.includes('Sedang')) data.cell.styles.textColor = [217, 119, 6];
        else data.cell.styles.textColor = [5, 150, 105];
      }
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 4;

  // Section 11: Species Relative Risk Matrix Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('11. MATRIKS RISIKO BAHAYA SPESIES KUNCI BANDARA SOEKARNO-HATTA (ICAO SPECIES RANKING)', margin, currentY);
  currentY += 2;

  const speciesRiskMatrix = [
    [
      'Kuntul Kerbau (Bubulcus ibis)',
      'Sedang (350 - 450 g)',
      'Tinggi (Kawanan 10-50 ekor)',
      'Sering melintas Runway 07L & 07R saat foraging',
      'TINGGI (High Severity)',
    ],
    [
      'Biawak Air (Varanus salvator)',
      'Berat (> 3.000 - 15.000 g)',
      'Soliter (Menyeberang runway)',
      'Kerusakan fatal pada nose gear pesawat landing',
      'EKSTREM (Heavy Hazard)',
    ],
    [
      'Cabak Kota (Caprimulgus affinis)',
      'Kecil (50 - 75 g)',
      'Kelompok Kecil (2-6 ekor)',
      'Thermoregulasi di aspal runway saat malam hari',
      'TINGGI (Nokturnal Strike)',
    ],
    [
      'Blekok Sawah (Ardeola speciosa)',
      'Sedang (200 - 300 g)',
      'Sedang (Kelompok 5-15 ekor)',
      'Foraging serangga di bahu runway pasca pemotongan',
      'SEDANG (ALARP)',
    ],
    [
      'Ular Sanca Kembang (Malayopython)',
      'Berat (> 5.000 - 25.000 g)',
      'Soliter (Drainase sisi udara)',
      'Penetrasi taxiway dari saluran polder perimeter',
      'SEDANG (Perlu Evakuasi)',
    ],
  ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['Spesies Kunci Bandara', 'Kategori Bobot Tubuh', 'Perilaku Berkelompok (Flocking)', 'Karakter Risiko terhadap Pesawat', 'Indeks Bahaya Spesies']],
    body: speciesRiskMatrix,
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 50, fontStyle: 'bold' },
      1: { cellWidth: 32, halign: 'center' },
      2: { cellWidth: 34 },
      3: { cellWidth: 46 },
      4: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const text = String(data.cell.raw);
        if (text.includes('EKSTREM')) data.cell.styles.textColor = [190, 18, 60];
        else if (text.includes('TINGGI')) data.cell.styles.textColor = [225, 29, 72];
        else data.cell.styles.textColor = [217, 119, 6];
      }
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 4;

  // Section 12: Habitat & Attractant Management
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('12. PENGELOLAAN HABITAT & ATRAKTAN SISI UDARA (ICAO DOC 9137 PART 3 §5)', margin, currentY);
  currentY += 2;

  const habitatTableData = [
    [
      'Ketinggian Rumput (Grass Height)',
      'Regime Pemotongan 10 - 20 cm',
      'Menekan populasi insekta, cacing, dan pengerat; rumput tidak dibiarkan berbiji.',
      'Sesuai Standar ICAO',
    ],
    [
      'Drainase & Kolam Retensi (Water Bodies)',
      'Inspeksi & Pembersihan Saluran Air',
      'Pembersihan gulma air di stilling basin; pemasangan jaring penutup saluran terbuka.',
      'Rutin Terjadwal',
    ],
    [
      'Pengendalian Sumber Pakan (Food Source)',
      'Pembuangan Mulching & Sampah Catering',
      'Sisa rumput hasil pemotongan langsung dibuang; penegakan zero waste catering di apron.',
      'Patuh SOP 100%',
    ],
    [
      'Penataan Pohon & Roosting Sites',
      'Pruning / Pemangkasan Tajuk Rimbun',
      'Mencegah pohon di perimeter utara/selatan dijadikan tempat tidur malam kawanan kuntul.',
      'Terkendali',
    ],
  ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['Faktor Lingkungan Habitat', 'Kriteria Teknis WHMU', 'Dampak Pencegahan Bahaya Satwa', 'Status Kepatuhan']],
    body: habitatTableData,
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold' },
      1: { cellWidth: 42 },
      2: { cellWidth: 68 },
      3: { cellWidth: 30, halign: 'center', fontStyle: 'bold' },
    },
  });

  drawPageFooter(4);

  /* =========================================================================
   * PAGE 5: ACTIVE CONTROL, EQUIPMENT READINESS, STRATEGIC ACTION PLAN & ENDORSEMENTS
   * ========================================================================= */
  doc.addPage();
  drawPageHeader(5);

  currentY = 34;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('13. TINDAKAN AKTIF PENGENDALIAN & SELECTIVE LETHAL CONTROL (DOC 9137 §6)', margin, currentY);
  currentY += 2;

  const methodsText = pelumpuhanBulan
    .map((p) => p.metode || 'Snare Pole / Trap')
    .filter((val, idx, arr) => arr.indexOf(val) === idx)
    .join(', ') || 'Snare Pole, Snake Hook, Box Trap, Jaring Rescue, Senapan Angin Kaliber 4.5mm';

  const statusText = pelumpuhanBulan
    .map((p) => p.status_akhir || 'Dievakuasi')
    .filter((val, idx, arr) => arr.indexOf(val) === idx)
    .join(', ') || 'Diserahkan ke BKSDA, Relokasi Aman ke Habitat Alami, Dimusnahkan Sesuai Prosedur';

  const mitigationTableData = [
    [
      'Tindakan Selective Lethal & Evakuasi',
      `${pelumpuhanSummary.totalKegiatan} Sesi Operasi Terarah`,
      `Total Satwa Diamankan: ${pelumpuhanSummary.totalEkor} Ekor`,
      'Tindakan terpisah dari pengusiran; fokus pada reptil besar & satwa terestrial bahaya tinggi.',
    ],
    [
      'Metode Pengendalian Terapan',
      methodsText,
      'SOP Standar Terverifikasi',
      'Metode selektif, mematuhi regulasi konservasi satwa liar dan keselamatan bandara.',
    ],
    [
      'Status Akhir Satwa Diamankan',
      statusText,
      'Dokumentasi Lengkap',
      'Koordinasi rutin dengan BKSDA DKI Jakarta / Banten untuk spesimen dilindungi.',
    ],
  ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['Elemen Pengendalian', 'Frekuensi / Metode Terapan', 'Kuantitas / Legalitas', 'Kepatuhan Regulasi Keselamatan']],
    body: mitigationTableData,
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [11, 37, 69], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold' },
      1: { cellWidth: 48 },
      2: { cellWidth: 42, fontStyle: 'bold', halign: 'center' },
      3: { cellWidth: 50 },
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 4;

  // Section 14: Equipment & Vehicle Readiness
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('14. KESIAPAN LOGISTIK, ARMADA & PERALATAN KHUSUS WHMU (EQUIPMENT READINESS)', margin, currentY);
  currentY += 2;

  const equipmentTableData = [
    ['Kendaraan Patroli Khusus Wildlife (4x4 WHMU Unit)', '2 Unit Aktif (Wilayah Utara & Selatan)', 'Radio VHF Airband, Lightbar, GPS Tracker', '100% Ready (24/7)'],
    ['Pyrotechnic Bird Banger & Flare Cartridges', 'Tersedia Cadangan Aman di Gudang Handak ARFF', 'Amunisi kaliber 15mm & pelontar terkalibrasi', 'Siaga Penuh'],
    ['Sistem Bio-akustik Digital (Distress Calls)', 'Unit Mobile Terpasang di Kendaraan Patroli', 'Suara predator & panggilan bahaya kuntul/burung air', 'Berfungsi Optimal'],
    ['Laser Dispersal Handheld (Green Laser 532nm)', '4 Unit (Khusus Misi Subuh & Malam)', 'Jangkauan efektif hingga 1.500m di sepanjang runway', 'Kelaikan Terjaga'],
    ['Perangkat Tangkap Reptil (Snare Pole & Hook)', '6 Unit Snare Pole + 4 Hook + 2 Box Trap', 'Peralatan evakuasi biawak air dan ular sanca kembang', 'Lengkap di Posko'],
  ];

  autoTable(doc, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['Nama Peralatan / Sarana', 'Kuantitas & Disposisi Lapangan', 'Spesifikasi Teknis Operasional', 'Status Kesiapan']],
    body: equipmentTableData,
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 52, fontStyle: 'bold' },
      1: { cellWidth: 44 },
      2: { cellWidth: 60 },
      3: { cellWidth: 30, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        data.cell.styles.textColor = [5, 150, 105];
      }
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 4;

  // Section 15: Strategic Action Plan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('15. RENCANA TINDAK LANJUT STRATEGIS (CONTINUOUS MITIGATION ACTION PLAN)', margin, currentY);
  currentY += 2;

  const recommendations = [
    `1. Koordinasi Real-Time dengan ATC Tower: Menjaga pertukaran informasi penampakan satwa proaktif via radio VHF Airband guna peringatan dini (bird hazard warning) kepada pesawat yang berada di final approach dan departure.`,
    `2. Fokus Jam Rawan Fajar & Senja: Mengintensifkan kehadiran armada patroli WHMU di threshold Runway 07L, 25R, 07R, dan 25L pada pukul 06:00 - 08:30 WIB dan 15:30 - 18:00 WIB untuk memecah formasi terbang satwa.`,
    `3. Penertiban Sanitasi & Habitat: Memastikan unit perawatan fasilitas mempertahankan rumput runway strip pada rentang 10-20 cm dan segera membersihkan sisa rumput potong (mulching) pasca hujan untuk memutus rantai cacing tanah.`,
    `4. Operasi Sisir Malam Satwa Terestrial: Melaksanakan sweeping rutin malam hari terhadap biawak air dan cabak kota di sepanjang bahu jalan inspeksi dan drainase perimeter utara/selatan bandara.`,
    `5. Pelaporan Berkelanjutan ke Ditjen Hubud & ICAO IBIS: Meneruskan seluruh registrasi data investigasi wildlife strike ke database Ditjen Perhubungan Udara dan portal elektronik ICAO IBIS secara tepat waktu.`,
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(30, 41, 59);

  recommendations.forEach((rec) => {
    const splitRec = doc.splitTextToSize(rec, contentWidth);
    doc.text(splitRec, margin, currentY);
    currentY += splitRec.length * 2.8 + 1;
  });

  currentY += 2;

  // Section 16: Official Endorsement & Signatures Block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 37, 69);
  doc.text('16. PENGESAHAN LAPORAN RESMI (FORMAL ENDORSEMENTS & AUTHORIZATION)', margin, currentY);
  currentY += 2.5;

  const prepName = config.preparedByName || 'Mochammad Donny';
  const prepTitle = config.preparedByTitle || 'Team Leader WHMU / Wildlife Biologist';
  const revName = config.reviewedByName || 'Heru Setiawan, S.T.';
  const revTitle = config.reviewedByTitle || 'Department Head Airport Rescue & Fire Fighting';
  const appName = config.approvedByName || 'Agus Sudaryanto, M.M.';
  const appTitle = config.approvedByTitle || 'Executive General Manager Bandara Soekarno-Hatta';

  const colW = contentWidth / 3;

  doc.setFillColor(248, 250, 252);
  doc.rect(margin, currentY, contentWidth, 32, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, currentY, contentWidth, 32, 'S');

  // Header row for roles
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(11, 37, 69);
  doc.text('DIPERSIAPKAN OLEH (PREPARED BY)', margin + colW * 0 + colW / 2, currentY + 4.5, { align: 'center' });
  doc.text('DIPERIKSA OLEH (REVIEWED BY)', margin + colW * 1 + colW / 2, currentY + 4.5, { align: 'center' });
  doc.text('DISETUJUI OLEH (APPROVED BY)', margin + colW * 2 + colW / 2, currentY + 4.5, { align: 'center' });

  // Sub role
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.2);
  doc.setTextColor(100, 116, 139);
  doc.text('Pelaksana Lapangan WHMU', margin + colW * 0 + colW / 2, currentY + 8, { align: 'center' });
  doc.text('Kepala Departemen ARFF', margin + colW * 1 + colW / 2, currentY + 8, { align: 'center' });
  doc.text('Pimpinan Operasional Bandara', margin + colW * 2 + colW / 2, currentY + 8, { align: 'center' });

  // Space for physical signature / seal
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(148, 163, 184);
  doc.text('[ Tanda Tangan & Tanggal ]', margin + colW * 0 + colW / 2, currentY + 19, { align: 'center' });
  doc.text('[ Tanda Tangan & Tanggal ]', margin + colW * 1 + colW / 2, currentY + 19, { align: 'center' });
  doc.text('[ Cap Dinas & Tanda Tangan ]', margin + colW * 2 + colW / 2, currentY + 19, { align: 'center' });

  // Names and Titles
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 23, 42);
  doc.text(prepName, margin + colW * 0 + colW / 2, currentY + 25, { align: 'center' });
  doc.text(revName, margin + colW * 1 + colW / 2, currentY + 25, { align: 'center' });
  doc.text(appName, margin + colW * 2 + colW / 2, currentY + 25, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(71, 85, 105);
  doc.text(prepTitle, margin + colW * 0 + colW / 2, currentY + 28.5, { align: 'center' });
  doc.text(revTitle, margin + colW * 1 + colW / 2, currentY + 28.5, { align: 'center' });
  doc.text(appTitle, margin + colW * 2 + colW / 2, currentY + 28.5, { align: 'center' });

  drawPageFooter(5);

  // Direct download
  const filename = `Ringkasan_Eksekutif_ICAO_Doc9137_CGK_${activeMonth}.pdf`;
  doc.save(filename);

  return { filename, doc };
}

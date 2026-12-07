import * as XLSX from 'xlsx-js-style';
import {
  AppState,
  BULAN_ID,
  KegiatanHarian,
  KegiatanPelumpuhan,
  MonitoringHabitat,
  PopulasiBurungRecord,
  SPECIES_LIST,
  WildlifeOccurrence,
  WildlifeStrike,
} from '../types';
import {
  dailySpeciesCount,
  isDateInMonth,
  getPelumpuhanCount,
  cleanSpeciesName,
  getPelumpuhanSummary,
} from './calculations';
import {
  styleWorksheetWithRiskMatrix,
  formatRiskCellDisplay,
  create5x5RiskMatrixSheet,
} from './excelRiskStyler';

export function exportWorkbook(state: AppState, activeMonth: string, airportName: string = 'PT Angkasa Pura Indonesia – Bandara Internasional Soekarno-Hatta (CGK)') {
  const [yearStr, monthStr] = (activeMonth || new Date().toISOString().slice(0, 7)).split('-');
  const monthIdx = Number(monthStr) - 1;
  const monthName = BULAN_ID[monthIdx] || 'BULAN';
  const wb = XLSX.utils.book_new();

  const createSheetWithHeader = (
    title: string,
    subTitle: string,
    tableHeaders: string[],
    dataRows: (string | number | null | undefined)[][]
  ) => {
    const aoa: (string | number | null | undefined)[][] = [
      [airportName],
      ['Unit Wildlife Hazard Management — Divisi ARFF'],
      [title],
      [`PERIODE: ${monthName} TAHUN ${yearStr}`],
      [],
      tableHeaders,
    ];
    dataRows.forEach((row) => aoa.push(row));

    // Signatures at bottom: PIC Wildlife Hazard & Wildlife Hazard Department Head (tanpa nama dan NIP)
    const leftCol = tableHeaders.length > 2 ? 1 : 0;
    const rightCol = tableHeaders.length > 2 ? Math.max(2, Math.min(tableHeaders.length - 2, 5)) : 1;

    const makeRow = (l: string, r: string) => {
      const row = new Array(Math.max(tableHeaders.length, rightCol + 1)).fill('');
      row[leftCol] = l;
      row[rightCol] = r;
      return row;
    };

    aoa.push([]);
    aoa.push([]);
    aoa.push(makeRow('Dibuat Oleh,', 'Mengetahui & Menyetujui,'));
    aoa.push(makeRow('PIC Wildlife Hazard', 'Wildlife Hazard Department Head'));
    aoa.push([]);
    aoa.push([]);
    aoa.push([]);
    aoa.push(makeRow('( PIC Wildlife Hazard )', '( Wildlife Hazard Department Head )'));

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Apply automatic 5x5 Risk Matrix cell coloring and professional styling
    styleWorksheetWithRiskMatrix(ws, tableHeaders, 5, dataRows.length);

    return ws;
  };

  // 1. 1.5. KEGIATAN HARIAN
  {
    const list = state.harian
      .filter((r) => isDateInMonth(r.tanggal, activeMonth))
      .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || '') || (a.waktu || '').localeCompare(b.waktu || '') || (a.nomor || '').localeCompare(b.nomor || ''));
    const headers = [
      'No',
      'Tanggal',
      'Shift',
      'Jenis Patroli',
      'Waktu Inspeksi',
      'Zona',
      'Hasil Inspeksi / Temuan',
      'Nilai Risiko Sebelum Tindak Lanjut (Inherent Risk / Initial Risk)',
      'Tindak Lanjut Temuan',
      'Criteria',
      'Nilai Risiko Sesudah Tindak Lanjut (Residual Risk)',
      'Status',
      'PIC / Penanggung Jawab',
      'Lampiran',
    ];
    const rows = list.map((r, i) => [
      i + 1,
      r.tanggal,
      r.shift,
      r.jenis_patroli,
      r.waktu,
      r.zona,
      r.temuan,
      formatRiskCellDisplay(r.risiko_awal, r.risiko_awal_p, r.risiko_awal_s),
      r.tindak_lanjut,
      r.kriteria,
      formatRiskCellDisplay(r.risiko_akhir, r.risiko_akhir_p, r.risiko_akhir_s),
      r.status,
      r.pic,
      r.lampiran ? (r.lampiran_nama || 'Ada Lampiran') : 'Nihil',
    ]);
    const ws = createSheetWithHeader('1.5. KEGIATAN HARIAN', 'LOG PATROLI & INSPEKSI WILDLIFE HAZARD', headers, rows);
    XLSX.utils.book_append_sheet(wb, ws, '1.5. KEGIATAN HARIAN');
  }

  // 1.1 MATRIKS RISIKO 5X5 (ICAO DOC 9137 & DOC 9859)
  {
    const harianList = state.harian.filter((r) => isDateInMonth(r.tanggal, activeMonth));
    const wsMatrix = create5x5RiskMatrixSheet(harianList, `${monthName} ${yearStr}`, airportName);
    XLSX.utils.book_append_sheet(wb, wsMatrix, 'MATRIKS RISIKO 5X5');
  }

  // 2. 1.6. KEGIATAN PELUMPUHAN
  {
    const list = state.pelumpuhan
      .filter((r) => isDateInMonth(r.tanggal, activeMonth))
      .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || '') || (a.waktu || '').localeCompare(b.waktu || '') || (a.nomor || '').localeCompare(b.nomor || ''));
    const summary = getPelumpuhanSummary(list);
    const headers = [
      'No',
      'Tanggal',
      'Shift',
      'Jenis Patroli',
      'Kegiatan / Lokasi',
      'Ragam Spesies Satwa Liar',
      'Jumlah (Ekor)',
      'Nilai Risiko Sebelum Tindak Lanjut (Inherent Risk / Initial Risk)',
      'Tindak Lanjut / Mitigasi',
      'Criteria',
      'Nilai Risiko Sesudah Tindak Lanjut (Residual Risk)',
      'Status',
      'Petugas',
    ];
    const rows = list.map((r, i) => {
      let speciesText = cleanSpeciesName(r.jenis_satwa);
      if (r.item_satwa && r.item_satwa.length > 0) {
        speciesText = r.item_satwa
          .map((it: any) => `${it.jenis_satwa} (${it.jumlah} ekor${it.metode ? ` - ${it.metode}` : ''})`)
          .join('; ');
      }
      return [
        i + 1,
        r.tanggal,
        r.shift || 'Dinas Pagi',
        r.jenis_patroli || 'Patroli Awal',
        r.lokasi,
        speciesText,
        getPelumpuhanCount(r),
        formatRiskCellDisplay(r.risiko_awal, r.risiko_awal_p, r.risiko_awal_s),
        r.tindak_lanjut,
        r.kriteria,
        formatRiskCellDisplay(r.risiko_akhir, r.risiko_akhir_p, r.risiko_akhir_s),
        r.status,
        r.petugas,
      ];
    });

    // Summary row for total accumulation
    if (rows.length > 0) {
      rows.push([
        '',
        'TOTAL AKUMULASI',
        '',
        '',
        `${summary.totalKegiatan} Kegiatan`,
        `${summary.speciesBreakdown.length} Ragam Jenis Satwa`,
        summary.totalEkor,
        '',
        '',
        '',
        '',
        '',
        '',
      ]);
    }

    const ws = createSheetWithHeader('1.6. KEGIATAN PELUMPUHAN', 'TINDAKAN PELUMPUHAN DAN RELOKASI SATWA', headers, rows);
    XLSX.utils.book_append_sheet(wb, ws, '1.6. KEGIATAN PELUMPUHAN');
  }

  // 2.1 1.6.1 REKAP PELUMPUHAN (Akumulasi Ekor & Ragam Spesies Per Bulan)
  {
    const groupedPelumpuhan: Record<string, typeof state.pelumpuhan> = {};
    state.pelumpuhan.forEach((r) => {
      if (!r.tanggal) return;
      const ym = r.tanggal.slice(0, 7);
      if (!groupedPelumpuhan[ym]) groupedPelumpuhan[ym] = [];
      groupedPelumpuhan[ym].push(r);
    });

    const sortedYm = Object.keys(groupedPelumpuhan).sort();
    const rekapPelumpuhanHeaders = [
      'No',
      'Periode Bulan',
      'Total Satwa Dilumpuhkan (Ekor)',
      'Total Kegiatan Operasi',
      'Ragam Spesies Satwa Liar (Rincian & Jumlah)',
    ];

    const rekapPelumpuhanRows = sortedYm.map((ym, idx) => {
      const [yStr, mStr] = ym.split('-');
      const y = Number(yStr);
      const m = Number(mStr);
      const periode = m >= 1 && m <= 12 ? `${BULAN_ID[m - 1]} ${y}` : ym;
      const monSummary = getPelumpuhanSummary(groupedPelumpuhan[ym]);

      const speciesText = monSummary.speciesBreakdown
        .map((s) => `${s.species} (${s.ekor} ekor)`)
        .join('; ');

      return [
        idx + 1,
        periode,
        monSummary.totalEkor,
        monSummary.totalKegiatan,
        speciesText,
      ];
    });

    if (rekapPelumpuhanRows.length > 0) {
      const overall = getPelumpuhanSummary(state.pelumpuhan);
      rekapPelumpuhanRows.push([]);
      rekapPelumpuhanRows.push([
        '',
        'TOTAL AKUMULASI SISTEM',
        overall.totalEkor,
        overall.totalKegiatan,
        `${overall.speciesBreakdown.length} Ragam Spesies: ` +
          overall.speciesBreakdown.map((s) => `${s.species} (${s.ekor})`).join(', '),
      ]);
    }

    const wsRekapPelumpuhan = createSheetWithHeader(
      'REKAP PELUMPUHAN',
      'REKAPITULASI PELUMPUHAN & RELOKASI SATWA LIAR (AKUMULASI EKOR & RAGAM SPESIES PER BULAN)',
      rekapPelumpuhanHeaders,
      rekapPelumpuhanRows
    );
    XLSX.utils.book_append_sheet(wb, wsRekapPelumpuhan, 'REKAP PELUMPUHAN');
  }

  // 3. 1.7. POPULASI BURUNG (Wide format date x species)
  {
    const monthRows = state.populasi
      .filter((r) => isDateInMonth(r.tanggal, activeMonth))
      .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''));
    const speciesUsed = SPECIES_LIST.filter((sp) => monthRows.some((r) => r.counts && r.counts[sp] != null));
    const activeSpecies = speciesUsed.length > 0 ? speciesUsed : SPECIES_LIST.slice(0, 10);
    const headers = ['Bulan/Tanggal/Tahun', ...activeSpecies];
    const rows = monthRows.map((r) => [
      r.tanggal,
      ...activeSpecies.map((sp) => dailySpeciesCount(sp, r.counts?.[sp]) ?? ''),
    ]);

    // Add Akumulasi Bulanan dari Max Count rows
    if (monthRows.length > 0) {
      const accumulatedRow: (string | number)[] = ['AKUMULASI BULANAN (DARI MAX COUNT)'];
      const dateRow: (string | number)[] = ['TANGGAL MAX COUNT TERCATAT'];
      const avgRow: (string | number)[] = ['RATA-RATA HARIAN (HARI TERAMATI)'];
      const freqRow: (string | number)[] = ['FREKUENSI KEMUNCULAN (HARI)'];

      activeSpecies.forEach((sp) => {
        let totalDaily = 0;
        let maxVal = 0;
        let maxDate = '';
        let days = 0;
        monthRows.forEach((r) => {
          const val = dailySpeciesCount(sp, r.counts?.[sp]);
          if (val !== null && val !== undefined && val > 0) {
            totalDaily += val;
            days += 1;
            if (val > maxVal) {
              maxVal = val;
              maxDate = r.tanggal;
            }
          }
        });
        accumulatedRow.push(maxVal > 0 ? maxVal : 0);
        dateRow.push(maxDate ? `Tgl ${maxDate.slice(8, 10)}` : '-');
        avgRow.push(days > 0 ? Number((totalDaily / days).toFixed(1)) : 0);
        freqRow.push(`${days} hari`);
      });

      rows.push([]);
      rows.push(accumulatedRow);
      rows.push(dateRow);
      rows.push(avgRow);
      rows.push(freqRow);
    }

    const ws = createSheetWithHeader('POPULASI BURUNG', 'FORMULIR IDENTIFIKASI SATWA LIAR (AKUMULASI DARI MAX COUNT TIAP JENIS SATWA LIAR)', headers, rows);
    XLSX.utils.book_append_sheet(wb, ws, 'POPULASI BURUNG');
  }

  // 4. HISTORY POPULASI BURUNG (HISTORY AKUMULASI BULANAN DARI MAX COUNT)
  {
    const monthSet = new Set<string>();
    state.populasi.forEach((r) => {
      if (r.tanggal) {
        const ym = r.tanggal.slice(0, 7);
        const [y, m] = ym.split('-');
        const name = `${BULAN_ID[Number(m) - 1]} ${y}`;
        monthSet.add(name);
      }
    });
    const months = Array.from(monthSet);
    const speciesMaxMap: Record<string, Record<string, number>> = {};

    state.populasi.forEach((r) => {
      if (!r.tanggal) return;
      const [y, m] = r.tanggal.slice(0, 7).split('-');
      const lbl = `${BULAN_ID[Number(m) - 1]} ${y}`;
      Object.entries(r.counts || {}).forEach(([sp, pc]) => {
        const val = dailySpeciesCount(sp, pc);
        if (val !== null && val !== undefined && val > 0) {
          speciesMaxMap[sp] = speciesMaxMap[sp] || {};
          speciesMaxMap[sp][lbl] = Math.max(speciesMaxMap[sp][lbl] || 0, val);
        }
      });
    });

    const headers = ['Jenis Satwa', ...(months.length ? months : [monthName + ' ' + yearStr])];
    const rows: (string | number)[][] = Object.entries(speciesMaxMap).map(([sp, byMonth]) => [
      sp,
      ...(months.length ? months.map((m) => byMonth[m] ?? '') : [byMonth[monthName + ' ' + yearStr] ?? 0]),
    ]);

    if (months.length > 0 && Object.keys(speciesMaxMap).length > 0) {
      const totalAccumulationRow: (string | number)[] = ['TOTAL AKUMULASI BULANAN (DARI MAX COUNT)'];
      months.forEach((m) => {
        const total = Object.values(speciesMaxMap).reduce((sum, byMonth) => sum + (byMonth[m] || 0), 0);
        totalAccumulationRow.push(total);
      });
      rows.push([]);
      rows.push(totalAccumulationRow);
    }

    const ws = createSheetWithHeader('HISTORY POPULASI BURUNG', 'HISTORY AKUMULASI BULANAN DARI MAX COUNT SATWA LIAR', headers, rows);
    XLSX.utils.book_append_sheet(wb, ws, 'HISTORY POPULASI');
  }

  // 5. 1.8. PELAPORAN WILDLIFE STR
  {
    const list = state.strike
      .filter((r) => isDateInMonth(r.tanggal, activeMonth))
      .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || '') || (a.waktu || '').localeCompare(b.waktu || '') || (a.nomor || '').localeCompare(b.nomor || ''));
    const headers = [
      'Nomor Laporan',
      'Tanggal',
      'Strike Time',
      'Strike Phase',
      'Maskapai (Registrasi Pesawat)',
      'Aircraft Type',
      'Rute Pesawat',
      'Runway In Use',
      'Lokasi WLH Strike Terkonfirmasi',
      'Waktu Terkonfirmasi',
      'Jenis Satwa',
      'Kerusakan pada Pesawat',
      'Deskripsi Kerusakan',
      'Tindakan Awal',
      'Waktu Tindakan Awal',
      'Jenis Sampel',
      'Jumlah Sampel',
      'Personel Yang Bertugas',
      'Keterangan',
      'Lampiran',
    ];
    const rows = list.map((r) => [
      r.nomor,
      r.tanggal,
      r.waktu,
      r.fase,
      r.maskapai,
      r.aircraft_type,
      r.rute,
      r.runway,
      r.lokasi,
      r.waktu_terkonfirmasi,
      r.jenis_satwa,
      r.kerusakan,
      r.deskripsi_kerusakan,
      r.tindakan_awal,
      r.waktu_tindakan_awal,
      r.jenis_sampel,
      r.jumlah_sampel,
      r.personel,
      r.keterangan,
      r.lampiran ? (r.lampiran_nama || 'Ada Lampiran') : 'Nihil',
    ]);
    const ws = createSheetWithHeader('1.8. PELAPORAN WILDLIFE STR', 'LAPORAN INVESTIGASI WILDLIFE STRIKE', headers, rows);
    XLSX.utils.book_append_sheet(wb, ws, '1.8. PELAPORAN WILDLIFE STR');
  }

  // 6. 1.9. DATA WILDLIFE STRIKE (Summary by month)
  {
    const strikeSum: Record<string, { bird: number; other: number }> = {};
    state.strike.forEach((r) => {
      if (!r.tanggal) return;
      const [y, m] = r.tanggal.slice(0, 7).split('-');
      const lbl = `${BULAN_ID[Number(m) - 1]} ${y}`;
      strikeSum[lbl] = strikeSum[lbl] || { bird: 0, other: 0 };
      const isBird =
        (r.jenis_satwa || '').toLowerCase().includes('burung') ||
        (r.jenis_satwa || '').toLowerCase().includes('bird') ||
        !r.jenis_satwa;
      if (isBird) strikeSum[lbl].bird++;
      else strikeSum[lbl].other++;
    });

    const headers = ['Periode', 'BIRDSTRIKE', 'OTHERS WILDLIFE STRIKE'];
    const rows = Object.entries(strikeSum).map(([k, v]) => [k, v.bird, v.other || 'NIL']);
    const ws = createSheetWithHeader('1.9. DATA WILDLIFE STRIKE', 'RINGKASAN DATA WILDLIFE STRIKE BULANAN', headers, rows.length ? rows : [[monthName + ' ' + yearStr, 0, 'NIL']]);
    XLSX.utils.book_append_sheet(wb, ws, '1.9. DATA WILDLIFE STRIKE');
  }

  // 7. 1.10 WILDLIFE OCCURRENCE
  {
    const list = state.occurrence
      .filter((r) => isDateInMonth(r.tanggal, activeMonth))
      .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || '') || (a.waktu || '').localeCompare(b.waktu || '') || (a.nomor || '').localeCompare(b.nomor || ''));
    const headers = [
      'No',
      'Tanggal',
      'Waktu',
      'Sumber informasi',
      'Jenis Wildlife Hazard',
      'Jumlah Wildlife Hazard',
      'Lokasi Hazard',
      'Tindakan',
      'Hasil Tindakan',
      'Personel',
      'Lampiran',
    ];
    const rows = list.map((r) => [
      r.nomor,
      r.tanggal,
      r.waktu,
      r.sumber,
      r.jenis,
      r.jumlah,
      r.lokasi,
      r.tindakan,
      r.hasil,
      r.personel,
      r.lampiran ? (r.lampiran_nama || 'Ada Lampiran') : 'Nihil',
    ]);
    const ws = createSheetWithHeader('1.10 WILDLIFE OCCURRENCE', 'LOG LAPORAN WILDLIFE OCCURRENCE', headers, rows);
    XLSX.utils.book_append_sheet(wb, ws, '1.10 WILDLIFE OCCURRENCE');
  }

  // 8. 1.11. DATA WILDLIFE OCCURRENCE (Summary by month)
  {
    const occSum: Record<string, number> = {};
    state.occurrence.forEach((r) => {
      if (!r.tanggal) return;
      const [y, m] = r.tanggal.slice(0, 7).split('-');
      const lbl = `${BULAN_ID[Number(m) - 1]} ${y}`;
      occSum[lbl] = (occSum[lbl] || 0) + 1;
    });
    const headers = ['Periode', 'WILDLIFE OCCURRENCE REPORT'];
    const rows = Object.entries(occSum).map(([k, v]) => [k, v]);
    const ws = createSheetWithHeader('1.11. DATA WILDLIFE OCCURRENCE', 'RINGKASAN LAPORAN WILDLIFE OCCURRENCE', headers, rows.length ? rows : [[monthName + ' ' + yearStr, 0]]);
    XLSX.utils.book_append_sheet(wb, ws, '1.11. DATA OCCURRENCE');
  }

  // 9. 1.13.MONITORING HABITAT
  {
    const list = state.habitat
      .filter((r) => isDateInMonth(r.tanggal, activeMonth))
      .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || '') || (a.nomor || '').localeCompare(b.nomor || ''));
    const headers = ['No', 'Tanggal', 'Lokasi', 'Luas / Jumlah', 'Dokumentasi', 'Personel', 'Lampiran'];
    const rows = list.map((r) => [
      r.nomor,
      r.tanggal,
      r.lokasi,
      r.luas,
      r.dokumentasi,
      r.personel,
      r.lampiran ? (r.lampiran_nama || 'Ada Lampiran') : 'Nihil',
    ]);
    const ws = createSheetWithHeader('1.13.MONITORING HABITAT', 'LOG MONITORING VEGETASI & HABITAT SATWA', headers, rows);
    XLSX.utils.book_append_sheet(wb, ws, '1.13.MONITORING HABITAT');
  }

  const filename = `Lapbul_WildlifeHazard_${monthName}_${yearStr}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

export async function parseExcelFile(file: File): Promise<{
  harian: Partial<KegiatanHarian>[];
  pelumpuhan: Partial<KegiatanPelumpuhan>[];
  strike: Partial<WildlifeStrike>[];
  occurrence: Partial<WildlifeOccurrence>[];
  habitat: Partial<MonitoringHabitat>[];
}> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const result: {
    harian: Partial<KegiatanHarian>[];
    pelumpuhan: Partial<KegiatanPelumpuhan>[];
    strike: Partial<WildlifeStrike>[];
    occurrence: Partial<WildlifeOccurrence>[];
    habitat: Partial<MonitoringHabitat>[];
  } = {
    harian: [],
    pelumpuhan: [],
    strike: [],
    occurrence: [],
    habitat: [],
  };

  wb.SheetNames.forEach((sheetName) => {
    const ws = wb.Sheets[sheetName];
    const data: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
    if (!data || data.length < 5) return;

    // Find table header row (row with several non-empty strings)
    let headerRowIdx = -1;
    for (let r = 0; r < Math.min(data.length, 10); r++) {
      const row = data[r];
      if (Array.isArray(row) && row.filter((c) => typeof c === 'string' && c.length > 2).length >= 3) {
        headerRowIdx = r;
        break;
      }
    }
    if (headerRowIdx === -1) return;

    const headers = (data[headerRowIdx] as string[]).map((h) => String(h || '').toLowerCase().trim());
    const contentRows = data.slice(headerRowIdx + 1);

    const snLower = sheetName.toLowerCase();
    if (snLower.includes('harian')) {
      contentRows.forEach((row) => {
        if (!row || !row[1]) return;
        result.harian.push({
          tanggal: String(row[1] || '').trim(),
          shift: (row[2] || 'Dinas Pagi') as any,
          jenis_patroli: (row[3] || 'Patroli Awal') as any,
          waktu: String(row[4] || ''),
          zona: String(row[5] || ''),
          temuan: String(row[6] || ''),
          risiko_awal: String(row[7] || '9 - Medium'),
          tindak_lanjut: String(row[8] || ''),
          kriteria: (row[9] === 'Unsafe' ? 'Unsafe' : 'Safe') as any,
          risiko_akhir: String(row[10] || '2 - Low'),
          status: (row[11] || 'Closed') as any,
          pic: String(row[12] || 'Petugas'),
        });
      });
    } else if (snLower.includes('pelumpuhan')) {
      const colJumlah = headers.findIndex((h) => h.includes('jumlah') || h.includes('ekor'));
      const colSatwa = headers.findIndex((h) => h.includes('satwa'));
      const colLokasi = headers.findIndex((h) => h.includes('lokasi') || h.includes('kegiatan'));
      const hasJumlahCol = colJumlah !== -1;

      contentRows.forEach((row) => {
        if (!row || !row[1]) return;
        const rowStr = JSON.stringify(row).toLowerCase();
        if (rowStr.includes('total akumulasi')) return;

        let jenis = '';
        let jumlah = 1;
        let lokasi = '';
        let risikoAwal = '9 - Medium';
        let tindakLanjut = '';
        let kriteria: any = 'Safe Condition';
        let risikoAkhir = '2 - Low';
        let status: any = 'Closed';
        let petugas = 'Petugas';

        if (colSatwa !== -1) {
          jenis = String(row[colSatwa] || '').trim();
          lokasi = colLokasi !== -1 ? String(row[colLokasi] || '') : String(row[2] || '');
          if (colJumlah !== -1 && row[colJumlah] != null) {
            jumlah = Math.max(1, parseInt(String(row[colJumlah]), 10) || 1);
          } else {
            jumlah = getPelumpuhanCount({ jenis_satwa: jenis });
          }
          const offset = hasJumlahCol ? 5 : 4;
          risikoAwal = String(row[offset] || '9 - Medium');
          tindakLanjut = String(row[offset + 1] || '');
          kriteria = row[offset + 2] === 'Unsafe Condition' ? 'Unsafe Condition' : 'Safe Condition';
          risikoAkhir = String(row[offset + 3] || '2 - Low');
          status = (row[offset + 4] || 'Closed') as any;
          petugas = String(row[offset + 5] || 'Petugas');
        } else {
          lokasi = String(row[2] || '');
          const rawSatwa = String(row[3] || '');
          const maybeNum = parseInt(String(row[4] || ''), 10);
          if (!isNaN(maybeNum) && maybeNum > 0 && typeof row[4] === 'number') {
            jenis = rawSatwa;
            jumlah = maybeNum;
            risikoAwal = String(row[5] || '9 - Medium');
            tindakLanjut = String(row[6] || '');
            kriteria = row[7] === 'Unsafe Condition' ? 'Unsafe Condition' : 'Safe Condition';
            risikoAkhir = String(row[8] || '2 - Low');
            status = (row[9] || 'Closed') as any;
            petugas = String(row[10] || 'Petugas');
          } else {
            jenis = rawSatwa;
            jumlah = getPelumpuhanCount({ jenis_satwa: rawSatwa });
            risikoAwal = String(row[4] || '9 - Medium');
            tindakLanjut = String(row[5] || '');
            kriteria = row[6] === 'Unsafe Condition' ? 'Unsafe Condition' : 'Safe Condition';
            risikoAkhir = String(row[7] || '2 - Low');
            status = (row[8] || 'Closed') as any;
            petugas = String(row[9] || 'Petugas');
          }
        }

        result.pelumpuhan.push({
          tanggal: String(row[1] || '').trim(),
          lokasi,
          jenis_satwa: cleanSpeciesName(jenis),
          jumlah,
          risiko_awal: risikoAwal,
          tindak_lanjut: tindakLanjut,
          kriteria,
          risiko_akhir: risikoAkhir,
          status,
          petugas,
        });
      });
    } else if (snLower.includes('strike') && !snLower.includes('data')) {
      contentRows.forEach((row) => {
        if (!row || !row[1]) return;
        result.strike.push({
          nomor: String(row[0] || ''),
          tanggal: String(row[1] || ''),
          waktu: String(row[2] || ''),
          fase: String(row[3] || 'Approach'),
          maskapai: String(row[4] || ''),
          aircraft_type: String(row[5] || ''),
          rute: String(row[6] || ''),
          runway: String(row[7] || ''),
          lokasi: String(row[8] || ''),
          waktu_terkonfirmasi: (row[9] || 'Terkonfirmasi') as any,
          jenis_satwa: String(row[10] || ''),
          kerusakan: (row[11] || 'No') as any,
          deskripsi_kerusakan: String(row[12] || ''),
          tindakan_awal: String(row[13] || ''),
          waktu_tindakan_awal: String(row[14] || ''),
          jenis_sampel: String(row[15] || ''),
          jumlah_sampel: String(row[16] || ''),
          personel: String(row[17] || ''),
          keterangan: String(row[18] || ''),
        });
      });
    }
  });

  return result;
}

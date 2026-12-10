import * as XLSX from 'xlsx-js-style';
import { PatrolSession } from '../types';
import { printHtmlDocument } from './pageExportHandler';
import { getWildlifeLogoUrl } from './wildlifeLogo';

const AIRPORT_NAME = 'BANDARA INTERNASIONAL SOEKARNO-HATTA (CGK / WIII)';
const UNIT_NAME = 'UNIT WILDLIFE HAZARD MANAGEMENT — AIRPORT OPERATION & SAFETY';

/**
 * Format date YYYY-MM-DD into Indonesian day and date, e.g. "Senin, 28 September 2026"
 */
export function formatDayDateIndo(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr + 'T00:00:00+07:00');
    const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const monthNames = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const day = dayNames[d.getDay()];
    const date = d.getDate();
    const month = monthNames[d.getMonth()];
    const year = d.getFullYear();
    return `${day}, ${date} ${month} ${year}`;
  } catch {
    return dateStr;
  }
}

/**
 * Export a single PatrolSession to a printable A4 PDF conforming to Section 10
 */
export function exportPatrolSessionToPdf(session: PatrolSession): void {
  const dayDate = formatDayDateIndo(session.tanggal);
  const printTimestamp = new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    dateStyle: 'full',
    timeStyle: 'medium',
  }) + ' WIB';

  const rowsHtml = session.observations.map((obs, idx) => {
    const awalStr = obs.jumlah_awal !== null ? `${obs.jumlah_awal} ekor` : '-';
    const akhirStr = obs.jumlah_akhir !== null ? `${obs.jumlah_akhir} ekor` : '-';
    let deltaBadge = '-';
    let deltaColor = '#475569';
    if (obs.perubahan_jumlah !== null) {
      if (obs.perubahan_jumlah > 0) {
        deltaBadge = `+${obs.perubahan_jumlah} (${obs.persentase_perubahan})`;
        deltaColor = '#b91c1c'; // merah jika bertambah (indikasi bahaya satwa meningkat)
      } else if (obs.perubahan_jumlah < 0) {
        deltaBadge = `${obs.perubahan_jumlah} (${obs.persentase_perubahan})`;
        deltaColor = '#15803d'; // hijau jika berkurang pasca patroli/mitigasi
      } else {
        deltaBadge = `0 (0.0%)`;
        deltaColor = '#64748b';
      }
    } else {
      deltaBadge = obs.persentase_perubahan || '-';
    }

    return `
      <tr style="border-bottom: 1px solid #cbd5e1; page-break-inside: avoid;">
        <td style="padding: 7px 10px; text-align: center; color: #475569; font-size: 11px;">${idx + 1}</td>
        <td style="padding: 7px 10px; font-weight: 600; color: #0f172a; font-size: 12px;">
          ${obs.nama_umum}
          ${obs.is_new_at_final ? '<span style="display:inline-block; margin-left:4px; padding:1px 5px; font-size:9px; background:#fef3c7; color:#92400e; border:1px solid #fcd34d; border-radius:3px;">Baru Teramati</span>' : ''}
          ${obs.nama_ilmiah ? `<div style="font-size: 10px; font-style: italic; color: #64748b; font-weight: normal;">${obs.nama_ilmiah}</div>` : ''}
        </td>
        <td style="padding: 7px 10px; text-align: right; font-weight: 600; font-size: 12px; color: #1e293b;">${awalStr}</td>
        <td style="padding: 7px 10px; text-align: right; font-weight: 600; font-size: 12px; color: #1e293b;">${akhirStr}</td>
        <td style="padding: 7px 10px; text-align: center; font-weight: 700; font-size: 11px; color: ${deltaColor};">${deltaBadge}</td>
        <td style="padding: 7px 10px; font-size: 11px; color: #334155;">${obs.catatan_petugas || '-'}</td>
      </tr>
    `;
  }).join('');

  const statusLabel = {
    draft: 'DRAFT (Belum Selesai)',
    menunggu_akhir: 'MENUNGGU PENGAMATAN AKHIR',
    menunggu_verifikasi: 'MENUNGGU VERIFIKASI SUPERVISOR',
    disetujui: 'DISETUJUI / RESMI',
    dikembalikan: 'DIKEMBALIKAN UNTUK KOREKSI',
  }[session.status] || session.status.toUpperCase();

  const statusBg = {
    draft: '#f1f5f9',
    menunggu_akhir: '#e0f2fe',
    menunggu_verifikasi: '#fef3c7',
    disetujui: '#dcfce7',
    dikembalikan: '#fee2e2',
  }[session.status] || '#f1f5f9';

  const statusColor = {
    draft: '#475569',
    menunggu_akhir: '#0369a1',
    menunggu_verifikasi: '#b45309',
    disetujui: '#15803d',
    dikembalikan: '#b91c1c',
  }[session.status] || '#1e293b';

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; max-width: 820px; margin: 0 auto; padding: 24px 32px; background: #ffffff;">
      <!-- KOP RESMI LAPORAN -->
      <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 3px double #0284c7; padding-bottom: 14px; margin-bottom: 18px; gap: 12px;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <img
            src="${getWildlifeLogoUrl()}"
            alt="Logo WHMS Wildlife Hazard CGK"
            style="width: 52px; height: 52px; object-fit: contain; border-radius: 6px; background: #ffffff; border: 1px solid #cbd5e1; padding: 2px; flex-shrink: 0;"
          />
          <div>
            <div style="font-size: 11px; font-weight: 800; letter-spacing: 1px; color: #0284c7; text-transform: uppercase;">INJOURNEY AVIATION SERVICES — SISI UDARA</div>
            <div style="font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 2px;">${AIRPORT_NAME}</div>
            <div style="font-size: 11px; font-weight: 600; color: #475569;">${UNIT_NAME}</div>
          </div>
        </div>
        <div style="text-align: right;">
          <div style="display: inline-block; padding: 4px 10px; border-radius: 4px; font-size: 10px; font-weight: 800; background: ${statusBg}; color: ${statusColor}; border: 1px solid currentColor;">
            STATUS: ${statusLabel}
          </div>
          <div style="font-size: 10px; color: #64748b; margin-top: 5px;">No. Dokumen: <strong>${session.nomor_laporan}</strong></div>
        </div>
      </div>

      <!-- JUDUL UTAMA -->
      <div style="text-align: center; margin-bottom: 20px;">
        <h1 style="font-size: 17px; font-weight: 900; color: #0f172a; margin: 0; text-transform: uppercase; letter-spacing: 0.5px;">
          LAPORAN PENGAMATAN POPULASI BURUNG — WILDLIFE HAZARD
        </h1>
        <div style="font-size: 11px; color: #0284c7; font-weight: 600; margin-top: 3px;">
          PATROL MONITORING & SPECIES CENSUS SISI UDARA
        </div>
      </div>

      <!-- TABEL IDENTITAS PATROLI -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 11.5px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px;">
        <tbody>
          <tr>
            <td style="padding: 7px 12px; width: 18%; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;">Hari / Tanggal</td>
            <td style="padding: 7px 12px; width: 32%; font-weight: 600; color: #0f172a; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;">${dayDate}</td>
            <td style="padding: 7px 12px; width: 18%; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;">Pleton & Dinas</td>
            <td style="padding: 7px 12px; width: 32%; font-weight: 600; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${session.pleton} (${session.dinas})</td>
          </tr>
          <tr>
            <td style="padding: 7px 12px; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;">Lokasi / Grid</td>
            <td style="padding: 7px 12px; font-weight: 600; color: #0f172a; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;">
              <div>${session.lokasi_nama}</div>
              <div style="font-size: 10px; color: #0284c7; font-weight: 700;">${session.kode_grid} • ${session.zona_pemantauan}</div>
            </td>
            <td style="padding: 7px 12px; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;">Waktu Patroli</td>
            <td style="padding: 7px 12px; font-weight: 600; color: #0f172a; border-bottom: 1px solid #e2e8f0;">
              <div>Patroli: ${session.waktu_mulai_patroli || '-'} s/d ${session.waktu_selesai_patroli || '-'} WIB</div>
              <div style="font-size: 10px; color: #64748b;">Awal: ${session.waktu_pengamatan_awal || '-'} WIB | Akhir: ${session.waktu_pengamatan_akhir || '-'} WIB</div>
            </td>
          </tr>
          <tr>
            <td style="padding: 7px 12px; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;">Petugas / POD</td>
            <td style="padding: 7px 12px; font-weight: 600; color: #0f172a; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;">${session.pod_nama}</td>
            <td style="padding: 7px 12px; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;">Armada Operasional</td>
            <td style="padding: 7px 12px; font-weight: 600; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${session.kendaraan_operasional || 'WHMU 4x4 Patrol Unit'}</td>
          </tr>
          <tr>
            <td style="padding: 7px 12px; font-weight: 700; color: #475569; border-right: 1px solid #e2e8f0;">Cuaca & Habitat</td>
            <td colspan="3" style="padding: 7px 12px; color: #334155;">
              <strong>Cuaca:</strong> ${session.kondisi_cuaca || '-'} &nbsp;|&nbsp; <strong>Habitat:</strong> ${session.kondisi_habitat || '-'}
            </td>
          </tr>
        </tbody>
      </table>

      <!-- TABEL REKAPITULASI PENGAMATAN AWAL VS AKHIR -->
      <div style="margin-bottom: 16px;">
        <div style="font-size: 12px; font-weight: 800; color: #0f172a; margin-bottom: 6px; text-transform: uppercase;">
          Tabel Rekapitulasi Perbandingan Pengamatan Awal & Akhir:
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 11.5px; border: 1px solid #cbd5e1;">
          <thead>
            <tr style="background: #0f172a; color: #ffffff;">
              <th style="padding: 8px 10px; text-align: center; width: 5%;">No</th>
              <th style="padding: 8px 10px; text-align: left; width: 32%;">Jenis Burung (Spesies)</th>
              <th style="padding: 8px 10px; text-align: right; width: 14%;">Jumlah Awal</th>
              <th style="padding: 8px 10px; text-align: right; width: 14%;">Jumlah Akhir</th>
              <th style="padding: 8px 10px; text-align: center; width: 17%;">Perubahan (Δ)</th>
              <th style="padding: 8px 10px; text-align: left; width: 18%;">Catatan Petugas</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="6" style="padding: 16px; text-align: center; color: #94a3b8;">Belum ada data pengamatan satwa yang dicatat.</td></tr>'}
          </tbody>
          <tfoot>
            <tr style="background: #f1f5f9; font-weight: 800; border-top: 2px solid #0f172a;">
              <td colspan="2" style="padding: 9px 10px; text-align: right; color: #0f172a;">TOTAL POPULASI TERAMATI:</td>
              <td style="padding: 9px 10px; text-align: right; color: #0284c7; font-size: 13px;">${session.total_individu_awal} ekor</td>
              <td style="padding: 9px 10px; text-align: right; color: #0284c7; font-size: 13px;">${session.total_individu_akhir} ekor</td>
              <td style="padding: 9px 10px; text-align: center; font-size: 12px; color: ${session.perubahan_total < 0 ? '#15803d' : session.perubahan_total > 0 ? '#b91c1c' : '#475569'};">
                ${session.perubahan_total > 0 ? `+${session.perubahan_total}` : session.perubahan_total} ekor
              </td>
              <td style="padding: 9px 10px; font-size: 10px; color: #64748b;">${session.jumlah_spesies_teramati} Spesies Teramati</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- NOTICE OPERASIONAL ICAO -->
      <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 5px; padding: 8px 12px; margin-bottom: 22px; font-size: 10px; color: #166534; line-height: 1.4;">
        <strong>Catatan Evaluasi Wildlife Hazard:</strong> Angka di atas menunjukkan populasi yang teramati secara visual/akustik oleh petugas pada titik pemantauan saat patroli awal dan akhir, bukan estimasi total populasi burung di seluruh bandara. Perubahan negatif (penurunan) menunjukkan efektivitas tindakan pengusiran (dispersal aktif) dan patroli rutin unit.
      </div>

      ${session.alasan_koreksi ? `
        <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 5px; padding: 8px 12px; margin-bottom: 20px; font-size: 10.5px; color: #991b1b;">
          <strong>Catatan Koreksi Supervisor:</strong> ${session.alasan_koreksi}
        </div>
      ` : ''}

      <!-- BLOK TANDA TANGAN -->
      <div style="display: flex; justify-content: space-between; margin-top: 28px; page-break-inside: avoid;">
        <div style="width: 44%; text-align: center;">
          <div style="font-size: 11px; color: #475569; margin-bottom: 4px;">Petugas Pelaksana Patroli (POD):</div>
          <div style="font-weight: 700; color: #0f172a; font-size: 11px; margin-bottom: 50px;">${session.pleton}</div>
          <div style="font-weight: 800; text-decoration: underline; color: #0f172a; font-size: 12px;">${session.pod_nama.split(',')[0]}</div>
          <div style="font-size: 10px; color: #64748b;">Person on Duty (Petugas Lapangan)</div>
        </div>

        <div style="width: 44%; text-align: center;">
          <div style="font-size: 11px; color: #475569; margin-bottom: 4px;">Mengetahui & Memverifikasi:</div>
          <div style="font-weight: 700; color: #0f172a; font-size: 11px; margin-bottom: 50px;">Supervisor Wildlife Hazard</div>
          <div style="font-weight: 800; text-decoration: underline; color: #0f172a; font-size: 12px;">${session.verified_by_nama || '-'}</div>
          <div style="font-size: 10px; color: #64748b;">Koordinator / Supervisor WHMU</div>
        </div>
      </div>

      <!-- FOOTER DOKUMEN -->
      <div style="margin-top: 32px; pt: 10px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 9.5px; color: #94a3b8;">
        <div>Sistem Informasi Patroli & Pemantauan Populasi Burung (Bird Population Patrol Monitoring) • CGK / WIII</div>
        <div>Dicetak pada: ${printTimestamp}</div>
      </div>
    </div>
  `;

  printHtmlDocument(`Laporan_Patroli_${session.nomor_laporan}`, htmlBody, 'portrait');
}

/**
 * Export a single PatrolSession to an Excel workbook (.xlsx)
 */
export function exportPatrolSessionToExcel(session: PatrolSession): void {
  const wb = XLSX.utils.book_new();

  const titleRow = [AIRPORT_NAME];
  const unitRow = [UNIT_NAME];
  const docTitleRow = ['LAPORAN PENGAMATAN POPULASI BURUNG — WILDLIFE HAZARD'];
  const reportNoRow = ['Nomor Laporan:', session.nomor_laporan, '', 'Status:', session.status.toUpperCase()];
  const metaRow1 = ['Tanggal:', session.tanggal, '', 'Pleton / Dinas:', `${session.pleton} (${session.dinas})`];
  const metaRow2 = ['Lokasi / Grid:', `${session.lokasi_nama} (${session.kode_grid})`, '', 'Petugas (POD):', session.pod_nama];
  const metaRow3 = ['Waktu Patroli:', `${session.waktu_mulai_patroli || '-'} - ${session.waktu_selesai_patroli || '-'} WIB`, '', 'Waktu Pengamatan:', `Awal: ${session.waktu_pengamatan_awal || '-'} | Akhir: ${session.waktu_pengamatan_akhir || '-'}`];
  const metaRow4 = ['Cuaca / Habitat:', `Cuaca: ${session.kondisi_cuaca} | Habitat: ${session.kondisi_habitat}`, '', 'Armada:', session.kendaraan_operasional || '-'];

  const headers = [
    'No',
    'Jenis Burung (Nama Umum)',
    'Nama Ilmiah',
    'Kategori Spesies',
    'Jumlah Awal (Ekor)',
    'Jumlah Akhir (Ekor)',
    'Perubahan (Δ Ekor)',
    'Persentase Perubahan (%)',
    'Status Pengamatan',
    'Catatan Petugas',
  ];

  const dataRows = session.observations.map((obs, idx) => {
    return [
      idx + 1,
      obs.nama_umum,
      obs.nama_ilmiah || '-',
      obs.kategori || '-',
      obs.jumlah_awal !== null ? obs.jumlah_awal : '-',
      obs.jumlah_akhir !== null ? obs.jumlah_akhir : '-',
      obs.perubahan_jumlah !== null ? obs.perubahan_jumlah : '-',
      obs.persentase_perubahan,
      obs.is_new_at_final ? 'Baru Teramati di Akhir' : 'Teramati Teratur',
      obs.catatan_petugas || '-',
    ];
  });

  const totalRow = [
    '',
    'TOTAL POPULASI TERAMATI',
    '',
    `${session.jumlah_spesies_teramati} Spesies`,
    session.total_individu_awal,
    session.total_individu_akhir,
    session.perubahan_total,
    session.total_individu_awal > 0
      ? `${((session.perubahan_total / session.total_individu_awal) * 100).toFixed(1)}%`
      : 'N/A',
    '',
    '',
  ];

  const aoa = [
    titleRow,
    unitRow,
    docTitleRow,
    [],
    reportNoRow,
    metaRow1,
    metaRow2,
    metaRow3,
    metaRow4,
    [],
    headers,
    ...dataRows,
    totalRow,
    [],
    ['Petugas Lapangan (POD):', session.pod_nama],
    ['Supervisor Verifikasi:', session.verified_by_nama || '-'],
    ['Waktu Ekspor:', new Date().toISOString()],
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Column width hints
  ws['!cols'] = [
    { wch: 6 },
    { wch: 25 },
    { wch: 22 },
    { wch: 20 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 22 },
    { wch: 24 },
    { wch: 35 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'LAPORAN PATROLI');
  XLSX.writeFile(wb, `${session.nomor_laporan}.xlsx`);
}

/**
 * Export summary table of multiple PatrolSessions to Excel
 */
export function exportPatrolSummaryToExcel(sessions: PatrolSession[], filterTitle: string): void {
  const wb = XLSX.utils.book_new();

  const titleRow = [AIRPORT_NAME];
  const unitRow = [UNIT_NAME];
  const docTitleRow = [`REKAPITULASI LAPORAN PATROLI POPULASI BURUNG — ${filterTitle.toUpperCase()}`];

  const headers = [
    'No',
    'Nomor Laporan',
    'Tanggal',
    'Pleton',
    'Dinas',
    'Lokasi / Grid',
    'Petugas (POD)',
    'Jumlah Spesies',
    'Total Awal (Ekor)',
    'Total Akhir (Ekor)',
    'Perubahan (Δ Ekor)',
    'Status Laporan',
    'Verifikator',
  ];

  const rows = sessions.map((s, idx) => [
    idx + 1,
    s.nomor_laporan,
    s.tanggal,
    s.pleton,
    s.dinas,
    `${s.lokasi_nama} (${s.kode_grid})`,
    s.pod_nama,
    s.jumlah_spesies_teramati,
    s.total_individu_awal,
    s.total_individu_akhir,
    s.perubahan_total,
    s.status.toUpperCase(),
    s.verified_by_nama || '-',
  ]);

  const aoa = [
    titleRow,
    unitRow,
    docTitleRow,
    [],
    headers,
    ...rows,
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 32 },
    { wch: 26 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 20 },
    { wch: 22 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'REKAPITULASI PATROLI');
  XLSX.writeFile(wb, `Rekapitulasi_Patroli_Burung_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

import {
  OfficialReportDocument,
  TriStateField,
  WeatherSnapshot,
  getAccentTheme,
  getOperationalStandardLine,
  getReportTypeTitle,
} from '../types/officialReports';
import { MasterBurungBab2Item } from '../data/masterBurungBab2';
import {
  OfficialReportValidationResult,
  getCurrentWibDateAndTime,
  validateOfficialReport,
} from './officialReportValidator';
import {
  buildWorPdfViewModelFromOfficialDoc,
  renderWorOfficial2PageHtml,
} from './worObservationEngine';

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderUnfilled(label = 'Belum diisi'): string {
  return `<span style="color:#64748b;font-style:italic;">${escapeHtml(label)}</span>`;
}

export function renderTriStateHtml(field?: TriStateField | null): string {
  if (!field || field.mode === 'unfilled') return renderUnfilled();
  if (field.mode === 'nihil') return `<span>Nihil</span>`;
  const val = (field.value || '').trim();
  return val ? `<span>${escapeHtml(val)}</span>` : renderUnfilled();
}

export function renderTextHtml(val?: string | null, allowNihil = false): string {
  const trimmed = (val || '').trim();
  if (!trimmed) return renderUnfilled();
  if (allowNihil && trimmed.toLowerCase() === 'nihil') return `<span>Nihil</span>`;
  return `<span>${escapeHtml(trimmed)}</span>`;
}

export function renderNumberHtml(
  val: number | null | undefined,
  unit = '',
  nihilFlag = false
): string {
  if (nihilFlag) return `<span>Nihil</span>`;
  if (val === null || val === undefined || Number.isNaN(val)) return renderUnfilled();
  return `<span style="font-variant-numeric:tabular-nums;">${val}${unit ? ` ${escapeHtml(unit)}` : ''}</span>`;
}

function renderCheckboxItem(checked: boolean, label: string, accentHex: string): string {
  const boxStyle = checked
    ? `background:${accentHex};border-color:${accentHex};color:#ffffff;`
    : `background:#ffffff;border-color:#94a3b8;color:transparent;`;
  return `
    <span style="display:inline-flex;align-items:center;gap:5px;margin-right:12px;margin-bottom:3px;font-size:9px;color:#0f172a;">
      <span style="display:inline-flex;align-items:center;justify-content:center;width:11px;height:11px;border:1.2px solid;border-radius:2px;font-size:8.5px;font-weight:700;line-height:1;${boxStyle}">
        ${checked ? '✓' : ''}
      </span>
      <span>${escapeHtml(label)}</span>
    </span>
  `;
}

function renderSectionHeading(title: string, accentHex: string, softHex: string): string {
  return `
    <div style="background:${softHex};border-left:3px solid ${accentHex};padding:4px 8px;margin:7px 0 5px 0;font-size:9.8px;font-weight:700;color:#0f172a;letter-spacing:0.02em;text-transform:uppercase;">
      ${escapeHtml(title)}
    </div>
  `;
}

function renderWeatherSnapshotLine(snap?: WeatherSnapshot | null, includeEventDelta = false): string {
  if (!snap) return renderUnfilled();
  if (!snap.available && snap.sumber !== 'Manual') {
    return `<span style="color:#64748b;font-style:italic;">Cuaca belum tersedia</span>`;
  }
  const parts: string[] = [];
  if (snap.kondisiCuaca) parts.push(escapeHtml(snap.kondisiCuaca));
  if (snap.suhuC !== null && snap.suhuC !== undefined) parts.push(`${snap.suhuC}°C`);
  if (snap.kelembabanPct !== null && snap.kelembabanPct !== undefined) {
    parts.push(`RH ${snap.kelembabanPct}%`);
  }
  if (snap.anginText) parts.push(`Angin ${escapeHtml(snap.anginText)}`);
  if (snap.jarakPandangText) parts.push(`Vis ${escapeHtml(snap.jarakPandangText)}`);

  const metaParts: string[] = [];
  if (snap.sumber) metaParts.push(escapeHtml(snap.sumber));
  if (snap.jenisData) metaParts.push(escapeHtml(snap.jenisData));
  if (snap.jamDataWib) metaParts.push(escapeHtml(snap.jamDataWib));
  if (includeEventDelta && snap.deltaMinutes !== null && snap.deltaMinutes !== undefined) {
    metaParts.push(`selisih ${snap.deltaMinutes} menit dari waktu kejadian`);
  }
  if (snap.sumber === 'Manual' && snap.alasanManual) {
    metaParts.push(`alasan: ${escapeHtml(snap.alasanManual)}`);
  }

  const mainText = parts.length > 0 ? parts.join(' · ') : renderUnfilled();
  const metaHtml =
    metaParts.length > 0
      ? ` <span style="font-size:7.6px;color:#475569;">(${metaParts.join(' · ')})</span>`
      : '';
  return `${mainText}${metaHtml}`;
}

function renderSignatureBlock(doc: OfficialReportDocument, accentHex: string): string {
  const pelaporNama = doc.pelapor?.nama?.trim();
  const pelaporNip = doc.pelapor?.nip?.trim();
  const pelaporJabatan = doc.pelapor?.jabatan?.trim();
  const verif = doc.verifikator;
  const effectiveWaktuLaporan = doc.isFrozen && doc.frozenData?.waktuLaporanWib
    ? doc.frozenData.waktuLaporanWib
    : doc.waktuLaporanWib;

  return `
    <div style="break-inside:avoid;page-break-inside:avoid;margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:12px;">
      <div style="border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;background:#ffffff;">
        <div style="font-size:8.2px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:0.03em;">
          DIVERIFIKASI OLEH:
        </div>
        <div style="font-size:8.2px;color:#334155;margin-top:2px;">
          ${verif?.jabatan ? escapeHtml(verif.jabatan) : 'Wildlife Hazard Department Head'}
        </div>
        <div style="font-size:7.8px;color:#64748b;margin-top:1px;">
          Waktu Verifikasi: ${verif?.verifiedAtWib ? escapeHtml(verif.verifiedAtWib) : renderUnfilled('Belum diverifikasi')}
        </div>
        <div style="height:28px;display:flex;align-items:flex-end;font-size:7.8px;">
          ${verif?.nama ? `<span style="color:#15803d;font-weight:600;">[Terverifikasi Department Head / Supervisor]</span>` : ''}
        </div>
        <div style="font-size:9px;font-weight:800;color:#0f172a;">
          ( ${verif?.nama ? escapeHtml(verif.nama.toUpperCase()) : renderUnfilled('Belum diverifikasi')} )
        </div>
        <div style="font-size:8px;color:#475569;margin-top:2px;">
          NIP: ${verif?.nip ? escapeHtml(verif.nip) : renderUnfilled('Belum diverifikasi')}
        </div>
      </div>

      <div style="border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;background:#ffffff;">
        <div style="font-size:8.2px;font-weight:800;color:${accentHex};text-transform:uppercase;letter-spacing:0.03em;">
          PELAPOR / PETUGAS DINAS:
        </div>
        <div style="font-size:8.2px;color:#334155;margin-top:2px;">
          Person on Duty (POD) Unit WHU${pelaporJabatan ? ` · ${escapeHtml(pelaporJabatan)}` : ''}
        </div>
        <div style="font-size:7.8px;color:#64748b;margin-top:1px;">
          Waktu Laporan: ${renderTextHtml(effectiveWaktuLaporan)}
        </div>
        <div style="height:28px;display:flex;align-items:flex-end;font-size:7.8px;">
          ${pelaporNama && pelaporNama.toLowerCase() !== 'petugas whu' ? `<span style="color:#0e6b6e;font-weight:600;">[Tertanda secara elektronik oleh akun terautentikasi]</span>` : ''}
        </div>
        <div style="font-size:9px;font-weight:800;color:#0f172a;">
          ( ${pelaporNama && pelaporNama.toLowerCase() !== 'petugas whu' ? escapeHtml(pelaporNama) : renderUnfilled()} )
        </div>
        <div style="font-size:8px;color:#475569;margin-top:2px;">
          NIP: ${pelaporNip ? escapeHtml(pelaporNip) : renderUnfilled()} · ${doc.pelapor?.pleton ? escapeHtml(doc.pelapor.pleton) : renderUnfilled()}
        </div>
      </div>
    </div>
  `;
}

function renderHeaderHtml(
  doc: OfficialReportDocument,
  printDateWib: string,
  logoUrl: string,
  compactContinuation = false,
  pageNum = 2
): string {
  const theme = getAccentTheme(doc.reportType);
  const effectiveWaktuLaporan = doc.isFrozen && doc.frozenData?.waktuLaporanWib
    ? doc.frozenData.waktuLaporanWib
    : doc.waktuLaporanWib;

  if (compactContinuation) {
    return `
      <div style="border-bottom:1.5px solid #cbd5e1;padding-bottom:4px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;font-size:8.2px;color:#64748b;">
        <div>
          <span style="font-weight:700;color:#334155;">PT ANGKASA PURA INDONESIA</span>
          <span style="margin:0 4px;">|</span>
          <span style="font-weight:700;color:${theme.primaryHex};">${escapeHtml(getReportTypeTitle(doc.reportType))}</span>
        </div>
        <div style="font-weight:600;color:#334155;">
          No. ${escapeHtml(doc.documentNumber)} (Hal. ${pageNum})
        </div>
      </div>
    `;
  }

  return `
    <div style="margin-bottom:6px;">
      <table style="width:100%;border-collapse:collapse;border-bottom:2px solid #1e3a8a;padding-bottom:5px;">
        <tr>
          <td style="width:128px;vertical-align:middle;padding-bottom:5px;">
            <div style="font-size:10px;font-weight:800;color:#0f172a;line-height:1.15;">Soekarno-Hatta</div>
            <div style="font-size:9.5px;font-weight:800;color:#0f172a;line-height:1.15;">International Airport</div>
            <div style="font-size:7px;color:#64748b;margin-top:1px;">by <span style="color:#0ea5e9;font-weight:700;">in</span><span style="color:#d97706;font-weight:700;">journey</span> Airports</div>
          </td>
          <td style="vertical-align:middle;text-align:center;padding-bottom:5px;">
            <div style="font-size:11.5px;font-weight:800;color:#1e3a8a;letter-spacing:0.03em;">PT ANGKASA PURA INDONESIA</div>
            <div style="font-size:8.3px;font-weight:800;color:#0f172a;margin-top:1px;">AIRPORT OPERATION, SAFETY &amp; ARFF DIVISION</div>
            <div style="font-size:8.3px;font-weight:800;color:#b45309;margin-top:1px;">WILDLIFE HAZARD MANAGEMENT UNIT (WHU)</div>
            <div style="font-size:7.2px;color:#475569;margin-top:1px;">${escapeHtml(getOperationalStandardLine(doc.reportType))}</div>
          </td>
          <td style="width:62px;vertical-align:middle;text-align:right;padding-bottom:5px;">
            <img src="${escapeHtml(logoUrl)}" alt="Logo WHMS CGK" style="width:46px;height:46px;object-fit:contain;border-radius:9999px;border:1.5px solid #cbd5e1;" />
          </td>
        </tr>
      </table>

      <div style="margin-top:6px;padding:5px 10px;background:${theme.softHex};border:1px solid ${theme.borderHex};border-radius:4px;">
        <div style="font-size:10.8px;font-weight:800;color:${theme.textHex};text-align:center;letter-spacing:0.03em;">
          ${escapeHtml(getReportTypeTitle(doc.reportType))}
        </div>
      </div>

      <div style="margin-top:4px;padding-bottom:4px;border-bottom:1px solid #cbd5e1;text-align:center;font-size:7.9px;color:#334155;">
        <strong>No. Dokumen:</strong> ${renderTextHtml(doc.documentNumber)}
        <span style="margin:0 5px;color:#94a3b8;">|</span>
        <strong>Waktu Laporan:</strong> ${renderTextHtml(effectiveWaktuLaporan)}
        <span style="margin:0 5px;color:#94a3b8;">|</span>
        <strong>Tgl Cetak:</strong> ${escapeHtml(printDateWib)}
        <span style="margin:0 5px;color:#94a3b8;">|</span>
        <strong>Status:</strong> <span style="font-weight:700;color:${theme.primaryHex};">${escapeHtml(doc.status)}</span>
        ${doc.isFrozen ? `<span style="margin-left:5px;color:#0e6b6e;font-weight:700;">[Data Dibekukan]</span>` : ''}
      </div>
    </div>
  `;
}

function renderFooterHtml(
  doc: OfficialReportDocument,
  pageNum: number,
  totalPages: number,
  includeBmkgAttribution = false
): string {
  return `
    <div style="border-top:1px solid #cbd5e1;padding-top:4px;margin-top:auto;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:7.3px;color:#64748b;">
      <span>Dokumen Resmi Airside Safety - Wildlife Hazard Management Program (ICAO Annex 14 / Doc 9137)${includeBmkgAttribution ? ' · Sumber: BMKG' : ''}</span>
      <span style="font-weight:600;color:#334155;white-space:nowrap;">${escapeHtml(doc.documentNumber)} · Halaman ${pageNum} dari ${totalPages}</span>
    </div>
  `;
}

function renderWatermarkHtml(needsDraft: boolean): string {
  if (!needsDraft) return '';
  return `
    <div style="position:absolute;inset:0;pointer-events:none;display:flex;align-items:center;justify-content:center;overflow:hidden;z-index:20;">
      <div style="transform:rotate(-32deg);font-size:34px;font-weight:800;letter-spacing:0.1em;color:rgba(185,28,28,0.12);border:4px solid rgba(185,28,28,0.12);padding:10px 24px;border-radius:8px;white-space:nowrap;user-select:none;">
        DRAFT - BELUM TERVALIDASI
      </div>
    </div>
  `;
}

function wrapA4Page(
  bodyHtml: string,
  footerHtml: string,
  needsDraft: boolean
): string {
  return `
    <div class="whu-a4-page" style="position:relative;width:210mm;min-height:277mm;max-height:282mm;padding:8mm 10mm;margin:0 auto 12px auto;background:#ffffff;color:#0f172a;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;font-family:'Plus Jakarta Sans',ui-sans-serif,system-ui,-apple-system,sans-serif;border:1px solid #cbd5e1;overflow:hidden;page-break-after:always;break-after:page;">
      ${renderWatermarkHtml(needsDraft)}
      <div style="position:relative;z-index:10;flex:1;">
        ${bodyHtml}
      </div>
      <div style="position:relative;z-index:10;margin-top:6px;">
        ${footerHtml}
      </div>
    </div>
  `;
}

function renderWorHtml(
  doc: OfficialReportDocument,
  _validation: OfficialReportValidationResult,
  printDateWib: string,
  logoUrl: string,
  _masterSpecies: MasterBurungBab2Item[]
): string {
  const vm = buildWorPdfViewModelFromOfficialDoc(doc, {
    printDateWib,
    statusOverride: doc.status,
  });
  return renderWorOfficial2PageHtml(vm, logoUrl);
}

function renderWsrHtml(
  doc: OfficialReportDocument,
  validation: OfficialReportValidationResult,
  printDateWib: string,
  logoUrl: string
): string {
  const theme = getAccentTheme('WSR');
  const wsr = (doc.isFrozen && doc.frozenData?.wsrData ? doc.frozenData.wsrData : doc.wsrData)!;
  const effectiveWaktuLaporan = doc.isFrozen && doc.frozenData?.waktuLaporanWib
    ? doc.frozenData.waktuLaporanWib
    : doc.waktuLaporanWib;
  const usedBmkg = wsr.weatherSnapshot?.sumber === 'BMKG';

  const speciesDisplay = wsr.jenisSatwa?.trim()
    ? `${escapeHtml(wsr.jenisSatwa.trim())}${wsr.speciesMeta?.isUnregistered ? ` <span style="color:#b45309;font-size:7.6px;font-weight:700;">(*) belum terdaftar di BAB 2</span>` : ''}`
    : renderUnfilled();

  const page1Body = `
    ${renderHeaderHtml(doc, printDateWib, logoUrl, false, 1)}
    ${renderSectionHeading('I. Identitas & Waktu Kejadian', theme.primaryHex, theme.softHex)}
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Tanggal Kejadian</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(wsr.tanggalKejadian)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Waktu Kejadian (WIB)</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${wsr.waktuKejadianWib ? `${escapeHtml(wsr.waktuKejadianWib)} WIB` : renderUnfilled()}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Pelapor</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(doc.pelapor?.nama)} (NIP: ${renderTextHtml(doc.pelapor?.nip)})</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Waktu Laporan (WIB)</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(effectiveWaktuLaporan)}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Cuaca Saat Kejadian</td>
        <td colspan="3" style="padding:3px 6px;border:1px solid #cbd5e1;">${renderWeatherSnapshotLine(wsr.weatherSnapshot, true)}</td>
      </tr>
    </table>

    ${renderSectionHeading('II. Sumber Informasi', theme.primaryHex, theme.softHex)}
    <div style="border:1px solid #cbd5e1;padding:5px 8px;">
      ${renderCheckboxItem(wsr.sumberInformasi.atcTower, 'ATC Tower', theme.primaryHex)}
      ${renderCheckboxItem(wsr.sumberInformasi.pilot, 'Pilot / Crew', theme.primaryHex)}
      ${renderCheckboxItem(wsr.sumberInformasi.groundHandling, 'Ground Handling / Airline Maintenance', theme.primaryHex)}
      ${renderCheckboxItem(wsr.sumberInformasi.patroliWhu, 'Patroli WHU', theme.primaryHex)}
      ${renderCheckboxItem(wsr.sumberInformasi.lainnyaChecked, `Lainnya${wsr.sumberInformasi.lainnyaText ? `: ${wsr.sumberInformasi.lainnyaText}` : ''}`, theme.primaryHex)}
    </div>

    ${renderSectionHeading('III. Data Penerbangan', theme.primaryHex, theme.softHex)}
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Maskapai</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(wsr.maskapai)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Nomor Penerbangan</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(wsr.flightNumber)}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Tipe Pesawat</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(wsr.tipePesawat)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Registrasi (PK)</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(wsr.registrasiPK)}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Rute Asal / Tujuan</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(wsr.ruteAsalTujuan)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Fase Penerbangan</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(wsr.fasePenerbangan)}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Runway / Taxiway</td>
        <td colspan="3" style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(wsr.runwayTaxiway)}</td>
      </tr>
    </table>

    ${renderSectionHeading('IV. Lokasi & Koordinat', theme.primaryHex, theme.softHex)}
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Zona / Lokasi</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(wsr.zonaLokasi)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Sub-Area</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(wsr.subArea)}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Koordinat GPS</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(wsr.koordinatGps)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Klasifikasi Area</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(wsr.areaSisiUdara)}</td>
      </tr>
    </table>

    ${renderSectionHeading('V. Data Satwa & Kondisi', theme.primaryHex, theme.softHex)}
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Jenis Satwa</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${speciesDisplay}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Status Identifikasi</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(wsr.statusIdentifikasi)}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Jumlah Satwa</td>
        <td colspan="3" style="padding:3px 6px;border:1px solid #cbd5e1;">${renderNumberHtml(wsr.jumlahSatwa, 'ekor')}</td>
      </tr>
      <tr>
        <td style="padding:4px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;vertical-align:top;">Kondisi / Bukti Satwa</td>
        <td colspan="3" style="padding:4px 6px;border:1px solid #cbd5e1;">
          ${renderCheckboxItem(wsr.kondisiSatwa.bangkaiUtuh, 'Bangkai Utuh', theme.primaryHex)}
          ${renderCheckboxItem(wsr.kondisiSatwa.serpihanBulu, 'Serpihan / Bulu / Sisa Jaringan', theme.primaryHex)}
          ${renderCheckboxItem(wsr.kondisiSatwa.darahJejak, 'Bercak Darah / Jejak', theme.primaryHex)}
          ${renderCheckboxItem(wsr.kondisiSatwa.satwaHidupTerlihat, 'Satwa Hidup Terlihat di Lokasi', theme.primaryHex)}
          ${renderCheckboxItem(wsr.kondisiSatwa.tidakDitemukanBuktiFisik, 'Tidak Ditemukan Bukti Fisik', theme.primaryHex)}
        </td>
      </tr>
    </table>

    ${renderSectionHeading('VI. Dampak & Kerusakan', theme.primaryHex, theme.softHex)}
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Indikasi Kerusakan</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(wsr.indikasiKerusakan)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Bagian Kerusakan</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(wsr.bagianKerusakan, true)}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Dampak Operasional</td>
        <td colspan="3" style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTriStateHtml(wsr.dampakOperasional)}</td>
      </tr>
    </table>
  `;

  const page2Body = `
    ${renderHeaderHtml(doc, printDateWib, logoUrl, true, 2)}
    ${renderSectionHeading('VII. Tindakan WHU (7 Langkah Respons Strike)', theme.primaryHex, theme.softHex)}
    <div style="border:1px solid #cbd5e1;padding:6px 8px;">
      <div style="display:grid;grid-template-columns:1fr;gap:3px;">
        ${renderCheckboxItem(wsr.tindakanWhu.step1TerimaInfoKoordinasiAtc, '1. Menerima informasi kejadian & koordinasi awal dengan ATC / AMC', theme.primaryHex)}
        ${renderCheckboxItem(wsr.tindakanWhu.step2MenujuLokasiSweepingRunway, '2. Menuju lokasi & melakukan sweeping Runway / Taxiway', theme.primaryHex)}
        ${renderCheckboxItem(wsr.tindakanWhu.step3AmankanBuktiFotoKoordinat, '3. Mengamankan bukti fisik, foto lapangan, dan koordinat GPS', theme.primaryHex)}
        ${renderCheckboxItem(wsr.tindakanWhu.step4PembersihanFodBangkai, '4. Pembersihan FOD / bangkai / sisa satwa dari area pergerakan', theme.primaryHex)}
        ${renderCheckboxItem(wsr.tindakanWhu.step5IdentifikasiAtauKirimSampel, '5. Identifikasi spesies atau pengamanan sampel biologis/DNA', theme.primaryHex)}
        ${renderCheckboxItem(wsr.tindakanWhu.step6KoordinasiAirlineAmcMaintenance, '6. Koordinasi dengan Airline / AMC / Maintenance pesawat terkait dampak', theme.primaryHex)}
        ${renderCheckboxItem(wsr.tindakanWhu.step7FinalisasiLaporan, '7. Penyusunan & verifikasi laporan resmi Wildlife Strike', theme.primaryHex)}
      </div>
      <div style="margin-top:5px;border-top:1px dashed #cbd5e1;padding-top:4px;font-size:8.6px;">
        <strong>Catatan Tindakan Lapangan:</strong> ${renderTextHtml(wsr.catatanTindakan)}
      </div>
    </div>

    ${renderSectionHeading('VIII. Bukti & Tindak Lanjut', theme.primaryHex, theme.softHex)}
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:4px 8px;border:1px solid #cbd5e1;width:28%;background:#f8fafc;font-weight:600;vertical-align:top;">Dokumentasi Fisik</td>
        <td style="padding:4px 8px;border:1px solid #cbd5e1;">
          ${renderCheckboxItem(wsr.dokumentasiFisik.fotoLapangan, 'Foto Lapangan', theme.primaryHex)}
          ${renderCheckboxItem(wsr.dokumentasiFisik.fotoSampel, 'Foto Sampel / Bangkai', theme.primaryHex)}
          ${renderCheckboxItem(wsr.dokumentasiFisik.rekamanKoordinat, 'Rekaman Koordinat GPS', theme.primaryHex)}
          ${renderCheckboxItem(wsr.dokumentasiFisik.beritaAcaraAirlineAmc, 'Berita Acara Airline / AMC', theme.primaryHex)}
        </td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Jumlah Foto &amp; Referensi</td>
        <td style="padding:4px 8px;border:1px solid #cbd5e1;">
          Jumlah Foto: ${renderNumberHtml(wsr.jumlahFoto, 'berkas')} · Referensi Lampiran: ${renderTextHtml(wsr.referensiLampiran)}
        </td>
      </tr>
      <tr>
        <td style="padding:4px 8px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Status Tindak Lanjut</td>
        <td style="padding:4px 8px;border:1px solid #cbd5e1;">
          ${renderCheckboxItem(wsr.tindakLanjutSelesai, 'Tindak lanjut dinyatakan selesai & siap finalisasi', theme.primaryHex)}
          <div style="margin-top:3px;white-space:pre-wrap;">${renderTextHtml(wsr.keteranganTindakLanjut)}</div>
        </td>
      </tr>
    </table>

    ${renderSectionHeading('IX. Pengesahan', theme.primaryHex, theme.softHex)}
    ${renderSignatureBlock(doc, theme.primaryHex)}
  `;

  return (
    wrapA4Page(page1Body, renderFooterHtml(doc, 1, 2, usedBmkg), validation.needsDraftWatermark) +
    wrapA4Page(page2Body, renderFooterHtml(doc, 2, 2, usedBmkg), validation.needsDraftWatermark)
  );
}

function renderWhrHtml(
  doc: OfficialReportDocument,
  validation: OfficialReportValidationResult,
  printDateWib: string,
  logoUrl: string
): string {
  const theme = getAccentTheme('WHR');
  const whr = (doc.isFrozen && doc.frozenData?.whrData ? doc.frozenData.whrData : doc.whrData)!;
  const usedBmkg = whr.weatherSnapshot?.sumber === 'BMKG';

  const speciesDisplay = whr.jumlahNihil
    ? 'Nihil'
    : whr.jenisSatwa?.trim()
    ? `${escapeHtml(whr.jenisSatwa.trim())}${whr.speciesMeta?.isUnregistered ? ` <span style="color:#b45309;font-size:7.6px;font-weight:700;">(*) belum terdaftar di BAB 2</span>` : ''}`
    : renderUnfilled();

  const page1Body = `
    ${renderHeaderHtml(doc, printDateWib, logoUrl, false, 1)}
    ${renderSectionHeading('I. Identitas Kejadian', theme.primaryHex, theme.softHex)}
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Tanggal Kejadian</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(whr.tanggalKejadian)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Waktu Kejadian (WIB)</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${whr.waktuKejadianWib ? `${escapeHtml(whr.waktuKejadianWib)} WIB` : renderUnfilled()}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Sumber Informasi</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(whr.sumberInformasi)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Pelapor</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(doc.pelapor?.nama)} (NIP: ${renderTextHtml(doc.pelapor?.nip)})</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Cuaca Saat Kejadian</td>
        <td colspan="3" style="padding:3px 6px;border:1px solid #cbd5e1;">${renderWeatherSnapshotLine(whr.weatherSnapshot, true)}</td>
      </tr>
    </table>

    ${renderSectionHeading('II. Lokasi & Satwa', theme.primaryHex, theme.softHex)}
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Zona / Lokasi</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(whr.zonaLokasi)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Sub-Area / GPS</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(whr.subArea)} · ${renderTextHtml(whr.koordinatGps)}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Jenis Satwa</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${speciesDisplay}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Jumlah Satwa</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderNumberHtml(whr.jumlahSatwa, 'ekor', whr.jumlahNihil)}</td>
      </tr>
      <tr>
        <td style="padding:4px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Kondisi Satwa</td>
        <td colspan="3" style="padding:4px 6px;border:1px solid #cbd5e1;">
          ${renderCheckboxItem(whr.kondisiSatwa.hidupAktif, 'Hidup / Aktif', theme.primaryHex)}
          ${renderCheckboxItem(whr.kondisiSatwa.terluka, 'Terluka', theme.primaryHex)}
          ${renderCheckboxItem(whr.kondisiSatwa.mati, 'Mati / Bangkai', theme.primaryHex)}
          ${renderCheckboxItem(whr.kondisiSatwa.berkelompok, 'Berkelompok', theme.primaryHex)}
        </td>
      </tr>
    </table>

    ${renderSectionHeading('III. Penilaian Bahaya & Kronologi', theme.primaryHex, theme.softHex)}
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Tingkat Risiko</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;font-weight:700;">${renderTextHtml(whr.tingkatRisiko)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Potensi Dampak</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;width:28%;">${renderTextHtml(whr.potensiDampakPenerbangan)}</td>
      </tr>
      <tr>
        <td style="padding:4px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;vertical-align:top;">Kronologi Kejadian</td>
        <td colspan="3" style="padding:4px 6px;border:1px solid #cbd5e1;white-space:pre-wrap;">${renderTextHtml(whr.kronologi)}</td>
      </tr>
    </table>

    ${renderSectionHeading('IV. Tindakan & Dokumentasi', theme.primaryHex, theme.softHex)}
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:4px 6px;border:1px solid #cbd5e1;width:22%;background:#f8fafc;font-weight:600;">Tindakan Dispersal</td>
        <td colspan="3" style="padding:4px 6px;border:1px solid #cbd5e1;">
          ${renderCheckboxItem(whr.tindakanDispersal.dispersalAkustik, 'Dispersal Akustik / Sirene', theme.primaryHex)}
          ${renderCheckboxItem(whr.tindakanDispersal.dispersalPyrotechnic, 'Dispersal Pyrotechnic', theme.primaryHex)}
          ${renderCheckboxItem(whr.tindakanDispersal.penangkapanRelokasi, 'Penangkapan & Relokasi', theme.primaryHex)}
          ${renderCheckboxItem(whr.tindakanDispersal.monitoringBerkelanjutan, 'Monitoring Berkelanjutan', theme.primaryHex)}
        </td>
      </tr>
      <tr>
        <td style="padding:4px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;vertical-align:top;">Hasil Penanganan</td>
        <td colspan="3" style="padding:4px 6px;border:1px solid #cbd5e1;white-space:pre-wrap;">${renderTextHtml(whr.hasilPenanganan)}</td>
      </tr>
      <tr>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Dokumentasi</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(whr.dokumentasiStatus)}</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">Keterangan Dok.</td>
        <td style="padding:3px 6px;border:1px solid #cbd5e1;">${renderTextHtml(whr.keteranganDokumentasi)}</td>
      </tr>
    </table>

    ${renderSectionHeading('V. Pengesahan & Status Tindak Lanjut', theme.primaryHex, theme.softHex)}
    <div style="border:1px solid #cbd5e1;padding:4px 8px;font-size:8.8px;margin-bottom:4px;">
      <strong>Status Tindak Lanjut:</strong> ${renderTextHtml(whr.statusTindakLanjut)}
    </div>
    ${renderSignatureBlock(doc, theme.primaryHex)}
  `;

  return wrapA4Page(page1Body, renderFooterHtml(doc, 1, 1, usedBmkg), validation.needsDraftWatermark);
}

export function renderOfficialReportA4Html(
  doc: OfficialReportDocument,
  options?: {
    logoUrl?: string;
    printDateWib?: string;
    validation?: OfficialReportValidationResult;
    masterSpecies?: MasterBurungBab2Item[];
  }
): string {
  const masterSpecies = options?.masterSpecies || [];
  const validation =
    options?.validation || validateOfficialReport(doc, undefined, masterSpecies);
  const printDateWib = options?.printDateWib || getCurrentWibDateAndTime().fullWibLabel;
  const logoUrl =
    options?.logoUrl || '/assets/aistudio/Logo_WHMS_dengan_Siluet_Satwa_liar-dikompresi_98931e87.jpg';

  if (doc.reportType === 'WOR') {
    return renderWorHtml(doc, validation, printDateWib, logoUrl, masterSpecies);
  }
  if (doc.reportType === 'WSR') {
    return renderWsrHtml(doc, validation, printDateWib, logoUrl);
  }
  return renderWhrHtml(doc, validation, printDateWib, logoUrl);
}

export function printOfficialReportToPdf(
  doc: OfficialReportDocument,
  masterSpecies: MasterBurungBab2Item[] = []
): void {
  const existingFrame = document.getElementById('official-report-print-frame') as HTMLIFrameElement | null;
  if (existingFrame) existingFrame.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'official-report-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow?.document;
  if (!iframeDoc) {
    window.print();
    return;
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pagesHtml = renderOfficialReportA4Html(doc, {
    logoUrl: `${origin}/assets/aistudio/Logo_WHMS_dengan_Siluet_Satwa_liar-dikompresi_98931e87.jpg`,
    masterSpecies,
  });

  const html = `
    <!DOCTYPE html>
    <html lang="id">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(doc.documentNumber)} — ${escapeHtml(doc.reportType)}</title>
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

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.warn('Iframe print error:', e);
      window.print();
    }
  }, 350);
}

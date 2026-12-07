import { ItemSatwaPelumpuhan, KegiatanHarian, KegiatanPelumpuhan, normalizeSpeciesName } from '../types';
import { generateAutoNumber } from './calculations';

/**
 * Robustly parses lethal control / pelumpuhan species and quantities from text
 * (e.g. from the 'tindak_lanjut' or 'temuan' field of daily shift reports).
 */
export function parseLethalControlFromText(text: string): ItemSatwaPelumpuhan[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  if (
    !lower.includes('lethal') &&
    !lower.includes('lumpuh') &&
    !lower.includes('selective') &&
    !lower.includes('selektif')
  ) {
    return [];
  }

  const lines = text.split('\n');
  let inLethalSection = false;
  const items: ItemSatwaPelumpuhan[] = [];

  for (const rawLine of lines) {
    // Strip non-standard invisible spaces (like U+2060, U+FEFF, U+00A0)
    const line = rawLine.replace(/[\u200B-\u200D\uFEFF\u2060]/g, '').trim();
    const lLine = line.toLowerCase();

    // Check if entering lethal control subsection
    if (
      lLine.includes('lethal') ||
      lLine.includes('pelumpuhan') ||
      (lLine.includes('pengendalian') && lLine.includes('selekti'))
    ) {
      inLethalSection = true;
      continue;
    }

    if (inLethalSection) {
      // Check if leaving lethal control subsection
      if (
        lLine.includes('non-lethal') ||
        lLine.startsWith('iii.') ||
        lLine.startsWith('iv.') ||
        lLine.startsWith('v.') ||
        lLine.startsWith('vi.')
      ) {
        inLethalSection = false;
        continue;
      }
      if (
        lLine.includes('nil') ||
        lLine.includes('nihil') ||
        lLine.trim() === '-' ||
        lLine.includes('tidak ada')
      ) {
        continue;
      }

      // Pattern 1: [Species] : [Number] [ekor]
      let match = line.match(/^[\*\-\•\–\d\.\s]*([A-Za-z\s\.\/]+?)\s*[:=]\s*(\d+)\s*(?:ekor)?/i);
      if (!match) {
        // Pattern 2: [Number] Ekor [Species]
        match = line.match(/^[\*\-\•\–\d\.\s]*(\d+)\s*ekor\s+([A-Za-z\s\.\/]+)/i);
        if (match) {
          const qty = parseInt(match[1], 10);
          let sp = match[2].trim().replace(/\.$/, '');
          sp = normalizeSpeciesName(sp);
          if (qty > 0 && sp.length > 1) {
            const isReptileOrMammal =
              sp.includes('BIAWAK') || sp.includes('ULAR') || sp.includes('KUCING') || sp.includes('GARANGAN');
            items.push({
              jenis_satwa: sp,
              jumlah: qty,
              metode: isReptileOrMammal ? 'Snare Pole & Karung Rescue' : 'Senapan Angin Berperedam 4.5mm',
              status_akhir: isReptileOrMammal ? 'Diserahkan ke BKSDA' : 'Dimusnahkan / Dikubur',
            });
            continue;
          }
        }
      } else {
        let sp = match[1].trim().replace(/\.$/, '');
        sp = normalizeSpeciesName(sp);
        const qty = parseInt(match[2], 10);
        if (
          qty > 0 &&
          sp.length > 1 &&
          !sp.includes('DILAKSANAKAN') &&
          !sp.includes('PENGENDALIAN') &&
          !sp.includes('TERHADAP')
        ) {
          const isReptileOrMammal =
            sp.includes('BIAWAK') || sp.includes('ULAR') || sp.includes('KUCING') || sp.includes('GARANGAN');
          items.push({
            jenis_satwa: sp,
            jumlah: qty,
            metode: isReptileOrMammal ? 'Snare Pole & Karung Rescue' : 'Senapan Angin Berperedam 4.5mm',
            status_akhir: isReptileOrMammal ? 'Diserahkan ke BKSDA' : 'Dimusnahkan / Dikubur',
          });
          continue;
        }
      }

      // Pattern 3: without colon: '* Biawak 1 ekor'
      const match3 = line.match(/^[\*\-\•\–\d\.\s]*([A-Za-z\s]+?)\s+(\d+)\s*ekor/i);
      if (match3) {
        let sp = match3[1].trim().replace(/\.$/, '');
        sp = normalizeSpeciesName(sp);
        const qty = parseInt(match3[2], 10);
        if (
          qty > 0 &&
          sp.length > 1 &&
          !sp.includes('DILAKSANAKAN') &&
          !sp.includes('PENGENDALIAN') &&
          !sp.includes('TERHADAP')
        ) {
          const isReptileOrMammal =
            sp.includes('BIAWAK') || sp.includes('ULAR') || sp.includes('KUCING') || sp.includes('GARANGAN');
          items.push({
            jenis_satwa: sp,
            jumlah: qty,
            metode: isReptileOrMammal ? 'Snare Pole & Karung Rescue' : 'Senapan Angin Berperedam 4.5mm',
            status_akhir: isReptileOrMammal ? 'Diserahkan ke BKSDA' : 'Dimusnahkan / Dikubur',
          });
        }
      }
    }
  }

  return items;
}

/**
 * Scans all Harian records and reconciles missing Pelumpuhan records.
 * Returns the list of new or updated Pelumpuhan records and modified Harian records.
 */
export function reconcileHarianToPelumpuhan(
  harianList: KegiatanHarian[],
  existingPelumpuhanList: KegiatanPelumpuhan[]
): {
  newPelumpuhan: KegiatanPelumpuhan[];
  updatedHarian: KegiatanHarian[];
} {
  const pelumpuhanMap = new Map<string, KegiatanPelumpuhan>();
  existingPelumpuhanList.forEach((p) => {
    if (p.linked_harian_id) {
      pelumpuhanMap.set(p.linked_harian_id, p);
    }
    pelumpuhanMap.set(p.id, p);
  });

  const newPelumpuhan: KegiatanPelumpuhan[] = [];
  const updatedHarian: KegiatanHarian[] = [];

  for (const h of harianList) {
    let items: ItemSatwaPelumpuhan[] = [];

    // Case 1: Structured items already present in harian record
    if (h.has_pelumpuhan && h.pelumpuhan_data?.item_satwa && h.pelumpuhan_data.item_satwa.length > 0) {
      items = h.pelumpuhan_data.item_satwa.map((it) => ({
        ...it,
        jenis_satwa: normalizeSpeciesName(it.jenis_satwa),
      }));
    } else if (h.has_pelumpuhan && h.pelumpuhan_data?.jenis_satwa) {
      items = [
        {
          jenis_satwa: normalizeSpeciesName(h.pelumpuhan_data.jenis_satwa),
          jumlah: h.pelumpuhan_data.jumlah || 1,
          metode: h.pelumpuhan_data.metode || 'Senapan Angin Berperedam 4.5mm',
          status_akhir: h.pelumpuhan_data.status_akhir || 'Dimusnahkan / Dikubur',
        },
      ];
    } else {
      // Case 2: Parse from tindak_lanjut or temuan text
      const parsed = parseLethalControlFromText(h.tindak_lanjut || '') || [];
      if (parsed.length > 0) {
        items = parsed;
      }
    }

    if (items.length === 0) continue;

    const totalCount = items.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0);
    const specSummary = items.map((it) => `${it.jenis_satwa} (${it.jumlah} ekor)`).join(', ');
    const primaryMetode = items[0]?.metode || 'Senapan Angin Berperedam 4.5mm';
    const primaryStatus = items[0]?.status_akhir || 'Dimusnahkan / Dikubur';

    const pelId = h.pelumpuhan_id || `pel-${h.id.replace(/^h-/, '')}`;
    const existing = pelumpuhanMap.get(h.id) || pelumpuhanMap.get(pelId);

    // If Harian document is missing the linked flags, update it
    let harianChanged = false;
    if (!h.has_pelumpuhan || h.pelumpuhan_id !== pelId || !h.pelumpuhan_data) {
      h.has_pelumpuhan = true;
      h.pelumpuhan_id = pelId;
      h.pelumpuhan_data = {
        jenis_satwa: specSummary,
        jumlah: totalCount,
        metode: primaryMetode,
        status_akhir: primaryStatus,
        item_satwa: items,
      };
      harianChanged = true;
      updatedHarian.push({ ...h });
    }

    // If Pelumpuhan record doesn't exist yet, create it
    if (!existing) {
      const pelRecord: KegiatanPelumpuhan = {
        id: pelId,
        nomor: generateAutoNumber('WLL', existingPelumpuhanList, h.tanggal),
        linked_harian_id: h.id,
        tanggal: h.tanggal,
        waktu: h.waktu,
        shift: h.shift?.includes('Malam') ? 'Dinas Malam' : 'Dinas Pagi',
        jenis_patroli: h.jenis_patroli,
        lokasi: h.zona,
        jenis_satwa: specSummary,
        jumlah: totalCount,
        metode: primaryMetode,
        status_akhir: primaryStatus,
        item_satwa: items,
        risiko_awal_p: h.risiko_awal_p || 4,
        risiko_awal_s: h.risiko_awal_s || 3,
        risiko_awal: h.risiko_awal || '12 - High',
        tindak_lanjut: `Tindakan penanganan selektif / selective lethal satwa ${specSummary} pada kegiatan ${h.shift} (${h.jenis_patroli}).`,
        kriteria: 'Safe Condition',
        risiko_akhir_p: h.risiko_akhir_p || 1,
        risiko_akhir_s: h.risiko_akhir_s || 2,
        risiko_akhir: h.risiko_akhir || '2 - Low',
        status: 'Closed',
        petugas: h.pic,
        pleton: h.pleton,
      };
      newPelumpuhan.push(pelRecord);
      pelumpuhanMap.set(h.id, pelRecord);
      pelumpuhanMap.set(pelId, pelRecord);
    }
  }

  return { newPelumpuhan, updatedHarian };
}

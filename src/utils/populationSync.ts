import {
  KegiatanHarian,
  PatrolCounts,
  PopulasiBurungRecord,
  isMorningShift,
  NOCTURNAL_SPECIES,
  normalizeSpeciesName,
  normalizePopulasiCounts,
} from '../types';

/**
 * Normalisasi dan deteksi jenis satwa nokturnal sesuai aturan resmi:
 * Burung Nocturnal (Cabak Kota, Burung Hantu Tyto Alba, Burung Hantu Serak Jawa)
 */
export function isNocturnalSpecies(species: string): boolean {
  if (!species) return false;
  const s = species.toUpperCase().trim();
  return (
    NOCTURNAL_SPECIES.some((n) => s === n || s.includes(n) || n.includes(s)) ||
    s.includes('CABAK') ||
    s.includes('HANTU') ||
    s.includes('TYTO ALBA') ||
    s.includes('SERAK JAWA') ||
    s.includes('KELELAWAR') ||
    s.includes('CODOT')
  );
}

/**
 * Pemetaan sinonim kata kunci satwa ke nama resmi standar
 */
export const SPECIES_SYNONYM_MAP: Record<string, string> = {
  'burung hantu (tyto alba)': 'BURUNG HANTU (TYTO ALBA)',
  'burung hantu tyto alba': 'BURUNG HANTU (TYTO ALBA)',
  'tyto alba': 'BURUNG HANTU (TYTO ALBA)',
  'burung hantu (serak jawa)': 'BURUNG HANTU (SERAK JAWA)',
  'burung hantu serak jawa': 'BURUNG HANTU (SERAK JAWA)',
  'serak jawa': 'BURUNG HANTU (SERAK JAWA)',
  'burung hantu': 'BURUNG HANTU (TYTO ALBA)',
  'burung cabak kota': 'CABAK KOTA',
  'burung cabak': 'CABAK KOTA',
  'cabak kota': 'CABAK KOTA',
  'cabak': 'CABAK KOTA',
  'caprimulgus affinis': 'CABAK KOTA',
  'caprimulgus': 'CABAK KOTA',
  'burung blekok sawah': 'BLEKOK SAWAH',
  'burung blekok': 'BLEKOK SAWAH',
  'blekok sawah': 'BLEKOK SAWAH',
  'blekok': 'BLEKOK SAWAH',
  'ardeola speciosa': 'BLEKOK SAWAH',
  'burung kuntul': 'KUNTUL',
  'burung kuntul kerbau': 'KUNTUL',
  'kuntul kerbau': 'KUNTUL',
  'kuntul': 'KUNTUL',
  'egretta': 'KUNTUL',
  'cangak abu': 'CANGAK ABU',
  'cangak merah': 'CANGAK MERAH',
  'cangak': 'CANGAK ABU',
  'pecuk ular asia': 'PECUK ULAR ASIA',
  'pecuk ular': 'PECUK ULAR ASIA',
  'biawak': 'BIAWAK',
  'gereja eurasia': 'GEREJA EURASIA',
  'burung gereja': 'GEREJA EURASIA',
  'walet linci': 'WALET LINCI',
  'walet sapi': 'WALET LINCI',
  'burung walet': 'WALET LINCI',
  'walet': 'WALET LINCI',
  'burung dara': 'BURUNG DARA',
  'merpati': 'BURUNG DARA',
  'tekukur': 'TEKUKUR',
  'belibis': 'BELIBIS',
  'trinil': 'TRINIL',
  'koreo padi': 'KOREO PADI',
  'kowak abu': 'KOWAK ABU',
  'kelelawar': 'KELELAWAR',
  'kerak kerbau': 'KERAK KERBAU',
  'jalak': 'KERAK KERBAU',
  'berang-berang': 'BERANG-BERANG',
  'bambangan merah': 'BAMBANGAN MERAH',
  'bubut jawa': 'BUBUT JAWA',
  'alap alap sapi': 'ALAP ALAP SAPI',
  'alap-alap': 'ALAP ALAP SAPI',
  'bangau bluwok': 'BANGAU BLUWOK',
  'layang layang api': 'LAYANG LAYANG API',
  'layang layang': 'LAYANG LAYANG API',
  'elang': 'ELANG',
  'garangan': 'GARANGAN',
  'musang': 'MUSANG',
  'ular kobra': 'ULAR KOBRA',
  'ular sanca': 'ULAR PITON',
  'ular piton': 'ULAR PITON',
  'tikus got': 'TIKUS GOT',
  'kucing': 'KUCING',
  'anjing': 'ANJING',
};

/**
 * Ekstraksi ragam spesies dan jumlah ekor dari teks narasi temuan & tindak lanjut harian
 */
export function extractSpeciesCountsFromNarrative(
  text: string,
  extraStructuredCounts?: Record<string, number>
): Record<string, number> {
  const result: Record<string, number> = {};

  if (extraStructuredCounts) {
    for (const [sp, cnt] of Object.entries(extraStructuredCounts)) {
      if (typeof cnt === 'number' && cnt > 0) {
        const canonical = normalizeSpeciesName(sp) || SPECIES_SYNONYM_MAP[sp.toLowerCase()] || sp.toUpperCase();
        result[canonical] = cnt;
      }
    }
  }

  if (!text || typeof text !== 'string') return result;

  const clean = text.replace(/[\r\n]+/g, ' ');
  const sortedKeywords = Object.keys(SPECIES_SYNONYM_MAP).sort(
    (a, b) => b.length - a.length
  );

  for (const kw of sortedKeywords) {
    const canonical = SPECIES_SYNONYM_MAP[kw];
    if (result[canonical] !== undefined) continue;

    // Pattern 1: e.g. "16 ekor burung kuntul", "±16 ekor kuntul", "2 ekor biawak"
    const p1 = new RegExp(
      `(?:±|kurang\\s+lebih|sekitar)?\\s*(\\d+)\\s*(?:ekor)?\\s*(?:burung|kawanan|individu)?\\s*\\b${kw}\\b`,
      'i'
    );
    // Pattern 2: e.g. "burung kuntul (±16 ekor)", "cabak kota 4 ekor"
    const p2 = new RegExp(
      `\\b${kw}\\b[^\n\\d]{0,25}?\\(?\\s*(?:±|kurang\\s+lebih|sekitar)?\\s*(\\d+)\\s*(?:ekor)?\\)?`,
      'i'
    );
    // Pattern 3: "seekor <kw>"
    const p3 = new RegExp(`\\bseekor\\s+(?:burung\\s+)?${kw}\\b`, 'i');
    // Pattern 4: "sepasang <kw>"
    const p4 = new RegExp(`\\bsepasang\\s+(?:burung\\s+)?${kw}\\b`, 'i');

    const m1 = clean.match(p1);
    const m2 = clean.match(p2);
    const m3 = clean.match(p3);
    const m4 = clean.match(p4);

    let count: number | null = null;
    if (m1 && m1[1]) {
      count = parseInt(m1[1], 10);
    } else if (m2 && m2[1]) {
      count = parseInt(m2[1], 10);
    } else if (m4) {
      count = 2;
    } else if (m3) {
      count = 1;
    }

    if (count !== null && !isNaN(count) && count > 0 && count < 1000) {
      result[canonical] = count;
    }
  }

  return result;
}

/**
 * Menentukan slot patroli dari Shift dan Jenis Patroli
 */
export function getPatrolSlotFromHarian(
  shift?: string,
  jenis_patroli?: string
): keyof PatrolCounts {
  const isMorning = isMorningShift(shift);
  const isAkhir = jenis_patroli === 'Patroli Akhir';

  if (isMorning) {
    return isAkhir ? 'pagi_akhir' : 'pagi_awal';
  } else {
    return isAkhir ? 'malam_akhir' : 'malam_awal';
  }
}

export interface SyncResult {
  updatedPopulasi: PopulasiBurungRecord[];
  changedRecords: PopulasiBurungRecord[];
  syncedSpeciesCount: number;
}

/**
 * Sinkronisasi real-time daftar Kegiatan Harian ke Populasi Burung
 */
export function syncHarianToPopulasi(
  harianList: KegiatanHarian[],
  currentPopulasi: PopulasiBurungRecord[]
): SyncResult {
  const populasiMap = new Map<string, PopulasiBurungRecord>();
  currentPopulasi.forEach((p) => {
    populasiMap.set(p.tanggal, {
      ...p,
      counts: normalizePopulasiCounts(p.counts),
    });
  });

  const changedDates = new Set<string>();
  let totalSpeciesObservations = 0;

  // Group harian by date
  const harianByDate = new Map<string, KegiatanHarian[]>();
  harianList.forEach((h) => {
    if (!h.tanggal) return;
    const list = harianByDate.get(h.tanggal) || [];
    list.push(h);
    harianByDate.set(h.tanggal, list);
  });

  // Process each date
  harianByDate.forEach((dayHarians, tanggal) => {
    let dayRecord = populasiMap.get(tanggal);
    if (!dayRecord) {
      dayRecord = {
        id: `pop-${tanggal.replace(/-/g, '')}`,
        tanggal,
        counts: {},
      };
      populasiMap.set(tanggal, dayRecord);
    }

    let modified = false;

    dayHarians.forEach((h) => {
      const slot = getPatrolSlotFromHarian(h.shift, h.jenis_patroli);
      const extractedCounts = extractSpeciesCountsFromNarrative(
        `${h.temuan || ''} ${h.tindak_lanjut || ''}`,
        h.populasi_data
      );

      // Also account for pelumpuhan data items if species observed in this patrol
      if (h.pelumpuhan_data?.item_satwa) {
        h.pelumpuhan_data.item_satwa.forEach((it) => {
          const canonical = normalizeSpeciesName(it.jenis_satwa);
          if (canonical && extractedCounts[canonical] === undefined) {
            extractedCounts[canonical] = Math.max(1, Number(it.jumlah) || 1);
          }
        });
      }

      for (const [species, count] of Object.entries(extractedCounts)) {
        const canonical = normalizeSpeciesName(species);
        if (!canonical) continue;

        if (!dayRecord.counts[canonical]) {
          dayRecord.counts[canonical] = {
            malam_awal: null,
            malam_akhir: null,
            pagi_awal: null,
            pagi_akhir: null,
          };
        }
        // Update slot value
        if (dayRecord.counts[canonical][slot] !== count) {
          dayRecord.counts[canonical][slot] = count;
          modified = true;
          totalSpeciesObservations++;
        }
      }
    });

    if (modified) {
      dayRecord.counts = normalizePopulasiCounts(dayRecord.counts);
      changedDates.add(tanggal);
    }
  });

  const updatedPopulasi = Array.from(populasiMap.values())
    .map((p) => ({
      ...p,
      counts: normalizePopulasiCounts(p.counts),
    }))
    .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''));

  const changedRecords = updatedPopulasi.filter((p) =>
    changedDates.has(p.tanggal)
  );

  return {
    updatedPopulasi,
    changedRecords,
    syncedSpeciesCount: totalSpeciesObservations,
  };
}

/**
 * Sinkronisasi satu kegiatan harian ke populasi burung secara instan (real-time)
 */
export function syncSingleHarianToPopulasi(
  harian: KegiatanHarian,
  currentPopulasi: PopulasiBurungRecord[]
): { updatedPopulasi: PopulasiBurungRecord[]; modifiedRecord: PopulasiBurungRecord | null } {
  if (!harian.tanggal) {
    return { updatedPopulasi: currentPopulasi, modifiedRecord: null };
  }

  const result = syncHarianToPopulasi([harian], currentPopulasi);
  const modified = result.changedRecords[0] || null;
  return {
    updatedPopulasi: result.updatedPopulasi,
    modifiedRecord: modified,
  };
}

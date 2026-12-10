import React, { useState, useMemo, useEffect } from 'react';
import {
  Plus,
  Search,
  Filter,
  Edit2,
  Trash2,
  Lock,
  AlertTriangle,
  CheckCircle2,
  X,
  FileText,
  Calendar,
  ShieldAlert,
  SlidersHorizontal,
  Image as ImageIcon,
  Paperclip,
  SunMedium,
  Users,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Printer,
  MapPin,
  Droplets,
  Bird,
  Trees,
  Crosshair,
  Target,
  Zap,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { HabitatInteractiveMap, CGK_AIRSIDE_PRESETS } from './HabitatInteractiveMap';
import {
  exportHarianToExcel,
  exportHarianToPdf,
  exportPelumpuhanToExcel,
  exportPelumpuhanToPdf,
  exportStrikeToExcel,
  exportStrikeToPdf,
  exportOccurrenceToExcel,
  exportOccurrenceToPdf,
  exportHabitatToExcel,
  exportHabitatToPdf,
} from '../utils/pageExportHandler';
import {
  AIRPORT_ZONES,
  DEFAULT_OFFICERS,
  DEFAULT_PLETON_LIST,
  isMorningShift,
  JenisPatroli,
  KegiatanPelumpuhan,
  ItemSatwaPelumpuhan,
  METODE_PENANGANAN_OPTIONS,
  normalizeShift,
  PetugasWildlife,
  SHIFT_OPTIONS,
  ShiftType,
  SPECIES_LIST,
  StatusType,
  ADMIN_EMAIL,
  isReportSubmittedOrApproved,
  getReportPillarForModule,
  REPORT_PILLARS,
  DEFAULT_KKOP_SURFACE_CONFIGS,
  KkopSurface,
  KkopSurfaceTypeConfig,
  OperationalZoneId,
  OperationalZonePolygon,
  UserAccountProfile,
  UserRole,
  DinasAktifSummary,
} from '../types';
import { buildReportKkopMetadata, resolveActiveKkopVersion } from '../utils/kkopGeo';
import {
  OPERATIONAL_ZONES_CATALOG,
  UNASSIGNED_ZONE_META,
  getOperationalZoneMeta,
  getSubareasForZone,
  resolveRecordAllZones,
  resolveRecordPrimaryZone,
} from '../utils/operationalZones';
import { OfficerSelector } from './OfficerSelector';
import { AttachmentUploader } from './AttachmentUploader';
import { AttachmentViewerModal } from './AttachmentViewerModal';
import { ZoneMultiSelector } from './ZoneMultiSelector';
import { ZoneBadgeList } from './ZoneBadgeList';
import { SingleActivityPdfModal } from './SingleActivityPdfModal';
import {
  getActivityDocSequentialNumber,
  getActivityPrefix,
} from '../utils/activityDocNumbering';
import {
  extractSpeciesCountsFromNarrative,
  getPatrolSlotFromHarian,
  isNocturnalSpecies,
} from '../utils/populationSync';
import {
  calculateRiskScore,
  cleanSpeciesName,
  formatMonthYear,
  generateAutoNumber,
  getPelumpuhanCount,
  getPelumpuhanSummary,
  getRiskLevelInfo,
  isDateInMonth,
  LIKELIHOOD_OPTIONS,
  SEVERITY_OPTIONS,
} from '../utils/calculations';
import {
  WOR_ZONES_V1,
  computePatrolDurationMinutes,
  computeUnifiedWorMetrics,
  createEmptyWorZones,
  resolveCanonicalWorZones,
  suggestWorShiftFromTime,
} from '../utils/worObservationEngine';
import {
  WorZoneCode,
  WorZoneEntry,
  WorZoneSpeciesItem,
} from '../types/officialReports';

interface GenericModuleViewProps {
  moduleKey: 'harian' | 'pelumpuhan' | 'strike' | 'occurrence' | 'habitat';
  title: string;
  subTitle: string;
  records: any[];
  allRecords?: { harian?: any[]; pelumpuhan?: any[] };
  activeMonth: string;
  officers?: PetugasWildlife[];
  isAdmin?: boolean;
  currentUserProfile?: UserAccountProfile | null;
  userRole?: UserRole;
  onSaveRecord: (record: any) => void;
  onDeleteRecord: (id: string) => void;
  onBlockedDelete?: (msg?: string) => void;
  onSaveIntegratedHarianPelumpuhan?: (harianRecord: any, pelumpuhanData?: any) => void;
  onSyncPelumpuhanFromHarian?: () => void;
  initialModalAction?: 'add' | null;
  onClearModalAction?: () => void;
  // KKOP Props
  kkopSurfaces?: KkopSurface[];
  kkopConfigs?: KkopSurfaceTypeConfig[];
  isKkopOfflineCache?: boolean;
  kkopCachedAt?: string | null;
  onLazyLoadKkop?: () => Promise<void> | void;
  onOpenKkopAdmin?: () => void;
  // 6 Zona Operasional CGK
  operationalZonePolygons?: OperationalZonePolygon[];
  onOpenZoneAdmin?: () => void;
  // Server WIB & Dinas Aktif
  dinasAktif?: DinasAktifSummary | null;
  serverEpochOffsetMs?: number;
}

export const GenericModuleView: React.FC<GenericModuleViewProps> = ({
  moduleKey,
  title,
  subTitle,
  records,
  allRecords,
  activeMonth,
  officers,
  isAdmin = false,
  currentUserProfile,
  userRole,
  onSaveRecord,
  onDeleteRecord,
  onBlockedDelete,
  onSaveIntegratedHarianPelumpuhan,
  onSyncPelumpuhanFromHarian,
  initialModalAction,
  onClearModalAction,
  kkopSurfaces = [],
  kkopConfigs = DEFAULT_KKOP_SURFACE_CONFIGS,
  isKkopOfflineCache = false,
  kkopCachedAt = null,
  onLazyLoadKkop,
  onOpenKkopAdmin,
  dinasAktif = null,
  serverEpochOffsetMs = 0,
  operationalZonePolygons = [],
  onOpenZoneAdmin,
}) => {
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterMonthOnly, setFilterMonthOnly] = useState<boolean>(true);
  const [selectedZoneFilter, setSelectedZoneFilter] = useState<'ALL' | OperationalZoneId>('ALL');
  const [selectedKkopKawasan, setSelectedKkopKawasan] = useState<string>('all');
  const [selectedSpeciesToggle, setSelectedSpeciesToggle] = useState<string | null>(null);
  const [editingRecord, setEditingRecord] = useState<any | null>(null);
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [manualHarianShift, setManualHarianShift] = useState<boolean>(false);
  const [harianZoneInputs, setHarianZoneInputs] = useState<
    Record<string, { spesies: string; jumlah: string; perilaku: string; lokasiDetail: string }>
  >({});
  const [showHabitatMap, setShowHabitatMap] = useState<boolean>(true);
  const [singlePrintRecord, setSinglePrintRecord] = useState<{ record: any; index: number } | null>(null);
  const [sortOrder, setSortOrder] = useState<'oldest_first' | 'newest_first'>('oldest_first');
  const [viewerData, setViewerData] = useState<{
    url: string;
    name?: string;
    type?: 'image' | 'pdf' | string;
    size?: number;
    caption?: string;
    title?: string;
  } | null>(null);

  // Base records for period, search, and KKOP kawasan filter
  const basePeriodRecords = useMemo(() => {
    return records.filter((r) => {
      const matchMonth = filterMonthOnly ? isDateInMonth(r.tanggal, activeMonth) : true;
      const matchSearch =
        !searchTerm.trim() ||
        JSON.stringify(r).toLowerCase().includes(searchTerm.toLowerCase());
      if (!matchMonth || !matchSearch) return false;

      if (
        selectedZoneFilter !== 'ALL' &&
        !resolveRecordAllZones(r, operationalZonePolygons).includes(selectedZoneFilter)
      ) {
        return false;
      }

      if (
        selectedKkopKawasan !== 'all' &&
        (moduleKey === 'habitat' || moduleKey === 'occurrence' || moduleKey === 'strike')
      ) {
        const meta =
          r.kkop_info ||
          buildReportKkopMetadata(r.latitude, r.longitude, kkopSurfaces);
        if (!meta || !meta.kawasan_list.includes(selectedKkopKawasan)) {
          return false;
        }
      }
      return true;
    });
  }, [records, activeMonth, filterMonthOnly, searchTerm, selectedZoneFilter, selectedKkopKawasan, moduleKey, kkopSurfaces, operationalZonePolygons]);

  // Count records in other months (to help users if month filter is hiding them)
  const totalInOtherMonths = useMemo(() => {
    return records.filter((r) => !isDateInMonth(r.tanggal, activeMonth)).length;
  }, [records, activeMonth]);

  // Precompute chronological document numbers for all base period records (oldest to newest)
  // so each document's sequential number stays consistent regardless of temporary table sorting
  const chronologicalDocNumbers = useMemo(() => {
    const sortedChronological = [...basePeriodRecords].sort((a, b) => {
      const dateComp = (a.tanggal || '').localeCompare(b.tanggal || '');
      if (dateComp !== 0) return dateComp;
      if (moduleKey === 'harian') {
        const isMorningA = isMorningShift(a.shift);
        const isMorningB = isMorningShift(b.shift);
        if (isMorningA !== isMorningB) return isMorningA ? -1 : 1;
        if (a.jenis_patroli !== b.jenis_patroli) {
          if (a.jenis_patroli === 'Patroli Awal') return -1;
          if (b.jenis_patroli === 'Patroli Awal') return 1;
        }
      }
      const timeComp = (a.waktu || '').localeCompare(b.waktu || '');
      if (timeComp !== 0) return timeComp;
      if (a.nomor && b.nomor) return a.nomor.localeCompare(b.nomor, undefined, { numeric: true });
      return (a.id || '').localeCompare(b.id || '', undefined, { numeric: true });
    });

    const map = new Map<string, string>();
    sortedChronological.forEach((rec, idx) => {
      const docNum = getActivityDocSequentialNumber(moduleKey, rec, idx);
      const key = rec.id || `${rec.tanggal}-${rec.waktu}-${idx}`;
      map.set(key, docNum);
    });
    return map;
  }, [basePeriodRecords, moduleKey]);

  // Accumulated summary for all pelumpuhan in the period (before single-species filter)
  const pelumpuhanSummary = useMemo(() => {
    if (moduleKey !== 'pelumpuhan') return null;
    return getPelumpuhanSummary(basePeriodRecords as any);
  }, [moduleKey, basePeriodRecords]);

  // Filtered records: diurutkan dari dokumen terlama lalu terbaru dibuat (oldest_first by default)
  const filteredRecords = useMemo(() => {
    return basePeriodRecords.filter((r) => {
      if (moduleKey === 'pelumpuhan' && selectedSpeciesToggle) {
        const toggleLower = selectedSpeciesToggle.toLowerCase();
        if (r.item_satwa && r.item_satwa.length > 0) {
          const hasSpecies = r.item_satwa.some((it: any) =>
            cleanSpeciesName(it.jenis_satwa).toLowerCase() === toggleLower
          );
          if (!hasSpecies) return false;
        } else {
          const sp = cleanSpeciesName(r.jenis_satwa).toLowerCase();
          if (sp !== toggleLower && !sp.includes(toggleLower)) return false;
        }
      }
      return true;
    }).sort((a, b) => {
      if (sortOrder === 'oldest_first') {
        // 1. Urutkan berdasarkan Tanggal kronologis (Dokumen terlama -> terbaru)
        const dateComp = (a.tanggal || '').localeCompare(b.tanggal || '');
        if (dateComp !== 0) return dateComp;

        if (moduleKey === 'harian') {
          // 2. Dalam tanggal yang sama: Shift Dinas Pagi lebih dahulu daripada Dinas Malam
          const isMorningA = isMorningShift(a.shift);
          const isMorningB = isMorningShift(b.shift);
          if (isMorningA !== isMorningB) {
            return isMorningA ? -1 : 1;
          }
          // 3. Patroli Awal lebih dahulu daripada Patroli Akhir
          if (a.jenis_patroli !== b.jenis_patroli) {
            if (a.jenis_patroli === 'Patroli Awal') return -1;
            if (b.jenis_patroli === 'Patroli Awal') return 1;
          }
          const timeComp = (a.waktu || '').localeCompare(b.waktu || '');
          if (timeComp !== 0) return timeComp;
        } else {
          const timeComp = (a.waktu || '').localeCompare(b.waktu || '');
          if (timeComp !== 0) return timeComp;
        }

        // 4. Jika ada nomor dokumen resmi, urutkan nomor dokumen ascending
        if (a.nomor && b.nomor) {
          const numComp = a.nomor.localeCompare(b.nomor, undefined, { numeric: true });
          if (numComp !== 0) return numComp;
        }

        // 5. Penentu akhir: urutan pembuatan
        return (a.created_at || a.id || '').localeCompare(b.created_at || b.id || '', undefined, { numeric: true });
      } else {
        // Urutkan dokumen terbaru ke terlama (Descending)
        const dateComp = (b.tanggal || '').localeCompare(a.tanggal || '');
        if (dateComp !== 0) return dateComp;

        if (moduleKey === 'harian') {
          const isMorningA = isMorningShift(a.shift);
          const isMorningB = isMorningShift(b.shift);
          if (isMorningA !== isMorningB) {
            return isMorningA ? 1 : -1;
          }
          if (a.jenis_patroli !== b.jenis_patroli) {
            if (a.jenis_patroli === 'Patroli Akhir') return -1;
            if (b.jenis_patroli === 'Patroli Akhir') return 1;
          }
          const timeComp = (b.waktu || '').localeCompare(a.waktu || '');
          if (timeComp !== 0) return timeComp;
        } else {
          const timeComp = (b.waktu || '').localeCompare(a.waktu || '');
          if (timeComp !== 0) return timeComp;
        }

        if (a.nomor && b.nomor) {
          const numComp = b.nomor.localeCompare(a.nomor, undefined, { numeric: true });
          if (numComp !== 0) return numComp;
        }

        return (b.created_at || b.id || '').localeCompare(a.created_at || a.id || '', undefined, { numeric: true });
      }
    });
  }, [basePeriodRecords, moduleKey, selectedSpeciesToggle, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedRecords = useMemo(() => {
    const start = (validPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, validPage, pageSize]);

  const effectiveRole: UserRole = userRole || (isAdmin ? 'admin' : 'petugas');
  const effectiveAdmin = isAdmin || effectiveRole === 'admin';

  const canEditRecord = (rec: any): boolean => {
    if (effectiveAdmin) return true;
    if (effectiveRole === 'supervisor') {
      return !rec?.pleton || !currentUserProfile?.pleton || rec.pleton === currentUserProfile.pleton;
    }
    if (isReportSubmittedOrApproved(rec)) return false;
    if (rec?.created_by_uid && currentUserProfile?.uid && rec.created_by_uid !== currentUserProfile.uid) {
      return false;
    }
    return true;
  };

  const canDeleteRecord = (rec: any): boolean => {
    if (effectiveAdmin) return true;
    if (isReportSubmittedOrApproved(rec)) return false;
    if (effectiveRole === 'supervisor') {
      return !rec?.pleton || !currentUserProfile?.pleton || rec.pleton === currentUserProfile.pleton;
    }
    if (rec?.created_by_uid && currentUserProfile?.uid && rec.created_by_uid !== currentUserProfile.uid) {
      return false;
    }
    return true;
  };

  const handleOpenAdd = () => {
    const serverDate = new Date(Date.now() + serverEpochOffsetMs);
    const wibParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(serverDate);
    const getWib = (t: string) => wibParts.find((p) => p.type === t)?.value || '';
    const today = dinasAktif?.tanggalDinas || `${getWib('year')}-${getWib('month')}-${getWib('day')}`;
    const hh = getWib('hour') === '24' ? '00' : getWib('hour');
    const nowTime = `${hh}:${getWib('minute')}`;
    const defaultPleton = dinasAktif?.pletonBertugas || currentUserProfile?.pleton || 'Pleton Alpha';
    const defaultOfficerName = currentUserProfile?.nama || 'Tim Wildlife Hazard';
    const activeShiftFull: ShiftType =
      dinasAktif?.shiftAktif === 'Dinas Malam'
        ? 'Dinas Malam 20.00 - 08.00'
        : dinasAktif?.shiftAktif === 'Dinas Pagi'
        ? 'Dinas Pagi 08.00 - 20.00'
        : (suggestWorShiftFromTime(nowTime).fullShift as ShiftType);

    let base: any = {
      id: '',
      tanggal: today,
      waktu: nowTime,
      pleton: defaultPleton,
      pic: defaultOfficerName,
      petugas: defaultOfficerName,
      personel: defaultOfficerName,
      created_by_uid: currentUserProfile?.uid,
      created_by_nama: currentUserProfile?.nama,
      lampiran: null,
      lampiran_nama: '',
      lampiran_tipe: undefined,
      lampiran_ukuran: 0,
      lampiran_keterangan: '',
    };

    if (moduleKey === 'harian') {
      base = {
        ...base,
        nomor: generateAutoNumber('WLH', records, today),
        waktu_mulai: nowTime,
        waktu_selesai: '',
        durasi_menit: null,
        shift: activeShiftFull,
        jenis_patroli: 'Patroli Awal' as JenisPatroli,
        cuaca: '',
        suhu: '',
        situasi_operasional: '',
        zona: 'Zona 1 (Runway 07R/25L & Sisi Selatan)',
        rute_area: 'Zona 1 (Runway 07R/25L & Sisi Selatan)',
        fokus_grid: '',
        radius_aktif: '',
        wor_zones: createEmptyWorZones(),
        kondisi_vegetasi: '',
        kondisi_drainase: '',
        potensi_attractant: '',
        habitat_management: '',
        area_perhatian_khusus: '',
        non_lethal: {},
        selective_lethal: { status: '' },
        kesimpulan_shift: '',
        rencana_mitigasi: '',
        temuan: '',
        risiko_awal_p: 3,
        risiko_awal_s: 3,
        risiko_awal: '9 - Medium',
        tindak_lanjut: '',
        has_pelumpuhan: false,
        pelumpuhan_data: {
          jenis_satwa: 'KUNTUL',
          jumlah: 2,
          metode: 'Senapan Angin Berperedam 4.5mm',
          status_akhir: 'Dimusnahkan / Dikubur',
          item_satwa: [
            {
              jenis_satwa: 'KUNTUL',
              jumlah: 2,
              metode: 'Senapan Angin Berperedam 4.5mm',
              status_akhir: 'Dimusnahkan / Dikubur',
            },
          ],
        },
        kriteria: 'Safe',
        risiko_akhir_p: 1,
        risiko_akhir_s: 2,
        risiko_akhir: '2 - Low',
        status: 'Closed' as StatusType,
      };
    } else if (moduleKey === 'pelumpuhan') {
      base = {
        ...base,
        nomor: generateAutoNumber('WLL', records, today),
        shift: activeShiftFull,
        jenis_patroli: 'Patroli Awal' as JenisPatroli,
        lokasi: 'Drainase Perimeter Runway 25L',
        jenis_satwa: 'BIAWAK (1 ekor)',
        jumlah: 1,
        item_satwa: [
          { jenis_satwa: 'BIAWAK', jumlah: 1, metode: 'Snare Pole (Tongkat Jerat)' }
        ],
        risiko_awal_p: 3,
        risiko_awal_s: 3,
        risiko_awal: '9 - Medium',
        tindak_lanjut: 'Penangkapan fisik menggunakan tongkat jerat snare pole dan karung rescue. Satwa diserahterimakan ke penampungan BKSDA / relokasi.',
        kriteria: 'Safe Condition',
        risiko_akhir_p: 1,
        risiko_akhir_s: 2,
        risiko_akhir: '2 - Low',
        status: 'Closed' as StatusType,
      };
    } else if (moduleKey === 'strike') {
      base = {
        ...base,
        nomor: generateAutoNumber('WLS', records, today),
        fase: 'Landing Roll',
        maskapai: 'Garuda Indonesia',
        aircraft_type: 'B737-800 NG',
        rute: 'DPS - CGK',
        runway: 'Runway 25L',
        lokasi: 'Touchdown Zone Runway 25L',
        waktu_terkonfirmasi: 'Terkonfirmasi',
        jenis_satwa: 'KUNTUL',
        kerusakan: 'No',
        deskripsi_kerusakan: 'NIL (Hanya noda darah)',
        tindakan_awal: 'Sweeping runway dan pengambilan sampel bangkai',
        waktu_tindakan_awal: nowTime,
        jenis_sampel: 'Bulu dan darah',
        jumlah_sampel: '1 kantong spesimen',
        keterangan: 'Dilaporkan ke ICAO IBIS dan Otoritas Bandara',
      };
    } else if (moduleKey === 'occurrence') {
      base = {
        ...base,
        nomor: generateAutoNumber('WLSC', records, today),
        sumber: 'Air Traffic Control (Tower CGK)',
        jenis: 'Kawanan Burung Kuntul',
        jumlah: '± 10 ekor',
        lokasi: 'Threshold Runway 07L',
        tindakan: 'Patroli pengusiran dengan pyrotechnic',
        hasil: 'Kawanan burung terbang menjauh. Runway aman.',
      };
    } else if (moduleKey === 'habitat') {
      base = {
        ...base,
        nomor: generateAutoNumber('WLPH', records, today),
        lokasi: 'Runway 07L Shoulder Strip (North Airside)',
        luas: '± 100 m²',
        dokumentasi: 'Pemantauan berkala genangan air pasca hujan dan potensi sarang satwa.',
        kategori: 'genangan_air',
        kondisi: 'Aktif / Perlu Tindakan',
        latitude: -6.1192,
        longitude: 106.6485,
      };
    }

    setManualHarianShift(false);
    setHarianZoneInputs({});
    setEditingRecord(base);
    setIsFormOpen(true);
  };

  useEffect(() => {
    if (!initialModalAction) return;
    if (initialModalAction === 'add') {
      handleOpenAdd();
    }
    onClearModalAction?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialModalAction]);

  const handleOpenEdit = (rec: any) => {
    if (!canEditRecord(rec)) {
      onBlockedDelete?.(
        `Akses Ditolak: Laporan ${moduleKey.toUpperCase()} yang sudah terkirim/disetujui atau dibuat oleh personel lain hanya dapat diubah oleh Supervisor pleton terkait atau Administrator.`
      );
      return;
    }
    let itemSatwa = rec.item_satwa;
    if (moduleKey === 'pelumpuhan') {
      if (!itemSatwa || itemSatwa.length === 0) {
        if (rec.jenis_satwa && rec.jenis_satwa.includes(',')) {
          itemSatwa = rec.jenis_satwa.split(',').map((part: string) => {
            const m = part.match(/(\d+)\s*(?:ekor)?/i);
            const cnt = m ? Math.max(1, parseInt(m[1], 10)) : 1;
            return {
              jenis_satwa: cleanSpeciesName(part),
              jumlah: cnt,
              metode: 'Snare Pole / Jaring Rescue',
            };
          });
        } else {
          itemSatwa = [
            {
              jenis_satwa: cleanSpeciesName(rec.jenis_satwa) || 'BIAWAK',
              jumlah: rec.jumlah !== undefined ? rec.jumlah : getPelumpuhanCount(rec),
              metode: 'Snare Pole / Jaring Rescue',
            },
          ];
        }
      }
    }
    const linkedPel = allRecords?.pelumpuhan?.find((p) => p.linked_harian_id === rec.id || p.id === rec.pelumpuhan_id);
    const hasPel = Boolean(rec.has_pelumpuhan || rec.pelumpuhan_id || linkedPel);
    const startTime = rec.waktu_mulai || rec.waktu || '';
    const endTime = rec.waktu_selesai || '';
    const computedDur =
      rec.durasi_menit !== undefined && rec.durasi_menit !== null
        ? rec.durasi_menit
        : computePatrolDurationMinutes(startTime, endTime);

    setManualHarianShift(true);
    setHarianZoneInputs({});
    setEditingRecord({
      ...rec,
      ...(moduleKey === 'harian'
        ? {
            waktu_mulai: startTime,
            waktu_selesai: endTime,
            durasi_menit: computedDur,
            rute_area: rec.rute_area || rec.zona || '',
            fokus_grid: rec.fokus_grid || rec.subarea_name || '',
            radius_aktif: rec.radius_aktif || '',
            cuaca: rec.cuaca || '',
            suhu: rec.suhu || '',
            situasi_operasional: rec.situasi_operasional || '',
            wor_zones: resolveCanonicalWorZones(rec),
            kondisi_vegetasi: rec.kondisi_vegetasi || '',
            kondisi_drainase: rec.kondisi_drainase || '',
            potensi_attractant: rec.potensi_attractant || '',
            habitat_management: rec.habitat_management || '',
            area_perhatian_khusus: rec.area_perhatian_khusus || '',
            non_lethal: rec.non_lethal || {},
            selective_lethal: rec.selective_lethal || (hasPel ? { status: 'dilakukan' } : { status: '' }),
            kesimpulan_shift: rec.kesimpulan_shift || '',
            rencana_mitigasi: rec.rencana_mitigasi || rec.tindak_lanjut || '',
          }
        : {}),
      has_pelumpuhan: hasPel,
      pelumpuhan_id: rec.pelumpuhan_id || linkedPel?.id,
      pelumpuhan_data: rec.pelumpuhan_data || (linkedPel
        ? {
            jenis_satwa: cleanSpeciesName(linkedPel.jenis_satwa) || 'KUNTUL',
            jumlah: linkedPel.jumlah || 1,
            metode: linkedPel.metode || 'Senapan Angin Berperedam 4.5mm',
            status_akhir: linkedPel.status_akhir || 'Dimusnahkan / Dikubur',
            item_satwa: linkedPel.item_satwa && linkedPel.item_satwa.length > 0
              ? linkedPel.item_satwa
              : [
                  {
                    jenis_satwa: cleanSpeciesName(linkedPel.jenis_satwa) || 'KUNTUL',
                    jumlah: linkedPel.jumlah || 1,
                    metode: linkedPel.metode || 'Senapan Angin Berperedam 4.5mm',
                    status_akhir: linkedPel.status_akhir || 'Dimusnahkan / Dikubur',
                  },
                ],
          }
        : {
            jenis_satwa: 'KUNTUL',
            jumlah: 2,
            metode: 'Senapan Angin Berperedam 4.5mm',
            status_akhir: 'Dimusnahkan / Dikubur',
            item_satwa: [
              {
                jenis_satwa: 'KUNTUL',
                jumlah: 2,
                metode: 'Senapan Angin Berperedam 4.5mm',
                status_akhir: 'Dimusnahkan / Dikubur',
              },
            ],
          }),
      pleton: rec.pleton || currentUserProfile?.pleton || 'Pleton Alpha',
      shift: normalizeShift(rec.shift),
      jenis_patroli: rec.jenis_patroli || 'Patroli Awal',
      jumlah: rec.jumlah !== undefined ? rec.jumlah : getPelumpuhanCount(rec),
      item_satwa: itemSatwa,
      kategori:
        rec.kategori ||
        (rec.dokumentasi?.toLowerCase().includes('sarang')
          ? 'sarang_satwa'
          : rec.dokumentasi?.toLowerCase().includes('rumput')
          ? 'vegetasi_tinggi'
          : 'genangan_air'),
      kondisi: rec.kondisi || 'Aktif / Perlu Tindakan',
    });
    setIsFormOpen(true);
  };

  const [recordToDelete, setRecordToDelete] = useState<any | null>(null);

  const handleDelete = (id: string) => {
    const target = records.find((r) => r.id === id) || { id };
    setRecordToDelete(target);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;

    // Recalculate Risk String if applicable
    const copy = { ...editingRecord };
    if (moduleKey === 'harian') {
      const startTime = (copy.waktu_mulai || copy.waktu || '').trim();
      const endTime = (copy.waktu_selesai || '').trim();
      if (startTime) copy.waktu = startTime;
      const computedDur = computePatrolDurationMinutes(startTime, endTime);
      if (computedDur !== null) {
        copy.durasi_menit = computedDur;
      }

      const canonicalZones = resolveCanonicalWorZones(copy.wor_zones);
      copy.wor_zones = canonicalZones;
      const worMetrics = computeUnifiedWorMetrics(canonicalZones);

      if (worMetrics.recapSpecies.length > 0) {
        const popMap: Record<string, number> = {};
        worMetrics.recapSpecies.forEach((sp) => {
          popMap[sp.spesies] = sp.totalEkor;
        });
        copy.populasi_data = popMap;
      } else if (copy.temuan && copy.temuan.trim()) {
        const extracted = extractSpeciesCountsFromNarrative(copy.temuan, copy.populasi_data);
        if (Object.keys(extracted).length > 0) {
          copy.populasi_data = extracted;
        }
      }

      if (!copy.zona?.trim() && copy.rute_area?.trim()) {
        copy.zona = copy.rute_area.trim();
      }
      if (!copy.rute_area?.trim() && copy.zona?.trim()) {
        copy.rute_area = copy.zona.trim();
      }
      if (!copy.fokus_grid?.trim() && copy.subarea_name?.trim()) {
        copy.fokus_grid = copy.subarea_name.trim();
      }

      if (!copy.temuan?.trim()) {
        if (worMetrics.zonesWithFindings.length > 0) {
          copy.temuan = worMetrics.zonesWithFindings
            .map(
              (z) =>
                `${z.zoneCode}: ${z.findings
                  .map((f) => `${f.spesies} (${f.jumlah} ekor)`)
                  .join(', ')}`
            )
            .join('; ');
        } else if (worMetrics.observedZoneCount > 0) {
          copy.temuan = 'Nihil temuan satwa pada zona yang diamati';
        }
      }

      if (!copy.tindak_lanjut?.trim() && copy.rencana_mitigasi?.trim()) {
        copy.tindak_lanjut = copy.rencana_mitigasi.trim();
      }
      if (!copy.rencana_mitigasi?.trim() && copy.tindak_lanjut?.trim()) {
        copy.rencana_mitigasi = copy.tindak_lanjut.trim();
      }

      if (copy.has_pelumpuhan) {
        copy.selective_lethal = { ...(copy.selective_lethal || {}), status: 'dilakukan' };
      } else if (copy.selective_lethal?.status === 'dilakukan') {
        copy.selective_lethal = { ...(copy.selective_lethal || {}), status: '' };
      }
    }
    if (moduleKey === 'pelumpuhan') {
      const rawItems = copy.item_satwa && copy.item_satwa.length > 0
        ? copy.item_satwa
        : [{ jenis_satwa: copy.jenis_satwa || 'BIAWAK', jumlah: copy.jumlah || 1 }];

      const cleanedItems = rawItems
        .filter((it: any) => it && it.jenis_satwa && it.jenis_satwa.trim())
        .map((it: any) => ({
          ...it,
          jenis_satwa: it.jenis_satwa.trim().toUpperCase(),
          jumlah: Math.max(1, parseInt(it.jumlah, 10) || 1),
          metode: (it.metode || 'Snare Pole / Jaring Rescue').trim(),
        }));

      if (cleanedItems.length === 0) {
        cleanedItems.push({
          jenis_satwa: 'BIAWAK',
          jumlah: 1,
          metode: 'Snare Pole / Jaring Rescue',
        });
      }

      copy.item_satwa = cleanedItems;
      copy.jumlah = cleanedItems.reduce((acc: number, it: any) => acc + it.jumlah, 0);
      copy.jenis_satwa = cleanedItems
        .map((it: any) => `${it.jenis_satwa} (${it.jumlah} ekor)`)
        .join(', ');
      if (!copy.shift) copy.shift = 'Dinas Pagi';
      if (!copy.jenis_patroli) copy.jenis_patroli = 'Patroli Awal';
    }
    if (copy.risiko_awal_p && copy.risiko_awal_s) {
      const score = calculateRiskScore(copy.risiko_awal_p, copy.risiko_awal_s);
      copy.risiko_awal = `${score} - ${getRiskLevelInfo(score).label}`;
    }
    if (copy.risiko_akhir_p && copy.risiko_akhir_s) {
      const score = calculateRiskScore(copy.risiko_akhir_p, copy.risiko_akhir_s);
      copy.risiko_akhir = `${score} - ${getRiskLevelInfo(score).label}`;
    }

    if (moduleKey === 'pelumpuhan') {
      const isMetodeComplete = copy.metode && copy.metode !== 'Perlu dilengkapi';
      const isStatusAkhirComplete = copy.status_akhir && copy.status_akhir !== 'Perlu dilengkapi';
      if (isMetodeComplete && isStatusAkhirComplete) {
        copy.perlu_dilengkapi = false;
      }
    }

    if (!copy.nomor || typeof copy.nomor !== 'string' || copy.nomor.trim().length === 0) {
      copy.nomor = generateAutoNumber(
        getActivityPrefix(moduleKey),
        records,
        copy.tanggal || new Date().toISOString().slice(0, 10)
      );
    }

    if (!copy.id) {
      copy.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }

    // Otomatis catat kawasan KKOP + versi KKOP saat laporan berkoordinat disimpan
    if (
      (moduleKey === 'habitat' || moduleKey === 'occurrence' || moduleKey === 'strike') &&
      typeof copy.latitude === 'number' &&
      typeof copy.longitude === 'number' &&
      !Number.isNaN(copy.latitude) &&
      !Number.isNaN(copy.longitude)
    ) {
      copy.kkop_info = buildReportKkopMetadata(
        copy.latitude,
        copy.longitude,
        kkopSurfaces,
        resolveActiveKkopVersion(kkopSurfaces)
      );
    }

    // Atribusi 6 Zona Operasional standar (GPS polygon > explicit zone_id > subarea > teks lokasi > UNASSIGNED)
    const zoneAttr = resolveRecordPrimaryZone(copy, operationalZonePolygons);
    copy.zone_id = zoneAttr.zone_id;
    copy.zone_name = zoneAttr.zone_name;
    if (zoneAttr.subarea_id) copy.subarea_id = zoneAttr.subarea_id;
    if (zoneAttr.subarea_name) copy.subarea_name = zoneAttr.subarea_name;
    copy.operational_category = zoneAttr.operational_category;

    if (moduleKey === 'harian' && onSaveIntegratedHarianPelumpuhan) {
      if (copy.has_pelumpuhan && copy.pelumpuhan_data) {
        const items: ItemSatwaPelumpuhan[] =
          copy.pelumpuhan_data.item_satwa && copy.pelumpuhan_data.item_satwa.length > 0
            ? copy.pelumpuhan_data.item_satwa
            : [
                {
                  jenis_satwa: cleanSpeciesName(copy.pelumpuhan_data.jenis_satwa) || 'KUNTUL',
                  jumlah: Number(copy.pelumpuhan_data.jumlah) || 1,
                  metode: copy.pelumpuhan_data.metode || 'Senapan Angin Berperedam 4.5mm',
                  status_akhir: copy.pelumpuhan_data.status_akhir || 'Dimusnahkan / Dikubur',
                },
              ];
        const tot = items.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0);
        const specSummary = items.map((it) => `${it.jenis_satwa} (${it.jumlah} ekor)`).join(', ');
        copy.pelumpuhan_data = {
          ...copy.pelumpuhan_data,
          item_satwa: items,
          jumlah: tot,
          jenis_satwa: specSummary,
        };
      }
      onSaveIntegratedHarianPelumpuhan(copy, copy.has_pelumpuhan ? copy.pelumpuhan_data : null);
    } else {
      onSaveRecord(copy);
    }
    setIsFormOpen(false);
    setEditingRecord(null);
  };

  const handleExportExcel = () => {
    switch (moduleKey) {
      case 'harian':
        exportHarianToExcel(records, activeMonth);
        break;
      case 'pelumpuhan':
        exportPelumpuhanToExcel(records, activeMonth);
        break;
      case 'strike':
        exportStrikeToExcel(records, activeMonth);
        break;
      case 'occurrence':
        exportOccurrenceToExcel(records, activeMonth);
        break;
      case 'habitat':
        exportHabitatToExcel(records, activeMonth);
        break;
    }
  };

  const handleExportPdf = () => {
    switch (moduleKey) {
      case 'harian':
        exportHarianToPdf(records, activeMonth, {
          officers,
          currentUserProfile,
        });
        break;
      case 'pelumpuhan':
        exportPelumpuhanToPdf(records, activeMonth);
        break;
      case 'strike':
        exportStrikeToPdf(records, activeMonth);
        break;
      case 'occurrence':
        exportOccurrenceToPdf(records, activeMonth);
        break;
      case 'habitat':
        exportHabitatToPdf(records, activeMonth);
        break;
    }
  };

  return (
    <div className="space-y-4 pb-12">
      {/* Title & Toolbar */}
      <div className="bg-white rounded-xl p-4 sm:p-5 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span
              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${
                moduleKey === 'strike'
                  ? 'bg-[#FFF0EE] text-[#B92B1C] border-[#F26657]/50'
                  : moduleKey === 'harian'
                  ? 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]'
                  : 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/50'
              }`}
            >
              {moduleKey === 'strike'
                ? 'WSR — STRIKE REPORT'
                : moduleKey === 'harian'
                ? 'WOR — PATROLI HARIAN'
                : 'WHR — HAZARD REPORT'}
            </span>
            <span className="text-[11px] font-semibold text-[#64748B]">
              {moduleKey === 'strike'
                ? 'Insiden Strike Langsung'
                : moduleKey === 'harian'
                ? 'Observasi Patroli Harian Sisi Udara'
                : 'Identifikasi Bahaya & Mitigasi Risiko'}
            </span>
          </div>
          <h2 className="text-lg font-bold text-[#263238]">{title}</h2>
          <p className="text-xs text-[#64748B]">{subTitle}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            className="bg-[#F2F7E8] hover:bg-[#A2C02F]/30 text-[#4A5D0E] border border-[#A2C02F]/60 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
            title="Export Data ke Spreadsheet Excel (.xlsx)"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#4A5D0E]" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="bg-[#FFF0EE] hover:bg-[#F26657]/20 text-[#B92B1C] border border-[#F26657]/50 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
            title="Cetak &amp; Simpan Dokumen Resmi PDF Berkop Surat &amp; Tanda Tangan"
          >
            <Printer className="w-4 h-4 text-[#B92B1C]" />
            <span>Export PDF</span>
          </button>

          {moduleKey === 'habitat' && (
            <button
              type="button"
              onClick={() => setShowHabitatMap(!showHabitatMap)}
              className="bg-[#E8F7F7] hover:bg-[#79CDD0]/30 text-[#0E6B6E] font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer border border-[#79CDD0]"
              title="Tampilkan atau sembunyikan peta interaktif sebaran habitat"
            >
              <MapPin className="w-4 h-4 text-[#0E6B6E]" />
              <span>{showHabitatMap ? 'Tutup Peta Interaktif' : 'Buka Peta Interaktif'}</span>
            </button>
          )}

          {moduleKey === 'pelumpuhan' && onSyncPelumpuhanFromHarian && (
            <button
              type="button"
              onClick={onSyncPelumpuhanFromHarian}
              className="bg-[#F2F7E8] hover:bg-[#A2C02F]/30 text-[#4A5D0E] font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer border border-[#A2C02F]/60"
              title="Sinkronkan seluruh data pelumpuhan satwa dari Laporan Kegiatan Harian (Dinas Pagi & Dinas Malam) secara real-time"
            >
              <RefreshCw className="w-4 h-4 text-[#4A5D0E]" />
              <span>Sinkronkan dari Laporan Harian</span>
            </button>
          )}

          <button
            onClick={handleOpenAdd}
            className={`font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer ${
              moduleKey === 'strike'
                ? 'bg-[#F26657] hover:bg-[#df5344] text-white'
                : 'bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238]'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>
              {moduleKey === 'strike'
                ? '+ Lapor Strike Langsung (WSR)'
                : moduleKey === 'harian'
                ? '+ Tambah Patroli Harian (WOR)'
                : 'Tambah Data Baru'}
            </span>
          </button>
        </div>
      </div>

      {/* Pillar Classification & Operational Principle Banner */}
      {(() => {
        const pillar = getReportPillarForModule(moduleKey);
        const isStrike = moduleKey === 'strike';
        const isWor = moduleKey === 'harian';
        return (
          <div
            id={`principle-banner-${moduleKey}`}
            className={`rounded-xl p-3.5 border ${
              isStrike
                ? 'bg-[#FFF0EE] border-[#F26657]/40 text-[#263238]'
                : isWor
                ? 'bg-[#E8F7F7] border-[#79CDD0]/60 text-[#263238]'
                : 'bg-[#FFF4E5] border-[#FCB040]/50 text-[#263238]'
            } flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs`}
          >
            <div className="flex items-start gap-2.5">
              <span
                className={`px-2 py-0.5 rounded font-black text-[11px] tracking-wider uppercase flex-shrink-0 ${
                  isStrike
                    ? 'bg-[#F26657] text-white'
                    : isWor
                    ? 'bg-[#0E6B6E] text-white'
                    : 'bg-[#FCB040] text-[#263238] font-bold'
                }`}
              >
                {pillar.code}
              </span>
              <div>
                <div className="font-bold flex items-center gap-1.5 flex-wrap">
                  <span className="text-[#263238]">{pillar.name}</span>
                  <span className="text-[#64748B]">•</span>
                  <span className="font-normal text-[#64748B]">{pillar.subtitle}</span>
                </div>
                <div className="text-[11.5px] text-[#263238] mt-1 leading-relaxed">
                  <strong className="text-[#263238]">Prinsip Utama:</strong>{' '}
                  {isStrike ? (
                    <span>
                      Strike dapat dilaporkan <strong>secara langsung tanpa menunggu laporan lainnya</strong> (seperti WOR observasi atau WHR hazard). Pencatatan bukti bangkai/DNA, kerusakan pesawat, dan status verifikasi ICAO IBIS bersifat mandiri dan cepat.
                    </span>
                  ) : isWor ? (
                    <span>
                      <strong>Patroli Harian adalah WOR (Wildlife Observation Report).</strong> Observasi satwa per zona <strong>tidak otomatis menjadi hazard</strong>; data temuan spesies menjadi dasar Sensus Satwa (Populasi Harian &amp; Bulanan berdasarkan <em>peak count</em>).
                    </span>
                  ) : (
                    <span>
                      Hazard <strong>tidak harus berakhir menjadi strike</strong>. Identifikasi potensi bahaya dan evaluasi matriks risiko 5x5 bertujuan memutus rantai risiko sebelum terjadi insiden keselamatan.
                    </span>
                  )}
                </div>
              </div>
            </div>
            {isStrike ? (
              <span className="px-2.5 py-1 rounded-lg bg-white text-[#B92B1C] font-bold text-[11px] whitespace-nowrap self-start sm:self-auto border border-[#F26657]/40">
                ⚡ Laporan Langsung &amp; Terpisah
              </span>
            ) : isWor ? (
              <span className="px-2.5 py-1 rounded-lg bg-white text-[#0E6B6E] font-bold text-[11px] whitespace-nowrap self-start sm:self-auto border border-[#79CDD0]">
                📋 Patroli Harian WOR
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-lg bg-white text-[#9A5B00] font-bold text-[11px] whitespace-nowrap self-start sm:self-auto border border-[#FCB040]/50">
                🛡️ Mitigasi Preventif Aktif
              </span>
            )}
          </div>
        );
      })()}

      {/* Interactive Map Component for Monitoring Habitat */}
      {moduleKey === 'habitat' && showHabitatMap && (
        <HabitatInteractiveMap
          records={records}
          activeMonth={activeMonth}
          officers={officers || DEFAULT_OFFICERS}
          isAdmin={isAdmin}
          onSaveRecord={onSaveRecord}
          onDeleteRecord={onDeleteRecord}
          onOpenEditRecord={handleOpenEdit}
          kkopSurfaces={kkopSurfaces}
          kkopConfigs={kkopConfigs}
          isKkopOfflineCache={isKkopOfflineCache}
          kkopCachedAt={kkopCachedAt}
          onLazyLoadKkop={onLazyLoadKkop}
          onOpenKkopAdmin={onOpenKkopAdmin}
          operationalZonePolygons={operationalZonePolygons}
          onOpenZoneAdmin={onOpenZoneAdmin}
          selectedKawasanFilter={selectedKkopKawasan}
        />
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-xl p-3 border border-[#E5E7EB] shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 flex-wrap flex-1 min-w-[280px]">
          {/* Show entries dropdown */}
          <div className="flex items-center gap-1.5 text-[#64748B] font-medium whitespace-nowrap">
            <span>Show</span>
            <select
              id={`${moduleKey}-show-entries`}
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-white border border-[#E5E7EB] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0] focus:border-[#79CDD0] cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <span>entries</span>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#64748B] absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Cari kata kunci, tanggal, zona, satwa, petugas..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-8 pr-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs text-[#263238] focus:outline-none focus:border-[#79CDD0]"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <select
              value={selectedZoneFilter}
              onChange={(e) => {
                setSelectedZoneFilter(e.target.value as 'ALL' | OperationalZoneId);
                setCurrentPage(1);
              }}
              className="bg-white border border-[#E5E7EB] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#263238] focus:outline-none focus:border-[#79CDD0] cursor-pointer"
              title="Filter laporan berdasarkan 6 Zona Operasional CGK (Area Operasional, bukan tingkat risiko)"
            >
              <option value="ALL">Semua Zona (1–6)</option>
              {OPERATIONAL_ZONES_CATALOG.map((z) => (
                <option key={z.zone_id} value={z.zone_id}>
                  {z.shortName}
                </option>
              ))}
              <option value="UNASSIGNED">Unassigned Zone</option>
            </select>
          </div>

          {(moduleKey === 'habitat' || moduleKey === 'occurrence' || moduleKey === 'strike') && (
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-[#0E6B6E]" />
              <select
                value={selectedKkopKawasan}
                onChange={(e) => {
                  setSelectedKkopKawasan(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-white border border-[#E5E7EB] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#263238] focus:outline-none focus:border-[#79CDD0]"
                title="Filter laporan berdasarkan Kawasan KKOP CGK"
              >
                <option value="all">Semua Kawasan KKOP</option>
                {kkopConfigs.map((cfg) => (
                  <option key={cfg.id} value={cfg.nama}>
                    {cfg.nama}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <label className="flex items-center gap-1.5 text-[#263238] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={filterMonthOnly}
              onChange={(e) => {
                setFilterMonthOnly(e.target.checked);
                setCurrentPage(1);
              }}
              className="rounded text-[#0E6B6E] focus:ring-[#79CDD0] cursor-pointer"
            />
            <span>
              Hanya bulan aktif (<b>{formatMonthYear(activeMonth)}</b>)
            </span>
          </label>

          {filterMonthOnly && totalInOtherMonths > 0 && (
            <button
              type="button"
              onClick={() => {
                setFilterMonthOnly(false);
                setCurrentPage(1);
              }}
              className="text-[11px] font-semibold text-[#4A5D0E] bg-[#F2F7E8] hover:bg-[#A2C02F]/30 border border-[#A2C02F]/50 px-2.5 py-0.5 rounded-full transition inline-flex items-center gap-1 cursor-pointer"
              title="Klik untuk melihat data dari semua bulan"
            >
              <span>+ {totalInOtherMonths} data di bulan lain</span>
              <span className="underline font-bold">Lihat Semua</span>
            </button>
          )}

          <span className="text-[#E5E7EB]">|</span>
          <button
            type="button"
            onClick={() => {
              setSortOrder((prev) => (prev === 'oldest_first' ? 'newest_first' : 'oldest_first'));
              setCurrentPage(1);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer bg-white text-[#263238] hover:bg-[#E8F7F7] hover:border-[#79CDD0] border-[#E5E7EB]"
            title="Klik untuk mengubah arah urutan data dokumen (Terlama ke Terbaru vs Terbaru ke Terlama)"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#0E6B6E]" />
            <span className="text-[#64748B] font-medium">Urutan Dokumen:</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                sortOrder === 'oldest_first'
                  ? 'bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50'
                  : 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/60'
              }`}
            >
              {sortOrder === 'oldest_first' ? '⏳ Terlama → Terbaru dibuat' : '⚡ Terbaru → Terlama dibuat'}
            </span>
          </button>

          <span className="text-[#E5E7EB]">|</span>
          <span className="text-[#64748B]">
            Total Data: <b className="text-[#263238]">{filteredRecords.length}</b>
          </span>
        </div>
      </div>

      {/* PELUMPUHAN ACCUMULATION BANNER */}
      {moduleKey === 'pelumpuhan' && pelumpuhanSummary && (
        <div className="bg-[#FFF4E5] border border-[#FCB040]/60 rounded-xl p-4 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FCB040] text-[#263238] flex items-center justify-center font-black shadow-xs">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#9A5B00]">
                  Akumulasi Total Satwa Liar Dilumpuhkan ({formatMonthYear(activeMonth)})
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-black text-[#263238]">
                    {pelumpuhanSummary.totalEkor}
                  </span>
                  <span className="text-sm font-bold text-[#9A5B00]">Ekor Satwa</span>
                  <span className="text-[#64748B]">•</span>
                  <span className="text-xs text-[#64748B] font-medium">
                    dari <b className="text-[#263238]">{pelumpuhanSummary.totalKegiatan}</b> Kegiatan Pelumpuhan / Relokasi
                  </span>
                </div>
              </div>
            </div>

            <div className="text-xs bg-white px-3 py-1.5 rounded-lg border border-[#FCB040]/50 text-[#263238] font-semibold">
              Ragam Spesies: <b className="text-[#9A5B00]">{pelumpuhanSummary.speciesBreakdown.length}</b> Jenis Satwa
            </div>
          </div>

          {/* Species breakdown & interactive toggles */}
          <div className="pt-2 border-t border-[#FCB040]/40 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-bold text-[#9A5B00] flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#9A5B00]" />
                <span>Toggle Filter Jenis Satwa Liar &amp; Jumlah Pelumpuhan:</span>
              </span>
              {selectedSpeciesToggle && (
                <button
                  type="button"
                  onClick={() => setSelectedSpeciesToggle(null)}
                  className="text-[11px] text-[#B92B1C] font-bold underline flex items-center gap-1 transition cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Reset Filter (Tampilkan Semua)</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Toggle Semua Satwa */}
              <button
                type="button"
                onClick={() => setSelectedSpeciesToggle(null)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                  selectedSpeciesToggle === null
                    ? 'bg-[#79CDD0] text-[#263238] border-[#5bb8bc] ring-2 ring-[#79CDD0]/40'
                    : 'bg-white text-[#263238] hover:bg-[#E8F7F7] border-[#E5E7EB]'
                }`}
              >
                <span>Semua Satwa</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[11px] font-black ${
                    selectedSpeciesToggle === null
                      ? 'bg-white text-[#0E6B6E]'
                      : 'bg-[#F5F7F9] text-[#263238]'
                  }`}
                >
                  {pelumpuhanSummary.totalEkor} Ekor
                </span>
                <span className="text-[10px] opacity-80">
                  ({pelumpuhanSummary.totalKegiatan} Tindakan)
                </span>
              </button>

              {/* Toggles for each species */}
              {pelumpuhanSummary.speciesBreakdown.length === 0 ? (
                <span className="text-[11px] text-[#64748B] italic">
                  Belum ada data satwa dilumpuhkan
                </span>
              ) : (
                pelumpuhanSummary.speciesBreakdown.map((item) => {
                  const isSelected =
                    selectedSpeciesToggle?.toLowerCase() === item.species.toLowerCase();
                  return (
                    <button
                      key={item.species}
                      type="button"
                      onClick={() =>
                        setSelectedSpeciesToggle(isSelected ? null : item.species)
                      }
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                        isSelected
                          ? 'bg-[#FCB040] text-[#263238] border-[#e89f2e] ring-2 ring-[#FCB040]/40'
                          : 'bg-white text-[#263238] hover:bg-[#FFF4E5] border-[#FCB040]/50'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isSelected ? 'bg-[#263238] animate-pulse' : 'bg-[#FCB040]'
                          }`}
                        />
                        <span>{item.species}</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-black ${
                          isSelected
                            ? 'bg-white text-[#9A5B00]'
                            : 'bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/40'
                        }`}
                      >
                        {item.ekor} Ekor
                      </span>
                      <span
                        className={`text-[10px] ${
                          isSelected ? 'text-[#263238] font-semibold' : 'text-[#64748B]'
                        }`}
                      >
                        ({item.kegiatan} keg.)
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Table */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#E8F7F7] text-[#263238] font-semibold whitespace-nowrap border-b border-[#E5E7EB]">
                <th className="p-3 border-r border-[#E5E7EB] text-center w-12">No</th>
                <th
                  onClick={() => {
                    setSortOrder((prev) => (prev === 'oldest_first' ? 'newest_first' : 'oldest_first'));
                    setCurrentPage(1);
                  }}
                  className="p-3 border-r border-[#E5E7EB] whitespace-nowrap text-left cursor-pointer hover:bg-[#d7f1f1] select-none group transition"
                  title="Klik untuk mengubah urutan dokumen (Terlama ke Terbaru vs Terbaru ke Terlama)"
                >
                  <div className="flex items-center gap-1.5">
                    <span>No. Laporan / Dokumen</span>
                    {sortOrder === 'oldest_first' ? (
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-[#9A5B00] bg-[#FFF4E5] px-1.5 py-0.5 rounded border border-[#FCB040]/60">
                        <ArrowUp className="w-2.5 h-2.5" />
                        <span>Terlama</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-[#0E6B6E] bg-white px-1.5 py-0.5 rounded border border-[#79CDD0]">
                        <ArrowDown className="w-2.5 h-2.5" />
                        <span>Terbaru</span>
                      </span>
                    )}
                  </div>
                </th>
                <th
                  onClick={() => {
                    setSortOrder((prev) => (prev === 'oldest_first' ? 'newest_first' : 'oldest_first'));
                    setCurrentPage(1);
                  }}
                  className="p-3 border-r border-[#E5E7EB] whitespace-nowrap cursor-pointer hover:bg-[#d7f1f1] select-none group transition"
                  title="Klik untuk mengubah urutan kronologis tanggal (Terlama ↔ Terbaru)"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Tanggal &amp; Waktu</span>
                    <ArrowUpDown className="w-3 h-3 text-[#64748B] group-hover:text-[#0E6B6E] transition" />
                  </div>
                </th>

                {moduleKey === 'harian' && (
                  <>
                    <th className="p-3 border-r border-[#E5E7EB]">Shift &amp; Patroli</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Zona</th>
                    <th className="p-3 border-r border-[#E5E7EB] min-w-[220px]">Temuan</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Risiko Awal</th>
                    <th className="p-3 border-r border-[#E5E7EB] min-w-[200px]">Tindak Lanjut</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Risiko Akhir</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Kriteria</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Status</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Pleton &amp; PIC</th>
                  </>
                )}

                {moduleKey === 'pelumpuhan' && (
                  <>
                    <th className="p-3 border-r border-[#E5E7EB]">Shift &amp; Patroli</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Lokasi</th>
                    <th className="p-3 border-r border-[#E5E7EB] min-w-[260px]">Ragam Satwa Liar Dilumpuhkan</th>
                    <th className="p-3 border-r border-[#E5E7EB] text-center bg-[#d7f1f1]">Total Ekor</th>
                    <th className="p-3 border-r border-[#E5E7EB] min-w-[170px]">Metode Pelumpuhan</th>
                    <th className="p-3 border-r border-[#E5E7EB] min-w-[170px]">Status Akhir</th>
                    <th className="p-3 border-r border-[#E5E7EB] min-w-[120px] text-center">Kelengkapan</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Risiko Awal</th>
                    <th className="p-3 border-r border-[#E5E7EB] min-w-[200px]">Tindak Lanjut &amp; Evakuasi</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Risiko Akhir</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Status</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Pleton &amp; Petugas</th>
                  </>
                )}

                {moduleKey === 'strike' && (
                  <>
                    <th className="p-3 border-r border-[#E5E7EB]">Pesawat &amp; Maskapai</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Runway &amp; Fase</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Jenis Satwa</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Kerusakan</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Sampel DNA</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Personel</th>
                  </>
                )}

                {moduleKey === 'occurrence' && (
                  <>
                    <th className="p-3 border-r border-[#E5E7EB]">Sumber Info</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Jenis &amp; Jumlah Satwa</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Lokasi Hazard</th>
                    <th className="p-3 border-r border-[#E5E7EB] min-w-[200px]">Tindakan</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Hasil</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Personel</th>
                  </>
                )}

                {moduleKey === 'habitat' && (
                  <>
                    <th className="p-3 border-r border-[#E5E7EB]">Kategori &amp; Status</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Lokasi &amp; Koordinat GPS</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Luas / Jumlah</th>
                    <th className="p-3 border-r border-[#E5E7EB] min-w-[220px]">Dokumentasi &amp; Penanganan</th>
                    <th className="p-3 border-r border-[#E5E7EB]">Personel</th>
                  </>
                )}

                <th className="p-3 border-r border-[#E5E7EB] text-center">Lampiran</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={16} className="p-8 text-center text-[#64748B] bg-[#F5F7F9]">
                    <div className="max-w-md mx-auto py-3 space-y-3">
                      <p className="font-bold text-[#263238] text-sm">
                        Tidak ada data pada periode bulan {formatMonthYear(activeMonth)}
                      </p>
                      {totalInOtherMonths > 0 ? (
                        <div className="bg-[#FFF4E5] border border-[#FCB040]/50 rounded-xl p-3.5 space-y-2.5 text-left">
                          <p className="text-xs text-[#9A5B00] leading-relaxed">
                            💡 <b>Data Anda tidak terhapus:</b> Ditemukan <b>{totalInOtherMonths} data laporan</b> yang tersimpan di periode bulan lain.
                          </p>
                          <button
                            type="button"
                            onClick={() => setFilterMonthOnly(false)}
                            className="w-full py-2 bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] rounded-xl text-xs font-bold shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <span>🔓</span> Tampilkan Semua Data Laporan ({records.length} Total Data)
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-[#64748B]">
                          Gunakan tombol "Tambah Data" di pojok kanan atas atau fitur "Input Data Otomatis" untuk memasukkan laporan baru.
                        </p>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((r, idx) => {
                  const recordGlobalIdx = (validPage - 1) * pageSize + idx;
                  const key = r.id || `${r.tanggal}-${r.waktu}-${recordGlobalIdx}`;
                  const docNumber =
                    (r.id ? chronologicalDocNumbers.get(r.id) : null) ||
                    chronologicalDocNumbers.get(key) ||
                    getActivityDocSequentialNumber(moduleKey, r, recordGlobalIdx);
                  return (
                    <tr key={r.id || idx} className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40 transition">
                      <td className="p-3 text-[#64748B] font-medium text-center">{recordGlobalIdx + 1}</td>
                      <td className="p-3 whitespace-nowrap">
                        <span className="font-mono text-[11px] font-black text-[#263238] bg-[#F5F7F9] border border-[#E5E7EB] px-2 py-0.5 rounded">
                          {docNumber}
                        </span>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{r.tanggal}</div>
                        <div className="text-[10px] text-slate-400">{r.waktu || ''}</div>
                      </td>

                    {/* HARIAN ROW */}
                    {moduleKey === 'harian' && (
                      <>
                        <td className="p-3 whitespace-nowrap">
                          {isMorningShift(r.shift) ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 bg-amber-100/80 px-2 py-0.5 rounded border border-amber-200">
                              <SunMedium className="w-3 h-3 text-amber-600" />
                              <span>{normalizeShift(r.shift)}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              <span>🌙 {normalizeShift(r.shift)}</span>
                            </span>
                          )}
                          <div className="mt-1">
                            {r.jenis_patroli === 'Patroli Awal' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-800 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">
                                <span>1️⃣ Patroli Awal</span>
                              </span>
                            ) : r.jenis_patroli === 'Patroli Akhir' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                                <span>2️⃣ Patroli Akhir</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-500 font-semibold">{r.jenis_patroli || '-'}</span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-slate-700 min-w-[170px] max-w-xs">
                          <ZoneBadgeList
                            zonaString={r.zona}
                            zoneId={r.zone_id}
                            subareaName={r.subarea_name}
                          />
                        </td>
                        <td className="p-3 text-slate-700 max-w-xs">{r.temuan}</td>
                        <td className="p-3 whitespace-nowrap">
                          <RiskBadge text={r.risiko_awal} />
                        </td>
                        <td className="p-3 text-slate-700 max-w-xs">
                          <div>{r.tindak_lanjut}</div>
                          {(r.has_pelumpuhan || r.pelumpuhan_id || r.pelumpuhan_data) && (
                            <div className="mt-1.5">
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-black text-amber-950 bg-gradient-to-r from-amber-100 to-orange-100 border border-amber-300 px-2 py-0.5 rounded-full shadow-2xs"
                                title={`Metode: ${r.pelumpuhan_data?.metode || 'Senapan Angin'} • Status: ${r.pelumpuhan_data?.status_akhir || 'Dimusnahkan'}`}
                              >
                                <Target className="w-3 h-3 text-amber-700" />
                                <span>Pelumpuhan: {r.pelumpuhan_data?.jumlah || 1} Ekor ({r.pelumpuhan_data?.jenis_satwa || 'Satwa'})</span>
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <RiskBadge text={r.risiko_akhir} />
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              r.kriteria === 'Safe'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {r.kriteria}
                          </span>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              r.status === 'Closed'
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="p-3 text-slate-700 min-w-[150px]">
                          {r.pleton && (
                            <div className="mb-1">
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                                <Users className="w-3 h-3 text-slate-500" />
                                <span>{r.pleton}</span>
                              </span>
                            </div>
                          )}
                          <div className="font-semibold text-slate-900 text-xs">{r.pic || '-'}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {r.created_by_nama ? `Pembuat: ${r.created_by_nama}` : 'Pembuat: tidak tercatat'}
                          </div>
                        </td>
                      </>
                    )}

                    {/* PELUMPUHAN ROW */}
                    {moduleKey === 'pelumpuhan' && (
                      <>
                        <td className="p-3 whitespace-nowrap">
                          <div className="font-bold text-slate-800">{normalizeShift(r.shift)}</div>
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                              r.jenis_patroli === 'Patroli Akhir'
                                ? 'bg-purple-50 text-purple-700 border-purple-200'
                                : 'bg-sky-50 text-sky-700 border-sky-200'
                            }`}
                          >
                            {r.jenis_patroli || 'Patroli Awal'}
                          </span>
                          {r.linked_harian_id && (
                            <div className="mt-1">
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-sky-800 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded shadow-2xs" title={`Terhubung Laporan Harian: ${r.linked_harian_id}`}>
                                <span>📋 Patroli Harian</span>
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-slate-700">
                          <div>{r.lokasi}</div>
                          <ZoneBadgeList
                            zonaString={r.lokasi}
                            zoneId={r.zone_id}
                            subareaName={r.subarea_name}
                            maxDisplay={2}
                            className="mt-1"
                          />
                        </td>
                        <td className="p-3">
                          {r.item_satwa && r.item_satwa.length > 0 ? (
                            <div className="flex flex-col gap-1.5 py-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {r.item_satwa.map((it: any, itIdx: number) => (
                                  <span
                                    key={itIdx}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-950 border border-amber-300 shadow-2xs"
                                    title={it.metode ? `Metode: ${it.metode}` : undefined}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                    <span>{it.jenis_satwa}</span>
                                    <span className="bg-amber-500 text-slate-950 px-1.5 py-0.2 rounded font-black text-[10px]">
                                      {it.jumlah} ekor
                                    </span>
                                  </span>
                                ))}
                              </div>
                              {r.item_satwa.length > 1 && (
                                <span className="text-[10px] text-amber-800 font-medium">
                                  Ragam {r.item_satwa.length} spesies satwa dalam patroli ini
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-900 border border-slate-200">
                              {cleanSpeciesName(r.jenis_satwa)}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs">
                            {getPelumpuhanCount(r)} Ekor
                          </span>
                        </td>
                        <td className="p-3 text-slate-800 text-xs min-w-[150px]">
                          {r.metode && r.metode !== 'Perlu dilengkapi' ? (
                            <span className="font-semibold text-slate-800">{r.metode}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[11px] border border-amber-300">
                              <AlertTriangle className="w-3 h-3 text-amber-700 flex-shrink-0" />
                              <span>Perlu dilengkapi</span>
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-slate-800 text-xs min-w-[150px]">
                          {r.status_akhir && r.status_akhir !== 'Perlu dilengkapi' ? (
                            <span className="font-semibold text-slate-800">{r.status_akhir}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[11px] border border-amber-300">
                              <AlertTriangle className="w-3 h-3 text-amber-700 flex-shrink-0" />
                              <span>Perlu dilengkapi</span>
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center whitespace-nowrap">
                          {(!r.perlu_dilengkapi && r.metode && r.metode !== 'Perlu dilengkapi' && r.status_akhir && r.status_akhir !== 'Perlu dilengkapi') ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] border border-emerald-300">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Lengkap</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(r)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[10px] border border-amber-400 cursor-pointer shadow-2xs transition"
                              title="Klik untuk melengkapi Metode dan Status Akhir Pelumpuhan"
                            >
                              <AlertTriangle className="w-3 h-3 text-amber-700" />
                              <span>⚠️ Perlu Lengkapi</span>
                            </button>
                          )}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <RiskBadge text={r.risiko_awal} />
                        </td>
                        <td className="p-3 text-slate-700 max-w-xs">{r.tindak_lanjut}</td>
                        <td className="p-3 whitespace-nowrap">
                          <RiskBadge text={r.risiko_akhir} />
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                            {r.status}
                          </span>
                        </td>
                        <td className="p-3 text-slate-700 min-w-[150px]">
                          {r.pleton && (
                            <div className="mb-1">
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                                <Users className="w-3 h-3 text-slate-500" />
                                <span>{r.pleton}</span>
                              </span>
                            </div>
                          )}
                          <div className="font-semibold text-slate-900 text-xs">{r.petugas || '-'}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {r.created_by_nama ? `Pembuat: ${r.created_by_nama}` : 'Pembuat: tidak tercatat'}
                          </div>
                        </td>
                      </>
                    )}

                    {/* STRIKE ROW */}
                    {moduleKey === 'strike' && (
                      <>
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{r.maskapai}</div>
                          <div className="text-[10px] text-slate-500">{r.aircraft_type} ({r.rute})</div>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-800">{r.runway}</div>
                          <div className="text-[10px] text-slate-500">{r.fase}</div>
                          <ZoneBadgeList
                            zonaString={r.runway}
                            zoneId={r.zone_id}
                            subareaName={r.subarea_name}
                            maxDisplay={1}
                            className="mt-1"
                          />
                          {r.kkop_info?.kawasan_paling_ketat && (
                            <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] font-bold text-[10px]">
                              KKOP: {r.kkop_info.kawasan_paling_ketat}
                            </div>
                          )}
                        </td>
                        <td className="p-3 font-semibold text-slate-800">{r.jenis_satwa}</td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              r.kerusakan === 'Yes'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {r.kerusakan === 'Yes' ? 'Ada Kerusakan' : 'Nihil Kerusakan'}
                          </span>
                        </td>
                        <td className="p-3 text-slate-600">
                          {r.jenis_sampel} ({r.jumlah_sampel})
                        </td>
                        <td className="p-3 text-slate-700 whitespace-nowrap">
                          <div>{r.personel || '-'}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {r.created_by_nama ? `Pembuat: ${r.created_by_nama}` : 'Pembuat: tidak tercatat'}
                          </div>
                        </td>
                      </>
                    )}

                    {/* OCCURRENCE ROW */}
                    {moduleKey === 'occurrence' && (
                      <>
                        <td className="p-3 text-slate-700">{r.sumber}</td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-800">{r.jenis}</div>
                          <div className="text-[10px] text-slate-500">{r.jumlah}</div>
                        </td>
                        <td className="p-3 text-slate-700">
                          <div>{r.lokasi}</div>
                          <ZoneBadgeList
                            zonaString={r.lokasi}
                            zoneId={r.zone_id}
                            subareaName={r.subarea_name}
                            maxDisplay={1}
                            className="mt-1"
                          />
                          {r.kkop_info?.kawasan_paling_ketat && (
                            <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] font-bold text-[10px]">
                              KKOP: {r.kkop_info.kawasan_paling_ketat}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-slate-700 max-w-xs">{r.tindakan}</td>
                        <td className="p-3 text-slate-700 max-w-xs">{r.hasil}</td>
                        <td className="p-3 text-slate-700 whitespace-nowrap">
                          <div>{r.personel || '-'}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {r.created_by_nama ? `Pembuat: ${r.created_by_nama}` : 'Pembuat: tidak tercatat'}
                          </div>
                        </td>
                      </>
                    )}

                    {/* HABITAT ROW */}
                    {moduleKey === 'habitat' && (
                      <>
                        <td className="p-3 border-r border-slate-200 whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold w-fit ${
                                r.kategori === 'sarang_satwa'
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : r.kategori === 'vegetasi_tinggi'
                                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                  : r.kategori === 'pembuangan_sampah'
                                  ? 'bg-orange-100 text-orange-900 border border-orange-300'
                                  : r.kategori === 'pohon_tinggi'
                                  ? 'bg-teal-100 text-teal-900 border border-teal-300'
                                  : r.kategori === 'aktivitas_drone'
                                  ? 'bg-purple-100 text-purple-900 border border-purple-300'
                                  : 'bg-blue-100 text-blue-900 border border-blue-300'
                              }`}
                            >
                              {r.kategori === 'sarang_satwa' ? (
                                <>
                                  <Bird className="w-3 h-3 text-amber-700" />
                                  <span>Sarang Satwa</span>
                                </>
                              ) : r.kategori === 'vegetasi_tinggi' ? (
                                <>
                                  <Trees className="w-3 h-3 text-emerald-700" />
                                  <span>Vegetasi</span>
                                </>
                              ) : r.kategori === 'pembuangan_sampah' ? (
                                <span>Pembuangan Sampah</span>
                              ) : r.kategori === 'pohon_tinggi' ? (
                                <span>Pohon Tinggi</span>
                              ) : r.kategori === 'aktivitas_drone' ? (
                                <span>Aktivitas Drone</span>
                              ) : (
                                <>
                                  <Droplets className="w-3 h-3 text-blue-700" />
                                  <span>Genangan Air</span>
                                </>
                              )}
                            </span>
                            <span className="text-[10px] text-slate-500 font-semibold">
                              Status: <b className="text-slate-800">{r.kondisi || 'Aktif'}</b>
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-slate-700 border-r border-slate-200">
                          <div className="font-bold text-slate-900">{r.lokasi}</div>
                          <ZoneBadgeList
                            zonaString={r.lokasi}
                            zoneId={r.zone_id}
                            subareaName={r.subarea_name}
                            maxDisplay={1}
                            className="mt-1"
                          />
                          {r.latitude && r.longitude ? (
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-blue-900 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                                📍 {r.latitude.toFixed(5)}, {r.longitude.toFixed(5)}
                              </span>
                              <a
                                href={`https://www.google.com/maps/search/?api=1&query=${r.latitude},${r.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] text-blue-600 hover:text-blue-800 font-bold hover:underline"
                                title="Buka di Google Maps"
                              >
                                Maps ↗
                              </a>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Belum ada titik GPS</span>
                          )}
                          {r.kkop_info?.kawasan_paling_ketat && (
                            <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] font-bold text-[10px]">
                              KKOP: {r.kkop_info.kawasan_paling_ketat} (≤ {r.kkop_info.batas_ketinggian_m} m {r.kkop_info.datum_acuan} · {r.kkop_info.versi_kkop})
                            </div>
                          )}
                        </td>
                        <td className="p-3 font-semibold text-slate-800 border-r border-slate-200">{r.luas}</td>
                        <td className="p-3 text-slate-700 max-w-xs border-r border-slate-200">{r.dokumentasi}</td>
                        <td className="p-3 text-slate-700 whitespace-nowrap border-r border-slate-200">
                          <div>{r.personel || '-'}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {r.created_by_nama ? `Pembuat: ${r.created_by_nama}` : 'Pembuat: tidak tercatat'}
                          </div>
                        </td>
                      </>
                    )}

                    {/* Lampiran Column */}
                    <td className="p-3 text-center whitespace-nowrap border-r border-slate-200">
                      {r.lampiran ? (
                        <button
                          type="button"
                          onClick={() =>
                            setViewerData({
                              url: r.lampiran,
                              name: r.lampiran_nama || 'Dokumen Lampiran',
                              type:
                                r.lampiran_tipe ||
                                (r.lampiran.startsWith('data:application/pdf') ? 'pdf' : 'image'),
                              size: r.lampiran_ukuran,
                              caption: r.lampiran_keterangan,
                              title: `Lampiran Dokumen: ${r.nomor || r.tanggal || title}`,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer hover:shadow-xs bg-amber-50 text-amber-950 border-amber-300 hover:bg-amber-100"
                          title={r.lampiran_nama ? `Lihat file: ${r.lampiran_nama}` : 'Klik untuk membuka lampiran'}
                        >
                          {r.lampiran_tipe === 'pdf' || r.lampiran.startsWith('data:application/pdf') ? (
                            <FileText className="w-3.5 h-3.5 text-red-600" />
                          ) : (
                            <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                          )}
                          <span>
                            {r.lampiran_tipe === 'pdf' || r.lampiran.startsWith('data:application/pdf')
                              ? 'PDF'
                              : 'Foto'}
                          </span>
                        </button>
                      ) : (
                        <span className="text-slate-300 text-xs">-</span>
                      )}
                    </td>

                    {/* Action buttons */}
                    <td className="p-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSinglePrintRecord({
                              record: { ...r, nomor: docNumber },
                              index: recordGlobalIdx,
                            })
                          }
                          className="p-1 rounded text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 transition cursor-pointer border border-emerald-200 bg-emerald-50/50"
                          title="Cetak Berita Acara & Laporan PDF Resmi Per Kegiatan (Validasi Petugas Berdinas)"
                        >
                          <Printer className="w-3.5 h-3.5 text-emerald-600" />
                        </button>
                        {canEditRecord(r) ? (
                          <button
                            onClick={() => handleOpenEdit(r)}
                            className="p-1 rounded text-slate-600 hover:text-amber-600 hover:bg-amber-50 transition cursor-pointer"
                            title="Edit Data"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onBlockedDelete?.(
                                `Akses Ditolak: Laporan ${moduleKey.toUpperCase()} yang sudah terkirim/disetujui atau dibuat oleh personel lain tidak dapat diubah.`
                              )
                            }
                            className="p-1 rounded text-slate-300 cursor-not-allowed"
                            title="Laporan terkunci untuk edit"
                          >
                            <Lock className="w-3.5 h-3.5 text-slate-300" />
                          </button>
                        )}
                        {(() => {
                          const isDeleteLocked = !canDeleteRecord(r);
                          if (isDeleteLocked) {
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  if (onBlockedDelete) {
                                    onBlockedDelete(
                                      `Akses Ditolak: Laporan ${moduleKey.toUpperCase()} yang sudah terkirim/disetujui atau milik personel lain hanya dapat dihapus oleh Administrator.`
                                    );
                                  }
                                }}
                                className="p-1 rounded text-slate-300 hover:text-amber-700 hover:bg-amber-50 transition cursor-pointer"
                                title="Terkunci: Tidak dapat dihapus oleh peran ini"
                              >
                                <Lock className="w-3.5 h-3.5 text-slate-400" />
                              </button>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => setRecordToDelete(r)}
                              className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                              title="Hapus Laporan (Draf / Salah input)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          );
                        })()}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer with Pagination & Show Entries */}
        <div className="bg-[#F5F7F9] border-t border-[#E5E7EB] px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 text-[#64748B] flex-wrap">
            <div className="flex items-center gap-1.5 font-medium">
              <span>Show</span>
              <select
                id={`${moduleKey}-footer-show-entries`}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-white border border-[#E5E7EB] rounded-lg px-2 py-1 text-xs font-bold text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0] focus:border-[#79CDD0] cursor-pointer"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
              <span>entries</span>
            </div>
            <span className="text-[#E5E7EB]">|</span>
            <span className="text-[#64748B]">
              Showing {filteredRecords.length === 0 ? 0 : (validPage - 1) * pageSize + 1} to{' '}
              {Math.min(validPage * pageSize, filteredRecords.length)} of {filteredRecords.length} entries
            </span>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={validPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-[#E5E7EB] bg-white text-[#263238] hover:bg-[#E8F7F7] disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs transition cursor-pointer flex items-center gap-1"
                title="Halaman Sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => {
                    if (totalPages <= 7) return true;
                    if (p === 1 || p === totalPages) return true;
                    if (Math.abs(p - validPage) <= 1) return true;
                    return false;
                  })
                  .reduce<(number | string)[]>((acc, p, i, arr) => {
                    if (i > 0 && (p as number) - (arr[i - 1] as number) > 1) {
                      acc.push('...');
                    }
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, idx) =>
                    typeof p === 'string' ? (
                      <span key={`ellipsis-${idx}`} className="px-1.5 text-[#64748B] select-none">
                        ...
                      </span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setCurrentPage(p)}
                        className={`min-w-[28px] h-7 px-2 rounded-lg font-bold text-xs transition cursor-pointer ${
                          validPage === p
                            ? 'bg-[#79CDD0] text-[#263238] border border-[#5bb8bc]'
                            : 'bg-white text-[#64748B] hover:bg-[#E8F7F7] border border-[#E5E7EB]'
                        }`}
                      >
                        {p}
                      </button>
                    )
                  )}
              </div>

              <button
                type="button"
                disabled={validPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-[#E5E7EB] bg-white text-[#263238] hover:bg-[#E8F7F7] disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs transition cursor-pointer flex items-center gap-1"
                title="Halaman Berikutnya"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {recordToDelete && (
        <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E5E7EB] animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-[#FFF0EE] text-[#B92B1C] flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#263238]">Hapus Laporan Ini?</h3>
            <p className="text-xs text-[#64748B] mt-2 leading-relaxed">
              Apakah Anda yakin ingin menghapus data laporan{' '}
              {recordToDelete.tanggal ? <b className="text-[#263238]">tanggal {recordToDelete.tanggal}</b> : ''}{' '}
              {recordToDelete.shift ? `(${recordToDelete.shift})` : ''}? Laporan yang salah akan dihapus secara permanen dari perangkat dan database Cloud.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRecordToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F5F7F9] rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isReportSubmittedOrApproved(recordToDelete) && !isAdmin) {
                    if (onBlockedDelete) {
                      onBlockedDelete(
                        `Akses Ditolak: Laporan ${moduleKey.toUpperCase()} yang sudah terkirim atau disetujui (Status: ${recordToDelete.status || 'Selesai'}) hanya dapat dihapus oleh Admin (${ADMIN_EMAIL}).`
                      );
                    }
                    setRecordToDelete(null);
                    return;
                  }
                  onDeleteRecord(recordToDelete.id);
                  setRecordToDelete(null);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-[#F26657] hover:bg-[#df5344] rounded-xl shadow-xs transition cursor-pointer"
              >
                Ya, Hapus Laporan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Form Modal */}
      {isFormOpen && editingRecord && (
        <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl border border-[#E5E7EB] overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#E8F7F7] text-[#263238] px-5 py-4 flex items-center justify-between border-b-2 border-[#79CDD0]">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#0E6B6E]" />
                <span
                  className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${
                    moduleKey === 'strike'
                      ? 'bg-[#FFF0EE] text-[#B92B1C] border-[#F26657]/50'
                      : moduleKey === 'harian'
                      ? 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]'
                      : 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/50'
                  }`}
                >
                  {moduleKey === 'strike' ? 'WSR' : moduleKey === 'harian' ? 'WOR' : 'WHR'}
                </span>
                <h3 className="font-bold text-sm">
                  {editingRecord.id ? 'Edit Data' : 'Tambah Data Baru'} — {title}
                </h3>
              </div>
              <button
                onClick={() => setIsFormOpen(false)}
                className="text-[#64748B] hover:text-[#263238] hover:bg-white/60 p-1 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Form Operational Guidance Note */}
              {moduleKey === 'strike' ? (
                <div className="p-3 rounded-xl bg-[#FFF0EE] border border-[#F26657]/40 text-[#263238] text-xs flex items-start gap-2.5">
                  <span className="px-1.5 py-0.5 rounded bg-[#F26657] text-white font-black text-[10px] uppercase flex-shrink-0">
                    WSR
                  </span>
                  <div className="leading-relaxed">
                    <strong>Prinsip WSR (Pelaporan Mandiri):</strong> Laporan insiden atau dugaan wildlife strike dapat dilaporkan <strong>secara langsung tanpa menunggu laporan lainnya</strong> (seperti WOR atau WHR). Lengkapi bukti bangkai/DNA dan rincian kerusakan untuk investigasi keselamatan ICAO IBIS.
                  </div>
                </div>
              ) : moduleKey === 'harian' ? (
                <div className="p-3 rounded-xl bg-[#E8F7F7] border border-[#79CDD0]/70 text-[#263238] text-xs flex items-start gap-2.5">
                  <span className="px-1.5 py-0.5 rounded bg-[#0E6B6E] text-white font-black text-[10px] uppercase flex-shrink-0">
                    WOR
                  </span>
                  <div className="leading-relaxed">
                    <strong>Prinsip WOR (Patroli Harian Sisi Udara):</strong> Catat status &amp; temuan satwa per zona (Z1–Z6), kondisi habitat, dan tindakan pengendalian. Angka populasi di form, rekap layar, Export Excel, dan Export PDF 2 halaman dihitung dari satu sumber data yang sama.
                  </div>
                </div>
              ) : null}

              {/* Common Date & Time (non-harian uses compact header) */}
              {moduleKey !== 'harian' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {editingRecord.nomor !== undefined && (
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Nomor Dokumen</label>
                      <input
                        type="text"
                        value={editingRecord.nomor || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, nomor: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                      />
                    </div>
                  )}
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Tanggal *</label>
                    <input
                      type="date"
                      required
                      value={editingRecord.tanggal || ''}
                      onChange={(e) => setEditingRecord({ ...editingRecord, tanggal: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg p-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Waktu</label>
                    <input
                      type="text"
                      placeholder="HH:MM"
                      value={editingRecord.waktu || ''}
                      onChange={(e) => setEditingRecord({ ...editingRecord, waktu: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg p-2"
                    />
                  </div>
                </div>
              )}

              {/* HARIAN SPECIFIC FORM (WOR — PATROLI HARIAN SISI UDARA) */}
              {moduleKey === 'harian' && (() => {
                const worZones = resolveCanonicalWorZones(editingRecord.wor_zones);
                const worMetrics = computeUnifiedWorMetrics(worZones);

                const updateWorZones = (nextZones: WorZoneEntry[]) => {
                  const nextMetrics = computeUnifiedWorMetrics(nextZones);
                  const popMap: Record<string, number> = {};
                  nextMetrics.recapSpecies.forEach((sp) => {
                    popMap[sp.spesies] = sp.totalEkor;
                  });
                  setEditingRecord((prev: any) => ({
                    ...prev,
                    wor_zones: nextZones,
                    populasi_data:
                      Object.keys(popMap).length > 0 ? popMap : prev?.populasi_data,
                  }));
                };

                const patchWorZone = (zoneCode: WorZoneCode, patch: Partial<WorZoneEntry>) => {
                  const next = worZones.map((z) =>
                    z.zoneCode === zoneCode ? { ...z, ...patch } : z
                  );
                  updateWorZones(next);
                };

                const addFindingToZone = (zoneCode: WorZoneCode) => {
                  const draft = harianZoneInputs[zoneCode] || {
                    spesies: '',
                    jumlah: '1',
                    perilaku: '',
                    lokasiDetail: '',
                  };
                  const spName = draft.spesies.trim();
                  if (!spName) return;
                  const countVal = Math.max(1, parseInt(draft.jumlah, 10) || 1);
                  const next = worZones.map((z) => {
                    if (z.zoneCode !== zoneCode) return z;
                    const newItem: WorZoneSpeciesItem = {
                      id: `wzf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
                      spesies: spName,
                      jumlah: countVal,
                      perilaku: draft.perilaku.trim(),
                      lokasiDetail: draft.lokasiDetail.trim(),
                    };
                    return {
                      ...z,
                      statusPengamatan: 'Sudah diamati' as const,
                      nihilTemuan: false,
                      tidakDiamati: false,
                      spesiesList: [...(z.spesiesList || []), newItem],
                    };
                  });
                  updateWorZones(next);
                  setHarianZoneInputs((prev) => ({
                    ...prev,
                    [zoneCode]: { spesies: '', jumlah: '1', perilaku: '', lokasiDetail: '' },
                  }));
                };

                const removeFindingFromZone = (zoneCode: WorZoneCode, itemId: string) => {
                  const next = worZones.map((z) => {
                    if (z.zoneCode !== zoneCode) return z;
                    return {
                      ...z,
                      spesiesList: (z.spesiesList || []).filter((it) => it.id !== itemId),
                    };
                  });
                  updateWorZones(next);
                };

                const nonLethal = editingRecord.non_lethal || {};
                const updateNonLethal = (patch: Record<string, any>) => {
                  setEditingRecord({
                    ...editingRecord,
                    non_lethal: { ...(editingRecord.non_lethal || {}), ...patch },
                  });
                };

                const slot = getPatrolSlotFromHarian(editingRecord.shift, editingRecord.jenis_patroli);
                const slotLabels: Record<string, string> = {
                  pagi_awal: 'Patroli Awal Dinas Pagi',
                  pagi_akhir: 'Patroli Akhir Dinas Pagi',
                  malam_awal: 'Patroli Awal Dinas Malam',
                  malam_akhir: 'Patroli Akhir Dinas Malam',
                };

                return (
                <>
                  {/* BAGIAN I: DATA KEGIATAN & OPERASIONAL */}
                  <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2 border-b border-[#E5E7EB] pb-2">
                      <span className="font-bold text-[#0E6B6E] text-xs uppercase tracking-wide flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>I. Data Kegiatan &amp; Operasional</span>
                      </span>
                      <span className="text-[10px] font-semibold text-[#64748B]">
                        Shift otomatis disarankan dari jam mulai patroli (dapat diubah manual)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Nomor Dokumen</label>
                        <input
                          type="text"
                          value={editingRecord.nomor || ''}
                          onChange={(e) => setEditingRecord({ ...editingRecord, nomor: e.target.value })}
                          placeholder="Otomatis / WHU/PATROL/..."
                          className="w-full border border-slate-300 rounded-lg p-2 font-mono bg-white"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Tanggal Patroli *</label>
                        <input
                          type="date"
                          required
                          value={editingRecord.tanggal || ''}
                          onChange={(e) => setEditingRecord({ ...editingRecord, tanggal: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Jenis Patroli</label>
                        <select
                          value={editingRecord.jenis_patroli || 'Patroli Awal'}
                          onChange={(e) =>
                            setEditingRecord({ ...editingRecord, jenis_patroli: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        >
                          <option value="Patroli Awal">Patroli Awal</option>
                          <option value="Patroli Akhir">Patroli Akhir</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Waktu Mulai (WIB) *</label>
                        <input
                          type="time"
                          required
                          value={editingRecord.waktu_mulai || editingRecord.waktu || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const dur = computePatrolDurationMinutes(val, editingRecord.waktu_selesai);
                            const nextShift = manualHarianShift
                              ? editingRecord.shift
                              : suggestWorShiftFromTime(val).fullShift;
                            setEditingRecord({
                              ...editingRecord,
                              waktu_mulai: val,
                              waktu: val,
                              durasi_menit: dur !== null ? dur : editingRecord.durasi_menit,
                              shift: nextShift,
                            });
                          }}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Waktu Selesai (WIB)</label>
                        <input
                          type="time"
                          value={editingRecord.waktu_selesai || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const dur = computePatrolDurationMinutes(
                              editingRecord.waktu_mulai || editingRecord.waktu,
                              val
                            );
                            setEditingRecord({
                              ...editingRecord,
                              waktu_selesai: val,
                              durasi_menit: dur !== null ? dur : editingRecord.durasi_menit,
                            });
                          }}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Durasi Patroli (menit)</label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Otomatis"
                          value={editingRecord.durasi_menit ?? ''}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              durasi_menit: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white font-semibold"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Dinas Shift</label>
                        <select
                          value={normalizeShift(editingRecord.shift)}
                          onChange={(e) => {
                            setManualHarianShift(true);
                            setEditingRecord({ ...editingRecord, shift: e.target.value });
                          }}
                          className="w-full border border-slate-300 rounded-lg p-2 font-medium bg-white"
                        >
                          {SHIFT_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Regu / Pleton</label>
                        <select
                          value={editingRecord.pleton || 'Pleton Alpha'}
                          onChange={(e) => setEditingRecord({ ...editingRecord, pleton: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2 font-bold text-slate-900 bg-white"
                        >
                          {DEFAULT_PLETON_LIST.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Cuaca</label>
                        <input
                          type="text"
                          list="wor-cuaca-options"
                          placeholder="Cerah, Berawan, Hujan ringan..."
                          value={editingRecord.cuaca || ''}
                          onChange={(e) => setEditingRecord({ ...editingRecord, cuaca: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        />
                        <datalist id="wor-cuaca-options">
                          <option value="Cerah" />
                          <option value="Cerah Berawan" />
                          <option value="Mendung" />
                          <option value="Hujan Ringan" />
                          <option value="Hujan Deras" />
                        </datalist>
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Suhu (°C)</label>
                        <input
                          type="text"
                          placeholder="Contoh: 29 °C"
                          value={editingRecord.suhu || ''}
                          onChange={(e) => setEditingRecord({ ...editingRecord, suhu: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Situasi Operasional</label>
                      <input
                        type="text"
                        placeholder="Catatan situasi lalu lintas udara / kondisi apron / runway saat patroli..."
                        value={editingRecord.situasi_operasional || ''}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, situasi_operasional: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                      />
                    </div>
                  </div>

                  {/* BAGIAN II: RUTE PATROLI & PEMERIKSAAN GEOSPASIAL */}
                  <div className="bg-amber-50/40 p-3.5 rounded-xl border border-amber-200 space-y-3">
                    <div className="font-bold text-amber-950 text-xs uppercase tracking-wide flex items-center gap-1.5 border-b border-amber-200/70 pb-2">
                      <MapPin className="w-3.5 h-3.5 text-amber-700" />
                      <span>II. Rute Patroli &amp; Pemeriksaan Geospasial</span>
                    </div>

                    <ZoneMultiSelector
                      value={editingRecord.rute_area ?? editingRecord.zona ?? ''}
                      onChange={(val) =>
                        setEditingRecord({ ...editingRecord, zona: val, rute_area: val })
                      }
                      subareaId={editingRecord.subarea_id || ''}
                      onSubareaChange={(sid, sname) =>
                        setEditingRecord({
                          ...editingRecord,
                          subarea_id: sid || undefined,
                          subarea_name: sname || undefined,
                          fokus_grid: sname || editingRecord.fokus_grid || '',
                        })
                      }
                      required
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="font-semibold text-slate-700 block mb-1">Fokus Grid / Sektor</label>
                        <input
                          type="text"
                          placeholder="Contoh: Grid RWY 1 / Taxiway NP / Shoulder"
                          value={editingRecord.fokus_grid ?? editingRecord.subarea_name ?? ''}
                          onChange={(e) =>
                            setEditingRecord({ ...editingRecord, fokus_grid: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Latitude / Longitude</label>
                        <div className="flex gap-1">
                          <input
                            type="text"
                            placeholder="-6.1256, 106.6559"
                            value={
                              typeof editingRecord.latitude === 'number' &&
                              typeof editingRecord.longitude === 'number'
                                ? `${editingRecord.latitude}, ${editingRecord.longitude}`
                                : ''
                            }
                            onChange={(e) => {
                              const parts = e.target.value.split(',').map((s) => s.trim());
                              const lat = parts[0] ? parseFloat(parts[0]) : NaN;
                              const lon = parts[1] ? parseFloat(parts[1]) : NaN;
                              setEditingRecord({
                                ...editingRecord,
                                latitude: !Number.isNaN(lat) ? lat : undefined,
                                longitude: !Number.isNaN(lon) ? lon : undefined,
                              });
                            }}
                            className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              navigator.geolocation?.getCurrentPosition((pos) => {
                                setEditingRecord((prev: any) => ({
                                  ...prev,
                                  latitude: Number(pos.coords.latitude.toFixed(6)),
                                  longitude: Number(pos.coords.longitude.toFixed(6)),
                                }));
                              });
                            }}
                            className="px-2 py-1 rounded-lg bg-[#0E6B6E] text-white font-bold text-[10px] whitespace-nowrap cursor-pointer"
                            title="Ambil Koordinat GPS"
                          >
                            GPS
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Radius Aktif</label>
                        <input
                          type="text"
                          placeholder="Contoh: 150 m"
                          value={editingRecord.radius_aktif || ''}
                          onChange={(e) =>
                            setEditingRecord({ ...editingRecord, radius_aktif: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* BAGIAN III: OBSERVASI TEMUAN SATWA LIAR Z1 - Z6 */}
                  <div className="bg-white border border-[#79CDD0] rounded-xl p-3.5 space-y-3 shadow-2xs">
                    <div className="sticky top-0 z-10 bg-[#E8F7F7] border border-[#79CDD0] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-black text-[#0E6B6E] text-xs uppercase tracking-wide">
                          III. Hasil Observasi Temuan Satwa Liar (Z1–Z6)
                        </div>
                        <div className="text-[11px] text-[#263238] font-bold mt-0.5">
                          {worMetrics.liveBarText}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-[#0E6B6E] border border-[#79CDD0] text-[10px] font-bold">
                        <Zap className="w-3 h-3 text-[#0E6B6E]" />
                        <span>Sinkron Populasi ({slotLabels[slot]})</span>
                      </span>
                    </div>

                    <datalist id="wor-harian-species-list">
                      {SPECIES_LIST.map((sp) => (
                        <option key={sp} value={sp} />
                      ))}
                    </datalist>

                    <div className="space-y-2.5">
                      {WOR_ZONES_V1.map((def) => {
                        const zone =
                          worZones.find((z) => z.zoneCode === def.zoneCode) ||
                          createEmptyWorZones().find((z) => z.zoneCode === def.zoneCode)!;
                        const zoneRow = worMetrics.zones.find((m) => m.zoneCode === def.zoneCode);
                        const draft = harianZoneInputs[def.zoneCode] || {
                          spesies: '',
                          jumlah: '1',
                          perilaku: '',
                          lokasiDetail: '',
                        };
                        const isNotObserved =
                          zone.tidakDiamati || zone.statusPengamatan === 'Tidak diamati';

                        return (
                          <div
                            key={def.zoneCode}
                            className={`rounded-xl border p-3 space-y-2.5 ${
                              zoneRow?.statusPengamatan === 'Ada temuan'
                                ? 'border-[#0284c7]/60 bg-sky-50/30'
                                : zoneRow?.statusPengamatan === 'Nihil satwa'
                                ? 'border-emerald-300 bg-emerald-50/20'
                                : 'border-[#E5E7EB] bg-[#F9FBFC]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 rounded bg-[#263238] text-white font-black text-[11px]">
                                  {def.zoneCode}
                                </span>
                                <span className="font-bold text-[#263238] text-xs">{def.areaZona}</span>
                                {def.isKritis && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/50 text-[9px] font-black">
                                    ZONA KRITIS
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-bold text-[#0E6B6E] bg-white px-2 py-0.5 rounded border border-[#79CDD0]">
                                  Subtotal: {zoneRow?.subtotalEkor ?? 0} ekor ({zoneRow?.speciesCount ?? 0} spesies)
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {(['Belum diamati', 'Sudah diamati', 'Tidak diamati'] as const).map(
                                  (st) => {
                                    const active = zone.statusPengamatan === st;
                                    return (
                                      <button
                                        key={st}
                                        type="button"
                                        onClick={() => {
                                          if (st === 'Tidak diamati') {
                                            patchWorZone(def.zoneCode, {
                                              statusPengamatan: 'Tidak diamati',
                                              tidakDiamati: true,
                                              nihilTemuan: false,
                                              spesiesList: [],
                                            });
                                          } else if (st === 'Belum diamati') {
                                            patchWorZone(def.zoneCode, {
                                              statusPengamatan: 'Belum diamati',
                                              tidakDiamati: false,
                                              nihilTemuan: false,
                                            });
                                          } else {
                                            patchWorZone(def.zoneCode, {
                                              statusPengamatan: 'Sudah diamati',
                                              tidakDiamati: false,
                                            });
                                          }
                                        }}
                                        className={`px-2.5 py-1 rounded-lg font-bold border transition cursor-pointer ${
                                          active
                                            ? st === 'Sudah diamati'
                                              ? 'bg-[#0E6B6E] text-white border-[#0E6B6E]'
                                              : st === 'Tidak diamati'
                                              ? 'bg-slate-700 text-white border-slate-700'
                                              : 'bg-amber-100 text-amber-900 border-amber-400'
                                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                                        }`}
                                      >
                                        {st === 'Tidak diamati' ? 'Tidak diamati (di luar rute)' : st}
                                      </button>
                                    );
                                  }
                                )}

                                <label className="inline-flex items-center gap-1.5 ml-2 px-2.5 py-1 rounded-lg bg-white border border-slate-300 cursor-pointer select-none font-semibold text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(zone.nihilTemuan)}
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      patchWorZone(def.zoneCode, {
                                        statusPengamatan: checked ? 'Sudah diamati' : zone.statusPengamatan,
                                        nihilTemuan: checked,
                                        tidakDiamati: false,
                                        spesiesList: checked ? [] : zone.spesiesList,
                                      });
                                    }}
                                    className="rounded text-emerald-600 cursor-pointer"
                                  />
                                  <span>Zona ini nihil satwa</span>
                                </label>
                              </div>

                              <div className="flex items-center gap-2">
                                <label className="flex items-center gap-1 text-slate-600">
                                  <span>Durasi (mnt):</span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={zone.upayaMenit ?? ''}
                                    onChange={(e) =>
                                      patchWorZone(def.zoneCode, {
                                        upayaMenit:
                                          e.target.value === ''
                                            ? null
                                            : Math.max(0, Number(e.target.value)),
                                      })
                                    }
                                    className="w-14 border border-slate-300 rounded px-1.5 py-1 bg-white text-center font-semibold"
                                  />
                                </label>
                                <label className="flex items-center gap-1 text-slate-600">
                                  <span>Titik:</span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={zone.upayaTitik ?? ''}
                                    onChange={(e) =>
                                      patchWorZone(def.zoneCode, {
                                        upayaTitik:
                                          e.target.value === ''
                                            ? null
                                            : Math.max(0, Number(e.target.value)),
                                      })
                                    }
                                    className="w-14 border border-slate-300 rounded px-1.5 py-1 bg-white text-center font-semibold"
                                  />
                                </label>
                              </div>
                            </div>

                            {/* Species list & quick adder */}
                            {!zone.nihilTemuan && !isNotObserved && (
                              <div className="space-y-2 pt-1 border-t border-slate-200/80">
                                {zone.spesiesList.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {zone.spesiesList.map((item) => (
                                      <span
                                        key={item.id}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-sky-300 text-[11px] font-semibold text-slate-800 shadow-2xs"
                                      >
                                        <span className="font-bold text-sky-900">{item.spesies}</span>
                                        <span className="px-1.5 py-0.2 rounded bg-sky-100 text-sky-900 font-black text-[10px]">
                                          {item.jumlah} ekor
                                        </span>
                                        {item.perilaku && (
                                          <span className="text-[10px] text-slate-500">
                                            • {item.perilaku}
                                          </span>
                                        )}
                                        {item.lokasiDetail && (
                                          <span className="text-[10px] text-slate-500">
                                            ({item.lokasiDetail})
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            removeFindingFromZone(def.zoneCode, item.id)
                                          }
                                          className="text-red-500 hover:text-red-700 ml-0.5 cursor-pointer"
                                          title="Hapus temuan"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <datalist id={`wor-subarea-${def.zoneCode}`}>
                                  {def.subAreaSuggestions.map((sa) => (
                                    <option key={sa} value={sa} />
                                  ))}
                                </datalist>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
                                  <input
                                    type="text"
                                    list="wor-harian-species-list"
                                    placeholder="Spesies satwa (contoh: KUNTUL)"
                                    value={draft.spesies}
                                    onChange={(e) =>
                                      setHarianZoneInputs((prev) => ({
                                        ...prev,
                                        [def.zoneCode]: { ...draft, spesies: e.target.value },
                                      }))
                                    }
                                    className="sm:col-span-4 border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-xs font-medium"
                                  />
                                  <input
                                    type="number"
                                    min={1}
                                    placeholder="Ekor"
                                    value={draft.jumlah}
                                    onChange={(e) =>
                                      setHarianZoneInputs((prev) => ({
                                        ...prev,
                                        [def.zoneCode]: { ...draft, jumlah: e.target.value },
                                      }))
                                    }
                                    className="sm:col-span-2 border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-xs font-bold text-center"
                                  />
                                  <input
                                    type="text"
                                    placeholder="Perilaku (terbang/makan)"
                                    value={draft.perilaku}
                                    onChange={(e) =>
                                      setHarianZoneInputs((prev) => ({
                                        ...prev,
                                        [def.zoneCode]: { ...draft, perilaku: e.target.value },
                                      }))
                                    }
                                    className="sm:col-span-3 border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-xs"
                                  />
                                  <input
                                    type="text"
                                    list={`wor-subarea-${def.zoneCode}`}
                                    placeholder="Sub-area / Titik"
                                    value={draft.lokasiDetail}
                                    onChange={(e) =>
                                      setHarianZoneInputs((prev) => ({
                                        ...prev,
                                        [def.zoneCode]: { ...draft, lokasiDetail: e.target.value },
                                      }))
                                    }
                                    className="sm:col-span-2 border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => addFindingToZone(def.zoneCode)}
                                    className="sm:col-span-1 px-2 py-1.5 rounded-lg bg-[#0E6B6E] hover:bg-[#0b5659] text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                                    title="Tambah temuan ke zona ini"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        Ringkasan Narasi Temuan Lapangan (Opsional — terisi otomatis dari zona jika dikosongkan)
                      </label>
                      <textarea
                        rows={2}
                        value={editingRecord.temuan || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, temuan: e.target.value })}
                        placeholder="Catatan tambahan observasi atau ringkasan temuan..."
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                  </div>

                  {/* BAGIAN IV: MONITORING HABITAT DAN VEGETASI */}
                  <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-3.5 space-y-2.5">
                    <div className="font-bold text-[#0E6B6E] text-xs uppercase tracking-wide border-b border-[#E5E7EB] pb-2">
                      IV. Monitoring Habitat dan Vegetasi
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Kondisi Vegetasi / Rumput</label>
                        <input
                          type="text"
                          placeholder="Tinggi rumput runway strip / area pemotongan..."
                          value={editingRecord.kondisi_vegetasi || ''}
                          onChange={(e) =>
                            setEditingRecord({ ...editingRecord, kondisi_vegetasi: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Kondisi Drainase / Genangan</label>
                        <input
                          type="text"
                          placeholder="Kondisi saluran terbuka, genangan pasca hujan..."
                          value={editingRecord.kondisi_drainase || ''}
                          onChange={(e) =>
                            setEditingRecord({ ...editingRecord, kondisi_drainase: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Potensi Wildlife Attractant</label>
                        <input
                          type="text"
                          placeholder="Sumber pakan, sampah organik, sarang, air menggenang..."
                          value={editingRecord.potensi_attractant || ''}
                          onChange={(e) =>
                            setEditingRecord({ ...editingRecord, potensi_attractant: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Habitat Management</label>
                        <input
                          type="text"
                          placeholder="Tindakan pengelolaan vegetasi / drainase yang berjalan..."
                          value={editingRecord.habitat_management || ''}
                          onChange={(e) =>
                            setEditingRecord({ ...editingRecord, habitat_management: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="font-semibold text-slate-700 block mb-1">Area Perhatian Khusus</label>
                        <input
                          type="text"
                          placeholder="Titik kritis atau sektor yang memerlukan tindak lanjut unit terkait..."
                          value={editingRecord.area_perhatian_khusus || ''}
                          onChange={(e) =>
                            setEditingRecord({ ...editingRecord, area_perhatian_khusus: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* BAGIAN V: TINDAKAN PENGENDALIAN SATWA (5.1 NON-LETHAL & 5.2 SELECTIVE LETHAL) */}
                  <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-3.5 space-y-3">
                    <div className="font-bold text-[#0E6B6E] text-xs uppercase tracking-wide border-b border-[#E5E7EB] pb-2">
                      V. Tindakan Pengendalian Satwa (5.1 Non-Lethal Control)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        { key: 'mobileDispersal', detailKey: 'mobileDispersalDetail', label: 'Mobile Dispersal' },
                        { key: 'auditoryDeterrent', detailKey: 'auditoryDeterrentDetail', label: 'Auditory Deterrent' },
                        { key: 'visualDeterrent', detailKey: 'visualDeterrentDetail', label: 'Visual Deterrent' },
                        { key: 'flywayMonitoring', detailKey: 'flywayMonitoringDetail', label: 'Flyway Monitoring' },
                      ].map((item) => (
                        <div key={item.key} className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                          <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(nonLethal[item.key])}
                              onChange={(e) => updateNonLethal({ [item.key]: e.target.checked })}
                              className="rounded text-[#0E6B6E] cursor-pointer"
                            />
                            <span>{item.label}</span>
                          </label>
                          {nonLethal[item.key] && (
                            <input
                              type="text"
                              placeholder={`Detail ${item.label} (opsional)...`}
                              value={nonLethal[item.detailKey] || ''}
                              onChange={(e) =>
                                updateNonLethal({ [item.detailKey]: e.target.value })
                              }
                              className="w-full border border-slate-300 rounded px-2 py-1 text-[11px]"
                            />
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-3 pt-1">
                      <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(nonLethal.klaksonSirene)}
                          onChange={(e) => updateNonLethal({ klaksonSirene: e.target.checked })}
                          className="rounded text-[#0E6B6E]"
                        />
                        <span>Klakson / Sirene Kendaraan</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(nonLethal.pyrotechnic)}
                          onChange={(e) => updateNonLethal({ pyrotechnic: e.target.checked })}
                          className="rounded text-[#0E6B6E]"
                        />
                        <span>Pyrotechnic / Bird Scarer</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(nonLethal.penangkapanRelokasi)}
                          onChange={(e) => updateNonLethal({ penangkapanRelokasi: e.target.checked })}
                          className="rounded text-[#0E6B6E]"
                        />
                        <span>Penangkapan &amp; Relokasi</span>
                      </label>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        Tindakan Non-Lethal Lainnya (Opsional)
                      </label>
                      <input
                        type="text"
                        placeholder="Catatan metode non-lethal tambahan..."
                        value={nonLethal.lainnyaDetail || ''}
                        onChange={(e) => updateNonLethal({ lainnyaDetail: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                      />
                    </div>
                  </div>

                  {/* BAGIAN VI: KESIMPULAN & REKOMENDASI MITIGASI + 5x5 RISK */}
                  <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-3.5 space-y-2.5">
                    <div className="font-bold text-[#0E6B6E] text-xs uppercase tracking-wide border-b border-[#E5E7EB] pb-2">
                      VI. Kesimpulan &amp; Rekomendasi Mitigasi
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Kesimpulan Shift</label>
                      <textarea
                        rows={2}
                        placeholder="Kesimpulan kondisi keselamatan satwa liar selama shift patroli..."
                        value={editingRecord.kesimpulan_shift || ''}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, kesimpulan_shift: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        Rencana Mitigasi / Tindak Lanjut *
                      </label>
                      <textarea
                        rows={2}
                        value={editingRecord.rencana_mitigasi ?? editingRecord.tindak_lanjut ?? ''}
                        onChange={(e) =>
                          setEditingRecord({
                            ...editingRecord,
                            rencana_mitigasi: e.target.value,
                            tindak_lanjut: e.target.value,
                          })
                        }
                        placeholder="Dispersal aktif menggunakan sirene / pyrotechnic / sweeping FOD / koordinasi unit..."
                        className="w-full border border-slate-300 rounded-lg p-2 bg-white text-xs"
                      />
                    </div>
                  </div>

                  {/* 5x5 Inherent Risk Input */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                    <span className="font-bold text-slate-800 block">
                      Penilaian Risiko Sebelum Tindak Lanjut (Inherent Risk)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-slate-500 block mb-1">
                          Kemungkinan Terjadi (Likelihood)
                        </label>
                        <select
                          value={editingRecord.risiko_awal_p || 3}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              risiko_awal_p: Number(e.target.value),
                            })
                          }
                          className="w-full border border-slate-300 rounded-lg p-1.5"
                        >
                          {LIKELIHOOD_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500 block mb-1">
                          Keparahan Dampak (Severity)
                        </label>
                        <select
                          value={editingRecord.risiko_awal_s || 3}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              risiko_awal_s: Number(e.target.value),
                            })
                          }
                          className="w-full border border-slate-300 rounded-lg p-1.5"
                        >
                          {SEVERITY_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* SEKSI 5.2 SELECTIVE LETHAL & INTEGRASI REAL-TIME PELUMPUHAN */}
                  <div className="bg-gradient-to-r from-amber-50 to-orange-50/70 p-4 rounded-xl border border-amber-300 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-bold text-amber-950 text-xs flex items-center gap-1.5">
                          <Target className="w-4 h-4 text-amber-700" />
                          <span>5.2 Selective Lethal / Pelumpuhan Satwa:</span>
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={
                              !editingRecord.has_pelumpuhan &&
                              editingRecord.selective_lethal?.status === 'tidak_dilakukan'
                            }
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setEditingRecord({
                                ...editingRecord,
                                has_pelumpuhan: checked ? false : editingRecord.has_pelumpuhan,
                                selective_lethal: {
                                  ...(editingRecord.selective_lethal || {}),
                                  status: checked ? 'tidak_dilakukan' : '',
                                },
                              });
                            }}
                            className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                          />
                          <span>Nihil / Tidak dilakukan</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer font-bold text-amber-950 text-xs">
                          <input
                            type="checkbox"
                            checked={Boolean(editingRecord.has_pelumpuhan)}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setEditingRecord({
                                ...editingRecord,
                                has_pelumpuhan: checked,
                                selective_lethal: {
                                  ...(editingRecord.selective_lethal || {}),
                                  status: checked ? 'dilakukan' : '',
                                },
                                pelumpuhan_data: checked
                                  ? editingRecord.pelumpuhan_data || {
                                      jenis_satwa: 'KUNTUL',
                                      jumlah: 2,
                                      metode: 'Senapan Angin Berperedam 4.5mm',
                                      status_akhir: 'Dimusnahkan / Dikubur',
                                    }
                                  : undefined,
                              });
                            }}
                            className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                          />
                          <span>Dilakukan (Integrasikan Real-Time)</span>
                        </label>
                      </div>
                      {editingRecord.has_pelumpuhan && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-200/90 px-2 py-0.5 rounded-full border border-amber-300">
                          <Zap className="w-3 h-3 text-amber-600 animate-pulse" />
                          <span>Otomatis Masuk Rekap Pelumpuhan &amp; Cloud</span>
                        </span>
                      )}
                    </div>

                    {editingRecord.has_pelumpuhan && (() => {
                      const items: ItemSatwaPelumpuhan[] =
                        editingRecord.pelumpuhan_data?.item_satwa && editingRecord.pelumpuhan_data.item_satwa.length > 0
                          ? editingRecord.pelumpuhan_data.item_satwa
                          : [
                              {
                                jenis_satwa: cleanSpeciesName(editingRecord.pelumpuhan_data?.jenis_satwa) || 'KUNTUL',
                                jumlah: Number(editingRecord.pelumpuhan_data?.jumlah) || 1,
                                metode: editingRecord.pelumpuhan_data?.metode || 'Senapan Angin Berperedam 4.5mm',
                                status_akhir: editingRecord.pelumpuhan_data?.status_akhir || 'Dimusnahkan / Dikubur',
                              },
                            ];

                      const syncItems = (newItems: ItemSatwaPelumpuhan[]) => {
                        const tot = newItems.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0);
                        const spec = newItems.map((it) => `${it.jenis_satwa} (${it.jumlah} ekor)`).join(', ');
                        setEditingRecord({
                          ...editingRecord,
                          pelumpuhan_data: {
                            ...(editingRecord.pelumpuhan_data || {}),
                            item_satwa: newItems,
                            jumlah: tot,
                            jenis_satwa: spec,
                            metode: newItems[0]?.metode || 'Senapan Angin Berperedam 4.5mm',
                            status_akhir: newItems[0]?.status_akhir || 'Dimusnahkan / Dikubur',
                          },
                        });
                      };

                      const handleUpdateItem = (idx: number, patch: Partial<ItemSatwaPelumpuhan>) => {
                        const next = [...items];
                        next[idx] = { ...next[idx], ...patch };
                        syncItems(next);
                      };

                      const handleAddItem = (presetSpecies?: string) => {
                        const next = [...items];
                        if (presetSpecies) {
                          const existingIdx = next.findIndex(
                            (it) => it.jenis_satwa?.trim().toUpperCase() === presetSpecies.trim().toUpperCase()
                          );
                          if (existingIdx >= 0) {
                            next[existingIdx] = {
                              ...next[existingIdx],
                              jumlah: (Number(next[existingIdx].jumlah) || 1) + 1,
                            };
                            syncItems(next);
                            return;
                          }
                        }
                        const spName = cleanSpeciesName(presetSpecies || 'KUNTUL');
                        next.push({
                          jenis_satwa: spName,
                          jumlah: 1,
                          metode: spName.includes('ULAR')
                            ? 'Snake Hook & Karung Rescue'
                            : spName.includes('BIAWAK')
                            ? 'Snare Pole & Karung Rescue'
                            : spName.includes('KUCING') || spName.includes('TIKUS')
                            ? 'Perangkap Kandang (Box Trap)'
                            : 'Senapan Angin Berperedam 4.5mm',
                          status_akhir: spName.includes('BURUNG')
                            ? 'Dimusnahkan / Dikubur'
                            : 'Diserahkan ke BKSDA',
                        });
                        syncItems(next);
                      };

                      const handleRemoveItem = (idx: number) => {
                        if (items.length <= 1) return;
                        const next = items.filter((_, i) => i !== idx);
                        syncItems(next);
                      };

                      const totalEkor = items.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0);

                      return (
                        <div className="pt-2 border-t border-amber-200/80 space-y-3">
                          {/* Top Summary & Quick Preset Header */}
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-100/70 p-2.5 rounded-lg border border-amber-300">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-amber-950">
                                  Daftar Satwa yang Dilumpuhkan / Dievakuasi:
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-200 text-amber-950 border border-amber-400">
                                  {items.length} Jenis Satwa
                                </span>
                              </div>
                              <p className="text-[11px] text-amber-800 mt-0.5">
                                Dapat menambahkan lebih dari 1 jenis satwa sekaligus dalam satu kegiatan patroli.
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-amber-900">Total Akumulasi:</span>
                              <span className="px-3 py-1 rounded-lg text-xs font-black bg-amber-500 text-slate-950 shadow-xs">
                                {totalEkor} Ekor
                              </span>
                            </div>
                          </div>

                          {/* Quick Click Add Species */}
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold text-amber-900 uppercase tracking-wide">
                              Klik Cepat Tambah / Tambah Jumlah Satwa Bandara:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {[
                                'KUNTUL',
                                'BLEKOK SAWAH',
                                'BIAWAK',
                                'ULAR KOBRA',
                                'TIKUS GOT',
                                'KUCING LIAR',
                                'BURUNG HANTU',
                                'ULAR SANCA',
                                'GARANGAN',
                                'MUSANG',
                              ].map((sp) => (
                                <button
                                  key={sp}
                                  type="button"
                                  onClick={() => handleAddItem(sp)}
                                  className="text-[10px] px-2 py-1 rounded-md bg-white hover:bg-amber-200/80 text-amber-950 border border-amber-300 font-semibold shadow-2xs transition flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3 text-amber-600" />
                                  <span>{sp}</span>
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Species Rows List */}
                          <div className="space-y-2.5">
                            {items.map((item, idx) => (
                              <div
                                key={idx}
                                className="bg-white p-3 rounded-lg border border-amber-300 shadow-2xs space-y-2"
                              >
                                <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black flex items-center justify-center border border-amber-300">
                                      {idx + 1}
                                    </span>
                                    <span className="text-[11px] font-bold text-slate-800">
                                      Spesies #{idx + 1}: {item.jenis_satwa || 'Belum diisi'} ({item.jumlah || 1} ekor)
                                    </span>
                                  </div>
                                  {items.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveItem(idx)}
                                      className="text-[11px] text-red-600 hover:text-red-800 hover:bg-red-50 px-2 py-0.5 rounded flex items-center gap-1 transition"
                                      title="Hapus baris satwa ini"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Hapus</span>
                                    </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
                                  <div>
                                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                                      Jenis Satwa Liar *
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      value={item.jenis_satwa || ''}
                                      onChange={(e) =>
                                        handleUpdateItem(idx, { jenis_satwa: e.target.value.toUpperCase() })
                                      }
                                      placeholder="KUNTUL"
                                      className="w-full border border-amber-300 rounded-lg p-2 bg-amber-50/20 font-bold text-amber-950 uppercase"
                                    />
                                    <div className="flex flex-wrap gap-1 mt-1">
                                      {['KUNTUL', 'BLEKOK SAWAH', 'BIAWAK', 'ULAR KOBRA', 'TIKUS GOT'].map((sQuick) => (
                                        <button
                                          key={sQuick}
                                          type="button"
                                          onClick={() => handleUpdateItem(idx, { jenis_satwa: sQuick })}
                                          className="text-[9px] px-1 py-0.5 rounded bg-slate-100 hover:bg-amber-100 text-slate-700 font-medium border border-slate-200"
                                        >
                                          {sQuick}
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  <div>
                                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                                      Jumlah (Ekor) *
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      required
                                      value={item.jumlah || 1}
                                      onChange={(e) =>
                                        handleUpdateItem(idx, {
                                          jumlah: Math.max(1, parseInt(e.target.value) || 1),
                                        })
                                      }
                                      className="w-full border border-amber-300 rounded-lg p-2 bg-white font-black text-amber-950 text-center"
                                    />
                                  </div>

                                  <div>
                                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                                      Metode Penanganan *
                                    </label>
                                    <select
                                      value={item.metode || 'Senapan Angin Berperedam 4.5mm'}
                                      onChange={(e) => handleUpdateItem(idx, { metode: e.target.value })}
                                      className="w-full border border-amber-300 rounded-lg p-2 bg-white text-xs font-medium"
                                    >
                                      <option value="Senapan Angin Berperedam 4.5mm">Senapan Angin Berperedam 4.5mm</option>
                                      <option value="Snare Pole & Karung Rescue">Snare Pole & Karung Rescue</option>
                                      <option value="Snake Hook & Karung Rescue">Snake Hook & Karung Rescue</option>
                                      <option value="Jaring Mist Net & Relokasi">Jaring Mist Net & Relokasi</option>
                                      <option value="Perangkap Kandang (Box Trap)">Perangkap Kandang (Box Trap)</option>
                                      <option value="Jaring Rescue (Hand Net)">Jaring Rescue (Hand Net)</option>
                                    </select>
                                  </div>

                                  <div>
                                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                                      Status Akhir Satwa *
                                    </label>
                                    <select
                                      value={item.status_akhir || 'Dimusnahkan / Dikubur'}
                                      onChange={(e) => handleUpdateItem(idx, { status_akhir: e.target.value })}
                                      className="w-full border border-amber-300 rounded-lg p-2 bg-white text-xs font-medium"
                                    >
                                      <option value="Dimusnahkan / Dikubur">Dimusnahkan / Dikubur</option>
                                      <option value="Diserahkan ke BKSDA">Diserahkan ke BKSDA</option>
                                      <option value="Dilepasliarkan Luar Perimeter">Dilepasliarkan Luar Perimeter</option>
                                    </select>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Add Row Button */}
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => handleAddItem()}
                              className="w-full sm:w-auto px-3.5 py-1.5 rounded-lg border-2 border-dashed border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                            >
                              <Plus className="w-4 h-4 text-amber-700" />
                              <span>+ Tambah Baris Satwa yang Dilumpuhkan / Dievakuasi</span>
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* 5x5 Residual Risk Input */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                    <span className="font-bold text-slate-800 block">
                      Penilaian Risiko Sesudah Tindak Lanjut (Residual Risk)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-slate-500 block mb-1">
                          Kemungkinan Akhir (Likelihood)
                        </label>
                        <select
                          value={editingRecord.risiko_akhir_p || 1}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              risiko_akhir_p: Number(e.target.value),
                            })
                          }
                          className="w-full border border-slate-300 rounded-lg p-1.5"
                        >
                          {LIKELIHOOD_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500 block mb-1">
                          Keparahan Akhir (Severity)
                        </label>
                        <select
                          value={editingRecord.risiko_akhir_s || 2}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              risiko_akhir_s: Number(e.target.value),
                            })
                          }
                          className="w-full border border-slate-300 rounded-lg p-1.5"
                        >
                          {SEVERITY_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Kriteria</label>
                      <select
                        value={editingRecord.kriteria}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, kriteria: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2"
                      >
                        <option value="Safe">Safe</option>
                        <option value="Unsafe">Unsafe</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Status</label>
                      <select
                        value={editingRecord.status}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, status: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2"
                      >
                        <option value="Closed">Closed</option>
                        <option value="On Progress">On Progress</option>
                        <option value="Open">Open</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <OfficerSelector
                        label="PIC Petugas Patroli / POD"
                        value={editingRecord.pic || ''}
                        onChange={(val) => setEditingRecord({ ...editingRecord, pic: val })}
                        officersList={officers}
                        placeholder="Klik 'Pilih dari Pleton (Ceklis)' untuk memilih anggota regu..."
                      />
                    </div>
                  </div>
                </>
                );
              })()}

              {/* PELUMPUHAN FORM */}
              {moduleKey === 'pelumpuhan' && (
                <>
                  {/* Warning banner jika data belum lengkap */}
                  {(editingRecord.perlu_dilengkapi ||
                    !editingRecord.metode ||
                    editingRecord.metode === 'Perlu dilengkapi' ||
                    !editingRecord.status_akhir ||
                    editingRecord.status_akhir === 'Perlu dilengkapi') && (
                    <div className="bg-amber-50 border-2 border-amber-400 rounded-xl p-3.5 space-y-1.5 shadow-xs">
                      <div className="flex items-center gap-2 text-amber-950 font-bold text-xs">
                        <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                        <span>Data Pelumpuhan Perlu Dilengkapi (Metode Alat &amp; Status Akhir Satwa)</span>
                      </div>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        Data ini terindikasi memiliki tindakan eliminasi/penangkapan fisik satwa, namun metode alat atau status akhir penanganan belum lengkap. Silakan pilih metode dan status akhir di bawah agar berstatus <b>Lengkap</b>.
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Shift Dinas *</label>
                      <select
                        value={normalizeShift(editingRecord.shift)}
                        onChange={(e) => setEditingRecord({ ...editingRecord, shift: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs font-medium"
                      >
                        {SHIFT_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Regu / Pleton</label>
                      <select
                        value={editingRecord.pleton || 'Pleton Alpha'}
                        onChange={(e) => setEditingRecord({ ...editingRecord, pleton: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs font-bold text-slate-900"
                      >
                        {DEFAULT_PLETON_LIST.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Jenis Patroli *</label>
                      <select
                        value={editingRecord.jenis_patroli || 'Patroli Awal'}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, jenis_patroli: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs font-medium"
                      >
                        <option value="Patroli Awal">Patroli Awal</option>
                        <option value="Patroli Akhir">Patroli Akhir</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        Lokasi / Zona Bandara *
                      </label>
                      <input
                        type="text"
                        required
                        list="airport-zones-list"
                        placeholder="Contoh: Drainase Perimeter Runway 25L"
                        value={editingRecord.lokasi || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, lokasi: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                      />
                      <datalist id="airport-zones-list">
                        {AIRPORT_ZONES.map((z) => (
                          <option key={z} value={z} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {/* Klasifikasi 6 Zona Operasional CGK */}
                  <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="font-bold text-[#263238] block mb-1">
                        Zona Operasional (Area, bukan risiko)
                      </label>
                      <select
                        value={editingRecord.zone_id || ''}
                        onChange={(e) => {
                          const zid = (e.target.value || undefined) as OperationalZoneId | undefined;
                          const meta = zid ? getOperationalZoneMeta(zid) : UNASSIGNED_ZONE_META;
                          setEditingRecord({
                            ...editingRecord,
                            zone_id: zid,
                            zone_name: zid ? meta.zone_name : undefined,
                            subarea_id: undefined,
                            subarea_name: undefined,
                          });
                        }}
                        className="w-full border border-[#E5E7EB] rounded-lg p-1.5 bg-white font-semibold text-[#263238]"
                      >
                        <option value="">Otomatis dari Lokasi ({resolveRecordPrimaryZone(editingRecord, operationalZonePolygons).zone_name})</option>
                        {OPERATIONAL_ZONES_CATALOG.map((z) => (
                          <option key={z.zone_id} value={z.zone_id}>
                            {z.zone_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-[#263238] block mb-1">Subarea Operasional (Opsional)</label>
                      <select
                        value={editingRecord.subarea_id || ''}
                        onChange={(e) => {
                          const subId = e.target.value;
                          const activeZ = editingRecord.zone_id || resolveRecordPrimaryZone(editingRecord, operationalZonePolygons).zone_id;
                          const subs = getSubareasForZone(activeZ);
                          const found = subs.find((s) => s.subarea_id === subId);
                          setEditingRecord({
                            ...editingRecord,
                            subarea_id: found?.subarea_id,
                            subarea_name: found?.subarea_name,
                          });
                        }}
                        className="w-full border border-[#E5E7EB] rounded-lg p-1.5 bg-white text-[#263238]"
                      >
                        <option value="">— Pilih Subarea —</option>
                        {getSubareasForZone(
                          editingRecord.zone_id ||
                            resolveRecordPrimaryZone(editingRecord, operationalZonePolygons).zone_id
                        ).map((s) => (
                          <option key={s.subarea_id} value={s.subarea_id}>
                            {s.subarea_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* MULTI-SPECIES SECTION */}
                  <div className="bg-amber-50/70 p-4 rounded-xl border border-amber-300/80 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200/80 pb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">
                            Ragam Spesies Satwa yang Dilumpuhkan (Dalam 1 Sesi Patroli)
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-200 text-amber-950 border border-amber-300">
                            Multi-Spesies
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Mencatat beberapa ragam jenis satwa liar sekaligus dalam satu kegiatan patroli (Awal / Akhir dinas)
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700">Total Akumulasi:</span>
                        <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-amber-500 text-slate-950 shadow-xs">
                          {editingRecord.item_satwa?.reduce((acc: number, it: any) => acc + (Number(it.jumlah) || 1), 0) || editingRecord.jumlah || 1} Ekor
                        </span>
                        <span className="text-[11px] text-slate-500">
                          ({editingRecord.item_satwa?.length || 1} jenis)
                        </span>
                      </div>
                    </div>

                    {/* Quick Add Preset Buttons */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-600">
                        Pilih Cepat Satwa Liar Bandara (Klik untuk Menambah):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {['BIAWAK', 'ULAR KOBRA', 'KUCING LIAR', 'GARANGAN', 'BURUNG HANTU (TYTO ALBA)', 'TIKUS GOT', 'ULAR PITON', 'MUSANG'].map((spName) => (
                          <button
                            key={spName}
                            type="button"
                            onClick={() => {
                              const items = [...(editingRecord.item_satwa || [])];
                              const existIdx = items.findIndex(
                                (it) => it.jenis_satwa?.toUpperCase() === spName.toUpperCase()
                              );
                              if (existIdx >= 0) {
                                items[existIdx] = {
                                  ...items[existIdx],
                                  jumlah: (Number(items[existIdx].jumlah) || 1) + 1,
                                };
                              } else {
                                items.push({
                                  jenis_satwa: spName,
                                  jumlah: 1,
                                  metode: spName.includes('ULAR')
                                    ? 'Snake Hook & Karung Rescue'
                                    : spName.includes('KUCING') || spName.includes('GARANGAN')
                                    ? 'Kandang Perangkap (Box Trap)'
                                    : 'Snare Pole (Tongkat Jerat)',
                                });
                              }
                              const tot = items.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0);
                              setEditingRecord({ ...editingRecord, item_satwa: items, jumlah: tot });
                            }}
                            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white hover:bg-amber-100/80 text-slate-800 border border-amber-300 transition flex items-center gap-1 shadow-2xs cursor-pointer"
                          >
                            <Plus className="w-3 h-3 text-amber-600" />
                            <span>{spName}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* List of Species Items */}
                    <div className="space-y-2.5">
                      {(editingRecord.item_satwa || [{ jenis_satwa: 'BIAWAK', jumlah: 1, metode: 'Snare Pole' }]).map((item: any, idx: number) => (
                        <div
                          key={idx}
                          className="bg-white p-3 rounded-lg border border-amber-200/90 shadow-xs grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                        >
                          <div className="sm:col-span-5">
                            <label className="text-[11px] font-bold text-slate-700 block mb-1">
                              Jenis Satwa Liar #{idx + 1} *
                            </label>
                            <div className="relative">
                              <input
                                type="text"
                                required
                                list="pelumpuhan-species-list"
                                placeholder="Ketik atau pilih satwa..."
                                value={item.jenis_satwa || ''}
                                onChange={(e) => {
                                  const items = [...(editingRecord.item_satwa || [])];
                                  items[idx] = { ...items[idx], jenis_satwa: e.target.value };
                                  setEditingRecord({ ...editingRecord, item_satwa: items });
                                }}
                                className="w-full border border-slate-300 rounded-lg p-1.5 text-xs font-bold text-slate-900 bg-white"
                              />
                            </div>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="text-[11px] font-bold text-slate-700 block mb-1">
                              Jumlah (Ekor) *
                            </label>
                            <input
                              type="number"
                              min="1"
                              required
                              value={item.jumlah ?? 1}
                              onChange={(e) => {
                                const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                                const items = [...(editingRecord.item_satwa || [])];
                                items[idx] = { ...items[idx], jumlah: val };
                                const tot = items.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0);
                                setEditingRecord({ ...editingRecord, item_satwa: items, jumlah: tot });
                              }}
                              className="w-full border border-amber-300 rounded-lg p-1.5 text-xs font-black text-amber-950 bg-amber-50/50 text-center"
                            />
                          </div>

                          <div className="sm:col-span-4">
                            <label className="text-[11px] font-bold text-slate-700 block mb-1">
                              Metode Penangkapan &amp; Alat
                            </label>
                            <input
                              type="text"
                              list="metode-pelumpuhan-list"
                              placeholder="Contoh: Senapan Angin berperedam, snare pole..."
                              value={item.metode || ''}
                              onChange={(e) => {
                                const items = [...(editingRecord.item_satwa || [])];
                                items[idx] = { ...items[idx], metode: e.target.value };
                                setEditingRecord({ ...editingRecord, item_satwa: items });
                              }}
                              className="w-full border border-slate-300 rounded-lg p-1.5 text-xs text-slate-800 font-medium"
                            />
                            <div className="flex flex-wrap gap-1 mt-1">
                              {[
                                { label: '🎯 Senapan Angin Berperedam', val: 'Senapan Angin (Air Rifle Berperedam)' },
                                { label: '🎯 Senapan PCP 4.5mm', val: 'Senapan Angin PCP Kaliber 4.5mm' },
                                { label: '🎯 Pengusiran Akustik', val: 'Senapan Angin - Pengusiran Akustik (Non-Lethal)' },
                                { label: '🪤 Snare Pole', val: 'Snare Pole (Tongkat Jerat)' },
                                { label: '🐍 Snake Hook', val: 'Snake Hook & Karung Rescue' },
                                { label: '📦 Box Trap', val: 'Kandang Perangkap (Box Trap)' },
                                { label: '🕸️ Jaring Rescue', val: 'Jaring Rescue (Hand Net)' },
                              ].map((mQuick) => (
                                <button
                                  key={mQuick.label}
                                  type="button"
                                  onClick={() => {
                                    const items = [...(editingRecord.item_satwa || [])];
                                    items[idx] = { ...items[idx], metode: mQuick.val };
                                    setEditingRecord({ ...editingRecord, item_satwa: items });
                                  }}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border transition cursor-pointer ${
                                    item.metode === mQuick.val
                                      ? 'bg-amber-500 text-slate-950 border-amber-600 font-bold'
                                      : 'bg-white hover:bg-amber-100/60 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {mQuick.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="sm:col-span-1 flex justify-end">
                            {(editingRecord.item_satwa || []).length > 1 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const items = [...(editingRecord.item_satwa || [])];
                                  items.splice(idx, 1);
                                  const tot = items.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0);
                                  setEditingRecord({ ...editingRecord, item_satwa: items, jumlah: tot });
                                }}
                                className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 transition border border-red-200"
                                title="Hapus satwa ini"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ) : (
                              <div className="w-8" />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const items = [...(editingRecord.item_satwa || [])];
                        items.push({
                          jenis_satwa: '',
                          jumlah: 1,
                          metode: 'Senapan Angin (Air Rifle Berperedam)',
                        });
                        const tot = items.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0);
                        setEditingRecord({ ...editingRecord, item_satwa: items, jumlah: tot });
                      }}
                      className="w-full py-2 px-3 border border-dashed border-amber-400 hover:border-amber-600 bg-white hover:bg-amber-100/50 text-amber-900 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>+ Tambah Ragam Spesies Satwa Lainnya ke Sesi Patroli Ini</span>
                    </button>

                    <datalist id="pelumpuhan-species-list">
                      {SPECIES_LIST.map((sp) => (
                        <option key={sp} value={sp} />
                      ))}
                    </datalist>
                    <datalist id="metode-pelumpuhan-list">
                      {METODE_PENANGANAN_OPTIONS.flatMap((cat) => cat.items).map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                      <option value="Penangkapan Fisik Manual & Sarung Tangan Tebal" />
                      <option value="Pencegahan Kimia / Pengusiran Relokasi" />
                    </datalist>
                  </div>

                  {/* METODE & STATUS AKHIR SELECTIVE LETHAL */}
                  <div className="bg-amber-50/70 border border-amber-300/80 rounded-xl p-3.5 space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-amber-600" />
                        <span>Parameter Wajib Pelumpuhan / Selective Lethal:</span>
                      </span>
                      {(!editingRecord.perlu_dilengkapi &&
                        editingRecord.metode &&
                        editingRecord.metode !== 'Perlu dilengkapi' &&
                        editingRecord.status_akhir &&
                        editingRecord.status_akhir !== 'Perlu dilengkapi') ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] border border-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Status: Lengkap</span>
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-900 font-bold text-[10px] border border-amber-400 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 text-amber-700" />
                          <span>Status: Perlu Dilengkapi</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-800 block mb-1">
                          Metode Alat Pelumpuhan Utama *
                        </label>
                        <input
                          type="text"
                          list="metode-pelumpuhan-list"
                          placeholder="Pilih atau ketik metode penanganan..."
                          value={editingRecord.metode || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditingRecord({
                              ...editingRecord,
                              metode: val,
                              perlu_dilengkapi: (!val || val === 'Perlu dilengkapi' || !editingRecord.status_akhir || editingRecord.status_akhir === 'Perlu dilengkapi'),
                            });
                          }}
                          className={`w-full border rounded-lg p-2 text-xs font-semibold ${
                            !editingRecord.metode || editingRecord.metode === 'Perlu dilengkapi'
                              ? 'border-amber-400 bg-amber-50 text-amber-950'
                              : 'border-slate-300 bg-white text-slate-900'
                          }`}
                        />
                        
                        {/* Grouped Quick Select Buttons */}
                        <div className="space-y-1.5 mt-2">
                          <div className="bg-amber-100/60 p-1.5 rounded-lg border border-amber-300/80">
                            <span className="text-[10px] font-black text-amber-950 block mb-1 flex items-center gap-1">
                              <span>🎯</span>
                              <span>Metode Senapan Angin (Air Rifle SKEP/ICAO):</span>
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {[
                                'Senapan Angin (Air Rifle Berperedam)',
                                'Senapan Angin PCP Kaliber 4.5mm',
                                'Senapan Angin - Selective Lethal Control',
                                'Senapan Angin - Pengusiran Akustik (Non-Lethal)',
                                'Senapan Angin Teleskopik Target Jarak Jauh',
                              ].map((mOpt) => (
                                <button
                                  key={mOpt}
                                  type="button"
                                  onClick={() => {
                                    setEditingRecord({
                                      ...editingRecord,
                                      metode: mOpt,
                                      perlu_dilengkapi: (!editingRecord.status_akhir || editingRecord.status_akhir === 'Perlu dilengkapi'),
                                    });
                                  }}
                                  className={`px-2 py-0.5 rounded text-[10px] font-medium border transition cursor-pointer ${
                                    editingRecord.metode === mOpt
                                      ? 'bg-amber-500 text-slate-950 font-bold border-amber-600 shadow-2xs'
                                      : 'bg-white hover:bg-amber-200/80 text-amber-950 border-amber-300'
                                  }`}
                                >
                                  {mOpt}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <span className="text-[10px] font-bold text-slate-600 block mb-1">
                              🪤 Metode Tangkap Fisik & Rescue:
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {[
                                'Snare Pole (Tongkat Jerat)',
                                'Snake Hook & Karung Rescue',
                                'Kandang Perangkap (Box Trap)',
                                'Jaring Rescue (Hand Net)',
                                'Penangkapan Fisik Manual',
                              ].map((mOpt) => (
                                <button
                                  key={mOpt}
                                  type="button"
                                  onClick={() => {
                                    setEditingRecord({
                                      ...editingRecord,
                                      metode: mOpt,
                                      perlu_dilengkapi: (!editingRecord.status_akhir || editingRecord.status_akhir === 'Perlu dilengkapi'),
                                    });
                                  }}
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-medium border transition cursor-pointer ${
                                    editingRecord.metode === mOpt
                                      ? 'bg-[#79CDD0] text-[#263238] font-bold border-[#79CDD0] shadow-2xs'
                                      : 'bg-white hover:bg-[#E8F7F7] text-[#263238] border-[#E5E7EB]'
                                  }`}
                                >
                                  {mOpt}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-800 block mb-1">
                          Status Akhir Penanganan Satwa *
                        </label>
                        <input
                          type="text"
                          list="status-akhir-pelumpuhan-list"
                          placeholder="Pilih atau ketik status akhir..."
                          value={editingRecord.status_akhir || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditingRecord({
                              ...editingRecord,
                              status_akhir: val,
                              perlu_dilengkapi: (!editingRecord.metode || editingRecord.metode === 'Perlu dilengkapi' || !val || val === 'Perlu dilengkapi'),
                            });
                          }}
                          className={`w-full border rounded-lg p-2 text-xs font-semibold ${
                            !editingRecord.status_akhir || editingRecord.status_akhir === 'Perlu dilengkapi'
                              ? 'border-amber-400 bg-amber-50 text-amber-950'
                              : 'border-slate-300 bg-white text-slate-900'
                          }`}
                        />
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {[
                            'Diserahkan ke BKSDA',
                            'Dilepasliarkan / Relokasi Aman',
                            'Dimusnahkan',
                            'Ditampung Sementara',
                          ].map((sOpt) => (
                            <button
                              key={sOpt}
                              type="button"
                              onClick={() => {
                                setEditingRecord({
                                  ...editingRecord,
                                  status_akhir: sOpt,
                                  perlu_dilengkapi: (!editingRecord.metode || editingRecord.metode === 'Perlu dilengkapi'),
                                });
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-medium border transition cursor-pointer ${
                                editingRecord.status_akhir === sOpt
                                  ? 'bg-amber-500 text-slate-950 font-bold border-amber-600'
                                  : 'bg-white hover:bg-amber-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {sOpt}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <datalist id="status-akhir-pelumpuhan-list">
                      <option value="Diserahkan ke BKSDA" />
                      <option value="Dilepasliarkan / Relokasi ke Habitat Aman" />
                      <option value="Dimusnahkan" />
                      <option value="Ditampung Sementara di Kandang Karantina" />
                    </datalist>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Tindak Lanjut / Metode Penangkapan &amp; Relokasi
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Contoh: Penangkapan fisik dengan snare pole dan jaring rescue, satwa dievakuasi ke BKSDA..."
                      value={editingRecord.tindak_lanjut || ''}
                      onChange={(e) =>
                        setEditingRecord({ ...editingRecord, tindak_lanjut: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                    />
                  </div>

                  {/* 5x5 Inherent Risk Input */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                    <span className="font-bold text-slate-800 block text-xs">
                      Penilaian Risiko Sebelum Tindak Lanjut (Inherent Risk 5x5)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-slate-500 block mb-1">
                          Kemungkinan Awal (Likelihood)
                        </label>
                        <select
                          value={editingRecord.risiko_awal_p || 3}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              risiko_awal_p: Number(e.target.value),
                            })
                          }
                          className="w-full border border-slate-300 rounded-lg p-1.5 text-xs"
                        >
                          {LIKELIHOOD_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500 block mb-1">
                          Keparahan Awal (Severity)
                        </label>
                        <select
                          value={editingRecord.risiko_awal_s || 3}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              risiko_awal_s: Number(e.target.value),
                            })
                          }
                          className="w-full border border-slate-300 rounded-lg p-1.5 text-xs"
                        >
                          {SEVERITY_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* 5x5 Residual Risk Input */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                    <span className="font-bold text-slate-800 block text-xs">
                      Penilaian Risiko Sesudah Tindak Lanjut (Residual Risk 5x5)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-slate-500 block mb-1">
                          Kemungkinan Akhir (Likelihood)
                        </label>
                        <select
                          value={editingRecord.risiko_akhir_p || 1}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              risiko_akhir_p: Number(e.target.value),
                            })
                          }
                          className="w-full border border-slate-300 rounded-lg p-1.5 text-xs"
                        >
                          {LIKELIHOOD_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500 block mb-1">
                          Keparahan Akhir (Severity)
                        </label>
                        <select
                          value={editingRecord.risiko_akhir_s || 2}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              risiko_akhir_s: Number(e.target.value),
                            })
                          }
                          className="w-full border border-slate-300 rounded-lg p-1.5 text-xs"
                        >
                          {SEVERITY_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Kriteria</label>
                      <select
                        value={editingRecord.kriteria || 'Safe Condition'}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, kriteria: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                      >
                        <option value="Safe Condition">Safe Condition</option>
                        <option value="Unsafe Condition">Unsafe Condition</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Status Operasi</label>
                      <select
                        value={editingRecord.status || 'Closed'}
                        onChange={(e) => setEditingRecord({ ...editingRecord, status: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                      >
                        <option value="Closed">Closed</option>
                        <option value="On Progress">On Progress</option>
                        <option value="Open">Open</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <OfficerSelector
                        label="Petugas Pelaksana Evakuasi / Pelumpuhan"
                        value={editingRecord.petugas || ''}
                        onChange={(val) => setEditingRecord({ ...editingRecord, petugas: val })}
                        officersList={officers}
                        placeholder="Klik 'Pilih dari Pleton (Ceklis)' untuk memilih anggota regu..."
                      />
                    </div>
                  </div>
                </>
              )}

              {/* STRIKE FORM */}
              {moduleKey === 'strike' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Maskapai &amp; Reg</label>
                      <input
                        type="text"
                        value={editingRecord.maskapai || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, maskapai: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Tipe Pesawat</label>
                      <input
                        type="text"
                        value={editingRecord.aircraft_type || ''}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, aircraft_type: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Rute</label>
                      <input
                        type="text"
                        value={editingRecord.rute || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, rute: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Runway</label>
                      <input
                        type="text"
                        value={editingRecord.runway || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, runway: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Fase Penerbangan</label>
                      <input
                        type="text"
                        value={editingRecord.fase || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, fase: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Jenis Satwa</label>
                      <input
                        type="text"
                        value={editingRecord.jenis_satwa || ''}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, jenis_satwa: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Kerusakan pada Pesawat</label>
                      <select
                        value={editingRecord.kerusakan}
                        onChange={(e) => setEditingRecord({ ...editingRecord, kerusakan: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      >
                        <option value="No">No (Tidak ada kerusakan)</option>
                        <option value="Yes">Yes (Terdapat kerusakan)</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Sampel DNA Diambil</label>
                      <input
                        type="text"
                        value={editingRecord.jenis_sampel || ''}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, jenis_sampel: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Deskripsi Kerusakan</label>
                    <textarea
                      rows={2}
                      value={editingRecord.deskripsi_kerusakan || ''}
                      onChange={(e) =>
                        setEditingRecord({ ...editingRecord, deskripsi_kerusakan: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg p-2"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Tindakan Awal &amp; Sweep</label>
                    <textarea
                      rows={2}
                      value={editingRecord.tindakan_awal || ''}
                      onChange={(e) =>
                        setEditingRecord({ ...editingRecord, tindakan_awal: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg p-2"
                    />
                  </div>

                  <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-blue-950 text-xs flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-blue-600" />
                        <span>Koordinat GPS Kejadian (Opsional — untuk Penandaan KKOP)</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.geolocation?.getCurrentPosition((pos) => {
                            setEditingRecord({
                              ...editingRecord,
                              latitude: pos.coords.latitude,
                              longitude: pos.coords.longitude,
                            });
                          });
                        }}
                        className="px-2 py-0.5 rounded bg-blue-600 text-white font-bold text-[10px] cursor-pointer"
                      >
                        Ambil GPS
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.000001"
                        placeholder="Latitude (cth: -6.1256)"
                        value={editingRecord.latitude ?? ''}
                        onChange={(e) =>
                          setEditingRecord({
                            ...editingRecord,
                            latitude: e.target.value ? parseFloat(e.target.value) : undefined,
                          })
                        }
                        className="w-full border border-slate-300 rounded-lg p-1.5 text-xs font-mono bg-white"
                      />
                      <input
                        type="number"
                        step="0.000001"
                        placeholder="Longitude (cth: 106.6559)"
                        value={editingRecord.longitude ?? ''}
                        onChange={(e) =>
                          setEditingRecord({
                            ...editingRecord,
                            longitude: e.target.value ? parseFloat(e.target.value) : undefined,
                          })
                        }
                        className="w-full border border-slate-300 rounded-lg p-1.5 text-xs font-mono bg-white"
                      />
                    </div>
                    {(() => {
                      const zRes = resolveRecordPrimaryZone(editingRecord, operationalZonePolygons);
                      return (
                        <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-600 font-semibold">Zona Operasional Terdeteksi:</span>
                          <ZoneBadgeList zonaString="" zoneId={zRes.zone_id} maxDisplay={1} />
                        </div>
                      );
                    })()}
                  </div>

                  <div>
                    <OfficerSelector
                      label="Personel Investigasi / Wildlife Hazard"
                      value={editingRecord.personel || ''}
                      onChange={(val) => setEditingRecord({ ...editingRecord, personel: val })}
                      officersList={officers}
                      placeholder="Pilih petugas yang menginvestigasi..."
                    />
                  </div>
                </>
              )}

              {/* OCCURRENCE FORM */}
              {moduleKey === 'occurrence' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Sumber Informasi</label>
                      <input
                        type="text"
                        value={editingRecord.sumber || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, sumber: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Lokasi Hazard</label>
                      <input
                        type="text"
                        value={editingRecord.lokasi || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, lokasi: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Jenis Satwa</label>
                      <input
                        type="text"
                        value={editingRecord.jenis || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, jenis: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Jumlah</label>
                      <input
                        type="text"
                        value={editingRecord.jumlah || ''}
                        onChange={(e) => setEditingRecord({ ...editingRecord, jumlah: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Tindakan</label>
                    <textarea
                      rows={2}
                      value={editingRecord.tindakan || ''}
                      onChange={(e) => setEditingRecord({ ...editingRecord, tindakan: e.target.value })}
                      placeholder="Tindakan penanganan satwa / dispersal..."
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                    />
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      <span className="text-[10px] text-slate-400 font-bold self-center mr-1">Preset Tindakan:</span>
                      {[
                        '🎯 Penanganan Selective Lethal Senapan Angin Berperedam',
                        '🎯 Pengusiran Akustik Senapan Angin (Non-Lethal)',
                        '🚨 Patroli Sweeping Armada & Sirene Runway',
                        '💥 Penembakan Bird Scarer Pyrotechnic',
                        '🪤 Penangkapan Fisik & Evakuasi Karung Rescue',
                      ].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => {
                            const curr = editingRecord.tindakan || '';
                            const cleanChip = chip.replace(/^[^\s]+\s/, '');
                            setEditingRecord({
                              ...editingRecord,
                              tindakan: curr ? `${curr}. ${cleanChip}.` : `${cleanChip}.`,
                            });
                          }}
                          className="px-2 py-0.5 rounded text-[10px] bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 border border-slate-200 transition"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Hasil Tindakan</label>
                    <textarea
                      rows={2}
                      value={editingRecord.hasil || ''}
                      onChange={(e) => setEditingRecord({ ...editingRecord, hasil: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg p-2"
                    />
                  </div>

                  <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-blue-950 text-xs flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-blue-600" />
                        <span>Koordinat GPS Hazard (Opsional — untuk Penandaan KKOP)</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.geolocation?.getCurrentPosition((pos) => {
                            setEditingRecord({
                              ...editingRecord,
                              latitude: pos.coords.latitude,
                              longitude: pos.coords.longitude,
                            });
                          });
                        }}
                        className="px-2 py-0.5 rounded bg-blue-600 text-white font-bold text-[10px] cursor-pointer"
                      >
                        Ambil GPS
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.000001"
                        placeholder="Latitude (cth: -6.1256)"
                        value={editingRecord.latitude ?? ''}
                        onChange={(e) =>
                          setEditingRecord({
                            ...editingRecord,
                            latitude: e.target.value ? parseFloat(e.target.value) : undefined,
                          })
                        }
                        className="w-full border border-slate-300 rounded-lg p-1.5 text-xs font-mono bg-white"
                      />
                      <input
                        type="number"
                        step="0.000001"
                        placeholder="Longitude (cth: 106.6559)"
                        value={editingRecord.longitude ?? ''}
                        onChange={(e) =>
                          setEditingRecord({
                            ...editingRecord,
                            longitude: e.target.value ? parseFloat(e.target.value) : undefined,
                          })
                        }
                        className="w-full border border-slate-300 rounded-lg p-1.5 text-xs font-mono bg-white"
                      />
                    </div>
                    {(() => {
                      const zRes = resolveRecordPrimaryZone(editingRecord, operationalZonePolygons);
                      return (
                        <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-600 font-semibold">Zona Operasional Terdeteksi:</span>
                          <ZoneBadgeList zonaString="" zoneId={zRes.zone_id} maxDisplay={1} />
                        </div>
                      );
                    })()}
                  </div>

                  <div>
                    <OfficerSelector
                      label="Personel Wildlife Hazard yang Menangani"
                      value={editingRecord.personel || ''}
                      onChange={(val) => setEditingRecord({ ...editingRecord, personel: val })}
                      officersList={officers}
                      placeholder="Pilih personel yang menangani..."
                    />
                  </div>
                </>
              )}

              {/* HABITAT FORM */}
              {moduleKey === 'habitat' && (
                <>
                  {/* Kategori Temuan */}
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Kategori Temuan Habitat &amp; Ancaman Sisi Udara:
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingRecord({ ...editingRecord, kategori: 'genangan_air' })
                        }
                        className={`py-2 px-2 rounded-lg border font-bold flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                          (editingRecord.kategori || 'genangan_air') === 'genangan_air'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Droplets className="w-4 h-4" />
                        <span className="text-[11px]">Genangan Air</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingRecord({ ...editingRecord, kategori: 'sarang_satwa' })
                        }
                        className={`py-2 px-2 rounded-lg border font-bold flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                          editingRecord.kategori === 'sarang_satwa'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                            : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Bird className="w-4 h-4" />
                        <span className="text-[11px]">Sarang Satwa</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingRecord({ ...editingRecord, kategori: 'vegetasi_tinggi' })
                        }
                        className={`py-2 px-2 rounded-lg border font-bold flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                          editingRecord.kategori === 'vegetasi_tinggi'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Trees className="w-4 h-4" />
                        <span className="text-[11px]">Vegetasi / Rumput</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingRecord({ ...editingRecord, kategori: 'pembuangan_sampah' })
                        }
                        className={`py-2 px-2 rounded-lg border font-bold flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                          editingRecord.kategori === 'pembuangan_sampah'
                            ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                            : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="text-[11px]">Pembuangan Sampah</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingRecord({ ...editingRecord, kategori: 'pohon_tinggi' })
                        }
                        className={`py-2 px-2 rounded-lg border font-bold flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                          editingRecord.kategori === 'pohon_tinggi'
                            ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                            : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="text-[11px]">Pohon Tinggi</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingRecord({ ...editingRecord, kategori: 'aktivitas_drone' })
                        }
                        className={`py-2 px-2 rounded-lg border font-bold flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                          editingRecord.kategori === 'aktivitas_drone'
                            ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                            : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="text-[11px]">Aktivitas Drone</span>
                      </button>
                    </div>
                  </div>

                  {/* Preset Hotspot CGK Quick Selector */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
                    <label className="font-semibold text-slate-700 block text-xs">
                      Pilih Cepat Titik Hotspot Airside Bandara Soekarno-Hatta:
                    </label>
                    <select
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        const found = CGK_AIRSIDE_PRESETS.find((p) => p.name === val);
                        if (found) {
                          setEditingRecord({
                            ...editingRecord,
                            lokasi: found.name,
                            latitude: found.lat,
                            longitude: found.lng,
                            kategori: found.type,
                            dokumentasi: editingRecord.dokumentasi || found.desc,
                          });
                        }
                      }}
                      className="w-full border border-slate-300 rounded-lg p-1.5 text-xs bg-white font-medium"
                    >
                      <option value="">-- Pilih Rekomendasi Titik Airside CGK --</option>
                      {CGK_AIRSIDE_PRESETS.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name} ({p.type === 'genangan_air' ? 'Genangan' : p.type === 'sarang_satwa' ? 'Sarang' : 'Vegetasi'})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Lokasi & Status */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        Lokasi / Sektor Runway Airside:
                      </label>
                      <input
                        type="text"
                        value={editingRecord.lokasi || ''}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, lokasi: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        Status Kondisi Temuan:
                      </label>
                      <select
                        value={editingRecord.kondisi || 'Aktif / Perlu Tindakan'}
                        onChange={(e) =>
                          setEditingRecord({ ...editingRecord, kondisi: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs bg-white font-semibold"
                      >
                        <option value="Aktif / Perlu Tindakan">Aktif / Perlu Tindakan</option>
                        <option value="Dalam Penanganan">Dalam Penanganan</option>
                        <option value="Tuntas / Kering">Tuntas / Kering</option>
                        <option value="Steril">Steril</option>
                      </select>
                    </div>
                  </div>

                  {/* Koordinat GPS (Latitude & Longitude) */}
                  <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-blue-950 text-xs flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-blue-600" />
                        <span>Titik Koordinat Geografis (GPS Sisi Udara):</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          if (!navigator.geolocation) {
                            alert('Browser Anda tidak mendukung Geolocation.');
                            return;
                          }
                          navigator.geolocation.getCurrentPosition(
                            (pos) => {
                              setEditingRecord({
                                ...editingRecord,
                                latitude: pos.coords.latitude,
                                longitude: pos.coords.longitude,
                              });
                            },
                            (err) => {
                              alert(`Gagal mengambil GPS: ${err.message}`);
                            },
                            { enableHighAccuracy: true }
                          );
                        }}
                        className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] flex items-center gap-1 cursor-pointer transition"
                        title="Ambil titik GPS dari perangkat saat ini"
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>Ambil GPS Saya</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 block mb-0.5">Latitude:</span>
                        <input
                          type="number"
                          step="0.000001"
                          value={editingRecord.latitude !== undefined ? editingRecord.latitude : ''}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              latitude: e.target.value ? parseFloat(e.target.value) : undefined,
                            })
                          }
                          placeholder="-6.125600"
                          className="w-full border border-slate-300 rounded-lg p-1.5 text-xs font-mono bg-white"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 block mb-0.5">Longitude:</span>
                        <input
                          type="number"
                          step="0.000001"
                          value={editingRecord.longitude !== undefined ? editingRecord.longitude : ''}
                          onChange={(e) =>
                            setEditingRecord({
                              ...editingRecord,
                              longitude: e.target.value ? parseFloat(e.target.value) : undefined,
                            })
                          }
                          placeholder="106.655900"
                          className="w-full border border-slate-300 rounded-lg p-1.5 text-xs font-mono bg-white"
                        />
                      </div>
                    </div>
                    {(() => {
                      const zRes = resolveRecordPrimaryZone(editingRecord, operationalZonePolygons);
                      return (
                        <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-600 font-semibold">Zona Operasional Terdeteksi:</span>
                          <ZoneBadgeList zonaString="" zoneId={zRes.zone_id} maxDisplay={1} />
                        </div>
                      );
                    })()}
                  </div>

                  {/* Luas / Jumlah */}
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Luas / Estimasi Jumlah</label>
                    <input
                      type="text"
                      value={editingRecord.luas || ''}
                      onChange={(e) => setEditingRecord({ ...editingRecord, luas: e.target.value })}
                      placeholder="Contoh: ± 150 m² atau 2 liang sarang"
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Catatan Dokumentasi &amp; Penanganan</label>
                    <textarea
                      rows={3}
                      value={editingRecord.dokumentasi || ''}
                      onChange={(e) =>
                        setEditingRecord({ ...editingRecord, dokumentasi: e.target.value })
                      }
                      placeholder="Deskripsikan kondisi genangan, kedalaman air, atau penutupan sarang satwa..."
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                    />
                  </div>

                  <div>
                    <OfficerSelector
                      label="Personel Petugas Monitoring Vegetasi / Habitat"
                      value={editingRecord.personel || ''}
                      onChange={(val) => setEditingRecord({ ...editingRecord, personel: val })}
                      officersList={officers}
                      placeholder="Pilih personel yang memonitor..."
                    />
                  </div>
                </>
              )}

              {/* Attachment Uploader (Image / PDF) */}
              <div className="pt-2 border-t border-slate-200">
                <AttachmentUploader
                  label={
                    moduleKey === 'harian'
                      ? 'Dokumentasi Lampiran Kegiatan Harian (Foto Temuan Lapangan / Berita Acara PDF)'
                      : moduleKey === 'strike'
                      ? 'Dokumentasi Lampiran Wildlife Strike (Foto Bangkai Satwa / Kerusakan Pesawat / Berita Acara PDF)'
                      : moduleKey === 'occurrence'
                      ? 'Dokumentasi Lampiran Wildlife Occurrence (Foto Pengamatan Satwa / Notulensi ATC PDF)'
                      : moduleKey === 'habitat'
                      ? 'Dokumentasi Lampiran Habitat Management (Foto Lokasi Vegetasi / Genangan Air / Peta PDF)'
                      : 'Dokumentasi Lampiran (Foto Satwa / Berita Acara PDF)'
                  }
                  attachmentUrl={editingRecord.lampiran}
                  attachmentName={editingRecord.lampiran_nama}
                  attachmentType={editingRecord.lampiran_tipe}
                  attachmentSize={editingRecord.lampiran_ukuran}
                  caption={editingRecord.lampiran_keterangan}
                  onChange={(data) =>
                    setEditingRecord((prev: any) => ({
                      ...prev,
                      lampiran: data.lampiran,
                      lampiran_nama: data.lampiran_nama,
                      lampiran_tipe: data.lampiran_tipe,
                      lampiran_ukuran: data.lampiran_ukuran,
                      lampiran_keterangan: data.lampiran_keterangan,
                    }))
                  }
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between gap-2 pt-4 border-t border-[#E5E7EB] flex-wrap">
                {editingRecord && (
                  <button
                    type="button"
                    onClick={() => {
                      setSinglePrintRecord({
                        record: {
                          ...editingRecord,
                          nomor: editingRecord.nomor || getActivityDocSequentialNumber(moduleKey, editingRecord, 0),
                        },
                        index: 0,
                      });
                    }}
                    className="px-3 py-2 rounded-xl border border-[#A2C02F]/60 bg-[#F2F7E8] hover:bg-[#A2C02F]/30 text-[#4A5D0E] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    title="Cetak Berita Acara & Laporan PDF Resmi untuk kegiatan ini"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#4A5D0E]" />
                    <span>Cetak PDF Kegiatan Ini</span>
                  </button>
                )}

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-[#64748B] hover:bg-[#F5F7F9] font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold transition shadow-xs cursor-pointer"
                  >
                    Simpan Data
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox / Document Viewer for Attachments */}
      {viewerData && (
        <AttachmentViewerModal
          isOpen={Boolean(viewerData)}
          onClose={() => setViewerData(null)}
          attachmentUrl={viewerData.url}
          fileName={viewerData.name}
          fileType={viewerData.type}
          fileSize={viewerData.size}
          caption={viewerData.caption}
          title={viewerData.title}
        />
      )}

      {/* Single Activity PDF Print Modal with Officer Duty Validation */}
      {singlePrintRecord && (
        <SingleActivityPdfModal
          isOpen={Boolean(singlePrintRecord)}
          onClose={() => setSinglePrintRecord(null)}
          record={singlePrintRecord.record}
          moduleKey={moduleKey}
          indexInPeriod={singlePrintRecord.index}
          officersList={officers}
          activeMonth={activeMonth}
          currentUserProfile={currentUserProfile}
        />
      )}
    </div>
  );
};

const RiskBadge: React.FC<{ text: string }> = ({ text }) => {
  if (!text) return <span>-</span>;
  const score = parseInt(text, 10);
  if (isNaN(score)) return <span>{text}</span>;
  const info = getRiskLevelInfo(score);

  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border"
      style={{
        backgroundColor: info.bgColor,
        color: info.color,
        borderColor: info.borderColor,
      }}
    >
      {text}
    </span>
  );
};

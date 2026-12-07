import React, { useState, useMemo, useEffect } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  CheckCircle2,
  History,
  Database,
  MapPin,
  TableProperties,
  Plus,
  Search,
  Feather,
  Edit2,
  Trash2,
  Lock,
  X,
  Info,
  ChevronDown,
  ChevronUp,
  Moon,
  Sun,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Award,
  Activity,
  Calendar,
  Clock,
  Printer,
  FileSpreadsheet,
  Shield,
  ShieldCheck,
  User,
  Users,
  Send,
  RotateCcw,
  AlertTriangle,
  Compass,
  Upload,
  Download,
  Filter,
  Eye,
  Check,
  Sparkles,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import {
  BirdSpecies,
  MonitoringLocation,
  PatrolSession,
  BirdObservationItem,
  UserRole,
  PatrolReportStatus,
  PopulasiBurungRecord,
  KegiatanHarian,
  PetugasWildlife,
  BirdPatrolAuditLog,
  calculateObservationDelta,
  generatePatrolReportNumber,
  normalizePopulasiCounts,
  ADMIN_EMAIL,
  isReportSubmittedOrApproved,
  OperationalZoneId,
  OperationalZonePolygon,
} from '../types';
import {
  INITIAL_BIRD_SPECIES,
  INITIAL_MONITORING_LOCATIONS,
  INITIAL_SIMULATION_SESSIONS,
} from '../data/seedBirdMonitoringData';
import {
  exportPatrolSessionToPdf,
  exportPatrolSessionToExcel,
  exportPatrolSummaryToExcel,
  formatDayDateIndo,
} from '../utils/birdPatrolReportExporter';
import {
  exportPopulasiToExcel,
  exportPopulasiToPdf,
} from '../utils/pageExportHandler';
import {
  dailySpeciesCount,
  getDailySpeciesSourceInfo,
  formatMonthYear,
  isDateInMonth,
} from '../utils/calculations';
import {
  OPERATIONAL_ZONES_CATALOG,
  UNASSIGNED_ZONE_META,
  getOperationalZoneMeta,
  resolveRecordPrimaryZone,
} from '../utils/operationalZones';
import { ZoneBadgeList } from './ZoneBadgeList';

interface BirdPopulationViewProps {
  records: PopulasiBurungRecord[];
  harianRecords?: KegiatanHarian[];
  activeMonth: string;
  isAdmin?: boolean;
  verifiedUserRole?: UserRole;
  currentUserName?: string;
  currentUserPleton?: string;
  currentUserUid?: string;
  onMonthChange?: (month: string) => void;
  onSaveRecord: (record: PopulasiBurungRecord) => void;
  onDeleteRecord: (id: string) => void;
  onBlockedDelete?: (msg?: string) => void;
  onSyncAllFromHarian?: () => void;
  patrolSessions?: PatrolSession[];
  birdSpecies?: BirdSpecies[];
  monitoringLocations?: MonitoringLocation[];
  birdAuditLogs?: BirdPatrolAuditLog[];
  onSavePatrolSession?: (session: PatrolSession) => void;
  onDeletePatrolSession?: (id: string) => void;
  onSaveBirdSpecies?: (species: BirdSpecies) => void;
  onSaveMonitoringLocation?: (location: MonitoringLocation) => void;
  officers?: PetugasWildlife[];
  onToggleAdminMode?: (enabled?: boolean) => void;
  operationalZonePolygons?: OperationalZonePolygon[];
}

export const BirdPopulationView: React.FC<BirdPopulationViewProps> = ({
  records = [],
  harianRecords = [],
  activeMonth,
  isAdmin = false,
  verifiedUserRole,
  currentUserName = '',
  currentUserPleton = '',
  currentUserUid = '',
  onMonthChange,
  onSaveRecord,
  onDeleteRecord,
  onBlockedDelete,
  onSyncAllFromHarian,
  patrolSessions: propPatrolSessions,
  birdSpecies: propBirdSpecies,
  monitoringLocations: propMonitoringLocations,
  birdAuditLogs: propAuditLogs,
  onSavePatrolSession,
  onDeletePatrolSession,
  onSaveBirdSpecies,
  onSaveMonitoringLocation,
  officers = [],
  operationalZonePolygons = [],
}) => {
  // Navigation Sub-tab
  const [activeSubTab, setActiveSubTab] = useState<
    'dashboard' | 'pengamatan-awal' | 'pengamatan-akhir' | 'riwayat' | 'master-spesies' | 'master-lokasi' | 'matriks-bulanan'
  >('dashboard');

  // Verified server/profile role (no client-side escalation toggle)
  const userRole: UserRole = verifiedUserRole || (isAdmin ? 'admin' : 'petugas');
  const isEffectiveAdmin = isAdmin || userRole === 'admin';

  // Local fallback states if not bound from props
  const [localSessions, setLocalSessions] = useState<PatrolSession[]>(
    propPatrolSessions || []
  );
  const [localSpecies, setLocalSpecies] = useState<BirdSpecies[]>(
    propBirdSpecies && propBirdSpecies.length > 0 ? propBirdSpecies : INITIAL_BIRD_SPECIES
  );
  const [localLocations, setLocalLocations] = useState<MonitoringLocation[]>(
    propMonitoringLocations && propMonitoringLocations.length > 0 ? propMonitoringLocations : INITIAL_MONITORING_LOCATIONS
  );
  const [localAuditLogs, setLocalAuditLogs] = useState<BirdPatrolAuditLog[]>(propAuditLogs || []);

  // Synchronize when prop changes
  useEffect(() => {
    if (propPatrolSessions !== undefined) {
      setLocalSessions(propPatrolSessions);
    }
  }, [propPatrolSessions]);

  useEffect(() => {
    if (propBirdSpecies && propBirdSpecies.length > 0) {
      setLocalSpecies(propBirdSpecies);
    }
  }, [propBirdSpecies]);

  useEffect(() => {
    if (propMonitoringLocations && propMonitoringLocations.length > 0) {
      setLocalLocations(propMonitoringLocations);
    }
  }, [propMonitoringLocations]);

  // Only Administrators may auto-restore simulation reference date if missing
  useEffect(() => {
    if (!isEffectiveAdmin) return;
    const has28Sept = localSessions.some((s) => s.tanggal === '2026-09-28');
    if (!has28Sept) {
      const sept28Session = INITIAL_SIMULATION_SESSIONS.find((s) => s.tanggal === '2026-09-28');
      if (sept28Session) {
        const next = [sept28Session, ...localSessions];
        setLocalSessions(next);
        if (onSavePatrolSession) onSavePatrolSession(sept28Session);
      }
    }
  }, [isEffectiveAdmin, localSessions, onSavePatrolSession]);

  // Current real-time clock in WIB
  const [currentWibTime, setCurrentWibTime] = useState<string>('');
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentWibTime(
        now.toLocaleTimeString('id-ID', {
          timeZone: 'Asia/Jakarta',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }) + ' WIB'
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Preview / Export Modal
  const [previewSession, setPreviewSession] = useState<PatrolSession | null>(null);

  // Return for correction modal
  const [returningSession, setReturningSession] = useState<PatrolSession | null>(null);
  const [correctionReasonInput, setCorrectionReasonInput] = useState<string>('');

  // Revision modal
  const [revisingSession, setRevisingSession] = useState<PatrolSession | null>(null);
  const [revisionReasonInput, setRevisionReasonInput] = useState<string>('');

  // Delete Patrol Session modal
  const [sessionToDelete, setSessionToDelete] = useState<PatrolSession | null>(null);

  // Delete Monthly Matrix Record modal
  const [recordToDelete, setRecordToDelete] = useState<PopulasiBurungRecord | null>(null);

  // -------------------------------------------------------------
  // FORMULIR PENGAMATAN AWAL STATE
  // -------------------------------------------------------------
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  const [formAwalDate, setFormAwalDate] = useState<string>(todayStr);
  const [formAwalPleton, setFormAwalPleton] = useState<string>(() => currentUserPleton || 'Pleton Alpha');
  const [formAwalDinas, setFormAwalDinas] = useState<string>('Dinas Pagi');
  const [formAwalMulai, setFormAwalMulai] = useState<string>('08:00');
  const [formAwalWaktuObs, setFormAwalWaktuObs] = useState<string>('08:30');
  const [formAwalPod, setFormAwalPod] = useState<string>(() => currentUserName || '');
  const [formAwalKendaraan, setFormAwalKendaraan] = useState<string>('WHMU 4x4 Patrol Unit 01 (Rigid Lightbar & VHF Radio)');
  const [formAwalLokasiId, setFormAwalLokasiId] = useState<string>(localLocations[0]?.id || 'loc-grid-07l-n1');

  useEffect(() => {
    if (currentUserPleton) {
      setFormAwalPleton((prev) => prev || currentUserPleton);
    }
    if (currentUserName) {
      setFormAwalPod((prev) => prev || currentUserName);
    }
  }, [currentUserPleton, currentUserName]);
  const [formAwalCuaca, setFormAwalCuaca] = useState<string>('Cerah Berawan');
  const [formAwalHabitat, setFormAwalHabitat] = useState<string>('Rumput runway strip dipangkas rata 10-15 cm, saluran drainase lancar.');
  
  // Table input cepat Pengamatan Awal
  interface InputAwalRow {
    species_id: string;
    nama_umum: string;
    nama_ilmiah?: string;
    kategori?: string;
    jumlah_awal: number;
    catatan_petugas: string;
  }
  const [inputAwalRows, setInputAwalRows] = useState<InputAwalRow[]>([
    {
      species_id: 'sp-blekok-sawah',
      nama_umum: 'Blekok Sawah',
      nama_ilmiah: 'Ardeola speciosa',
      kategori: 'Burung Air (Waterbirds)',
      jumlah_awal: 25,
      catatan_petugas: 'Mencari makan di shoulder rumput dekat saluran terbuka.',
    },
    {
      species_id: 'sp-kuntul-kerbau',
      nama_umum: 'Kuntul Kerbau',
      nama_ilmiah: 'Bubulcus ibis',
      kategori: 'Burung Air (Waterbirds)',
      jumlah_awal: 18,
      catatan_petugas: 'Berkelompok di grass strip sisi utara.',
    },
  ]);
  const [speciesSearchAwal, setSpeciesSearchAwal] = useState<string>('');
  const [duplicateAlert, setDuplicateAlert] = useState<string | null>(null);

  // Auto Report Number
  const currentReportNumberPreview = useMemo(() => {
    return generatePatrolReportNumber(formAwalDate, formAwalPleton, formAwalDinas);
  }, [formAwalDate, formAwalPleton, formAwalDinas]);

  // Calculate real-time total initial population
  const totalAwalCalculated = useMemo(() => {
    return inputAwalRows.reduce((sum, r) => sum + (Number(r.jumlah_awal) || 0), 0);
  }, [inputAwalRows]);

  // Helper to add species in Pengamatan Awal with anti-duplicate logic
  const handleAddSpeciesAwal = (spec: BirdSpecies) => {
    const existingIndex = inputAwalRows.findIndex((r) => r.species_id === spec.id);
    if (existingIndex !== -1) {
      // Offer merge
      const existing = inputAwalRows[existingIndex];
      setDuplicateAlert(
        `Spesies "${spec.nama_umum}" sudah ada dalam daftar dengan jumlah ${existing.jumlah_awal} ekor. Silakan perbarui jumlah di baris tersebut.`
      );
      setTimeout(() => setDuplicateAlert(null), 4000);
      return;
    }
    setInputAwalRows((prev) => [
      ...prev,
      {
        species_id: spec.id,
        nama_umum: spec.nama_umum,
        nama_ilmiah: spec.nama_ilmiah,
        kategori: spec.kategori,
        jumlah_awal: 1,
        catatan_petugas: '',
      },
    ]);
  };

  // Save Pengamatan Awal
  const handleSavePengamatanAwal = (asDraft: boolean) => {
    if (inputAwalRows.length === 0) {
      alert('Paling sedikit 1 jenis burung harus dicatat untuk membuat laporan patroli.');
      return;
    }

    const selectedLoc = localLocations.find((l) => l.id === formAwalLokasiId) || localLocations[0];
    const reportNo = generatePatrolReportNumber(formAwalDate, formAwalPleton, formAwalDinas);

    const observations: BirdObservationItem[] = inputAwalRows.map((r, idx) => ({
      id: `obs-${Date.now()}-${idx}`,
      species_id: r.species_id,
      nama_umum: r.nama_umum,
      nama_ilmiah: r.nama_ilmiah,
      kategori: r.kategori,
      jumlah_awal: r.jumlah_awal,
      jumlah_akhir: null,
      ...calculateObservationDelta(r.jumlah_awal, null),
      catatan_petugas: r.catatan_petugas,
    }));

    const locZoneAttr = resolveRecordPrimaryZone(selectedLoc, operationalZonePolygons);

    const newSession: PatrolSession = {
      id: reportNo,
      nomor_laporan: reportNo,
      tanggal: formAwalDate,
      pleton: formAwalPleton,
      dinas: formAwalDinas,
      waktu_mulai_patroli: formAwalMulai,
      waktu_pengamatan_awal: formAwalWaktuObs,
      pod_nama: formAwalPod,
      kendaraan_operasional: formAwalKendaraan,
      lokasi_id: selectedLoc.id,
      lokasi_nama: selectedLoc.nama_lokasi,
      kode_grid: selectedLoc.kode_grid,
      zona_pemantauan: selectedLoc.zona_pemantauan,
      zone_id: selectedLoc.zone_id || locZoneAttr.zone_id,
      zone_name: selectedLoc.zone_name || locZoneAttr.zone_name,
      subarea_id: selectedLoc.subarea_id || locZoneAttr.subarea_id,
      subarea_name: selectedLoc.subarea_name || locZoneAttr.subarea_name,
      operational_category: selectedLoc.operational_category || locZoneAttr.operational_category,
      kondisi_cuaca: formAwalCuaca,
      kondisi_habitat: formAwalHabitat,
      status: asDraft ? 'draft' : 'menunggu_akhir',
      total_individu_awal: totalAwalCalculated,
      total_individu_akhir: 0,
      perubahan_total: 0,
      jumlah_spesies_teramati: observations.length,
      observations,
      created_by_uid: currentUserUid || undefined,
      created_by_nama: currentUserName || formAwalPod.split(',')[0]?.trim() || 'Personel WHU',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    saveOrUpdateSession(newSession);

    // Sync to monthly peak counts table
    syncSessionToMonthlyRecord(newSession);

    alert(
      asDraft
        ? `Laporan Patroli (${reportNo}) berhasil disimpan sebagai DRAFT!`
        : `Laporan Patroli (${reportNo}) berhasil disimpan dan siap untuk Pengamatan Akhir!`
    );

    if (!asDraft) {
      setSelectedAkhirSessionId(newSession.id);
      setActiveSubTab('pengamatan-akhir');
    } else {
      setActiveSubTab('riwayat');
    }
  };

  // -------------------------------------------------------------
  // FORMULIR PENGAMATAN AKHIR STATE
  // -------------------------------------------------------------
  const [selectedAkhirSessionId, setSelectedAkhirSessionId] = useState<string>('');
  const [akhirWaktuObs, setAkhirWaktuObs] = useState<string>('17:30');
  const [akhirWaktuSelesai, setAkhirWaktuSelesai] = useState<string>('19:00');
  const [akhirCatatanKondisi, setAkhirCatatanKondisi] = useState<string>('Dispersal aktif menggunakan sirine dan laser hijau berhasil menghalau sebagian besar kawanan burung keluar perimeter.');
  const [akhirObservations, setAkhirObservations] = useState<BirdObservationItem[]>([]);

  // Eligible sessions for Pengamatan Akhir
  const eligibleAkhirSessions = useMemo(() => {
    return localSessions.filter(
      (s) => s.status === 'draft' || s.status === 'menunggu_akhir' || s.status === 'dikembalikan'
    );
  }, [localSessions]);

  // Load session into Pengamatan Akhir when selected
  useEffect(() => {
    if (!selectedAkhirSessionId && eligibleAkhirSessions.length > 0) {
      setSelectedAkhirSessionId(eligibleAkhirSessions[0].id);
    }
  }, [eligibleAkhirSessions, selectedAkhirSessionId]);

  const activeAkhirSession = useMemo(() => {
    return localSessions.find((s) => s.id === selectedAkhirSessionId) || null;
  }, [localSessions, selectedAkhirSessionId]);

  useEffect(() => {
    if (activeAkhirSession) {
      setAkhirWaktuObs(activeAkhirSession.waktu_pengamatan_akhir || '17:30');
      setAkhirWaktuSelesai(activeAkhirSession.waktu_selesai_patroli || '19:00');
      setAkhirCatatanKondisi(
        activeAkhirSession.kondisi_habitat ||
          'Dispersal aktif patroli berhasil menurunkan populasi teramati.'
      );
      // Initialize observations
      setAkhirObservations(
        activeAkhirSession.observations.map((obs) => ({
          ...obs,
          jumlah_akhir: obs.jumlah_akhir !== null ? obs.jumlah_akhir : obs.jumlah_awal, // default match initial or kept
          ...calculateObservationDelta(
            obs.jumlah_awal,
            obs.jumlah_akhir !== null ? obs.jumlah_akhir : obs.jumlah_awal
          ),
        }))
      );
    }
  }, [activeAkhirSession]);

  // Handle count change in Pengamatan Akhir
  const handleUpdateJumlahAkhir = (obsId: string, val: number | null) => {
    setAkhirObservations((prev) =>
      prev.map((obs) => {
        if (obs.id !== obsId) return obs;
        const delta = calculateObservationDelta(obs.jumlah_awal, val);
        return {
          ...obs,
          jumlah_akhir: val,
          perubahan_jumlah: delta.perubahan_jumlah,
          persentase_perubahan: delta.persentase_perubahan,
        };
      })
    );
  };

  // Add new species at final observation
  const handleAddNewSpeciesAtFinal = (spec: BirdSpecies) => {
    const existing = akhirObservations.find((o) => o.species_id === spec.id);
    if (existing) {
      alert(`Spesies ${spec.nama_umum} sudah ada di daftar.`);
      return;
    }
    const delta = calculateObservationDelta(null, 1);
    const newItem: BirdObservationItem = {
      id: `obs-final-${Date.now()}`,
      species_id: spec.id,
      nama_umum: spec.nama_umum,
      nama_ilmiah: spec.nama_ilmiah,
      kategori: spec.kategori,
      jumlah_awal: null,
      jumlah_akhir: 1,
      is_new_at_final: true,
      perubahan_jumlah: delta.perubahan_jumlah,
      persentase_perubahan: delta.persentase_perubahan,
      catatan_petugas: 'Baru teramati pada patroli akhir.',
    };
    setAkhirObservations((prev) => [...prev, newItem]);
  };

  // Totals in Pengamatan Akhir
  const akhirTotalAwal = useMemo(() => {
    return akhirObservations.reduce((sum, o) => sum + (Number(o.jumlah_awal) || 0), 0);
  }, [akhirObservations]);

  const akhirTotalAkhir = useMemo(() => {
    return akhirObservations.reduce((sum, o) => sum + (Number(o.jumlah_akhir) || 0), 0);
  }, [akhirObservations]);

  const akhirPerubahanTotal = akhirTotalAkhir - akhirTotalAwal;

  // Save Pengamatan Akhir
  const handleSavePengamatanAkhir = (toSubmit: boolean) => {
    if (!activeAkhirSession) {
      alert('Pilih laporan patroli terlebih dahulu.');
      return;
    }

    // Verify all species have final count
    const hasUnfilled = akhirObservations.some((o) => o.jumlah_akhir === null);
    if (hasUnfilled && toSubmit) {
      const confirmProceed = confirm(
        'Terdapat jenis burung yang belum diisi jumlah akhirnya. Apakah Anda ingin menganggap yang belum diisi sebagai NIHIL (0) ekor?'
      );
      if (!confirmProceed) return;
    }

    const cleanedObservations = akhirObservations.map((o) => {
      const akhirVal = o.jumlah_akhir !== null ? o.jumlah_akhir : 0;
      const delta = calculateObservationDelta(o.jumlah_awal, akhirVal);
      return {
        ...o,
        jumlah_akhir: akhirVal,
        perubahan_jumlah: delta.perubahan_jumlah,
        persentase_perubahan: delta.persentase_perubahan,
      };
    });

    const updatedSession: PatrolSession = {
      ...activeAkhirSession,
      waktu_pengamatan_akhir: akhirWaktuObs,
      waktu_selesai_patroli: akhirWaktuSelesai,
      kondisi_habitat: akhirCatatanKondisi,
      status: toSubmit ? 'menunggu_verifikasi' : 'draft',
      total_individu_awal: akhirTotalAwal,
      total_individu_akhir: akhirTotalAkhir,
      perubahan_total: akhirPerubahanTotal,
      jumlah_spesies_teramati: cleanedObservations.length,
      observations: cleanedObservations,
      updated_at: new Date().toISOString(),
    };

    saveOrUpdateSession(updatedSession);
    syncSessionToMonthlyRecord(updatedSession);

    alert(
      toSubmit
        ? `Laporan Patroli (${updatedSession.nomor_laporan}) berhasil dikirim untuk Verifikasi Supervisor!`
        : `Laporan Patroli (${updatedSession.nomor_laporan}) berhasil diperbarui sebagai DRAFT.`
    );

    setActiveSubTab('riwayat');
  };

  // -------------------------------------------------------------
  // SUPERVISOR / ADMIN ACTIONS
  // -------------------------------------------------------------
  const canReviewSession = (s: PatrolSession): boolean => {
    if (isEffectiveAdmin) return true;
    if (userRole === 'supervisor') {
      return !s.pleton || !currentUserPleton || s.pleton === currentUserPleton;
    }
    return false;
  };

  const canModifyDraftSession = (s: PatrolSession): boolean => {
    if (isEffectiveAdmin) return true;
    if (userRole === 'supervisor') {
      return !s.pleton || !currentUserPleton || s.pleton === currentUserPleton;
    }
    if (isReportSubmittedOrApproved(s)) return false;
    if (s.created_by_uid && currentUserUid && s.created_by_uid !== currentUserUid) return false;
    return true;
  };

  const handleApproveSession = (session: PatrolSession) => {
    if (!canReviewSession(session)) {
      if (onBlockedDelete) {
        onBlockedDelete('Akses Ditolak: Anda hanya dapat menyetujui laporan dari pleton Anda.');
      }
      return;
    }
    const supervisorName = currentUserName
      ? `${currentUserName} (${userRole === 'admin' ? 'Administrator WHU' : 'Supervisor WHU'})`
      : 'Supervisor WHU';
    const updated: PatrolSession = {
      ...session,
      status: 'disetujui',
      verified_by_nama: supervisorName,
      verified_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    saveOrUpdateSession(updated);
    syncSessionToMonthlyRecord(updated);
    alert(`Laporan ${session.nomor_laporan} telah berhasil DISETUJUI dan berstatus RESMI.`);
  };

  const handleConfirmReturnForCorrection = () => {
    if (!returningSession) return;
    if (!canReviewSession(returningSession)) {
      setReturningSession(null);
      return;
    }
    if (!correctionReasonInput.trim()) {
      alert('Alasan koreksi wajib diisi agar petugas lapangan mengetahui perbaikan yang diperlukan.');
      return;
    }
    const updated: PatrolSession = {
      ...returningSession,
      status: 'dikembalikan',
      alasan_koreksi: correctionReasonInput.trim(),
      updated_at: new Date().toISOString(),
    };
    saveOrUpdateSession(updated);
    setReturningSession(null);
    setCorrectionReasonInput('');
    alert(`Laporan ${returningSession.nomor_laporan} telah DIKEMBALIKAN kepada petugas untuk koreksi.`);
  };

  const handleConfirmRevision = () => {
    if (!revisingSession) return;
    if (!canReviewSession(revisingSession)) {
      setRevisingSession(null);
      return;
    }
    if (!revisionReasonInput.trim()) {
      alert('Alasan revisi wajib dicatat dalam audit trail operasional.');
      return;
    }
    const updated: PatrolSession = {
      ...revisingSession,
      status: 'draft',
      alasan_koreksi: `Revisi: ${revisionReasonInput.trim()}`,
      updated_at: new Date().toISOString(),
    };
    saveOrUpdateSession(updated);
    setRevisingSession(null);
    setRevisionReasonInput('');
    alert(`Laporan ${revisingSession.nomor_laporan} dibuka kembali untuk revisi data.`);
  };

  // Helper to persist session
  const saveOrUpdateSession = (session: PatrolSession) => {
    setLocalSessions((prev) => {
      const exists = prev.some((s) => s.id === session.id);
      if (exists) {
        return prev.map((s) => (s.id === session.id ? session : s));
      }
      return [session, ...prev];
    });
    if (onSavePatrolSession) {
      onSavePatrolSession(session);
    }
  };

  // Sync session to monthly records (Peak Counts)
  const syncSessionToMonthlyRecord = (session: PatrolSession) => {
    const date = session.tanggal;
    const isMorning = session.dinas.toLowerCase().includes('pagi');

    // Find existing monthly record for this date
    const existingRec = records.find((r) => r.tanggal === date);
    const existingCounts = existingRec?.counts ? { ...existingRec.counts } : {};

    session.observations.forEach((obs) => {
      const spKey = obs.nama_umum.toUpperCase();
      const current = existingCounts[spKey] || {
        malam_awal: null,
        malam_akhir: null,
        pagi_awal: null,
        pagi_akhir: null,
      };

      if (isMorning) {
        existingCounts[spKey] = {
          ...current,
          pagi_awal: obs.jumlah_awal !== null ? obs.jumlah_awal : current.pagi_awal,
          pagi_akhir: obs.jumlah_akhir !== null ? obs.jumlah_akhir : current.pagi_akhir,
        };
      } else {
        existingCounts[spKey] = {
          ...current,
          malam_awal: obs.jumlah_awal !== null ? obs.jumlah_awal : current.malam_awal,
          malam_akhir: obs.jumlah_akhir !== null ? obs.jumlah_akhir : current.malam_akhir,
        };
      }
    });

    const newPopulasiRec: PopulasiBurungRecord = {
      id: existingRec?.id || `pop-${date.replace(/-/g, '')}`,
      tanggal: date,
      counts: normalizePopulasiCounts(existingCounts),
    };
    onSaveRecord(newPopulasiRec);
  };

  // -------------------------------------------------------------
  // MASTER SPESIES STATE & ACTIONS
  // -------------------------------------------------------------
  const [speciesSearch, setSpeciesSearch] = useState<string>('');
  const [speciesCategoryFilter, setSpeciesCategoryFilter] = useState<string>('all');
  const [isAddSpeciesModalOpen, setIsAddSpeciesModalOpen] = useState<boolean>(false);
  const [editingSpecies, setEditingSpecies] = useState<BirdSpecies | null>(null);

  const [formSpeciesNamaUmum, setFormSpeciesNamaUmum] = useState<string>('');
  const [formSpeciesNamaIlmiah, setFormSpeciesNamaIlmiah] = useState<string>('');
  const [formSpeciesNamaLokal, setFormSpeciesNamaLokal] = useState<string>('');
  const [formSpeciesKategori, setFormSpeciesKategori] = useState<string>('Burung Air (Waterbirds)');
  const [formSpeciesIsNocturnal, setFormSpeciesIsNocturnal] = useState<boolean>(false);
  const [formSpeciesCatatan, setFormSpeciesCatatan] = useState<string>('');

  const filteredSpeciesList = useMemo(() => {
    return localSpecies.filter((sp) => {
      const matchSearch =
        sp.nama_umum.toLowerCase().includes(speciesSearch.toLowerCase()) ||
        (sp.nama_ilmiah && sp.nama_ilmiah.toLowerCase().includes(speciesSearch.toLowerCase())) ||
        (sp.nama_lokal && sp.nama_lokal.toLowerCase().includes(speciesSearch.toLowerCase()));
      const matchCat =
        speciesCategoryFilter === 'all' || sp.kategori.toLowerCase().includes(speciesCategoryFilter.toLowerCase());
      return matchSearch && matchCat;
    });
  }, [localSpecies, speciesSearch, speciesCategoryFilter]);

  const handleToggleSpeciesStatus = (specId: string) => {
    setLocalSpecies((prev) =>
      prev.map((s) => {
        if (s.id !== specId) return s;
        const next = { ...s, status_aktif: !s.status_aktif };
        if (onSaveBirdSpecies) onSaveBirdSpecies(next);
        return next;
      })
    );
  };

  const handleSaveSpecies = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSpeciesNamaUmum.trim() || !formSpeciesNamaIlmiah.trim()) {
      alert('Nama umum dan nama ilmiah terverifikasi wajib diisi.');
      return;
    }

    const newOrUpdated: BirdSpecies = {
      id: editingSpecies?.id || `sp-${formSpeciesNamaUmum.toLowerCase().replace(/\s+/g, '-')}`,
      nama_umum: formSpeciesNamaUmum.trim(),
      nama_ilmiah: formSpeciesNamaIlmiah.trim(),
      nama_lokal: formSpeciesNamaLokal.trim() || undefined,
      kategori: formSpeciesKategori,
      is_nocturnal: formSpeciesIsNocturnal,
      status_aktif: editingSpecies ? editingSpecies.status_aktif : true,
      catatan_identifikasi: formSpeciesCatatan.trim() || undefined,
      createdAt: editingSpecies?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setLocalSpecies((prev) => {
      const idx = prev.findIndex((s) => s.id === newOrUpdated.id);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = newOrUpdated;
        return next;
      }
      return [...prev, newOrUpdated];
    });

    if (onSaveBirdSpecies) onSaveBirdSpecies(newOrUpdated);

    setIsAddSpeciesModalOpen(false);
    setEditingSpecies(null);
    setFormSpeciesNamaUmum('');
    setFormSpeciesNamaIlmiah('');
    setFormSpeciesNamaLokal('');
    setFormSpeciesCatatan('');
  };

  const handleOpenEditSpecies = (sp: BirdSpecies) => {
    setEditingSpecies(sp);
    setFormSpeciesNamaUmum(sp.nama_umum);
    setFormSpeciesNamaIlmiah(sp.nama_ilmiah || '');
    setFormSpeciesNamaLokal(sp.nama_lokal || '');
    setFormSpeciesKategori(sp.kategori);
    setFormSpeciesIsNocturnal(sp.is_nocturnal);
    setFormSpeciesCatatan(sp.catatan_identifikasi || '');
    setIsAddSpeciesModalOpen(true);
  };

  // -------------------------------------------------------------
  // MASTER LOKASI & GRID STATE & ACTIONS
  // -------------------------------------------------------------
  const [locationSearch, setLocationSearch] = useState<string>('');
  const [isAddLocationModalOpen, setIsAddLocationModalOpen] = useState<boolean>(false);
  const [formGridCode, setFormGridCode] = useState<string>('');
  const [formLocationName, setFormLocationName] = useState<string>('');
  const [formLocationZone, setFormLocationZone] = useState<string>('Zona 1 (Runway 07R/25L Sisi Selatan)');
  const [formLocationDesc, setFormLocationDesc] = useState<string>('');
  const [formLocationLat, setFormLocationLat] = useState<number>(-6.125);
  const [formLocationLng, setFormLocationLng] = useState<number>(106.655);

  const filteredLocationList = useMemo(() => {
    return localLocations.filter((l) => {
      return (
        l.nama_lokasi.toLowerCase().includes(locationSearch.toLowerCase()) ||
        l.kode_grid.toLowerCase().includes(locationSearch.toLowerCase()) ||
        l.zona_pemantauan.toLowerCase().includes(locationSearch.toLowerCase())
      );
    });
  }, [localLocations, locationSearch]);

  const handleSaveLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formGridCode.trim() || !formLocationName.trim()) {
      alert('Kode Grid dan Nama Lokasi wajib diisi.');
      return;
    }
    const draftLoc = {
      kode_grid: formGridCode.trim().toUpperCase(),
      nama_lokasi: formLocationName.trim(),
      zona_pemantauan: formLocationZone,
      latitude: Number(formLocationLat),
      longitude: Number(formLocationLng),
    };
    const zoneAttr = resolveRecordPrimaryZone(draftLoc, operationalZonePolygons);

    const newLoc: MonitoringLocation = {
      id: `loc-${formGridCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      kode_grid: draftLoc.kode_grid,
      nama_lokasi: draftLoc.nama_lokasi,
      zona_pemantauan: formLocationZone,
      zone_id: zoneAttr.zone_id,
      zone_name: zoneAttr.zone_name,
      subarea_id: zoneAttr.subarea_id,
      subarea_name: zoneAttr.subarea_name,
      operational_category: zoneAttr.operational_category,
      deskripsi: formLocationDesc.trim(),
      latitude: draftLoc.latitude,
      longitude: draftLoc.longitude,
      status_aktif: true,
      createdAt: new Date().toISOString(),
    };

    setLocalLocations((prev) => [newLoc, ...prev]);
    if (onSaveMonitoringLocation) onSaveMonitoringLocation(newLoc);

    setIsAddLocationModalOpen(false);
    setFormGridCode('');
    setFormLocationName('');
    setFormLocationDesc('');
  };

  // -------------------------------------------------------------
  // DASHBOARD REKAPITULASI STATE & CALCULATIONS (Section 7)
  // -------------------------------------------------------------
  const [dashFilterPleton, setDashFilterPleton] = useState<string>('all');
  const [dashFilterDinas, setDashFilterDinas] = useState<string>('all');
  const [dashFilterLokasi, setDashFilterLokasi] = useState<string>('all');
  const [dashFilterStatus, setDashFilterStatus] = useState<string>('all');

  const filteredDashboardSessions = useMemo(() => {
    return localSessions.filter((s) => {
      const matchPleton = dashFilterPleton === 'all' || s.pleton === dashFilterPleton;
      const matchDinas = dashFilterDinas === 'all' || s.dinas === dashFilterDinas;
      const matchLokasi = dashFilterLokasi === 'all' || s.lokasi_id === dashFilterLokasi;
      const matchStatus = dashFilterStatus === 'all' || s.status === dashFilterStatus;
      return matchPleton && matchDinas && matchLokasi && matchStatus;
    });
  }, [localSessions, dashFilterPleton, dashFilterDinas, dashFilterLokasi, dashFilterStatus]);

  // KPIs
  const kpiTotalAwal = useMemo(() => {
    return filteredDashboardSessions.reduce((sum, s) => sum + s.total_individu_awal, 0);
  }, [filteredDashboardSessions]);

  const kpiTotalAkhir = useMemo(() => {
    return filteredDashboardSessions.reduce((sum, s) => sum + s.total_individu_akhir, 0);
  }, [filteredDashboardSessions]);

  const kpiTotalDelta = kpiTotalAkhir - kpiTotalAwal;

  const kpiUniqueSpeciesCount = useMemo(() => {
    const set = new Set<string>();
    filteredDashboardSessions.forEach((s) => {
      s.observations.forEach((o) => set.add(o.species_id || o.nama_umum));
    });
    return set.size;
  }, [filteredDashboardSessions]);

  const kpiApprovedCount = useMemo(() => {
    return filteredDashboardSessions.filter((s) => s.status === 'disetujui').length;
  }, [filteredDashboardSessions]);

  const kpiPendingCount = useMemo(() => {
    return filteredDashboardSessions.filter(
      (s) => s.status === 'draft' || s.status === 'menunggu_akhir' || s.status === 'menunggu_verifikasi'
    ).length;
  }, [filteredDashboardSessions]);

  // Aggregate species frequency & totals for charts
  const speciesChartData = useMemo(() => {
    const map = new Map<string, { nama: string; totalAwal: number; totalAkhir: number; delta: number; count: number }>();
    filteredDashboardSessions.forEach((s) => {
      s.observations.forEach((o) => {
        const key = o.nama_umum;
        const curr = map.get(key) || { nama: key, totalAwal: 0, totalAkhir: 0, delta: 0, count: 0 };
        curr.totalAwal += o.jumlah_awal || 0;
        curr.totalAkhir += o.jumlah_akhir || 0;
        curr.delta += (o.jumlah_akhir || 0) - (o.jumlah_awal || 0);
        curr.count += 1;
        map.set(key, curr);
      });
    });
    return Array.from(map.values()).sort((a, b) => (b.totalAwal + b.totalAkhir) - (a.totalAwal + a.totalAkhir));
  }, [filteredDashboardSessions]);

  // 6 Operational Zones population summary (Area Operasional — bukan tingkat risiko)
  const zonePopulationSummary = useMemo(() => {
    const map: Record<
      OperationalZoneId,
      {
        zoneId: OperationalZoneId;
        zoneName: string;
        shortName: string;
        color: string;
        sessions: number;
        totalAwal: number;
        totalAkhir: number;
        delta: number;
        speciesMap: Map<string, number>;
      }
    > = {
      ZONA_1: {
        zoneId: 'ZONA_1',
        zoneName: OPERATIONAL_ZONES_CATALOG[0].zone_name,
        shortName: 'Zona 1',
        color: OPERATIONAL_ZONES_CATALOG[0].color,
        sessions: 0,
        totalAwal: 0,
        totalAkhir: 0,
        delta: 0,
        speciesMap: new Map(),
      },
      ZONA_2: {
        zoneId: 'ZONA_2',
        zoneName: OPERATIONAL_ZONES_CATALOG[1].zone_name,
        shortName: 'Zona 2',
        color: OPERATIONAL_ZONES_CATALOG[1].color,
        sessions: 0,
        totalAwal: 0,
        totalAkhir: 0,
        delta: 0,
        speciesMap: new Map(),
      },
      ZONA_3: {
        zoneId: 'ZONA_3',
        zoneName: OPERATIONAL_ZONES_CATALOG[2].zone_name,
        shortName: 'Zona 3',
        color: OPERATIONAL_ZONES_CATALOG[2].color,
        sessions: 0,
        totalAwal: 0,
        totalAkhir: 0,
        delta: 0,
        speciesMap: new Map(),
      },
      ZONA_4: {
        zoneId: 'ZONA_4',
        zoneName: OPERATIONAL_ZONES_CATALOG[3].zone_name,
        shortName: 'Zona 4',
        color: OPERATIONAL_ZONES_CATALOG[3].color,
        sessions: 0,
        totalAwal: 0,
        totalAkhir: 0,
        delta: 0,
        speciesMap: new Map(),
      },
      ZONA_5: {
        zoneId: 'ZONA_5',
        zoneName: OPERATIONAL_ZONES_CATALOG[4].zone_name,
        shortName: 'Zona 5',
        color: OPERATIONAL_ZONES_CATALOG[4].color,
        sessions: 0,
        totalAwal: 0,
        totalAkhir: 0,
        delta: 0,
        speciesMap: new Map(),
      },
      ZONA_6: {
        zoneId: 'ZONA_6',
        zoneName: OPERATIONAL_ZONES_CATALOG[5].zone_name,
        shortName: 'Zona 6',
        color: OPERATIONAL_ZONES_CATALOG[5].color,
        sessions: 0,
        totalAwal: 0,
        totalAkhir: 0,
        delta: 0,
        speciesMap: new Map(),
      },
      UNASSIGNED: {
        zoneId: 'UNASSIGNED',
        zoneName: UNASSIGNED_ZONE_META.zone_name,
        shortName: 'Unassigned',
        color: UNASSIGNED_ZONE_META.color,
        sessions: 0,
        totalAwal: 0,
        totalAkhir: 0,
        delta: 0,
        speciesMap: new Map(),
      },
    };

    filteredDashboardSessions.forEach((s) => {
      const res = resolveRecordPrimaryZone(s, operationalZonePolygons);
      const bucket = map[res.zone_id] || map.UNASSIGNED;
      bucket.sessions += 1;
      bucket.totalAwal += s.total_individu_awal || 0;
      bucket.totalAkhir += s.total_individu_akhir || 0;
      bucket.delta += (s.total_individu_akhir || 0) - (s.total_individu_awal || 0);
      (s.observations || []).forEach((o) => {
        const sp = o.nama_umum;
        const count = Math.max(o.jumlah_awal || 0, o.jumlah_akhir || 0);
        bucket.speciesMap.set(sp, (bucket.speciesMap.get(sp) || 0) + count);
      });
    });

    return Object.values(map)
      .filter((row) => row.zoneId !== 'UNASSIGNED' || row.sessions > 0)
      .map((row) => ({
        ...row,
        topSpecies: Array.from(row.speciesMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([nama, jumlah]) => `${nama} (${jumlah})`),
      }));
  }, [filteredDashboardSessions, operationalZonePolygons]);

  // -------------------------------------------------------------
  // TABEL MATRIKS BULANAN (PEAK COUNTS) STATE
  // -------------------------------------------------------------
  const [matrixSortOrder, setMatrixSortOrder] = useState<'asc' | 'desc'>('asc');
  const [matrixSearch, setMatrixSearch] = useState<string>('');

  const activeSpeciesNames = useMemo(() => {
    return localSpecies.filter((s) => s.status_aktif).map((s) => s.nama_umum);
  }, [localSpecies]);

  const sortedMonthlyRecords = useMemo(() => {
    return [...records]
      .filter((r) => r && r.tanggal)
      .sort((a, b) => {
        const cmp = a.tanggal.localeCompare(b.tanggal);
        return matrixSortOrder === 'asc' ? cmp : -cmp;
      });
  }, [records, matrixSortOrder]);

  return (
    <div className="flex-1 flex flex-col h-full bg-[#F5F7F9] dark:bg-slate-950 text-[#263238] overflow-hidden font-sans">
      {/* 1. TOP HEADER BANDARA OPERASIONAL & ROLE SWITCHER */}
      <div className="flex-shrink-0 bg-white dark:bg-slate-900 text-[#263238] dark:text-slate-100 px-4 sm:px-5 py-3 border-b border-[#E5E7EB] dark:border-slate-800 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E8F7F7] border border-[#79CDD0] flex items-center justify-center text-[#0E6B6E] shadow-xs">
              <Feather className="w-5 h-5 text-[#0E6B6E]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#0E6B6E] dark:text-sky-300 bg-[#E8F7F7] dark:bg-slate-800 px-2 py-0.5 rounded border border-[#79CDD0]/60 dark:border-slate-700">
                  INJOURNEY AIRPORTS
                </span>
                <span className="text-[10px] font-bold text-[#64748B] dark:text-slate-400">CGK / WIII SISI UDARA</span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50">
                  SENSUS SATWA · PEAK COUNT
                </span>
              </div>
              <h1 className="text-base font-bold text-[#263238] dark:text-white tracking-tight flex items-center gap-2">
                Sensus Satwa — Populasi Harian &amp; Bulanan (Peak Count)
              </h1>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Rekapitulasi populasi harian &amp; bulanan berdasarkan metode <strong>Peak Count</strong> dari patroli WOR • <span className="text-[#0E6B6E] font-semibold">Nokturnal: Awal Malam · Non-Nokturnal: Peak Count</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end md:self-auto">
            {/* Live WIB Clock */}
            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F5F7F9] dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700 text-xs font-mono text-[#263238] dark:text-teal-300">
              <Clock className="w-3.5 h-3.5 text-[#0E6B6E] dark:text-teal-400" />
              <span>{currentWibTime}</span>
            </div>

            {/* Verified Access Role Badge (Server/Profile Enforced) */}
            <div className="flex items-center gap-2 bg-[#F5F7F9] dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 text-xs">
              <Shield className="w-3.5 h-3.5 text-[#0E6B6E] dark:text-sky-400" />
              <span className="font-bold text-[#263238] dark:text-slate-100">
                {userRole === 'admin'
                  ? 'Administrator'
                  : userRole === 'supervisor'
                  ? 'Supervisor'
                  : 'Petugas Lapangan'}
              </span>
              {currentUserPleton && (
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-700 border border-[#E5E7EB] dark:border-slate-600 text-[10px] font-semibold text-[#0E6B6E] dark:text-[#79CDD0]">
                  {currentUserPleton}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 2. SUB-NAVIGATION TABS */}
        <div className="flex items-center gap-1.5 mt-3 pt-2.5 border-t border-[#E5E7EB] dark:border-slate-800 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveSubTab('dashboard')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeSubTab === 'dashboard'
                ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]'
                : 'text-[#64748B] dark:text-slate-300 hover:bg-[#E8F7F7]/60 dark:hover:bg-slate-800 hover:text-[#263238] border border-transparent'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            Dashboard Rekapitulasi
          </button>

          <button
            onClick={() => setActiveSubTab('pengamatan-awal')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeSubTab === 'pengamatan-awal'
                ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]'
                : 'text-[#64748B] dark:text-slate-300 hover:bg-[#E8F7F7]/60 dark:hover:bg-slate-800 hover:text-[#263238] border border-transparent'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Pengamatan Awal (Buat Laporan)
          </button>

          <button
            onClick={() => setActiveSubTab('pengamatan-akhir')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition relative cursor-pointer ${
              activeSubTab === 'pengamatan-akhir'
                ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]'
                : 'text-[#64748B] dark:text-slate-300 hover:bg-[#E8F7F7]/60 dark:hover:bg-slate-800 hover:text-[#263238] border border-transparent'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Pengamatan Akhir
            {eligibleAkhirSessions.length > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#FCB040] text-[#263238]">
                {eligibleAkhirSessions.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveSubTab('riwayat')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeSubTab === 'riwayat'
                ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]'
                : 'text-[#64748B] dark:text-slate-300 hover:bg-[#E8F7F7]/60 dark:hover:bg-slate-800 hover:text-[#263238] border border-transparent'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Riwayat &amp; Status Laporan
            <span className="ml-1 text-[11px] opacity-75">({localSessions.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('master-spesies')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeSubTab === 'master-spesies'
                ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]'
                : 'text-[#64748B] dark:text-slate-300 hover:bg-[#E8F7F7]/60 dark:hover:bg-slate-800 hover:text-[#263238] border border-transparent'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            Master Data Spesies
          </button>

          <button
            onClick={() => setActiveSubTab('master-lokasi')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeSubTab === 'master-lokasi'
                ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]'
                : 'text-[#64748B] dark:text-slate-300 hover:bg-[#E8F7F7]/60 dark:hover:bg-slate-800 hover:text-[#263238] border border-transparent'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            Lokasi &amp; Grid Pemantauan
          </button>

          <button
            onClick={() => setActiveSubTab('matriks-bulanan')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeSubTab === 'matriks-bulanan'
                ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]'
                : 'text-[#64748B] dark:text-slate-300 hover:bg-[#E8F7F7]/60 dark:hover:bg-slate-800 hover:text-[#263238] border border-transparent'
            }`}
          >
            <TableProperties className="w-3.5 h-3.5" />
            Matriks Konsolidasi Bulanan
            <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50 ml-1">
              28 Sep Aktif
            </span>
          </button>
        </div>
      </div>

      {/* 3. MAIN CONTENT CONTAINER */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        {/* SUBTAB 1: DASHBOARD REKAPITULASI */}
        {activeSubTab === 'dashboard' && (
          <div className="space-y-6 max-w-7xl mx-auto">
            {/* Operational disclaimer according to ICAO Section 7 */}
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 flex items-start gap-3 shadow-xs">
              <Info className="w-5 h-5 text-sky-600 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-sky-900 leading-relaxed">
                <span className="font-bold text-sky-950">Prinsip Evaluasi Wildlife Hazard (ICAO Doc 9137 Part 3):</span>{' '}
                Angka rekapitulasi menunjukkan jumlah individu populasi yang <strong>teramati secara visual dan instrumental</strong> oleh personel patroli di titik pemantauan saat patroli awal dan akhir, bukan estimasi total populasi burung di seluruh kawasan bandara. Perubahan negatif (penurunan) mengindikasikan efektivitas tindakan dispersal aktif dan pengusiran.
              </div>
            </div>

            {/* Filters Bar */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5" /> Filter:
                </span>
                <select
                  value={dashFilterPleton}
                  onChange={(e) => setDashFilterPleton(e.target.value)}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="all">Semua Pleton</option>
                  <option value="Pleton Alpha">Pleton Alpha</option>
                  <option value="Pleton Bravo">Pleton Bravo</option>
                  <option value="Pleton Charlie">Pleton Charlie</option>
                  <option value="Pleton Delta">Pleton Delta</option>
                </select>

                <select
                  value={dashFilterDinas}
                  onChange={(e) => setDashFilterDinas(e.target.value)}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="all">Semua Dinas</option>
                  <option value="Dinas Pagi">Dinas Pagi</option>
                  <option value="Dinas Malam">Dinas Malam</option>
                </select>

                <select
                  value={dashFilterLokasi}
                  onChange={(e) => setDashFilterLokasi(e.target.value)}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-500 max-w-xs truncate"
                >
                  <option value="all">Semua Lokasi / Grid</option>
                  {localLocations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.kode_grid} - {loc.nama_lokasi}
                    </option>
                  ))}
                </select>

                <select
                  value={dashFilterStatus}
                  onChange={(e) => setDashFilterStatus(e.target.value)}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="all">Semua Status Laporan</option>
                  <option value="disetujui">Disetujui / Selesai</option>
                  <option value="menunggu_verifikasi">Menunggu Verifikasi</option>
                  <option value="menunggu_akhir">Menunggu Pengamatan Akhir</option>
                  <option value="draft">Draft</option>
                  <option value="dikembalikan">Dikembalikan</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => exportPatrolSummaryToExcel(filteredDashboardSessions, 'Semua Sesi')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Ekspor Excel Rekapitulasi
                </button>
                <button
                  onClick={() => setActiveSubTab('pengamatan-awal')}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Buat Laporan Baru
                </button>
              </div>
            </div>

            {/* KPI Cards Grid */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
              {/* 1. Total Teramati Awal */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Total Teramati Awal
                </div>
                <div className="text-2xl font-black text-sky-700 mt-2">
                  {kpiTotalAwal.toLocaleString()} <span className="text-xs font-normal text-slate-500">ekor</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1">Patroli awal sisi udara</div>
              </div>

              {/* 2. Total Teramati Akhir */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Total Teramati Akhir
                </div>
                <div className="text-2xl font-black text-teal-700 mt-2">
                  {kpiTotalAkhir.toLocaleString()} <span className="text-xs font-normal text-slate-500">ekor</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1">Patroli akhir sisi udara</div>
              </div>

              {/* 3. Selisih Populasi */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Selisih Populasi (Δ)
                </div>
                <div
                  className={`text-2xl font-black mt-2 flex items-center gap-1 ${
                    kpiTotalDelta < 0
                      ? 'text-emerald-600'
                      : kpiTotalDelta > 0
                      ? 'text-rose-600'
                      : 'text-slate-600'
                  }`}
                >
                  {kpiTotalDelta < 0 ? (
                    <TrendingDown className="w-5 h-5" />
                  ) : kpiTotalDelta > 0 ? (
                    <TrendingUp className="w-5 h-5" />
                  ) : null}
                  {kpiTotalDelta > 0 ? `+${kpiTotalDelta}` : kpiTotalDelta}
                  <span className="text-xs font-normal text-slate-500">ekor</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  {kpiTotalDelta < 0 ? 'Penurunan populasi pasca mitigasi' : 'Jumlah meningkat / stabil'}
                </div>
              </div>

              {/* 4. Spesies Teramati */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Spesies Teramati
                </div>
                <div className="text-2xl font-black text-indigo-700 mt-2">
                  {kpiUniqueSpeciesCount} <span className="text-xs font-normal text-slate-500">jenis</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1">Dari {localSpecies.length} master data</div>
              </div>

              {/* 5. Laporan Disetujui */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Laporan Disetujui
                </div>
                <div className="text-2xl font-black text-emerald-700 mt-2">
                  {kpiApprovedCount} <span className="text-xs font-normal text-slate-500">laporan</span>
                </div>
                <div className="text-[10px] text-emerald-600 font-semibold mt-1">Terverifikasi supervisor</div>
              </div>

              {/* 6. Laporan Pending / Draft */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Pending / Draft
                </div>
                <div className="text-2xl font-black text-amber-600 mt-2">
                  {kpiPendingCount} <span className="text-xs font-normal text-slate-500">laporan</span>
                </div>
                <div className="text-[10px] text-amber-700 font-semibold mt-1">Perlu pengamatan akhir/review</div>
              </div>
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Chart 1: Perbandingan Populasi Awal vs Akhir per Spesies */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-teal-600" />
                      Perbandingan Populasi Awal vs Akhir Teramati
                    </h3>
                    <p className="text-xs text-slate-400">Total akumulasi individu sebelum dan sesudah tindakan mitigasi</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <span className="flex items-center gap-1.5 text-sky-700">
                      <span className="w-3 h-3 rounded bg-sky-500 inline-block"></span> Awal
                    </span>
                    <span className="flex items-center gap-1.5 text-teal-700">
                      <span className="w-3 h-3 rounded bg-teal-500 inline-block"></span> Akhir
                    </span>
                  </div>
                </div>

                <div className="space-y-3.5 max-h-80 overflow-y-auto pr-1">
                  {speciesChartData.slice(0, 8).map((sp) => {
                    const max = Math.max(...speciesChartData.map((s) => Math.max(s.totalAwal, s.totalAkhir))) || 1;
                    const wAwal = Math.round((sp.totalAwal / max) * 100);
                    const wAkhir = Math.round((sp.totalAkhir / max) * 100);
                    return (
                      <div key={sp.nama} className="text-xs">
                        <div className="flex justify-between font-bold text-slate-800 mb-1">
                          <span>{sp.nama}</span>
                          <span className="text-slate-500">
                            Awal: {sp.totalAwal} • Akhir: {sp.totalAkhir}
                            <span
                              className={`ml-2 font-bold ${
                                sp.delta < 0 ? 'text-emerald-600' : sp.delta > 0 ? 'text-rose-600' : 'text-slate-400'
                              }`}
                            >
                              ({sp.delta > 0 ? `+${sp.delta}` : sp.delta})
                            </span>
                          </span>
                        </div>
                        <div className="space-y-1">
                          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-sky-500 rounded-full transition-all duration-500" style={{ width: `${wAwal}%` }}></div>
                          </div>
                          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-teal-500 rounded-full transition-all duration-500" style={{ width: `${wAkhir}%` }}></div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {speciesChartData.length === 0 && (
                    <div className="text-center py-10 text-slate-400 text-xs">Belum ada data pengamatan satwa sesuai filter.</div>
                  )}
                </div>
              </div>

              {/* Chart 2: Perubahan Jumlah per Spesies (Delta Pengusiran) */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <TrendingDown className="w-4 h-4 text-emerald-600" />
                      Efektivitas Pengusiran & Perubahan Jumlah (Δ)
                    </h3>
                    <p className="text-xs text-slate-400">Penurunan populasi menandakan keberhasilan pengusiran aktif patroli</p>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Nilai Negatif = Terhalau
                  </span>
                </div>

                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {speciesChartData.slice(0, 8).map((sp) => {
                    const isReduction = sp.delta < 0;
                    return (
                      <div key={sp.nama} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 bg-slate-50 text-xs">
                        <div>
                          <div className="font-bold text-slate-900">{sp.nama}</div>
                          <div className="text-[11px] text-slate-500">
                            Frekuensi Teramati: {sp.count} kali dalam laporan
                          </div>
                        </div>
                        <div className="text-right">
                          <div
                            className={`font-black text-sm ${
                              isReduction ? 'text-emerald-600' : sp.delta > 0 ? 'text-rose-600' : 'text-slate-500'
                            }`}
                          >
                            {sp.delta > 0 ? `+${sp.delta}` : sp.delta} ekor
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {isReduction ? 'Efektif Terhalau' : sp.delta > 0 ? 'Perlu Dispersal Ekstra' : 'Populasi Tetap'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {speciesChartData.length === 0 && (
                    <div className="text-center py-10 text-slate-400 text-xs">Belum ada data pengamatan satwa sesuai filter.</div>
                  )}
                </div>
              </div>
            </div>

            {/* Rekapitulasi Populasi & Sebaran Spesies per 6 Zona Operasional */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Rekapitulasi Populasi &amp; Sebaran Spesies per Zona Operasional (Zona 1–6)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Pembagian area operasional Wildlife Hazard Unit CGK — bukan klasifikasi tingkat risiko.
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#F5F7F9] text-[#263238] font-bold border-y border-slate-200">
                    <tr>
                      <th className="p-2.5">Zona Operasional</th>
                      <th className="p-2.5 text-right tabular-nums">Sesi WOR</th>
                      <th className="p-2.5 text-right tabular-nums">Individu Awal</th>
                      <th className="p-2.5 text-right tabular-nums">Individu Akhir</th>
                      <th className="p-2.5 text-right tabular-nums">Δ Pengusiran</th>
                      <th className="p-2.5">Spesies Dominan Teramati</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {zonePopulationSummary.map((row) => (
                      <tr key={row.zoneId} className="hover:bg-slate-50">
                        <td className="p-2.5 font-semibold text-slate-900">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: row.color }}
                            />
                            <span>{row.zoneName}</span>
                          </span>
                        </td>
                        <td className="p-2.5 text-right tabular-nums font-bold">{row.sessions}</td>
                        <td className="p-2.5 text-right tabular-nums">{row.totalAwal}</td>
                        <td className="p-2.5 text-right tabular-nums font-bold text-teal-700">
                          {row.totalAkhir}
                        </td>
                        <td
                          className={`p-2.5 text-right tabular-nums font-bold ${
                            row.delta < 0
                              ? 'text-emerald-600'
                              : row.delta > 0
                              ? 'text-rose-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {row.delta > 0 ? `+${row.delta}` : row.delta}
                        </td>
                        <td className="p-2.5 text-slate-600">
                          {row.topSpecies.length > 0 ? row.topSpecies.join(', ') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Quick Link to 28 September Session */}
            <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-xl p-4 flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                  28
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-emerald-950">
                      Laporan Patroli 28 September 2026 (Aktif & Terverifikasi)
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200 text-emerald-900">
                      BPM-20260928-BRA-PAGI-028
                    </span>
                  </div>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    Runway 07L Strip Tengah & Saluran NC-3 • POD: M. SYAFRIZAL L. TOBING, KUKUH BRILIYANDHI • Awal: 223 ekor, Akhir: 140 ekor (Δ -83 ekor)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const s = localSessions.find((x) => x.tanggal === '2026-09-28');
                    if (s) setPreviewSession(s);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                >
                  <Eye className="w-3.5 h-3.5" /> Lihat Format Resmi
                </button>
                <button
                  onClick={() => setActiveSubTab('matriks-bulanan')}
                  className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-xs flex items-center gap-1.5 transition"
                >
                  <TableProperties className="w-3.5 h-3.5" /> Buka di Matriks Bulanan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 2: FORMULIR PENGAMATAN AWAL (Section 3 & 5) */}
        {activeSubTab === 'pengamatan-awal' && (
          <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
            <div className="border-b border-slate-200 pb-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-emerald-700 text-white shadow-xs">
                    WOR
                  </span>
                  <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
                    WILDLIFE OBSERVATION REPORT
                  </span>
                </div>
                <h2 className="text-lg font-black text-slate-900">
                  Pengamatan Awal Patroli Populasi Satwa Liar (WOR)
                </h2>
                <p className="text-xs text-slate-500">
                  Observasi dan pengumpulan baseline data satwa liar sebelum tindakan mitigasi
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-400 font-semibold">Nomor Laporan Otomatis:</div>
                <div className="font-mono text-sm font-black text-teal-700 bg-teal-50 px-3 py-1 rounded-lg border border-teal-200">
                  {currentReportNumberPreview}
                </div>
              </div>
            </div>

            {/* Operational Principle Banner WOR */}
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 flex items-start gap-3 text-xs text-emerald-950">
              <span className="px-2 py-0.5 rounded bg-emerald-700 text-white font-black text-[10px] uppercase flex-shrink-0">
                WOR
              </span>
              <div className="leading-relaxed">
                <strong>Prinsip Utama WOR:</strong> Observasi dan sensus satwa liar merupakan kegiatan pengumpulan data biologis dasar aerodrome. <strong>Observasi tidak otomatis menjadi hazard</strong> kecuali satwa terbukti terkonsentrasi di zona kritis atau mengganggu jalur lintasan penerbangan aktif.
              </div>
            </div>

            {/* Section Identitas Patroli */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Hari & Tanggal Patroli</label>
                <input
                  type="date"
                  value={formAwalDate}
                  onChange={(e) => setFormAwalDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Pleton Pelaksana</label>
                <select
                  value={formAwalPleton}
                  onChange={(e) => setFormAwalPleton(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="Pleton Alpha">Pleton Alpha</option>
                  <option value="Pleton Bravo">Pleton Bravo</option>
                  <option value="Pleton Charlie">Pleton Charlie</option>
                  <option value="Pleton Delta">Pleton Delta</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Jenis Dinas</label>
                <select
                  value={formAwalDinas}
                  onChange={(e) => setFormAwalDinas(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="Dinas Pagi">Dinas Pagi (08:00 - 20:00 WIB)</option>
                  <option value="Dinas Malam">Dinas Malam (20:00 - 08:00 WIB)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Waktu Mulai Patroli (WIB)</label>
                <input
                  type="time"
                  value={formAwalMulai}
                  onChange={(e) => setFormAwalMulai(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Waktu Pengamatan Awal (WIB)</label>
                <input
                  type="time"
                  value={formAwalWaktuObs}
                  onChange={(e) => setFormAwalWaktuObs(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Kendaraan Operasional</label>
                <input
                  type="text"
                  value={formAwalKendaraan}
                  onChange={(e) => setFormAwalKendaraan(e.target.value)}
                  placeholder="WHMU 4x4 Patrol Unit 01"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Lokasi / Grid Pengamatan Resmi</label>
                <select
                  value={formAwalLokasiId}
                  onChange={(e) => setFormAwalLokasiId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  {localLocations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      [{loc.kode_grid}] {loc.nama_lokasi} — {loc.zona_pemantauan}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Petugas / Person on Duty (POD)</label>
                <input
                  type="text"
                  value={formAwalPod}
                  onChange={(e) => setFormAwalPod(e.target.value)}
                  placeholder="Nama petugas lapangan"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kondisi Cuaca</label>
                  <input
                    type="text"
                    value={formAwalCuaca}
                    onChange={(e) => setFormAwalCuaca(e.target.value)}
                    placeholder="Contoh: Cerah Berawan / Hujan Ringan"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kondisi Habitat / Vegetasi</label>
                  <input
                    type="text"
                    value={formAwalHabitat}
                    onChange={(e) => setFormAwalHabitat(e.target.value)}
                    placeholder="Tinggi rumput, genangan air di shoulder, keberadaan cacing"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>
            </div>

            {/* Anti-Duplicate Alert */}
            {duplicateAlert && (
              <div className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-2.5 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span>{duplicateAlert}</span>
              </div>
            )}

            {/* Fast Species Input Table Section */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Feather className="w-4 h-4 text-teal-600" />
                    Tabel Input Cepat Pengamatan Awal
                  </h3>
                  <p className="text-xs text-slate-400">
                    Pilih jenis burung dari master data resmi bandara dan masukkan jumlah yang terlihat
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-xs font-bold text-slate-600">
                    Total Individu Awal: <span className="text-teal-700 text-base">{totalAwalCalculated} ekor</span>
                  </div>
                </div>
              </div>

              {/* Quick Add from Master Data Dropdown / Search */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5 text-teal-600" /> Tambah Jenis:
                </span>
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={speciesSearchAwal}
                    onChange={(e) => setSpeciesSearchAwal(e.target.value)}
                    placeholder="Cari nama umum atau ilmiah untuk ditambahkan..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                {speciesSearchAwal.trim() && (
                  <div className="w-full flex flex-wrap gap-1.5 max-h-36 overflow-y-auto bg-white p-2 rounded-lg border border-slate-200">
                    {localSpecies
                      .filter(
                        (s) =>
                          s.status_aktif &&
                          (s.nama_umum.toLowerCase().includes(speciesSearchAwal.toLowerCase()) ||
                            (s.nama_ilmiah && s.nama_ilmiah.toLowerCase().includes(speciesSearchAwal.toLowerCase())))
                      )
                      .map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => {
                            handleAddSpeciesAwal(sp);
                            setSpeciesSearchAwal('');
                          }}
                          className="px-2.5 py-1 rounded bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-xs font-semibold flex items-center gap-1 transition"
                        >
                          <Plus className="w-3 h-3 text-teal-600" />
                          <span>{sp.nama_umum}</span>
                          <span className="italic text-[10px] text-slate-400">({sp.nama_ilmiah})</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Input Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3 w-10 text-center">No</th>
                      <th className="p-3">Jenis Burung (Master Data)</th>
                      <th className="p-3 w-40 text-right">Jumlah Individu (Ekor)</th>
                      <th className="p-3">Catatan Pengamatan Petugas</th>
                      <th className="p-3 w-16 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {inputAwalRows.map((row, idx) => (
                      <tr key={row.species_id || idx} className="hover:bg-slate-50">
                        <td className="p-3 text-center text-slate-400 font-semibold">{idx + 1}</td>
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{row.nama_umum}</div>
                          <div className="text-[11px] italic text-slate-400">{row.nama_ilmiah} • {row.kategori}</div>
                        </td>
                        <td className="p-3 text-right">
                          <input
                            type="number"
                            min="0"
                            value={row.jumlah_awal}
                            onChange={(e) => {
                              const val = Math.max(0, parseInt(e.target.value) || 0);
                              setInputAwalRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, jumlah_awal: val } : r))
                              );
                            }}
                            className="w-24 text-right px-2.5 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                          />
                        </td>
                        <td className="p-3">
                          <input
                            type="text"
                            value={row.catatan_petugas}
                            onChange={(e) => {
                              const val = e.target.value;
                              setInputAwalRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, catatan_petugas: val } : r))
                              );
                            }}
                            placeholder="Contoh: Bertengger di rumput, arah terbang..."
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-500"
                          />
                        </td>
                        <td className="p-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setInputAwalRows((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition"
                            title="Hapus baris"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {inputAwalRows.length === 0 && (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-slate-400 text-xs">
                          Belum ada spesies burung dalam daftar. Gunakan kotak pencarian di atas untuk menambahkan.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot className="bg-slate-50 font-bold border-t border-slate-200">
                    <tr>
                      <td colSpan={2} className="p-3 text-right text-slate-700">TOTAL POPULASI AWAL:</td>
                      <td className="p-3 text-right text-teal-700 text-sm">{totalAwalCalculated} ekor</td>
                      <td colSpan={2} className="p-3 text-slate-400 text-[11px]">
                        {inputAwalRows.length} jenis spesies tercatat
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setActiveSubTab('riwayat')}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition"
              >
                Batal / Kembali ke Riwayat
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSavePengamatanAwal(true)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-xs transition"
                >
                  Simpan Sebagai Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleSavePengamatanAwal(false)}
                  className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  Simpan & Lanjut ke Pengamatan Akhir
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 3: FORMULIR PENGAMATAN AKHIR (Section 6) */}
        {activeSubTab === 'pengamatan-akhir' && (
          <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
            <div className="border-b border-slate-200 pb-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold text-sky-600 bg-sky-50 px-2.5 py-1 rounded-full border border-sky-200">
                  EVALUASI AKHIR PATROLI
                </span>
                <h2 className="text-lg font-black text-slate-900 mt-1">
                  Pengamatan Akhir Populasi Burung
                </h2>
                <p className="text-xs text-slate-500">
                  Periksa kembali spesies pengamatan awal dan catat populasi akhir serta perubahan pasca patroli
                </p>
              </div>

              {/* Selector for pending session */}
              <div className="min-w-[280px]">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Pilih Laporan Menunggu Pengamatan Akhir:
                </label>
                <select
                  value={selectedAkhirSessionId}
                  onChange={(e) => setSelectedAkhirSessionId(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-300 font-bold text-slate-800 bg-slate-50 focus:outline-none focus:ring-1 focus:ring-sky-500"
                >
                  {eligibleAkhirSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nomor_laporan} ({s.tanggal} - {s.pleton})
                    </option>
                  ))}
                  {eligibleAkhirSessions.length === 0 && (
                    <option value="">Tidak ada laporan menunggu pengamatan akhir</option>
                  )}
                </select>
              </div>
            </div>

            {activeAkhirSession ? (
              <>
                {/* Session Card Info */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 block font-semibold">Nomor Laporan:</span>
                    <span className="font-bold text-slate-900">{activeAkhirSession.nomor_laporan}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-semibold">Hari / Tanggal:</span>
                    <span className="font-bold text-slate-900">{formatDayDateIndo(activeAkhirSession.tanggal)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-semibold">Lokasi / Grid:</span>
                    <span className="font-bold text-slate-900">{activeAkhirSession.lokasi_nama} ({activeAkhirSession.kode_grid})</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-semibold">Pleton & POD:</span>
                    <span className="font-bold text-slate-900">{activeAkhirSession.pleton} • {activeAkhirSession.pod_nama}</span>
                  </div>
                </div>

                {/* Timing inputs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Waktu Pengamatan Akhir (WIB)</label>
                    <input
                      type="time"
                      value={akhirWaktuObs}
                      onChange={(e) => setAkhirWaktuObs(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Waktu Selesai Patroli (WIB)</label>
                    <input
                      type="time"
                      value={akhirWaktuSelesai}
                      onChange={(e) => setAkhirWaktuSelesai(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">Catatan Perubahan Kondisi Pengamatan & Mitigasi</label>
                    <input
                      type="text"
                      value={akhirCatatanKondisi}
                      onChange={(e) => setAkhirCatatanKondisi(e.target.value)}
                      placeholder="Tindakan dispersal yang dilakukan (misal: sirene, laser, gas cannon) dan arah kawanan berpindah"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                </div>

                {/* Table Comparison Initial vs Final */}
                <div className="space-y-3 pt-2">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Perbandingan Populasi Satwa Awal vs Akhir Patroli
                      </h3>
                      <p className="text-xs text-slate-400">
                        Perubahan dihitung secara otomatis: Δ = Jumlah Akhir − Jumlah Awal
                      </p>
                    </div>

                    {/* Button add new species found at final */}
                    <div className="flex items-center gap-2">
                      <select
                        onChange={(e) => {
                          const spec = localSpecies.find((s) => s.id === e.target.value);
                          if (spec) handleAddNewSpeciesAtFinal(spec);
                          e.target.value = '';
                        }}
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-bold text-teal-700"
                        defaultValue=""
                      >
                        <option value="" disabled>+ Tambah Spesies Baru yang Ditemukan di Akhir</option>
                        {localSpecies
                          .filter((s) => s.status_aktif)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.nama_umum}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <tr>
                          <th className="p-3 w-10 text-center">No</th>
                          <th className="p-3">Jenis Burung</th>
                          <th className="p-3 w-28 text-right">Jumlah Awal</th>
                          <th className="p-3 w-32 text-right">Jumlah Akhir</th>
                          <th className="p-3 w-32 text-center">Perubahan (Δ)</th>
                          <th className="p-3">Catatan Petugas</th>
                          <th className="p-3 w-24 text-center">Aksi Cepat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {akhirObservations.map((obs, idx) => {
                          const delta = obs.perubahan_jumlah;
                          return (
                            <tr key={obs.id || idx} className="hover:bg-slate-50">
                              <td className="p-3 text-center text-slate-400 font-semibold">{idx + 1}</td>
                              <td className="p-3">
                                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                  <span>{obs.nama_umum}</span>
                                  {obs.is_new_at_final && (
                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                      Baru di Akhir
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] italic text-slate-400">{obs.nama_ilmiah || '-'}</div>
                              </td>
                              <td className="p-3 text-right font-bold text-slate-600">
                                {obs.jumlah_awal !== null ? `${obs.jumlah_awal} ekor` : '-'}
                              </td>
                              <td className="p-3 text-right">
                                <input
                                  type="number"
                                  min="0"
                                  value={obs.jumlah_akhir !== null ? obs.jumlah_akhir : ''}
                                  onChange={(e) => {
                                    const val = e.target.value === '' ? null : Math.max(0, parseInt(e.target.value) || 0);
                                    handleUpdateJumlahAkhir(obs.id, val);
                                  }}
                                  placeholder="0"
                                  className="w-24 text-right px-2.5 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
                                />
                              </td>
                              <td className="p-3 text-center">
                                {delta !== null ? (
                                  <div
                                    className={`font-black text-xs ${
                                      delta < 0
                                        ? 'text-emerald-600'
                                        : delta > 0
                                        ? 'text-rose-600'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {delta > 0 ? `+${delta}` : delta} ekor
                                    <div className="text-[10px] font-medium opacity-80">
                                      ({obs.persentase_perubahan})
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400 font-semibold">{obs.persentase_perubahan}</span>
                                )}
                              </td>
                              <td className="p-3">
                                <input
                                  type="text"
                                  value={obs.catatan_petugas || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setAkhirObservations((prev) =>
                                      prev.map((o) => (o.id === obs.id ? { ...o, catatan_petugas: val } : o))
                                    );
                                  }}
                                  placeholder="Misal: Dihalau sirine mobil patroli..."
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 focus:outline-none focus:ring-1 focus:ring-sky-500"
                                />
                              </td>
                              <td className="p-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateJumlahAkhir(obs.id, 0)}
                                  className="text-[10px] font-bold px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
                                  title="Tandai tidak ditemukan lagi (0 ekor)"
                                >
                                  Nihil (0)
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-slate-50 font-bold border-t border-slate-200">
                        <tr>
                          <td colSpan={2} className="p-3 text-right text-slate-700">TOTAL POPULASI:</td>
                          <td className="p-3 text-right text-slate-700 font-bold">{akhirTotalAwal} ekor</td>
                          <td className="p-3 text-right text-sky-700 font-black text-sm">{akhirTotalAkhir} ekor</td>
                          <td className="p-3 text-center">
                            <span
                              className={`font-black text-sm ${
                                akhirPerubahanTotal < 0
                                  ? 'text-emerald-600'
                                  : akhirPerubahanTotal > 0
                                  ? 'text-rose-600'
                                  : 'text-slate-600'
                              }`}
                            >
                              {akhirPerubahanTotal > 0 ? `+${akhirPerubahanTotal}` : akhirPerubahanTotal} ekor
                            </span>
                          </td>
                          <td colSpan={2} className="p-3 text-[11px] text-slate-400">
                            {akhirObservations.length} jenis spesies dievaluasi
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('riwayat')}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition"
                  >
                    Batal
                  </button>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSavePengamatanAkhir(false)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-xs transition"
                    >
                      Simpan Draft Akhir
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSavePengamatanAkhir(true)}
                      className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Kirim untuk Verifikasi Supervisor
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-slate-400 text-xs">
                Tidak ada laporan yang menunggu pengamatan akhir.
              </div>
            )}
          </div>
        )}

        {/* SUBTAB 4: RIWAYAT & STATUS LAPORAN (Section 9) */}
        {activeSubTab === 'riwayat' && (
          <div className="max-w-7xl mx-auto space-y-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-teal-600" /> Riwayat & Alur Persetujuan Laporan Patroli
                </h2>
                <p className="text-xs text-slate-500">
                  Status alur kerja: Draft → Menunggu Akhir → Menunggu Verifikasi → Disetujui / Dikembalikan
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveSubTab('pengamatan-awal')}
                  className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Buat Laporan Baru
                </button>
                <button
                  onClick={() => exportPatrolSummaryToExcel(localSessions, 'Semua Riwayat')}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Rekap Excel
                </button>
              </div>
            </div>

            {/* Table Riwayat */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#E8F7F7] text-[#263238] font-bold border-b border-[#E5E7EB]">
                    <tr>
                      <th className="p-3 w-10 text-center">No</th>
                      <th className="p-3">Nomor Laporan</th>
                      <th className="p-3">Hari & Tanggal</th>
                      <th className="p-3">Pleton & Dinas</th>
                      <th className="p-3">Lokasi / Grid</th>
                      <th className="p-3">Petugas (POD)</th>
                      <th className="p-3 text-center">Populasi (Awal → Akhir)</th>
                      <th className="p-3 text-center">Perubahan (Δ)</th>
                      <th className="p-3 text-center">Status</th>
                      <th className="p-3 text-center">Aksi Operasional</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {localSessions.map((session, idx) => {
                      const is28Sept = session.tanggal === '2026-09-28';
                      const statusBadge = {
                        draft: { label: 'Draft', color: 'bg-slate-100 text-slate-700 border-slate-300' },
                        menunggu_akhir: { label: 'Menunggu Akhir', color: 'bg-sky-100 text-sky-800 border-sky-300' },
                        menunggu_verifikasi: { label: 'Menunggu Verifikasi', color: 'bg-amber-100 text-amber-800 border-amber-300' },
                        disetujui: { label: 'Disetujui', color: 'bg-emerald-100 text-emerald-800 border-emerald-300 font-black' },
                        dikembalikan: { label: 'Dikembalikan', color: 'bg-rose-100 text-rose-800 border-rose-300 font-bold' },
                      }[session.status] || { label: session.status, color: 'bg-slate-100 text-slate-700 border-slate-300' };

                      return (
                        <tr
                          key={session.id || idx}
                          className={`hover:bg-slate-50 transition ${
                            is28Sept ? 'bg-emerald-50/50' : ''
                          }`}
                        >
                          <td className="p-3 text-center text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="p-3 font-mono font-bold text-slate-900">
                            <div className="flex items-center gap-1.5">
                              <span>{session.nomor_laporan}</span>
                              {is28Sept && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-emerald-600 text-white">
                                  28 SEP
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 font-medium text-slate-800">
                            {formatDayDateIndo(session.tanggal)}
                          </td>
                          <td className="p-3">
                            <div className="font-bold text-slate-900">{session.pleton}</div>
                            <div className="text-[11px] text-slate-500">{session.dinas}</div>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-slate-900">{session.lokasi_nama}</div>
                            <div className="text-[10px] text-teal-700 font-bold">Grid: {session.kode_grid}</div>
                            <ZoneBadgeList
                              zonaString={session.zona_pemantauan || session.lokasi_nama}
                              zoneId={session.zone_id}
                              subareaName={session.subarea_name}
                              maxDisplay={1}
                              className="mt-1"
                            />
                          </td>
                          <td className="p-3 text-slate-700 font-medium">
                            <div>{session.pod_nama}</div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {session.created_by_nama ? `Pembuat: ${session.created_by_nama}` : 'Pembuat: tidak tercatat'}
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            <span className="font-semibold text-slate-600">{session.total_individu_awal}</span>
                            <span className="mx-1 text-slate-400">→</span>
                            <span className="font-black text-teal-700">{session.total_individu_akhir}</span> ekor
                          </td>
                          <td className="p-3 text-center">
                            <span
                              className={`font-black ${
                                session.perubahan_total < 0
                                  ? 'text-emerald-600'
                                  : session.perubahan_total > 0
                                  ? 'text-rose-600'
                                  : 'text-slate-500'
                              }`}
                            >
                              {session.perubahan_total > 0 ? `+${session.perubahan_total}` : session.perubahan_total} ekor
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] border ${statusBadge.color}`}>
                              {statusBadge.label}
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Preview / Print */}
                              <button
                                onClick={() => setPreviewSession(session)}
                                className="p-1 text-slate-600 hover:text-teal-600 rounded hover:bg-slate-100 transition"
                                title="Lihat Pratinjau & Cetak Resmi"
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              {/* Excel export */}
                              <button
                                onClick={() => exportPatrolSessionToExcel(session)}
                                className="p-1 text-slate-600 hover:text-emerald-600 rounded hover:bg-slate-100 transition"
                                title="Ekspor Excel (.xlsx)"
                              >
                                <FileSpreadsheet className="w-4 h-4" />
                              </button>

                              {/* Supervisor Review / Action */}
                              {canReviewSession(session) && session.status === 'menunggu_verifikasi' && (
                                <>
                                  <button
                                    onClick={() => handleApproveSession(session)}
                                    className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] shadow-xs transition"
                                    title="Setujui Laporan"
                                  >
                                    Setujui
                                  </button>
                                  <button
                                    onClick={() => {
                                      setReturningSession(session);
                                      setCorrectionReasonInput('');
                                    }}
                                    className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] shadow-xs transition"
                                    title="Kembalikan untuk Koreksi"
                                  >
                                    Kembalikan
                                  </button>
                                </>
                              )}

                              {/* Approved Revision Mechanism for Supervisor (same pleton) & Admin */}
                              {canReviewSession(session) && session.status === 'disetujui' && (
                                <button
                                  onClick={() => {
                                    setRevisingSession(session);
                                    setRevisionReasonInput('');
                                  }}
                                  className="text-[10px] text-slate-500 hover:text-slate-800 underline font-medium"
                                  title="Ajukan Revisi Pasca Persetujuan"
                                >
                                  Revisi
                                </button>
                              )}

                              {/* Field officer continue filling */}
                              {session.status === 'menunggu_akhir' && canModifyDraftSession(session) && (
                                <button
                                  onClick={() => {
                                    setSelectedAkhirSessionId(session.id);
                                    setActiveSubTab('pengamatan-akhir');
                                  }}
                                  className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold text-[10px] shadow-xs transition"
                                >
                                  Isi Akhir
                                </button>
                              )}

                              {/* Hapus / Kunci Laporan Patroli */}
                              {(() => {
                                const isDeleteLocked = !canModifyDraftSession(session);
                                if (isDeleteLocked) {
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (onBlockedDelete) {
                                          onBlockedDelete(
                                            `Akses Ditolak: Laporan patroli dengan status "${session.status}" atau milik personel lain hanya dapat dihapus oleh Administrator.`
                                          );
                                        }
                                      }}
                                      className="p-1 text-slate-300 hover:text-amber-700 rounded hover:bg-amber-50 transition cursor-pointer"
                                      title="Terkunci: Tidak dapat dihapus oleh peran ini"
                                    >
                                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                                    </button>
                                  );
                                }
                                return (
                                  <button
                                    type="button"
                                    onClick={() => setSessionToDelete(session)}
                                    className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 transition cursor-pointer"
                                    title="Hapus Laporan Patroli (Draf / Salah input)"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                );
                              })()}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 5: MASTER DATA JENIS BURUNG (Section 4) */}
        {activeSubTab === 'master-spesies' && (
          <div className="max-w-7xl mx-auto space-y-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Database className="w-4 h-4 text-teal-600" /> Master Data Jenis Burung (Ornitologi Sisi Udara)
                </h2>
                <p className="text-xs text-slate-500">
                  Daftar spesies terverifikasi bandara CGK. Petugas hanya dapat memilih spesies aktif dalam formulir.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {userRole === 'admin' && (
                  <button
                    onClick={() => {
                      setEditingSpecies(null);
                      setFormSpeciesNamaUmum('');
                      setFormSpeciesNamaIlmiah('');
                      setFormSpeciesNamaLokal('');
                      setFormSpeciesCatatan('');
                      setIsAddSpeciesModalOpen(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Spesies Baru
                  </button>
                )}
              </div>
            </div>

            {/* Search & Category Filter */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={speciesSearch}
                  onChange={(e) => setSpeciesSearch(e.target.value)}
                  placeholder="Cari berdasarkan nama umum, nama ilmiah, atau nama lokal..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <select
                value={speciesCategoryFilter}
                onChange={(e) => setSpeciesCategoryFilter(e.target.value)}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-medium text-slate-700 focus:outline-none"
              >
                <option value="all">Semua Kategori</option>
                <option value="Burung Air">Burung Air (Waterbirds)</option>
                <option value="Burung Malam">Burung Malam (Nocturnal)</option>
                <option value="Burung Pemangsa">Burung Pemangsa (Raptors)</option>
                <option value="Burung Darat">Burung Darat / Passerines</option>
                <option value="Reptil">Reptil & Satwa Darat</option>
              </select>

              <div className="text-xs text-slate-400 font-semibold ml-auto">
                Total: <strong>{filteredSpeciesList.length}</strong> spesies
              </div>
            </div>

            {/* Species Table */}
            <div className="bg-white rounded-xl border border-[#E5E7EB] shadow-xs overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#E8F7F7] text-[#263238] font-bold border-b border-[#E5E7EB]">
                  <tr>
                    <th className="p-3 w-10 text-center">No</th>
                    <th className="p-3">Nama Umum (ID)</th>
                    <th className="p-3">Nama Ilmiah (Verified)</th>
                    <th className="p-3">Nama Lokal / Sinonim</th>
                    <th className="p-3">Kategori</th>
                    <th className="p-3 text-center">Nokturnal</th>
                    <th className="p-3">Catatan Identifikasi</th>
                    <th className="p-3 text-center">Status</th>
                    {userRole === 'admin' && <th className="p-3 w-20 text-center">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredSpeciesList.map((sp, idx) => (
                    <tr key={sp.id} className="hover:bg-slate-50">
                      <td className="p-3 text-center text-slate-400 font-semibold">{idx + 1}</td>
                      <td className="p-3 font-bold text-slate-900">{sp.nama_umum}</td>
                      <td className="p-3 italic text-teal-700 font-medium">{sp.nama_ilmiah || '-'}</td>
                      <td className="p-3 text-slate-600">{sp.nama_lokal || '-'}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                          {sp.kategori}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {sp.is_nocturnal ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">
                            Nokturnal
                          </span>
                        ) : (
                          <span className="text-slate-400">Siang</span>
                        )}
                      </td>
                      <td className="p-3 text-slate-600 max-w-xs">{sp.catatan_identifikasi || '-'}</td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => userRole === 'admin' && handleToggleSpeciesStatus(sp.id)}
                          disabled={userRole !== 'admin'}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition ${
                            sp.status_aktif
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-slate-100 text-slate-500 border-slate-300'
                          } ${userRole === 'admin' ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
                        >
                          {sp.status_aktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      {userRole === 'admin' && (
                        <td className="p-3 text-center">
                          <button
                            onClick={() => handleOpenEditSpecies(sp)}
                            className="p-1 text-slate-500 hover:text-teal-600 rounded transition"
                            title="Edit Spesies"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SUBTAB 6: MASTER LOKASI & GRID PEMANTAUAN (Section 8) */}
        {activeSubTab === 'master-lokasi' && (
          <div className="max-w-7xl mx-auto space-y-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-teal-600" /> Master Data Lokasi & Grid Pemantauan Sisi Udara
                </h2>
                <p className="text-xs text-slate-500">
                  Daftar zona resmi dan kode grid pengamatan runway, taxiway, parit drainase, dan perimeter bandara
                </p>
              </div>

              {userRole === 'admin' && (
                <button
                  onClick={() => setIsAddLocationModalOpen(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Lokasi / Grid
                </button>
              )}
            </div>

            {/* Grid Table */}
            <div className="bg-white rounded-xl border border-[#E5E7EB] shadow-xs overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#E8F7F7] text-[#263238] font-bold border-b border-[#E5E7EB]">
                  <tr>
                    <th className="p-3 w-10 text-center">No</th>
                    <th className="p-3">Kode Grid</th>
                    <th className="p-3">Nama Lokasi Pemantauan</th>
                    <th className="p-3">Zona Aerodrome</th>
                    <th className="p-3">Deskripsi Karakteristik Area</th>
                    <th className="p-3">Koordinat GPS</th>
                    <th className="p-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredLocationList.map((loc, idx) => (
                    <tr key={loc.id} className="hover:bg-slate-50">
                      <td className="p-3 text-center text-slate-400 font-semibold">{idx + 1}</td>
                      <td className="p-3 font-mono font-bold text-teal-700">{loc.kode_grid}</td>
                      <td className="p-3 font-bold text-slate-900">{loc.nama_lokasi}</td>
                      <td className="p-3">
                        <ZoneBadgeList
                          zonaString={loc.zona_pemantauan}
                          zoneId={loc.zone_id}
                          subareaName={loc.subarea_name}
                          maxDisplay={1}
                        />
                        <div className="text-[10px] text-slate-500 mt-0.5">{loc.zona_pemantauan}</div>
                      </td>
                      <td className="p-3 text-slate-600 max-w-sm">{loc.deskripsi}</td>
                      <td className="p-3 font-mono text-[11px] text-slate-500">
                        {loc.latitude && loc.longitude ? `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}` : '-'}
                      </td>
                      <td className="p-3 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          Aktif
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SUBTAB 7: MATRIKS KONSOLIDASI BULANAN (PEAK COUNTS TABLE) */}
        {activeSubTab === 'matriks-bulanan' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-300">
                    28 September 2026 Aktif
                  </span>
                  <h2 className="text-base font-black text-slate-900">
                    Matriks Konsolidasi Peak Counts Harian (Sensus Bulanan)
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rekapitulasi puncak harian 19 spesies satwa airside dengan kaidah nocturnal ICAO Part 3
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => exportPopulasiToExcel(records, activeMonth)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Ekspor Matriks Excel
                </button>
                <button
                  onClick={() => exportPopulasiToPdf(records, activeMonth)}
                  className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak Matriks PDF
                </button>
              </div>
            </div>

            {/* Spotlight Banner 28 September */}
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs text-emerald-950">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                <div>
                  <strong>Data 28 September 2026 Tersedia & Aktif:</strong> Sensus mencatat 8 spesies satwa (Walet Linci: 100 ekor, Blekok Sawah: 65 ekor, Kuntul Kerbau: 53 ekor, Cangak Merah: 5 ekor, Cangak Abu: 5 ekor, Garangan: 5 ekor, Biawak: 3 ekor, Pecuk Ular: 1 ekor) total 237 ekor terhitung peak.
                </div>
              </div>
              <button
                onClick={() => {
                  const s = localSessions.find((x) => x.tanggal === '2026-09-28');
                  if (s) setPreviewSession(s);
                }}
                className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-bold text-xs whitespace-nowrap shadow-xs hover:bg-emerald-800 transition"
              >
                Lihat Lembar Laporan
              </button>
            </div>

            {/* Monthly Matrix Table */}
            <div className="bg-white rounded-xl border border-[#E5E7EB] shadow-xs overflow-hidden">
              <div className="overflow-x-auto max-h-[620px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#E8F7F7] text-[#263238] font-bold sticky top-0 z-20 border-b border-[#E5E7EB]">
                    <tr>
                      <th className="p-3 w-32 sticky left-0 bg-[#E8F7F7] z-30 border-r border-[#E5E7EB]">Tanggal</th>
                      {activeSpeciesNames.map((sp) => (
                        <th key={sp} className="p-2.5 text-center whitespace-nowrap border-r border-[#E5E7EB] min-w-[90px]">
                          {sp}
                        </th>
                      ))}
                      <th className="p-3 text-center sticky right-16 bg-[#d7f1f1] z-30 border-l border-[#E5E7EB]">Total Harian</th>
                      <th className="p-3 text-center sticky right-0 bg-[#E8F7F7] z-30 w-16 border-l border-[#E5E7EB]">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {sortedMonthlyRecords.map((r, idx) => {
                      const is28Sept = r.tanggal === '2026-09-28';
                      let dailyTotal = 0;

                      return (
                        <tr
                          key={r.id || idx}
                          className={`transition ${
                            is28Sept ? 'bg-[#F2F7E8] font-semibold' : 'odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40'
                          }`}
                        >
                          <td
                            className={`p-3 font-semibold text-[#263238] sticky left-0 border-r border-[#E5E7EB] whitespace-nowrap ${
                              is28Sept ? 'bg-[#F2F7E8]' : idx % 2 === 0 ? 'bg-white' : 'bg-[#F9FBFC]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span>{r.tanggal}</span>
                              {is28Sept && (
                                <span className="px-1.5 py-0.2 rounded bg-[#A2C02F] text-[#263238] text-[9px] font-black">
                                  Aktif
                                </span>
                              )}
                            </div>
                          </td>
                          {activeSpeciesNames.map((sp) => {
                            const pc = r.counts?.[sp];
                            const info = getDailySpeciesSourceInfo(sp, pc);
                            const val = info.count;
                            if (val && val > 0) dailyTotal += val;

                            return (
                              <td
                                key={sp}
                                title={`${sp}: ${val !== null ? `${val} ekor` : 'Nihil'}`}
                                className="p-2 text-center border-r border-[#E5E7EB]/60"
                              >
                                {val !== null && val > 0 ? (
                                  <span className="font-bold text-[#0E6B6E] bg-[#E8F7F7] px-1.5 py-0.5 rounded border border-[#79CDD0]/60">
                                    {val}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">-</span>
                                )}
                              </td>
                            );
                          })}
                          <td
                            className={`p-3 text-center font-black text-[#0E6B6E] sticky right-16 border-l border-[#E5E7EB] ${
                              is28Sept ? 'bg-[#F2F7E8]' : idx % 2 === 0 ? 'bg-white' : 'bg-[#F9FBFC]'
                            }`}
                          >
                            {dailyTotal > 0 ? `${dailyTotal} ekor` : '-'}
                          </td>
                          <td
                            className={`p-2 text-center sticky right-0 border-l border-[#E5E7EB] ${
                              is28Sept ? 'bg-[#F2F7E8]' : idx % 2 === 0 ? 'bg-white' : 'bg-[#F9FBFC]'
                            }`}
                          >
                            {isReportSubmittedOrApproved(r) && !isEffectiveAdmin ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (onBlockedDelete) {
                                    onBlockedDelete(
                                      `Akses Ditolak: Data populasi burung tanggal ${r.tanggal} yang sudah disetujui/terkirim hanya dapat dihapus oleh Admin (${ADMIN_EMAIL}). Buka Hak Akses Admin di menu atas.`
                                    );
                                  }
                                }}
                                className="p-1.5 text-slate-300 hover:text-[#9A5B00] rounded hover:bg-[#FFF4E5] transition cursor-pointer"
                                title={`Terkunci: Data populasi tanggal ${r.tanggal} sudah terkirim/disetujui. Penghapusan hanya dapat dilakukan oleh Admin (${ADMIN_EMAIL})`}
                              >
                                <Lock className="w-3.5 h-3.5 text-slate-400" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setRecordToDelete(r)}
                                className="p-1.5 text-[#64748B] hover:text-[#B92B1C] rounded hover:bg-[#FFF0EE] transition cursor-pointer"
                                title={`Hapus data populasi burung tanggal ${r.tanggal}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. MODAL PRATINJAU FORMAT RESMI LAPORAN (Section 10) */}
      {previewSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-[#E5E7EB] overflow-hidden">
            {/* Modal Top Bar */}
            <div className="p-4 bg-[#E8F7F7] text-[#263238] border-b-2 border-[#79CDD0] flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-[#0E6B6E] uppercase tracking-widest">
                  PRATINJAU DOKUMEN RESMI (SECTION 10)
                </span>
                <h3 className="text-sm font-black text-[#263238]">
                  Laporan Pengamatan Populasi Burung — {previewSession.nomor_laporan}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => exportPatrolSessionToPdf(previewSession)}
                  className="px-3 py-1.5 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak PDF (A4)
                </button>
                <button
                  onClick={() => exportPatrolSessionToExcel(previewSession)}
                  className="px-3 py-1.5 rounded-xl bg-[#F2F7E8] hover:bg-[#A2C02F]/30 text-[#4A5D0E] border border-[#A2C02F]/60 font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Ekspor Excel
                </button>
                <button
                  onClick={() => setPreviewSession(null)}
                  className="p-1.5 text-[#64748B] hover:text-[#263238] hover:bg-white/60 rounded-lg transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body: A4 Preview Container */}
            <div className="flex-1 overflow-y-auto p-6 bg-slate-100">
              <div className="bg-white p-8 rounded-xl shadow-md border border-slate-200 max-w-3xl mx-auto space-y-6 text-slate-900 font-sans text-xs">
                {/* Kop */}
                <div className="border-b-2 border-teal-600 pb-3 flex justify-between items-start">
                  <div>
                    <div className="text-[10px] font-extrabold text-teal-700 uppercase tracking-wider">
                      INJOURNEY AVIATION SERVICES — AIRPORT OPERATION
                    </div>
                    <div className="text-sm font-black text-slate-900">
                      BANDARA INTERNASIONAL SOEKARNO-HATTA (CGK / WIII)
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      Unit Wildlife Hazard Management — Airside Safety
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="px-2.5 py-1 rounded font-bold text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-300">
                      STATUS: {previewSession.status.toUpperCase()}
                    </span>
                    <div className="text-[10px] text-slate-400 mt-1">No: {previewSession.nomor_laporan}</div>
                  </div>
                </div>

                {/* Judul Dokumen */}
                <div className="text-center py-1">
                  <h2 className="text-base font-black text-slate-900 tracking-wide uppercase">
                    LAPORAN PENGAMATAN POPULASI BURUNG — WILDLIFE HAZARD
                  </h2>
                  <div className="text-[11px] text-teal-700 font-bold">
                    PATROL MONITORING & SPECIES CENSUS SISI UDARA
                  </div>
                </div>

                {/* Identitas Laporan Table */}
                <table className="w-full border-collapse border border-slate-300 text-xs bg-slate-50">
                  <tbody>
                    <tr>
                      <td className="p-2 border border-slate-300 font-bold text-slate-600 w-1/4">Hari / Tanggal</td>
                      <td className="p-2 border border-slate-300 font-semibold w-1/4">{formatDayDateIndo(previewSession.tanggal)}</td>
                      <td className="p-2 border border-slate-300 font-bold text-slate-600 w-1/4">Pleton & Dinas</td>
                      <td className="p-2 border border-slate-300 font-semibold w-1/4">{previewSession.pleton} ({previewSession.dinas})</td>
                    </tr>
                    <tr>
                      <td className="p-2 border border-slate-300 font-bold text-slate-600">Lokasi / Grid</td>
                      <td className="p-2 border border-slate-300 font-semibold">
                        <div>{previewSession.lokasi_nama}</div>
                        <div className="text-[10px] text-teal-700 font-bold">Grid: {previewSession.kode_grid}</div>
                      </td>
                      <td className="p-2 border border-slate-300 font-bold text-slate-600">Waktu Patroli</td>
                      <td className="p-2 border border-slate-300 font-semibold">
                        {previewSession.waktu_mulai_patroli || '-'} - {previewSession.waktu_selesai_patroli || '-'} WIB
                        <div className="text-[10px] text-slate-400">
                          (Awal: {previewSession.waktu_pengamatan_awal} | Akhir: {previewSession.waktu_pengamatan_akhir || '-'})
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td className="p-2 border border-slate-300 font-bold text-slate-600">Petugas (POD)</td>
                      <td className="p-2 border border-slate-300 font-semibold">{previewSession.pod_nama}</td>
                      <td className="p-2 border border-slate-300 font-bold text-slate-600">Armada Patroli</td>
                      <td className="p-2 border border-slate-300 font-semibold">{previewSession.kendaraan_operasional || 'WHMU 4x4 Patrol Unit'}</td>
                    </tr>
                    <tr>
                      <td className="p-2 border border-slate-300 font-bold text-slate-600">Cuaca & Habitat</td>
                      <td colSpan={3} className="p-2 border border-slate-300 text-slate-700">
                        <strong>Cuaca:</strong> {previewSession.kondisi_cuaca || '-'} &nbsp;|&nbsp; <strong>Habitat:</strong> {previewSession.kondisi_habitat || '-'}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Tabel Rekapitulasi Awal vs Akhir */}
                <div>
                  <div className="font-bold text-slate-900 mb-1.5 uppercase text-[11px]">
                    Rekapitulasi Pengamatan Populasi Satwa:
                  </div>
                  <table className="w-full border-collapse border border-[#E5E7EB] text-xs">
                    <thead className="bg-[#E8F7F7] text-[#263238] font-bold border-b border-[#E5E7EB]">
                      <tr>
                        <th className="p-2 text-center w-8">No</th>
                        <th className="p-2 text-left">Jenis Burung</th>
                        <th className="p-2 text-right w-24">Jumlah Awal</th>
                        <th className="p-2 text-right w-24">Jumlah Akhir</th>
                        <th className="p-2 text-center w-28">Perubahan (Δ)</th>
                        <th className="p-2 text-left">Catatan Petugas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300">
                      {previewSession.observations.map((obs, i) => (
                        <tr key={obs.id || i}>
                          <td className="p-2 text-center text-slate-400">{i + 1}</td>
                          <td className="p-2 font-bold text-slate-900">
                            {obs.nama_umum}
                            {obs.nama_ilmiah && (
                              <div className="text-[10px] italic font-normal text-slate-400">{obs.nama_ilmiah}</div>
                            )}
                          </td>
                          <td className="p-2 text-right font-semibold text-slate-700">
                            {obs.jumlah_awal !== null ? `${obs.jumlah_awal} ekor` : '-'}
                          </td>
                          <td className="p-2 text-right font-semibold text-slate-700">
                            {obs.jumlah_akhir !== null ? `${obs.jumlah_akhir} ekor` : '-'}
                          </td>
                          <td className="p-2 text-center font-bold">
                            {obs.perubahan_jumlah !== null ? (
                              <span
                                className={
                                  obs.perubahan_jumlah < 0
                                    ? 'text-emerald-600'
                                    : obs.perubahan_jumlah > 0
                                    ? 'text-rose-600'
                                    : 'text-slate-500'
                                }
                              >
                                {obs.perubahan_jumlah > 0 ? `+${obs.perubahan_jumlah}` : obs.perubahan_jumlah} ({obs.persentase_perubahan})
                              </span>
                            ) : (
                              obs.persentase_perubahan
                            )}
                          </td>
                          <td className="p-2 text-slate-600">{obs.catatan_petugas || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-[#E8F7F7] font-bold border-t-2 border-[#79CDD0]">
                      <tr>
                        <td colSpan={2} className="p-2 text-right text-[#263238]">TOTAL POPULASI:</td>
                        <td className="p-2 text-right text-[#0E6B6E]">{previewSession.total_individu_awal} ekor</td>
                        <td className="p-2 text-right text-[#0E6B6E]">{previewSession.total_individu_akhir} ekor</td>
                        <td className="p-2 text-center text-[#4A5D0E]">
                          {previewSession.perubahan_total > 0 ? `+${previewSession.perubahan_total}` : previewSession.perubahan_total} ekor
                        </td>
                        <td className="p-2 text-[#64748B] text-[10px]">
                          {previewSession.jumlah_spesies_teramati} Spesies Teramati
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Tanda Tangan */}
                <div className="pt-6 grid grid-cols-2 gap-8 text-center text-xs">
                  <div>
                    <div className="text-slate-500 mb-1">Petugas Pelaksana (POD):</div>
                    <div className="font-bold text-slate-800 mb-12">{previewSession.pleton}</div>
                    <div className="font-bold text-slate-900 underline">{previewSession.pod_nama.split(',')[0]}</div>
                    <div className="text-[10px] text-slate-400">Person on Duty Unit Wildlife Hazard</div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-1">Mengetahui &amp; Menyetujui:</div>
                    <div className="font-bold text-slate-800 mb-12">Supervisor Wildlife Hazard</div>
                    <div className="font-bold text-slate-900 underline">{previewSession.verified_by_nama || '-'}</div>
                    <div className="text-[10px] text-slate-400">Koordinator / Supervisor WHMU</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL RETURN FOR CORRECTION */}
      {returningSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E5E7EB] space-y-4">
            <div className="flex items-center gap-3 text-[#B92B1C]">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-base font-bold text-[#263238]">Kembalikan Laporan untuk Koreksi</h3>
            </div>
            <p className="text-xs text-[#64748B]">
              Laporan <strong className="text-[#263238]">{returningSession.nomor_laporan}</strong> akan dikembalikan kepada petugas lapangan dengan status "Dikembalikan". Harap berikan alasan koreksi secara rinci:
            </p>
            <textarea
              rows={3}
              value={correctionReasonInput}
              onChange={(e) => setCorrectionReasonInput(e.target.value)}
              placeholder="Contoh: Jumlah akhir burung kuntul belum dilengkapi keterangan arah dispersal atau catatan kondisi cuaca kurang lengkap..."
              className="w-full text-xs p-3 rounded-xl border border-[#E5E7EB] font-medium text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#F26657]"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setReturningSession(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-[#F5F7F9] cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmReturnForCorrection}
                className="px-4 py-2 rounded-xl bg-[#F26657] hover:bg-[#df5344] text-white font-bold text-xs shadow-xs cursor-pointer"
              >
                Konfirmasi Kembalikan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL REVISION POST-APPROVAL */}
      {revisingSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E5E7EB] space-y-4">
            <div className="flex items-center gap-3 text-[#9A5B00]">
              <RefreshCw className="w-6 h-6" />
              <h3 className="text-base font-bold text-[#263238]">Ajukan Revisi Laporan yang Disetujui</h3>
            </div>
            <p className="text-xs text-[#64748B]">
              Laporan <strong className="text-[#263238]">{revisingSession.nomor_laporan}</strong> telah disetujui sebelumnya. Sesuai ketentuan, koreksi setelah persetujuan harus melalui mekanisme revisi dengan catatan perubahan resmi.
            </p>
            <textarea
              rows={3}
              value={revisionReasonInput}
              onChange={(e) => setRevisionReasonInput(e.target.value)}
              placeholder="Catat alasan revisi resmi (misal: koreksi pencatatan jumlah akhir pasca konfirmasi ulang data video bodycam)..."
              className="w-full text-xs p-3 rounded-xl border border-[#E5E7EB] font-medium text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#FCB040]"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setRevisingSession(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-[#F5F7F9] cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmRevision}
                className="px-4 py-2 rounded-xl bg-[#FCB040] hover:bg-[#e89f2e] text-[#263238] font-bold text-xs shadow-xs cursor-pointer"
              >
                Buka untuk Revisi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. MODAL ADD / EDIT MASTER SPESIES */}
      {isAddSpeciesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-[#E5E7EB]">
            <div className="flex items-center justify-between bg-[#E8F7F7] border-b-2 border-[#79CDD0] px-6 py-4">
              <h3 className="text-sm font-black text-[#263238]">
                {editingSpecies ? 'Edit Master Data Spesies Burung' : 'Tambah Spesies Burung Baru (Master Data)'}
              </h3>
              <button onClick={() => setIsAddSpeciesModalOpen(false)} className="text-[#64748B] hover:text-[#263238] p-1 rounded-lg hover:bg-white/60 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSpecies} className="p-6 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-[#263238] mb-1">Nama Umum (Bahasa Indonesia) *</label>
                <input
                  type="text"
                  required
                  value={formSpeciesNamaUmum}
                  onChange={(e) => setFormSpeciesNamaUmum(e.target.value)}
                  placeholder="Contoh: Blekok Sawah / Kuntul Kerbau"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#263238] mb-1">Nama Ilmiah (Terverifikasi) *</label>
                <input
                  type="text"
                  required
                  value={formSpeciesNamaIlmiah}
                  onChange={(e) => setFormSpeciesNamaIlmiah(e.target.value)}
                  placeholder="Contoh: Ardeola speciosa / Bubulcus ibis"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] italic text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#263238] mb-1">Nama Lokal / Sinonim</label>
                <input
                  type="text"
                  value={formSpeciesNamaLokal}
                  onChange={(e) => setFormSpeciesNamaLokal(e.target.value)}
                  placeholder="Contoh: Blekok, Kuntul Sawah"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#263238] mb-1">Kategori Kelompok Burung</label>
                <select
                  value={formSpeciesKategori}
                  onChange={(e) => setFormSpeciesKategori(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0]"
                >
                  <option value="Burung Air (Waterbirds)">Burung Air (Waterbirds)</option>
                  <option value="Burung Malam (Nocturnal)">Burung Malam (Nocturnal)</option>
                  <option value="Burung Pemangsa (Raptors)">Burung Pemangsa (Raptors)</option>
                  <option value="Burung Darat (Passerines)">Burung Darat (Passerines)</option>
                  <option value="Burung Rawa & Pesisir (Waders)">Burung Rawa & Pesisir (Waders)</option>
                  <option value="Burung Udara (Hirundinidae/Apodidae)">Burung Udara (Hirundinidae/Apodidae)</option>
                  <option value="Reptil & Satwa Darat">Reptil & Satwa Darat</option>
                  <option value="Mamalia Kecil">Mamalia Kecil</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="chk-nocturnal"
                  checked={formSpeciesIsNocturnal}
                  onChange={(e) => setFormSpeciesIsNocturnal(e.target.checked)}
                  className="rounded border-[#E5E7EB] text-[#0E6B6E] focus:ring-[#79CDD0]"
                />
                <label htmlFor="chk-nocturnal" className="font-semibold text-[#263238] cursor-pointer">
                  Burung Aktif Malam Hari (Nokturnal) — Menggunakan Slot Malam Awal saat Rekap Bulanan
                </label>
              </div>

              <div>
                <label className="block font-bold text-[#263238] mb-1">Catatan Identifikasi Lapangan</label>
                <textarea
                  rows={2}
                  value={formSpeciesCatatan}
                  onChange={(e) => setFormSpeciesCatatan(e.target.value)}
                  placeholder="Ciri fisik, warna paruh, cara terbang, atau kebiasaan bertengger di aspal/rumput"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setIsAddSpeciesModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-[#F5F7F9] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-xs shadow-xs cursor-pointer"
                >
                  Simpan Spesies
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. MODAL ADD MASTER LOKASI */}
      {isAddLocationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-[#E5E7EB]">
            <div className="flex items-center justify-between bg-[#E8F7F7] border-b-2 border-[#79CDD0] px-6 py-4">
              <h3 className="text-sm font-black text-[#263238]">
                Tambah Lokasi / Grid Pemantauan Baru
              </h3>
              <button onClick={() => setIsAddLocationModalOpen(false)} className="text-[#64748B] hover:text-[#263238] p-1 rounded-lg hover:bg-white/60 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveLocation} className="p-6 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-[#263238] mb-1">Kode Grid (Format Resmi) *</label>
                <input
                  type="text"
                  required
                  value={formGridCode}
                  onChange={(e) => setFormGridCode(e.target.value)}
                  placeholder="Contoh: GRID-07L-N4"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] font-mono text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0] uppercase"
                />
              </div>

              <div>
                <label className="block font-bold text-[#263238] mb-1">Nama Lokasi Pemantauan *</label>
                <input
                  type="text"
                  required
                  value={formLocationName}
                  onChange={(e) => setFormLocationName(e.target.value)}
                  placeholder="Contoh: Runway 07L Shoulder Ujung Barat dekat PAPI"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#263238] mb-1">Zona Pemantauan Aerodrome</label>
                <select
                  value={formLocationZone}
                  onChange={(e) => setFormLocationZone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0]"
                >
                  <option value="Zona 1 (Runway 07R/25L Sisi Selatan)">Zona 1 (Runway 07R/25L Sisi Selatan)</option>
                  <option value="Zona 2 (Runway 07L/25R Sisi Utara)">Zona 2 (Runway 07L/25R Sisi Utara)</option>
                  <option value="Zona 3 (Runway 06/24 - Runway 3)">Zona 3 (Runway 06/24 - Runway 3)</option>
                  <option value="Zona 4 (Sisi Timur / Perimeter Timur)">Zona 4 (Sisi Timur / Perimeter Timur)</option>
                  <option value="Zona 5 (Sisi Barat / Perimeter Barat)">Zona 5 (Sisi Barat / Perimeter Barat)</option>
                  <option value="Zona 6 (Area Apron & Terminal)">Zona 6 (Area Apron & Terminal)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#263238] mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={formLocationLat}
                    onChange={(e) => setFormLocationLat(parseFloat(e.target.value) || -6.12)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] font-mono text-[#263238] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#263238] mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={formLocationLng}
                    onChange={(e) => setFormLocationLng(parseFloat(e.target.value) || 106.65)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] font-mono text-[#263238] focus:outline-none"
                  />
                </div>
              </div>

              {(() => {
                const previewZone = resolveRecordPrimaryZone(
                  {
                    latitude: formLocationLat,
                    longitude: formLocationLng,
                    zona_pemantauan: formLocationZone,
                    nama_lokasi: formLocationName,
                  },
                  operationalZonePolygons
                );
                return (
                  <div className="p-2.5 rounded-xl bg-[#F5F7F9] border border-[#E5E7EB] flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#64748B]">Atribusi Zona Operasional:</span>
                    <ZoneBadgeList zonaString="" zoneId={previewZone.zone_id} maxDisplay={1} />
                  </div>
                );
              })()}

              <div>
                <label className="block font-bold text-[#263238] mb-1">Deskripsi Lokasi</label>
                <textarea
                  rows={2}
                  value={formLocationDesc}
                  onChange={(e) => setFormLocationDesc(e.target.value)}
                  placeholder="Kondisi drainase terbuka, jenis rumput strip, atau titik kumpul satwa"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] text-[#263238] focus:outline-none focus:ring-1 focus:ring-[#79CDD0]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setIsAddLocationModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-[#F5F7F9] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-xs shadow-xs cursor-pointer"
                >
                  Simpan Lokasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 9. MODAL KONFIRMASI HAPUS LAPORAN PATROLI */}
      {sessionToDelete && (
        <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E5E7EB] animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-[#FFF0EE] text-[#B92B1C] flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#263238]">Hapus Laporan Patroli Burung?</h3>
            <p className="text-xs text-[#64748B] mt-2 leading-relaxed">
              Apakah Anda yakin ingin menghapus laporan patroli{' '}
              <strong className="text-[#263238]">{sessionToDelete.nomor_laporan}</strong> (Tanggal {sessionToDelete.tanggal}, {sessionToDelete.dinas})?
              {isReportSubmittedOrApproved(sessionToDelete) ? (
                <span className="block mt-2 font-semibold text-[#9A5B00] bg-[#FFF4E5] p-2 rounded border border-[#FCB040]/50">
                  Perhatian Administrator: Laporan ini berstatus "{sessionToDelete.status}". Tindakan penghapusan akan dicatat dalam audit trail operasional keselamatan bandara.
                </span>
              ) : (
                <span className="block mt-1 text-[#64748B]">
                  Laporan draf / salah input akan dihapus secara permanen.
                </span>
              )}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSessionToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F5F7F9] rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isReportSubmittedOrApproved(sessionToDelete) && !isEffectiveAdmin) {
                    if (onBlockedDelete) {
                      onBlockedDelete(
                        `Akses Ditolak: Laporan patroli dengan status "${sessionToDelete.status}" (terkirim/disetujui) hanya dapat dihapus oleh Admin (${ADMIN_EMAIL}).`
                      );
                    }
                    setSessionToDelete(null);
                    return;
                  }
                  if (onDeletePatrolSession) {
                    onDeletePatrolSession(sessionToDelete.id);
                  }
                  setLocalSessions((prev) => prev.filter((s) => s.id !== sessionToDelete.id));
                  setSessionToDelete(null);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-[#F26657] hover:bg-[#df5344] rounded-xl shadow-xs transition cursor-pointer"
              >
                Ya, Hapus Laporan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 10. MODAL KONFIRMASI HAPUS DATA POPULASI BURUNG (MATRIKS) */}
      {recordToDelete && (
        <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E5E7EB] animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-[#FFF0EE] text-[#B92B1C] flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#263238]">Hapus Data Populasi Burung?</h3>
            <p className="text-xs text-[#64748B] mt-2 leading-relaxed">
              Apakah Anda yakin ingin menghapus data sensus populasi burung tanggal{' '}
              <strong className="text-[#263238]">{recordToDelete.tanggal}</strong> (ID: {recordToDelete.id})?
              {isReportSubmittedOrApproved(recordToDelete) ? (
                <span className="block mt-2 font-semibold text-[#9A5B00] bg-[#FFF4E5] p-2 rounded border border-[#FCB040]/50">
                  Perhatian Administrator: Data sensus ini telah terkirim/disetujui. Tindakan penghapusan akan dicatat dalam audit trail operasional keselamatan bandara.
                </span>
              ) : (
                <span className="block mt-1 text-[#64748B]">
                  Data sensus populasi akan dihapus secara permanen dari matriks bulanan dan Cloud Firestore.
                </span>
              )}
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
                  if (isReportSubmittedOrApproved(recordToDelete) && !isEffectiveAdmin) {
                    if (onBlockedDelete) {
                      onBlockedDelete(
                        `Akses Ditolak: Data populasi burung tanggal ${recordToDelete.tanggal} yang sudah disetujui/terkirim hanya dapat dihapus oleh Admin (${ADMIN_EMAIL}).`
                      );
                    }
                    setRecordToDelete(null);
                    return;
                  }
                  if (onDeleteRecord) {
                    onDeleteRecord(recordToDelete.id);
                  }
                  setRecordToDelete(null);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-[#F26657] hover:bg-[#df5344] rounded-xl shadow-xs transition cursor-pointer"
              >
                Ya, Hapus Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Plus,
  Printer,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Trash2,
  Eye,
  Edit3,
  Sparkles,
  Download,
  Lock,
  Unlock,
  Search,
  Play,
  Pause,
  Square,
  CloudSun,
  Clock,
  Settings,
  Database,
  RefreshCw,
  MessageSquare,
  Check,
} from 'lucide-react';
import {
  AppState,
  OfficialReportDocument,
  OfficialReportRevisionLog,
  OfficialReportStatus,
  OfficialReportType,
  PatrolTimingState,
  PetugasWildlife,
  SpeciesSelectionMeta,
  TriStateField,
  UserAccountProfile,
  UserRole,
  WeatherSnapshot,
  WorRecapMatrix,
  WorZoneCode,
  WorZoneEntry,
  computeWorRecapMatrix,
  computeWorSummary,
  createEmptyPatrolTiming,
  createEmptyWhrData,
  createEmptyWorData,
  createEmptyWsrData,
  createUnfilledTriState,
  createValueTriState,
  getAccentTheme,
  getDocCodeForReportType,
  mergeZoneSpeciesRows,
  canVerifyReports,
} from '../types';
import { verifyOfficialReportOnServer } from '../firebase/authAccountService';
import {
  CustomSpeciesReviewItem,
  DEFAULT_OFFICIAL_REPORT_SETTINGS,
  MasterBurungBab2Item,
  OfficialReportSettings,
} from '../data/masterBurungBab2';
import {
  importMasterBurungBab2Seed,
  saveMasterBurungBab2Item,
  saveOfficialReportSettings,
  subscribeCustomSpeciesReviews,
  subscribeMasterBurungBab2,
  subscribeOfficialReportSettings,
  submitCustomSpeciesForAdminReview,
} from '../firebase/masterSpeciesService';
import {
  getCurrentWibDateAndTime,
  isOfficialReportFinalStatus,
  polishIndonesianNarrative,
  validateOfficialReport,
} from '../utils/officialReportValidator';
import {
  printOfficialReportToPdf,
  renderOfficialReportA4Html,
} from '../utils/officialReportRenderer';
import {
  computePatrolDurationMinutes,
  computeUnifiedWorMetrics,
  suggestWorShiftFromTime,
} from '../utils/worObservationEngine';
import {
  createOfficialReportOnServer,
  findActiveWorPatrolForPod,
} from '../firebase/officialReportService';
import {
  callServerPatrolAction,
  correctPatrolTimeOnServer,
  fetchOfficialWeatherSnapshot,
  getServerAdjustedNow,
  hasSyncedServerClock,
  syncServerWibTime,
} from '../utils/serverTimeAndWeather';
import { SpeciesBab2Selector } from './SpeciesBab2Selector';
import { QuickWhatsappOfficialModal } from './QuickWhatsappOfficialModal';
import {
  ParsedWhatsAppReportResult,
  copyTextToClipboard,
  formatOfficialReportForWhatsApp,
} from '../utils/officialReportWhatsApp';

interface OfficialReportsViewProps {
  reports: OfficialReportDocument[];
  appState: AppState;
  userProfile: UserAccountProfile;
  userRole: UserRole;
  isAdmin: boolean;
  officers: PetugasWildlife[];
  zoneConfigVersion: string;
  onSyncReport?: (report: OfficialReportDocument) => void;
  onSaveReport: (
    report: OfficialReportDocument,
    options?: { revisionReason?: string }
  ) => Promise<OfficialReportDocument | void>;
  onDeleteReport: (reportId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

const FREEZE_STATUSES = new Set<OfficialReportStatus>([
  'Menunggu Verifikasi',
  'Preliminary Report',
  'Tervalidasi',
  'Final Report',
  'Selesai',
]);

const TriStateInput: React.FC<{
  label: string;
  field: TriStateField;
  placeholder?: string;
  onChange: (next: TriStateField) => void;
}> = ({ label, field, placeholder, onChange }) => {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-[#263238] dark:text-slate-200">{label}</label>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              onChange(
                field.mode === 'nihil'
                  ? createUnfilledTriState()
                  : { mode: 'nihil', value: 'Nihil' }
              )
            }
            className={`px-2 py-0.5 text-[11px] font-semibold rounded border transition cursor-pointer ${
              field.mode === 'nihil'
                ? 'bg-[#263238] text-white border-[#263238]'
                : 'bg-white dark:bg-slate-800 text-[#64748B] border-[#E5E7EB] dark:border-slate-700 hover:text-[#263238]'
            }`}
          >
            Nyatakan Nihil
          </button>
          {field.mode !== 'unfilled' && (
            <button
              type="button"
              onClick={() => onChange(createUnfilledTriState())}
              className="px-1.5 py-0.5 text-[11px] text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
              title="Kosongkan menjadi Belum diisi"
            >
              Reset
            </button>
          )}
        </div>
      </div>
      {field.mode === 'nihil' ? (
        <div className="min-h-[40px] px-3 py-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] dark:bg-slate-800 text-xs font-semibold text-[#0F172A] dark:text-slate-100 flex items-center justify-between">
          <span>Nihil (dinyatakan petugas)</span>
          <span className="text-[11px] text-[#64748B]">Bisa ubah ke isian teks kapan saja</span>
        </div>
      ) : (
        <input
          type="text"
          value={field.mode === 'value' ? field.value : ''}
          onChange={(e) => {
            const val = e.target.value;
            if (!val.trim()) {
              onChange({ mode: val ? 'value' : 'unfilled', value: val });
            } else {
              onChange({ mode: 'value', value: val });
            }
          }}
          placeholder={placeholder || 'Belum diisi — isi fakta lapangan'}
          className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] placeholder:italic focus:outline-none focus:border-[#0E6B6E]"
        />
      )}

      <QuickWhatsappOfficialModal
        isOpen={waQuickOpen}
        onClose={() => setWaQuickOpen(false)}
        masterSpecies={masterSpecies}
        defaultPleton={resolvedActorIdentity.pleton}
        onCreateFromWhatsApp={handleCreateFromWhatsApp}
        onNotify={onNotify}
      />
    </div>
  );
};

/* ============================================================================
 * WEATHER SNAPSHOT CARD (METAR WIII -> BMKG -> MANUAL WITH REQUIRED REASON)
 * ========================================================================== */
const WeatherSnapshotCard: React.FC<{
  title: string;
  snapshot: WeatherSnapshot | null | undefined;
  targetIso?: string;
  expiryMinutes: number;
  disabled: boolean;
  showDelta?: boolean;
  onUpdate: (next: WeatherSnapshot) => void;
  onNotify: (msg: string) => void;
}> = ({
  title,
  snapshot,
  targetIso,
  expiryMinutes,
  disabled,
  showDelta = false,
  onUpdate,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualCond, setManualCond] = useState(snapshot?.sumber === 'Manual' ? snapshot.kondisiCuaca : '');
  const [manualTemp, setManualTemp] = useState(
    snapshot?.sumber === 'Manual' && snapshot.suhuC !== null ? String(snapshot.suhuC) : ''
  );
  const [manualVis, setManualVis] = useState(
    snapshot?.sumber === 'Manual' ? snapshot.jarakPandangText : ''
  );
  const [manualWind, setManualWind] = useState(
    snapshot?.sumber === 'Manual' ? snapshot.anginText : ''
  );
  const [manualReason, setManualReason] = useState(
    snapshot?.sumber === 'Manual' ? snapshot.alasanManual || '' : ''
  );

  const handleFetchWeather = async () => {
    setLoading(true);
    try {
      const snap = await fetchOfficialWeatherSnapshot({ targetIso, expiryMinutes });
      onUpdate(snap);
      if (snap.available) {
        onNotify(`Cuaca diambil dari ${snap.sumber} (${snap.jenisData}, ${snap.jamDataWib}).`);
        setManualOpen(false);
      } else {
        onNotify('Cuaca belum tersedia / kedaluwarsa. Anda dapat mengisi manual dengan alasan.');
      }
    } catch {
      onNotify('Gagal mengambil snapshot cuaca server.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveManual = async () => {
    if (!manualCond.trim() || !manualReason.trim()) {
      onNotify('Kondisi cuaca manual dan alasan pengisian manual wajib diisi.');
      return;
    }
    if (!hasSyncedServerClock()) {
      await syncServerWibTime().catch(() => {});
    }
    const serverNow = getServerAdjustedNow();
    const wib = getCurrentWibDateAndTime(serverNow);
    const nowIso = serverNow.toISOString();
    onUpdate({
      available: true,
      sumber: 'Manual',
      jenisData: 'Manual',
      kondisiCuaca: manualCond.trim(),
      suhuC: manualTemp.trim() ? Number(manualTemp) : null,
      kelembabanPct: null,
      anginText: manualWind.trim(),
      jarakPandangText: manualVis.trim(),
      jamDataIso: nowIso,
      jamDataWib: `${wib.timeStr} WIB`,
      tanggalDataWib: wib.dateStr,
      deltaMinutes: 0,
      isStale: false,
      alasanManual: manualReason.trim(),
      capturedAtIso: nowIso,
    });
    setManualOpen(false);
    onNotify('Cuaca manual beserta alasan tersimpan (stempel WIB server).');
  };

  return (
    <div className="p-3 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
          <CloudSun className="w-4 h-4 text-[#0E6B6E]" />
          <span>{title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={disabled || loading}
            onClick={handleFetchWeather}
            className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#0E6B6E] text-white hover:bg-[#0B5557] disabled:opacity-50 flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Mengambil...' : 'Ambil Cuaca (METAR/BMKG)'}</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setManualOpen((v) => !v)}
            className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold border border-[#CBD5E1] bg-white dark:bg-slate-900 text-[#334155] dark:text-slate-200 disabled:opacity-50 cursor-pointer"
          >
            Isi Manual
          </button>
        </div>
      </div>

      {snapshot ? (
        snapshot.available || snapshot.sumber === 'Manual' ? (
          <div className="text-xs text-[#0F172A] dark:text-slate-100 space-y-0.5">
            <div className="font-semibold">
              {snapshot.kondisiCuaca || 'Cuaca tercatat'}
              {snapshot.suhuC !== null ? ` · ${snapshot.suhuC}°C` : ''}
              {snapshot.kelembabanPct !== null ? ` · RH ${snapshot.kelembabanPct}%` : ''}
              {snapshot.anginText ? ` · Angin ${snapshot.anginText}` : ''}
              {snapshot.jarakPandangText ? ` · Vis ${snapshot.jarakPandangText}` : ''}
            </div>
            <div className="text-[11px] text-[#475569] dark:text-slate-400">
              Sumber: <strong>{snapshot.sumber}</strong> · Jenis Data: <strong>{snapshot.jenisData}</strong> · Jam Data: <strong>{snapshot.jamDataWib}</strong>
              {showDelta && snapshot.deltaMinutes !== null
                ? ` · selisih ${snapshot.deltaMinutes} menit dari waktu kejadian`
                : ''}
              {snapshot.sumber === 'Manual' && snapshot.alasanManual
                ? ` · Alasan manual: ${snapshot.alasanManual}`
                : ''}
            </div>
          </div>
        ) : (
          <div className="text-xs italic text-[#64748B]">
            Cuaca belum tersedia ({snapshot.reason || 'Sumber METAR WIII dan BMKG tidak menjangkau jendela waktu'}). Gunakan tombol Isi Manual dengan alasan bila diperlukan.
          </div>
        )
      ) : (
        <div className="text-xs italic text-[#64748B]">
          Belum ada snapshot cuaca. Prioritas otomatis: METAR WIII (Observasi) → BMKG (Prakiraan).
        </div>
      )}

      {manualOpen && !disabled && (
        <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={manualCond}
              onChange={(e) => setManualCond(e.target.value)}
              placeholder="Kondisi cuaca (wajib)"
              className="min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#CBD5E1] bg-white"
            />
            <input
              type="number"
              value={manualTemp}
              onChange={(e) => setManualTemp(e.target.value)}
              placeholder="Suhu °C"
              className="min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#CBD5E1] bg-white"
            />
            <input
              type="text"
              value={manualVis}
              onChange={(e) => setManualVis(e.target.value)}
              placeholder="Jarak pandang (mis. 8 km)"
              className="min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#CBD5E1] bg-white"
            />
            <input
              type="text"
              value={manualWind}
              onChange={(e) => setManualWind(e.target.value)}
              placeholder="Angin (mis. 090° / 8 kt)"
              className="min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#CBD5E1] bg-white"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              placeholder="Alasan wajib pengisian manual (mis. METAR/BMKG offline atau kondisi lokal runway berbeda)"
              className="flex-1 min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#F59E0B] bg-white"
            />
            <button
              type="button"
              onClick={handleSaveManual}
              className="min-h-[36px] px-3 py-1 rounded bg-[#263238] text-white text-xs font-bold cursor-pointer"
            >
              Simpan Cuaca Manual
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * MAIN COMPONENT
 * ========================================================================== */
export const OfficialReportsView: React.FC<OfficialReportsViewProps> = ({
  reports,
  appState,
  userProfile,
  userRole,
  isAdmin,
  officers,
  zoneConfigVersion,
  onSyncReport,
  onSaveReport,
  onDeleteReport,
  onNotify,
}) => {
  const [filterType, setFilterType] = useState<'ALL' | OfficialReportType>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string | null>(() => reports[0]?.id || null);
  const [draftDoc, setDraftDoc] = useState<OfficialReportDocument | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<'editor' | 'preview' | 'admin'>('editor');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [createActivityDate, setCreateActivityDate] = useState<string>('');
  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [waQuickOpen, setWaQuickOpen] = useState<boolean>(false);
  const [copiedWaId, setCopiedWaId] = useState<string | null>(null);

  // Server clock, BAB 2 master species, custom species queue, settings
  const [serverWibLabel, setServerWibLabel] = useState<string>('');
  const [masterSpecies, setMasterSpecies] = useState<MasterBurungBab2Item[]>([]);
  const [masterLoaded, setMasterLoaded] = useState<boolean>(false);
  const [customReviews, setCustomReviews] = useState<CustomSpeciesReviewItem[]>([]);
  const [reportSettings, setReportSettings] = useState<OfficialReportSettings>(
    DEFAULT_OFFICIAL_REPORT_SETTINGS
  );

  // Revision dialog state for frozen reports
  const [revisionOpen, setRevisionOpen] = useState<boolean>(false);
  const [revisionReason, setRevisionReason] = useState<string>('');

  // Zone species add inputs keyed by zoneCode
  const [zoneSpeciesInput, setZoneSpeciesInput] = useState<
    Record<
      string,
      {
        spesies: string;
        meta: SpeciesSelectionMeta | null;
        jumlah: string;
        perilaku: string;
        lokasiDetail: string;
      }
    >
  >({});

  useEffect(() => {
    let active = true;
    const doSync = () => {
      syncServerWibTime()
        .then((snap) => {
          if (active) setServerWibLabel(snap.fullWibLabel);
        })
        .catch(() => {
          if (active) setServerWibLabel(getCurrentWibDateAndTime().fullWibLabel);
        });
    };
    doSync();
    const timer = setInterval(doSync, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const unsubMaster = subscribeMasterBurungBab2((items, loaded) => {
      setMasterSpecies(items);
      setMasterLoaded(loaded);
    });
    const unsubReviews = subscribeCustomSpeciesReviews(setCustomReviews);
    const unsubSettings = subscribeOfficialReportSettings(setReportSettings);
    return () => {
      unsubMaster();
      unsubReviews();
      unsubSettings();
    };
  }, []);

  // Resolve current logged-in user's NIP/NIK strictly from account/officer profile (never placeholder)
  const isDeptHead = useMemo(() => canVerifyReports(userProfile), [userProfile]);

  const resolvedActorIdentity = useMemo(() => {
    const matchedOfficer = (officers || []).find(
      (o) =>
        o.id === userProfile.officerId ||
        (o.nik && userProfile.nik && o.nik === userProfile.nik) ||
        o.nama.toLowerCase() === userProfile.nama.toLowerCase()
    );
    const nip = (
      userProfile.nip_laporan ||
      matchedOfficer?.nip_laporan ||
      matchedOfficer?.nip ||
      userProfile.nik ||
      ''
    ).trim();
    const nama = (userProfile.nama || '').trim();
    const jabatan = (
      matchedOfficer?.jabatan ||
      userProfile.jabatan ||
      (isDeptHead
        ? 'Department Head'
        : userRole === 'supervisor'
        ? 'Supervisor / Pleton Commander'
        : userRole === 'admin'
        ? 'Administrator WHU'
        : 'Wildlife Hazard Officer')
    ).trim();
    return {
      uid: userProfile.uid,
      nama,
      nip,
      pleton: userProfile.pleton || matchedOfficer?.pleton || '',
      jabatan,
    };
  }, [officers, userProfile, userRole, isDeptHead]);

  const activeDoc = useMemo(() => {
    if (draftDoc && draftDoc.id === selectedId) return draftDoc;
    return reports.find((r) => r.id === selectedId) || null;
  }, [draftDoc, reports, selectedId]);

  const activeValidation = useMemo(() => {
    if (!activeDoc) return null;
    return validateOfficialReport(activeDoc, getServerAdjustedNow(), masterSpecies);
  }, [activeDoc, masterSpecies]);

  const filteredReports = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (reports || []).filter((r) => {
      if (filterType !== 'ALL' && r.reportType !== filterType) return false;
      if (!q) return true;
      return (
        r.documentNumber.toLowerCase().includes(q) ||
        (r.pelapor?.nama || '').toLowerCase().includes(q) ||
        (r.status || '').toLowerCase().includes(q) ||
        (r.pleton || '').toLowerCase().includes(q)
      );
    });
  }, [reports, filterType, searchTerm]);

  const previewHtml = useMemo(() => {
    if (!activeDoc) return '';
    return renderOfficialReportA4Html(activeDoc, {
      validation: activeValidation || undefined,
      masterSpecies,
    });
  }, [activeDoc, activeValidation, masterSpecies]);

  const handleSelectReport = (doc: OfficialReportDocument) => {
    setSelectedId(doc.id);
    setDraftDoc(structuredClone(doc));
    setSelectedSourceId('');
    setRevisionOpen(false);
    setRevisionReason('');
    if (workspaceMode === 'admin') setWorkspaceMode('editor');
  };

  const handleCreateNewReport = async (reportType: OfficialReportType) => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      if (!hasSyncedServerClock()) {
        await syncServerWibTime().catch(() => {});
      }
      const created = await createOfficialReportOnServer({
        reportType,
        activityDate: createActivityDate || undefined,
        pleton: resolvedActorIdentity.pleton,
        zoneConfigVersion,
      });

      onSyncReport?.(created);
      setSelectedId(created.id);
      setDraftDoc(structuredClone(created));
      setWorkspaceMode('editor');
      onNotify(`Dokumen ${created.documentNumber} dibuat (${created.status}).`);
    } catch (err: any) {
      onNotify(`Gagal membuat dokumen resmi: ${err?.message || 'Kesalahan server'}`);
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopyActiveToWhatsApp = async () => {
    if (!activeDoc) return;
    const waText = formatOfficialReportForWhatsApp(activeDoc, masterSpecies);
    const ok = await copyTextToClipboard(waText);
    if (ok) {
      setCopiedWaId(activeDoc.id);
      onNotify(`Format WhatsApp ${activeDoc.reportType} (${activeDoc.documentNumber}) disalin ke clipboard.`);
      setTimeout(() => {
        setCopiedWaId((prev) => (prev === activeDoc.id ? null : prev));
      }, 2400);
    } else {
      onNotify('Gagal menyalin ke clipboard otomatis.');
    }
  };

  const handleCreateFromWhatsApp = async (parsed: ParsedWhatsAppReportResult) => {
    if (!hasSyncedServerClock()) {
      await syncServerWibTime().catch(() => {});
    }
    const created = await createOfficialReportOnServer({
      reportType: parsed.reportType,
      activityDate: parsed.activityDate || createActivityDate || undefined,
      pleton: parsed.pleton || resolvedActorIdentity.pleton,
      zoneConfigVersion,
    });

    const hydrated: OfficialReportDocument = structuredClone(created);
    if (parsed.reportType === 'WOR' && parsed.worData) {
      hydrated.worData = {
        ...(hydrated.worData || parsed.worData),
        ...parsed.worData,
        patrolTiming: hydrated.worData?.patrolTiming || parsed.worData.patrolTiming,
        weatherSnapshots: hydrated.worData?.weatherSnapshots || [],
        zones: (hydrated.worData?.zones || parsed.worData.zones).map((baseZ) => {
          const parsedZ = parsed.worData?.zones.find((z) => z.zoneCode === baseZ.zoneCode);
          return parsedZ ? { ...baseZ, ...parsedZ } : baseZ;
        }),
      };
      if (parsed.pleton) hydrated.pleton = parsed.pleton;
    } else if (parsed.reportType === 'WSR' && parsed.wsrData) {
      hydrated.wsrData = {
        ...(hydrated.wsrData || parsed.wsrData),
        ...parsed.wsrData,
        weatherSnapshot: hydrated.wsrData?.weatherSnapshot || null,
      };
    } else if (parsed.reportType === 'WHR' && parsed.whrData) {
      hydrated.whrData = {
        ...(hydrated.whrData || parsed.whrData),
        ...parsed.whrData,
        weatherSnapshot: hydrated.whrData?.weatherSnapshot || null,
      };
    }

    hydrated.updatedAtIso = getServerAdjustedNow().toISOString();
    const saved = (await onSaveReport(hydrated)) || hydrated;
    onSyncReport?.(saved);
    setSelectedId(saved.id);
    setDraftDoc(structuredClone(saved));
    setWorkspaceMode('editor');
    onNotify(
      `Dokumen ${saved.documentNumber} (${saved.reportType}) dibuat dari teks WhatsApp (${parsed.matchedFieldsCount} isian terbaca).`
    );
  };

  const updateDraft = (updater: (prev: OfficialReportDocument) => OfficialReportDocument) => {
    if (!activeDoc) return;
    if (activeDoc.isFrozen && !revisionOpen) {
      onNotify('Dokumen sudah dibekukan. Gunakan tombol "Buka Revisi (Dengan Alasan)" untuk mengubah data.');
      return;
    }
    const next = updater(structuredClone(activeDoc));
    next.updatedAtIso = getServerAdjustedNow().toISOString();
    setDraftDoc(next);
  };

  const handleSaveCurrent = async (overrideDoc?: OfficialReportDocument) => {
    const target = overrideDoc || activeDoc;
    if (!target) return;
    setIsSaving(true);
    try {
      const updated: OfficialReportDocument = {
        ...structuredClone(target),
        updatedAtIso: getServerAdjustedNow().toISOString(),
      };

      const activeRevisionReason = revisionReason.trim();
      if (target.isFrozen && revisionOpen && !overrideDoc) {
        if (!activeRevisionReason) {
          onNotify('Alasan revisi wajib diisi sebelum menyimpan perubahan pada dokumen yang sudah dibekukan.');
          setIsSaving(false);
          return;
        }
        const { fullWibLabel } = getCurrentWibDateAndTime(getServerAdjustedNow());
        const log: OfficialReportRevisionLog = {
          id: `rev-${Date.now().toString(36)}`,
          timestampIso: getServerAdjustedNow().toISOString(),
          timestampWib: fullWibLabel,
          actorUid: resolvedActorIdentity.uid,
          actorNama: resolvedActorIdentity.nama,
          actorNip: resolvedActorIdentity.nip,
          reason: activeRevisionReason,
          previousStatus: target.status,
          nextStatus: target.status,
        };
        updated.revisionLogs = [...(updated.revisionLogs || []), log];
        updated.frozenAtIso = getServerAdjustedNow().toISOString();
        updated.frozenAtWib = fullWibLabel;
        updated.frozenData = {
          waktuLaporanWib: updated.waktuLaporanWib,
          worData: updated.worData ? structuredClone(updated.worData) : undefined,
          wsrData: updated.wsrData ? structuredClone(updated.wsrData) : undefined,
          whrData: updated.whrData ? structuredClone(updated.whrData) : undefined,
        };
      }

      const savedDoc =
        (await onSaveReport(updated, {
          revisionReason: activeRevisionReason || undefined,
        })) || updated;
      setDraftDoc(structuredClone(savedDoc));
      setRevisionOpen(false);
      setRevisionReason('');
      onNotify(`Dokumen ${savedDoc.documentNumber} berhasil disimpan.`);
    } catch (err: any) {
      onNotify(`Gagal menyimpan dokumen: ${err?.message || 'Kesalahan server'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTransitionStatus = async (targetStatus: OfficialReportStatus) => {
    if (!activeDoc || !activeValidation) return;
    const isFinal = isOfficialReportFinalStatus(targetStatus);
    const isPermittedNonDraft = targetStatus !== 'Draft' && targetStatus !== 'Initial Report';

    if (activeValidation.contradictions.length > 0 && isPermittedNonDraft) {
      onNotify('Tidak dapat mengubah status: perbaiki kontradiksi data terlebih dahulu.');
      return;
    }

    if (isPermittedNonDraft && activeValidation.missingFields.length > 0) {
      onNotify(
        `Masih ada ${activeValidation.missingFields.length} field wajib yang belum diisi.`
      );
      return;
    }

    if (isFinal) {
      if (!isDeptHead) {
        onNotify('Akses Ditolak: Hanya akun dengan peran Department Head yang berwenang mengesahkan status final.');
        return;
      }
      if (!activeDoc.verifikator) {
        onNotify('Klik "Verifikasi (Department Head)" terlebih dahulu sebelum status final.');
        return;
      }
      if (!activeValidation.isReadyForValidation) {
        onNotify('Validasi belum lengkap. Periksa panel checklist dan verifikator.');
        return;
      }
    }

    const now = getServerAdjustedNow();
    const { fullWibLabel } = getCurrentWibDateAndTime(now);
    const shouldFreeze = FREEZE_STATUSES.has(targetStatus);
    const nextDoc: OfficialReportDocument = {
      ...structuredClone(activeDoc),
      status: targetStatus,
      updatedAtIso: now.toISOString(),
    };

    if (activeDoc.isFrozen && revisionReason.trim()) {
      nextDoc.revisionLogs = [
        ...(nextDoc.revisionLogs || []),
        {
          id: `rev-${Date.now().toString(36)}`,
          timestampIso: now.toISOString(),
          timestampWib: fullWibLabel,
          actorUid: resolvedActorIdentity.uid,
          actorNama: resolvedActorIdentity.nama,
          actorNip: resolvedActorIdentity.nip,
          reason: revisionReason.trim(),
          previousStatus: activeDoc.status,
          nextStatus: targetStatus,
        },
      ];
    }

    if (shouldFreeze) {
      nextDoc.isFrozen = true;
      nextDoc.frozenAtIso = now.toISOString();
      nextDoc.frozenAtWib = fullWibLabel;
      nextDoc.frozenData = {
        waktuLaporanWib: nextDoc.waktuLaporanWib,
        worData: nextDoc.worData ? structuredClone(nextDoc.worData) : undefined,
        wsrData: nextDoc.wsrData ? structuredClone(nextDoc.wsrData) : undefined,
        whrData: nextDoc.whrData ? structuredClone(nextDoc.whrData) : undefined,
      };
    }

    await handleSaveCurrent(nextDoc);
  };

  const handleVerifyDeptHead = async () => {
    if (!activeDoc) return;
    if (!isDeptHead) {
      onNotify('Akses Ditolak: Hanya akun dengan peran Department Head yang berwenang memverifikasi laporan.');
      return;
    }

    const pelaporNip = (activeDoc.pelapor?.nip || '').trim().toUpperCase();
    const verifNip = (resolvedActorIdentity.nip || '').trim().toUpperCase();
    if (
      (pelaporNip && verifNip && pelaporNip === verifNip) ||
      resolvedActorIdentity.uid === activeDoc.pelapor?.uid
    ) {
      onNotify(
        'Ditolak: Satu NIP/akun tidak boleh dipakai sebagai Pelapor sekaligus Verifikator pada satu dokumen.'
      );
      return;
    }

    if (!resolvedActorIdentity.nama || !resolvedActorIdentity.nip) {
      onNotify('Profil akun Anda belum memiliki Nama dan NIP yang valid.');
      return;
    }

    let verifiedAtIso = getServerAdjustedNow().toISOString();
    let verifiedAtWib = getCurrentWibDateAndTime(getServerAdjustedNow()).fullWibLabel;
    try {
      const serverCheck = await verifyOfficialReportOnServer({
        reportId: activeDoc.id,
        reportType: activeDoc.reportType,
        documentNumber: activeDoc.documentNumber,
        pelaporUid: activeDoc.pelapor?.uid,
        pelaporNip: activeDoc.pelapor?.nip,
      });
      if (serverCheck.report) {
        setDraftDoc(structuredClone(serverCheck.report));
        onSyncReport?.(serverCheck.report);
        onNotify(`Dokumen ${serverCheck.report.documentNumber} berhasil diverifikasi Department Head.`);
        return;
      }
      if (serverCheck.verifiedAtIso) verifiedAtIso = serverCheck.verifiedAtIso;
      if (serverCheck.verifiedAtWib) verifiedAtWib = serverCheck.verifiedAtWib;
    } catch (err: any) {
      onNotify(err?.message || 'Verifikasi ditolak oleh server.');
      return;
    }

    const updated: OfficialReportDocument = {
      ...structuredClone(activeDoc),
      verifikator: {
        uid: resolvedActorIdentity.uid,
        nama: resolvedActorIdentity.nama,
        nip: resolvedActorIdentity.nip,
        jabatan: resolvedActorIdentity.jabatan,
        verifiedAtIso,
        verifiedAtWib,
      },
      updatedAtIso: verifiedAtIso,
    };
    await handleSaveCurrent(updated);
  };

  const handleImportRealOperationalSource = () => {
    if (!activeDoc || !selectedSourceId) return;

    if (activeDoc.reportType === 'WSR') {
      const src = (appState.strike || []).find((s) => s.id === selectedSourceId);
      if (!src) return;
      updateDraft((prev) => {
        const wsr = prev.wsrData || createEmptyWsrData();
        return {
          ...prev,
          wsrData: {
            ...wsr,
            tanggalKejadian: src.tanggal || wsr.tanggalKejadian,
            waktuKejadianWib: src.waktu ? src.waktu.slice(0, 5) : wsr.waktuKejadianWib,
            maskapai: src.maskapai || wsr.maskapai,
            tipePesawat: src.aircraft_type || wsr.tipePesawat,
            ruteAsalTujuan: src.rute || wsr.ruteAsalTujuan,
            fasePenerbangan: src.fase || wsr.fasePenerbangan,
            runwayTaxiway: src.runway || wsr.runwayTaxiway,
            zonaLokasi: src.zone_name || src.lokasi || wsr.zonaLokasi,
            subArea: src.subarea_name || wsr.subArea,
            koordinatGps:
              typeof src.latitude === 'number' && typeof src.longitude === 'number'
                ? `${src.latitude.toFixed(6)}, ${src.longitude.toFixed(6)}`
                : wsr.koordinatGps,
            jenisSatwa: src.jenis_satwa || wsr.jenisSatwa,
            statusIdentifikasi:
              src.waktu_terkonfirmasi === 'Terkonfirmasi'
                ? 'Terkonfirmasi'
                : wsr.statusIdentifikasi,
            indikasiKerusakan:
              src.kerusakan === 'Yes'
                ? 'Ada'
                : src.kerusakan === 'No'
                ? 'Tidak Ada'
                : wsr.indikasiKerusakan,
            bagianKerusakan: src.deskripsi_kerusakan || wsr.bagianKerusakan,
            catatanTindakan: src.tindakan_awal || wsr.catatanTindakan,
          },
        };
      });
      onNotify('Fakta nyata dari log Wildlife Strike berhasil disalin ke formulir.');
    } else if (activeDoc.reportType === 'WHR') {
      const src = (appState.occurrence || []).find((o) => o.id === selectedSourceId);
      if (!src) return;
      const parsedNum = Number(String(src.jumlah || '').replace(/[^0-9]/g, ''));
      updateDraft((prev) => {
        const whr = prev.whrData || createEmptyWhrData();
        return {
          ...prev,
          whrData: {
            ...whr,
            tanggalKejadian: src.tanggal || whr.tanggalKejadian,
            waktuKejadianWib: src.waktu ? src.waktu.slice(0, 5) : whr.waktuKejadianWib,
            sumberInformasi: src.sumber || whr.sumberInformasi,
            zonaLokasi: src.zone_name || src.lokasi || whr.zonaLokasi,
            subArea: src.subarea_name || whr.subArea,
            koordinatGps:
              typeof src.latitude === 'number' && typeof src.longitude === 'number'
                ? `${src.latitude.toFixed(6)}, ${src.longitude.toFixed(6)}`
                : whr.koordinatGps,
            jenisSatwa: src.jenis || whr.jenisSatwa,
            jumlahSatwa: !Number.isNaN(parsedNum) && parsedNum > 0 ? parsedNum : whr.jumlahSatwa,
            hasilPenanganan: src.hasil || whr.hasilPenanganan,
          },
        };
      });
      onNotify('Fakta nyata dari log Occurrence berhasil disalin ke formulir.');
    } else if (activeDoc.reportType === 'WOR') {
      const src = (appState.harian || []).find((h) => h.id === selectedSourceId);
      if (!src) return;
      updateDraft((prev) => {
        const wor = prev.worData || createEmptyWorData(prev.pleton, zoneConfigVersion);
        const shiftDinas: '' | 'Dinas Pagi' | 'Dinas Malam' = src.shift
          ?.toLowerCase()
          .includes('malam')
          ? 'Dinas Malam'
          : src.shift?.toLowerCase().includes('pagi')
          ? 'Dinas Pagi'
          : wor.shiftDinas;

        const timeMatch = (src.waktu || '').match(/(\d{2}:\d{2})/);
        const nextPersonel =
          src.pic && !wor.personelBertugas.includes(src.pic)
            ? [...wor.personelBertugas, src.pic]
            : wor.personelBertugas;

        const zoneHint = `${src.zone_id || ''} ${src.zone_name || ''} ${src.zona || ''}`.toUpperCase();
        let targetZoneCode: WorZoneCode | null = null;
        if (/ZONA_1|ZONA 1|\bZ1\b|07R\/25L|RUNWAY 1|RWY 1|SP1|SC\d/.test(zoneHint)) targetZoneCode = 'Z1';
        else if (/ZONA_2|ZONA 2|\bZ2\b|07L\/25R|RUNWAY 2|RWY 2|\bN[1-9]\b/.test(zoneHint)) targetZoneCode = 'Z2';
        else if (/ZONA_3|ZONA 3|\bZ3\b|06\/24|RUNWAY 3|RWY 3|NP3/.test(zoneHint)) targetZoneCode = 'Z3';
        else if (/ZONA_4|ZONA 4|\bZ4\b|WEST CROSS|EAST CROSS/.test(zoneHint)) targetZoneCode = 'Z4';
        else if (/ZONA_5|ZONA 5|\bZ5\b|MFS|GMF|GSO|APRON J|TOD M1|PERTAMINA/.test(zoneHint)) targetZoneCode = 'Z5';
        else if (/ZONA_6|ZONA 6|\bZ6\b|TERMINAL|APRON [A-I]|KARGO|VVIP/.test(zoneHint)) targetZoneCode = 'Z6';

        const popEntries = Object.entries(src.populasi_data || {}).filter(
          ([sp, qty]) => Boolean(sp?.trim()) && Math.floor(Number(qty)) >= 1
        );

        const nextZones = wor.zones.map((z) => {
          if (!targetZoneCode || z.zoneCode !== targetZoneCode) return z;
          let updatedList = [...z.spesiesList];
          popEntries.forEach(([sp, qty], idx) => {
            updatedList = mergeZoneSpeciesRows(updatedList, {
              id: `imp-${Date.now().toString(36)}-${idx}`,
              spesies: sp.trim(),
              jumlah: Math.floor(Number(qty)),
              lokasiDetail: src.subarea_name || src.subarea_id || undefined,
            });
          });
          const hasSpecies = updatedList.length > 0;
          const explicitNihil =
            !hasSpecies && /\bnihil\b/i.test(src.temuan || '') && !/belum/i.test(src.temuan || '');
          return {
            ...z,
            statusPengamatan: 'Sudah diamati' as const,
            nihilTemuan: hasSpecies ? false : explicitNihil ? true : z.nihilTemuan,
            spesiesList: updatedList,
            catatanZona: src.temuan && !z.catatanZona ? src.temuan : z.catatanZona,
          };
        });

        return {
          ...prev,
          worData: {
            ...wor,
            tanggalPatroli: wor.tanggalPatroli || src.tanggal || '',
            shiftDinas: wor.shiftDinas || shiftDinas,
            pleton: src.pleton || wor.pleton,
            waktuPatroliMulai: wor.waktuPatroliMulai || (timeMatch ? timeMatch[1] : ''),
            personelBertugas: nextPersonel,
            kondisiCuaca: src.cuaca ? createValueTriState(src.cuaca) : wor.kondisiCuaca,
            ruteAreaPatroli:
              src.zona || src.zone_name
                ? createValueTriState(src.zone_name || src.zona)
                : wor.ruteAreaPatroli,
            fokusGrid:
              src.subarea_name || src.subarea_id
                ? createValueTriState(src.subarea_name || src.subarea_id || '')
                : wor.fokusGrid,
            zones: nextZones,
            tindakLanjutMitigasi: src.tindak_lanjut || wor.tindakLanjutMitigasi,
          },
        };
      });
      onNotify('Fakta nyata dari log Patroli Harian berhasil disalin ke formulir & zona terkait.');
    }
  };

  const canEditSelected = useMemo(() => {
    if (!activeDoc) return false;
    if (activeDoc.isFrozen && !revisionOpen) return false;
    if (isAdmin || isDeptHead || userRole === 'supervisor') return true;
    const isFinal = isOfficialReportFinalStatus(activeDoc.status);
    return !isFinal && activeDoc.created_by_uid === userProfile.uid;
  }, [activeDoc, isAdmin, isDeptHead, userRole, userProfile.uid, revisionOpen]);

  const canUnlockRevision = useMemo(() => {
    if (!activeDoc || !activeDoc.isFrozen) return false;
    if (isAdmin || isDeptHead || userRole === 'supervisor') return true;
    return !isOfficialReportFinalStatus(activeDoc.status) && activeDoc.created_by_uid === userProfile.uid;
  }, [activeDoc, isAdmin, isDeptHead, userRole, userProfile.uid]);

  const handleImportBab2Seed = async () => {
    if (!isAdmin) return;
    try {
      const count = await importMasterBurungBab2Seed(resolvedActorIdentity.nama || 'Administrator');
      onNotify(`Master ${count} jenis burung BAB 2 berhasil diimpor ke database server.`);
    } catch (err: any) {
      onNotify(`Gagal impor BAB 2: ${err?.message || 'Error'}`);
    }
  };

  const handleLogCustomSpeciesForReview = async (namaInput: string, report: OfficialReportDocument) => {
    const clean = namaInput.trim();
    if (!clean) return;
    const id = `revsp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    await submitCustomSpeciesForAdminReview({
      id,
      namaInput: clean,
      namaNormalized: clean.toLowerCase(),
      reportId: report.id,
      documentNumber: report.documentNumber,
      reportType: report.reportType,
      pelaporNama: resolvedActorIdentity.nama,
      pelaporNip: resolvedActorIdentity.nip,
      pleton: resolvedActorIdentity.pleton,
      statusReview: 'Menunggu review admin',
      createdAtIso: getServerAdjustedNow().toISOString(),
    }).catch(() => {});
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="font-heading text-lg font-bold text-[#263238] dark:text-white">
            Laporan Resmi WHU (WOR · WSR · WHR)
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            <span>Dokumen resmi A4 PT Angkasa Pura Indonesia Bandara Soekarno-Hatta (BAB 2 &amp; Waktu Server WIB).</span>
            {serverWibLabel && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E8F7F7] text-[#0E6B6E] font-mono text-[11px] font-bold">
                <Clock className="w-3 h-3" />
                <span>Server: {serverWibLabel}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-col">
            <label className="text-[10px] font-semibold text-[#64748B] leading-none mb-1">
              Tgl Kegiatan (Opsional WIB)
            </label>
            <input
              type="date"
              value={createActivityDate}
              onChange={(e) => setCreateActivityDate(e.target.value)}
              title="Bulan & tahun nomor dokumen otomatis mengikuti tanggal kegiatan (WIB); kosongkan untuk hari ini (WIB)"
              className="min-h-[38px] px-2.5 py-1 text-xs rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-white"
            />
          </div>
          <button
            type="button"
            disabled={isCreating}
            onClick={() => handleCreateNewReport('WOR')}
            className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Buat WOR (PATROL)</span>
          </button>
          <button
            type="button"
            disabled={isCreating}
            onClick={() => handleCreateNewReport('WSR')}
            className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Buat WSR (STRIKE)</span>
          </button>
          <button
            type="button"
            disabled={isCreating}
            onClick={() => handleCreateNewReport('WHR')}
            className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold bg-[#C2410C] hover:bg-[#9A3412] text-white flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Buat WHR (OCC)</span>
          </button>
          <button
            type="button"
            disabled={isCreating}
            onClick={() => setWaQuickOpen(true)}
            className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            title="Fitur Cepat: Tempel teks WhatsApp untuk isi otomatis WOR/WSR/WHR atau salin template WA"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Cepat via Salin WA</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() =>
                setWorkspaceMode((prev) => (prev === 'admin' ? 'editor' : 'admin'))
              }
              className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer ${
                workspaceMode === 'admin'
                  ? 'bg-[#263238] text-white border-[#263238]'
                  : 'bg-white dark:bg-slate-800 text-[#263238] dark:text-white border-[#CBD5E1]'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Master BAB 2 &amp; Aturan</span>
            </button>
          )}
        </div>
      </div>

      {/* Admin BAB 2 & Settings Panel */}
      {isAdmin && workspaceMode === 'admin' ? (
        <AdminMasterAndSettingsPanel
          masterSpecies={masterSpecies}
          customReviews={customReviews}
          settings={reportSettings}
          actorName={resolvedActorIdentity.nama || 'Administrator'}
          onImportSeed={handleImportBab2Seed}
          onSaveSpecies={(item) => saveMasterBurungBab2Item(item, resolvedActorIdentity.nama)}
          onSaveSettings={(next) => saveOfficialReportSettings(next)}
          onUpdateReview={(rev) => submitCustomSpeciesForAdminReview(rev)}
          onNotify={onNotify}
          onClose={() => setWorkspaceMode('editor')}
        />
      ) : (
        /* Main Layout: Document List + Active Editor / A4 Preview */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left List */}
          <div className="xl:col-span-4 bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 rounded-xl p-3 space-y-3">
            <div className="flex items-center gap-1 bg-[#F5F7F9] dark:bg-slate-800 p-1 rounded-lg">
              {(['ALL', 'WOR', 'WSR', 'WHR'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterType(t)}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${
                    filterType === t
                      ? 'bg-white dark:bg-slate-900 text-[#0F172A] dark:text-white shadow-xs'
                      : 'text-[#64748B] hover:text-[#263238]'
                  }`}
                >
                  {t === 'ALL' ? 'Semua' : t}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari No. Dokumen, pelapor, status..."
                className="w-full min-h-[38px] pl-9 pr-3 text-xs rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263238] dark:text-white"
              />
            </div>

            {filteredReports.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#64748B] space-y-2">
                <FileText className="w-8 h-8 mx-auto text-[#CBD5E1]" />
                <p>Belum ada dokumen resmi pada filter ini.</p>
                <p>Pilih tombol Buat WOR, WSR, atau WHR di atas untuk memulai.</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
                {filteredReports.map((doc) => {
                  const theme = getAccentTheme(doc.reportType);
                  const isSelected = activeDoc?.id === doc.id;
                  const val = validateOfficialReport(doc, getServerAdjustedNow(), masterSpecies);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleSelectReport(doc)}
                      className={`w-full text-left p-3 rounded-lg border transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#F8FAFC] dark:bg-slate-800 border-[#0E6B6E] ring-1 ring-[#0E6B6E]/30'
                          : 'bg-white dark:bg-slate-900 border-[#E5E7EB] dark:border-slate-800 hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[11px] font-bold px-2 py-0.5 rounded border"
                          style={{
                            color: theme.textHex,
                            backgroundColor: theme.softHex,
                            borderColor: theme.borderHex,
                          }}
                        >
                          {doc.reportType} · {doc.docCode}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {doc.isFrozen && (
                            <span title="Data dibekukan" className="inline-flex items-center">
                              <Lock className="w-3 h-3 text-[#0E6B6E]" />
                            </span>
                          )}
                          <span className="text-[11px] font-semibold text-[#334155] dark:text-slate-300">
                            {doc.status}
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 font-mono text-xs font-bold text-[#0F172A] dark:text-white tabular-nums">
                        {doc.documentNumber}
                      </div>
                      <div className="mt-1 text-[11px] text-[#64748B] flex items-center justify-between gap-2">
                        <span className="truncate">{doc.pelapor?.nama || 'Belum diisi'}</span>
                        <span className="tabular-nums flex-shrink-0">{doc.waktuLaporanWib}</span>
                      </div>
                      {val.needsDraftWatermark && (
                        <div className="mt-1 text-[10px] text-[#B91C1C] font-medium">
                          {val.contradictions.length > 0
                            ? `${val.contradictions.length} kontradiksi`
                            : val.missingFields.length > 0
                            ? `${val.missingFields.length} field belum lengkap`
                            : 'Menunggu verifikasi/finalisasi'}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Workspace */}
          <div className="xl:col-span-8 space-y-4">
            {!activeDoc || !activeValidation ? (
              <div className="bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
                <FileText className="w-10 h-10 mx-auto text-[#94A3B8]" />
                <h2 className="text-sm font-bold text-[#263238] dark:text-white">
                  Pilih atau Buat Dokumen Resmi WHU
                </h2>
                <p className="text-xs text-[#64748B] max-w-md mx-auto">
                  Setiap dokumen memperoleh nomor urut bulanan otomatis, menggunakan Master Spesies BAB 2 dan waktu server WIB, serta mencetak PDF A4 dinamis dengan pengesahan terikat pada halaman terakhir.
                </p>
              </div>
            ) : (
              <>
                {/* Toolbar */}
                <div className="bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 p-1 bg-[#F5F7F9] dark:bg-slate-800 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setWorkspaceMode('editor')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 transition cursor-pointer ${
                          workspaceMode === 'editor'
                            ? 'bg-white dark:bg-slate-900 text-[#0F172A] dark:text-white shadow-xs'
                            : 'text-[#64748B]'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Formulir &amp; Validasi</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceMode('preview')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 transition cursor-pointer ${
                          workspaceMode === 'preview'
                            ? 'bg-white dark:bg-slate-900 text-[#0F172A] dark:text-white shadow-xs'
                            : 'text-[#64748B]'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Pratinjau A4</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canEditSelected && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSaveCurrent()}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0E6B6E] hover:bg-[#0B5557] text-white transition cursor-pointer disabled:opacity-50"
                      >
                        {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleCopyActiveToWhatsApp}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white flex items-center gap-1.5 transition cursor-pointer"
                      title="Salin ringkasan laporan ini ke format WhatsApp"
                    >
                      {copiedWaId === activeDoc.id ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedWaId === activeDoc.id ? 'Tersalin ke WA' : 'Salin ke WhatsApp'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => printOfficialReportToPdf(activeDoc, masterSpecies)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold bg-[#263238] hover:bg-[#1E293B] text-white flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Cetak PDF A4</span>
                    </button>

                    {(isAdmin || activeDoc.status === 'Draft' || activeDoc.status === 'Initial Report') && !activeDoc.isFrozen && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await onDeleteReport(activeDoc.id);
                            setSelectedId(null);
                            setDraftDoc(null);
                          } catch (err: any) {
                            onNotify(err?.message || 'Gagal menghapus dokumen resmi.');
                          }
                        }}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center gap-1 transition cursor-pointer"
                        title="Hapus Dokumen"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Frozen Banner + Logged Revision Unlock */}
                {activeDoc.isFrozen && (
                  <div className="bg-[#F0FDFA] dark:bg-slate-900 border border-[#99F6E4] dark:border-teal-800 rounded-xl p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-[#0F766E] dark:text-teal-300 font-semibold flex items-center gap-1.5">
                        <Lock className="w-4 h-4 flex-shrink-0" />
                        <span>
                          Data dibekukan pada {activeDoc.frozenAtWib || activeDoc.waktuLaporanWib}. Pratinjau &amp; PDF membaca snapshot beku.
                        </span>
                      </div>
                      {canUnlockRevision && !revisionOpen && (
                        <button
                          type="button"
                          onClick={() => setRevisionOpen(true)}
                          className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold border border-[#0F766E] text-[#0F766E] bg-white hover:bg-[#CCFBF1] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Buka Revisi (Dengan Alasan)</span>
                        </button>
                      )}
                    </div>
                    {revisionOpen && (
                      <div className="pt-2 border-t border-[#99F6E4] flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={revisionReason}
                          onChange={(e) => setRevisionReason(e.target.value)}
                          placeholder="Wajib ketik alasan revisi dokumen beku (tercatat di log revisi)..."
                          className="flex-1 min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#0F766E] bg-white text-[#0F172A]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setRevisionOpen(false);
                            setRevisionReason('');
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#CBD5E1] bg-white text-[#475569] cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    )}
                    {activeDoc.revisionLogs && activeDoc.revisionLogs.length > 0 && (
                      <div className="text-[11px] text-[#334155] space-y-0.5 pt-1">
                        <div className="font-bold">Riwayat Revisi Tercatat ({activeDoc.revisionLogs.length}):</div>
                        {activeDoc.revisionLogs.map((log) => (
                          <div key={log.id}>
                            • {log.timestampWib} — <strong>{log.actorNama}</strong> (NIP {log.actorNip}): {log.reason}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Validation & Workflow Panel (ONLY in App UI — NEVER in Printed A4 Document) */}
                <div className="bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] dark:border-slate-800 pb-2.5">
                    <div>
                      <div className="text-xs font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#0E6B6E]" />
                        <span>Panel Validasi Aplikasi &amp; Alur Pengesahan</span>
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Checklist kelengkapan dan kontradiksi hanya tampil di editor aplikasi (tidak pernah dicetak ke PDF A4).
                      </p>
                    </div>
                    <div className="text-xs font-mono font-bold text-[#0F172A] dark:text-white">
                      {activeDoc.documentNumber} · {activeDoc.status}
                    </div>
                  </div>

                  {/* Contradictions */}
                  {activeValidation.contradictions.length > 0 && (
                    <div className="p-3 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B] space-y-1">
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                        <span>Kontradiksi Ditemukan ({activeValidation.contradictions.length})</span>
                      </div>
                      <ul className="list-disc pl-5 text-xs space-y-0.5">
                        {activeValidation.contradictions.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Missing Fields */}
                  {activeValidation.missingFields.length > 0 ? (
                    <div className="p-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] space-y-1">
                      <div className="text-xs font-bold">
                        Field Belum Lengkap ({activeValidation.missingFields.length})
                      </div>
                      <ul className="list-disc pl-5 text-xs space-y-0.5">
                        {activeValidation.missingFields.map((m, idx) => (
                          <li key={idx}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    activeValidation.contradictions.length === 0 && (
                      <div className="p-2.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] text-xs font-semibold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                        <span>Seluruh field wajib terisi konsisten tanpa kontradiksi (Bab III = Bab VII terverifikasi).</span>
                      </div>
                    )
                  )}

                  {/* Watermark Notice & Workflow Buttons */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                    <div className="text-[11px] text-[#64748B]">
                      {activeValidation.needsDraftWatermark ? (
                        <span className="text-[#B91C1C] font-semibold">
                          Watermark &ldquo;DRAFT - BELUM TERVALIDASI&rdquo; aktif pada PDF: {activeValidation.watermarkReason}
                        </span>
                      ) : (
                        <span className="text-[#15803D] font-semibold">
                          Dokumen tervalidasi resmi — siap cetak tanpa watermark Draft.
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeDoc.reportType === 'WOR' && (
                        <>
                          {(canEditSelected || (!activeDoc.isFrozen && activeDoc.status === 'Draft')) && (
                            <button
                              type="button"
                              onClick={() => handleTransitionStatus('Menunggu Verifikasi')}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#93C5FD] text-[#1E40AF] bg-[#EFF6FF] hover:bg-[#DBEAFE] cursor-pointer"
                            >
                              Ajukan Verifikasi (Bekukan)
                            </button>
                          )}
                          {isDeptHead && (
                            <>
                              <button
                                type="button"
                                onClick={handleVerifyDeptHead}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#0E6B6E] text-[#0E6B6E] hover:bg-[#E8F7F7] cursor-pointer"
                              >
                                Verifikasi (Department Head)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTransitionStatus('Tervalidasi')}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1D4ED8] text-white hover:bg-[#1E40AF] cursor-pointer"
                              >
                                Sahkan Tervalidasi
                              </button>
                            </>
                          )}
                        </>
                      )}

                      {activeDoc.reportType === 'WSR' && (
                        <>
                          {(canEditSelected || activeDoc.status === 'Initial Report') && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleTransitionStatus('Initial Report')}
                                className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#FCA5A5] text-[#991B1B] bg-[#FEF2F2] cursor-pointer"
                              >
                                Initial Report
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTransitionStatus('Preliminary Report')}
                                className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#FCA5A5] text-[#991B1B] bg-[#FEF2F2] cursor-pointer"
                              >
                                Preliminary Report (Bekukan)
                              </button>
                            </>
                          )}
                          {isDeptHead && (
                            <>
                              <button
                                type="button"
                                onClick={handleVerifyDeptHead}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#0E6B6E] text-[#0E6B6E] hover:bg-[#E8F7F7] cursor-pointer"
                              >
                                Verifikasi (Department Head)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTransitionStatus('Final Report')}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold bg-[#B91C1C] text-white hover:bg-[#991B1B] cursor-pointer"
                              >
                                Final Report
                              </button>
                            </>
                          )}
                        </>
                      )}

                      {activeDoc.reportType === 'WHR' && (
                        <>
                          {(canEditSelected || !activeDoc.isFrozen) && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleTransitionStatus('Menunggu Verifikasi')}
                                className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#FDBA74] text-[#9A3412] bg-[#FFF7ED] cursor-pointer"
                              >
                                Ajukan Verifikasi (Bekukan)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTransitionStatus('Dalam Monitoring')}
                                className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#FDBA74] text-[#9A3412] bg-[#FFF7ED] cursor-pointer"
                              >
                                Dalam Monitoring
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTransitionStatus('Perlu Tindak Lanjut')}
                                className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#FDBA74] text-[#9A3412] bg-[#FFF7ED] cursor-pointer"
                              >
                                Perlu Tindak Lanjut
                              </button>
                            </>
                          )}
                          {isDeptHead && (
                            <>
                              <button
                                type="button"
                                onClick={handleVerifyDeptHead}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#0E6B6E] text-[#0E6B6E] hover:bg-[#E8F7F7] cursor-pointer"
                              >
                                Verifikasi (Department Head)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTransitionStatus('Selesai')}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold bg-[#C2410C] text-white hover:bg-[#9A3412] cursor-pointer"
                              >
                                Sahkan Selesai
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Editor OR Preview */}
                {workspaceMode === 'preview' ? (
                  <div className="bg-[#E2E8F0] dark:bg-slate-950 p-3 sm:p-5 rounded-xl overflow-x-auto border border-[#CBD5E1] dark:border-slate-800">
                    <div
                      className="mx-auto"
                      dangerouslySetInnerHTML={{ __html: previewHtml }}
                    />
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 rounded-xl p-4 space-y-5">
                    {!canEditSelected && (
                      <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-xs text-[#475569] flex items-center gap-2">
                        <Lock className="w-4 h-4 flex-shrink-0" />
                        <span>
                          {activeDoc.isFrozen
                            ? 'Dokumen ini sedang dibekukan. Buka Revisi (Dengan Alasan) bila perlu mengubah isi.'
                            : 'Dokumen sudah disahkan/final atau milik pleton lain sehingga bersifat baca-saja untuk peran Anda.'}
                        </span>
                      </div>
                    )}

                    {/* Optional Fact Import from Logged Records */}
                    {canEditSelected && (
                      <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-slate-800/50 border border-[#E5E7EB] dark:border-slate-700 flex flex-col sm:flex-row sm:items-center gap-2">
                        <div className="text-xs font-semibold text-[#334155] dark:text-slate-200 flex items-center gap-1.5 flex-shrink-0">
                          <Download className="w-4 h-4 text-[#0E6B6E]" />
                          <span>Tarik Data Nyata Log (Opsional):</span>
                        </div>
                        <select
                          value={selectedSourceId}
                          onChange={(e) => setSelectedSourceId(e.target.value)}
                          className="flex-1 min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-white"
                        >
                          <option value="">— Pilih catatan lapangan tersimpan —</option>
                          {activeDoc.reportType === 'WOR' &&
                            (appState.harian || []).map((h) => (
                              <option key={h.id} value={h.id}>
                                {h.tanggal} · {h.shift} · {h.zona} ({h.pic})
                              </option>
                            ))}
                          {activeDoc.reportType === 'WSR' &&
                            (appState.strike || []).map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.nomor || s.id} · {s.tanggal} · {s.maskapai} ({s.jenis_satwa})
                              </option>
                            ))}
                          {activeDoc.reportType === 'WHR' &&
                            (appState.occurrence || []).map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.nomor || o.id} · {o.tanggal} · {o.lokasi} ({o.jenis})
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          disabled={!selectedSourceId}
                          onClick={handleImportRealOperationalSource}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 hover:border-[#0E6B6E] text-[#0F172A] dark:text-white disabled:opacity-40 cursor-pointer"
                        >
                          Salin Fakta
                        </button>
                      </div>
                    )}

                    {/* Pelapor Identity (Read-only from Account) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-[#F8FAFC] dark:bg-slate-800/40 border border-[#E5E7EB] dark:border-slate-700 text-xs">
                      <div>
                        <span className="text-[#64748B] block">Pelapor (Akun Login)</span>
                        <span className="font-bold text-[#0F172A] dark:text-white">
                          {activeDoc.pelapor?.nama || 'Belum diisi'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">NIP / NIK Pelapor</span>
                        <span className="font-mono font-bold text-[#0F172A] dark:text-white">
                          {activeDoc.pelapor?.nip || 'Belum diisi'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Waktu Laporan (WIB Server)</span>
                        <span className="font-mono font-bold text-[#0F172A] dark:text-white">
                          {activeDoc.waktuLaporanWib}
                        </span>
                      </div>
                    </div>

                    {/* WOR FORM */}
                    {activeDoc.reportType === 'WOR' && activeDoc.worData && (
                      <WorEditorSection
                        reportId={activeDoc.id}
                        allReports={reports}
                        wor={activeDoc.worData}
                        officers={officers}
                        masterSpecies={masterSpecies}
                        masterLoaded={masterLoaded}
                        settings={reportSettings}
                        isAdmin={isAdmin}
                        isDeptHead={isDeptHead}
                        actorIdentity={resolvedActorIdentity}
                        zoneSpeciesInput={zoneSpeciesInput}
                        setZoneSpeciesInput={setZoneSpeciesInput}
                        disabled={!canEditSelected}
                        onImportMasterClick={handleImportBab2Seed}
                        onLogCustomSpecies={(nama) =>
                          handleLogCustomSpeciesForReview(nama, activeDoc)
                        }
                        onChange={(nextWor) =>
                          updateDraft((prev) => ({ ...prev, worData: nextWor }))
                        }
                        onSyncServerReport={(updatedDoc) => {
                          setDraftDoc(structuredClone(updatedDoc));
                          onSyncReport?.(updatedDoc);
                        }}
                        onNotify={onNotify}
                      />
                    )}

                    {/* WSR FORM */}
                    {activeDoc.reportType === 'WSR' && activeDoc.wsrData && (
                      <WsrEditorSection
                        wsr={activeDoc.wsrData}
                        masterSpecies={masterSpecies}
                        masterLoaded={masterLoaded}
                        expiryMinutes={reportSettings.weatherExpiryMinutes}
                        isAdmin={isAdmin}
                        disabled={!canEditSelected}
                        onImportMasterClick={handleImportBab2Seed}
                        onLogCustomSpecies={(nama) =>
                          handleLogCustomSpeciesForReview(nama, activeDoc)
                        }
                        onChange={(nextWsr) =>
                          updateDraft((prev) => ({ ...prev, wsrData: nextWsr }))
                        }
                        onNotify={onNotify}
                      />
                    )}

                    {/* WHR FORM */}
                    {activeDoc.reportType === 'WHR' && activeDoc.whrData && (
                      <WhrEditorSection
                        whr={activeDoc.whrData}
                        masterSpecies={masterSpecies}
                        masterLoaded={masterLoaded}
                        expiryMinutes={reportSettings.weatherExpiryMinutes}
                        isAdmin={isAdmin}
                        disabled={!canEditSelected}
                        onImportMasterClick={handleImportBab2Seed}
                        onLogCustomSpecies={(nama) =>
                          handleLogCustomSpeciesForReview(nama, activeDoc)
                        }
                        onChange={(nextWhr) =>
                          updateDraft((prev) => ({ ...prev, whrData: nextWhr }))
                        }
                        onNotify={onNotify}
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * ADMIN BAB 2 MASTER SPECIES, CUSTOM REVIEW & SETTINGS PANEL
 * ========================================================================== */
const AdminMasterAndSettingsPanel: React.FC<{
  masterSpecies: MasterBurungBab2Item[];
  customReviews: CustomSpeciesReviewItem[];
  settings: OfficialReportSettings;
  actorName: string;
  onImportSeed: () => Promise<void>;
  onSaveSpecies: (item: MasterBurungBab2Item) => Promise<void>;
  onSaveSettings: (next: OfficialReportSettings) => Promise<void>;
  onUpdateReview: (rev: CustomSpeciesReviewItem) => Promise<void>;
  onNotify: (msg: string) => void;
  onClose: () => void;
}> = ({
  masterSpecies,
  customReviews,
  settings,
  actorName,
  onImportSeed,
  onSaveSpecies,
  onSaveSettings,
  onUpdateReview,
  onNotify,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [expiryMin, setExpiryMin] = useState(String(settings.weatherExpiryMinutes));
  const [periodicMin, setPeriodicMin] = useState(String(settings.worPeriodicIntervalMinutes));
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    setExpiryMin(String(settings.weatherExpiryMinutes));
    setPeriodicMin(String(settings.worPeriodicIntervalMinutes));
  }, [settings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return masterSpecies;
    return masterSpecies.filter(
      (s) =>
        s.nama_lokal.toLowerCase().includes(q) ||
        s.nama_latin.toLowerCase().includes(q) ||
        s.kode.toLowerCase().includes(q)
    );
  }, [masterSpecies, search]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 rounded-xl p-4 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
        <div>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0E6B6E]" />
            <span>Administrasi Master Spesies BAB 2 &amp; Parameter Laporan Resmi</span>
          </h2>
          <p className="text-xs text-[#64748B]">
            Master 60 jenis burung BAB 2 bersifat read-only bagi petugas. Hanya Administrator dapat mengimpor, menonaktifkan, atau meninjau spesies baru.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#CBD5E1] cursor-pointer"
        >
          Kembali ke Editor Laporan
        </button>
      </div>

      {/* Settings */}
      <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] space-y-3">
        <h3 className="text-xs font-bold uppercase text-[#263238]">
          Konfigurasi Jendela Cuaca &amp; Interval Patroli WOR
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Masa Berlaku Cuaca (Menit)
            </label>
            <input
              type="number"
              min={10}
              max={360}
              value={expiryMin}
              onChange={(e) => setExpiryMin(e.target.value)}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Interval Snapshot Cuaca Berkala WOR (Menit)
            </label>
            <input
              type="number"
              min={5}
              max={180}
              value={periodicMin}
              onChange={(e) => setPeriodicMin(e.target.value)}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              const exp = Math.max(10, Number(expiryMin) || 60);
              const per = Math.max(5, Number(periodicMin) || 30);
              await onSaveSettings({
                id: 'default',
                weatherExpiryMinutes: exp,
                worPeriodicIntervalMinutes: per,
                updatedAtIso: getServerAdjustedNow().toISOString(),
                updatedBy: actorName,
              });
              onNotify('Pengaturan jendela cuaca & interval berkala disimpan.');
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0E6B6E] text-white cursor-pointer"
          >
            Simpan Parameter
          </button>
        </div>
      </div>

      {/* Custom Species Review Queue */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase text-[#92400E]">
          Antrean Review Spesies &ldquo;Lainnya (belum terdaftar)&rdquo; ({customReviews.length})
        </h3>
        {customReviews.length === 0 ? (
          <div className="text-xs text-[#64748B] italic p-3 rounded border border-[#E5E7EB]">
            Belum ada input spesies manual dari petugas lapangan.
          </div>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {customReviews.map((rev) => (
              <div
                key={rev.id}
                className="p-2.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB]/60 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-[#0F172A]">
                    {rev.namaInput}{' '}
                    <span className="font-normal text-[#64748B]">
                      ({rev.reportType} · {rev.documentNumber})
                    </span>
                  </div>
                  <div className="text-[11px] text-[#475569]">
                    Pelapor: {rev.pelaporNama} (NIP {rev.pelaporNip}) · Status:{' '}
                    <strong>{rev.statusReview}</strong>
                  </div>
                </div>
                {rev.statusReview === 'Menunggu review admin' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateReview({
                          ...rev,
                          statusReview: 'Disetujui',
                          reviewedAtIso: getServerAdjustedNow().toISOString(),
                          reviewedBy: actorName,
                        })
                      }
                      className="px-2.5 py-1 rounded bg-[#15803D] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Tandai Disetujui
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateReview({
                          ...rev,
                          statusReview: 'Ditolak',
                          reviewedAtIso: getServerAdjustedNow().toISOString(),
                          reviewedBy: actorName,
                        })
                      }
                      className="px-2.5 py-1 rounded bg-[#B91C1C] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Tolak
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Master BAB 2 Import & Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase text-[#1D4ED8]">
              Master Jenis Burung BAB 2 ({masterSpecies.length} spesies terdaftar)
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Diurutkan alfabetis berdasarkan nama lokal Indonesia. Catatan verifikasi ejaan (BRG-012, BRG-019, BRG-041, BRG-055) dipertahankan.
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={async () => {
              setImporting(true);
              try {
                await onImportSeed();
              } finally {
                setImporting(false);
              }
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1D4ED8] text-white cursor-pointer disabled:opacity-50"
          >
            {importing ? 'Mengimpor 60 Spesies...' : 'Impor / Sinkronkan 60 Spesies BAB 2'}
          </button>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter kode, nama lokal, atau nama latin..."
          className="w-full sm:w-80 min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
        />

        <div className="max-h-80 overflow-auto border border-[#E5E7EB] rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#0F172A] text-white sticky top-0">
              <tr>
                <th className="p-2">Kode</th>
                <th className="p-2">Nama Lokal (Nama Latin)</th>
                <th className="p-2">Kategori Risiko BAB 2</th>
                <th className="p-2">Skor</th>
                <th className="p-2">Verifikasi Ejaan</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.map((item) => (
                <tr key={item.kode} className={item.aktif ? 'bg-white' : 'bg-[#F8FAFC] opacity-60'}>
                  <td className="p-2 font-mono font-bold">{item.kode}</td>
                  <td className="p-2">
                    <span className="font-semibold">{item.nama_lokal}</span>{' '}
                    <span className="italic text-[#475569]">({item.nama_latin})</span>
                  </td>
                  <td className="p-2">{item.kategori_risiko}</td>
                  <td className="p-2 font-mono">{item.skor_risiko}</td>
                  <td className="p-2 text-[11px] text-[#B45309]">
                    {item.ejaan_perlu_verifikasi ? `Catatan: ${item.ejaan_perlu_verifikasi}` : '—'}
                  </td>
                  <td className="p-2">
                    <button
                      type="button"
                      onClick={() => onSaveSpecies({ ...item, aktif: !item.aktif })}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                        item.aktif
                          ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                          : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                      }`}
                    >
                      {item.aktif ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-[#64748B]">
                    {masterSpecies.length === 0
                      ? 'Data BAB 2 belum diimpor. Klik tombol Impor di atas.'
                      : 'Tidak ada hasil pencarian.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * WOR EDITOR SUBCOMPONENT
 * ========================================================================== */
const WorEditorSection: React.FC<{
  reportId: string;
  allReports: OfficialReportDocument[];
  wor: NonNullable<OfficialReportDocument['worData']>;
  officers: PetugasWildlife[];
  masterSpecies: MasterBurungBab2Item[];
  masterLoaded: boolean;
  settings: OfficialReportSettings;
  isAdmin: boolean;
  isDeptHead: boolean;
  actorIdentity: { uid: string; nama: string; nip: string; pleton: string; jabatan: string };
  zoneSpeciesInput: Record<
    string,
    {
      spesies: string;
      meta: SpeciesSelectionMeta | null;
      jumlah: string;
      perilaku: string;
      lokasiDetail: string;
    }
  >;
  setZoneSpeciesInput: React.Dispatch<
    React.SetStateAction<
      Record<
        string,
        {
          spesies: string;
          meta: SpeciesSelectionMeta | null;
          jumlah: string;
          perilaku: string;
          lokasiDetail: string;
        }
      >
    >
  >;
  disabled: boolean;
  onImportMasterClick: () => void;
  onLogCustomSpecies: (nama: string) => void;
  onChange: (next: NonNullable<OfficialReportDocument['worData']>) => void;
  onSyncServerReport?: (doc: OfficialReportDocument) => void;
  onNotify: (msg: string) => void;
}> = ({
  reportId,
  allReports,
  wor,
  officers,
  masterSpecies,
  masterLoaded,
  settings,
  isAdmin,
  isDeptHead,
  actorIdentity,
  zoneSpeciesInput,
  setZoneSpeciesInput,
  disabled,
  onImportMasterClick,
  onLogCustomSpecies,
  onChange,
  onSyncServerReport,
  onNotify,
}) => {
  const summary = useMemo(() => computeWorSummary(wor), [wor]);
  const worMetrics = useMemo(() => computeUnifiedWorMetrics(wor), [wor]);
  const matrix: WorRecapMatrix = useMemo(
    () => computeWorRecapMatrix(wor, masterSpecies),
    [wor, masterSpecies]
  );
  const [newPersonelName, setNewPersonelName] = useState('');
  const [patrolBusy, setPatrolBusy] = useState(false);
  const [corrBusy, setCorrBusy] = useState(false);
  const [manualShiftSelected, setManualShiftSelected] = useState(false);

  const worRef = useRef(wor);
  worRef.current = wor;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    setManualShiftSelected(false);
  }, [reportId]);

  // Dept Head Manual Time Correction Modal state
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [corrDate, setCorrDate] = useState(wor.tanggalPatroli);
  const [corrStart, setCorrStart] = useState(wor.waktuPatroliMulai);
  const [corrEnd, setCorrEnd] = useState(wor.waktuPatroliSelesai);
  const [corrReason, setCorrReason] = useState('');

  const patrolTiming: PatrolTimingState = wor.patrolTiming || createEmptyPatrolTiming();
  const canDeptHeadCorrect = isDeptHead || isAdmin;

  // Periodic weather capture while patrol is running (uses refs so form edits do not reset interval)
  useEffect(() => {
    if (disabled || patrolTiming.status !== 'berjalan') return;
    const intervalMs = Math.max(5, settings.worPeriodicIntervalMinutes || 30) * 60 * 1000;
    const timer = setInterval(async () => {
      try {
        const snap = await fetchOfficialWeatherSnapshot({
          expiryMinutes: settings.weatherExpiryMinutes,
        });
        snap.label = 'Berkala';
        const latestWor = worRef.current;
        onChangeRef.current({
          ...latestWor,
          weatherSnapshots: [...(latestWor.weatherSnapshots || []), snap],
        });
      } catch {
        // ignore transient periodic fetch error
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [disabled, patrolTiming.status, settings.worPeriodicIntervalMinutes, settings.weatherExpiryMinutes]);

  const handlePatrolAction = async (action: 'start' | 'pause' | 'resume' | 'finish') => {
    if (disabled || patrolBusy) return;
    if (action === 'start') {
      const overlap = findActiveWorPatrolForPod(allReports, actorIdentity.uid, reportId);
      if (overlap) {
        onNotify(
          `Diblokir: Anda masih memiliki patroli aktif pada ${overlap.documentNumber}. Selesaikan patroli tersebut terlebih dahulu.`
        );
        return;
      }
    }

    setPatrolBusy(true);
    try {
      const res = await callServerPatrolAction({
        action,
        reportId,
        shiftDinas: wor.shiftDinas,
        tanggalPatroli: wor.tanggalPatroli,
      });

      const currentWor = worRef.current;
      let nextSnapshots = [...(currentWor.weatherSnapshots || [])];
      let nextCond = currentWor.kondisiCuaca;
      let nextVis = currentWor.jarakPandang;
      let nextTemp = currentWor.suhuKelembaban;
      let nextWind = currentWor.angin;

      if (action === 'start' || action === 'finish') {
        const snap = await fetchOfficialWeatherSnapshot({
          expiryMinutes: settings.weatherExpiryMinutes,
        }).catch(() => null);
        if (snap) {
          snap.label = action === 'start' ? 'Awal' : 'Akhir';
          nextSnapshots = [...nextSnapshots, snap];
          if (snap.available) {
            if (nextCond.mode === 'unfilled' && snap.kondisiCuaca) {
              nextCond = createValueTriState(snap.kondisiCuaca);
            }
            if (nextVis.mode === 'unfilled' && snap.jarakPandangText) {
              nextVis = createValueTriState(snap.jarakPandangText);
            }
            if (nextTemp.mode === 'unfilled' && snap.suhuC !== null) {
              nextTemp = createValueTriState(
                `${snap.suhuC}°C${snap.kelembabanPct !== null ? ` / ${snap.kelembabanPct}%` : ''}`
              );
            }
            if (nextWind.mode === 'unfilled' && snap.anginText) {
              nextWind = createValueTriState(snap.anginText);
            }
          }
        }
      }

      const nextWor: NonNullable<OfficialReportDocument['worData']> = {
        ...currentWor,
        tanggalPatroli: res.tanggalPatroli || currentWor.tanggalPatroli,
        shiftDinas: res.shiftDinas || currentWor.shiftDinas,
        waktuPatroliMulai: res.waktuPatroliMulai || currentWor.waktuPatroliMulai,
        waktuPatroliSelesai: res.waktuPatroliSelesai || currentWor.waktuPatroliSelesai,
        durasiPatroliMenit:
          typeof res.durasiPatroliMenit === 'number'
            ? res.durasiPatroliMenit
            : currentWor.durasiPatroliMenit,
        patrolTiming: {
          ...res.patrolTiming,
          diLuarJamDinasAlasan:
            currentWor.patrolTiming?.diLuarJamDinasAlasan ||
            res.patrolTiming.diLuarJamDinasAlasan ||
            '',
        },
        weatherSnapshots: nextSnapshots,
        kondisiCuaca: nextCond,
        jarakPandang: nextVis,
        suhuKelembaban: nextTemp,
        angin: nextWind,
      };

      if (res.report && onSyncServerReport) {
        onSyncServerReport({
          ...res.report,
          worData: nextWor,
        });
      } else {
        onChange(nextWor);
      }

      const labelMap = {
        start: `Patroli dimulai (Server WIB ${res.waktuPatroliMulai}).`,
        pause: 'Patroli dijeda.',
        resume: 'Patroli dilanjutkan.',
        finish: `Patroli selesai (${res.durasiPatroliMenit} menit aktif).`,
      };
      onNotify(labelMap[action]);
    } catch (err: any) {
      onNotify(err?.message || 'Gagal memproses timer patroli.');
    } finally {
      setPatrolBusy(false);
    }
  };

  const handleApplyDeptHeadCorrection = async () => {
    if (!canDeptHeadCorrect || corrBusy) return;
    if (!corrReason.trim() || !/^\d{2}:\d{2}$/.test(corrStart) || !/^\d{2}:\d{2}$/.test(corrEnd)) {
      onNotify('Tanggal, jam mulai, jam selesai (HH:mm), dan alasan koreksi wajib diisi.');
      return;
    }
    setCorrBusy(true);
    try {
      const updatedDoc = await correctPatrolTimeOnServer({
        reportId,
        tanggalPatroli: corrDate || wor.tanggalPatroli,
        waktuPatroliMulai: corrStart,
        waktuPatroliSelesai: corrEnd,
        reason: corrReason.trim(),
      });
      if (onSyncServerReport) {
        onSyncServerReport(updatedDoc);
      } else if (updatedDoc.worData) {
        onChange(updatedDoc.worData);
      }
      setCorrectionOpen(false);
      setCorrReason('');
      onNotify('Koreksi waktu patroli Dept Head diterapkan dan dicatat di server.');
    } catch (err: any) {
      onNotify(err?.message || 'Gagal menerapkan koreksi waktu patroli di server.');
    } finally {
      setCorrBusy(false);
    }
  };

  const updateZone = (zoneCode: string, updater: (z: WorZoneEntry) => WorZoneEntry) => {
    onChange({
      ...wor,
      zones: wor.zones.map((z) => (z.zoneCode === zoneCode ? updater(z) : z)),
    });
  };

  return (
    <div className="space-y-6">
      {/* Server Patrol Timer Controls (Dept Head correction remains accessible on frozen reports) */}
      <div className="p-3.5 rounded-xl border border-[#93C5FD] bg-[#EFF6FF]/60 dark:bg-slate-800/60 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-[#1E40AF] dark:text-blue-300 flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              <span>Kontrol Waktu Patroli (Stempel Waktu Server WIB)</span>
            </div>
            <p className="text-[11px] text-[#475569] dark:text-slate-400">
              Jam mulai, selesai, jeda, dan durasi dihitung otomatis oleh server (jam perangkat diabaikan). Dinas Malam (20.00–08.00) menjaga tanggal awal dinas.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded text-[11px] font-bold bg-white border border-[#93C5FD] text-[#1E40AF] uppercase">
            Status: {patrolTiming.status.replace('_', ' ')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {patrolTiming.status === 'belum_mulai' && (
            <button
              type="button"
              disabled={disabled || patrolBusy}
              onClick={() => handlePatrolAction('start')}
              className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              <span>Mulai Patroli</span>
            </button>
          )}
          {patrolTiming.status === 'berjalan' && (
            <>
              <button
                type="button"
                disabled={disabled || patrolBusy}
                onClick={() => handlePatrolAction('pause')}
                className="min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-bold bg-[#D97706] hover:bg-[#B45309] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Pause className="w-4 h-4" />
                <span>Jeda</span>
              </button>
              <button
                type="button"
                disabled={disabled || patrolBusy}
                onClick={() => handlePatrolAction('finish')}
                className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Square className="w-4 h-4" />
                <span>Selesai Patroli</span>
              </button>
            </>
          )}
          {patrolTiming.status === 'jeda' && (
            <>
              <button
                type="button"
                disabled={disabled || patrolBusy}
                onClick={() => handlePatrolAction('resume')}
                className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold bg-[#0E6B6E] hover:bg-[#0B5557] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                <span>Lanjut Patroli</span>
              </button>
              <button
                type="button"
                disabled={disabled || patrolBusy}
                onClick={() => handlePatrolAction('finish')}
                className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Square className="w-4 h-4" />
                <span>Selesai Patroli</span>
              </button>
            </>
          )}

          {canDeptHeadCorrect && (
            <button
              type="button"
              disabled={corrBusy}
              onClick={() => {
                setCorrDate(wor.tanggalPatroli);
                setCorrStart(wor.waktuPatroliMulai);
                setCorrEnd(wor.waktuPatroliSelesai);
                setCorrectionOpen((v) => !v);
              }}
              className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#CBD5E1] bg-white text-[#263238] cursor-pointer disabled:opacity-50"
            >
              Koreksi Waktu (Dept Head)
            </button>
          )}
        </div>

        {patrolTiming.diLuarJamDinas && (
          <div className="p-2.5 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] space-y-1.5">
            <div className="text-xs font-bold text-[#B91C1C]">
              Tanda: Di luar jam dinas shift {wor.shiftDinas || '(terdeteksi server)'}
            </div>
            <input
              type="text"
              disabled={disabled}
              value={patrolTiming.diLuarJamDinasAlasan || ''}
              onChange={(e) =>
                onChange({
                  ...wor,
                  patrolTiming: {
                    ...patrolTiming,
                    diLuarJamDinasAlasan: e.target.value,
                  },
                })
              }
              placeholder="Wajib ketik alasan patroli di luar jam dinas..."
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded border border-[#FCA5A5] bg-white text-[#0F172A] disabled:opacity-60"
            />
          </div>
        )}

        {correctionOpen && canDeptHeadCorrect && (
          <div className="p-3 rounded-lg border border-[#0E6B6E] bg-white space-y-2">
            <div className="text-xs font-bold text-[#0E6B6E]">
              Koreksi Manual Waktu Patroli (Khusus Department Head / Admin — Tersimpan Langsung di Server)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="date"
                disabled={corrBusy}
                value={corrDate}
                onChange={(e) => setCorrDate(e.target.value)}
                className="min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#CBD5E1]"
              />
              <input
                type="time"
                disabled={corrBusy}
                value={corrStart}
                onChange={(e) => setCorrStart(e.target.value)}
                className="min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#CBD5E1]"
              />
              <input
                type="time"
                disabled={corrBusy}
                value={corrEnd}
                onChange={(e) => setCorrEnd(e.target.value)}
                className="min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#CBD5E1]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                disabled={corrBusy}
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="Alasan koreksi waktu (wajib tercatat pada log audit & dokumen)..."
                className="flex-1 min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#CBD5E1]"
              />
              <button
                type="button"
                disabled={corrBusy}
                onClick={handleApplyDeptHeadCorrection}
                className="min-h-[36px] px-3 py-1 rounded bg-[#0E6B6E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {corrBusy ? 'Menyimpan...' : 'Terapkan Koreksi'}
              </button>
            </div>
          </div>
        )}
      </div>

      <fieldset disabled={disabled} className="space-y-6">

      {/* Section I */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8] border-b border-[#E5E7EB] pb-1.5">
          I. Data Kegiatan &amp; Operasional
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">
              Tanggal Patroli (Tanggal Shift)
            </label>
            <input
              type="date"
              readOnly={patrolTiming.status !== 'belum_mulai' && !canDeptHeadCorrect}
              value={wor.tanggalPatroli}
              onChange={(e) => onChange({ ...wor, tanggalPatroli: e.target.value })}
              className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] read-only:bg-[#F8FAFC]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Dinas Shift</label>
            <select
              value={wor.shiftDinas}
              onChange={(e) => {
                setManualShiftSelected(true);
                onChange({ ...wor, shiftDinas: e.target.value as any });
              }}
              className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] bg-white"
            >
              <option value="">— Pilih Shift —</option>
              <option value="Dinas Pagi">Dinas Pagi (08.00–20.00)</option>
              <option value="Dinas Malam">Dinas Malam (20.00–08.00)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Pleton</label>
            <input
              type="text"
              value={wor.pleton}
              onChange={(e) => onChange({ ...wor, pleton: e.target.value })}
              placeholder="Contoh: Pleton Alpha"
              className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">
              Waktu Mulai {patrolTiming.status === 'belum_mulai' ? '(WIB)' : '(Server WIB)'}
            </label>
            <input
              type={patrolTiming.status === 'belum_mulai' ? 'time' : 'text'}
              readOnly={patrolTiming.status !== 'belum_mulai'}
              value={
                patrolTiming.status === 'belum_mulai'
                  ? wor.waktuPatroliMulai || ''
                  : wor.waktuPatroliMulai
                  ? `${wor.waktuPatroliMulai} WIB`
                  : ''
              }
              onChange={(e) => {
                const startVal = e.target.value;
                const autoDur = computePatrolDurationMinutes(startVal, wor.waktuPatroliSelesai);
                const suggested = startVal ? suggestWorShiftFromTime(startVal).shortShift : wor.shiftDinas;
                onChange({
                  ...wor,
                  waktuPatroliMulai: startVal,
                  shiftDinas: !manualShiftSelected ? suggested : wor.shiftDinas,
                  durasiPatroliMenit: autoDur !== null ? autoDur : wor.durasiPatroliMenit,
                });
              }}
              placeholder="Klik Mulai Patroli / HH:mm"
              className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] read-only:bg-[#F8FAFC] font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">
              Waktu Selesai {patrolTiming.status === 'belum_mulai' ? '(WIB)' : '(Server WIB)'}
            </label>
            <input
              type={patrolTiming.status === 'belum_mulai' ? 'time' : 'text'}
              readOnly={patrolTiming.status !== 'belum_mulai'}
              value={
                patrolTiming.status === 'belum_mulai'
                  ? wor.waktuPatroliSelesai || ''
                  : wor.waktuPatroliSelesai
                  ? `${wor.waktuPatroliSelesai} WIB`
                  : ''
              }
              onChange={(e) => {
                const endVal = e.target.value;
                const autoDur = computePatrolDurationMinutes(wor.waktuPatroliMulai, endVal);
                onChange({
                  ...wor,
                  waktuPatroliSelesai: endVal,
                  durasiPatroliMenit: autoDur !== null ? autoDur : wor.durasiPatroliMenit,
                });
              }}
              placeholder="Klik Selesai Patroli / HH:mm"
              className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] read-only:bg-[#F8FAFC] font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">
              Durasi Aktif (Menit)
            </label>
            <input
              type="text"
              readOnly
              value={
                wor.durasiPatroliMenit !== null
                  ? `${wor.durasiPatroliMenit} menit${patrolTiming.totalBreakMenit > 0 ? ` (jeda ${patrolTiming.totalBreakMenit} mnt)` : ''}`
                  : ''
              }
              placeholder="Otomatis dari mulai–selesai"
              className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <TriStateInput
            label="Kendaraan / Unit Patroli"
            field={wor.kendaraanUnit}
            placeholder="Contoh: WHU-01 / Mobil Patroli"
            onChange={(next) => onChange({ ...wor, kendaraanUnit: next })}
          />
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#263238]">Petugas POD</label>
            <div className="flex gap-2">
              <select
                value={newPersonelName}
                onChange={(e) => setNewPersonelName(e.target.value)}
                className="flex-1 min-h-[40px] px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
              >
                <option value="">— Pilih Personel —</option>
                {officers.map((o) => (
                  <option key={o.id} value={o.nama}>
                    {o.nama} ({o.pleton})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!newPersonelName.trim()) return;
                  if (!wor.personelBertugas.includes(newPersonelName.trim())) {
                    onChange({
                      ...wor,
                      personelBertugas: [...wor.personelBertugas, newPersonelName.trim()],
                    });
                  }
                  setNewPersonelName('');
                }}
                className="min-h-[40px] px-3 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
              >
                Tambah
              </button>
            </div>
            {wor.personelBertugas.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {wor.personelBertugas.map((p) => (
                  <span
                    key={p}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-[#EFF6FF] text-[#1E40AF] border border-[#93C5FD] rounded"
                  >
                    {p}
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...wor,
                          personelBertugas: wor.personelBertugas.filter((x) => x !== p),
                        })
                      }
                      className="text-[#B91C1C] font-bold ml-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <TriStateInput
          label="Situasi Operasional (Opsional — diisi hanya fakta lapangan)"
          field={wor.situasiOperasional || createUnfilledTriState()}
          placeholder="Isi fakta kondisi lalu lintas / runway jika diamati (atau kosongkan)"
          onChange={(next) => onChange({ ...wor, situasiOperasional: next })}
        />

        {/* Weather Snapshot Capture */}
        <WeatherSnapshotCard
          title={`Cuaca & Suhu Patroli (${(wor.weatherSnapshots || []).length} snapshot tercatat)`}
          snapshot={(wor.weatherSnapshots || [])[(wor.weatherSnapshots || []).length - 1] || null}
          expiryMinutes={settings.weatherExpiryMinutes}
          disabled={disabled}
          onUpdate={(snap) => {
            snap.label = (wor.weatherSnapshots || []).length === 0 ? 'Awal' : 'Berkala';
            onChange({
              ...wor,
              weatherSnapshots: [...(wor.weatherSnapshots || []), snap],
              kondisiCuaca: snap.kondisiCuaca
                ? createValueTriState(snap.kondisiCuaca)
                : wor.kondisiCuaca,
              jarakPandang: snap.jarakPandangText
                ? createValueTriState(snap.jarakPandangText)
                : wor.jarakPandang,
              suhuKelembaban:
                snap.suhuC !== null
                  ? createValueTriState(
                      `${snap.suhuC}°C${snap.kelembabanPct !== null ? ` / ${snap.kelembabanPct}%` : ''}`
                    )
                  : wor.suhuKelembaban,
              angin: snap.anginText ? createValueTriState(snap.anginText) : wor.angin,
            });
          }}
          onNotify={onNotify}
        />
      </div>

      {/* Section II */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8] border-b border-[#E5E7EB] pb-1.5">
          II. Rute Patroli, Pemeriksaan Geospasial &amp; Cuaca
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TriStateInput
            label="Rute Area Patroli"
            field={wor.ruteAreaPatroli || createUnfilledTriState()}
            placeholder="Contoh: Perimeter Selatan -> RWY 07R/25L -> East Cross"
            onChange={(next) => onChange({ ...wor, ruteAreaPatroli: next })}
          />
          <TriStateInput
            label="Fokus Grid"
            field={wor.fokusGrid || createUnfilledTriState()}
            placeholder="Contoh: Grid A01 / Sub-area Z1-06"
            onChange={(next) => onChange({ ...wor, fokusGrid: next })}
          />
          <TriStateInput
            label="Koordinat Lat/Long (Opsional)"
            field={wor.koordLatLong || createUnfilledTriState()}
            placeholder="Contoh: -6.125600, 106.655900"
            onChange={(next) => onChange({ ...wor, koordLatLong: next })}
          />
          <TriStateInput
            label="Radius Aktif (Opsional)"
            field={wor.radiusAktif || createUnfilledTriState()}
            placeholder="Contoh: 500 m"
            onChange={(next) => onChange({ ...wor, radiusAktif: next })}
          />
          <TriStateInput
            label="Kondisi Cuaca"
            field={wor.kondisiCuaca}
            placeholder="Otomatis dari snapshot METAR/BMKG atau isi manual"
            onChange={(next) => onChange({ ...wor, kondisiCuaca: next })}
          />
          <TriStateInput
            label="Jarak Pandang (Visibility)"
            field={wor.jarakPandang}
            placeholder="Contoh: 10 km"
            onChange={(next) => onChange({ ...wor, jarakPandang: next })}
          />
          <TriStateInput
            label="Suhu / Kelembaban"
            field={wor.suhuKelembaban}
            placeholder="Contoh: 31°C / 74%"
            onChange={(next) => onChange({ ...wor, suhuKelembaban: next })}
          />
          <TriStateInput
            label="Angin (Arah / Kecepatan)"
            field={wor.angin}
            placeholder="Contoh: 090° / 8 kt"
            onChange={(next) => onChange({ ...wor, angin: next })}
          />
        </div>
      </div>

      {/* Section III */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
            III. Hasil Observasi per Zona (Zona 1 – Zona 6)
          </h3>
          <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
            Diamati: {summary.observedZoneCount}/6 · Tidak diamati: {worMetrics.tidakDiamatiZoneCount}
          </span>
        </div>

        {/* Live Single-Source Summary Bar */}
        <div className="sticky top-0 z-10 p-2.5 rounded-xl bg-[#EFF6FF] border border-[#93C5FD] flex flex-wrap items-center justify-between gap-2 shadow-2xs">
          <span className="text-xs font-extrabold text-[#1E3A8A] tabular-nums">
            {worMetrics.liveBarText}
          </span>
          <span className="text-[11px] font-medium text-[#334155]">
            Ada temuan: <b>{worMetrics.zonesWithFindings.length}</b> · Nihil:{' '}
            <b>{worMetrics.nihilZoneCount}</b> · Tidak diamati:{' '}
            <b>{worMetrics.tidakDiamatiZoneCount}</b> · Belum diamati:{' '}
            <b>{worMetrics.unobservedZoneCount}</b>
          </span>
        </div>

        <div className="space-y-3">
          {wor.zones.map((z) => {
            const isKritis = z.isZonaKritis ?? (z.zoneCode === 'Z1' || z.zoneCode === 'Z2' || z.zoneCode === 'Z3');
            const draftInput = zoneSpeciesInput[z.zoneCode] || {
              spesies: '',
              meta: null,
              jumlah: '',
              perilaku: '',
              lokasiDetail: '',
            };
            const zoneCount = z.spesiesList.reduce((acc, s) => acc + (Number(s.jumlah) || 0), 0);
            const isTidakDiamati = z.statusPengamatan === 'Tidak diamati' || Boolean(z.tidakDiamati);
            return (
              <div
                key={z.zoneCode}
                className="p-3 rounded-lg border border-[#CBD5E1] dark:border-slate-700 space-y-2.5 bg-[#F8FAFC]/60 dark:bg-slate-800/30"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-[#1D4ED8]">
                      {z.zoneCode}
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-white">
                      {z.zoneName}
                    </span>
                    {isKritis && (
                      <span className="px-1.5 py-0.5 text-[10px] font-extrabold rounded bg-[#FEF2F2] text-[#B91C1C] border border-[#FCA5A5] uppercase">
                        Zona kritis
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateZone(z.zoneCode, (cur) => ({
                          ...cur,
                          statusPengamatan: 'Belum diamati',
                          nihilTemuan: false,
                          tidakDiamati: false,
                        }))
                      }
                      className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                        z.statusPengamatan === 'Belum diamati' && !isTidakDiamati
                          ? 'bg-[#64748B] text-white border-[#64748B]'
                          : 'bg-white text-[#64748B] border-[#CBD5E1]'
                      }`}
                    >
                      Belum diamati
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateZone(z.zoneCode, (cur) => ({
                          ...cur,
                          statusPengamatan: 'Sudah diamati',
                          tidakDiamati: false,
                        }))
                      }
                      className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                        z.statusPengamatan === 'Sudah diamati' && !isTidakDiamati
                          ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                          : 'bg-white text-[#1D4ED8] border-[#93C5FD]'
                      }`}
                    >
                      Sudah diamati
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateZone(z.zoneCode, (cur) => ({
                          ...cur,
                          statusPengamatan: 'Tidak diamati',
                          tidakDiamati: true,
                          nihilTemuan: false,
                          spesiesList: [],
                          upayaMenit: null,
                          upayaTitik: null,
                        }))
                      }
                      className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                        isTidakDiamati
                          ? 'bg-[#334155] text-white border-[#334155]'
                          : 'bg-white text-[#475569] border-[#CBD5E1]'
                      }`}
                    >
                      Tidak diamati
                    </button>
                  </div>
                </div>

                {z.statusPengamatan === 'Sudah diamati' && !isTidakDiamati && (
                  <div className="space-y-2.5 pt-1 border-t border-[#E2E8F0]">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                          Upaya (Menit)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={z.upayaMenit ?? ''}
                          onChange={(e) =>
                            updateZone(z.zoneCode, (cur) => ({
                              ...cur,
                              upayaMenit: e.target.value === '' ? null : Number(e.target.value),
                            }))
                          }
                          className="w-full min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                          Jumlah Titik Pantau
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={z.upayaTitik ?? ''}
                          onChange={(e) =>
                            updateZone(z.zoneCode, (cur) => ({
                              ...cur,
                              upayaTitik: e.target.value === '' ? null : Number(e.target.value),
                            }))
                          }
                          className="w-full min-h-[36px] px-2.5 py-1 text-xs rounded border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div className="col-span-2 flex items-center justify-end">
                        <button
                          type="button"
                          disabled={zoneCount > 0}
                          onClick={() =>
                            updateZone(z.zoneCode, (cur) => ({
                              ...cur,
                              tidakDiamati: false,
                              nihilTemuan: !cur.nihilTemuan,
                            }))
                          }
                          className={`min-h-[36px] px-3 py-1 rounded text-xs font-semibold border cursor-pointer disabled:opacity-40 ${
                            z.nihilTemuan
                              ? 'bg-[#263238] text-white border-[#263238]'
                              : 'bg-white text-[#263238] border-[#CBD5E1]'
                          }`}
                        >
                          {z.nihilTemuan ? '✓ Zona ini nihil satwa' : 'Zona ini nihil satwa'}
                        </button>
                      </div>
                    </div>

                    {/* Add Species Finding from BAB 2 Master */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                      <div className="sm:col-span-4">
                        <SpeciesBab2Selector
                          masterSpecies={masterSpecies}
                          masterLoaded={masterLoaded}
                          valueLabel={draftInput.spesies}
                          selectedMeta={draftInput.meta}
                          disabled={disabled}
                          isAdmin={isAdmin}
                          onImportMasterClick={onImportMasterClick}
                          onSelect={({ displayLabel, meta }) =>
                            setZoneSpeciesInput((prev) => ({
                              ...prev,
                              [z.zoneCode]: {
                                ...draftInput,
                                spesies: displayLabel,
                                meta,
                              },
                            }))
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={draftInput.jumlah}
                          onChange={(e) =>
                            setZoneSpeciesInput((prev) => ({
                              ...prev,
                              [z.zoneCode]: { ...draftInput, jumlah: e.target.value },
                            }))
                          }
                          placeholder="Ekor (>=1)"
                          className="w-full min-h-[38px] px-2.5 py-1 text-xs rounded-lg border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          value={draftInput.perilaku || ''}
                          onChange={(e) =>
                            setZoneSpeciesInput((prev) => ({
                              ...prev,
                              [z.zoneCode]: { ...draftInput, perilaku: e.target.value },
                            }))
                          }
                          placeholder="Perilaku / aktivitas"
                          className="w-full min-h-[38px] px-2.5 py-1 text-xs rounded-lg border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          value={draftInput.lokasiDetail}
                          onChange={(e) =>
                            setZoneSpeciesInput((prev) => ({
                              ...prev,
                              [z.zoneCode]: { ...draftInput, lokasiDetail: e.target.value },
                            }))
                          }
                          placeholder="Sub-area / titik"
                          className="w-full min-h-[38px] px-2.5 py-1 text-xs rounded-lg border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          disabled={masterSpecies.length === 0}
                          onClick={() => {
                            const qty = Number(draftInput.jumlah);
                            if (!draftInput.spesies.trim() || !Number.isInteger(qty) || qty < 1) {
                              onNotify('Pilih spesies dari BAB 2 (atau Lainnya) dan isi jumlah bilangan bulat minimal 1 ekor.');
                              return;
                            }
                            if (draftInput.meta?.isUnregistered) {
                              onLogCustomSpecies(draftInput.spesies.trim());
                            }
                            updateZone(z.zoneCode, (cur) => ({
                              ...cur,
                              nihilTemuan: false,
                              tidakDiamati: false,
                              spesiesList: mergeZoneSpeciesRows(cur.spesiesList, {
                                id: `sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
                                spesies: draftInput.spesies.trim(),
                                jumlah: qty,
                                perilaku: (draftInput.perilaku || '').trim() || undefined,
                                lokasiDetail: draftInput.lokasiDetail.trim() || undefined,
                                speciesKode: draftInput.meta?.kode || null,
                                namaLokal: draftInput.meta?.namaLokal,
                                namaLatin: draftInput.meta?.namaLatin,
                                kategoriRisikoBab2: draftInput.meta?.kategoriRisiko,
                                isUnregistered: Boolean(draftInput.meta?.isUnregistered),
                                statusReview: draftInput.meta?.statusReview || null,
                              }),
                            }));
                            setZoneSpeciesInput((prev) => ({
                              ...prev,
                              [z.zoneCode]: {
                                spesies: '',
                                meta: null,
                                jumlah: '',
                                perilaku: '',
                                lokasiDetail: '',
                              },
                            }));
                          }}
                          className="w-full min-h-[38px] px-2 py-1 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                        >
                          + Temuan
                        </button>
                      </div>
                    </div>

                    {z.spesiesList.length > 0 && (
                      <div className="space-y-1">
                        {z.spesiesList.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between text-xs px-2.5 py-1.5 bg-white rounded border border-[#E2E8F0]"
                          >
                            <div>
                              <strong>{item.spesies}</strong> · {item.jumlah} ekor
                              {item.perilaku && (
                                <span className="ml-1.5 text-[#334155]">
                                  · {item.perilaku}
                                </span>
                              )}
                              {item.kategoriRisikoBab2 && !item.isUnregistered && (
                                <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-[#EFF6FF] text-[#1E40AF]">
                                  {item.kategoriRisikoBab2}
                                </span>
                              )}
                              {item.isUnregistered && (
                                <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-[#FFFBEB] text-[#92400E] font-semibold">
                                  (*) belum terdaftar di BAB 2
                                </span>
                              )}
                              {item.lokasiDetail ? ` · (${item.lokasiDetail})` : ''}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateZone(z.zoneCode, (cur) => ({
                                  ...cur,
                                  spesiesList: cur.spesiesList.filter((x) => x.id !== item.id),
                                }))
                              }
                              className="text-[#B91C1C] text-xs font-bold cursor-pointer"
                            >
                              Hapus
                            </button>
                          </div>
                        ))}
                        <div className="text-right text-[11px] font-bold text-[#1D4ED8]">
                          Subtotal {z.zoneCode}: {zoneCount} ekor
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Section IV: Monitoring Habitat */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8] border-b border-[#E5E7EB] pb-1.5">
          IV. Monitoring Habitat &amp; Vegetasi
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TriStateInput
            label="Kondisi Vegetasi / Rumput"
            field={wor.kondisiVegetasiRumput || wor.statusHabitatGenanganVegetasi}
            placeholder="Catat tinggi/kondisi rumput aktual"
            onChange={(next) =>
              onChange({
                ...wor,
                kondisiVegetasiRumput: next,
                statusHabitatGenanganVegetasi: next,
              })
            }
          />
          <TriStateInput
            label="Kondisi Drainase / Genangan"
            field={wor.kondisiDrainaseGenangan || createUnfilledTriState()}
            placeholder="Catat kondisi saluran/genangan air aktual"
            onChange={(next) => onChange({ ...wor, kondisiDrainaseGenangan: next })}
          />
          <TriStateInput
            label="Potensi Wildlife Attractant"
            field={wor.potensiAttractant || createUnfilledTriState()}
            placeholder="Catat sumber pakan/genangan penarik satwa"
            onChange={(next) => onChange({ ...wor, potensiAttractant: next })}
          />
          <TriStateInput
            label="Habitat Management"
            field={wor.habitatManagement || createUnfilledTriState()}
            placeholder="Catat tindakan penataan habitat jika ada"
            onChange={(next) => onChange({ ...wor, habitatManagement: next })}
          />
        </div>
        <TriStateInput
          label="Area Perhatian Khusus"
          field={wor.areaPerhatianKhusus || createUnfilledTriState()}
          placeholder="Catat titik rawan khusus bila teramati"
          onChange={(next) => onChange({ ...wor, areaPerhatianKhusus: next })}
        />
      </div>

      {/* Section V */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8] border-b border-[#E5E7EB] pb-1.5">
          V. Tindakan Pengendalian
        </h3>
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#263238]">5.1 Pengendalian Non-Lethal (Semua kosong sampai dipilih)</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {(
              [
                ['mobileDispersal', 'Mobile Dispersal', 'mobileDispersalDetail'],
                ['auditoryDeterrent', 'Auditory Deterrent', 'auditoryDeterrentDetail'],
                ['visualDeterrent', 'Visual Deterrent', 'visualDeterrentDetail'],
                ['flywayMonitoring', 'Flyway Monitoring', 'flywayMonitoringDetail'],
                ['klaksonSirene', 'Klakson / Sirene Kendaraan', null],
                ['pyrotechnic', 'Pyrotechnic / Bird Scarer', null],
                ['penangkapanRelokasi', 'Penangkapan & Relokasi', null],
                ['lainnyaChecked', 'Lainnya', null],
              ] as const
            ).map(([key, label, detailKey]) => (
              <div key={key} className="p-2 rounded border border-[#E5E7EB] space-y-1.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(wor.nonLethal[key])}
                    onChange={(e) =>
                      onChange({
                        ...wor,
                        nonLethal: { ...wor.nonLethal, [key]: e.target.checked },
                      })
                    }
                  />
                  <span>{label}</span>
                </label>
                {detailKey && wor.nonLethal[key] && (
                  <input
                    type="text"
                    value={(wor.nonLethal[detailKey] as string) || ''}
                    onChange={(e) =>
                      onChange({
                        ...wor,
                        nonLethal: { ...wor.nonLethal, [detailKey]: e.target.value },
                      })
                    }
                    placeholder={`Catatan ${label} (opsional)`}
                    className="w-full min-h-[32px] px-2 py-1 text-[11px] rounded border border-[#CBD5E1] bg-white"
                  />
                )}
              </div>
            ))}
          </div>
          {wor.nonLethal.lainnyaChecked && (
            <input
              type="text"
              value={wor.nonLethal.lainnyaDetail}
              onChange={(e) =>
                onChange({
                  ...wor,
                  nonLethal: { ...wor.nonLethal, lainnyaDetail: e.target.value },
                })
              }
              placeholder="Rincian pengendalian non-lethal lainnya"
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          )}
        </div>

        <div className="space-y-2 pt-2">
          <div className="text-xs font-semibold text-[#263238]">5.2 Pengendalian Selective Lethal</div>
          <select
            value={wor.selectiveLethal.status}
            onChange={(e) =>
              onChange({
                ...wor,
                selectiveLethal: { ...wor.selectiveLethal, status: e.target.value as any },
              })
            }
            className="w-full sm:w-80 min-h-[40px] px-3 py-2 text-xs rounded-lg border border-[#CBD5E1] bg-white"
          >
            <option value="unselected">— Belum dipilih —</option>
            <option value="tidak_dilakukan">Tidak dilakukan tindakan selective lethal</option>
            <option value="dilakukan">Dilakukan tindakan selective lethal</option>
          </select>

          {wor.selectiveLethal.status === 'dilakukan' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={wor.selectiveLethal.spesies}
                onChange={(e) =>
                  onChange({
                    ...wor,
                    selectiveLethal: { ...wor.selectiveLethal, spesies: e.target.value },
                  })
                }
                placeholder="Spesies target"
                className="min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
              />
              <input
                type="number"
                min={1}
                step={1}
                value={wor.selectiveLethal.jumlah ?? ''}
                onChange={(e) =>
                  onChange({
                    ...wor,
                    selectiveLethal: {
                      ...wor.selectiveLethal,
                      jumlah: e.target.value === '' ? null : Number(e.target.value),
                    },
                  })
                }
                placeholder="Jumlah (ekor >= 1)"
                className="min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
              />
              <input
                type="text"
                value={wor.selectiveLethal.metode}
                onChange={(e) =>
                  onChange({
                    ...wor,
                    selectiveLethal: { ...wor.selectiveLethal, metode: e.target.value },
                  })
                }
                placeholder="Metode pelaksanaan"
                className="min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
              />
              <input
                type="text"
                value={wor.selectiveLethal.izinPelaksana}
                onChange={(e) =>
                  onChange({
                    ...wor,
                    selectiveLethal: { ...wor.selectiveLethal, izinPelaksana: e.target.value },
                  })
                }
                placeholder="Pelaksana / Izin terotorisasi"
                className="min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
              />
            </div>
          )}
        </div>
      </div>

      {/* Section VI */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
            VI. Kesimpulan &amp; Rekomendasi Mitigasi
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...wor,
                kesimpulanNarasi: polishIndonesianNarrative(wor.kesimpulanNarasi),
                tindakLanjutMitigasi: polishIndonesianNarrative(wor.tindakLanjutMitigasi),
              })
            }
            className="text-[11px] font-semibold text-[#0E6B6E] flex items-center gap-1 hover:underline cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Rapikan Bahasa (Tanpa Tambah Fakta)</span>
          </button>
        </div>

        <label className="flex items-center gap-2 p-2.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={wor.nihilTemuanKeseluruhan}
            onChange={(e) =>
              onChange({ ...wor, nihilTemuanKeseluruhan: e.target.checked })
            }
          />
          <span>Nihil temuan pada seluruh zona pengamatan (hanya sah jika ke-6 zona &ldquo;Sudah diamati&rdquo; dan total = 0)</span>
        </label>

        <div>
          <label className="block text-xs font-semibold text-[#263238] mb-1">Kesimpulan Patroli</label>
          <textarea
            rows={3}
            value={wor.kesimpulanNarasi}
            onChange={(e) => onChange({ ...wor, kesimpulanNarasi: e.target.value })}
            placeholder="Tulis kesimpulan berdasarkan temuan nyata di atas..."
            className="w-full px-3 py-2 text-xs rounded-lg border border-[#CBD5E1]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#263238] mb-1">Rencana Mitigasi</label>
          <textarea
            rows={2}
            value={wor.tindakLanjutMitigasi}
            onChange={(e) => onChange({ ...wor, tindakLanjutMitigasi: e.target.value })}
            placeholder="Tulis tindak lanjut atau mitigasi yang dilaksanakan..."
            className="w-full px-3 py-2 text-xs rounded-lg border border-[#CBD5E1]"
          />
        </div>
      </div>

      {/* Section VII Live Computed Recap Matrix Preview */}
      <div className="space-y-2">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
            VII. Rekapitulasi Matriks Lintas Zona (Otomatis dari Bab III)
          </h3>
          <span className="text-[11px] font-semibold text-[#0E6B6E]">
            {matrix.distinctSpeciesCount} jenis · {matrix.observedZoneCount}/6 zona diamati
          </span>
        </div>
        <div className="overflow-x-auto border border-[#CBD5E1] rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#0F172A] text-white">
              <tr>
                <th className="p-2 text-left">Jenis Satwa</th>
                <th className="p-2 text-left">Risiko BAB 2</th>
                {(['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'] as const).map((code) => (
                  <th key={code} className="p-2 text-center">
                    {code}
                  </th>
                ))}
                <th className="p-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {matrix.rows.map((r) => (
                <tr key={r.speciesKey}>
                  <td className="p-2 font-semibold">
                    {r.displayLabel}
                    {r.isUnregistered && (
                      <span className="ml-1 text-[10px] text-[#B45309]">(*)</span>
                    )}
                  </td>
                  <td className="p-2 text-[11px]">{r.kategoriRisikoBab2}</td>
                  {(['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'] as const).map((code) => (
                    <td
                      key={code}
                      className={`p-2 text-center tabular-nums ${
                        r.countsByZone[code] === 'BD' ? 'text-[#64748B] italic bg-[#F8FAFC]' : ''
                      }`}
                    >
                      {r.countsByZone[code]}
                    </td>
                  ))}
                  <td className="p-2 text-right font-bold tabular-nums">{r.totalEkor}</td>
                </tr>
              ))}
              {matrix.rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-3 text-center text-[#64748B] italic">
                    Belum ada temuan satwa tercatat pada Bab III.
                  </td>
                </tr>
              )}
              <tr className="bg-[#EFF6FF] font-bold">
                <td colSpan={2} className="p-2 text-right">
                  Total per Zona
                </td>
                {(['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'] as const).map((code) => (
                  <td key={code} className="p-2 text-center tabular-nums">
                    {matrix.zoneTotals[code]}
                  </td>
                ))}
                <td className="p-2 text-right text-[#1D4ED8] tabular-nums">
                  {matrix.totalPopulasiTeramati}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-[#64748B]">
          Keterangan: BD = Belum diamati (tidak dianggap 0 / nihil). Kategori Risiko BAB 2 bersifat read-only dari tabel master.
        </p>
      </div>
    </fieldset>
    </div>
  );
};

/* ============================================================================
 * WSR EDITOR SUBCOMPONENT
 * ========================================================================== */
const WsrEditorSection: React.FC<{
  wsr: NonNullable<OfficialReportDocument['wsrData']>;
  masterSpecies: MasterBurungBab2Item[];
  masterLoaded: boolean;
  expiryMinutes: number;
  isAdmin: boolean;
  disabled: boolean;
  onImportMasterClick: () => void;
  onLogCustomSpecies: (nama: string) => void;
  onChange: (next: NonNullable<OfficialReportDocument['wsrData']>) => void;
  onNotify: (msg: string) => void;
}> = ({
  wsr,
  masterSpecies,
  masterLoaded,
  expiryMinutes,
  isAdmin,
  disabled,
  onImportMasterClick,
  onLogCustomSpecies,
  onChange,
  onNotify,
}) => {
  const eventTargetIso =
    wsr.tanggalKejadian && wsr.waktuKejadianWib
      ? `${wsr.tanggalKejadian}T${wsr.waktuKejadianWib.slice(0, 5)}:00+07:00`
      : undefined;

  return (
    <fieldset disabled={disabled} className="space-y-6">
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#B91C1C] border-b border-[#E5E7EB] pb-1.5">
          I. Identitas, Waktu &amp; Cuaca Kejadian
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Tanggal Kejadian</label>
            <input
              type="date"
              value={wsr.tanggalKejadian}
              onChange={(e) => onChange({ ...wsr, tanggalKejadian: e.target.value })}
              className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Waktu Kejadian (WIB)</label>
            <input
              type="time"
              value={wsr.waktuKejadianWib}
              onChange={(e) => onChange({ ...wsr, waktuKejadianWib: e.target.value })}
              className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-[#CBD5E1]"
            />
          </div>
        </div>

        <WeatherSnapshotCard
          title="Cuaca Saat Kejadian Strike (WIII)"
          snapshot={wsr.weatherSnapshot}
          targetIso={eventTargetIso}
          expiryMinutes={expiryMinutes}
          disabled={disabled}
          showDelta
          onUpdate={(snap) => onChange({ ...wsr, weatherSnapshot: snap })}
          onNotify={onNotify}
        />
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#B91C1C] border-b border-[#E5E7EB] pb-1.5">
          II. Sumber Informasi
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {(
            [
              ['atcTower', 'ATC Tower'],
              ['pilot', 'Pilot / Crew'],
              ['groundHandling', 'Ground Handling / Maintenance'],
              ['patroliWhu', 'Patroli WHU'],
              ['lainnyaChecked', 'Lainnya'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 p-2 rounded border border-[#E5E7EB] cursor-pointer">
              <input
                type="checkbox"
                checked={wsr.sumberInformasi[key]}
                onChange={(e) =>
                  onChange({
                    ...wsr,
                    sumberInformasi: { ...wsr.sumberInformasi, [key]: e.target.checked },
                  })
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {wsr.sumberInformasi.lainnyaChecked && (
          <input
            type="text"
            value={wsr.sumberInformasi.lainnyaText}
            onChange={(e) =>
              onChange({
                ...wsr,
                sumberInformasi: { ...wsr.sumberInformasi, lainnyaText: e.target.value },
              })
            }
            placeholder="Sebutkan sumber informasi lainnya"
            className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
          />
        )}
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#B91C1C] border-b border-[#E5E7EB] pb-1.5">
          III. Data Penerbangan &amp; IV. Lokasi
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            ['maskapai', 'Maskapai', wsr.maskapai],
            ['flightNumber', 'Flight Number', wsr.flightNumber],
            ['tipePesawat', 'Tipe Pesawat', wsr.tipePesawat],
            ['registrasiPK', 'Registrasi (PK-...)', wsr.registrasiPK],
            ['ruteAsalTujuan', 'Rute Asal / Tujuan', wsr.ruteAsalTujuan],
            ['fasePenerbangan', 'Fase Penerbangan', wsr.fasePenerbangan],
            ['runwayTaxiway', 'Runway / Taxiway', wsr.runwayTaxiway],
            ['zonaLokasi', 'Zona / Lokasi', wsr.zonaLokasi],
            ['subArea', 'Sub-Area', wsr.subArea],
            ['koordinatGps', 'Koordinat GPS', wsr.koordinatGps],
          ].map(([key, label, val]) => (
            <div key={key}>
              <label className="block text-xs font-semibold text-[#263238] mb-1">{label}</label>
              <input
                type="text"
                value={val}
                onChange={(e) => onChange({ ...wsr, [key]: e.target.value } as any)}
                className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
              />
            </div>
          ))}
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Klasifikasi Area</label>
            <select
              value={wsr.areaSisiUdara}
              onChange={(e) => onChange({ ...wsr, areaSisiUdara: e.target.value as any })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
            >
              <option value="">— Pilih —</option>
              <option value="On-Airport">On-Airport</option>
              <option value="Off-Airport">Off-Airport</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#B91C1C] border-b border-[#E5E7EB] pb-1.5">
          V. Data Satwa (Master BAB 2) &amp; VI. Dampak Kerusakan
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Jenis Satwa (Master BAB 2)</label>
            <SpeciesBab2Selector
              masterSpecies={masterSpecies}
              masterLoaded={masterLoaded}
              valueLabel={wsr.jenisSatwa}
              selectedMeta={wsr.speciesMeta}
              disabled={disabled}
              isAdmin={isAdmin}
              onImportMasterClick={onImportMasterClick}
              onSelect={({ displayLabel, meta }) => {
                if (meta.isUnregistered && displayLabel.trim()) {
                  onLogCustomSpecies(displayLabel);
                }
                onChange({ ...wsr, jenisSatwa: displayLabel, speciesMeta: meta });
              }}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Status Identifikasi</label>
            <select
              value={wsr.statusIdentifikasi}
              onChange={(e) => onChange({ ...wsr, statusIdentifikasi: e.target.value as any })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
            >
              <option value="">— Pilih —</option>
              <option value="Terkonfirmasi">Terkonfirmasi</option>
              <option value="Belum Teridentifikasi">Belum Teridentifikasi</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Jumlah Satwa (Ekor &gt;= 1)</label>
            <input
              type="number"
              min={1}
              step={1}
              value={wsr.jumlahSatwa ?? ''}
              onChange={(e) =>
                onChange({
                  ...wsr,
                  jumlahSatwa: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
          {(
            [
              ['bangkaiUtuh', 'Bangkai Utuh'],
              ['serpihanBulu', 'Serpihan / Bulu / Sisa Jaringan'],
              ['darahJejak', 'Bercak Darah / Jejak'],
              ['satwaHidupTerlihat', 'Satwa Hidup Terlihat'],
              ['tidakDitemukanBuktiFisik', 'Tidak Ditemukan Bukti Fisik'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 p-2 rounded border border-[#E5E7EB] cursor-pointer">
              <input
                type="checkbox"
                checked={wsr.kondisiSatwa[key]}
                onChange={(e) =>
                  onChange({
                    ...wsr,
                    kondisiSatwa: { ...wsr.kondisiSatwa, [key]: e.target.checked },
                  })
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Indikasi Kerusakan Pesawat</label>
            <select
              value={wsr.indikasiKerusakan}
              onChange={(e) => onChange({ ...wsr, indikasiKerusakan: e.target.value as any })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
            >
              <option value="">— Pilih —</option>
              <option value="Tidak Ada">Tidak Ada</option>
              <option value="Ada">Ada</option>
              <option value="Belum Diketahui">Belum Diketahui</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Bagian Kerusakan (jika Ada)</label>
            <input
              type="text"
              value={wsr.bagianKerusakan}
              onChange={(e) => onChange({ ...wsr, bagianKerusakan: e.target.value })}
              placeholder="Contoh: Radome / Engine #1 Fan Blade"
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
        </div>
        <TriStateInput
          label="Dampak Operasional Penerbangan"
          field={wsr.dampakOperasional}
          placeholder="Isi dampak nyata jika ada (mis. delay, RTB, runway closure)"
          onChange={(next) => onChange({ ...wsr, dampakOperasional: next })}
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#B91C1C]">
            VII. Tindakan WHU (7 Langkah) &amp; VIII. Bukti
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...wsr,
                catatanTindakan: polishIndonesianNarrative(wsr.catatanTindakan),
                keteranganTindakLanjut: polishIndonesianNarrative(wsr.keteranganTindakLanjut),
              })
            }
            className="text-[11px] font-semibold text-[#0E6B6E] flex items-center gap-1 hover:underline cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Rapikan Bahasa</span>
          </button>
        </div>
        <div className="grid grid-cols-1 gap-1.5 text-xs">
          {(
            [
              ['step1TerimaInfoKoordinasiAtc', '1. Menerima informasi & koordinasi awal dengan ATC / AMC'],
              ['step2MenujuLokasiSweepingRunway', '2. Menuju lokasi & sweeping Runway / Taxiway'],
              ['step3AmankanBuktiFotoKoordinat', '3. Mengamankan bukti fisik, foto lapangan, & koordinat GPS'],
              ['step4PembersihanFodBangkai', '4. Pembersihan FOD / bangkai / sisa satwa'],
              ['step5IdentifikasiAtauKirimSampel', '5. Identifikasi spesies / pengamanan sampel DNA'],
              ['step6KoordinasiAirlineAmcMaintenance', '6. Koordinasi Airline / AMC / Maintenance pesawat'],
              ['step7FinalisasiLaporan', '7. Penyusunan & finalisasi laporan resmi WSR'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 p-2 rounded border border-[#E5E7EB] cursor-pointer">
              <input
                type="checkbox"
                checked={wsr.tindakanWhu[key]}
                onChange={(e) =>
                  onChange({
                    ...wsr,
                    tindakanWhu: { ...wsr.tindakanWhu, [key]: e.target.checked },
                  })
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <textarea
          rows={2}
          value={wsr.catatanTindakan}
          onChange={(e) => onChange({ ...wsr, catatanTindakan: e.target.value })}
          placeholder="Catatan tindakan lapangan..."
          className="w-full px-3 py-2 text-xs rounded-lg border border-[#CBD5E1]"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {(
            [
              ['fotoLapangan', 'Foto Lapangan'],
              ['fotoSampel', 'Foto Sampel / Bangkai'],
              ['rekamanKoordinat', 'Rekaman Koordinat GPS'],
              ['beritaAcaraAirlineAmc', 'Berita Acara Airline / AMC'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 p-2 rounded border border-[#E5E7EB] cursor-pointer">
              <input
                type="checkbox"
                checked={wsr.dokumentasiFisik[key]}
                onChange={(e) =>
                  onChange({
                    ...wsr,
                    dokumentasiFisik: { ...wsr.dokumentasiFisik, [key]: e.target.checked },
                  })
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Jumlah Foto (Berkas)</label>
            <input
              type="number"
              min={0}
              value={wsr.jumlahFoto ?? ''}
              onChange={(e) =>
                onChange({
                  ...wsr,
                  jumlahFoto: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Referensi Lampiran</label>
            <input
              type="text"
              value={wsr.referensiLampiran}
              onChange={(e) => onChange({ ...wsr, referensiLampiran: e.target.value })}
              placeholder="Nomor file / folder dokumentasi"
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 p-2.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={wsr.tindakLanjutSelesai}
            onChange={(e) => onChange({ ...wsr, tindakLanjutSelesai: e.target.checked })}
          />
          <span>Tindak lanjut dinyatakan selesai (syarat Final Report)</span>
        </label>

        <textarea
          rows={2}
          value={wsr.keteranganTindakLanjut}
          onChange={(e) => onChange({ ...wsr, keteranganTindakLanjut: e.target.value })}
          placeholder="Keterangan hasil tindak lanjut..."
          className="w-full px-3 py-2 text-xs rounded-lg border border-[#CBD5E1]"
        />
      </div>
    </fieldset>
  );
};

/* ============================================================================
 * WHR EDITOR SUBCOMPONENT
 * ========================================================================== */
const WhrEditorSection: React.FC<{
  whr: NonNullable<OfficialReportDocument['whrData']>;
  masterSpecies: MasterBurungBab2Item[];
  masterLoaded: boolean;
  expiryMinutes: number;
  isAdmin: boolean;
  disabled: boolean;
  onImportMasterClick: () => void;
  onLogCustomSpecies: (nama: string) => void;
  onChange: (next: NonNullable<OfficialReportDocument['whrData']>) => void;
  onNotify: (msg: string) => void;
}> = ({
  whr,
  masterSpecies,
  masterLoaded,
  expiryMinutes,
  isAdmin,
  disabled,
  onImportMasterClick,
  onLogCustomSpecies,
  onChange,
  onNotify,
}) => {
  const eventTargetIso =
    whr.tanggalKejadian && whr.waktuKejadianWib
      ? `${whr.tanggalKejadian}T${whr.waktuKejadianWib.slice(0, 5)}:00+07:00`
      : undefined;

  return (
    <fieldset disabled={disabled} className="space-y-6">
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#C2410C] border-b border-[#E5E7EB] pb-1.5">
          I. Identitas Kejadian, Cuaca &amp; II. Lokasi / Satwa (BAB 2)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Tanggal Kejadian</label>
            <input
              type="date"
              value={whr.tanggalKejadian}
              onChange={(e) => onChange({ ...whr, tanggalKejadian: e.target.value })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Waktu Kejadian (WIB)</label>
            <input
              type="time"
              value={whr.waktuKejadianWib}
              onChange={(e) => onChange({ ...whr, waktuKejadianWib: e.target.value })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Sumber Informasi</label>
            <input
              type="text"
              value={whr.sumberInformasi}
              onChange={(e) => onChange({ ...whr, sumberInformasi: e.target.value })}
              placeholder="Contoh: ATC Tower / Patroli WHU / AMC"
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Zona / Lokasi</label>
            <input
              type="text"
              value={whr.zonaLokasi}
              onChange={(e) => onChange({ ...whr, zonaLokasi: e.target.value })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Sub-Area</label>
            <input
              type="text"
              value={whr.subArea}
              onChange={(e) => onChange({ ...whr, subArea: e.target.value })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Koordinat GPS</label>
            <input
              type="text"
              value={whr.koordinatGps}
              onChange={(e) => onChange({ ...whr, koordinatGps: e.target.value })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
        </div>

        <WeatherSnapshotCard
          title="Cuaca Saat Kejadian Hazard (WIII)"
          snapshot={whr.weatherSnapshot}
          targetIso={eventTargetIso}
          expiryMinutes={expiryMinutes}
          disabled={disabled}
          showDelta
          onUpdate={(snap) => onChange({ ...whr, weatherSnapshot: snap })}
          onNotify={onNotify}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Jenis Satwa (Master BAB 2)</label>
            <SpeciesBab2Selector
              masterSpecies={masterSpecies}
              masterLoaded={masterLoaded}
              valueLabel={whr.jenisSatwa}
              selectedMeta={whr.speciesMeta}
              disabled={disabled || whr.jumlahNihil}
              isAdmin={isAdmin}
              onImportMasterClick={onImportMasterClick}
              onSelect={({ displayLabel, meta }) => {
                if (meta.isUnregistered && displayLabel.trim()) {
                  onLogCustomSpecies(displayLabel);
                }
                onChange({ ...whr, jenisSatwa: displayLabel, speciesMeta: meta });
              }}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Jumlah Satwa (Ekor &gt;= 1)</label>
            <input
              type="number"
              min={1}
              step={1}
              disabled={whr.jumlahNihil}
              value={whr.jumlahSatwa ?? ''}
              onChange={(e) =>
                onChange({
                  ...whr,
                  jumlahSatwa: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] disabled:bg-[#F1F5F9]"
            />
          </div>
          <div className="pt-5">
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...whr,
                  jumlahNihil: !whr.jumlahNihil,
                  jumlahSatwa: !whr.jumlahNihil ? 0 : whr.jumlahSatwa,
                })
              }
              className={`w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                whr.jumlahNihil
                  ? 'bg-[#263238] text-white border-[#263238]'
                  : 'bg-white text-[#263238] border-[#CBD5E1]'
              }`}
            >
              {whr.jumlahNihil ? '✓ Dinyatakan Nihil' : 'Nyatakan Nihil Satwa'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {(
            [
              ['hidupAktif', 'Hidup / Aktif'],
              ['terluka', 'Terluka'],
              ['mati', 'Mati / Bangkai'],
              ['berkelompok', 'Berkelompok'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 p-2 rounded border border-[#E5E7EB] cursor-pointer">
              <input
                type="checkbox"
                checked={whr.kondisiSatwa[key]}
                onChange={(e) =>
                  onChange({
                    ...whr,
                    kondisiSatwa: { ...whr.kondisiSatwa, [key]: e.target.checked },
                  })
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#C2410C]">
            III. Penilaian Bahaya, IV. Tindakan &amp; V. Status
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...whr,
                kronologi: polishIndonesianNarrative(whr.kronologi),
                hasilPenanganan: polishIndonesianNarrative(whr.hasilPenanganan),
              })
            }
            className="text-[11px] font-semibold text-[#0E6B6E] flex items-center gap-1 hover:underline cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Rapikan Bahasa</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Tingkat Risiko</label>
            <select
              value={whr.tingkatRisiko}
              onChange={(e) => onChange({ ...whr, tingkatRisiko: e.target.value as any })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
            >
              <option value="">— Pilih —</option>
              <option value="Rendah">Rendah</option>
              <option value="Sedang">Sedang</option>
              <option value="Tinggi">Tinggi</option>
              <option value="Kritis">Kritis</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Potensi Dampak Penerbangan</label>
            <input
              type="text"
              value={whr.potensiDampakPenerbangan}
              onChange={(e) => onChange({ ...whr, potensiDampakPenerbangan: e.target.value })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#263238] mb-1">Kronologi Kejadian</label>
          <textarea
            rows={3}
            value={whr.kronologi}
            onChange={(e) => onChange({ ...whr, kronologi: e.target.value })}
            className="w-full px-3 py-2 text-xs rounded-lg border border-[#CBD5E1]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {(
            [
              ['dispersalAkustik', 'Dispersal Akustik / Sirene'],
              ['dispersalPyrotechnic', 'Dispersal Pyrotechnic'],
              ['penangkapanRelokasi', 'Penangkapan & Relokasi'],
              ['monitoringBerkelanjutan', 'Monitoring Berkelanjutan'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 p-2 rounded border border-[#E5E7EB] cursor-pointer">
              <input
                type="checkbox"
                checked={whr.tindakanDispersal[key]}
                onChange={(e) =>
                  onChange({
                    ...whr,
                    tindakanDispersal: { ...whr.tindakanDispersal, [key]: e.target.checked },
                  })
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#263238] mb-1">Hasil Penanganan</label>
          <textarea
            rows={2}
            value={whr.hasilPenanganan}
            onChange={(e) => onChange({ ...whr, hasilPenanganan: e.target.value })}
            className="w-full px-3 py-2 text-xs rounded-lg border border-[#CBD5E1]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Status Dokumentasi</label>
            <select
              value={whr.dokumentasiStatus}
              onChange={(e) => onChange({ ...whr, dokumentasiStatus: e.target.value as any })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
            >
              <option value="">— Pilih —</option>
              <option value="Ada">Ada</option>
              <option value="Tidak Ada">Tidak Ada</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Keterangan Dokumentasi</label>
            <input
              type="text"
              value={whr.keteranganDokumentasi}
              onChange={(e) => onChange({ ...whr, keteranganDokumentasi: e.target.value })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#263238] mb-1">Status Tindak Lanjut</label>
            <select
              value={whr.statusTindakLanjut}
              onChange={(e) => onChange({ ...whr, statusTindakLanjut: e.target.value as any })}
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
            >
              <option value="">— Pilih —</option>
              <option value="Selesai">Selesai</option>
              <option value="Dalam Monitoring">Dalam Monitoring</option>
              <option value="Perlu Tindak Lanjut">Perlu Tindak Lanjut</option>
            </select>
          </div>
        </div>
      </div>
    </fieldset>
  );
};

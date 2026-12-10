import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Edit2,
  Info,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  X,
} from 'lucide-react';
import {
  DinasAktifSummary,
  JadwalDinasEntry,
  PenugasanHarianEntry,
  PetugasWildlife,
  PletonDefinition,
  RosterConfig,
  RosterModeType,
  ShiftDinasType,
  TipePenugasanHarian,
  UserAccountProfile,
} from '../types';
import {
  ComputedJadwalPreviewSlot,
  deleteJadwalDinasSlot,
  deletePenugasanHarian,
  fetchJadwalDinasMonth,
  fetchServerPletons,
  generateJadwalDinasMonth,
  saveJadwalDinasSlot,
  savePenugasanHarian,
  updateRosterConfigOnServer,
} from '../firebase/authAccountService';

interface RosterJadwalTabProps {
  isAdmin: boolean;
  viewMode: 'jadwal' | 'rekap';
  currentUserProfile?: UserAccountProfile | null;
  dinasAktif?: DinasAktifSummary | null;
  serverEpochOffsetMs?: number;
  activeMonth?: string;
  onDinasRefresh?: () => Promise<void> | void;
  onNotify?: (msg: string) => void;
}

const SHIFT_PLETONS = [
  'Pleton Alpha',
  'Pleton Bravo',
  'Pleton Charlie',
  'Pleton Delta',
] as const;

const ALL_PLETONS = [...SHIFT_PLETONS, 'Office Hour'] as const;

const TIPE_PENUGASAN_META: Record<
  TipePenugasanHarian,
  { label: string; short: string; cls: string }
> = {
  DINAMIS_TUGAS: {
    label: 'Penugasan Dinamis (Lintas Pleton)',
    short: 'Dinamis',
    cls: 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]',
  },
  BKO_TAMBAHAN: {
    label: 'BKO / Tambahan Regu',
    short: 'BKO',
    cls: 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]',
  },
  TUKAR_JAGA: {
    label: 'Tukar Jaga / Pengganti',
    short: 'Tukar Jaga',
    cls: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]',
  },
  IZIN_LEPAS: {
    label: 'Izin / Cuti / Lepas Jaga',
    short: 'Izin/Lepas',
    cls: 'bg-[#FFF0EE] text-[#B92B1C] border-[#F26657]',
  },
};

const PLETON_BADGE_STYLE: Record<string, string> = {
  'Pleton Alpha': 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]',
  'Pleton Bravo': 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]',
  'Pleton Charlie': 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]',
  'Pleton Delta': 'bg-[#EEF2FF] text-[#3730A3] border-[#818CF8]',
  'Office Hour': 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
};

function getWibMonthNow(serverEpochOffsetMs = 0): string {
  const d = new Date(Date.now() + serverEpochOffsetMs);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '12';
  return `${y}-${m}`;
}

function formatIndoDateShort(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(d);
}

export const RosterJadwalTab: React.FC<RosterJadwalTabProps> = ({
  isAdmin,
  viewMode,
  dinasAktif,
  serverEpochOffsetMs = 0,
  activeMonth,
  onDinasRefresh,
  onNotify,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    if (dinasAktif?.dateWib) return dinasAktif.dateWib.slice(0, 7);
    if (activeMonth && /^\d{4}-\d{2}$/.test(activeMonth)) return activeMonth;
    return getWibMonthNow(serverEpochOffsetMs);
  });

  const [pletons, setPletons] = useState<PletonDefinition[]>([]);
  const [staffMembers, setStaffMembers] = useState<PetugasWildlife[]>([]);
  const [rosterConfig, setRosterConfig] = useState<RosterConfig | null>(null);
  const [configDraft, setConfigDraft] = useState<RosterConfig | null>(null);
  const [entries, setEntries] = useState<JadwalDinasEntry[]>([]);
  const [penugasanList, setPenugasanList] = useState<PenugasanHarianEntry[]>([]);
  const [computedPreview, setComputedPreview] = useState<ComputedJadwalPreviewSlot[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isConfigOpen, setIsConfigOpen] = useState<boolean>(false);
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);

  // Generator options
  const [genMode, setGenMode] = useState<RosterModeType>('siklus_1p1m2l');
  const [genAnchor, setGenAnchor] = useState<string>(() =>
    dinasAktif?.dateWib || `${getWibMonthNow(serverEpochOffsetMs)}-01`
  );
  const [genOverwrite, setGenOverwrite] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  // Modal edit slot jadwal
  const [slotModal, setSlotModal] = useState<{
    tanggal_dinas: string;
    shift_dinas: ShiftDinasType;
    pleton: string;
    catatan: string;
    entryId: string | null;
  } | null>(null);
  const [isSavingSlot, setIsSavingSlot] = useState<boolean>(false);

  // Modal tambah penugasan harian / dinamis
  const [assignModal, setAssignModal] = useState<{
    tanggal_dinas: string;
    shift_dinas: ShiftDinasType | 'Office Hour';
    user_id: string;
    pleton_tugas: string;
    tipe_penugasan: TipePenugasanHarian;
    catatan: string;
  } | null>(null);
  const [isSavingAssign, setIsSavingAssign] = useState<boolean>(false);

  const notify = (msg: string) => {
    onNotify?.(msg);
  };

  const loadAllRosterData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [pletonRes, monthRes] = await Promise.all([
        fetchServerPletons(),
        fetchJadwalDinasMonth(selectedMonth),
      ]);
      setPletons(pletonRes.pletons);
      setStaffMembers(pletonRes.members);
      setRosterConfig(monthRes.config);
      setConfigDraft(monthRes.config);
      setEntries(monthRes.entries);
      setPenugasanList(monthRes.penugasan);
      setComputedPreview(monthRes.computedPreview);
      if (monthRes.config.mode !== 'manual') {
        setGenMode(monthRes.config.mode);
      }
      if (monthRes.config.anchor_date) {
        setGenAnchor(monthRes.config.anchor_date);
      }
    } catch (err: any) {
      notify(err?.message || 'Gagal memuat jadwal dinas.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    loadAllRosterData();
  }, [loadAllRosterData]);

  // Live Server WIB Tick
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setTickNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const serverWibNowLabel = useMemo(() => {
    const d = new Date(tickNow + serverEpochOffsetMs);
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(d) + ' WIB'
    );
  }, [tickNow, serverEpochOffsetMs]);

  // Organize preview by date
  const scheduleDays = useMemo(() => {
    const map = new Map<
      string,
      {
        tanggal: string;
        pagi?: ComputedJadwalPreviewSlot;
        malam?: ComputedJadwalPreviewSlot;
        penugasan: PenugasanHarianEntry[];
      }
    >();
    for (const slot of computedPreview) {
      if (!map.has(slot.tanggal_dinas)) {
        map.set(slot.tanggal_dinas, { tanggal: slot.tanggal_dinas, penugasan: [] });
      }
      const item = map.get(slot.tanggal_dinas)!;
      if (slot.shift_dinas === 'Dinas Pagi') item.pagi = slot;
      else item.malam = slot;
    }
    for (const p of penugasanList) {
      const item = map.get(p.tanggal_dinas);
      if (item) item.penugasan.push(p);
    }
    return Array.from(map.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  }, [computedPreview, penugasanList]);

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotModal || !isAdmin) return;
    setIsSavingSlot(true);
    try {
      await saveJadwalDinasSlot({
        tanggal_dinas: slotModal.tanggal_dinas,
        shift_dinas: slotModal.shift_dinas,
        pleton: slotModal.pleton,
        catatan: slotModal.catatan || null,
      });
      setSlotModal(null);
      await loadAllRosterData();
      await onDinasRefresh?.();
      notify(`Jadwal ${slotModal.tanggal_dinas} (${slotModal.shift_dinas}) ditetapkan ke ${slotModal.pleton}.`);
    } catch (err: any) {
      notify(err?.message || 'Gagal menyimpan jadwal dinas.');
    } finally {
      setIsSavingSlot(false);
    }
  };

  const handleDeleteSlot = async (entryId: string) => {
    if (!isAdmin) return;
    try {
      await deleteJadwalDinasSlot(entryId);
      setSlotModal(null);
      await loadAllRosterData();
      await onDinasRefresh?.();
      notify('Penetapan jadwal pada slot tersebut dihapus (kembali ke status Belum diisi).');
    } catch (err: any) {
      notify(err?.message || 'Gagal menghapus jadwal.');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configDraft || !isAdmin) return;
    setIsSavingConfig(true);
    try {
      const updated = await updateRosterConfigOnServer({
        mode: configDraft.mode,
        auto_resolve: configDraft.auto_resolve,
        anchor_date: configDraft.anchor_date || null,
        pleton_order: configDraft.pleton_order,
        jam_pagi_mulai: configDraft.jam_pagi_mulai,
        jam_pagi_selesai: configDraft.jam_pagi_selesai,
        jam_malam_mulai: configDraft.jam_malam_mulai,
        jam_malam_selesai: configDraft.jam_malam_selesai,
        office_hour_mulai: configDraft.office_hour_mulai,
        office_hour_selesai: configDraft.office_hour_selesai,
        catatan: configDraft.catatan,
      });
      setRosterConfig(updated);
      setConfigDraft(updated);
      await loadAllRosterData();
      await onDinasRefresh?.();
      notify('Konfigurasi roster & jam dinas (USULAN) berhasil diperbarui.');
    } catch (err: any) {
      notify(err?.message || 'Gagal menyimpan konfigurasi roster.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleGenerateMonth = async () => {
    if (!isAdmin) return;
    if (genMode === 'manual') {
      notify('Pilih pola rotasi usulan (1P-1M-2L atau 2P-2M-4L) untuk membuat jadwal otomatis.');
      return;
    }
    if (!genAnchor) {
      notify('Isi tanggal acuan rotasi terlebih dahulu.');
      return;
    }
    setIsGenerating(true);
    try {
      const summary = await generateJadwalDinasMonth({
        month: selectedMonth,
        mode: genMode,
        anchorDate: genAnchor,
        pletonOrder: configDraft?.pleton_order,
        overwrite: genOverwrite,
      });
      await loadAllRosterData();
      await onDinasRefresh?.();
      notify(
        `Jadwal bulan ${selectedMonth} dibuat (${summary.created} baru, ${summary.updated} diperbarui, ${summary.skipped} dilewati).`
      );
    } catch (err: any) {
      notify(err?.message || 'Gagal generate jadwal bulanan.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleOpenAssignModal = (tanggal?: string, shift?: ShiftDinasType | 'Office Hour') => {
    const defaultUser =
      staffMembers.find((m) => m.jenis_penugasan === 'Dinamis') || staffMembers[0];
    setAssignModal({
      tanggal_dinas: tanggal || dinasAktif?.tanggalDinas || `${selectedMonth}-01`,
      shift_dinas: shift || dinasAktif?.shiftAktif || 'Dinas Pagi',
      user_id: defaultUser?.id || '',
      pleton_tugas: dinasAktif?.pletonBertugas || 'Pleton Alpha',
      tipe_penugasan: defaultUser?.jenis_penugasan === 'Dinamis' ? 'DINAMIS_TUGAS' : 'BKO_TAMBAHAN',
      catatan: '',
    });
  };

  const handleSaveAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModal || !isAdmin) return;
    if (!assignModal.user_id) {
      notify('Pilih personel terlebih dahulu.');
      return;
    }
    setIsSavingAssign(true);
    try {
      await savePenugasanHarian({
        tanggal_dinas: assignModal.tanggal_dinas,
        shift_dinas: assignModal.shift_dinas,
        user_id: assignModal.user_id,
        pleton_tugas: assignModal.pleton_tugas,
        tipe_penugasan: assignModal.tipe_penugasan,
        catatan: assignModal.catatan || null,
      });
      setAssignModal(null);
      await loadAllRosterData();
      await onDinasRefresh?.();
      notify('Penugasan harian/dinamis berhasil disimpan.');
    } catch (err: any) {
      notify(err?.message || 'Gagal menyimpan penugasan harian.');
    } finally {
      setIsSavingAssign(false);
    }
  };

  const handleDeleteAssign = async (id: string) => {
    if (!isAdmin) return;
    try {
      await deletePenugasanHarian(id);
      await loadAllRosterData();
      await onDinasRefresh?.();
      notify('Penugasan harian dihapus.');
    } catch (err: any) {
      notify(err?.message || 'Gagal menghapus penugasan harian.');
    }
  };

  const movePletonOrder = (idx: number, dir: -1 | 1) => {
    if (!configDraft) return;
    const arr = [...configDraft.pleton_order];
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return;
    const tmp = arr[idx];
    arr[idx] = arr[target];
    arr[target] = tmp;
    setConfigDraft({ ...configDraft, pleton_order: arr });
  };

  // ==================== REKAP PLETON VIEW ====================
  if (viewMode === 'rekap') {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#263238] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#0E6B6E]" />
              <span>Rekap Pleton &amp; Komposisi Personel Aktif WHU CGK</span>
            </h3>
            <p className="text-[11px] text-[#64748B]">
              4 Pleton shift operasional (Alpha, Bravo, Charlie, Delta) + kelompok Office Hour serta personel Penugasan Dinamis.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAllRosterData}
            disabled={isLoading}
            className="px-3 py-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F5F7F9] text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {pletons.map((plt) => {
            const members = staffMembers.filter((m) => m.pleton === plt.nama);
            const isBertugas = dinasAktif?.pletonBertugas === plt.nama;
            const isOhActive = plt.tipe === 'office_hour' && dinasAktif?.officeHourAktif;
            const badgeCls = PLETON_BADGE_STYLE[plt.nama] || 'bg-[#F5F7F9] text-[#263238] border-[#CBD5E1]';

            return (
              <div
                key={plt.id}
                className={`bg-white rounded-xl p-4 border shadow-xs space-y-3 ${
                  isBertugas ? 'border-[#0E6B6E] ring-2 ring-[#79CDD0]/40' : 'border-[#E5E7EB]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-md text-xs font-bold border ${badgeCls}`}>
                        {plt.nama}
                      </span>
                      {isBertugas && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#0E6B6E] text-white">
                          Bertugas Saat Ini
                        </span>
                      )}
                      {isOhActive && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]">
                          Jam Kantor Aktif
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-1">
                      {plt.tipe === 'office_hour'
                        ? `Jam Kerja: ${rosterConfig?.office_hour_mulai || '08:00'}–${rosterConfig?.office_hour_selesai || '17:00'} WIB (Sen–Jum)`
                        : 'Regu Shift Operasional Sisi Udara'}
                    </div>
                  </div>
                  <span className="text-sm font-black text-[#263238] tabular-nums">
                    {members.length} <span className="text-[10px] font-medium text-[#64748B]">org</span>
                  </span>
                </div>

                {members.length === 0 ? (
                  <div className="p-3 rounded-lg bg-[#F5F7F9] border border-dashed border-[#CBD5E1] text-[11px] italic text-[#94A3B8] text-center">
                    Belum diisi — belum ada personel terdaftar pada regu ini
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {members.map((m) => (
                      <div
                        key={m.id}
                        className="p-2 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#263238] truncate">{m.nama}</div>
                          <div className="text-[10px] text-[#64748B] truncate">{m.jabatan || 'Petugas WHU'}</div>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border flex-shrink-0 ${
                            m.jenis_penugasan === 'Dinamis'
                              ? 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]'
                              : 'bg-white text-[#475569] border-[#CBD5E1]'
                          }`}
                        >
                          {m.jenis_penugasan || 'Tetap'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== ROSTER, JADWAL DINAS & DINAS AKTIF VIEW ====================
  return (
    <div className="space-y-4">
      {/* Live Dinas Aktif Saat Ini Card */}
      <div className="bg-white rounded-xl p-4 sm:p-5 border border-[#79CDD0] shadow-[0_2px_12px_-2px_rgba(14,107,110,0.08)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0] text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Dinas Aktif Server (Asia/Jakarta · WIB)
              </span>
              {dinasAktif?.lintasTengahMalam && (
                <span className="px-2 py-0.5 rounded-md bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040] text-[10px] font-bold">
                  Shift Lintas Tengah Malam · Tanggal Dinas {dinasAktif.tanggalDinas}
                </span>
              )}
              {!isAdmin && (
                <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] text-[10px] font-semibold">
                  Mode Baca-Saja
                </span>
              )}
            </div>
            <div className="text-sm sm:text-base font-black text-[#263238] tabular-nums">
              {serverWibNowLabel}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {dinasAktif && (
              <div
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                  dinasAktif.currentUserDuty.sedangBerdinas
                    ? 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]'
                    : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{dinasAktif.currentUserDuty.labelStatus}</span>
              </div>
            )}

            <button
              type="button"
              onClick={async () => {
                await Promise.all([loadAllRosterData(), onDinasRefresh?.()]);
              }}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F5F7F9] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Segarkan Server</span>
            </button>
          </div>
        </div>

        {/* Dinas Aktif Summary Grid */}
        {dinasAktif ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
            {/* Column 1: Shift & Pleton Bertugas */}
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5E7EB] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#64748B] uppercase">Shift &amp; Tanggal Dinas</span>
                {dinasAktif.shiftAktif === 'Dinas Pagi' ? (
                  <Sun className="w-4 h-4 text-[#FCB040]" />
                ) : (
                  <Moon className="w-4 h-4 text-[#3730A3]" />
                )}
              </div>
              <div className="text-sm font-black text-[#263238]">
                {dinasAktif.shiftAktif}{' '}
                <span className="text-xs font-semibold text-[#64748B]">({dinasAktif.shiftWindowLabel})</span>
              </div>
              <div className="text-[11px] text-[#64748B]">
                Tanggal Awal Dinas: <b className="text-[#263238]">{dinasAktif.tanggalDinas}</b>
              </div>

              <div className="pt-2 border-t border-[#E5E7EB]">
                <div className="text-[11px] font-bold text-[#64748B] mb-1">Pleton Bertugas:</div>
                {dinasAktif.pletonBertugas ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-black border ${
                        PLETON_BADGE_STYLE[dinasAktif.pletonBertugas] || 'bg-white text-[#263238]'
                      }`}
                    >
                      {dinasAktif.pletonBertugas}
                    </span>
                    <span className="text-[10px] font-semibold text-[#64748B]">
                      {dinasAktif.statusJadwal === 'pola_usulan'
                        ? '(Dari Pola Usulan [VERIFIKASI])'
                        : '(Jadwal Resmi Admin)'}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <span className="italic text-[#94A3B8] font-medium block">Belum diisi</span>
                    <div className="text-[10px] text-[#9A5B00] bg-[#FFF4E5] border border-[#FCB040]/60 rounded-lg px-2 py-1">
                      [VERIFIKASI] Jadwal regu jaga untuk shift ini belum ditetapkan Admin (pola rotasi CGK belum dikonfirmasi).
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Column 2: Personel Bertugas Shift Ini */}
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5E7EB] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#64748B] uppercase">
                  Personel Bertugas ({dinasAktif.personelBertugas.length})
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleOpenAssignModal(dinasAktif.tanggalDinas, dinasAktif.shiftAktif)}
                    className="text-[10px] font-bold text-[#0E6B6E] hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>+ Penugasan</span>
                  </button>
                )}
              </div>

              {dinasAktif.personelBertugas.length === 0 ? (
                <div className="text-[11px] italic text-[#94A3B8] py-3">
                  Belum diisi — belum ada personel pleton terjadwal atau penugasan dinamis pada shift ini.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {dinasAktif.personelBertugas.map((m) => (
                    <div
                      key={m.id}
                      className="p-2 rounded-lg bg-white border border-[#E5E7EB] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#263238] truncate">{m.nama}</div>
                        <div className="text-[10px] text-[#64748B] truncate">
                          {m.pleton} · {m.jabatan}
                        </div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border flex-shrink-0 ${
                          m.sumber_penugasan === 'pleton_tetap'
                            ? 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
                            : TIPE_PENUGASAN_META[m.sumber_penugasan]?.cls || 'bg-[#E8F7F7] text-[#0E6B6E]'
                        }`}
                      >
                        {m.sumber_penugasan === 'pleton_tetap'
                          ? 'Tetap'
                          : TIPE_PENUGASAN_META[m.sumber_penugasan]?.short || m.sumber_penugasan}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {dinasAktif.personelIzinLepas.length > 0 && (
                <div className="pt-1 border-t border-[#E5E7EB] text-[10px] text-[#B92B1C]">
                  <b>Izin / Lepas:</b> {dinasAktif.personelIzinLepas.map((x) => x.nama).join(', ')}
                </div>
              )}
            </div>

            {/* Column 3: Personel Dinamis & Office Hour */}
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5E7EB] space-y-2.5">
              <div>
                <div className="text-[11px] font-bold text-[#64748B] uppercase mb-1">
                  Personel Dinamis (Lintas Pleton)
                </div>
                {dinasAktif.personelDinamisSiaga.length === 0 ? (
                  <div className="text-[11px] text-[#64748B]">
                    Seluruh personel dinamis sudah masuk daftar bertugas shift ini atau tidak ada siaga tambahan.
                  </div>
                ) : (
                  <div className="space-y-1">
                    {dinasAktif.personelDinamisSiaga.map((d) => (
                      <div
                        key={d.id}
                        className="px-2 py-1.5 rounded-lg bg-[#E8F7F7] border border-[#79CDD0]/60 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0E6B6E] truncate">{d.nama}</div>
                          <div className="text-[10px] text-[#64748B] truncate">{d.jabatan}</div>
                        </div>
                        <span className="px-1.5 py-0.5 rounded bg-white text-[#0E6B6E] border border-[#79CDD0] text-[10px] font-bold">
                          Dinamis
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#E5E7EB]">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-[#64748B] uppercase">Office Hour</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                      dinasAktif.officeHourAktif
                        ? 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]'
                        : 'bg-white text-[#64748B] border-[#CBD5E1]'
                    }`}
                  >
                    {dinasAktif.officeHourAktif ? 'Jam Kerja Aktif' : 'Di Luar Jam Kerja'}
                  </span>
                </div>
                <div className="text-[11px] text-[#64748B]">
                  {dinasAktif.personelOfficeHour.length > 0
                    ? dinasAktif.personelOfficeHour.map((o) => o.nama).join(', ')
                    : 'Belum diisi'}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-xs italic text-[#94A3B8]">Memuat status dinas aktif dari server...</div>
        )}
      </div>

      {/* Controls Bar: Month Picker + Admin Config / Generate / Penugasan */}
      <div className="bg-white rounded-xl p-4 border border-[#E5E7EB] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 font-bold text-[#263238]">
            <Calendar className="w-4 h-4 text-[#0E6B6E]" />
            <span>Jadwal Dinas Bulan:</span>
          </div>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="border border-[#CBD5E1] rounded-xl px-3 py-1.5 font-bold text-[#263238] bg-[#F8FAFC] focus:outline-none focus:border-[#0E6B6E]"
          />
          <span className="text-[11px] text-[#64748B]">
            {entries.length} slot tersimpan manual/generator
          </span>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => handleOpenAssignModal()}
              className="px-3 py-1.5 rounded-xl bg-[#E8F7F7] hover:bg-[#D5EFF0] text-[#0E6B6E] border border-[#79CDD0] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Atur Penugasan Dinamis / BKO</span>
            </button>

            <button
              type="button"
              onClick={() => setIsConfigOpen((p) => !p)}
              className={`px-3 py-1.5 rounded-xl border font-bold flex items-center gap-1.5 cursor-pointer ${
                isConfigOpen
                  ? 'bg-[#FFF4E5] border-[#FCB040] text-[#9A5B00]'
                  : 'bg-white hover:bg-[#F5F7F9] border-[#CBD5E1] text-[#263238]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Pola Roster (USULAN) &amp; Jam Shift</span>
            </button>
          </div>
        )}
      </div>

      {/* Collapsible Admin Roster Pattern & Hours Configuration */}
      {isAdmin && isConfigOpen && configDraft && (
        <div className="bg-white rounded-xl p-5 border border-[#FCB040] shadow-xs space-y-4 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 text-[#9A5B00] flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-sm text-[#263238]">
                  Pengaturan Pola Rotasi Pleton (USULAN) &amp; Jam Dinas [VERIFIKASI]
                </h4>
                <p className="text-[11px] text-[#64748B]">
                  Pola rotasi 4 pleton CGK belum dikonfirmasi resmi perusahaan ([VERIFIKASI]). Mode bawaan adalah{' '}
                  <b>Manual</b> agar sistem tidak mengarang jadwal pleton bertugas.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsConfigOpen(false)}
              className="text-[#64748B] hover:text-[#263238] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveConfig} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="font-bold text-[#263238] block mb-1">Mode Penentuan Roster</label>
                <select
                  value={configDraft.mode}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, mode: e.target.value as RosterModeType })
                  }
                  className="w-full border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 font-semibold bg-white"
                >
                  <option value="manual">Manual (Tanpa Tebak Otomatis)</option>
                  <option value="siklus_1p1m2l">Siklus 1P-1M-2L (USULAN)</option>
                  <option value="siklus_2p2m4l">Siklus 2P-2M-4L (USULAN)</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1">
                  Tanggal Acuan Siklus (Anchor Date)
                </label>
                <input
                  type="date"
                  value={configDraft.anchor_date || ''}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, anchor_date: e.target.value || null })
                  }
                  className="w-full border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 font-semibold"
                />
              </div>

              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#263238]">
                  <input
                    type="checkbox"
                    checked={configDraft.auto_resolve}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, auto_resolve: e.target.checked })
                    }
                    className="accent-[#0E6B6E]"
                  />
                  <span>Aktifkan resolusi otomatis dari pola usulan saat slot kosong</span>
                </label>
              </div>
            </div>

            {/* Pleton Order */}
            <div>
              <label className="font-bold text-[#263238] block mb-1.5">
                Urutan Rotasi Pleton Shift
              </label>
              <div className="flex flex-wrap gap-2">
                {configDraft.pleton_order.map((p, idx) => (
                  <div
                    key={p}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1]"
                  >
                    <span className="font-black text-[#0E6B6E]">{idx + 1}.</span>
                    <span className="font-bold text-[#263238]">{p}</span>
                    <button
                      type="button"
                      onClick={() => movePletonOrder(idx, -1)}
                      disabled={idx === 0}
                      className="p-0.5 text-[#64748B] hover:text-[#263238] disabled:opacity-30 cursor-pointer"
                      title="Geser naik"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePletonOrder(idx, 1)}
                      disabled={idx === configDraft.pleton_order.length - 1}
                      className="p-0.5 text-[#64748B] hover:text-[#263238] disabled:opacity-30 cursor-pointer"
                      title="Geser turun"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Jam Dinas & Office Hour Settings (USULAN) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#E5E7EB]">
              <div>
                <label className="font-bold text-[#263238] block mb-1">Dinas Pagi Mulai</label>
                <input
                  type="time"
                  value={configDraft.jam_pagi_mulai}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, jam_pagi_mulai: e.target.value })
                  }
                  className="w-full border border-[#CBD5E1] rounded-lg px-2 py-1.5 font-semibold"
                />
              </div>
              <div>
                <label className="font-bold text-[#263238] block mb-1">Dinas Pagi Selesai</label>
                <input
                  type="time"
                  value={configDraft.jam_pagi_selesai}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, jam_pagi_selesai: e.target.value })
                  }
                  className="w-full border border-[#CBD5E1] rounded-lg px-2 py-1.5 font-semibold"
                />
              </div>
              <div>
                <label className="font-bold text-[#263238] block mb-1">Office Hour Mulai</label>
                <input
                  type="time"
                  value={configDraft.office_hour_mulai}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, office_hour_mulai: e.target.value })
                  }
                  className="w-full border border-[#CBD5E1] rounded-lg px-2 py-1.5 font-semibold"
                />
              </div>
              <div>
                <label className="font-bold text-[#263238] block mb-1">Office Hour Selesai</label>
                <input
                  type="time"
                  value={configDraft.office_hour_selesai}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, office_hour_selesai: e.target.value })
                  }
                  className="w-full border border-[#CBD5E1] rounded-lg px-2 py-1.5 font-semibold"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={isSavingConfig}
                className="px-4 py-1.5 rounded-lg bg-[#0E6B6E] hover:bg-[#0A5457] text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {isSavingConfig ? 'Menyimpan...' : 'Simpan Konfigurasi Roster'}
              </button>
            </div>
          </form>

          {/* Generator Bulanan (USULAN) */}
          <div className="pt-3 border-t border-[#E5E7EB] bg-[#F8FAFC] p-3.5 rounded-xl space-y-2.5">
            <div className="font-bold text-[#263238] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#9A5B00]" />
              <span>Generator Jadwal Bulanan dari Pola Usulan ({selectedMonth})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
              <div>
                <label className="font-semibold text-[#64748B] block mb-1">Pola Siklus</label>
                <select
                  value={genMode}
                  onChange={(e) => setGenMode(e.target.value as RosterModeType)}
                  className="w-full border border-[#CBD5E1] rounded-lg px-2 py-1.5 bg-white font-semibold"
                >
                  <option value="siklus_1p1m2l">1P-1M-2L (USULAN)</option>
                  <option value="siklus_2p2m4l">2P-2M-4L (USULAN)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-[#64748B] block mb-1">Tanggal Acuan (Pleton 1 Pagi)</label>
                <input
                  type="date"
                  value={genAnchor}
                  onChange={(e) => setGenAnchor(e.target.value)}
                  className="w-full border border-[#CBD5E1] rounded-lg px-2 py-1.5 bg-white font-semibold"
                />
              </div>
              <label className="flex items-center gap-1.5 pb-1.5 cursor-pointer font-semibold text-[#263238]">
                <input
                  type="checkbox"
                  checked={genOverwrite}
                  onChange={(e) => setGenOverwrite(e.target.checked)}
                  className="accent-[#0E6B6E]"
                />
                <span>Timpa jadwal terisi</span>
              </label>
              <button
                type="button"
                onClick={handleGenerateMonth}
                disabled={isGenerating}
                className="px-3 py-1.5 rounded-lg bg-[#FCB040] hover:bg-[#e59b2d] text-[#263238] font-bold cursor-pointer disabled:opacity-60"
              >
                {isGenerating ? 'Membuat...' : 'Generate Jadwal Bulan Ini'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Monthly Schedule Table */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E5E7EB] flex items-center justify-between gap-2 flex-wrap text-xs">
          <div className="font-bold text-[#263238] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0E6B6E]" />
            <span>Matriks Jadwal Dinas Bulanan ({selectedMonth})</span>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#64748B]">
            <span className="flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-[#0E6B6E]" />
              {isAdmin
                ? 'Klik sel Dinas Pagi / Dinas Malam untuk menetapkan atau mengubah Pleton.'
                : 'Daftar jadwal ditetapkan oleh Administrator.'}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#F5F7F9] text-[#64748B] border-b border-[#E5E7EB] text-[11px] uppercase">
                <th className="py-2.5 px-3 font-bold w-36">Tanggal (WIB)</th>
                <th className="py-2.5 px-3 font-bold">
                  Dinas Pagi ({rosterConfig?.jam_pagi_mulai || '08:00'}–{rosterConfig?.jam_pagi_selesai || '20:00'})
                </th>
                <th className="py-2.5 px-3 font-bold">
                  Dinas Malam ({rosterConfig?.jam_malam_mulai || '20:00'}–{rosterConfig?.jam_malam_selesai || '08:00'})
                </th>
                <th className="py-2.5 px-3 font-bold">Penugasan Dinamis / BKO / Izin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {scheduleDays.map((day) => {
                const isTodayDinas = dinasAktif?.tanggalDinas === day.tanggal;
                const renderSlotCell = (
                  shift: ShiftDinasType,
                  slot?: ComputedJadwalPreviewSlot
                ) => {
                  const isActiveNow =
                    isTodayDinas && dinasAktif?.shiftAktif === shift;
                  const pleton = slot?.pleton || null;
                  const badgeCls = pleton
                    ? PLETON_BADGE_STYLE[pleton] || 'bg-[#F5F7F9] text-[#263238] border-[#CBD5E1]'
                    : '';

                  return (
                    <div
                      onClick={() => {
                        if (!isAdmin) return;
                        setSlotModal({
                          tanggal_dinas: day.tanggal,
                          shift_dinas: shift,
                          pleton: pleton || 'Pleton Alpha',
                          catatan: slot?.catatan || '',
                          entryId: slot?.entryId || null,
                        });
                      }}
                      className={`p-1.5 rounded-lg border transition flex items-center justify-between gap-2 ${
                        isActiveNow
                          ? 'ring-2 ring-[#79CDD0] bg-[#E8F7F7]/40 border-[#79CDD0]'
                          : 'border-transparent'
                      } ${isAdmin ? 'hover:bg-[#F5F7F9] hover:border-[#CBD5E1] cursor-pointer' : ''}`}
                    >
                      {pleton ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${badgeCls}`}>
                            {pleton}
                          </span>
                          {slot?.statusJadwal === 'pola_usulan' && (
                            <span className="text-[10px] text-[#9A5B00] font-medium">(Usulan)</span>
                          )}
                          {isActiveNow && (
                            <span className="text-[10px] font-bold text-[#0E6B6E]">· Aktif</span>
                          )}
                        </div>
                      ) : (
                        <span className="italic text-[#94A3B8] text-[11px]">Belum diisi</span>
                      )}

                      {isAdmin && (
                        <Edit2 className="w-3 h-3 text-[#94A3B8] flex-shrink-0" />
                      )}
                    </div>
                  );
                };

                return (
                  <tr
                    key={day.tanggal}
                    className={isTodayDinas ? 'bg-[#E8F7F7]/25' : 'hover:bg-[#F8FAFC]'}
                  >
                    <td className="py-2 px-3 align-top">
                      <div className="font-bold text-[#263238]">{formatIndoDateShort(day.tanggal)}</div>
                      <div className="text-[10px] font-mono text-[#64748B] flex items-center gap-1">
                        <span>{day.tanggal}</span>
                        {isTodayDinas && (
                          <span className="px-1 rounded bg-[#0E6B6E] text-white font-sans font-bold text-[9px]">
                            HARI INI
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-1.5 px-2 align-middle">
                      {renderSlotCell('Dinas Pagi', day.pagi)}
                    </td>

                    <td className="py-1.5 px-2 align-middle">
                      {renderSlotCell('Dinas Malam', day.malam)}
                    </td>

                    <td className="py-2 px-3 align-middle">
                      <div className="flex flex-wrap items-center gap-1">
                        {day.penugasan.map((p) => {
                          const meta = TIPE_PENUGASAN_META[p.tipe_penugasan];
                          return (
                            <span
                              key={p.id}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${meta.cls}`}
                              title={p.catatan || meta.label}
                            >
                              <span>
                                {p.nama || p.user_id} ({meta.short} · {p.shift_dinas === 'Dinas Pagi' ? 'Pagi' : p.shift_dinas === 'Dinas Malam' ? 'Malam' : 'OH'} → {p.pleton_tugas.replace('Pleton ', '')})
                              </span>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAssign(p.id)}
                                  className="hover:text-[#B92B1C] cursor-pointer"
                                  title="Hapus penugasan"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          );
                        })}

                        {day.penugasan.length === 0 && (
                          <span className="text-[11px] text-[#94A3B8]">—</span>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleOpenAssignModal(day.tanggal, 'Dinas Pagi')}
                            className="p-1 rounded-md text-[#0E6B6E] hover:bg-[#E8F7F7] cursor-pointer"
                            title="Tambah penugasan dinamis/BKO/izin"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Atur Slot Jadwal Dinas */}
      {isAdmin && slotModal && (
        <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-[#E5E7EB] overflow-hidden text-xs">
            <div className="bg-[#E8F7F7] px-5 py-3.5 border-b border-[#79CDD0] flex items-center justify-between">
              <div className="font-bold text-sm text-[#263238]">
                Atur Regu Jaga · {slotModal.tanggal_dinas} ({slotModal.shift_dinas})
              </div>
              <button
                type="button"
                onClick={() => setSlotModal(null)}
                className="text-[#64748B] hover:text-[#263238] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSlot} className="p-5 space-y-3.5">
              <div>
                <label className="font-bold text-[#263238] block mb-1">Pilih Pleton Bertugas</label>
                <select
                  value={slotModal.pleton}
                  onChange={(e) => setSlotModal({ ...slotModal, pleton: e.target.value })}
                  className="w-full border border-[#CBD5E1] rounded-xl p-2.5 font-bold bg-white"
                >
                  {SHIFT_PLETONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1">Catatan Jadwal (Opsional)</label>
                <input
                  type="text"
                  value={slotModal.catatan}
                  onChange={(e) => setSlotModal({ ...slotModal, catatan: e.target.value })}
                  placeholder="Mis. Jadwal resmi roster mingguan"
                  className="w-full border border-[#CBD5E1] rounded-xl p-2.5"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB]">
                {slotModal.entryId ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteSlot(slotModal.entryId!)}
                    className="px-3 py-2 rounded-xl border border-[#F26657] text-[#B92B1C] hover:bg-[#FFF0EE] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Kosongkan Slot</span>
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSlotModal(null)}
                    className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-[#64748B] font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingSlot}
                    className="px-4 py-2 rounded-xl bg-[#0E6B6E] hover:bg-[#0A5457] text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    {isSavingSlot ? 'Menyimpan...' : 'Simpan Jadwal'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Atur Penugasan Harian / Dinamis / BKO / Izin */}
      {isAdmin && assignModal && (
        <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-[#E5E7EB] overflow-hidden text-xs">
            <div className="bg-[#E8F7F7] px-5 py-3.5 border-b border-[#79CDD0] flex items-center justify-between">
              <div className="font-bold text-sm text-[#263238]">
                Atur Penugasan Harian / Dinamis / BKO
              </div>
              <button
                type="button"
                onClick={() => setAssignModal(null)}
                className="text-[#64748B] hover:text-[#263238] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAssign} className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#263238] block mb-1">Tanggal Dinas</label>
                  <input
                    type="date"
                    required
                    value={assignModal.tanggal_dinas}
                    onChange={(e) =>
                      setAssignModal({ ...assignModal, tanggal_dinas: e.target.value })
                    }
                    className="w-full border border-[#CBD5E1] rounded-xl p-2 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#263238] block mb-1">Shift</label>
                  <select
                    value={assignModal.shift_dinas}
                    onChange={(e) =>
                      setAssignModal({
                        ...assignModal,
                        shift_dinas: e.target.value as ShiftDinasType | 'Office Hour',
                      })
                    }
                    className="w-full border border-[#CBD5E1] rounded-xl p-2 font-semibold bg-white"
                  >
                    <option value="Dinas Pagi">Dinas Pagi</option>
                    <option value="Dinas Malam">Dinas Malam</option>
                    <option value="Office Hour">Office Hour</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1">Personel</label>
                <select
                  value={assignModal.user_id}
                  onChange={(e) =>
                    setAssignModal({ ...assignModal, user_id: e.target.value })
                  }
                  className="w-full border border-[#CBD5E1] rounded-xl p-2 font-semibold bg-white"
                >
                  {staffMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama} ({m.pleton} · {m.jenis_penugasan || 'Tetap'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#263238] block mb-1">Jenis Penugasan</label>
                  <select
                    value={assignModal.tipe_penugasan}
                    onChange={(e) =>
                      setAssignModal({
                        ...assignModal,
                        tipe_penugasan: e.target.value as TipePenugasanHarian,
                      })
                    }
                    className="w-full border border-[#CBD5E1] rounded-xl p-2 font-semibold bg-white"
                  >
                    {Object.entries(TIPE_PENUGASAN_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-[#263238] block mb-1">Pleton Tugas</label>
                  <select
                    value={assignModal.pleton_tugas}
                    onChange={(e) =>
                      setAssignModal({ ...assignModal, pleton_tugas: e.target.value })
                    }
                    className="w-full border border-[#CBD5E1] rounded-xl p-2 font-semibold bg-white"
                  >
                    {ALL_PLETONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1">Catatan (Opsional)</label>
                <input
                  type="text"
                  value={assignModal.catatan}
                  onChange={(e) => setAssignModal({ ...assignModal, catatan: e.target.value })}
                  placeholder="Mis. Pendampingan audit atau tukar jaga"
                  className="w-full border border-[#CBD5E1] rounded-xl p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setAssignModal(null)}
                  className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-[#64748B] font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingAssign}
                  className="px-4 py-2 rounded-xl bg-[#0E6B6E] hover:bg-[#0A5457] text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {isSavingAssign ? 'Menyimpan...' : 'Simpan Penugasan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

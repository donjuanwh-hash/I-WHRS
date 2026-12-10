import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  X,
  UserCheck,
  Briefcase,
  IdCard,
  FileSpreadsheet,
  Printer,
  Upload,
  Download,
  KeyRound,
  Lock,
  Unlock,
  UserX,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RefreshCw,
  Settings,
  ShieldCheck,
  Calendar,
  Layers,
} from 'lucide-react';
import { RosterJadwalTab } from './RosterJadwalTab';
import {
  exportOfficersToExcel,
  exportOfficersToPdf,
} from '../utils/pageExportHandler';
import {
  AccountStatusType,
  AuthPolicySettings,
  DEFAULT_PLETON_LIST,
  DinasAktifSummary,
  JenisPenugasanType,
  PetugasWildlife,
  UserAccountProfile,
  UserRole,
  isUnactivatedAccountStatus,
  normalizeUserRoles,
} from '../types';
import {
  DEFAULT_AUTH_POLICY,
  createOfficerOnServer,
  deactivateOfficerOnServer,
  downloadOfficersImportTemplate,
  fetchAuthPolicySettings,
  fetchServerOfficers,
  importOfficersOnServer,
  normalizeNik,
  parseOfficersExcelFile,
  resetOfficerPasswordOnServer,
  unlockOfficerAccount,
  updateAuthPolicySettings,
  updateOfficerOnServer,
} from '../firebase/authAccountService';

interface OfficersViewProps {
  officers: PetugasWildlife[];
  isAdmin?: boolean;
  currentUserProfile?: UserAccountProfile | null;
  dinasAktif?: DinasAktifSummary | null;
  serverEpochOffsetMs?: number;
  activeMonth?: string;
  onDinasRefresh?: () => Promise<void> | void;
  onSaveOfficer: (officer: PetugasWildlife) => void;
  onDeleteOfficer: (id: string) => void;
  onSyncOfficers?: (list: PetugasWildlife[]) => void;
  onBlockedDelete?: (msg?: string) => void;
  onNotify?: (msg: string) => void;
  onPolicyUpdated?: (policy: AuthPolicySettings) => void;
}

const ALL_ROLE_OPTIONS: UserRole[] = ['petugas', 'supervisor', 'department_head', 'admin'];

const ROLE_LABELS: Record<UserRole, string> = {
  petugas: 'Petugas',
  supervisor: 'Supervisor',
  department_head: 'Department Head',
  admin: 'Admin',
};

const ROLE_BADGE_CLASS: Record<UserRole, string> = {
  petugas: 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]/60',
  supervisor: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/60',
  department_head: 'bg-[#EEF2FF] text-[#3730A3] border-[#818CF8]/60',
  admin: 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]/60',
};

function getEffectiveStatus(off: PetugasWildlife): AccountStatusType {
  const raw = off.status || off.accountStatus;
  if (raw === 'belum_diaktifkan') return 'belum_aktif';
  if (raw) return raw;
  if (off.isActive === false) return 'nonaktif';
  if (off.mustChangePassword || off.wajib_ganti_password) return 'belum_aktif';
  return 'belum_aktif';
}

function isActivationWindowExpired(
  off: PetugasWildlife,
  policy: AuthPolicySettings
): boolean {
  if (typeof off.activationExpired === 'boolean') return off.activationExpired;
  const st = getEffectiveStatus(off);
  if (!isUnactivatedAccountStatus(st) && !off.mustChangePassword && !off.wajib_ganti_password) {
    return false;
  }
  if (off.batas_aktivasi_at) {
    const ms = Date.parse(off.batas_aktivasi_at);
    if (!Number.isNaN(ms)) return Date.now() > ms;
  }
  const ref = off.initialPasswordSetAt;
  if (!ref) return false;
  const parsed = Date.parse(ref);
  if (Number.isNaN(parsed)) return false;
  return Date.now() - parsed > policy.activation_window_days * 24 * 60 * 60 * 1000;
}

function formatLoginTime(iso?: string | null): string {
  if (!iso) return 'Belum pernah login';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Belum pernah login';
  return (
    d.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  );
}

export const OfficersView: React.FC<OfficersViewProps> = ({
  officers,
  isAdmin = false,
  currentUserProfile = null,
  dinasAktif = null,
  serverEpochOffsetMs = 0,
  activeMonth,
  onDinasRefresh,
  onSaveOfficer,
  onDeleteOfficer,
  onSyncOfficers,
  onBlockedDelete,
  onNotify,
  onPolicyUpdated,
}) => {
  const [subTab, setSubTab] = useState<'jadwal' | 'rekap' | 'personel'>('jadwal');
  const [selectedPleton, setSelectedPleton] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<
    'semua' | 'aktif' | 'belum_aktif' | 'expired_aktivasi' | 'terkunci_nonaktif' | 'perlu_nik'
  >('semua');
  const [searchText, setSearchText] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingOfficer, setEditingOfficer] = useState<PetugasWildlife | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [serverOfficers, setServerOfficers] = useState<PetugasWildlife[] | null>(null);
  const [isSyncingUsers, setIsSyncingUsers] = useState<boolean>(false);

  // Security Policy Settings (USULAN)
  const [policy, setPolicy] = useState<AuthPolicySettings>(DEFAULT_AUTH_POLICY);
  const [policyDraft, setPolicyDraft] = useState<AuthPolicySettings>(DEFAULT_AUTH_POLICY);
  const [isPolicyOpen, setIsPolicyOpen] = useState<boolean>(false);
  const [isSavingPolicy, setIsSavingPolicy] = useState<boolean>(false);

  // Excel import state
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importSummary, setImportSummary] = useState<{
    total: number;
    created: number;
    updated: number;
    skipped: number;
  } | null>(null);

  // Info modal after Create / Reset Password
  const [resetResultModal, setResetResultModal] = useState<{
    officerName: string;
    nik: string;
    note: string;
    isNew?: boolean;
  } | null>(null);

  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  const loadServerData = async () => {
    if (!isAdmin) return;
    setIsSyncingUsers(true);
    try {
      const [list, settings] = await Promise.all([
        fetchServerOfficers(),
        fetchAuthPolicySettings().catch(() => DEFAULT_AUTH_POLICY),
      ]);
      setServerOfficers(list);
      onSyncOfficers?.(list);
      setPolicy(settings);
      setPolicyDraft(settings);
    } catch (err: any) {
      console.warn('Gagal memuat data personel dari server:', err?.message || err);
    } finally {
      setIsSyncingUsers(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadServerData();
    }
  }, [isAdmin]);

  const effectiveOfficers = serverOfficers || officers;

  const stats = useMemo(() => {
    let aktif = 0;
    let belumAktif = 0;
    let expiredAktivasi = 0;
    let terkunciNonaktif = 0;
    let perluNik = 0;

    effectiveOfficers.forEach((o) => {
      const st = getEffectiveStatus(o);
      if (st === 'aktif') aktif++;
      if (isUnactivatedAccountStatus(st)) belumAktif++;
      if (st === 'terkunci' || st === 'nonaktif') terkunciNonaktif++;
      if (isActivationWindowExpired(o, policy)) expiredAktivasi++;
      if (o.needsNikVerification || !normalizeNik(o.nik)) perluNik++;
    });

    return {
      total: effectiveOfficers.length,
      aktif,
      belumAktif,
      expiredAktivasi,
      terkunciNonaktif,
      perluNik,
    };
  }, [effectiveOfficers, policy]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return effectiveOfficers.filter((o) => {
      if (selectedPleton !== 'Semua' && o.pleton !== selectedPleton) return false;
      const st = getEffectiveStatus(o);
      if (statusFilter === 'aktif' && st !== 'aktif') return false;
      if (statusFilter === 'belum_aktif' && !isUnactivatedAccountStatus(st)) return false;
      if (statusFilter === 'expired_aktivasi' && !isActivationWindowExpired(o, policy)) {
        return false;
      }
      if (statusFilter === 'terkunci_nonaktif' && st !== 'terkunci' && st !== 'nonaktif') {
        return false;
      }
      if (statusFilter === 'perlu_nik' && !o.needsNikVerification && normalizeNik(o.nik)) {
        return false;
      }
      if (q) {
        const nikStr = (o.nik || '').toLowerCase();
        const nipLapStr = (o.nip_laporan || '').toLowerCase();
        const nameStr = (o.nama || '').toLowerCase();
        const jabStr = (o.jabatan || '').toLowerCase();
        if (
          !nikStr.includes(q) &&
          !nipLapStr.includes(q) &&
          !nameStr.includes(q) &&
          !jabStr.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [effectiveOfficers, selectedPleton, statusFilter, searchText, policy]);

  const pletonCounts = DEFAULT_PLETON_LIST.reduce((acc, p) => {
    acc[p] = effectiveOfficers.filter((o) => o.pleton === p).length;
    return acc;
  }, {} as Record<string, number>);

  const effectiveSubTab: 'jadwal' | 'rekap' | 'personel' =
    !isAdmin && subTab === 'personel' ? 'jadwal' : subTab;

  const handleOpenAdd = () => {
    setFormError(null);
    setEditingOfficer({
      id: '',
      nama: '',
      nik: '',
      pleton: selectedPleton === 'Semua' ? 'Pleton Alpha' : selectedPleton,
      jabatan: 'WILDLIFE HAZARD OFFICER',
      role: 'petugas',
      peran: ['petugas'],
      jenis_penugasan: 'Tetap',
      accountStatus: 'belum_aktif',
      status: 'belum_aktif',
      mustChangePassword: true,
      isActive: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (off: PetugasWildlife) => {
    setFormError(null);
    const roles = normalizeUserRoles(off);
    setEditingOfficer({
      ...off,
      nik: off.nik || '',
      role: roles[0],
      peran: roles,
      jenis_penugasan: off.jenis_penugasan || 'Tetap',
      accountStatus: getEffectiveStatus(off),
      status: getEffectiveStatus(off),
    });
    setIsModalOpen(true);
  };

  const handleDeactivate = async (off: PetugasWildlife) => {
    if (!isAdmin) {
      onBlockedDelete?.();
      return;
    }
    if (!confirm(`Nonaktifkan akun "${off.nama}" dan cabut seluruh sesi aktifnya?`)) return;
    try {
      const updated = await deactivateOfficerOnServer(off.id);
      onSaveOfficer(updated);
      await loadServerData();
      notify(`Akun ${off.nama} berhasil dinonaktifkan dan sesi dicabut.`);
    } catch (err: any) {
      notify(err?.message || 'Gagal menonaktifkan akun personel.');
    }
  };

  const toggleEditingRole = (roleToToggle: UserRole) => {
    if (!editingOfficer) return;
    const current = new Set(normalizeUserRoles(editingOfficer));
    if (current.has(roleToToggle)) {
      if (current.size <= 1) {
        setFormError('Minimal satu peran harus dipilih untuk personel.');
        return;
      }
      current.delete(roleToToggle);
    } else {
      current.add(roleToToggle);
    }
    setFormError(null);
    const nextArr = Array.from(current);
    setEditingOfficer({
      ...editingOfficer,
      peran: nextArr,
      role: nextArr[0],
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOfficer) return;
    setFormError(null);

    const nama = editingOfficer.nama.trim();
    const cleanNik = normalizeNik(editingOfficer.nik);
    const peran = normalizeUserRoles(editingOfficer);
    const jenis_penugasan: JenisPenugasanType = editingOfficer.jenis_penugasan || 'Tetap';

    if (!nama) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }
    if (editingOfficer.nik && editingOfficer.nik.trim() && cleanNik.length < 4) {
      setFormError('NIK karyawan minimal 4 karakter huruf/angka.');
      return;
    }

    if (cleanNik) {
      const duplicate = effectiveOfficers.find(
        (o) => o.id !== editingOfficer.id && normalizeNik(o.nik) === cleanNik
      );
      if (duplicate) {
        setFormError(`NIK "${cleanNik}" sudah terdaftar atas nama ${duplicate.nama}. NIK harus unik.`);
        return;
      }
    }

    setIsSaving(true);
    try {
      if (!editingOfficer.id) {
        const created = await createOfficerOnServer({
          nama,
          nik: cleanNik || undefined,
          pleton: editingOfficer.pleton,
          jabatan: editingOfficer.jabatan,
          peran,
          jenis_penugasan,
          nip_laporan: editingOfficer.nip_laporan || null,
        });
        onSaveOfficer(created);
        await loadServerData();
        setIsModalOpen(false);
        setEditingOfficer(null);
        if (created.nik) {
          setResetResultModal({
            officerName: created.nama,
            nik: created.nik,
            isNew: true,
            note: `Akun otomatis dibuat dengan Username = NIK dan Kata Sandi Awal = NIK. Personel wajib mengganti sandi saat login pertama dalam batas ${policy.activation_window_days} hari.`,
          });
        } else {
          notify(`Data ${created.nama} disimpan dengan status [VERIFIKASI] (NIK belum diisi).`);
        }
      } else {
        const updated = await updateOfficerOnServer(editingOfficer.id, {
          nama,
          nik: cleanNik || null,
          pleton: editingOfficer.pleton,
          jabatan: editingOfficer.jabatan,
          peran,
          jenis_penugasan,
          nip_laporan: editingOfficer.nip_laporan || null,
          status: getEffectiveStatus(editingOfficer),
        });
        onSaveOfficer(updated);
        await loadServerData();
        setIsModalOpen(false);
        setEditingOfficer(null);
        notify(`Data & peran ${updated.nama} berhasil diperbarui.`);
      }
    } catch (err: any) {
      setFormError(err?.message || 'Terjadi kesalahan saat menyimpan data personel.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActiveStatus = async (off: PetugasWildlife) => {
    const cur = getEffectiveStatus(off);
    const nextStatus: AccountStatusType =
      cur === 'nonaktif' ? (off.mustChangePassword || off.wajib_ganti_password ? 'belum_aktif' : 'aktif') : 'nonaktif';

    try {
      const updated = await updateOfficerOnServer(off.id, { status: nextStatus });
      onSaveOfficer(updated);
      await loadServerData();
      notify(
        nextStatus === 'nonaktif'
          ? `Akun ${off.nama} dinonaktifkan. Seluruh sesi aktifnya dicabut.`
          : `Akun ${off.nama} diaktifkan kembali.`
      );
    } catch (err: any) {
      notify(err?.message || 'Gagal mengubah status akun.');
    }
  };

  const handleUnlock = async (off: PetugasWildlife) => {
    try {
      const updated = await unlockOfficerAccount(off);
      onSaveOfficer(updated);
      await loadServerData();
      notify(`Kunci sementara akun ${off.nama} berhasil dibuka.`);
    } catch (err: any) {
      notify(err?.message || 'Gagal membuka kunci akun.');
    }
  };

  const handleResetPassword = async (off: PetugasWildlife) => {
    const cleanNik = normalizeNik(off.nik);
    if (!cleanNik) {
      notify('NIK personel masih kosong ([VERIFIKASI]). Klik Edit untuk mengisi NIK terlebih dahulu.');
      return;
    }
    if (
      !confirm(
        `Reset kata sandi ${off.nama} (NIK ${cleanNik}) kembali ke password awal = NIK dan cabut sesi aktifnya?`
      )
    ) {
      return;
    }
    try {
      const res = await resetOfficerPasswordOnServer(off.id);
      onSaveOfficer(res.officer);
      await loadServerData();
      setResetResultModal({
        officerName: off.nama,
        nik: cleanNik,
        isNew: false,
        note: `Kata sandi ${off.nama} telah direset ke NIK karyawan, status akun disetel ke Belum Aktif (wajib ganti sandi dalam ${policy.activation_window_days} hari), dan seluruh sesi aktifnya telah dicabut.`,
      });
    } catch (err: any) {
      notify(err?.message || 'Gagal mereset kata sandi.');
    }
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsImporting(true);
    setImportSummary(null);
    try {
      const rows = await parseOfficersExcelFile(file);
      if (rows.length === 0) {
        notify('Tidak ada baris valid ditemukan. Pastikan kolom: NIK, Nama, Pleton, Peran.');
        setIsImporting(false);
        return;
      }

      const res = await importOfficersOnServer(rows);
      setServerOfficers(res.officers);
      onSyncOfficers?.(res.officers);
      setImportSummary({
        total: rows.length,
        created: res.createdCount,
        updated: res.updatedCount,
        skipped: res.skippedCount,
      });
    } catch (err: any) {
      notify('Gagal mengimpor file Excel: ' + (err?.message || 'Format tidak valid'));
    } finally {
      setIsImporting(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPolicy(true);
    try {
      const saved = await updateAuthPolicySettings(policyDraft);
      setPolicy(saved);
      setPolicyDraft(saved);
      onPolicyUpdated?.(saved);
      notify('Pengaturan kebijakan keamanan login (USULAN) berhasil disimpan.');
    } catch (err: any) {
      notify(err?.message || 'Gagal menyimpan pengaturan keamanan.');
    } finally {
      setIsSavingPolicy(false);
    }
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Sub-Menu Navigation */}
      <div className="bg-white rounded-xl p-2 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('jadwal')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              effectiveSubTab === 'jadwal'
                ? 'bg-[#0E6B6E] text-white shadow-xs'
                : 'bg-[#F5F7F9] text-[#475569] hover:bg-[#E8F7F7] hover:text-[#0E6B6E]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Jadwal Dinas &amp; Dinas Aktif</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('rekap')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              effectiveSubTab === 'rekap'
                ? 'bg-[#0E6B6E] text-white shadow-xs'
                : 'bg-[#F5F7F9] text-[#475569] hover:bg-[#E8F7F7] hover:text-[#0E6B6E]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Rekap Pleton (5 Regu)</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('personel')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                effectiveSubTab === 'personel'
                  ? 'bg-[#0E6B6E] text-white shadow-xs'
                  : 'bg-[#F5F7F9] text-[#475569] hover:bg-[#E8F7F7] hover:text-[#0E6B6E]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Personel &amp; Akun NIK (Admin)</span>
            </button>
          )}
        </div>

        {!isAdmin && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] text-[11px] text-[#64748B]">
            <Lock className="w-3 h-3 text-[#0E6B6E]" />
            <span>Mode Baca — Perubahan jadwal &amp; akun hanya oleh Admin</span>
          </div>
        )}
      </div>

      {/* Tab 1 & 2: Jadwal Dinas / Rekap Pleton */}
      {(effectiveSubTab === 'jadwal' || effectiveSubTab === 'rekap') && (
        <RosterJadwalTab
          isAdmin={isAdmin}
          viewMode={effectiveSubTab}
          currentUserProfile={currentUserProfile}
          dinasAktif={dinasAktif}
          serverEpochOffsetMs={serverEpochOffsetMs}
          activeMonth={activeMonth}
          onDinasRefresh={onDinasRefresh}
          onNotify={onNotify}
        />
      )}

      {/* Tab 3 (Admin-Only): Manajemen Personel Pleton & Akun NIK */}
      {isAdmin && effectiveSubTab === 'personel' && (
        <>
          {/* Header */}
          <div className="bg-white rounded-xl p-5 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#263238] flex items-center gap-2">
                <Users className="w-5 h-5 text-[#0E6B6E]" />
                <span>Manajemen Personel Pleton &amp; Akun NIK</span>
              </h2>
          <p className="text-xs text-[#64748B]">
            Autentikasi sisi server (Username = NIK, Sandi Awal = NIK untuk akun personel, Wajib Ganti Saat Login Pertama)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setIsPolicyOpen((p) => !p)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition cursor-pointer ${
              isPolicyOpen
                ? 'bg-[#FFF4E5] border-[#FCB040] text-[#9A5B00]'
                : 'bg-white hover:bg-[#F5F7F9] text-[#263238] border-[#CBD5E1]'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Kebijakan Keamanan</span>
          </button>

          <button
            type="button"
            onClick={loadServerData}
            disabled={isSyncingUsers}
            className="bg-white hover:bg-[#F5F7F9] text-[#263238] border border-[#CBD5E1] font-semibold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingUsers ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>

          <button
            type="button"
            onClick={downloadOfficersImportTemplate}
            className="bg-white hover:bg-[#F5F7F9] text-[#263238] border border-[#CBD5E1] font-semibold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#0E6B6E]" />
            <span>Template</span>
          </button>

          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelFileSelected}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => excelInputRef.current?.click()}
            disabled={isImporting}
            className="bg-[#E8F7F7] hover:bg-[#D5EFF0] text-[#0E6B6E] border border-[#79CDD0] font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isImporting ? 'Mengimpor...' : 'Import Excel'}</span>
          </button>

          <button
            type="button"
            onClick={() => exportOfficersToExcel(effectiveOfficers)}
            className="bg-[#F2F7E8] hover:bg-[#A2C02F]/30 text-[#4A5D0E] border border-[#A2C02F]/60 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
            title="Export Daftar Pleton ke Excel (Tanpa NIK)"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#4A5D0E]" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => exportOfficersToPdf(effectiveOfficers)}
            className="bg-[#FFF0EE] hover:bg-[#F26657]/20 text-[#B92B1C] border border-[#F26657]/50 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
            title="Cetak PDF Resmi (Tanpa NIK)"
          >
            <Printer className="w-4 h-4 text-[#B92B1C]" />
            <span>Export PDF</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="bg-[#0E6B6E] hover:bg-[#0A5457] text-white font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Personel</span>
          </button>
        </div>
      </div>

      {/* Collapsible Security Policy Panel (USULAN) */}
      {isPolicyOpen && (
        <form
          onSubmit={handleSavePolicy}
          className="bg-white rounded-xl p-5 border border-[#FCB040] shadow-xs space-y-4 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#9A5B00]" />
              <div>
                <h3 className="font-bold text-sm text-[#263238]">
                  Pengaturan Kebijakan Keamanan Autentikasi (USULAN)
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Nilai bawaan sesuai standar keamanan; Admin dapat menyesuaikan parameter di bawah.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsPolicyOpen(false)}
              className="text-[#64748B] hover:text-[#263238] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            <div>
              <label className="font-bold text-[#263238] block mb-1">
                Min. Panjang Sandi (min 10)
              </label>
              <input
                type="number"
                min={10}
                max={64}
                value={policyDraft.min_password_length}
                onChange={(e) =>
                  setPolicyDraft({
                    ...policyDraft,
                    min_password_length: Math.max(10, Number(e.target.value) || 10),
                  })
                }
                className="w-full border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 font-semibold"
              />
            </div>

            <div>
              <label className="font-bold text-[#263238] block mb-1">
                Batas Ganti Sandi Awal (Hari)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={policyDraft.activation_window_days}
                onChange={(e) =>
                  setPolicyDraft({
                    ...policyDraft,
                    activation_window_days: Math.max(1, Number(e.target.value) || 3),
                  })
                }
                className="w-full border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 font-semibold"
              />
            </div>

            <div>
              <label className="font-bold text-[#263238] block mb-1">
                Gagal Login Akun Aktif
              </label>
              <input
                type="number"
                min={3}
                max={10}
                value={policyDraft.max_failed_attempts}
                onChange={(e) =>
                  setPolicyDraft({
                    ...policyDraft,
                    max_failed_attempts: Math.max(3, Number(e.target.value) || 5),
                  })
                }
                className="w-full border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 font-semibold"
              />
            </div>

            <div>
              <label className="font-bold text-[#263238] block mb-1">
                Gagal Login Akun Belum Aktif
              </label>
              <input
                type="number"
                min={2}
                max={10}
                value={policyDraft.unactivated_max_failed_attempts}
                onChange={(e) =>
                  setPolicyDraft({
                    ...policyDraft,
                    unactivated_max_failed_attempts: Math.max(2, Number(e.target.value) || 3),
                  })
                }
                className="w-full border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 font-semibold"
              />
            </div>

            <div>
              <label className="font-bold text-[#263238] block mb-1">
                Durasi Kunci Akun (Menit)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                value={policyDraft.lockout_minutes}
                onChange={(e) =>
                  setPolicyDraft({
                    ...policyDraft,
                    lockout_minutes: Math.max(5, Number(e.target.value) || 15),
                  })
                }
                className="w-full border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 font-semibold"
              />
            </div>

            <div>
              <label className="font-bold text-[#263238] block mb-1">
                Sesi Idle Kedaluwarsa (Menit)
              </label>
              <input
                type="number"
                min={15}
                max={1440}
                value={policyDraft.idle_timeout_minutes}
                onChange={(e) =>
                  setPolicyDraft({
                    ...policyDraft,
                    idle_timeout_minutes: Math.max(15, Number(e.target.value) || 480),
                  })
                }
                className="w-full border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 font-semibold"
              />
            </div>

            <div>
              <label className="font-bold text-[#263238] block mb-1">
                Sesi Absolut Maks (Jam, &ge;12)
              </label>
              <input
                type="number"
                min={12}
                max={72}
                value={policyDraft.absolute_timeout_hours}
                onChange={(e) =>
                  setPolicyDraft({
                    ...policyDraft,
                    absolute_timeout_hours: Math.max(12, Number(e.target.value) || 12),
                  })
                }
                className="w-full border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 font-semibold"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setPolicyDraft(policy)}
              className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-[#64748B] font-semibold cursor-pointer"
            >
              Reset Form
            </button>
            <button
              type="submit"
              disabled={isSavingPolicy}
              className="px-4 py-1.5 rounded-lg bg-[#0E6B6E] hover:bg-[#0A5457] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {isSavingPolicy ? 'Menyimpan...' : 'Simpan Kebijakan'}
            </button>
          </div>
        </form>
      )}

      {/* Import Result Banner */}
      {importSummary && (
        <div className="bg-white border border-[#79CDD0] rounded-xl p-4 text-xs flex items-center justify-between shadow-xs">
          <span className="font-bold text-[#0E6B6E] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            Hasil Import Excel: {importSummary.created} baru, {importSummary.updated} diperbarui,{' '}
            {importSummary.skipped} dilewati (dari {importSummary.total} baris)
          </span>
          <button
            type="button"
            onClick={() => setImportSummary(null)}
            className="text-[#64748B] hover:text-[#263238] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Account Status Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div
          onClick={() => setStatusFilter('semua')}
          className={`p-3.5 rounded-xl border cursor-pointer transition bg-white border-[#E5E7EB] ${
            statusFilter === 'semua' ? 'ring-2 ring-[#79CDD0]' : ''
          }`}
        >
          <div className="text-xs font-bold text-[#64748B]">Total Personel</div>
          <div className="text-2xl font-black mt-1 text-[#263238]">{stats.total}</div>
          <div className="text-[10px] text-[#64748B]">Terdaftar di Pleton</div>
        </div>

        <div
          onClick={() => setStatusFilter('aktif')}
          className={`p-3.5 rounded-xl border cursor-pointer transition bg-[#F2F7E8] border-[#A2C02F]/50 ${
            statusFilter === 'aktif' ? 'ring-2 ring-[#A2C02F]' : ''
          }`}
        >
          <div className="text-xs font-bold text-[#4A5D0E]">Akun Aktif</div>
          <div className="text-2xl font-black mt-1 text-[#263238]">{stats.aktif}</div>
          <div className="text-[10px] text-[#4A5D0E]">Sudah ganti sandi awal</div>
        </div>

        <div
          onClick={() => setStatusFilter('belum_aktif')}
          className={`p-3.5 rounded-xl border cursor-pointer transition bg-[#FFF4E5] border-[#FCB040]/60 ${
            statusFilter === 'belum_aktif' ? 'ring-2 ring-[#FCB040]' : ''
          }`}
        >
          <div className="text-xs font-bold text-[#9A5B00]">Belum Aktif</div>
          <div className="text-2xl font-black mt-1 text-[#263238]">{stats.belumAktif}</div>
          <div className="text-[10px] text-[#9A5B00]">Wajib ganti sandi awal</div>
        </div>

        <div
          onClick={() => setStatusFilter('perlu_nik')}
          className={`p-3.5 rounded-xl border cursor-pointer transition bg-[#EEF2FF] border-[#818CF8]/60 ${
            statusFilter === 'perlu_nik' ? 'ring-2 ring-[#6366F1]' : ''
          }`}
        >
          <div className="text-xs font-bold text-[#3730A3]">[VERIFIKASI] NIK</div>
          <div className="text-2xl font-black mt-1 text-[#3730A3]">{stats.perluNik}</div>
          <div className="text-[10px] text-[#3730A3]">NIK login belum diisi</div>
        </div>

        <div
          onClick={() => setStatusFilter('expired_aktivasi')}
          className={`p-3.5 rounded-xl border cursor-pointer transition bg-[#FFF0EE] border-[#F26657]/50 ${
            statusFilter === 'expired_aktivasi' ? 'ring-2 ring-[#F26657]' : ''
          }`}
        >
          <div className="text-xs font-bold text-[#B92B1C]">
            &gt; {policy.activation_window_days} Hari Belum Ganti
          </div>
          <div className="text-2xl font-black mt-1 text-[#B92B1C]">{stats.expiredAktivasi}</div>
          <div className="text-[10px] text-[#B92B1C]">Wajib reset oleh Admin</div>
        </div>

        <div
          onClick={() => setStatusFilter('terkunci_nonaktif')}
          className={`p-3.5 rounded-xl border cursor-pointer transition bg-[#F8FAFC] border-[#CBD5E1] ${
            statusFilter === 'terkunci_nonaktif' ? 'ring-2 ring-[#64748B]' : ''
          }`}
        >
          <div className="text-xs font-bold text-[#475569]">Terkunci / Nonaktif</div>
          <div className="text-2xl font-black mt-1 text-[#263238]">{stats.terkunciNonaktif}</div>
          <div className="text-[10px] text-[#64748B]">Perlu dibuka / diaktifkan</div>
        </div>
      </div>

      {/* Filter Pleton + Search */}
      <div className="bg-white rounded-xl p-3 border border-[#E5E7EB] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-[#64748B] mr-1 text-[11px]">Pleton:</span>
          {['Semua', ...DEFAULT_PLETON_LIST].map((plt) => (
            <button
              key={plt}
              type="button"
              onClick={() => setSelectedPleton(plt)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                selectedPleton === plt
                  ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0] font-bold shadow-xs'
                  : 'bg-[#F5F7F9] text-[#64748B] hover:bg-[#E8F7F7]/60 hover:text-[#263238] border border-transparent'
              }`}
            >
              {plt} {plt !== 'Semua' && `(${pletonCounts[plt] || 0})`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Cari nama, NIK, atau NIP..."
            className="w-full md:w-56 px-3 py-1.5 rounded-xl border border-[#CBD5E1] text-xs focus:outline-none focus:border-[#0E6B6E]"
          />
          <span className="text-[#64748B] whitespace-nowrap">
            <b>{filtered.length}</b> personel
          </span>
        </div>
      </div>

      {/* Officers Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.map((off) => {
          const effectiveStatus = getEffectiveStatus(off);
          const roles = normalizeUserRoles(off);
          const expired = isActivationWindowExpired(off, policy);
          const cleanNik = normalizeNik(off.nik);
          const needsNik = Boolean(off.needsNikVerification || !cleanNik);

          const statusBadge =
            effectiveStatus === 'aktif'
              ? { label: 'Aktif', cls: 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]' }
              : isUnactivatedAccountStatus(effectiveStatus)
              ? { label: 'Belum Aktif', cls: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]' }
              : effectiveStatus === 'terkunci'
              ? { label: 'Terkunci', cls: 'bg-[#FFF0EE] text-[#B92B1C] border-[#F26657]' }
              : { label: 'Nonaktif', cls: 'bg-slate-100 text-slate-600 border-slate-300' };

          return (
            <div
              key={off.id}
              className={`bg-white rounded-xl p-4 border shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] transition space-y-3 ${
                effectiveStatus === 'nonaktif'
                  ? 'border-slate-300 opacity-80'
                  : expired || effectiveStatus === 'terkunci'
                  ? 'border-[#F26657]/70'
                  : needsNik
                  ? 'border-[#818CF8]/70'
                  : 'border-[#E5E7EB] hover:border-[#79CDD0]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] font-black flex items-center justify-center text-sm flex-shrink-0">
                    {off.nama.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-[#263238] text-xs truncate">{off.nama}</h3>
                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#F5F7F9] text-[#263238] border border-[#E5E7EB]">
                        {off.pleton}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#F8FAFC] text-[#475569] border border-[#CBD5E1]">
                        {off.jenis_penugasan || 'Tetap'}
                      </span>
                      {roles.map((r) => (
                        <span
                          key={r}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${ROLE_BADGE_CLASS[r]}`}
                        >
                          {ROLE_LABELS[r]}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(off)}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#9A5B00] hover:bg-[#FFF4E5] transition cursor-pointer"
                    title="Edit Personel, NIK & Multi-Peran"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeactivate(off)}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#B92B1C] hover:bg-[#FFF0EE] transition cursor-pointer"
                    title="Nonaktifkan Akun"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Status & NIK Details */}
              <div className="bg-[#F5F7F9] p-2.5 rounded-lg border border-[#E5E7EB] text-[11px] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-mono text-[#263238] font-semibold">
                    <IdCard className="w-3.5 h-3.5 text-[#0E6B6E]" />
                    <span>
                      NIK: {cleanNik || 'Belum diisi'}
                      {off.nip_laporan ? ` (NIP: ${off.nip_laporan})` : ''}
                    </span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${statusBadge.cls}`}>
                    {statusBadge.label}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[#64748B]">
                  <Briefcase className="w-3.5 h-3.5" />
                  <span className="truncate">{off.jabatan || 'WILDLIFE HAZARD OFFICER'}</span>
                </div>

                <div className="flex items-center gap-1.5 text-[#64748B] text-[10px]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Terakhir login: {formatLoginTime(off.lastLoginAt)}</span>
                </div>

                {expired && (
                  <div className="flex items-center gap-1.5 text-[#B92B1C] font-bold text-[10px] pt-0.5">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>
                      Melewati batas {policy.activation_window_days} hari ganti sandi awal
                    </span>
                  </div>
                )}
                {needsNik && (
                  <div className="flex items-center gap-1.5 text-[#3730A3] font-semibold text-[10px]">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>[VERIFIKASI] NIK login belum diisi — klik Edit untuk mengaktifkan login</span>
                  </div>
                )}
              </div>

              {/* Admin Account Action Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleResetPassword(off)}
                  disabled={needsNik}
                  className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#FFF4E5] hover:border-[#FCB040] disabled:opacity-50 text-[#263238] text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#9A5B00]" />
                  <span>Reset Sandi</span>
                </button>

                {effectiveStatus === 'terkunci' && (
                  <button
                    type="button"
                    onClick={() => handleUnlock(off)}
                    className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-[#79CDD0] bg-[#E8F7F7] hover:bg-[#D5EFF0] text-[#0E6B6E] text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Buka Kunci</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleToggleActiveStatus(off)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
                    effectiveStatus === 'nonaktif'
                      ? 'border-[#A2C02F] bg-[#F2F7E8] text-[#4A5D0E] hover:bg-[#E7F1D6]'
                      : 'border-[#F26657]/50 bg-[#FFF0EE] text-[#B92B1C] hover:bg-[#FFE3DF]'
                  }`}
                >
                  {effectiveStatus === 'nonaktif' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Aktifkan</span>
                    </>
                  ) : (
                    <>
                      <UserX className="w-3.5 h-3.5" />
                      <span>Nonaktifkan</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Personnel Modal */}
      {isModalOpen && editingOfficer && (
        <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-[#E5E7EB] overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#E8F7F7] text-[#263238] px-5 py-4 flex items-center justify-between border-b-2 border-[#79CDD0]">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#0E6B6E]" />
                <h3 className="font-bold text-sm">
                  {editingOfficer.id ? 'Edit Personel, NIK & Multi-Peran' : 'Tambah Personel & Buat Akun NIK'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-[#64748B] hover:text-[#263238] hover:bg-white/60 p-1 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl bg-[#FFF0EE] border border-[#F26657] text-[#B92B1C] font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="font-bold text-[#263238] block mb-1">
                  NIK Karyawan (Username Login &amp; Password Awal)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: 20243777 (kosongkan jika masih [VERIFIKASI])"
                  value={editingOfficer.nik || ''}
                  onChange={(e) =>
                    setEditingOfficer({ ...editingOfficer, nik: e.target.value })
                  }
                  className="w-full border border-[#E5E7EB] rounded-xl p-2.5 font-mono font-bold text-[#263238] focus:outline-none focus:border-[#0E6B6E]"
                />
                <p className="text-[10px] text-[#64748B] mt-1">
                  Jika NIK baru diisi pada akun yang belum memiliki password, kata sandi awal otomatis disetel = NIK (wajib ganti saat login pertama).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#263238] block mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: RIO WIJAYANTO"
                    value={editingOfficer.nama}
                    onChange={(e) =>
                      setEditingOfficer({ ...editingOfficer, nama: e.target.value })
                    }
                    className="w-full border border-[#E5E7EB] rounded-xl p-2.5 font-semibold text-[#263238] focus:outline-none focus:border-[#0E6B6E]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#263238] block mb-1">NIP Laporan (Opsional)</label>
                  <input
                    type="text"
                    placeholder="Contoh: 20242233"
                    value={editingOfficer.nip_laporan || ''}
                    onChange={(e) =>
                      setEditingOfficer({ ...editingOfficer, nip_laporan: e.target.value })
                    }
                    className="w-full border border-[#E5E7EB] rounded-xl p-2.5 font-mono text-[#263238] focus:outline-none focus:border-[#0E6B6E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#263238] block mb-1">Pleton / Regu *</label>
                  <select
                    value={editingOfficer.pleton}
                    onChange={(e) =>
                      setEditingOfficer({ ...editingOfficer, pleton: e.target.value })
                    }
                    className="w-full border border-[#E5E7EB] rounded-xl p-2.5 font-semibold bg-white text-[#263238] focus:outline-none focus:border-[#0E6B6E]"
                  >
                    {DEFAULT_PLETON_LIST.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-[#263238] block mb-1">Jenis Penugasan *</label>
                  <select
                    value={editingOfficer.jenis_penugasan || 'Tetap'}
                    onChange={(e) =>
                      setEditingOfficer({
                        ...editingOfficer,
                        jenis_penugasan: e.target.value as JenisPenugasanType,
                      })
                    }
                    className="w-full border border-[#E5E7EB] rounded-xl p-2.5 font-semibold bg-white text-[#263238] focus:outline-none focus:border-[#0E6B6E]"
                  >
                    <option value="Tetap">Tetap (Sesuai Pleton)</option>
                    <option value="Dinamis">Dinamis (Fleksibel)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1.5">
                  Peran Sistem (Multi-Peran) *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_ROLE_OPTIONS.map((r) => {
                    const checked = normalizeUserRoles(editingOfficer).includes(r);
                    return (
                      <label
                        key={r}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                          checked
                            ? 'bg-[#E8F7F7] border-[#0E6B6E] text-[#0E6B6E] font-bold'
                            : 'bg-white border-[#E5E7EB] text-[#64748B]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEditingRole(r)}
                          className="accent-[#0E6B6E]"
                        />
                        <span>{ROLE_LABELS[r]}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1">Jabatan Operasional</label>
                <input
                  type="text"
                  placeholder="Contoh: WILDLIFE HAZARD OFFICER"
                  value={editingOfficer.jabatan || ''}
                  onChange={(e) =>
                    setEditingOfficer({ ...editingOfficer, jabatan: e.target.value })
                  }
                  className="w-full border border-[#E5E7EB] rounded-xl p-2.5 text-[#263238] focus:outline-none focus:border-[#0E6B6E]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSaving}
                  className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-[#64748B] hover:bg-[#F5F7F9] font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-[#0E6B6E] hover:bg-[#0A5457] text-white font-bold transition shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? 'Menyimpan...' : 'Simpan Personel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Result Info Modal after New Provision / Reset Password */}
      {resetResultModal && (
        <div className="fixed inset-0 z-50 bg-[#263238]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-[#E5E7EB] overflow-hidden">
            <div className="bg-[#FFF4E5] px-5 py-4 border-b border-[#FCB040] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#9A5B00]" />
                <h3 className="font-bold text-sm text-[#263238]">
                  {resetResultModal.isNew
                    ? 'Akun Personel Berhasil Dibuat'
                    : 'Kata Sandi Personel Direset'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setResetResultModal(null)}
                className="text-[#64748B] hover:text-[#263238] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="text-[#263238]">
                Personel: <b>{resetResultModal.officerName}</b> (NIK:{' '}
                <code className="font-mono font-bold">{resetResultModal.nik}</code>)
              </div>

              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1]">
                <div className="text-[10px] font-bold uppercase text-[#64748B]">
                  Password Awal Saat Login Pertama
                </div>
                <div className="text-sm font-bold text-[#0E6B6E] mt-1">
                  Sama dengan NIK karyawan (wajib langsung diganti saat login pertama)
                </div>
              </div>

              <p className="text-[11px] text-[#64748B] leading-relaxed bg-[#F5F7F9] p-3 rounded-xl border border-[#E5E7EB]">
                {resetResultModal.note}
              </p>

              <button
                type="button"
                onClick={() => setResetResultModal(null)}
                className="w-full py-2.5 rounded-xl bg-[#0E6B6E] hover:bg-[#0A5457] text-white font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};

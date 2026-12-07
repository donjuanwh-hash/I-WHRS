import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Users,
  Shield,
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
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import {
  exportOfficersToExcel,
  exportOfficersToPdf,
} from '../utils/pageExportHandler';
import {
  AccountStatusType,
  DEFAULT_PLETON_LIST,
  PetugasWildlife,
  UserAccountProfile,
  UserRole,
} from '../types';
import {
  downloadOfficersImportTemplate,
  fetchAllUserProfilesForAdmin,
  generateOneTimeTempPassword,
  isInitialPasswordOver7Days,
  nikToInternalEmail,
  normalizeNik,
  parseOfficersExcelFile,
  provisionOfficerAccount,
  unlockOfficerAccount,
  updateOfficerAccountMetadata,
} from '../firebase/authAccountService';
import { recordAuditAction } from '../utils/auditLogger';
import { auth } from '../firebase/config';

interface OfficersViewProps {
  officers: PetugasWildlife[];
  isAdmin?: boolean;
  onSaveOfficer: (officer: PetugasWildlife) => void;
  onDeleteOfficer: (id: string) => void;
  onBlockedDelete?: (msg?: string) => void;
  onNotify?: (msg: string) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  petugas: 'Petugas',
  supervisor: 'Supervisor',
  admin: 'Administrator',
};

const ROLE_BADGE_CLASS: Record<UserRole, string> = {
  petugas: 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]/60',
  supervisor: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/60',
  admin: 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]/60',
};

function getEffectiveStatus(off: PetugasWildlife): AccountStatusType {
  if (off.accountStatus) return off.accountStatus;
  if (off.isActive === false) return 'nonaktif';
  if (off.mustChangePassword) return 'belum_diaktifkan';
  if (off.uid) return 'aktif';
  return 'belum_diaktifkan';
}

function formatLoginTime(iso?: string): string {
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
  onSaveOfficer,
  onDeleteOfficer,
  onBlockedDelete,
  onNotify,
}) => {
  const [selectedPleton, setSelectedPleton] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<
    'semua' | 'aktif' | 'belum_diaktifkan' | 'over_7_days' | 'terkunci_nonaktif'
  >('semua');
  const [searchText, setSearchText] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingOfficer, setEditingOfficer] = useState<PetugasWildlife | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Live synced user profiles from /users (Admin-only read)
  const [userProfilesByUid, setUserProfilesByUid] = useState<Record<string, UserAccountProfile>>({});
  const [userProfilesByOfficerId, setUserProfilesByOfficerId] = useState<
    Record<string, UserAccountProfile>
  >({});
  const [isSyncingUsers, setIsSyncingUsers] = useState<boolean>(false);

  // Excel import state
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importSummary, setImportSummary] = useState<{
    total: number;
    created: number;
    skipped: number;
    errors: string[];
  } | null>(null);

  // One-time password display modal (Reset / Provision result)
  const [tempPasswordModal, setTempPasswordModal] = useState<{
    officerName: string;
    nik: string;
    password: string;
    isInitialNik: boolean;
    note?: string;
  } | null>(null);
  const [copiedPwd, setCopiedPwd] = useState(false);

  const loadLiveUserProfiles = async () => {
    if (!isAdmin) return;
    setIsSyncingUsers(true);
    try {
      const profiles = await fetchAllUserProfilesForAdmin();
      const byUid: Record<string, UserAccountProfile> = {};
      const byOff: Record<string, UserAccountProfile> = {};
      profiles.forEach((p) => {
        if (p.uid) byUid[p.uid] = p;
        if (p.officerId) byOff[p.officerId] = p;
      });
      setUserProfilesByUid(byUid);
      setUserProfilesByOfficerId(byOff);
    } catch (err) {
      console.warn('Gagal memuat profil akun /users:', err);
    } finally {
      setIsSyncingUsers(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadLiveUserProfiles();
    }
  }, [isAdmin]);

  // Merge live /users status onto officers list
  const mergedOfficers = useMemo(() => {
    return officers.map((off) => {
      const live =
        (off.uid && userProfilesByUid[off.uid]) ||
        userProfilesByOfficerId[off.id];
      if (!live) return off;
      return {
        ...off,
        nik: live.nik || off.nik,
        role: live.role || off.role || 'petugas',
        accountStatus: live.accountStatus || off.accountStatus,
        mustChangePassword: live.mustChangePassword,
        initialPasswordSetAt: live.initialPasswordSetAt || off.initialPasswordSetAt,
        lastLoginAt: live.lastLoginAt || off.lastLoginAt,
        lockedUntil: live.lockedUntil ?? off.lockedUntil,
        uid: live.uid || off.uid,
        isActive: live.accountStatus !== 'nonaktif',
      };
    });
  }, [officers, userProfilesByUid, userProfilesByOfficerId]);

  const stats = useMemo(() => {
    let aktif = 0;
    let belumDiaktifkan = 0;
    let over7Days = 0;
    let terkunciNonaktif = 0;

    mergedOfficers.forEach((o) => {
      const st = getEffectiveStatus(o);
      if (st === 'aktif') aktif++;
      if (st === 'belum_diaktifkan') belumDiaktifkan++;
      if (st === 'terkunci' || st === 'nonaktif') terkunciNonaktif++;
      if (isInitialPasswordOver7Days(o.mustChangePassword, o.initialPasswordSetAt)) {
        over7Days++;
      }
    });
    return {
      total: mergedOfficers.length,
      aktif,
      belumDiaktifkan,
      over7Days,
      terkunciNonaktif,
    };
  }, [mergedOfficers]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return mergedOfficers.filter((o) => {
      if (selectedPleton !== 'Semua' && o.pleton !== selectedPleton) return false;
      const st = getEffectiveStatus(o);
      if (statusFilter === 'aktif' && st !== 'aktif') return false;
      if (statusFilter === 'belum_diaktifkan' && st !== 'belum_diaktifkan') return false;
      if (
        statusFilter === 'over_7_days' &&
        !isInitialPasswordOver7Days(o.mustChangePassword, o.initialPasswordSetAt)
      ) {
        return false;
      }
      if (statusFilter === 'terkunci_nonaktif' && st !== 'terkunci' && st !== 'nonaktif') {
        return false;
      }
      if (q) {
        const nikStr = (o.nik || '').toLowerCase();
        const nameStr = (o.nama || '').toLowerCase();
        const jabStr = (o.jabatan || '').toLowerCase();
        if (!nikStr.includes(q) && !nameStr.includes(q) && !jabStr.includes(q)) return false;
      }
      return true;
    });
  }, [mergedOfficers, selectedPleton, statusFilter, searchText]);

  const pletonCounts = DEFAULT_PLETON_LIST.reduce((acc, p) => {
    acc[p] = mergedOfficers.filter((o) => o.pleton === p).length;
    return acc;
  }, {} as Record<string, number>);

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-[#F26657]/50 text-center space-y-2 max-w-lg mx-auto mt-6">
        <Lock className="w-8 h-8 text-[#B92B1C] mx-auto" />
        <h2 className="text-base font-bold text-[#263238]">Akses Terbatas — Menu Pleton</h2>
        <p className="text-xs text-[#64748B]">
          Hanya Administrator yang berwenang mengelola daftar personel pleton dan akun login NIK.
        </p>
      </div>
    );
  }

  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  const handleOpenAdd = () => {
    setFormError(null);
    setEditingOfficer({
      id: '',
      nama: '',
      nik: '',
      pleton: selectedPleton === 'Semua' ? 'Pleton Alpha' : selectedPleton,
      jabatan: 'Patrol Officer',
      role: 'petugas',
      accountStatus: 'belum_diaktifkan',
      mustChangePassword: true,
      isActive: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (off: PetugasWildlife) => {
    setFormError(null);
    setEditingOfficer({
      ...off,
      nik: off.nik || normalizeNik(off.nip),
      role: off.role || 'petugas',
      accountStatus: getEffectiveStatus(off),
    });
    setIsModalOpen(true);
  };

  const handleDelete = (off: PetugasWildlife) => {
    if (!isAdmin) {
      onBlockedDelete?.();
      return;
    }
    if (confirm(`Hapus personel "${off.nama}" dan cabut akses loginnya?`)) {
      onDeleteOfficer(off.id);
      if (off.uid) {
        updateOfficerAccountMetadata(off, { accountStatus: 'nonaktif' }).catch(() => {});
      }
      recordAuditAction(
        {
          action: 'ACCOUNT_STATUS_CHANGE',
          module: 'officers',
          recordId: off.id,
          recordSummary: `Hapus & nonaktifkan akun personel ${off.nama} (${off.pleton})`,
        },
        auth.currentUser
      ).catch(() => {});
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOfficer) return;
    setFormError(null);

    const nama = editingOfficer.nama.trim();
    const cleanNik = normalizeNik(editingOfficer.nik);
    if (!nama) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }
    if (!cleanNik || cleanNik.length < 4) {
      setFormError('NIK karyawan wajib diisi (minimal 4 karakter huruf/angka).');
      return;
    }

    // Check unique NIK across officers
    const duplicate = mergedOfficers.find(
      (o) => o.id !== editingOfficer.id && normalizeNik(o.nik) === cleanNik
    );
    if (duplicate) {
      setFormError(`NIK "${cleanNik}" sudah terdaftar atas nama ${duplicate.nama}. NIK harus unik.`);
      return;
    }

    setIsSaving(true);
    try {
      const existing = editingOfficer.id
        ? mergedOfficers.find((o) => o.id === editingOfficer.id)
        : undefined;

      if (!existing || !existing.uid) {
        // Provision new Firebase Auth account with username = NIK, initial password = NIK
        const res = await provisionOfficerAccount({
          ...editingOfficer,
          nama,
          nik: cleanNik,
          role: editingOfficer.role || 'petugas',
          accountStatus: 'belum_diaktifkan',
          mustChangePassword: true,
        });

        if (!res.success) {
          setFormError(res.error || 'Gagal membuat akun personel.');
          setIsSaving(false);
          return;
        }

        onSaveOfficer(res.officer);
        await loadLiveUserProfiles();
        setIsModalOpen(false);
        setEditingOfficer(null);

        recordAuditAction(
          {
            action: 'ACCOUNT_STATUS_CHANGE',
            module: 'officers',
            recordId: res.officer.id,
            recordSummary: `Buat akun baru personel ${res.officer.nama} (${res.officer.pleton}, peran: ${ROLE_LABELS[res.officer.role || 'petugas']})`,
          },
          auth.currentUser
        ).catch(() => {});

        setTempPasswordModal({
          officerName: res.officer.nama,
          nik: cleanNik,
          password: cleanNik,
          isInitialNik: true,
          note: 'Akun otomatis dibuat dengan status "Belum diaktifkan". Personel wajib mengganti kata sandi saat login pertama (maks. 7 hari).',
        });
      } else {
        // Update existing personnel profile, role, pleton, or status
        const oldRole = existing.role || 'petugas';
        const newRole = editingOfficer.role || 'petugas';
        const oldStatus = getEffectiveStatus(existing);
        const newStatus = editingOfficer.accountStatus || oldStatus;

        const updated = await updateOfficerAccountMetadata(
          {
            ...existing,
            nama,
            nik: cleanNik,
            pleton: editingOfficer.pleton,
            jabatan: editingOfficer.jabatan,
          },
          {
            role: newRole,
            accountStatus: newStatus,
          }
        );

        onSaveOfficer(updated);
        await loadLiveUserProfiles();
        setIsModalOpen(false);
        setEditingOfficer(null);

        if (oldRole !== newRole) {
          recordAuditAction(
            {
              action: 'ROLE_CHANGE',
              module: 'officers',
              recordId: updated.id,
              recordSummary: `Ubah peran ${updated.nama}: ${ROLE_LABELS[oldRole]} -> ${ROLE_LABELS[newRole]}`,
            },
            auth.currentUser
          ).catch(() => {});
        }
        if (oldStatus !== newStatus) {
          recordAuditAction(
            {
              action: 'ACCOUNT_STATUS_CHANGE',
              module: 'officers',
              recordId: updated.id,
              recordSummary: `Ubah status akun ${updated.nama}: ${oldStatus} -> ${newStatus}`,
            },
            auth.currentUser
          ).catch(() => {});
        }
        notify(`Data & hak akses ${updated.nama} berhasil diperbarui.`);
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
      cur === 'nonaktif' ? (off.mustChangePassword ? 'belum_diaktifkan' : 'aktif') : 'nonaktif';

    const updated = await updateOfficerAccountMetadata(off, { accountStatus: nextStatus });
    onSaveOfficer(updated);
    await loadLiveUserProfiles();

    recordAuditAction(
      {
        action: 'ACCOUNT_STATUS_CHANGE',
        module: 'officers',
        recordId: off.id,
        recordSummary: `${nextStatus === 'nonaktif' ? 'Nonaktifkan' : 'Aktifkan kembali'} akun ${off.nama} (${off.pleton})`,
      },
      auth.currentUser
    ).catch(() => {});

    notify(
      nextStatus === 'nonaktif'
        ? `Akun ${off.nama} dinonaktifkan. Sesi aktifnya otomatis dicabut.`
        : `Akun ${off.nama} diaktifkan kembali.`
    );
  };

  const handleUnlock = async (off: PetugasWildlife) => {
    const updated = await unlockOfficerAccount(off);
    onSaveOfficer(updated);
    await loadLiveUserProfiles();

    recordAuditAction(
      {
        action: 'ACCOUNT_UNLOCKED',
        module: 'officers',
        recordId: off.id,
        recordSummary: `Administrator membuka kunci akun ${off.nama} (${off.pleton})`,
      },
      auth.currentUser
    ).catch(() => {});

    notify(`Kunci sementara akun ${off.nama} berhasil dibuka.`);
  };

  const handleResetPassword = async (off: PetugasWildlife) => {
    const cleanNik = normalizeNik(off.nik);
    if (!cleanNik) {
      notify('Personel belum memiliki NIK. Edit personel dan tambahkan NIK terlebih dahulu.');
      return;
    }

    const tempPwd = generateOneTimeTempPassword(cleanNik);
    const nowIso = new Date().toISOString();

    if (!off.uid) {
      // Not yet provisioned in Auth: provision fresh using tempPwd
      const res = await provisionOfficerAccount(
        {
          ...off,
          nik: cleanNik,
          accountStatus: 'belum_diaktifkan',
          mustChangePassword: true,
          initialPasswordSetAt: nowIso,
        },
        { customInitialPassword: tempPwd }
      );
      if (!res.success) {
        notify(res.error || 'Gagal membuat password sementara.');
        return;
      }
      onSaveOfficer(res.officer);
      await loadLiveUserProfiles();
      recordAuditAction(
        {
          action: 'PASSWORD_RESET',
          module: 'officers',
          recordId: res.officer.id,
          recordSummary: `Reset & aktivasi sandi sementara untuk ${off.nama}`,
        },
        auth.currentUser
      ).catch(() => {});
      setTempPasswordModal({
        officerName: off.nama,
        nik: cleanNik,
        password: tempPwd,
        isInitialNik: false,
        note: 'Kata sandi sementara acak ini hanya ditampilkan SATU KALI. Personel wajib menggantinya saat login berikutnya.',
      });
      return;
    }

    // Existing Auth UID: flag mandatory password change in Firestore + attempt re-provision guidance
    const updated = await updateOfficerAccountMetadata(off, {
      accountStatus: 'belum_diaktifkan',
      mustChangePassword: true,
      initialPasswordSetAt: nowIso,
      failedLoginAttempts: 0,
      lockedUntil: null,
    });
    onSaveOfficer(updated);
    await loadLiveUserProfiles();

    recordAuditAction(
      {
        action: 'PASSWORD_RESET',
        module: 'officers',
        recordId: off.id,
        recordSummary: `Reset status sandi wajib ganti untuk ${off.nama} (${off.pleton})`,
      },
      auth.currentUser
    ).catch(() => {});

    // On Firebase Client SDK Starter Tier, Admin cannot overwrite another user's existing password without Console/Admin SDK.
    // Clear explanation if user forgot password vs when they know current/temporary password.
    setTempPasswordModal({
      officerName: off.nama,
      nik: cleanNik,
      password: tempPwd,
      isInitialNik: false,
      note: `Status akun "${off.nama}" disetel ke "Belum diaktifkan" (wajib ganti sandi). Catatan Starter Tier: jika personel benar-benar lupa sandi lamanya, hapus user "${nikToInternalEmail(cleanNik)}" di Firebase Console -> Authentication -> Users lalu klik "Edit & Simpan" agar sandi awal NIK/sementara baru aktif.`,
    });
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

      const existingNiks = new Set(mergedOfficers.map((o) => normalizeNik(o.nik)).filter(Boolean));
      let created = 0;
      let skipped = 0;
      const errors: string[] = [];

      for (const row of rows) {
        if (existingNiks.has(row.nik)) {
          skipped++;
          errors.push(`NIK ${row.nik} (${row.nama}): dilewati karena sudah terdaftar.`);
          continue;
        }
        const res = await provisionOfficerAccount({
          id: '',
          nik: row.nik,
          nama: row.nama,
          pleton: row.pleton,
          role: row.role,
          jabatan: row.jabatan || 'Patrol Officer',
          accountStatus: 'belum_diaktifkan',
          mustChangePassword: true,
          isActive: true,
        });
        if (res.success) {
          created++;
          existingNiks.add(row.nik);
          onSaveOfficer(res.officer);
        } else {
          errors.push(`NIK ${row.nik} (${row.nama}): ${res.error || 'gagal dibuat'}`);
        }
      }

      await loadLiveUserProfiles();
      recordAuditAction(
        {
          action: 'BATCH_IMPORT',
          module: 'officers',
          recordId: `import-pleton-${Date.now()}`,
          recordSummary: `Import Excel Pleton: ${created} akun dibuat, ${skipped} dilewati (total ${rows.length} baris)`,
        },
        auth.currentUser
      ).catch(() => {});

      setImportSummary({ total: rows.length, created, skipped, errors });
    } catch (err: any) {
      notify('Gagal membaca file Excel: ' + (err?.message || 'Format tidak valid'));
    } finally {
      setIsImporting(false);
    }
  };

  const handleCopyTempPwd = async (pwd: string) => {
    try {
      await navigator.clipboard.writeText(pwd);
      setCopiedPwd(true);
      setTimeout(() => setCopiedPwd(false), 2000);
    } catch {}
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl p-5 border border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#263238] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0E6B6E]" />
            <span>Manajemen Personel Pleton &amp; Akun NIK</span>
          </h2>
          <p className="text-xs text-[#64748B]">
            Sumber akun tunggal WHU Operational CGK (Username = NIK, Sandi Awal = NIK, Wajib Ganti Saat Login Pertama)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadLiveUserProfiles}
            disabled={isSyncingUsers}
            className="bg-white hover:bg-[#F5F7F9] text-[#263238] border border-[#CBD5E1] font-semibold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer"
            title="Segarkan status login & aktivasi akun dari Cloud Firestore"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingUsers ? 'animate-spin' : ''}`} />
            <span>Segarkan Status</span>
          </button>

          <button
            type="button"
            onClick={downloadOfficersImportTemplate}
            className="bg-white hover:bg-[#F5F7F9] text-[#263238] border border-[#CBD5E1] font-semibold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#0E6B6E]" />
            <span>Template Excel</span>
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
            <span>{isImporting ? 'Mengimpor...' : 'Import Excel Pleton'}</span>
          </button>

          <button
            type="button"
            onClick={() => exportOfficersToExcel(mergedOfficers)}
            className="bg-[#F2F7E8] hover:bg-[#A2C02F]/30 text-[#4A5D0E] border border-[#A2C02F]/60 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
            title="Export Daftar Pleton ke Excel (Tanpa NIK)"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#4A5D0E]" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => exportOfficersToPdf(mergedOfficers)}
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
            <span>Tambah Personel Baru</span>
          </button>
        </div>
      </div>

      {/* Import Result Banner */}
      {importSummary && (
        <div className="bg-white border border-[#79CDD0] rounded-xl p-4 text-xs space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#0E6B6E] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Hasil Import Excel Pleton: {importSummary.created} akun dibuat, {importSummary.skipped} dilewati (dari {importSummary.total} baris)
            </span>
            <button
              type="button"
              onClick={() => setImportSummary(null)}
              className="text-[#64748B] hover:text-[#263238] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {importSummary.errors.length > 0 && (
            <ul className="list-disc pl-5 text-[11px] text-[#9A5B00] space-y-0.5 max-h-28 overflow-y-auto">
              {importSummary.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Account Status Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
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
          onClick={() => setStatusFilter('belum_diaktifkan')}
          className={`p-3.5 rounded-xl border cursor-pointer transition bg-[#FFF4E5] border-[#FCB040]/60 ${
            statusFilter === 'belum_diaktifkan' ? 'ring-2 ring-[#FCB040]' : ''
          }`}
        >
          <div className="text-xs font-bold text-[#9A5B00]">Belum Diaktifkan</div>
          <div className="text-2xl font-black mt-1 text-[#263238]">{stats.belumDiaktifkan}</div>
          <div className="text-[10px] text-[#9A5B00]">Wajib ganti sandi awal</div>
        </div>

        <div
          onClick={() => setStatusFilter('over_7_days')}
          className={`p-3.5 rounded-xl border cursor-pointer transition bg-[#FFF0EE] border-[#F26657]/50 ${
            statusFilter === 'over_7_days' ? 'ring-2 ring-[#F26657]' : ''
          }`}
        >
          <div className="text-xs font-bold text-[#B92B1C]">&gt; 7 Hari Belum Ganti</div>
          <div className="text-2xl font-black mt-1 text-[#B92B1C]">{stats.over7Days}</div>
          <div className="text-[10px] text-[#B92B1C]">Otomatis terkunci saat login</div>
        </div>

        <div
          onClick={() => setStatusFilter('terkunci_nonaktif')}
          className={`p-3.5 rounded-xl border cursor-pointer transition bg-[#F8FAFC] border-[#CBD5E1] ${
            statusFilter === 'terkunci_nonaktif' ? 'ring-2 ring-[#64748B]' : ''
          }`}
        >
          <div className="text-xs font-bold text-[#475569]">Terkunci / Nonaktif</div>
          <div className="text-2xl font-black mt-1 text-[#263238]">{stats.terkunciNonaktif}</div>
          <div className="text-[10px] text-[#64748B]">Perlu dibuka / diaktifkan Admin</div>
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
            placeholder="Cari nama atau NIK..."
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
          const role: UserRole = off.role || 'petugas';
          const over7Days = isInitialPasswordOver7Days(
            off.mustChangePassword,
            off.initialPasswordSetAt
          );
          const cleanNik = normalizeNik(off.nik);

          const statusBadge =
            effectiveStatus === 'aktif'
              ? { label: 'Aktif', cls: 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]' }
              : effectiveStatus === 'belum_diaktifkan'
              ? { label: 'Belum diaktifkan', cls: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]' }
              : effectiveStatus === 'terkunci'
              ? { label: 'Terkunci', cls: 'bg-[#FFF0EE] text-[#B92B1C] border-[#F26657]' }
              : { label: 'Nonaktif', cls: 'bg-slate-100 text-slate-600 border-slate-300' };

          return (
            <div
              key={off.id}
              className={`bg-white rounded-xl p-4 border shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] transition space-y-3 ${
                effectiveStatus === 'nonaktif'
                  ? 'border-slate-300 opacity-80'
                  : over7Days || effectiveStatus === 'terkunci'
                  ? 'border-[#F26657]/70'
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
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${ROLE_BADGE_CLASS[role]}`}
                      >
                        {ROLE_LABELS[role]}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(off)}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#9A5B00] hover:bg-[#FFF4E5] transition cursor-pointer"
                    title="Edit Personel & Peran"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(off)}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#B92B1C] hover:bg-[#FFF0EE] transition cursor-pointer"
                    title="Hapus Personel"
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
                    <span>NIK: {cleanNik || 'Belum diisi'}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${statusBadge.cls}`}>
                    {statusBadge.label}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[#64748B]">
                  <Briefcase className="w-3.5 h-3.5" />
                  <span className="truncate">{off.jabatan || 'Patrol Officer'}</span>
                </div>

                <div className="flex items-center gap-1.5 text-[#64748B] text-[10px]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Terakhir login: {formatLoginTime(off.lastLoginAt)}</span>
                </div>

                {over7Days && (
                  <div className="flex items-center gap-1.5 text-[#B92B1C] font-bold text-[10px] pt-0.5">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>Melewati batas 7 hari ganti sandi awal</span>
                  </div>
                )}
                {!off.uid && (
                  <div className="flex items-center gap-1.5 text-[#9A5B00] font-semibold text-[10px]">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>Akun login NIK belum diaktivasi — klik Edit lalu Simpan</span>
                  </div>
                )}
              </div>

              {/* Admin Account Action Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleResetPassword(off)}
                  className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#FFF4E5] hover:border-[#FCB040] text-[#263238] text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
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
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-[#E5E7EB] overflow-hidden flex flex-col">
            <div className="bg-[#E8F7F7] text-[#263238] px-5 py-4 flex items-center justify-between border-b-2 border-[#79CDD0]">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#0E6B6E]" />
                <h3 className="font-bold text-sm">
                  {editingOfficer.id ? 'Edit Personel & Hak Akses' : 'Tambah Personel & Buat Akun NIK'}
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

            <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-[#FFF0EE] border border-[#F26657] text-[#B92B1C] font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="font-bold text-[#263238] block mb-1">
                  NIK Karyawan (Username Login &amp; Password Awal) *
                </label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingOfficer.uid)}
                  placeholder="Contoh: 19950101001"
                  value={editingOfficer.nik || ''}
                  onChange={(e) =>
                    setEditingOfficer({ ...editingOfficer, nik: e.target.value })
                  }
                  className="w-full border border-[#E5E7EB] rounded-xl p-2.5 font-mono font-bold text-[#263238] disabled:bg-slate-100 focus:outline-none focus:border-[#0E6B6E]"
                />
                {!editingOfficer.uid && (
                  <p className="text-[10px] text-[#64748B] mt-1">
                    Akun login otomatis dibuat dengan Username = NIK &amp; Password Awal = NIK (status Belum diaktifkan).
                  </p>
                )}
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Bambang Sutedjo"
                  value={editingOfficer.nama}
                  onChange={(e) =>
                    setEditingOfficer({ ...editingOfficer, nama: e.target.value })
                  }
                  className="w-full border border-[#E5E7EB] rounded-xl p-2.5 font-semibold text-[#263238] focus:outline-none focus:border-[#0E6B6E]"
                />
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
                  <label className="font-bold text-[#263238] block mb-1">Peran Sistem *</label>
                  <select
                    value={editingOfficer.role || 'petugas'}
                    onChange={(e) =>
                      setEditingOfficer({
                        ...editingOfficer,
                        role: e.target.value as UserRole,
                      })
                    }
                    className="w-full border border-[#E5E7EB] rounded-xl p-2.5 font-semibold bg-white text-[#263238] focus:outline-none focus:border-[#0E6B6E]"
                  >
                    <option value="petugas">Petugas</option>
                    <option value="supervisor">Supervisor</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#263238] block mb-1">Jabatan Operasional</label>
                <input
                  type="text"
                  placeholder="Contoh: Team Leader, Wildlife Operator, Patrol Officer"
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

      {/* One-Time Password Display Modal */}
      {tempPasswordModal && (
        <div className="fixed inset-0 z-50 bg-[#263238]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-[#E5E7EB] overflow-hidden">
            <div className="bg-[#FFF4E5] px-5 py-4 border-b border-[#FCB040] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#9A5B00]" />
                <h3 className="font-bold text-sm text-[#263238]">
                  {tempPasswordModal.isInitialNik
                    ? 'Akun Personel Berhasil Dibuat'
                    : 'Reset Kata Sandi Personel'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTempPasswordModal(null)}
                className="text-[#64748B] hover:text-[#263238] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="text-[#263238]">
                Personel: <b>{tempPasswordModal.officerName}</b> (NIK:{' '}
                <code className="font-mono font-bold">{tempPasswordModal.nik}</code>)
              </div>

              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-[#64748B]">
                    {tempPasswordModal.isInitialNik
                      ? 'Password Awal (Hanya Ditampilkan Sekali)'
                      : 'Kata Sandi Sementara Acak (Ditampilkan Sekali)'}
                  </div>
                  <div className="text-base font-mono font-black text-[#0E6B6E] mt-0.5 select-all">
                    {tempPasswordModal.password}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyTempPwd(tempPasswordModal.password)}
                  className="px-3 py-2 rounded-lg bg-[#E8F7F7] hover:bg-[#D5EFF0] text-[#0E6B6E] font-bold flex items-center gap-1 cursor-pointer"
                >
                  {copiedPwd ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedPwd ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>

              {tempPasswordModal.note && (
                <p className="text-[11px] text-[#64748B] leading-relaxed bg-[#F5F7F9] p-3 rounded-xl border border-[#E5E7EB]">
                  {tempPasswordModal.note}
                </p>
              )}

              <button
                type="button"
                onClick={() => setTempPasswordModal(null)}
                className="w-full py-2.5 rounded-xl bg-[#0E6B6E] hover:bg-[#0A5457] text-white font-bold cursor-pointer"
              >
                Saya Sudah Mencatat, Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

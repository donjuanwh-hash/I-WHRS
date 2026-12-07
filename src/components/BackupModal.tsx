import React, { useState, useEffect } from 'react';
import { Database, Download, Upload, RefreshCw, X, CheckCircle2, AlertCircle, Cloud, ArrowUpCircle, History, Undo2, ShieldCheck } from 'lucide-react';
import { AppState } from '../types';
import { exportBackupJson, importBackupJson, getStoredSnapshots, loadStoredSnapshotsAsync, StoredSnapshot } from '../utils/storage';

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  appState: AppState;
  onStateUpdated: (newState: AppState) => void;
  onResetSampleData: () => void;
  onSyncAllToCloud?: () => Promise<void>;
  onOpenAuditLog?: () => void;
  onDownloadAuditLog?: () => void;
  cloudStatus?: string;
  isAdmin?: boolean;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  onClose,
  appState,
  onStateUpdated,
  onResetSampleData,
  onSyncAllToCloud,
  onOpenAuditLog,
  onDownloadAuditLog,
  cloudStatus = 'connected',
  isAdmin = false,
}) => {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(false);
  const [snapshots, setSnapshots] = useState<StoredSnapshot[]>([]);

  useEffect(() => {
    if (isOpen) {
      setSnapshots(getStoredSnapshots());
      loadStoredSnapshotsAsync().then((snaps) => {
        if (snaps && snaps.length > 0) {
          setSnapshots(snaps);
        }
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExport = () => {
    exportBackupJson(appState);
    setStatusMsg('File cadangan (.json) berhasil diunduh ke komputer Anda.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const restored = await importBackupJson(file);
      onStateUpdated(restored);
      setStatusMsg('Data berhasil dipulihkan dari file cadangan.');
    } catch (err: any) {
      setStatusMsg('Gagal memulihkan data: ' + (err.message || 'Format tidak cocok'));
    }
  };

  const handleRestoreSnapshot = (snap: StoredSnapshot) => {
    if (
      confirm(
        `Pulihkan data dari titik cadangan "${snap.timestamp}" (${snap.totalRecords} total data)?`
      )
    ) {
      onStateUpdated(snap.data);
      if (onSyncAllToCloud) {
        onSyncAllToCloud().catch(console.warn);
      }
      setStatusMsg(`Data berhasil dipulihkan dari cadangan lokal (${snap.totalRecords} data).`);
    }
  };

  const handleReset = () => {
    if (!isAdmin) {
      setStatusMsg(
        'Akses Ditolak: Reset data simulasi hanya dapat dilakukan oleh akun Admin (donjuanwh@gmail.com).'
      );
      return;
    }
    if (
      confirm(
        'Apakah Anda yakin ingin memuat ulang kumpulan data simulasi standar? Data baru yang belum dicadangkan akan tertimpa.'
      )
    ) {
      onResetSampleData();
      setStatusMsg('Data simulasi standar Bandara CGK berhasil dimuat.');
    }
  };

  const handleCloudSyncAll = async () => {
    if (!onSyncAllToCloud) return;
    setIsCloudSyncing(true);
    try {
      await onSyncAllToCloud();
      setStatusMsg('Seluruh data lokal berhasil disinkronkan ke Cloud Firestore.');
    } catch (err: any) {
      setStatusMsg('Gagal menyinkronkan ke cloud: ' + (err.message || 'Kesalahan jaringan'));
    } finally {
      setIsCloudSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-[#E5E7EB] overflow-hidden flex flex-col max-h-[90vh]">
        <div className="bg-[#E8F7F7] text-[#263238] px-5 py-4 flex items-center justify-between border-b-2 border-[#79CDD0]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white border border-[#79CDD0]/50 flex items-center justify-center text-[#0E6B6E]">
              <Database className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-sm">Manajemen Data, Cloud &amp; Cadangan</h3>
          </div>
          <button onClick={onClose} className="text-[#64748B] hover:text-[#263238] hover:bg-white/60 p-1.5 rounded-lg transition cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto text-[#263238]">
          {statusMsg && (
            <div className="bg-[#F2F7E8] border border-[#A2C02F]/40 text-[#263238] p-3 rounded-xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#4A5D0E] flex-shrink-0" />
              <span className="font-medium">{statusMsg}</span>
            </div>
          )}

          {/* Cloud Firestore Section */}
          <div className="border border-[#A2C02F]/40 rounded-xl p-4 bg-[#F2F7E8]/60 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-[#263238] flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-[#4A5D0E]" />
                <span>Cloud Database (Firebase Firestore)</span>
              </h4>
              <span className="bg-[#F2F7E8] text-[#4A5D0E] text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-[#A2C02F]/40">
                Terhubung
              </span>
            </div>
            <p className="text-[#64748B] text-[11px] leading-relaxed">
              Setiap penambahan atau pembaruan data otomatis tersimpan di server Cloud Google Firebase dan disinkronkan secara real-time ke semua perangkat.
            </p>
            {onSyncAllToCloud && (
              <button
                onClick={handleCloudSyncAll}
                disabled={isCloudSyncing}
                className="bg-[#A2C02F] hover:bg-[#91ad26] disabled:opacity-50 text-[#263238] font-bold px-3.5 py-2 rounded-xl shadow-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <ArrowUpCircle className="w-4 h-4" />
                <span>{isCloudSyncing ? 'Menyinkronkan...' : 'Unggah & Sinkronkan Semua ke Cloud'}</span>
              </button>
            )}
          </div>

          {/* Auto-backup snapshots recovery */}
          {snapshots.length > 0 && (
            <div className="border border-[#79CDD0]/40 rounded-xl p-4 bg-[#E8F7F7]/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-[#263238] flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#0E6B6E]" />
                  <span>Riwayat Cadangan Otomatis Browser</span>
                </h4>
                <span className="bg-white text-[#0E6B6E] text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#79CDD0]/40">
                  {snapshots.length} Titik Pulih
                </span>
              </div>
              <p className="text-[#64748B] text-[11px]">
                Jika data sebelumnya tidak sengaja tertimpa saat sinkronisasi pertama kali, Anda dapat memulihkan salinan otomatis berikut:
              </p>
              <div className="space-y-1.5">
                {snapshots.map((snap, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between bg-white border border-[#E5E7EB] p-2.5 rounded-xl text-[11px]"
                  >
                    <div>
                      <div className="font-semibold text-[#263238]">
                        {snap.timestamp.startsWith('20')
                          ? new Date(snap.timestamp).toLocaleString('id-ID')
                          : snap.timestamp}
                      </div>
                      <div className="text-[#64748B] text-[10px]">
                        Berisi <b>{snap.totalRecords}</b> data laporan
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreSnapshot(snap)}
                      className="px-2.5 py-1 bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] rounded-lg font-bold text-[10px] flex items-center gap-1 cursor-pointer transition shadow-2xs"
                    >
                      <Undo2 className="w-3 h-3" />
                      <span>Pulihkan</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border border-[#E5E7EB] rounded-xl p-4 bg-[#F9FBFC] space-y-2">
            <h4 className="font-bold text-[#263238] flex items-center gap-1.5">
              <Download className="w-4 h-4 text-[#0E6B6E]" />
              <span>Export Cadangan Lengkap (.json)</span>
            </h4>
            <p className="text-[#64748B] text-[11px]">
              Simpan seluruh log kegiatan harian, pelumpuhan, strike, occurrence, habitat, dan populasi ke file komputer Anda.
            </p>
            <button
              onClick={handleExport}
              className="bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold px-3.5 py-2 rounded-xl shadow-xs transition cursor-pointer"
            >
              Unduh File Cadangan (.json)
            </button>
          </div>

          <div className="border border-[#E5E7EB] rounded-xl p-4 bg-[#F9FBFC] space-y-2">
            <h4 className="font-bold text-[#263238] flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-[#4A5D0E]" />
              <span>Pulihkan dari File Cadangan (.json)</span>
            </h4>
            <p className="text-[#64748B] text-[11px]">
              Unggah file cadangan JSON yang sebelumnya pernah Anda unduh.
            </p>
            <label className="inline-block bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238] font-bold px-3.5 py-2 rounded-xl cursor-pointer transition shadow-xs">
              <span>Pilih File JSON</span>
              <input
                type="file"
                accept=".json"
                onChange={handleImport}
                className="hidden"
              />
            </label>
          </div>

          {/* Audit Log & Security Tracking Section */}
          <div className="border border-[#79CDD0]/40 rounded-xl p-4 bg-[#E8F7F7]/60 text-[#263238] space-y-2.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-[#263238] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#0E6B6E]" />
                <span>Audit Log &amp; Keamanan Akses (Security Tracking)</span>
              </h4>
              {isAdmin ? (
                <span className="bg-[#F2F7E8] text-[#4A5D0E] text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#A2C02F]/40">
                  Admin Access
                </span>
              ) : (
                <span className="bg-white text-[#64748B] text-[10px] font-medium px-2 py-0.5 rounded-full border border-[#E5E7EB]">
                  Khusus Admin
                </span>
              )}
            </div>
            <p className="text-[#64748B] text-[11px] leading-relaxed">
              Setiap penambahan (save), revisi (edit), dan penghapusan (delete) data dicatat bersama metadata pengguna dan disinkronkan ke Cloud Firestore untuk investigasi keselamatan penerbangan.
            </p>
            <div className="flex items-center flex-wrap gap-2 pt-1">
              <button
                id="btn-backup-download-audit-csv"
                onClick={onDownloadAuditLog}
                disabled={!isAdmin}
                className={`font-bold px-3.5 py-2 rounded-xl shadow-xs flex items-center gap-1.5 transition text-xs ${
                  isAdmin
                    ? 'bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238] cursor-pointer'
                    : 'bg-[#F5F7F9] text-[#64748B] cursor-not-allowed border border-[#E5E7EB] opacity-70'
                }`}
                title={isAdmin ? 'Unduh CSV Audit Log' : 'Hanya Administrator donjuanwh@gmail.com yang dapat mengunduh log audit'}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Audit Log (.CSV)</span>
              </button>
              {onOpenAuditLog && (
                <button
                  id="btn-backup-view-audit-modal"
                  onClick={onOpenAuditLog}
                  className="bg-white hover:bg-[#E8F7F7] text-[#263238] font-semibold px-3.5 py-2 rounded-xl border border-[#E5E7EB] text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0E6B6E]" />
                  <span>Lihat Detail Audit Log</span>
                </button>
              )}
            </div>
          </div>

          <div className="border border-[#FCB040]/40 rounded-xl p-4 bg-[#FFF4E5]/60 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-[#263238] flex items-center gap-1.5">
                <RefreshCw className="w-4 h-4 text-[#9A5B00]" />
                <span>Muat Ulang Data Simulasi CGK</span>
              </h4>
              {isAdmin ? (
                <span className="bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/40 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  Admin Otoritas
                </span>
              ) : (
                <span className="bg-white text-[#64748B] border border-[#E5E7EB] text-[10px] font-medium px-2 py-0.5 rounded-full">
                  Khusus Admin
                </span>
              )}
            </div>
            <p className="text-[#64748B] text-[11px] leading-relaxed">
              Mengisi ulang database dengan contoh data inspeksi, mitigasi, dan populasi burung Bandara Soekarno-Hatta. (Memerlukan otorisasi Akun Admin donjuanwh@gmail.com).
            </p>
            {isAdmin ? (
              <button
                onClick={handleReset}
                className="bg-[#FCB040] hover:bg-[#efa22f] text-[#263238] font-bold px-3.5 py-2 rounded-xl shadow-xs cursor-pointer transition"
              >
                Reset ke Data Simulasi
              </button>
            ) : (
              <button
                onClick={handleReset}
                className="bg-[#F5F7F9] text-[#64748B] border border-[#E5E7EB] font-semibold px-3.5 py-2 rounded-xl cursor-not-allowed text-xs opacity-70"
                title="Hanya Admin (donjuanwh@gmail.com) yang dapat me-reset data"
              >
                Reset Terkunci (Khusus Admin)
              </button>
            )}
          </div>
        </div>

        <div className="bg-[#F9FBFC] border-t border-[#E5E7EB] p-3 text-right">
          <button
            onClick={onClose}
            className="bg-white hover:bg-[#F5F7F9] text-[#263238] border border-[#E5E7EB] text-xs font-semibold px-4 py-1.5 rounded-xl cursor-pointer transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Download,
  RefreshCw,
  Search,
  Filter,
  X,
  FileSpreadsheet,
  Calendar,
  User,
  Laptop,
  CheckCircle2,
  Trash2,
  Edit3,
  PlusCircle,
  Layers,
  ArrowDownToLine,
  Lock,
} from 'lucide-react';
import { AuditLogEntry, AppState } from '../types';
import { getAllAuditLogs, exportAuditLogsToCsv } from '../utils/auditLogger';

interface AuditLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  appState: AppState;
  isAdmin: boolean;
  currentUser?: {
    displayName?: string | null;
    email?: string | null;
  } | null;
  onShowToast?: (msg: string) => void;
}

export const AuditLogModal: React.FC<AuditLogModalProps> = ({
  isOpen,
  onClose,
  appState,
  isAdmin,
  currentUser,
  onShowToast,
}) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterAction, setFilterAction] = useState<string>('ALL');
  const [filterModule, setFilterModule] = useState<string>('ALL');

  const loadLogs = async () => {
    setIsLoading(true);
    try {
      const all = await getAllAuditLogs(appState, isAdmin);
      setLogs(all);
    } catch (err) {
      console.warn('Failed loading audit logs:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadLogs();
    }
  }, [isOpen, appState, isAdmin]);

  // Filtered Logs
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      // Action filter
      if (filterAction !== 'ALL' && log.action !== filterAction) {
        return false;
      }
      // Module filter
      if (filterModule !== 'ALL' && log.module.toLowerCase() !== filterModule.toLowerCase()) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const combined = [
          log.id,
          log.recordId,
          log.recordSummary,
          log.userEmail,
          log.userName,
          log.module,
          log.action,
          log.deviceInfo,
        ]
          .join(' ')
          .toLowerCase();
        if (!combined.includes(q)) return false;
      }
      return true;
    });
  }, [logs, filterAction, filterModule, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    return {
      total: logs.length,
      saves: logs.filter((l) => l.action === 'SAVE' || l.action === 'BATCH_IMPORT').length,
      edits: logs.filter((l) => l.action === 'EDIT').length,
      deletes: logs.filter((l) => l.action === 'DELETE').length,
      uniqueUsers: new Set(logs.map((l) => l.userEmail)).size,
    };
  }, [logs]);

  const handleDownloadCsv = () => {
    if (!isAdmin) {
      onShowToast?.('Akses Ditolak: Hanya Administrator yang berwenang mengunduh Audit Log.');
      return;
    }

    const exportedCount = exportAuditLogsToCsv(filteredLogs.length > 0 ? filteredLogs : logs);
    if (exportedCount > 0) {
      onShowToast?.(`Audit Log (${exportedCount} baris riwayat) berhasil diekspor ke format CSV.`);
    } else {
      onShowToast?.('Tidak ada data audit log untuk diekspor.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white text-[#263238] rounded-2xl w-full max-w-5xl shadow-2xl border border-[#E5E7EB] flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="bg-[#E8F7F7] border-b-2 border-[#79CDD0] px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-[#0E6B6E] border border-[#79CDD0]/50 flex items-center justify-center shadow-2xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-[#263238]">
                  Audit Log &amp; Pelacakan Keamanan Sistem
                </h3>
                {isAdmin ? (
                  <span className="bg-[#F2F7E8] text-[#4A5D0E] text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#A2C02F]/40 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Administrator Otoritas</span>
                  </span>
                ) : (
                  <span className="bg-[#FFF0EE] text-[#B92B1C] text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#F26657]/40 flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>Hak Akses Terbatas</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[#64748B]">
                Pencatatan jejak audit seluruh tindakan pengguna (Save, Edit, Delete) tersinkronisasi dari Cloud Firestore.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-download-audit-csv-header"
              onClick={handleDownloadCsv}
              disabled={!isAdmin}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-xs ${
                isAdmin
                  ? 'bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238] border border-[#A2C02F]/50 cursor-pointer'
                  : 'bg-white text-[#64748B] border border-[#E5E7EB] opacity-60 cursor-not-allowed'
              }`}
              title={isAdmin ? 'Unduh file CSV Audit Log' : 'Hanya Administrator yang dapat mengunduh CSV'}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Audit Log (.CSV)</span>
            </button>
            <button
              onClick={onClose}
              className="text-[#64748B] hover:text-[#263238] p-1.5 rounded-lg hover:bg-white/60 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Top Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-[#F5F7F9] border-b border-[#E5E7EB] text-xs">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
            <div className="text-[#64748B] text-[11px] font-medium">Total Log Aktivitas</div>
            <div className="text-xl font-black text-[#0E6B6E] mt-1">{stats.total}</div>
            <div className="text-[10px] text-[#64748B] mt-0.5">Tersimpan di Cloud &amp; Lokal</div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
            <div className="text-[#4A5D0E] text-[11px] font-semibold flex items-center gap-1">
              <PlusCircle className="w-3 h-3" />
              <span>Penambahan (Save)</span>
            </div>
            <div className="text-xl font-black text-[#263238] mt-1">{stats.saves}</div>
            <div className="text-[10px] text-[#64748B] mt-0.5">Entri baru dibuat</div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
            <div className="text-[#9A5B00] text-[11px] font-semibold flex items-center gap-1">
              <Edit3 className="w-3 h-3" />
              <span>Pembaruan (Edit)</span>
            </div>
            <div className="text-xl font-black text-[#263238] mt-1">{stats.edits}</div>
            <div className="text-[10px] text-[#64748B] mt-0.5">Revisi data lapangan</div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
            <div className="text-[#B92B1C] text-[11px] font-semibold flex items-center gap-1">
              <Trash2 className="w-3 h-3" />
              <span>Penghapusan (Delete)</span>
            </div>
            <div className="text-xl font-black text-[#263238] mt-1">{stats.deletes}</div>
            <div className="text-[10px] text-[#64748B] mt-0.5">Dibatasi wewenang Admin</div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="p-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center flex-wrap gap-2 flex-1 min-w-[280px]">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-2.5" />
              <input
                id="audit-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari ID, kata kunci, email, atau personel..."
                className="w-full bg-white border border-[#E5E7EB] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#263238] placeholder-[#64748B] focus:outline-none focus:border-[#79CDD0] focus:ring-2 focus:ring-[#79CDD0]/20 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2 text-[#64748B] hover:text-[#263238] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Action Filter */}
            <div className="flex items-center gap-1.5 bg-white border border-[#E5E7EB] rounded-xl px-2.5 py-1.5 text-xs">
              <Filter className="w-3 h-3 text-[#0E6B6E]" />
              <select
                id="audit-filter-action"
                value={filterAction}
                onChange={(e) => setFilterAction(e.target.value)}
                className="bg-transparent text-[#263238] focus:outline-none text-xs cursor-pointer"
              >
                <option value="ALL" className="bg-white text-[#263238]">Semua Tindakan</option>
                <option value="SAVE" className="bg-white text-[#263238]">SAVE (Tambah Baru)</option>
                <option value="EDIT" className="bg-white text-[#263238]">EDIT (Pembaruan)</option>
                <option value="DELETE" className="bg-white text-[#263238]">DELETE (Hapus)</option>
                <option value="LOGIN_SUCCESS" className="bg-white text-[#263238]">LOGIN_SUCCESS</option>
                <option value="LOGIN_FAILED" className="bg-white text-[#263238]">LOGIN_FAILED</option>
                <option value="ACCOUNT_LOCKED" className="bg-white text-[#263238]">ACCOUNT_LOCKED</option>
                <option value="ACCOUNT_UNLOCKED" className="bg-white text-[#263238]">ACCOUNT_UNLOCKED</option>
                <option value="PASSWORD_CHANGE" className="bg-white text-[#263238]">PASSWORD_CHANGE</option>
                <option value="PASSWORD_RESET" className="bg-white text-[#263238]">PASSWORD_RESET</option>
                <option value="ROLE_CHANGE" className="bg-white text-[#263238]">ROLE_CHANGE</option>
                <option value="ACCOUNT_STATUS_CHANGE" className="bg-white text-[#263238]">ACCOUNT_STATUS_CHANGE</option>
                <option value="LOGOUT" className="bg-white text-[#263238]">LOGOUT</option>
                <option value="SESSION_TIMEOUT" className="bg-white text-[#263238]">SESSION_TIMEOUT</option>
                <option value="BATCH_IMPORT" className="bg-white text-[#263238]">BATCH (Import Excel)</option>
                <option value="IMPORT_TREND" className="bg-white text-[#263238]">TREN (Import PDF)</option>
                <option value="CLOUD_SYNC" className="bg-white text-[#263238]">SYNC (Sinkronisasi)</option>
              </select>
            </div>

            {/* Module Filter */}
            <div className="flex items-center gap-1.5 bg-white border border-[#E5E7EB] rounded-xl px-2.5 py-1.5 text-xs">
              <Layers className="w-3 h-3 text-[#64748B]" />
              <select
                id="audit-filter-module"
                value={filterModule}
                onChange={(e) => setFilterModule(e.target.value)}
                className="bg-transparent text-[#263238] focus:outline-none text-xs cursor-pointer"
              >
                <option value="ALL" className="bg-white text-[#263238]">Semua Modul</option>
                <option value="auth" className="bg-white text-[#263238]">Autentikasi</option>
                <option value="security" className="bg-white text-[#263238]">Keamanan Server</option>
                <option value="harian" className="bg-white text-[#263238]">Kegiatan Harian</option>
                <option value="pelumpuhan" className="bg-white text-[#263238]">Pelumpuhan</option>
                <option value="strike" className="bg-white text-[#263238]">Wildlife Strike</option>
                <option value="occurrence" className="bg-white text-[#263238]">Occurrence</option>
                <option value="habitat" className="bg-white text-[#263238]">Habitat</option>
                <option value="populasi" className="bg-white text-[#263238]">Populasi Burung</option>
                <option value="officers" className="bg-white text-[#263238]">Pleton &amp; Akun</option>
                <option value="system" className="bg-white text-[#263238]">Sistem</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadLogs}
              disabled={isLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-[#E8F7F7] text-[#263238] border border-[#E5E7EB] transition cursor-pointer"
              title="Perbarui log aktivitas dari Firestore"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#0E6B6E] ${isLoading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>

        {/* Audit Log Table */}
        <div className="flex-1 overflow-y-auto p-4 bg-[#F5F7F9]">
          {filteredLogs.length === 0 ? (
            <div className="py-12 text-center text-[#64748B] space-y-2 bg-white rounded-xl border border-[#E5E7EB]">
              <ShieldAlert className="w-10 h-10 text-[#79CDD0] mx-auto" />
              <p className="text-sm font-semibold text-[#263238]">Tidak ada log aktivitas yang cocok</p>
              <p className="text-xs text-[#64748B]">
                Ubah kata kunci pencarian atau sesuaikan filter tindakan/modul.
              </p>
            </div>
          ) : (
            <div className="border border-[#E5E7EB] rounded-xl overflow-hidden shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] bg-white overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#E8F7F7] text-[#263238] border-b border-[#E5E7EB] text-[11px] uppercase tracking-wider font-semibold">
                    <th className="py-2.5 px-3">Waktu (WIB)</th>
                    <th className="py-2.5 px-3">Tindakan</th>
                    <th className="py-2.5 px-3">Modul &amp; ID</th>
                    <th className="py-2.5 px-3">Ringkasan Aktivitas</th>
                    <th className="py-2.5 px-3">Pengguna / Email</th>
                    <th className="py-2.5 px-3">Perangkat</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {filteredLogs.map((log) => {
                    const actionBadgeStyles: Record<string, string> = {
                      SAVE: 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]/40',
                      EDIT: 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]/50',
                      DELETE: 'bg-[#FFF0EE] text-[#B92B1C] border-[#F26657]/40',
                      BATCH_IMPORT: 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]/50',
                      IMPORT_TREND: 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]/50',
                      CLOUD_SYNC: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/40',
                      RESTORE: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/40',
                      RESET: 'bg-[#FFF0EE] text-[#B92B1C] border-[#F26657]/40',
                      LOGIN_SUCCESS: 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]/40',
                      LOGIN_FAILED: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/40',
                      ACCOUNT_LOCKED: 'bg-[#FFF0EE] text-[#B92B1C] border-[#F26657]/40',
                      ACCOUNT_UNLOCKED: 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]/50',
                      PASSWORD_CHANGE: 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]/50',
                      PASSWORD_RESET: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/40',
                      ROLE_CHANGE: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/40',
                      ACCOUNT_STATUS_CHANGE: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/40',
                      LOGOUT: 'bg-[#F5F7F9] text-[#64748B] border-[#E5E7EB]',
                      SESSION_TIMEOUT: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/40',
                    };

                    let dateStr = log.timestamp;
                    try {
                      dateStr = new Date(log.timestamp).toLocaleString('id-ID', {
                        timeZone: 'Asia/Jakarta',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                    } catch {
                      // fallback
                    }

                    return (
                      <tr key={log.id} className="odd:bg-white even:bg-[#F9FBFC] hover:bg-[#E8F7F7]/40 transition group">
                        {/* Timestamp */}
                        <td className="py-2 px-3 whitespace-nowrap text-[#64748B] font-mono text-[11px]">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-[#64748B]" />
                            <span>{dateStr}</span>
                          </div>
                        </td>

                        {/* Action Badge */}
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              actionBadgeStyles[log.action] || 'bg-[#F5F7F9] text-[#263238] border-[#E5E7EB]'
                            }`}
                          >
                            {log.action}
                          </span>
                        </td>

                        {/* Module & ID */}
                        <td className="py-2 px-3 whitespace-nowrap">
                          <div className="font-semibold text-[#263238] uppercase text-[10.5px]">
                            {log.module}
                          </div>
                          <div className="text-[10px] font-mono text-[#0E6B6E] truncate max-w-[120px]">
                            {log.recordId}
                          </div>
                        </td>

                        {/* Summary */}
                        <td className="py-2 px-3 text-[#263238] text-[11px] max-w-[320px]">
                          <div className="truncate" title={log.recordSummary}>
                            {log.recordSummary}
                          </div>
                        </td>

                        {/* User / Email */}
                        <td className="py-2 px-3 whitespace-nowrap text-[11px]">
                          <div className="text-[#263238] font-medium truncate max-w-[140px]">
                            {log.userName}
                          </div>
                          <div className="text-[#64748B] text-[9.5px] truncate max-w-[140px]">
                            {log.userEmail}
                          </div>
                        </td>

                        {/* Device */}
                        <td className="py-2 px-3 whitespace-nowrap text-[#64748B] text-[10px]">
                          <div className="flex items-center gap-1 truncate max-w-[130px]">
                            <Laptop className="w-3 h-3 text-[#64748B] flex-shrink-0" />
                            <span className="truncate" title={log.deviceInfo}>
                              {log.deviceInfo}
                            </span>
                          </div>
                        </td>

                        {/* Cloud Status */}
                        <td className="py-2 px-3 whitespace-nowrap text-right text-[10px]">
                          <span className="text-[#4A5D0E] font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Cloud</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-[#F9FBFC] border-t border-[#E5E7EB] px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-[#64748B] text-[11px] flex items-center gap-2 flex-wrap">
            <span>
              Menampilkan <b className="text-[#263238]">{filteredLogs.length}</b> dari total <b className="text-[#263238]">{logs.length}</b> baris audit.
            </span>
            <span className="text-[#E5E7EB]">|</span>
            <span className="text-[#64748B]">Format CSV mencakup seluruh metadata keamanan (WIB, user, device).</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-download-audit-csv-footer"
              onClick={handleDownloadCsv}
              disabled={!isAdmin}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-xs ${
                isAdmin
                  ? 'bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238] cursor-pointer'
                  : 'bg-white text-[#64748B] border border-[#E5E7EB] opacity-60 cursor-not-allowed'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Audit Log (.CSV)</span>
            </button>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-white hover:bg-[#F5F7F9] text-[#263238] border border-[#E5E7EB] text-xs font-semibold transition cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

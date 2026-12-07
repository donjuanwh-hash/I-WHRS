import React, { useState } from 'react';
import {
  FileText,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Info,
  Terminal,
  Copy,
  Check,
  Table,
  HelpCircle,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Filter,
  Eye,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ExtractionDiagnostics, ExtractionDiagnosticLog } from '../types';

interface TrendAnalysisDiagnosticsViewProps {
  diagnostics?: ExtractionDiagnostics;
  pdfFileName?: string;
  source?: string;
  onReuploadClick?: () => void;
  onLoadSampleClick?: () => void;
  onDeletePdfClick?: () => void;
}

export const TrendAnalysisDiagnosticsView: React.FC<TrendAnalysisDiagnosticsViewProps> = ({
  diagnostics,
  pdfFileName,
  source,
  onReuploadClick,
  onLoadSampleClick,
  onDeletePdfClick,
}) => {
  const [activeFilter, setActiveFilter] = useState<'all' | 'warning_error' | 'success'>('all');
  const [copiedRawText, setCopiedRawText] = useState<boolean>(false);
  const [copiedTemplate, setCopiedTemplate] = useState<boolean>(false);
  const [isRawTextExpanded, setIsRawTextExpanded] = useState<boolean>(true);
  const [isTemplateExpanded, setIsTemplateExpanded] = useState<boolean>(true);

  if (!diagnostics) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-8 text-center shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
        <AlertCircle className="w-10 h-10 text-[#64748B] mx-auto mb-3" />
        <h4 className="text-base font-bold text-[#263238]">Log Diagnostik Belum Tersedia</h4>
        <p className="text-sm text-[#64748B] max-w-md mx-auto mt-1">
          Silakan unggah dokumen PDF laporan wildlife atau gunakan data sampel untuk melihat analisis kelayakan pembacaan teks dan struktur tabel.
        </p>
        <div className="mt-4 flex justify-center gap-3">
          {onReuploadClick && (
            <button
              onClick={onReuploadClick}
              className="px-4 py-2 bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Unggah PDF
            </button>
          )}
          {onLoadSampleClick && (
            <button
              onClick={onLoadSampleClick}
              className="px-4 py-2 bg-[#FCB040] hover:bg-[#efa22f] text-[#263238] rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Muat Data Sampel
            </button>
          )}
        </div>
      </div>
    );
  }

  const logs = diagnostics.logs || [];
  const warningAndErrorCount = logs.filter(
    (l) => l.status === 'warning' || l.status === 'unidentified'
  ).length;
  const successCount = logs.filter((l) => l.status === 'success').length;

  const filteredLogs = logs.filter((l) => {
    if (activeFilter === 'warning_error') {
      return l.status === 'warning' || l.status === 'unidentified';
    }
    if (activeFilter === 'success') {
      return l.status === 'success' || l.status === 'info';
    }
    return true;
  });

  const handleCopyRawText = () => {
    if (!diagnostics.rawTextPreviewSnippet) return;
    navigator.clipboard.writeText(diagnostics.rawTextPreviewSnippet);
    setCopiedRawText(true);
    setTimeout(() => setCopiedRawText(false), 2000);
  };

  const handleCopyTemplate = () => {
    const templateText = [
      'Struktur Kolom Rekapitulasi Ideal (Laporan Tren Tahunan Berkelanjutan):',
      'No | Bulan | Jumlah Strike | Occurrence ATC | Satwa Dilumpuhkan | Sesi Patroli | Pergerakan Pesawat',
      '1  | JANUARI   | 1 | 4 | 28 | 124 | 30000',
      '2  | FEBRUARI  | 2 | 6 | 34 | 120 | 30000',
      '3  | MARET     | 2 | 5 | 31 | 124 | 30000',
      '4  | APRIL     | 1 | 3 | 26 | 118 | 30000',
      '5  | MEI       | 0 | 2 | 22 | 126 | 30000',
      '6  | JUNI      | 2 | 4 | 30 | 122 | 30000',
      '7  | JULI      | 3 | 7 | 38 | 124 | 30000',
      '8  | AGUSTUS   | 2 | 5 | 35 | 124 | 30000',
      '9  | SEPTEMBER | 1 | 4 | 29 | 120 | 30000',
      '10 | OKTOBER   | 1 | 5 | 31 | 124 | 30000',
      '11 | NOVEMBER  | 2 | 6 | 36 | 120 | 30000',
      '12 | DESEMBER  | 1 | 4 | 32 | 124 | 30000',
    ].join('\n');
    navigator.clipboard.writeText(templateText);
    setCopiedTemplate(true);
    setTimeout(() => setCopiedTemplate(false), 2000);
  };

  // Helper badge for section status
  const renderSectionBadge = (status: 'IDENTIFIED' | 'PARTIAL' | 'NOT_FOUND' | 'ESTIMATED') => {
    switch (status) {
      case 'IDENTIFIED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/50">
            <CheckCircle2 className="w-3 h-3 text-[#4A5D0E]" />
            Teridentifikasi Lengkap
          </span>
        );
      case 'PARTIAL':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50">
            <AlertTriangle className="w-3 h-3 text-[#FCB040]" />
            Terbaca Sebagian
          </span>
        );
      case 'ESTIMATED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/50">
            <Sparkles className="w-3 h-3 text-[#0E6B6E]" />
            Estimasi Terkalibrasi CGK
          </span>
        );
      case 'NOT_FOUND':
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/50">
            <AlertCircle className="w-3 h-3 text-[#F26657]" />
            Tidak Ditemukan
          </span>
        );
    }
  };

  const getLogStatusBadge = (status: 'success' | 'warning' | 'unidentified' | 'info') => {
    switch (status) {
      case 'success':
        return {
          icon: <CheckCircle2 className="w-4 h-4 text-[#4A5D0E] flex-shrink-0" />,
          bg: 'bg-[#F2F7E8] border-[#A2C02F]/50 text-[#4A5D0E]',
          label: 'Berhasil Teridentifikasi',
        };
      case 'warning':
        return {
          icon: <AlertTriangle className="w-4 h-4 text-[#FCB040] flex-shrink-0" />,
          bg: 'bg-[#FFF4E5] border-[#FCB040]/50 text-[#9A5B00]',
          label: 'Peringatan Format / Parsial',
        };
      case 'unidentified':
        return {
          icon: <AlertCircle className="w-4 h-4 text-[#F26657] flex-shrink-0" />,
          bg: 'bg-[#FFF0EE] border-[#F26657]/50 text-[#B92B1C]',
          label: 'Gagal / Tidak Dikenali',
        };
      case 'info':
      default:
        return {
          icon: <Info className="w-4 h-4 text-[#0E6B6E] flex-shrink-0" />,
          bg: 'bg-[#E8F7F7] border-[#79CDD0]/50 text-[#0E6B6E]',
          label: 'Informasi Penyelarasan',
        };
    }
  };

  return (
    <div id="diagnostics-view-container" className="space-y-6">
      {/* Overview Banner */}
      <div className="bg-white text-[#263238] rounded-2xl p-6 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] border border-[#E5E7EB] border-t-4 border-t-[#79CDD0]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                <Terminal className="w-3 h-3 text-[#FCB040]" />
                Diagnostik Ekstraksi Dokumen
              </span>
              <span className="text-[11px] text-[#64748B]">
                Mesin: {source || 'Google Gemini 3.8 Flash'}
              </span>
            </div>
            <h3 className="text-lg font-bold text-[#263238] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#0E6B6E] flex-shrink-0" />
              <span>{pdfFileName || 'Laporan_Operasional_Wildlife.pdf'}</span>
            </h3>
            <p className="text-xs text-[#64748B] max-w-2xl leading-relaxed">
              {diagnostics.statusSummary}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {onReuploadClick && (
                <button
                  type="button"
                  onClick={onReuploadClick}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F7F7] hover:bg-[#d5f0f1] text-[#0E6B6E] border border-[#79CDD0] font-bold text-xs transition cursor-pointer"
                  title="Pilih file PDF lain untuk dianalisis"
                >
                  <FileText className="w-3.5 h-3.5 text-[#0E6B6E]" />
                  <span>Ganti File PDF</span>
                </button>
              )}
              {onDeletePdfClick && pdfFileName && (
                <button
                  type="button"
                  onClick={onDeletePdfClick}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFF0EE] hover:bg-[#F26657] hover:text-white text-[#B92B1C] border border-[#F26657]/50 font-bold text-xs transition cursor-pointer"
                  title="Hapus file PDF ini dan reset ke data database"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus File PDF Ini</span>
                </button>
              )}
            </div>
          </div>

          {/* Quality Score Meter */}
          <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-4 min-w-[240px] flex-shrink-0">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[#64748B] font-semibold">Skor Kelayakan Format:</span>
              <span
                className={`font-black text-base ${
                  diagnostics.qualityScore >= 80
                    ? 'text-[#4A5D0E]'
                    : diagnostics.qualityScore >= 60
                    ? 'text-[#9A5B00]'
                    : 'text-[#B92B1C]'
                }`}
              >
                {diagnostics.qualityScore}%
              </span>
            </div>
            {/* Progress Bar */}
            <div className="w-full h-2 bg-[#E5E7EB] rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  diagnostics.qualityScore >= 80
                    ? 'bg-[#A2C02F]'
                    : diagnostics.qualityScore >= 60
                    ? 'bg-[#FCB040]'
                    : 'bg-[#F26657]'
                }`}
                style={{ width: `${Math.min(100, Math.max(5, diagnostics.qualityScore))}%` }}
              />
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#64748B]">
              <span>Format: <strong className="text-[#263238]">{diagnostics.detectedFormat}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Identifikasi Segmen Dokumen (Segment Matrix) */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <Table className="w-4 h-4 text-[#0E6B6E]" />
            <h4 className="text-sm font-bold text-[#263238]">
              Matriks Identifikasi Komponen Dokumen (5 Segmen)
            </h4>
          </div>
          <span className="text-xs font-semibold text-[#64748B]">
            {diagnostics.totalSectionsIdentified} dari {diagnostics.totalSectionsExpected} Segmen Terpetakan
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Segmen 1: Strike */}
          <div className="p-3 bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl space-y-2">
            <div className="text-xs font-bold text-[#263238]">1. Data Wildlife Strike</div>
            <div>{renderSectionBadge(diagnostics.identifiedSections.strikeData)}</div>
            <p className="text-[11px] text-[#64748B]">
              Jumlah bird strike bulanan dan strike rate penerbangan.
            </p>
          </div>

          {/* Segmen 2: Pelumpuhan */}
          <div className="p-3 bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl space-y-2">
            <div className="text-xs font-bold text-[#263238]">2. Data Pelumpuhan & Relokasi</div>
            <div>{renderSectionBadge(diagnostics.identifiedSections.pelumpuhanData)}</div>
            <p className="text-[11px] text-[#64748B]">
              Total ekor satwa liar dilumpuhkan/ditangkap per bulan.
            </p>
          </div>

          {/* Segmen 3: Patroli */}
          <div className="p-3 bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl space-y-2">
            <div className="text-xs font-bold text-[#263238]">3. Giat Patroli Sisi Udara</div>
            <div>{renderSectionBadge(diagnostics.identifiedSections.patroliData)}</div>
            <p className="text-[11px] text-[#64748B]">
              Frekuensi patroli runway harian dan tindakan mitigasi.
            </p>
          </div>

          {/* Segmen 4: Populasi */}
          <div className="p-3 bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl space-y-2">
            <div className="text-xs font-bold text-[#263238]">4. Fluktuasi Populasi Satwa</div>
            <div>{renderSectionBadge(diagnostics.identifiedSections.populasiData)}</div>
            <p className="text-[11px] text-[#64748B]">
              Spesies dominan (Kuntul, Blekok, Biawak, Ular) per musim.
            </p>
          </div>

          {/* Segmen 5: Pergerakan Pesawat */}
          <div className="p-3 bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl space-y-2">
            <div className="text-xs font-bold text-[#263238]">5. Pergerakan Pesawat (Movements)</div>
            <div>{renderSectionBadge(diagnostics.identifiedSections.aircraftMovements)}</div>
            <p className="text-[11px] text-[#64748B]">
              Data trafik pesawat CGK untuk pembagi strike rate.
            </p>
          </div>
        </div>
      </div>

      {/* Catatan Ketidaksesuaian Format (jika ada) */}
      {diagnostics.unparsedNotes && (
        <div className="bg-[#FFF4E5] border border-[#FCB040]/50 rounded-2xl p-4 flex items-start gap-3 text-[#9A5B00] text-xs">
          <AlertTriangle className="w-5 h-5 text-[#FCB040] flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold text-[#263238]">Ulasan Ketidaksesuaian Format Dokumen:</span>
            <p className="leading-relaxed text-[#263238]">{diagnostics.unparsedNotes}</p>
          </div>
        </div>
      )}

      {/* Log Pembacaan & Detail Kesalahan */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
          <div>
            <h4 className="text-sm font-bold text-[#263238] flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#0E6B6E]" />
              <span>Daftar Log Pembacaan Data &amp; Diagnostik Terperinci</span>
            </h4>
            <p className="text-xs text-[#64748B] mt-0.5">
              Menampilkan status identifikasi per kategori, penyebab kegagalan pemetaan teks, dan saran perbaikan berkas PDF.
            </p>
          </div>

          {/* Filter Chips */}
          <div className="flex items-center gap-1.5 bg-[#F5F7F9] border border-[#E5E7EB] p-1 rounded-xl text-xs">
            <button
              onClick={() => setActiveFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                activeFilter === 'all'
                  ? 'bg-[#E8F7F7] text-[#0E6B6E] font-bold shadow-xs'
                  : 'text-[#64748B] hover:text-[#263238]'
              }`}
            >
              Semua ({logs.length})
            </button>
            <button
              onClick={() => setActiveFilter('warning_error')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1 ${
                activeFilter === 'warning_error'
                  ? 'bg-[#FFF4E5] text-[#9A5B00] font-bold shadow-xs'
                  : 'text-[#64748B] hover:text-[#263238]'
              }`}
            >
              <AlertTriangle className="w-3 h-3 text-[#FCB040]" />
              Peringatan/Gagal ({warningAndErrorCount})
            </button>
            <button
              onClick={() => setActiveFilter('success')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1 ${
                activeFilter === 'success'
                  ? 'bg-[#F2F7E8] text-[#4A5D0E] font-bold shadow-xs'
                  : 'text-[#64748B] hover:text-[#263238]'
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-[#4A5D0E]" />
              Berhasil ({successCount})
            </button>
          </div>
        </div>

        {/* Logs List */}
        <div className="space-y-3">
          {filteredLogs.length === 0 ? (
            <div className="text-center py-6 text-[#64748B] text-xs">
              Tidak ada log dalam filter yang dipilih.
            </div>
          ) : (
            filteredLogs.map((log) => {
              const badge = getLogStatusBadge(log.status);
              return (
                <div
                  key={log.id}
                  className="border border-[#E5E7EB] rounded-xl p-4 bg-white hover:border-[#79CDD0] transition shadow-2xs space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {badge.icon}
                      <span className="font-bold text-xs text-[#263238]">{log.title}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${badge.bg}`}
                      >
                        {badge.label}
                      </span>
                      {typeof log.detectedConfidence === 'number' && (
                        <span className="text-[10px] text-[#64748B] font-semibold bg-[#F5F7F9] px-1.5 py-0.5 rounded border border-[#E5E7EB]">
                          Keyakinan AI: {log.detectedConfidence}%
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-[#64748B] leading-relaxed">{log.message}</p>

                  {/* Preview Teks yang Gagal Terbaca / Ambigu */}
                  {log.rawPreviewSnippet && (
                    <div className="mt-2 bg-[#F5F7F9] text-[#263238] border border-[#E5E7EB] rounded-xl p-3 font-mono text-[11px] leading-relaxed overflow-x-auto">
                      <div className="flex items-center justify-between text-[10px] text-[#64748B] pb-1.5 mb-1.5 border-b border-[#E5E7EB] font-sans">
                        <span className="flex items-center gap-1.5">
                          <Eye className="w-3 h-3 text-[#FCB040]" />
                          Cuplikan Teks PDF yang Terbaca / Format Ambigu:
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap">{log.rawPreviewSnippet}</pre>
                    </div>
                  )}

                  {/* Affected Months (if any) */}
                  {log.affectedMonths && log.affectedMonths.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] text-[#64748B] font-semibold">Bulan Terdampak:</span>
                      {log.affectedMonths.map((m) => (
                        <span
                          key={m}
                          className="text-[10px] font-bold bg-[#F5F7F9] text-[#263238] px-2 py-0.5 rounded border border-[#E5E7EB]"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Saran Solusi / Remedy Hint */}
                  {log.remedyHint && (
                    <div className="flex items-start gap-2 bg-[#E8F7F7] border border-[#79CDD0]/50 rounded-xl p-2.5 text-[#0E6B6E] text-xs">
                      <HelpCircle className="w-3.5 h-3.5 text-[#0E6B6E] flex-shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-[#263238]">Saran Perbaikan Format:</strong>{' '}
                        <span className="text-[#263238]">{log.remedyHint}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Raw Text Preview Snippet (Collapsible) */}
      {diagnostics.rawTextPreviewSnippet && (
        <div className="bg-white text-[#263238] border border-[#E5E7EB] rounded-2xl p-5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#0E6B6E]" />
              <h4 className="text-xs font-bold text-[#263238] uppercase tracking-wider">
                Cuplikan Teks Mentah yang Terbaca dari Berkas PDF
              </h4>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyRawText}
                className="flex items-center gap-1.5 text-[11px] font-semibold text-[#263238] hover:bg-[#E8F7F7] bg-[#F5F7F9] px-2.5 py-1 rounded-lg border border-[#E5E7EB] transition cursor-pointer"
              >
                {copiedRawText ? (
                  <>
                    <Check className="w-3 h-3 text-[#4A5D0E]" />
                    <span>Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-[#0E6B6E]" />
                    <span>Salin Cuplikan</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsRawTextExpanded(!isRawTextExpanded)}
                className="text-[#64748B] hover:text-[#263238] p-1 rounded transition cursor-pointer"
              >
                {isRawTextExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {isRawTextExpanded && (
            <div className="bg-[#F5F7F9] rounded-xl p-4 font-mono text-xs text-[#263238] leading-relaxed overflow-x-auto border border-[#E5E7EB]">
              <pre className="whitespace-pre-wrap">{diagnostics.rawTextPreviewSnippet}</pre>
            </div>
          )}
        </div>
      )}

      {/* Panduan Format PDF yang Direkomendasikan */}
      {diagnostics.recommendedPdfFormat && (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-[#263238] flex items-center gap-2">
                <Table className="w-4 h-4 text-[#4A5D0E]" />
                <span>Panduan Format Tabel PDF Rekomendasi (Agar Terbaca Sempurna)</span>
              </h4>
              <p className="text-xs text-[#64748B] mt-0.5">
                Gunakan acuan struktur kolom berikut sebelum mencetak atau mengonversi dokumen Excel/Word ke PDF.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyTemplate}
              className="flex items-center gap-1.5 text-xs font-semibold text-[#263238] bg-[#F5F7F9] hover:bg-[#E8F7F7] px-3 py-1.5 rounded-xl border border-[#E5E7EB] transition cursor-pointer"
            >
              {copiedTemplate ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#4A5D0E]" />
                  <span>Format Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#0E6B6E]" />
                  <span>Salin Contoh Tabel</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            {/* Kolom yang Diharapkan */}
            <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-4 space-y-2">
              <span className="text-xs font-bold text-[#263238] uppercase tracking-wider block">
                Header Kolom yang Didukung Otomatis:
              </span>
              <ul className="space-y-1.5 text-xs text-[#263238]">
                {diagnostics.recommendedPdfFormat.idealColumns.map((col, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#4A5D0E] flex-shrink-0" />
                    <span>{col}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Tips Persiapan Dokumen */}
            <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-4 space-y-2">
              <span className="text-xs font-bold text-[#263238] uppercase tracking-wider block">
                Tips Persiapan Berkas PDF:
              </span>
              <ul className="space-y-1.5 text-xs text-[#263238]">
                {diagnostics.recommendedPdfFormat.tips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#E8F7F7] text-[#0E6B6E] text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Contoh Baris Data */}
          <div className="bg-[#F5F7F9] text-[#263238] border border-[#E5E7EB] rounded-xl p-3 font-mono text-[11px] overflow-x-auto">
            <div className="text-[10px] text-[#64748B] uppercase font-sans font-bold mb-1">
              Contoh Baris Rekapitulasi:
            </div>
            {diagnostics.recommendedPdfFormat.exampleRows.map((row, idx) => (
              <div key={idx} className="py-0.5 text-[#0E6B6E] font-medium">
                {row}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

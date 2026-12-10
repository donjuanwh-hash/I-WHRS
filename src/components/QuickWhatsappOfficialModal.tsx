import React, { useMemo, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Copy,
  FileText,
  MessageSquare,
  Sparkles,
  X,
} from 'lucide-react';
import { MasterBurungBab2Item } from '../data/masterBurungBab2';
import { OfficialReportType } from '../types/officialReports';
import {
  ParsedWhatsAppReportResult,
  copyTextToClipboard,
  getOfficialReportWhatsAppTemplate,
  parseWhatsAppToOfficialReportPatch,
} from '../utils/officialReportWhatsApp';

interface QuickWhatsappOfficialModalProps {
  isOpen: boolean;
  onClose: () => void;
  masterSpecies: MasterBurungBab2Item[];
  defaultPleton: string;
  onCreateFromWhatsApp: (parsed: ParsedWhatsAppReportResult) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const QuickWhatsappOfficialModal: React.FC<QuickWhatsappOfficialModalProps> = ({
  isOpen,
  onClose,
  masterSpecies,
  defaultPleton,
  onCreateFromWhatsApp,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'paste' | 'template'>('paste');
  const [targetType, setTargetType] = useState<'AUTO' | OfficialReportType>('AUTO');
  const [templateType, setTemplateType] = useState<OfficialReportType>('WOR');
  const [waText, setWaText] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [copiedTpl, setCopiedTpl] = useState<boolean>(false);

  const parsed = useMemo(() => {
    if (!waText.trim()) return null;
    return parseWhatsAppToOfficialReportPatch(
      waText,
      targetType,
      masterSpecies,
      defaultPleton
    );
  }, [waText, targetType, masterSpecies, defaultPleton]);

  const templateText = useMemo(
    () => getOfficialReportWhatsAppTemplate(templateType),
    [templateType]
  );

  if (!isOpen) return null;

  const handleCopyTemplate = async () => {
    const ok = await copyTextToClipboard(templateText);
    if (ok) {
      setCopiedTpl(true);
      onNotify(`Template WhatsApp ${templateType} disalin ke clipboard.`);
      setTimeout(() => setCopiedTpl(false), 2200);
    } else {
      onNotify('Gagal menyalin otomatis. Silakan blok dan salin teks template secara manual.');
    }
  };

  const handleUseTemplateToPaste = () => {
    setWaText(templateText);
    setTargetType(templateType);
    setActiveTab('paste');
  };

  const handleCreate = async () => {
    if (!parsed) {
      onNotify('Tempel teks laporan dari WhatsApp terlebih dahulu.');
      return;
    }
    setIsSubmitting(true);
    try {
      await onCreateFromWhatsApp(parsed);
      setWaText('');
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/45 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-[#E5E7EB] dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#E8F7F7] dark:bg-slate-800 border-b border-[#79CDD0] dark:border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#15803D] text-white flex items-center justify-center shadow-xs shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#263238] dark:text-white">
                Fitur Cepat WOR · WSR · WHR via Salin WhatsApp
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-300">
                Tempel pesan WhatsApp untuk isi otomatis formulir resmi atau salin template WA.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#263238] hover:bg-white/70 transition cursor-pointer"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="px-5 pt-3 flex items-center gap-2 border-b border-[#E5E7EB] dark:border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('paste')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'paste'
                ? 'bg-[#0E6B6E] text-white'
                : 'bg-[#F5F7F9] dark:bg-slate-800 text-[#64748B] hover:text-[#263238]'
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>Tempel Teks WhatsApp → Buat Dokumen</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('template')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'template'
                ? 'bg-[#15803D] text-white'
                : 'bg-[#F5F7F9] dark:bg-slate-800 text-[#64748B] hover:text-[#263238]'
            }`}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Salin Template Kosong ke WA</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {activeTab === 'paste' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-[#475569] dark:text-slate-300">
                    Jenis Dokumen:
                  </span>
                  {(['AUTO', 'WOR', 'WSR', 'WHR'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTargetType(t)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                        targetType === t
                          ? 'bg-[#263238] text-white border-[#263238]'
                          : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#CBD5E1] dark:border-slate-700'
                      }`}
                    >
                      {t === 'AUTO' ? 'Deteksi Otomatis' : t}
                    </button>
                  ))}
                </div>
                {waText && (
                  <button
                    type="button"
                    onClick={() => setWaText('')}
                    className="text-[11px] text-[#B91C1C] hover:underline font-semibold cursor-pointer"
                  >
                    Bersihkan teks
                  </button>
                )}
              </div>

              <textarea
                value={waText}
                onChange={(e) => setWaText(e.target.value)}
                rows={8}
                placeholder="Tempel teks laporan WOR, WSR, atau WHR yang disalin dari grup WhatsApp di sini..."
                className="w-full rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 p-3 text-xs font-mono text-[#0F172A] dark:text-white focus:outline-none focus:border-[#0E6B6E]"
              />

              {parsed && (
                <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/60 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0E6B6E] dark:text-[#79CDD0] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        Pratinjau Ekstraksi: {parsed.reportType} ({parsed.matchedFieldsCount} bagian terbaca)
                      </span>
                    </span>
                    <span className="text-[10px] text-[#64748B]">
                      Field kosong tetap "Belum diisi"
                    </span>
                  </div>
                  {parsed.extractedSummary.length > 0 ? (
                    <ul className="space-y-1 text-[11px] text-[#334155] dark:text-slate-200 list-disc list-inside">
                      {parsed.extractedSummary.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[11px] text-[#64748B] italic">
                      Belum ada key-value terstruktur yang terbaca; dokumen {parsed.reportType} tetap dapat dibuat dan dilengkapi di formulir.
                    </p>
                  )}
                  {parsed.unmatchedSpeciesWarnings.length > 0 && (
                    <p className="text-[11px] text-[#B45309] font-semibold">
                      Catatan BAB 2: Spesies di luar Master BAB 2 ({parsed.unmatchedSpeciesWarnings.join(', ')}) akan ditandai untuk review Admin.
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#CBD5E1] text-[#475569] hover:bg-[#F5F7F9] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!parsed || isSubmitting}
                  onClick={handleCreate}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-[#0E6B6E] hover:bg-[#0B5557] text-white flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>
                    {isSubmitting
                      ? 'Membuat Dokumen...'
                      : `Buat ${parsed?.reportType || 'Dokumen'} & Buka di Formulir`}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#475569] dark:text-slate-300">
                  Pilih Format Template:
                </span>
                {(['WOR', 'WSR', 'WHR'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTemplateType(t)}
                    className={`px-3 py-1 rounded-md text-xs font-bold border transition cursor-pointer ${
                      templateType === t
                        ? 'bg-[#15803D] text-white border-[#15803D]'
                        : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#CBD5E1] dark:border-slate-700'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <pre className="w-full rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 p-3 text-[11px] font-mono text-[#0F172A] dark:text-slate-100 whitespace-pre-wrap overflow-x-auto max-h-72">
                {templateText}
              </pre>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleUseTemplateToPaste}
                  className="px-3 py-2 rounded-lg text-xs font-semibold border border-[#CBD5E1] text-[#263238] dark:text-slate-200 hover:bg-[#F5F7F9] cursor-pointer"
                >
                  Isi Langsung di Modal
                </button>
                <button
                  type="button"
                  onClick={handleCopyTemplate}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white flex items-center gap-1.5 transition cursor-pointer"
                >
                  {copiedTpl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {copiedTpl ? 'Template Tersalin!' : `Salin Template ${templateType} ke WhatsApp`}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

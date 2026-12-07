import React, { useState } from 'react';
import {
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Clock,
  MapPin,
  Feather,
  TrendingUp,
  CheckCircle2,
  RefreshCw,
  Loader2,
  Filter,
  FileSpreadsheet,
  Printer,
  ChevronRight,
  Sliders,
  Send,
  ExternalLink,
  Info,
  Calendar,
  Layers,
  Activity,
  AlertOctagon,
} from 'lucide-react';
import {
  AppState,
  AutomatedMitigationAction,
  HistoricalTrendAiAnalysis,
  TrendAnalysisResult,
} from '../types';
import { analyzeHistoricalTrendsWithGemini } from '../utils/trendAnalysisEngine';
import { saveTrendAnalysisPermanently } from '../utils/trendStorage';
import { recordAuditAction } from '../utils/auditLogger';

interface AiHistoricalTrendMitigationPanelProps {
  appState: AppState;
  selectedYear: number;
  trendData: TrendAnalysisResult;
  onUpdateTrendData: (updated: TrendAnalysisResult) => void;
  onApplyMitigationToPlan?: (action: AutomatedMitigationAction) => void;
}

export const AiHistoricalTrendMitigationPanel: React.FC<AiHistoricalTrendMitigationPanelProps> = ({
  appState,
  selectedYear,
  trendData,
  onUpdateTrendData,
  onApplyMitigationToPlan,
}) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [customFocusPrompt, setCustomFocusPrompt] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const currentAnalysis: HistoricalTrendAiAnalysis | undefined =
    trendData.historicalAiAnalysis || trendData.aiInsights?.historicalAiAnalysis;

  const handleRunAiAnalysis = async (customPrompt?: string) => {
    setIsAnalyzing(true);
    setStatusMessage(null);
    try {
      const promptToUse = customPrompt !== undefined ? customPrompt : customFocusPrompt;
      const result = await analyzeHistoricalTrendsWithGemini(
        appState,
        selectedYear,
        promptToUse
      );

      const updatedTrend: TrendAnalysisResult = {
        ...trendData,
        historicalAiAnalysis: result,
        aiInsights: {
          ...trendData.aiInsights,
          executiveSummary: result.executiveSummary,
          keyFindings: result.incidentPatterns.temporalHotspots.concat(
            result.incidentPatterns.spatialHotspots
          ),
          criticalAnomalies: result.incidentPatterns.speciesBehaviorTriggers,
          seasonalCorrelation: result.incidentPatterns.weatherClimateCorrelation,
          q4Recommendations: result.automatedMitigations.map((m) => m.title),
          historicalAiAnalysis: result,
        },
      };

      onUpdateTrendData(updatedTrend);
      await saveTrendAnalysisPermanently(selectedYear, updatedTrend);

      // Record audit log for security tracking
      recordAuditAction({
        action: 'EDIT',
        module: 'Tren Analisis AI Gemini',
        recordId: `trend-gemini-${selectedYear}-${Date.now()}`,
        recordSummary: `Analisis tren historis & ${result.automatedMitigations.length} mitigasi otomatis Gemini untuk tahun ${selectedYear}`,
      });

      setStatusMessage(
        `Analisis tren dan ${result.automatedMitigations.length} rekomendasi mitigasi berhasil dibuat menggunakan ${result.modelUsed}.`
      );
    } catch (err: any) {
      console.error('Error running AI trend analysis:', err);
      setStatusMessage('Terjadi kendala saat menghubungi mesin analisis AI. Silakan coba kembali.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleToggleMitigationStatus = async (mitigationId: string) => {
    if (!currentAnalysis) return;

    const updatedMitigations = currentAnalysis.automatedMitigations.map((m) => {
      if (m.id === mitigationId) {
        const nextStatus: 'pending' | 'in_progress' | 'applied' =
          m.status === 'pending'
            ? 'in_progress'
            : m.status === 'in_progress'
            ? 'applied'
            : 'pending';
        return { ...m, status: nextStatus };
      }
      return m;
    });

    const updatedAnalysis: HistoricalTrendAiAnalysis = {
      ...currentAnalysis,
      automatedMitigations: updatedMitigations,
    };

    const updatedTrend: TrendAnalysisResult = {
      ...trendData,
      historicalAiAnalysis: updatedAnalysis,
      aiInsights: {
        ...trendData.aiInsights,
        historicalAiAnalysis: updatedAnalysis,
      },
    };

    onUpdateTrendData(updatedTrend);
    await saveTrendAnalysisPermanently(selectedYear, updatedTrend);

    const changedItem = updatedMitigations.find((m) => m.id === mitigationId);
    if (changedItem) {
      recordAuditAction({
        action: 'EDIT',
        module: 'Rekomendasi Mitigasi AI',
        recordId: changedItem.id,
        recordSummary: `Status mitigasi "${changedItem.title}" diubah menjadi: ${changedItem.status?.toUpperCase()}`,
      });
      if (onApplyMitigationToPlan && changedItem.status === 'applied') {
        onApplyMitigationToPlan(changedItem);
      }
    }
  };

  // Filtered mitigations
  const filteredMitigations = (currentAnalysis?.automatedMitigations || []).filter((m) => {
    const matchCat = filterCategory === 'all' || m.category === filterCategory;
    const matchPri = filterPriority === 'all' || m.priority === filterPriority;
    return matchCat && matchPri;
  });

  const getCategoryLabel = (cat: string) => {
    switch (cat) {
      case 'operasional_segera':
        return 'Tindakan Taktis Segera';
      case 'pengelolaan_habitat':
        return 'Pengelolaan Habitat & Rumput';
      case 'koordinasi_atc_maskapai':
        return 'Koordinasi ATC & Maskapai';
      case 'penugasan_personel':
        return 'Penugasan Personel & Pleton';
      default:
        return cat;
    }
  };

  return (
    <div className="space-y-6" id="ai-historical-mitigation-panel">
      {/* Top AI Control Card */}
      <div className="bg-white border border-[#E5E7EB] border-t-4 border-t-[#79CDD0] text-[#263238] rounded-2xl p-6 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] relative overflow-hidden">
        <div className="relative z-10 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/50 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#FCB040]" />
                  <span>Google Gemini 3.8 Flash</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/50">
                  ICAO Doc 9137 Safety Optimization
                </span>
              </div>
              <h3 className="text-xl font-bold text-[#263238] tracking-tight flex items-center gap-2">
                Analisis Tren Laporan Wildlife Hazard &amp; Mitigasi Otomatis
              </h3>
              <p className="text-[#64748B] text-xs mt-1 max-w-3xl leading-relaxed">
                Mesin AI mengevaluasi seluruh data historis sistem (bird strike, occurrence, pelumpuhan, patroli harian, dan populasi), mendeteksi pola kejadian temporal &amp; spasial, serta menyusun rencana aksi mitigasi berstandar ICAO Doc 9137 Part 3.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                id="btn-run-gemini-trend-analysis"
                onClick={() => handleRunAiAnalysis()}
                disabled={isAnalyzing}
                className="flex items-center justify-center gap-2 bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] px-4 py-2.5 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#0E6B6E]" />
                    <span>Menganalisis Tren...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#0E6B6E]" />
                    <span>{currentAnalysis ? 'Analisis Ulang Tren' : 'Mulai Analisis AI'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Quick Custom Focus Input */}
          <div className="pt-3 border-t border-[#E5E7EB] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex-1 relative">
              <input
                id="input-ai-trend-focus"
                type="text"
                value={customFocusPrompt}
                onChange={(e) => setCustomFocusPrompt(e.target.value)}
                placeholder="Fokus instruksi khusus (opsional, contoh: 'Prioritaskan mitigasi burung kuntul di Runway 07L' atau 'Fokus musim hujan')..."
                className="w-full bg-[#F5F7F9] border border-[#E5E7EB] text-[#263238] text-xs rounded-xl px-3.5 py-2 placeholder:text-[#64748B] focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isAnalyzing) {
                    handleRunAiAnalysis();
                  }
                }}
              />
            </div>
            <button
              onClick={() => handleRunAiAnalysis()}
              disabled={isAnalyzing}
              className="flex items-center justify-center gap-1.5 bg-[#E8F7F7] hover:bg-[#d5f0f1] text-[#0E6B6E] border border-[#79CDD0] px-3 py-2 rounded-xl text-xs font-bold transition disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#0E6B6E]" />
              <span>Kirim Prompt</span>
            </button>
          </div>

          {/* Status Message */}
          {statusMessage && (
            <div className="p-3 bg-[#FFF4E5] border border-[#FCB040]/50 rounded-xl text-xs text-[#9A5B00] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-[#FCB040] flex-shrink-0" />
                <span>{statusMessage}</span>
              </div>
              <button
                onClick={() => setStatusMessage(null)}
                className="text-[#9A5B00] hover:text-[#263238] text-xs px-2 cursor-pointer"
              >
                ×
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Safety Risk Index & Model Badge */}
      {currentAnalysis ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Risk Card 1 */}
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <span className="font-semibold uppercase tracking-wider">Tingkat Risiko Aerodrome</span>
                <ShieldAlert className="w-4 h-4 text-[#FCB040]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span
                  className={`text-2xl font-black ${
                    currentAnalysis.safetyRiskIndex.overallRiskRating === 'High' ||
                    currentAnalysis.safetyRiskIndex.overallRiskRating === 'Extreme'
                      ? 'text-[#B92B1C]'
                      : currentAnalysis.safetyRiskIndex.overallRiskRating === 'Medium'
                      ? 'text-[#9A5B00]'
                      : 'text-[#4A5D0E]'
                  }`}
                >
                  {currentAnalysis.safetyRiskIndex.overallRiskRating.toUpperCase()} RISK
                </span>
              </div>
              <div className="mt-2 text-xs text-[#64748B]">
                <span>Model AI: </span>
                <span className="font-bold text-[#263238]">{currentAnalysis.modelUsed}</span>
              </div>
            </div>

            {/* Risk Card 2 */}
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <span className="font-semibold uppercase tracking-wider">Proyeksi Strike Rate</span>
                <TrendingUp className="w-4 h-4 text-[#0E6B6E]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-black text-[#263238]">
                  {currentAnalysis.safetyRiskIndex.projectedStrikeRate.toFixed(3)}
                </span>
                <span className="text-xs font-semibold text-[#64748B]">/ 10k movements</span>
              </div>
              <div className="mt-2">
                <span
                  className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                    currentAnalysis.safetyRiskIndex.icaoComplianceStatus === 'COMPLIANT & SAFE'
                      ? 'bg-[#F2F7E8] text-[#4A5D0E]'
                      : 'bg-[#FFF0EE] text-[#B92B1C]'
                  }`}
                >
                  ICAO: {currentAnalysis.safetyRiskIndex.icaoComplianceStatus}
                </span>
              </div>
            </div>

            {/* Risk Card 3 */}
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <span className="font-semibold uppercase tracking-wider">Vektor Ancaman Utama</span>
                <AlertTriangle className="w-4 h-4 text-[#F26657]" />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {currentAnalysis.safetyRiskIndex.primaryThreatVectors.map((v, i) => (
                  <span
                    key={i}
                    className="text-[11px] bg-[#F5F7F9] text-[#263238] px-2 py-0.5 rounded-md font-medium border border-[#E5E7EB]"
                  >
                    {v}
                  </span>
                ))}
              </div>
              <div className="mt-2 text-[11px] text-[#64748B]">
                Dievaluasi dari {currentAnalysis.totalRecordsEvaluated} catatan historis
              </div>
            </div>
          </div>

          {/* Executive Narrative */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-3">
            <h4 className="text-sm font-bold text-[#263238] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FCB040]" />
              <span>Ringkasan Eksekutif Analisis Tren Historis ({currentAnalysis.periodAnalyzed})</span>
            </h4>
            <p className="text-xs text-[#263238] leading-relaxed bg-[#FFF4E5]/60 p-4 rounded-xl border border-[#FCB040]/40">
              {currentAnalysis.executiveSummary}
            </p>
          </div>

          {/* Incident Patterns Matrix */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#263238] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#F26657]" />
                <span>Matriks Pola Kejadian Teridentifikasi (Historical Incident Patterns)</span>
              </h4>
              <span className="text-xs text-[#64748B]">4 Dimensi Pola Perilaku</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Temporal Patterns */}
              <div className="bg-[#F9FBFC] p-4 rounded-xl border border-[#E5E7EB] space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#263238]">
                  <Clock className="w-3.5 h-3.5 text-[#0E6B6E]" />
                  <span>1. Pola Waktu &amp; Jam Kritis (Temporal Hotspots)</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#263238]">
                  {currentAnalysis.incidentPatterns.temporalHotspots.map((t, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="text-[#0E6B6E] font-bold">•</span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Spatial Patterns */}
              <div className="bg-[#F9FBFC] p-4 rounded-xl border border-[#E5E7EB] space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#263238]">
                  <MapPin className="w-3.5 h-3.5 text-[#F26657]" />
                  <span>2. Hotspot Lokasi &amp; Runway (Spatial Hotspots)</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#263238]">
                  {currentAnalysis.incidentPatterns.spatialHotspots.map((s, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="text-[#F26657] font-bold">•</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Species Behavior Triggers */}
              <div className="bg-[#F9FBFC] p-4 rounded-xl border border-[#E5E7EB] space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#263238]">
                  <Feather className="w-3.5 h-3.5 text-[#4A5D0E]" />
                  <span>3. Analisis Pemicu Perilaku Spesies (Species Dynamics)</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#263238]">
                  {currentAnalysis.incidentPatterns.speciesBehaviorTriggers.map((sp, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="text-[#4A5D0E] font-bold">•</span>
                      <span>{sp}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Weather Climate Correlation */}
              <div className="bg-[#F9FBFC] p-4 rounded-xl border border-[#E5E7EB] space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#263238]">
                  <TrendingUp className="w-3.5 h-3.5 text-[#FCB040]" />
                  <span>4. Korelasi Siklus Iklim &amp; Cuaca (Climate Impacts)</span>
                </div>
                <p className="text-xs text-[#263238] leading-relaxed">
                  {currentAnalysis.incidentPatterns.weatherClimateCorrelation}
                </p>
              </div>
            </div>
          </div>

          {/* Automated Mitigation Recommendations Section */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#E5E7EB] rounded-2xl p-4 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
              <div>
                <h4 className="text-sm font-bold text-[#263238] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#4A5D0E]" />
                  <span>Rekomendasi Mitigasi Otomatis Berdasarkan Pola Kejadian ({filteredMitigations.length})</span>
                </h4>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Prosedur mitigasi taktis, pengelolaan habitat, dan koordinasi ICAO yang disusun otomatis oleh AI.
                </p>
              </div>

              {/* Filter Controls */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1 bg-[#F5F7F9] px-2.5 py-1.5 rounded-xl border border-[#E5E7EB]">
                  <Filter className="w-3 h-3 text-[#64748B]" />
                  <span className="text-[#64748B]">Kategori:</span>
                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="bg-transparent font-semibold text-[#263238] focus:outline-none"
                  >
                    <option value="all">Semua Kategori</option>
                    <option value="operasional_segera">Tindakan Taktis Segera</option>
                    <option value="pengelolaan_habitat">Pengelolaan Habitat</option>
                    <option value="koordinasi_atc_maskapai">Koordinasi ATC / Maskapai</option>
                    <option value="penugasan_personel">Penugasan Personel</option>
                  </select>
                </div>

                <div className="flex items-center gap-1 bg-[#F5F7F9] px-2.5 py-1.5 rounded-xl border border-[#E5E7EB]">
                  <span className="text-[#64748B]">Prioritas:</span>
                  <select
                    value={filterPriority}
                    onChange={(e) => setFilterPriority(e.target.value)}
                    className="bg-transparent font-semibold text-[#263238] focus:outline-none"
                  >
                    <option value="all">Semua</option>
                    <option value="Urgent">Urgent</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Mitigation Cards List */}
            <div className="grid grid-cols-1 gap-4">
              {filteredMitigations.map((action, idx) => {
                const isApplied = action.status === 'applied';
                const isInProgress = action.status === 'in_progress';

                return (
                  <div
                    key={action.id || idx}
                    className={`border rounded-2xl p-5 transition shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)] ${
                      isApplied
                        ? 'bg-[#F2F7E8]/60 border-[#A2C02F]'
                        : isInProgress
                        ? 'bg-[#FFF4E5]/60 border-[#FCB040]'
                        : 'bg-white border-[#E5E7EB] hover:border-[#79CDD0]'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {/* Priority Badge */}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              action.priority === 'Urgent'
                                ? 'bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/40'
                                : action.priority === 'High'
                                ? 'bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/40'
                                : 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/50'
                            }`}
                          >
                            Prioritas: {action.priority}
                          </span>

                          {/* Category Badge */}
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F5F7F9] text-[#263238] border border-[#E5E7EB]">
                            {getCategoryLabel(action.category)}
                          </span>

                          {/* Target Zone & Species */}
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F9FBFC] text-[#64748B] border border-[#E5E7EB] flex items-center gap-1">
                            <MapPin className="w-2.5 h-2.5 text-[#0E6B6E]" />
                            {action.targetZone}
                          </span>

                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F9FBFC] text-[#64748B] border border-[#E5E7EB] flex items-center gap-1">
                            <Feather className="w-2.5 h-2.5 text-[#4A5D0E]" />
                            {action.targetSpecies}
                          </span>
                        </div>

                        <h5 className="text-sm font-bold text-[#263238] leading-snug">
                          {action.title}
                        </h5>

                        <div className="bg-[#F9FBFC] p-3 rounded-xl border border-[#E5E7EB] text-xs space-y-1.5">
                          <p className="text-[#64748B]">
                            <strong className="text-[#263238]">Pola Kejadian Terdeteksi:</strong>{' '}
                            {action.problemObserved}
                          </p>
                          <p className="text-[#263238] font-medium leading-relaxed">
                            <strong className="text-[#9A5B00]">Rencana Aksi Mitigasi (ICAO Doc 9137):</strong>{' '}
                            {action.recommendedAction}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#64748B] pt-1">
                          <div className="flex items-center gap-1">
                            <TrendingUp className="w-3.5 h-3.5 text-[#4A5D0E]" />
                            <span>
                              Estimasi Dampak: <strong className="text-[#263238]">{action.estimatedImpact}</strong>
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-[#0E6B6E]" />
                            <span>
                              Jangka Waktu: <strong className="text-[#263238]">{action.timeframe}</strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Action Button & Status Toggle */}
                      <div className="flex flex-col items-end gap-2 flex-shrink-0">
                        <button
                          onClick={() => handleToggleMitigationStatus(action.id)}
                          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer ${
                            isApplied
                              ? 'bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238]'
                              : isInProgress
                              ? 'bg-[#FCB040] hover:bg-[#efa22f] text-[#263238]'
                              : 'bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238]'
                          }`}
                        >
                          {isApplied ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Sudah Diterapkan</span>
                            </>
                          ) : isInProgress ? (
                            <>
                              <Clock className="w-3.5 h-3.5" />
                              <span>Sedang Berjalan</span>
                            </>
                          ) : (
                            <>
                              <ShieldAlert className="w-3.5 h-3.5 text-[#0E6B6E]" />
                              <span>Terapkan Mitigasi</span>
                            </>
                          )}
                        </button>

                        <span className="text-[10px] text-[#64748B]">
                          {isApplied
                            ? 'Tercatat dalam rencana aktif'
                            : isInProgress
                            ? 'Klik untuk selesaikan'
                            : 'Klik untuk mulai eksekusi'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        /* Empty State */
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-12 text-center space-y-4 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
          <div className="w-14 h-14 rounded-2xl bg-[#E8F7F7] text-[#0E6B6E] mx-auto flex items-center justify-center font-bold">
            <Sparkles className="w-7 h-7 text-[#0E6B6E]" />
          </div>
          <div className="max-w-md mx-auto">
            <h4 className="text-base font-bold text-[#263238]">
              Belum Ada Analisis Tren Historis &amp; Mitigasi
            </h4>
            <p className="text-xs text-[#64748B] mt-1">
              Klik tombol di bawah untuk meminta Google Gemini 3.8 Flash mengevaluasi riwayat insiden bird strike, occurrence, pelumpuhan satwa, dan sensus populasi.
            </p>
          </div>
          <button
            onClick={() => handleRunAiAnalysis()}
            disabled={isAnalyzing}
            className="inline-flex items-center gap-2 bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] px-5 py-2.5 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#0E6B6E]" />
                <span>Memproses Data Historis...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#0E6B6E]" />
                <span>Jalankan Analisis Tren Gemini Sekarang</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};

export default AiHistoricalTrendMitigationPanel;

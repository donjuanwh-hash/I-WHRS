import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileUp,
  History,
  Layers,
  Lock,
  Plus,
  Save,
  Settings2,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  KKOP_RUNWAYS,
  KkopHatchPattern,
  KkopHeightDatum,
  KkopHeightUnit,
  KkopRunwayCode,
  KkopSurface,
  KkopSurfaceTypeConfig,
  KkopVersionRecord,
} from '../types';
import {
  GeoJsonValidationResult,
  ParsedKkopFeatureCandidate,
  geoJsonGeometryToLeafletLatLngs,
  validateKkopGeoJson,
} from '../utils/kkopGeo';
import {
  publishKkopGeoJsonVersion,
  saveKkopSurfaceTypeConfigs,
  toggleKkopSurfaceActive,
} from '../firebase/kkopService';

interface KkopAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  adminActor: string;
  isFirebaseAdminAuthed: boolean;
  surfaces: KkopSurface[];
  configs: KkopSurfaceTypeConfig[];
  versions: KkopVersionRecord[];
  onLocalStateUpdated: (next: {
    surfaces?: KkopSurface[];
    configs?: KkopSurfaceTypeConfig[];
    versions?: KkopVersionRecord[];
  }) => void;
  onNotify?: (message: string) => void;
}

interface EditableCandidate extends ParsedKkopFeatureCandidate {
  id: string;
  batasNilaiStr: string;
  batasSatuan: KkopHeightUnit;
  batasDatum: KkopHeightDatum;
  aktif: boolean;
}

const HATCH_OPTIONS: Array<{ value: KkopHatchPattern; label: string }> = [
  { value: 'diagonal-right', label: 'Arsir Miring Kanan (///)' },
  { value: 'diagonal-left', label: 'Arsir Miring Kiri (\\\\\\)' },
  { value: 'crosshatch', label: 'Arsir Silang (XXX)' },
  { value: 'horizontal', label: 'Garis Horisontal (===)' },
  { value: 'vertical', label: 'Garis Vertikal (|||)' },
  { value: 'dots', label: 'Pola Titik (...)' },
];

export const KkopAdminModal: React.FC<KkopAdminModalProps> = ({
  isOpen,
  onClose,
  isAdmin,
  adminActor,
  isFirebaseAdminAuthed,
  surfaces,
  configs,
  versions,
  onLocalStateUpdated,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'configs' | 'versions'>('upload');

  // Upload & Preview State
  const [rawGeoJsonText, setRawGeoJsonText] = useState<string>('');
  const [validationResult, setValidationResult] = useState<GeoJsonValidationResult | null>(null);
  const [candidates, setCandidates] = useState<EditableCandidate[]>([]);
  const [docNumber, setDocNumber] = useState<string>('');
  const [docDate, setDocDate] = useState<string>('');
  const [docTitle, setDocTitle] = useState<string>('');
  const [newVersionStr, setNewVersionStr] = useState<string>('');
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [versionNotes, setVersionNotes] = useState<string>('');
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  // Config Editor State
  const [editableConfigs, setEditableConfigs] = useState<KkopSurfaceTypeConfig[]>(configs);
  const [savingConfigs, setSavingConfigs] = useState<boolean>(false);

  // Preview Leaflet Map Refs
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewMapRef = useRef<L.Map | null>(null);
  const previewLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    setEditableConfigs(configs);
  }, [configs]);

  const currentVersion = useMemo(() => {
    const active = surfaces.find((s) => s.aktif && s.versi);
    return active?.versi || versions[0]?.versi_baru || null;
  }, [surfaces, versions]);

  // Initialize & update Leaflet Preview Map when candidates change
  useEffect(() => {
    if (!isOpen || activeTab !== 'upload' || candidates.length === 0) {
      if (previewMapRef.current) {
        previewMapRef.current.remove();
        previewMapRef.current = null;
        previewLayerRef.current = null;
      }
      return;
    }

    const container = previewContainerRef.current;
    if (!container) return;

    if (!previewMapRef.current) {
      const map = L.map(container, {
        center: [-6.1256, 106.6559],
        zoom: 12,
        zoomControl: true,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: 'Pratinjau KKOP CGK (WGS84)',
        maxZoom: 18,
      }).addTo(map);
      previewLayerRef.current = L.layerGroup().addTo(map);
      previewMapRef.current = map;
    }

    const layerGroup = previewLayerRef.current;
    if (!layerGroup) return;
    layerGroup.clearLayers();

    const bounds = L.latLngBounds([]);
    candidates.forEach((cand) => {
      const cfg = editableConfigs.find((c) => c.nama === cand.jenis_kawasan);
      const color = cfg?.warna || '#1E6FD9';
      const latLngs = geoJsonGeometryToLeafletLatLngs(cand.geometry);
      const poly = L.polygon(latLngs as any, {
        color,
        weight: 2,
        fillColor: color,
        fillOpacity: 0.25,
      });
      poly.bindPopup(
        `<div style="font-size:14px;"><strong>${cand.jenis_kawasan || 'Belum dipilih'}</strong><br/>Runway: ${
          cand.runway_terkait.join(', ') || '-'
        }<br/>Batas: ${cand.batasNilaiStr || '?'} ${cand.batasSatuan} ${cand.batasDatum}</div>`
      );
      poly.addTo(layerGroup);
      bounds.extend(poly.getBounds());
    });

    if (bounds.isValid()) {
      previewMapRef.current.fitBounds(bounds, { padding: [20, 20] });
    }
    setTimeout(() => {
      previewMapRef.current?.invalidateSize();
    }, 100);
  }, [isOpen, activeTab, candidates, editableConfigs]);

  // Cleanup preview map on close
  useEffect(() => {
    if (!isOpen && previewMapRef.current) {
      previewMapRef.current.remove();
      previewMapRef.current = null;
      previewLayerRef.current = null;
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleValidateInput = (textToValidate: string) => {
    setPublishError(null);
    const res = validateKkopGeoJson(textToValidate);
    setValidationResult(res);

    if (res.valid) {
      const mapped: EditableCandidate[] = res.features.map((f, idx) => ({
        ...f,
        id: f.suggestedId || `kkop-surf-${Date.now().toString(36)}-${idx + 1}`,
        batasNilaiStr: f.batas_ketinggian ? String(f.batas_ketinggian.nilai) : '',
        batasSatuan: f.batas_ketinggian?.satuan || 'm',
        batasDatum: f.batas_ketinggian?.datum_acuan || 'MSL',
        aktif: true,
      }));
      setCandidates(mapped);

      const firstWithSource = res.features.find((f) => f.sumber_nomor || f.sumber_tanggal);
      if (firstWithSource) {
        if (!docNumber && firstWithSource.sumber_nomor) setDocNumber(firstWithSource.sumber_nomor);
        if (!docDate && firstWithSource.sumber_tanggal) setDocDate(firstWithSource.sumber_tanggal);
      }
    } else {
      setCandidates([]);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawGeoJsonText(text);
      handleValidateInput(text);
    } catch (err: any) {
      setPublishError(`Gagal membaca file: ${err?.message || 'Error'}`);
    }
  };

  const toggleCandidateRunway = (idx: number, rwy: KkopRunwayCode) => {
    setCandidates((prev) =>
      prev.map((c, i) => {
        if (i !== idx) return c;
        const exists = c.runway_terkait.includes(rwy);
        return {
          ...c,
          runway_terkait: exists
            ? c.runway_terkait.filter((r) => r !== rwy)
            : [...c.runway_terkait, rwy],
        };
      })
    );
  };

  const handlePublish = async () => {
    setPublishError(null);
    if (!isAdmin) {
      setPublishError('Hanya Administrator yang berwenang mempublikasikan data KKOP.');
      return;
    }
    if (candidates.length === 0) {
      setPublishError('Unggah dan validasi GeoJSON terlebih dahulu.');
      return;
    }
    if (!docNumber.trim() || !docDate.trim() || !newVersionStr.trim()) {
      setPublishError(
        'Nomor dokumen resmi, tanggal penetapan dokumen, dan label versi KKOP wajib diisi.'
      );
      return;
    }

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!c.jenis_kawasan.trim()) {
        setPublishError(`Baris #${i + 1}: jenis kawasan KKOP belum dipilih.`);
        return;
      }
      if (c.runway_terkait.length === 0) {
        setPublishError(`Baris #${i + 1}: minimal satu runway terkait (06/24, 07L/25R, 07R/25L) wajib dipilih.`);
        return;
      }
      const valNum = parseFloat(c.batasNilaiStr);
      if (!Number.isFinite(valNum)) {
        setPublishError(
          `Baris #${i + 1}: batas ketinggian resmi (angka) wajib diisi sesuai dokumen penetapan.`
        );
        return;
      }
    }

    const readySurfaces: KkopSurface[] = candidates.map((c) => ({
      id: c.id,
      jenis_kawasan: c.jenis_kawasan,
      runway_terkait: c.runway_terkait,
      geometry: c.geometry,
      batas_ketinggian: {
        nilai: parseFloat(c.batasNilaiStr),
        satuan: c.batasSatuan,
        datum_acuan: c.batasDatum,
      },
      sumber_dokumen: {
        nomor: docNumber.trim(),
        tanggal: docDate.trim(),
        judul: docTitle.trim() || undefined,
      },
      versi: newVersionStr.trim(),
      aktif: c.aktif,
      keterangan: c.keterangan || undefined,
      updated_at: new Date().toISOString(),
      updated_by: adminActor,
    }));

    setIsPublishing(true);
    try {
      const verRec = await publishKkopGeoJsonVersion({
        newSurfaces: readySurfaces,
        existingSurfaceIds: surfaces.map((s) => s.id),
        mode: uploadMode,
        newVersion: newVersionStr.trim(),
        previousVersion: currentVersion,
        documentSource: {
          nomor: docNumber.trim(),
          tanggal: docDate.trim(),
          judul: docTitle.trim() || undefined,
        },
        adminActor,
        notes: versionNotes.trim() || undefined,
      });

      const mergedSurfaces =
        uploadMode === 'replace'
          ? readySurfaces
          : [
              ...surfaces.filter((old) => !readySurfaces.some((ns) => ns.id === old.id)),
              ...readySurfaces,
            ];

      onLocalStateUpdated({
        surfaces: mergedSurfaces,
        versions: [verRec, ...versions],
      });
      onNotify?.(
        `Berhasil mempublikasikan KKOP versi ${newVersionStr.trim()} (${readySurfaces.length} permukaan resmi).`
      );
      setRawGeoJsonText('');
      setCandidates([]);
      setValidationResult(null);
      setActiveTab('versions');
    } catch (err: any) {
      setPublishError(
        `Gagal menyimpan ke Firestore: ${err?.message || 'Pastikan akun Firebase Admin sudah login (donjuanwh@gmail.com).'}`
      );
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSaveConfigs = async () => {
    setSavingConfigs(true);
    setPublishError(null);
    try {
      await saveKkopSurfaceTypeConfigs(
        editableConfigs,
        adminActor,
        currentVersion || 'konfigurasi-awal'
      );
      onLocalStateUpdated({ configs: editableConfigs });
      onNotify?.('Konfigurasi jenis kawasan KKOP berhasil diperbarui.');
    } catch (err: any) {
      setPublishError(
        `Gagal menyimpan konfigurasi KKOP ke Firestore: ${err?.message || 'Perlu login Firebase Admin.'}`
      );
    } finally {
      setSavingConfigs(false);
    }
  };

  const handleToggleExistingSurface = async (surf: KkopSurface) => {
    try {
      const nextActive = !surf.aktif;
      await toggleKkopSurfaceActive(surf, nextActive, adminActor);
      onLocalStateUpdated({
        surfaces: surfaces.map((s) => (s.id === surf.id ? { ...s, aktif: nextActive } : s)),
      });
    } catch (err: any) {
      setPublishError(`Gagal mengubah status permukaan: ${err?.message || 'Error'}`);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] bg-[#263238]/40 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] shadow-2xl border border-[#E5E7EB] flex flex-col overflow-hidden text-base">
        {/* Header */}
        <div className="bg-[#E8F7F7] text-[#263238] px-4 sm:px-6 py-4 flex items-center justify-between gap-3 border-b-2 border-[#79CDD0]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#79CDD0]/50 text-[#0E6B6E] flex items-center justify-center shrink-0 shadow-2xs">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black truncate text-[#263238]">
                Manajemen Data Resmi KKOP CGK (Administrator)
              </h2>
              <p className="text-sm text-[#64748B] truncate">
                Unggah GeoJSON resmi, pratinjau poligon, konfigurasi jenis kawasan &amp; riwayat versi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#263238] hover:bg-white/70 cursor-pointer transition"
            aria-label="Tutup modal admin KKOP"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {!isAdmin ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#FFF0EE] border border-[#F26657]/40 text-[#B92B1C] flex items-center justify-center">
              <Lock className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-bold text-[#263238]">
              Akses Terbatas — Khusus Administrator
            </h3>
            <p className="text-base text-[#64748B] max-w-lg mx-auto">
              Hanya Administrator berwenang yang dapat mengunggah, mengganti, atau mengubah konfigurasi data KKOP Bandara Soekarno-Hatta (CGK).
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-base cursor-pointer transition"
            >
              Tutup
            </button>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="bg-[#F9FBFC] border-b border-[#E5E7EB] px-4 py-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`px-3.5 py-2 rounded-xl font-bold text-base flex items-center gap-2 cursor-pointer transition ${
                  activeTab === 'upload'
                    ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0] shadow-2xs'
                    : 'bg-white border border-[#E5E7EB] text-[#64748B] hover:text-[#263238] hover:bg-[#F5F7F9]'
                }`}
              >
                <FileUp className="w-4 h-4" />
                <span>Unggah / Ganti GeoJSON</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('configs')}
                className={`px-3.5 py-2 rounded-xl font-bold text-base flex items-center gap-2 cursor-pointer transition ${
                  activeTab === 'configs'
                    ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0] shadow-2xs'
                    : 'bg-white border border-[#E5E7EB] text-[#64748B] hover:text-[#263238] hover:bg-[#F5F7F9]'
                }`}
              >
                <Settings2 className="w-4 h-4" />
                <span>Jenis Kawasan ({editableConfigs.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('versions')}
                className={`px-3.5 py-2 rounded-xl font-bold text-base flex items-center gap-2 cursor-pointer transition ${
                  activeTab === 'versions'
                    ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0] shadow-2xs'
                    : 'bg-white border border-[#E5E7EB] text-[#64748B] hover:text-[#263238] hover:bg-[#F5F7F9]'
                }`}
              >
                <History className="w-4 h-4" />
                <span>Riwayat Versi ({versions.length})</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-[#F5F7F9]">
              {!isFirebaseAdminAuthed && (
                <div className="p-3.5 rounded-xl bg-[#FFF4E5] border border-[#FCB040]/60 text-[#263238] flex items-start gap-2.5 text-base">
                  <ShieldAlert className="w-5 h-5 text-[#9A5B00] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#9A5B00]">Perhatian Autentikasi Firestore:</strong> Aturan keamanan server mewajibkan sesi Firebase Admin terverifikasi untuk menulis ke koleksi <code>kkop_surfaces</code>, <code>kkop_configs</code>, dan <code>kkop_versions</code>. Pastikan Anda sudah login dengan akun Admin di menu Lainnya sebelum mempublikasikan.
                  </div>
                </div>
              )}

              {publishError && (
                <div className="p-3.5 rounded-xl bg-[#FFF0EE] border border-[#F26657]/50 text-[#B92B1C] font-semibold flex items-start gap-2 text-base">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{publishError}</span>
                </div>
              )}

              {/* TAB 1: UPLOAD & PREVIEW */}
              {activeTab === 'upload' && (
                <div className="space-y-5">
                  {/* Metadata Dokumen Resmi */}
                  <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                    <h3 className="font-bold text-[#263238] text-base">
                      1. Identitas Dokumen Penetapan Resmi KKOP CGK
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-[#64748B] mb-1 text-base">
                          Nomor Dokumen *
                        </label>
                        <input
                          type="text"
                          value={docNumber}
                          onChange={(e) => setDocNumber(e.target.value)}
                          placeholder="Contoh: KP 123 Tahun 2025"
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#64748B] mb-1 text-base">
                          Tanggal Dokumen *
                        </label>
                        <input
                          type="date"
                          value={docDate}
                          onChange={(e) => setDocDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#64748B] mb-1 text-base">
                          Versi Baru *
                        </label>
                        <input
                          type="text"
                          value={newVersionStr}
                          onChange={(e) => setNewVersionStr(e.target.value)}
                          placeholder="Contoh: v2026.1"
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] font-mono text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#64748B] mb-1 text-base">
                          Mode Pembaruan
                        </label>
                        <select
                          value={uploadMode}
                          onChange={(e) => setUploadMode(e.target.value as 'replace' | 'append')}
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] font-semibold text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                        >
                          <option value="replace">Ganti Seluruh Layer Aktif</option>
                          <option value="append">Tambah / Perbarui Sebagian</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-[#64748B] mb-1 text-base">
                          Judul Dokumen (Opsional)
                        </label>
                        <input
                          type="text"
                          value={docTitle}
                          onChange={(e) => setDocTitle(e.target.value)}
                          placeholder="Penetapan KKOP Bandara Internasional Soekarno-Hatta"
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#64748B] mb-1 text-base">
                          Catatan Perubahan Versi
                        </label>
                        <input
                          type="text"
                          value={versionNotes}
                          onChange={(e) => setVersionNotes(e.target.value)}
                          placeholder="Ringkasan pembaruan poligon / batas ketinggian"
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* File Upload or Paste */}
                  <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-bold text-[#263238] text-base">
                        2. Berkas GeoJSON Resmi (WGS84 / EPSG:4326)
                      </h3>
                      <label className="px-4 py-2 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold cursor-pointer flex items-center gap-2 text-base transition shadow-2xs">
                        <FileUp className="w-4 h-4" />
                        <span>Pilih File .geojson / .json</span>
                        <input
                          type="file"
                          accept=".geojson,.json,application/geo+json,application/json"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <textarea
                      rows={5}
                      value={rawGeoJsonText}
                      onChange={(e) => setRawGeoJsonText(e.target.value)}
                      placeholder='Tempel teks GeoJSON WGS84 (FeatureCollection / Feature / Polygon) dari dokumen resmi KKOP CGK di sini...'
                      className="w-full p-3 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] font-mono text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                    />

                    <button
                      type="button"
                      onClick={() => handleValidateInput(rawGeoJsonText)}
                      className="px-4 py-2 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold cursor-pointer flex items-center gap-2 text-base transition shadow-2xs"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Validasi &amp; Pratinjau GeoJSON</span>
                    </button>

                    {validationResult && !validationResult.valid && (
                      <div className="p-3.5 rounded-xl bg-[#FFF0EE] border border-[#F26657]/50 text-[#B92B1C] space-y-1 text-base">
                        <div className="font-bold">Validasi GeoJSON Gagal:</div>
                        <ul className="list-disc pl-5 space-y-1">
                          {validationResult.errors.map((err, idx) => (
                            <li key={idx}>{err}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {validationResult && validationResult.warnings.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-[#FFF4E5] border border-[#FCB040]/60 text-[#263238] space-y-1 text-base">
                        <div className="font-bold text-[#9A5B00]">Catatan Kelengkapan Fitur:</div>
                        <ul className="list-disc pl-5 space-y-1 text-[#263238]">
                          {validationResult.warnings.map((w, idx) => (
                            <li key={idx}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Preview Map + Attribute Editor */}
                  {candidates.length > 0 && (
                    <div className="space-y-4">
                      <div className="border border-[#E5E7EB] rounded-2xl overflow-hidden bg-white shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]">
                        <div className="bg-[#E8F7F7] border-b border-[#79CDD0]/50 px-4 py-2.5 font-bold text-[#263238] flex items-center justify-between text-base">
                          <span>3. Pratinjau Peta Sebelum Publikasi ({candidates.length} Poligon)</span>
                          <span className="text-[#4A5D0E] bg-[#F2F7E8] border border-[#A2C02F]/50 px-2.5 py-0.5 rounded-lg flex items-center gap-1 text-sm">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>WGS84 Valid</span>
                          </span>
                        </div>
                        <div ref={previewContainerRef} className="w-full h-64 bg-[#F5F7F9]" />
                      </div>

                      <div className="space-y-3">
                        <h4 className="font-bold text-[#263238] text-base">
                          4. Verifikasi Jenis Kawasan, Runway &amp; Batas Ketinggian Resmi
                        </h4>
                        {candidates.map((cand, idx) => (
                          <div
                            key={cand.id}
                            className="p-4 rounded-2xl border border-[#E5E7EB] bg-white space-y-3 shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[#0E6B6E] text-base">
                                Permukaan #{idx + 1} (ID: {cand.id})
                              </span>
                              <label className="flex items-center gap-2 font-semibold text-[#263238] cursor-pointer text-base">
                                <input
                                  type="checkbox"
                                  checked={cand.aktif}
                                  onChange={(e) =>
                                    setCandidates((prev) =>
                                      prev.map((c, i) =>
                                        i === idx ? { ...c, aktif: e.target.checked } : c
                                      )
                                    )
                                  }
                                  className="rounded border-[#E5E7EB] accent-[#0E6B6E]"
                                />
                                <span>Aktif di Peta</span>
                              </label>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div>
                                <label className="block font-semibold text-[#64748B] mb-1 text-base">
                                  Jenis Kawasan *
                                </label>
                                <select
                                  value={cand.jenis_kawasan}
                                  onChange={(e) =>
                                    setCandidates((prev) =>
                                      prev.map((c, i) =>
                                        i === idx ? { ...c, jenis_kawasan: e.target.value } : c
                                      )
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                                >
                                  <option value="">-- Pilih Jenis Kawasan --</option>
                                  {editableConfigs.map((cfg) => (
                                    <option key={cfg.id} value={cfg.nama}>
                                      {cfg.nama}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block font-semibold text-[#64748B] mb-1 text-base">
                                  Runway Terkait *
                                </label>
                                <div className="flex flex-wrap gap-2">
                                  {KKOP_RUNWAYS.map((rwy) => {
                                    const active = cand.runway_terkait.includes(rwy);
                                    return (
                                      <button
                                        key={rwy}
                                        type="button"
                                        onClick={() => toggleCandidateRunway(idx, rwy)}
                                        className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer text-base transition ${
                                          active
                                            ? 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]'
                                            : 'bg-[#F9FBFC] text-[#263238] border-[#E5E7EB] hover:bg-[#F5F7F9]'
                                        }`}
                                      >
                                        {rwy}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div>
                                <label className="block font-semibold text-[#64748B] mb-1 text-base">
                                  Nilai Batas Ketinggian *
                                </label>
                                <input
                                  type="number"
                                  step="0.1"
                                  value={cand.batasNilaiStr}
                                  onChange={(e) =>
                                    setCandidates((prev) =>
                                      prev.map((c, i) =>
                                        i === idx ? { ...c, batasNilaiStr: e.target.value } : c
                                      )
                                    )
                                  }
                                  placeholder="Angka dari dokumen"
                                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-[#64748B] mb-1 text-base">
                                  Satuan
                                </label>
                                <select
                                  value={cand.batasSatuan}
                                  onChange={(e) =>
                                    setCandidates((prev) =>
                                      prev.map((c, i) =>
                                        i === idx
                                          ? { ...c, batasSatuan: e.target.value as KkopHeightUnit }
                                          : c
                                      )
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                                >
                                  <option value="m">Meter (m)</option>
                                  <option value="ft">Feet (ft)</option>
                                </select>
                              </div>
                              <div>
                                <label className="block font-semibold text-[#64748B] mb-1 text-base">
                                  Datum Acuan
                                </label>
                                <select
                                  value={cand.batasDatum}
                                  onChange={(e) =>
                                    setCandidates((prev) =>
                                      prev.map((c, i) =>
                                        i === idx
                                          ? { ...c, batasDatum: e.target.value as KkopHeightDatum }
                                          : c
                                      )
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                                >
                                  <option value="MSL">MSL (Permukaan Laut)</option>
                                  <option value="AGL">AGL (Di Atas Tanah)</option>
                                </select>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handlePublish}
                          disabled={isPublishing}
                          className="px-6 py-3 rounded-xl bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238] font-black cursor-pointer flex items-center gap-2 text-base shadow-sm transition"
                        >
                          <Save className="w-5 h-5" />
                          <span>
                            {isPublishing
                              ? 'Menyimpan ke Firestore...'
                              : 'Publikasikan Layer KKOP Resmi'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Existing Surfaces Management List */}
                  {surfaces.length > 0 && (
                    <div className="border-t border-[#E5E7EB] pt-4 space-y-2.5">
                      <h4 className="font-bold text-[#263238] text-base">
                        Permukaan KKOP Saat Ini ({surfaces.length})
                      </h4>
                      <div className="space-y-2">
                        {surfaces.map((s) => (
                          <div
                            key={s.id}
                            className="p-3 rounded-xl border border-[#E5E7EB] bg-white flex flex-wrap items-center justify-between gap-3 text-base shadow-2xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#263238]">
                                {s.jenis_kawasan}
                              </div>
                              <div className="text-[#64748B] text-sm">
                                Runway: {Array.isArray(s.runway_terkait) ? s.runway_terkait.join(', ') : s.runway_terkait} · Batas:{' '}
                                {s.batas_ketinggian.nilai} {s.batas_ketinggian.satuan}{' '}
                                {s.batas_ketinggian.datum_acuan} · Dok. {s.sumber_dokumen.nomor} (
                                {s.sumber_dokumen.tanggal})
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleExistingSurface(s)}
                              className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer text-sm transition ${
                                s.aktif
                                  ? 'bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/60'
                                  : 'bg-[#F5F7F9] text-[#64748B] border border-[#E5E7EB]'
                              }`}
                            >
                              {s.aktif ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: CONFIGURE SURFACE TYPES */}
              {activeTab === 'configs' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[#64748B] text-base">
                      Kelola daftar jenis kawasan KKOP, warna pembeda, dan pola arsir peta.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setEditableConfigs((prev) => [
                          ...prev,
                          {
                            id: `kkop-cfg-${Date.now().toString(36)}`,
                            kode: `CUSTOM_${prev.length + 1}`,
                            nama: 'Kawasan KKOP Baru',
                            warna: '#0E6B6E',
                            pola_arsir: 'diagonal-right',
                            aktif: true,
                            urutan: prev.length + 1,
                          },
                        ])
                      }
                      className="px-4 py-2 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold flex items-center gap-1.5 cursor-pointer text-base transition shadow-2xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tambah Jenis Kawasan</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {editableConfigs.map((cfg, idx) => (
                      <div
                        key={cfg.id}
                        className="p-3.5 rounded-2xl border border-[#E5E7EB] bg-white grid grid-cols-1 md:grid-cols-12 gap-3 items-center shadow-2xs"
                      >
                        <div className="md:col-span-5">
                          <label className="block text-[#64748B] font-semibold mb-1 text-base">
                            Nama Kawasan
                          </label>
                          <input
                            type="text"
                            value={cfg.nama}
                            onChange={(e) =>
                              setEditableConfigs((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, nama: e.target.value } : c))
                              )
                            }
                            className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[#64748B] font-semibold mb-1 text-base">
                            Warna
                          </label>
                          <input
                            type="color"
                            value={cfg.warna}
                            onChange={(e) =>
                              setEditableConfigs((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, warna: e.target.value } : c))
                              )
                            }
                            className="w-full h-10 rounded-xl border border-[#E5E7EB] cursor-pointer bg-white"
                          />
                        </div>

                        <div className="md:col-span-3">
                          <label className="block text-[#64748B] font-semibold mb-1 text-base">
                            Pola Arsir
                          </label>
                          <select
                            value={cfg.pola_arsir}
                            onChange={(e) =>
                              setEditableConfigs((prev) =>
                                prev.map((c, i) =>
                                  i === idx
                                    ? { ...c, pola_arsir: e.target.value as KkopHatchPattern }
                                    : c
                                )
                              )
                            }
                            className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] text-base focus:outline-none focus:border-[#79CDD0] focus:bg-white"
                          >
                            {HATCH_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="md:col-span-2 flex items-center justify-between gap-2 pt-5">
                          <label className="flex items-center gap-1.5 font-semibold text-[#263238] cursor-pointer text-base">
                            <input
                              type="checkbox"
                              checked={cfg.aktif}
                              onChange={(e) =>
                                setEditableConfigs((prev) =>
                                  prev.map((c, i) =>
                                    i === idx ? { ...c, aktif: e.target.checked } : c
                                  )
                                )
                              }
                              className="rounded border-[#E5E7EB] accent-[#0E6B6E]"
                            />
                            <span>Aktif</span>
                          </label>
                          {editableConfigs.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditableConfigs((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-2 rounded-xl text-[#B92B1C] hover:bg-[#FFF0EE] cursor-pointer transition"
                              title="Hapus konfigurasi"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveConfigs}
                      disabled={savingConfigs}
                      className="px-5 py-2.5 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold cursor-pointer flex items-center gap-2 text-base transition shadow-2xs"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingConfigs ? 'Menyimpan...' : 'Simpan Konfigurasi Jenis Kawasan'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 3: VERSION HISTORY */}
              {activeTab === 'versions' && (
                <div className="space-y-3">
                  <p className="text-[#64748B] text-base">
                    Catatan perubahan versi resmi KKOP (siapa mengubah, kapan, versi lama, dan versi baru).
                  </p>
                  {versions.length === 0 ? (
                    <div className="p-6 text-center rounded-2xl border border-[#E5E7EB] bg-white text-[#64748B] text-base">
                      Belum ada riwayat perubahan KKOP tercatat.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {versions.map((v) => (
                        <div
                          key={v.id}
                          className="p-4 rounded-2xl border border-[#E5E7EB] bg-white space-y-1.5 text-base shadow-2xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2.5 py-0.5 rounded-lg bg-[#E8F7F7] border border-[#79CDD0]/60 text-[#0E6B6E] font-bold text-sm">
                                {v.action}
                              </span>
                              <span className="font-bold text-[#263238]">
                                {v.versi_lama ? `${v.versi_lama} → ` : ''}
                                {v.versi_baru}
                              </span>
                            </div>
                            <span className="text-[#64748B] font-mono text-sm">
                              {new Date(v.diubah_pada).toLocaleString('id-ID')}
                            </span>
                          </div>
                          <div className="text-[#263238]">
                            <strong>Diubah oleh:</strong> {v.diubah_oleh} ·{' '}
                            <strong>Dokumen:</strong> {v.sumber_dokumen?.nomor || '-'} (
                            {v.sumber_dokumen?.tanggal || '-'}) ·{' '}
                            <strong>Permukaan:</strong> {v.jumlah_permukaan}
                          </div>
                          {v.catatan && (
                            <div className="text-[#64748B]">{v.catatan}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

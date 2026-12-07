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
  Save,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  OperationalZoneId,
  OperationalZonePolygon,
  OperationalZoneVersionRecord,
} from '../types';
import { geoJsonGeometryToLeafletLatLngs } from '../utils/kkopGeo';
import {
  OPERATIONAL_ZONES_CATALOG,
  OPERATIONAL_ZONE_DISCLAIMER,
  ParsedZoneGeoJsonFeature,
  ZoneGeoJsonValidationResult,
  getOperationalZoneMeta,
  validateOperationalZoneGeoJson,
} from '../utils/operationalZones';
import {
  publishOperationalZoneGeoJsonVersion,
  toggleOperationalZonePolygonActive,
} from '../firebase/operationalZoneService';

interface OperationalZoneAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  adminActor: string;
  isFirebaseAdminAuthed: boolean;
  polygons: OperationalZonePolygon[];
  versions: OperationalZoneVersionRecord[];
  onLocalStateUpdated: (next: {
    polygons?: OperationalZonePolygon[];
    versions?: OperationalZoneVersionRecord[];
  }) => void;
  onNotify?: (message: string) => void;
}

interface EditableZoneCandidate extends ParsedZoneGeoJsonFeature {
  id: string;
  assignedZoneId: Exclude<OperationalZoneId, 'UNASSIGNED'> | '';
  aktif: boolean;
}

export const OperationalZoneAdminModal: React.FC<OperationalZoneAdminModalProps> = ({
  isOpen,
  onClose,
  isAdmin,
  adminActor,
  isFirebaseAdminAuthed,
  polygons,
  versions,
  onLocalStateUpdated,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'active' | 'versions'>('upload');
  const [rawGeoJsonText, setRawGeoJsonText] = useState<string>('');
  const [validationResult, setValidationResult] = useState<ZoneGeoJsonValidationResult | null>(null);
  const [candidates, setCandidates] = useState<EditableZoneCandidate[]>([]);
  const [docNumber, setDocNumber] = useState<string>('');
  const [docDate, setDocDate] = useState<string>('');
  const [docTitle, setDocTitle] = useState<string>('');
  const [newVersionStr, setNewVersionStr] = useState<string>('');
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [versionNotes, setVersionNotes] = useState<string>('');
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewMapRef = useRef<L.Map | null>(null);
  const previewLayerRef = useRef<L.LayerGroup | null>(null);

  const currentVersion = useMemo(() => {
    const active = polygons.find((p) => p.aktif && p.versi);
    return active?.versi || versions[0]?.versi_baru || null;
  }, [polygons, versions]);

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
        zoom: 13,
        zoomControl: true,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: 'Pratinjau 6 Zona Operasional CGK (WGS84)',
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
      const meta = cand.assignedZoneId ? getOperationalZoneMeta(cand.assignedZoneId) : null;
      const color = meta?.color || '#64748B';
      const latLngs = geoJsonGeometryToLeafletLatLngs(cand.geometry);
      const poly = L.polygon(latLngs as any, {
        color,
        weight: 2.5,
        fillColor: color,
        fillOpacity: 0.25,
      });
      poly.bindTooltip(
        `<div style="font-size:11px;font-weight:700">${meta ? meta.zone_name : 'Belum dipetakan ke Zona 1–6'}</div>`,
        { sticky: true }
      );
      poly.addTo(layerGroup);
      try {
        bounds.extend(poly.getBounds());
      } catch {
        // ignore invalid bounds
      }
    });

    if (bounds.isValid()) {
      previewMapRef.current.fitBounds(bounds, { padding: [20, 20] });
    }
  }, [isOpen, activeTab, candidates]);

  useEffect(() => {
    return () => {
      if (previewMapRef.current) {
        previewMapRef.current.remove();
        previewMapRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawGeoJsonText(text);
      runValidation(text);
    } catch {
      setValidationResult({
        valid: false,
        errors: ['Gagal membaca file GeoJSON yang dipilih.'],
        warnings: [],
        features: [],
      });
    }
  };

  const runValidation = (text: string) => {
    setPublishError(null);
    const res = validateOperationalZoneGeoJson(text);
    setValidationResult(res);
    if (res.valid) {
      setCandidates(
        res.features.map((f, idx) => ({
          ...f,
          id: f.zone_id ? `opzone-${f.zone_id.toLowerCase()}` : `opzone-${Date.now().toString(36)}-${idx + 1}`,
          assignedZoneId: f.zone_id || '',
          aktif: true,
        }))
      );
    } else {
      setCandidates([]);
    }
  };

  const handlePublish = async () => {
    setPublishError(null);
    if (!isAdmin || !isFirebaseAdminAuthed) {
      setPublishError('Hanya Administrator yang terautentikasi Firebase yang dapat memublikasikan poligon resmi.');
      return;
    }
    if (candidates.length === 0) {
      setPublishError('Validasi GeoJSON terlebih dahulu sebelum memublikasikan.');
      return;
    }
    if (!docNumber.trim() || !docDate.trim() || !newVersionStr.trim()) {
      setPublishError('Nomor dokumen resmi, tanggal dokumen, dan kode versi wajib diisi.');
      return;
    }

    const unassignedIdx = candidates.findIndex((c) => !c.assignedZoneId);
    if (unassignedIdx !== -1) {
      setPublishError(`Fitur #${unassignedIdx + 1} belum dipetakan ke salah satu dari Zona 1–6.`);
      return;
    }

    const seenZones = new Set<string>();
    for (const c of candidates) {
      if (seenZones.has(c.assignedZoneId)) {
        setPublishError(`Duplikasi penetapan untuk ${c.assignedZoneId}. Setiap zona (1–6) memiliki maksimal 1 poligon / multipoligon resmi aktif.`);
        return;
      }
      seenZones.add(c.assignedZoneId);
    }

    const nowIso = new Date().toISOString();
    const newPolygons: OperationalZonePolygon[] = candidates.map((c) => {
      const zId = c.assignedZoneId as Exclude<OperationalZoneId, 'UNASSIGNED'>;
      const meta = getOperationalZoneMeta(zId);
      return {
        id: `opzone-${zId.toLowerCase()}`,
        zone_id: zId,
        zone_name: meta.zone_name,
        operational_category: meta.operational_category,
        geometry: c.geometry,
        sumber_dokumen: {
          nomor: docNumber.trim(),
          tanggal: docDate.trim(),
          judul: docTitle.trim() || undefined,
        },
        versi: newVersionStr.trim(),
        aktif: c.aktif,
        keterangan: c.keterangan || undefined,
        updated_at: nowIso,
        updated_by: adminActor,
      };
    });

    setIsPublishing(true);
    try {
      const verRecord = await publishOperationalZoneGeoJsonVersion({
        newPolygons,
        existingPolygonIds: polygons.map((p) => p.id),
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

      const mergedPolygons =
        uploadMode === 'replace'
          ? newPolygons
          : [
              ...polygons.filter((oldP) => !newPolygons.some((np) => np.id === oldP.id)),
              ...newPolygons,
            ];

      onLocalStateUpdated({
        polygons: mergedPolygons,
        versions: [verRecord, ...versions],
      });
      onNotify?.(`Berhasil memublikasikan ${newPolygons.length} poligon resmi Zona Operasional (versi ${newVersionStr.trim()}).`);
      setActiveTab('active');
      setCandidates([]);
      setRawGeoJsonText('');
    } catch (err: any) {
      setPublishError(err?.message || 'Gagal menyimpan poligon Zona Operasional ke Firestore.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleToggleActive = async (poly: OperationalZonePolygon) => {
    if (!isAdmin || !isFirebaseAdminAuthed) return;
    try {
      const nextAktif = !poly.aktif;
      await toggleOperationalZonePolygonActive(poly, nextAktif, adminActor);
      const updated = polygons.map((p) =>
        p.id === poly.id ? { ...p, aktif: nextAktif, updated_at: new Date().toISOString() } : p
      );
      onLocalStateUpdated({ polygons: updated });
      onNotify?.(`${poly.zone_name} ${nextAktif ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (err: any) {
      setPublishError(err?.message || 'Gagal mengubah status poligon zona.');
    }
  };

  return (
    <div className="fixed inset-0 z-[1050] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white dark:bg-[#111D2E] border border-[#E5E7EB] dark:border-[#1E334D] rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB] dark:border-[#1E334D] bg-[#F9FBFC] dark:bg-[#0D1624]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E8F7F7] dark:bg-[#133238] border border-[#79CDD0] flex items-center justify-center text-[#0E6B6E] dark:text-[#79CDD0]">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#263238] dark:text-white">
                Kelola Poligon Resmi 6 Zona Operasional CGK
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Unggah batas GeoJSON WGS84 resmi (Zona 1–6) dari peta operasional Bandara Soekarno-Hatta
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#64748B] hover:text-[#263238] hover:bg-[#E5E7EB]/50 dark:hover:bg-[#1E334D] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Non-Admin Lock Banner */}
        {(!isAdmin || !isFirebaseAdminAuthed) && (
          <div className="px-5 py-3 bg-[#FFF4E5] border-b border-[#FCB040]/60 flex items-center gap-2 text-xs text-[#9A5B00]">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Mode baca saja: hanya akun Administrator terautentikasi yang dapat mengunggah atau mengubah batas poligon resmi Zona 1–6.
            </span>
          </div>
        )}

        {/* Notice Clarification */}
        <div className="px-5 py-2.5 bg-[#E8F7F7] dark:bg-[#10262A] border-b border-[#79CDD0]/50 text-[11px] text-[#0E6B6E] dark:text-[#9FE2E4] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{OPERATIONAL_ZONE_DISCLAIMER} Sistem tidak membuat geometri perkiraan secara otomatis.</span>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center gap-1 px-5 pt-3 border-b border-[#E5E7EB] dark:border-[#1E334D] bg-white dark:bg-[#111D2E]">
          {[
            { id: 'upload', label: 'Unggah & Pratinjau GeoJSON', icon: FileUp },
            { id: 'active', label: `Poligon Tersimpan (${polygons.length})`, icon: Eye },
            { id: 'versions', label: `Riwayat Versi (${versions.length})`, icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? 'border-[#0E6B6E] text-[#0E6B6E] dark:text-[#79CDD0] dark:border-[#79CDD0]'
                    : 'border-transparent text-[#64748B] hover:text-[#263238] dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {publishError && (
            <div className="p-3 rounded-xl bg-[#FFF0EE] border border-[#F26657] text-[#B92B1C] text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{publishError}</span>
            </div>
          )}

          {activeTab === 'upload' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-[#263238] dark:text-slate-200">
                    1. Pilih File GeoJSON (.geojson / .json) — Proyeksi Wajib WGS84 (EPSG:4326)
                  </label>
                  <input
                    type="file"
                    accept=".geojson,.json,application/geo+json,application/json"
                    onChange={handleFileUpload}
                    disabled={!isAdmin || !isFirebaseAdminAuthed}
                    className="block w-full text-xs text-[#64748B] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-[#79CDD0] file:bg-[#E8F7F7] file:text-[#0E6B6E] file:font-semibold hover:file:bg-[#79CDD0]/30 cursor-pointer disabled:opacity-50"
                  />
                  <textarea
                    value={rawGeoJsonText}
                    onChange={(e) => setRawGeoJsonText(e.target.value)}
                    disabled={!isAdmin || !isFirebaseAdminAuthed}
                    rows={6}
                    placeholder='Atau tempel teks GeoJSON FeatureCollection resmi di sini (properties.zone_id: "ZONA_1" s.d. "ZONA_6")...'
                    className="w-full rounded-xl border border-[#E5E7EB] dark:border-[#1E334D] bg-[#F9FBFC] dark:bg-[#0D1624] px-3 py-2 text-xs font-mono text-[#263238] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#79CDD0]"
                  />
                  <button
                    type="button"
                    onClick={() => runValidation(rawGeoJsonText)}
                    disabled={!rawGeoJsonText.trim() || !isAdmin || !isFirebaseAdminAuthed}
                    className="px-4 py-2 rounded-xl bg-[#79CDD0] hover:bg-[#5fbcc0] text-[#123335] font-bold text-xs transition cursor-pointer disabled:opacity-50"
                  >
                    Validasi & Pratinjau Poligon
                  </button>
                </div>

                <div className="space-y-3 bg-[#F9FBFC] dark:bg-[#0D1624] border border-[#E5E7EB] dark:border-[#1E334D] rounded-xl p-4">
                  <div className="text-xs font-bold text-[#263238] dark:text-slate-200">
                    2. Metadata Dokumen Resmi Peta Operasional
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                        Nomor Dokumen / SOP *
                      </label>
                      <input
                        type="text"
                        value={docNumber}
                        onChange={(e) => setDocNumber(e.target.value)}
                        placeholder="mis. SOP-WHU-CGK-2026-01"
                        className="w-full rounded-lg border border-[#E5E7EB] dark:border-[#1E334D] bg-white dark:bg-[#111D2E] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                        Tanggal Dokumen *
                      </label>
                      <input
                        type="date"
                        value={docDate}
                        onChange={(e) => setDocDate(e.target.value)}
                        className="w-full rounded-lg border border-[#E5E7EB] dark:border-[#1E334D] bg-white dark:bg-[#111D2E] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                        Versi Data *
                      </label>
                      <input
                        type="text"
                        value={newVersionStr}
                        onChange={(e) => setNewVersionStr(e.target.value)}
                        placeholder="mis. v1.0-2026"
                        className="w-full rounded-lg border border-[#E5E7EB] dark:border-[#1E334D] bg-white dark:bg-[#111D2E] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                        Mode Publikasi
                      </label>
                      <select
                        value={uploadMode}
                        onChange={(e) => setUploadMode(e.target.value as 'replace' | 'append')}
                        className="w-full rounded-lg border border-[#E5E7EB] dark:border-[#1E334D] bg-white dark:bg-[#111D2E] px-2.5 py-1.5 text-xs"
                      >
                        <option value="replace">Ganti Seluruh Poligon Resmi</option>
                        <option value="append">Tambah / Perbarui Zona Tertentu</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                      Judul Dokumen / Catatan Revisi
                    </label>
                    <input
                      type="text"
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder="Peta Pembagian 6 Zona Operasional Airside CGK"
                      className="w-full rounded-lg border border-[#E5E7EB] dark:border-[#1E334D] bg-white dark:bg-[#111D2E] px-2.5 py-1.5 text-xs mb-2"
                    />
                    <input
                      type="text"
                      value={versionNotes}
                      onChange={(e) => setVersionNotes(e.target.value)}
                      placeholder="Catatan perubahan untuk riwayat versi..."
                      className="w-full rounded-lg border border-[#E5E7EB] dark:border-[#1E334D] bg-white dark:bg-[#111D2E] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Validation Feedback */}
              {validationResult && !validationResult.valid && (
                <div className="p-3 rounded-xl bg-[#FFF0EE] border border-[#F26657] text-[#B92B1C] text-xs space-y-1">
                  <div className="font-bold">Validasi GeoJSON gagal:</div>
                  {validationResult.errors.map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              )}

              {candidates.length > 0 && (
                <div className="space-y-3 border border-[#E5E7EB] dark:border-[#1E334D] rounded-xl p-4 bg-white dark:bg-[#0D1624]">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-[#263238] dark:text-white flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#4C660C]" />
                      <span>Pratinjau {candidates.length} Fitur Poligon Tervalidasi</span>
                    </div>
                    <button
                      type="button"
                      onClick={handlePublish}
                      disabled={isPublishing || !isAdmin || !isFirebaseAdminAuthed}
                      className="px-4 py-2 rounded-xl bg-[#0E6B6E] hover:bg-[#0b5658] text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isPublishing ? 'Memublikasikan...' : 'Publikasikan ke Firestore'}</span>
                    </button>
                  </div>

                  <div
                    ref={previewContainerRef}
                    className="w-full h-56 rounded-xl border border-[#E5E7EB] overflow-hidden"
                  />

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F5F7F9] dark:bg-[#132236] text-[#64748B] border-b border-[#E5E7EB]">
                          <th className="text-left px-3 py-2 font-semibold">#</th>
                          <th className="text-left px-3 py-2 font-semibold">Tetapkan ke Zona (1–6)</th>
                          <th className="text-left px-3 py-2 font-semibold">Geometri</th>
                          <th className="text-left px-3 py-2 font-semibold">Aktif</th>
                          <th className="text-right px-3 py-2 font-semibold">Hapus</th>
                        </tr>
                      </thead>
                      <tbody>
                        {candidates.map((cand, idx) => (
                          <tr key={cand.id} className="border-b border-[#E5E7EB]/60">
                            <td className="px-3 py-2 tabular-nums">{idx + 1}</td>
                            <td className="px-3 py-2">
                              <select
                                value={cand.assignedZoneId}
                                onChange={(e) => {
                                  const nextVal = e.target.value as any;
                                  setCandidates((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, assignedZoneId: nextVal } : item
                                    )
                                  );
                                }}
                                className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium"
                              >
                                <option value="">-- Pilih Zona Operasional --</option>
                                {OPERATIONAL_ZONES_CATALOG.map((z) => (
                                  <option key={z.zone_id} value={z.zone_id}>
                                    {z.zone_name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2 text-[#64748B]">
                              {cand.geometry.type}
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="checkbox"
                                checked={cand.aktif}
                                onChange={(e) => {
                                  setCandidates((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, aktif: e.target.checked } : item
                                    )
                                  );
                                }}
                              />
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => setCandidates((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1 text-[#B92B1C] hover:bg-[#FFF0EE] rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'active' && (
            <div className="space-y-3">
              {polygons.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-[#E5E7EB] rounded-xl text-xs text-[#64748B]">
                  Belum ada poligon resmi Zona 1–6 di Firestore. Unggah file GeoJSON resmi pada tab Unggah & Pratinjau.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {polygons.map((poly) => {
                    const meta = getOperationalZoneMeta(poly.zone_id);
                    return (
                      <div
                        key={poly.id}
                        className="p-3.5 rounded-xl border border-[#E5E7EB] dark:border-[#1E334D] bg-white dark:bg-[#0D1624] flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: meta.color }}
                            />
                            <span className="text-xs font-bold text-[#263238] dark:text-white">
                              {poly.zone_name}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            Dokumen: {poly.sumber_dokumen.nomor} · {poly.sumber_dokumen.tanggal} · Versi {poly.versi}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            Kategori: {poly.operational_category} · {poly.geometry.type}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(poly)}
                          disabled={!isAdmin || !isFirebaseAdminAuthed}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer disabled:opacity-50 ${
                            poly.aktif
                              ? 'bg-[#F2F7E8] text-[#4C660C] border-[#A2C02F]'
                              : 'bg-[#F5F7F9] text-[#64748B] border-[#E5E7EB]'
                          }`}
                        >
                          {poly.aktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'versions' && (
            <div className="space-y-2">
              {versions.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-[#E5E7EB] rounded-xl text-xs text-[#64748B]">
                  Belum ada riwayat publikasi poligon 6 Zona Operasional.
                </div>
              ) : (
                versions.map((v) => (
                  <div
                    key={v.id}
                    className="p-3 rounded-xl border border-[#E5E7EB] dark:border-[#1E334D] bg-[#F9FBFC] dark:bg-[#0D1624] text-xs flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-[#263238] dark:text-white">
                        Versi {v.versi_baru} ({v.action}) · {v.jumlah_zona} zona
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Dokumen {v.sumber_dokumen?.nomor} ({v.sumber_dokumen?.tanggal}) · {v.catatan}
                      </div>
                    </div>
                    <div className="text-[11px] text-[#64748B] text-right">
                      <div>{v.diubah_oleh}</div>
                      <div className="tabular-nums">{v.diubah_pada.slice(0, 16).replace('T', ' ')}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

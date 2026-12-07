import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Crosshair,
  Info,
  Layers,
  MapPin,
  OctagonAlert,
  Ruler,
  ShieldAlert,
} from 'lucide-react';
import {
  KKOP_OFFICIAL_DISCLAIMER,
  KkopComplianceStatus,
  KkopHeightDatum,
  KkopObjectType,
  KkopPointCheckResult,
  KkopSurface,
} from '../types';
import { evaluateKkopPoint, resolveActiveKkopVersion } from '../utils/kkopGeo';

interface KkopPointCheckPanelProps {
  surfaces: KkopSurface[];
  activeVersion?: string;
  selectedCoord?: { lat: number; lng: number } | null;
  onCoordChange?: (coord: { lat: number; lng: number }) => void;
  onRequestMapTapMode?: () => void;
  onResultChange?: (result: KkopPointCheckResult | null) => void;
}

const OBJECT_TYPE_OPTIONS: Array<{ value: KkopObjectType; label: string }> = [
  { value: 'pohon', label: 'Pohon' },
  { value: 'bangunan', label: 'Bangunan' },
  { value: 'menara', label: 'Menara / Crane' },
  { value: 'drone', label: 'Drone / UAV' },
  { value: 'balon', label: 'Balon / Layangan' },
  { value: 'lainnya', label: 'Lainnya' },
];

const STATUS_BADGE_META: Record<
  KkopComplianceStatus,
  {
    label: string;
    containerClass: string;
    badgeClass: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  di_bawah_batas: {
    label: 'Di Bawah Batas',
    containerClass: 'bg-[#F2F7E8] border-[#A2C02F]/50 text-[#263238]',
    badgeClass: 'bg-[#A2C02F] text-[#263238]',
    icon: CheckCircle2,
  },
  mendekati_batas: {
    label: 'Mendekati Batas',
    containerClass: 'bg-[#FFF4E5] border-[#FCB040]/50 text-[#263238]',
    badgeClass: 'bg-[#FCB040] text-[#263238]',
    icon: AlertTriangle,
  },
  melebihi_batas: {
    label: 'Melebihi Batas',
    containerClass: 'bg-[#FFF0EE] border-[#F26657]/50 text-[#263238]',
    badgeClass: 'bg-[#F26657] text-white',
    icon: OctagonAlert,
  },
  di_luar_kkop: {
    label: 'Di Luar KKOP',
    containerClass: 'bg-[#F5F7F9] border-[#E5E7EB] text-[#263238]',
    badgeClass: 'bg-[#64748B] text-white',
    icon: Info,
  },
  perlu_elevasi_tanah: {
    label: 'Perlu Elevasi Tanah (Konversi Datum)',
    containerClass: 'bg-[#FFF4E5] border-[#FCB040]/60 text-[#263238]',
    badgeClass: 'bg-[#FCB040] text-[#263238]',
    icon: ShieldAlert,
  },
};

export const KkopPointCheckPanel: React.FC<KkopPointCheckPanelProps> = ({
  surfaces,
  activeVersion,
  selectedCoord,
  onCoordChange,
  onRequestMapTapMode,
  onResultChange,
}) => {
  const [latStr, setLatStr] = useState<string>(
    selectedCoord ? selectedCoord.lat.toFixed(6) : '-6.125600'
  );
  const [lngStr, setLngStr] = useState<string>(
    selectedCoord ? selectedCoord.lng.toFixed(6) : '106.655900'
  );
  const [heightStr, setHeightStr] = useState<string>('15');
  const [datumInput, setDatumInput] = useState<KkopHeightDatum>('AGL');
  const [groundElevStr, setGroundElevStr] = useState<string>('');
  const [objectType, setObjectType] = useState<KkopObjectType>('pohon');
  const [geoLoading, setGeoLoading] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedCoord) {
      setLatStr(selectedCoord.lat.toFixed(6));
      setLngStr(selectedCoord.lng.toFixed(6));
    }
  }, [selectedCoord]);

  const parsedCoord = useMemo(() => {
    const lat = parseFloat(latStr);
    const lng = parseFloat(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat, lng };
  }, [latStr, lngStr]);

  const parsedHeight = useMemo(() => {
    const h = parseFloat(heightStr);
    return Number.isFinite(h) && h >= 0 ? h : null;
  }, [heightStr]);

  const parsedGroundElev = useMemo(() => {
    if (!groundElevStr.trim()) return null;
    const g = parseFloat(groundElevStr);
    return Number.isFinite(g) ? g : null;
  }, [groundElevStr]);

  const currentVersion = resolveActiveKkopVersion(surfaces, activeVersion);
  const activeSurfacesCount = useMemo(
    () => surfaces.filter((s) => s.aktif).length,
    [surfaces]
  );

  const checkResult: KkopPointCheckResult | null = useMemo(() => {
    if (!parsedCoord || parsedHeight === null || activeSurfacesCount === 0) return null;
    return evaluateKkopPoint(
      {
        latitude: parsedCoord.lat,
        longitude: parsedCoord.lng,
        tinggi_objek_m: parsedHeight,
        datum_input: datumInput,
        elevasi_tanah_m_msl: parsedGroundElev,
        jenis_objek: objectType,
      },
      surfaces,
      currentVersion
    );
  }, [parsedCoord, parsedHeight, datumInput, parsedGroundElev, objectType, surfaces, activeSurfacesCount, currentVersion]);

  useEffect(() => {
    onResultChange?.(checkResult);
  }, [checkResult, onResultChange]);

  const handleUseGps = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Browser/perangkat ini tidak mendukung Geolocation.');
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatStr(String(lat));
        setLngStr(String(lng));
        onCoordChange?.({ lat, lng });
      },
      (err) => {
        setGeoLoading(false);
        setGeoError(`Gagal mengambil GPS: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleManualCoordBlur = () => {
    if (parsedCoord) {
      onCoordChange?.(parsedCoord);
    }
  };

  return (
    <div
      id="panel-cek-kkop"
      className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-5 space-y-4 text-base shadow-[0_2px_10px_-2px_rgba(38,50,56,0.06)]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Compass className="w-5 h-5 text-[#0E6B6E] shrink-0" />
            <h3 className="text-lg font-black text-[#263238]">
              Cek KKOP (Pemeriksaan Titik)
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-[#E8F7F7] border border-[#79CDD0]/50 text-xs font-bold text-[#0E6B6E]">
              Versi: {currentVersion}
            </span>
          </div>
          <p className="text-sm text-[#64748B] mt-1">
            {KKOP_OFFICIAL_DISCLAIMER}
          </p>
        </div>
      </div>

      {activeSurfacesCount === 0 && (
        <div className="p-4 rounded-xl bg-[#FFF4E5] border border-[#FCB040]/50 text-[#263238] flex items-start gap-3 text-sm">
          <AlertTriangle className="w-5 h-5 text-[#9A5B00] shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-[#9A5B00]">Data Resmi KKOP CGK Belum Dimuat</div>
            <p className="mt-1 text-[#64748B]">
              Belum ada poligon resmi KKOP aktif di database. Administrator harus mengunggah dokumen GeoJSON resmi KKOP Bandara Soekarno-Hatta terlebih dahulu agar pemeriksaan titik dapat dijalankan.
            </p>
          </div>
        </div>
      )}

      {/* Input Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Koordinat Input */}
        <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#263238] flex items-center gap-1.5 text-sm">
              <MapPin className="w-4 h-4 text-[#0E6B6E]" />
              <span>Koordinat Titik (WGS84)</span>
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleUseGps}
                disabled={geoLoading}
                className="px-3 py-1.5 rounded-xl bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-sm flex items-center gap-1.5 cursor-pointer transition min-h-[38px]"
              >
                <Crosshair className={`w-4 h-4 ${geoLoading ? 'animate-spin' : ''}`} />
                <span>{geoLoading ? 'GPS...' : 'GPS'}</span>
              </button>
              {onRequestMapTapMode && (
                <button
                  type="button"
                  onClick={onRequestMapTapMode}
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#E5E7EB] text-[#263238] hover:bg-[#E8F7F7] font-bold text-sm flex items-center gap-1.5 cursor-pointer transition min-h-[38px]"
                >
                  <MapPin className="w-4 h-4 text-[#9A5B00]" />
                  <span>Ketuk Peta</span>
                </button>
              )}
            </div>
          </div>

          {geoError && (
            <div className="p-2.5 rounded-xl bg-[#FFF0EE] border border-[#F26657]/40 text-[#B92B1C] text-sm font-medium">
              {geoError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="kkop-input-lat"
                className="block font-semibold text-[#64748B] mb-1 text-sm"
              >
                Latitude
              </label>
              <input
                id="kkop-input-lat"
                type="number"
                step="0.000001"
                value={latStr}
                onChange={(e) => setLatStr(e.target.value)}
                onBlur={handleManualCoordBlur}
                placeholder="-6.125600"
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-white text-[#263238] font-mono text-sm focus:outline-none focus:border-[#79CDD0]"
              />
            </div>
            <div>
              <label
                htmlFor="kkop-input-lng"
                className="block font-semibold text-[#64748B] mb-1 text-sm"
              >
                Longitude
              </label>
              <input
                id="kkop-input-lng"
                type="number"
                step="0.000001"
                value={lngStr}
                onChange={(e) => setLngStr(e.target.value)}
                onBlur={handleManualCoordBlur}
                placeholder="106.655900"
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-white text-[#263238] font-mono text-sm focus:outline-none focus:border-[#79CDD0]"
              />
            </div>
          </div>
        </div>

        {/* Tinggi, Datum & Jenis Objek */}
        <div className="bg-[#F9FBFC] border border-[#E5E7EB] rounded-xl p-3.5 space-y-3">
          <div className="font-bold text-[#263238] flex items-center gap-1.5 text-sm">
            <Ruler className="w-4 h-4 text-[#0E6B6E]" />
            <span>Parameter Ketinggian &amp; Objek</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="kkop-input-height"
                className="block font-semibold text-[#64748B] mb-1 text-sm"
              >
                Tinggi Objek / Aktivitas (m)
              </label>
              <input
                id="kkop-input-height"
                type="number"
                min="0"
                step="0.1"
                value={heightStr}
                onChange={(e) => setHeightStr(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-white text-[#263238] font-bold text-sm focus:outline-none focus:border-[#79CDD0]"
              />
            </div>

            <div>
              <label
                htmlFor="kkop-input-datum"
                className="block font-semibold text-[#64748B] mb-1 text-sm"
              >
                Datum Tinggi Input
              </label>
              <select
                id="kkop-input-datum"
                value={datumInput}
                onChange={(e) => setDatumInput(e.target.value as KkopHeightDatum)}
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-white text-[#263238] font-bold text-sm focus:outline-none focus:border-[#79CDD0]"
              >
                <option value="AGL">AGL (Di Atas Tanah)</option>
                <option value="MSL">MSL (Di Atas Permukaan Laut)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="kkop-input-object-type"
                className="block font-semibold text-[#64748B] mb-1 text-sm"
              >
                Jenis Objek / Aktivitas
              </label>
              <select
                id="kkop-input-object-type"
                value={objectType}
                onChange={(e) => setObjectType(e.target.value as KkopObjectType)}
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] bg-white text-[#263238] font-semibold text-sm focus:outline-none focus:border-[#79CDD0]"
              >
                {OBJECT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="kkop-input-ground-elev"
                className="block font-semibold text-[#64748B] mb-1 text-sm"
              >
                Elevasi Tanah (m MSL)
              </label>
              <input
                id="kkop-input-ground-elev"
                type="number"
                step="0.1"
                value={groundElevStr}
                onChange={(e) => setGroundElevStr(e.target.value)}
                placeholder="Isi jika datum berbeda"
                className={`w-full px-3 py-2 rounded-xl border bg-white text-[#263238] text-sm focus:outline-none focus:border-[#79CDD0] ${
                  checkResult?.status === 'perlu_elevasi_tanah'
                    ? 'border-[#FCB040] ring-2 ring-[#FCB040]/40'
                    : 'border-[#E5E7EB]'
                }`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Inspection Output */}
      {checkResult && (
        <div
          className={`rounded-2xl border p-4 space-y-3 text-sm ${
            STATUS_BADGE_META[checkResult.status].containerClass
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              {(() => {
                const IconComp = STATUS_BADGE_META[checkResult.status].icon;
                return (
                  <span
                    className={`inline-flex items-center gap-2 px-3 py-1 rounded-xl font-bold text-sm ${
                      STATUS_BADGE_META[checkResult.status].badgeClass
                    }`}
                  >
                    <IconComp className="w-4 h-4" />
                    <span>{STATUS_BADGE_META[checkResult.status].label}</span>
                  </span>
                );
              })()}
              <span className="font-semibold text-sm text-[#263238]">
                Objek: {OBJECT_TYPE_OPTIONS.find((o) => o.value === checkResult.jenis_objek)?.label}
              </span>
            </div>

            <span className="text-xs font-mono font-bold text-[#64748B]">
              Versi KKOP: {checkResult.versi_kkop}
            </span>
          </div>

          {/* Explicit Datum Warning / Conversion Note */}
          <div className="bg-white rounded-xl p-3 border border-[#E5E7EB] text-[#263238] text-sm">
            <div className="font-bold flex items-center gap-1.5">
              <Info className="w-4 h-4 text-[#0E6B6E] shrink-0" />
              <span>Keterangan Datum Ketinggian:</span>
            </div>
            <p className="mt-1 leading-relaxed text-[#64748B]">{checkResult.konversi_datum_catatan}</p>
          </div>

          {checkResult.di_dalam_kkop && checkResult.kawasan_paling_ketat && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white rounded-xl p-3 border border-[#E5E7EB] text-[#263238]">
                <div className="text-xs text-[#64748B] font-semibold">
                  Batas Paling Ketat (Terendah)
                </div>
                <div className="text-lg font-black mt-0.5 text-[#263238]">
                  {checkResult.batas_paling_ketat_m} m {checkResult.datum_batas}
                </div>
                <div className="text-xs text-[#64748B] mt-0.5">
                  {checkResult.kawasan_paling_ketat.jenis_kawasan}
                </div>
              </div>

              <div className="bg-white rounded-xl p-3 border border-[#E5E7EB] text-[#263238]">
                <div className="text-xs text-[#64748B] font-semibold">
                  Runway &amp; Dokumen Acuan
                </div>
                <div className="text-base font-bold mt-0.5 text-[#263238]">
                  Runway {checkResult.kawasan_paling_ketat.runway_terkait.join(', ') || '-'}
                </div>
                <div className="text-xs text-[#64748B] mt-0.5">
                  No. {checkResult.kawasan_paling_ketat.sumber_dokumen.nomor || '-'} (
                  {checkResult.kawasan_paling_ketat.sumber_dokumen.tanggal || '-'})
                </div>
              </div>

              <div className="bg-white rounded-xl p-3 border border-[#E5E7EB] text-[#263238]">
                <div className="text-xs text-[#64748B] font-semibold">
                  Selisih Ketinggian
                </div>
                <div className="text-lg font-black mt-0.5 text-[#263238]">
                  {checkResult.selisih_m === null
                    ? 'Butuh Elevasi Tanah'
                    : checkResult.selisih_m >= 0
                    ? `+${checkResult.selisih_m} m (Aman di bawah batas)`
                    : `${checkResult.selisih_m} m (Melebihi ${Math.abs(checkResult.selisih_m)} m)`}
                </div>
              </div>
            </div>
          )}

          {/* Daftar Semua Kawasan yang Tumpang Tindih di Titik Ini */}
          {checkResult.kawasan_berlaku.length > 0 && (
            <div className="bg-white rounded-xl p-3 border border-[#E5E7EB] text-[#263238]">
              <div className="font-bold flex items-center gap-1.5 mb-2 text-sm">
                <Layers className="w-4 h-4 text-[#0E6B6E]" />
                <span>
                  Kawasan KKOP yang Berlaku di Titik Ini ({checkResult.kawasan_berlaku.length}):
                </span>
              </div>
              <div className="space-y-1.5">
                {checkResult.kawasan_berlaku.map((k) => {
                  const isStrictest = k.id === checkResult.kawasan_paling_ketat?.id;
                  return (
                    <div
                      key={k.id}
                      className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-sm ${
                        isStrictest
                          ? 'bg-[#E8F7F7]/60 border-[#79CDD0] font-bold'
                          : 'bg-[#F9FBFC] border-[#E5E7EB]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span>{k.jenis_kawasan}</span>
                        <span className="ml-2 text-[#64748B]">
                          (Runway {k.runway_terkait.join(', ') || '-'})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span>
                          Batas: {k.batas_ketinggian_m} m {k.batas_ketinggian_asli.datum_acuan}
                        </span>
                        {isStrictest && (
                          <span className="px-2 py-0.5 rounded-full bg-[#79CDD0] text-[#263238] text-xs font-bold">
                            Paling Ketat
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mandatory Non-Official Disclaimer */}
          <div className="pt-2 border-t border-[#E5E7EB] font-bold flex items-center gap-2 text-xs text-[#263238]">
            <ShieldAlert className="w-4 h-4 text-[#9A5B00] shrink-0" />
            <span>{checkResult.disclaimer}</span>
          </div>
        </div>
      )}
    </div>
  );
};

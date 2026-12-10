import React, { useState, useMemo } from 'react';
import {
  LayoutDashboard,
  Route,
  ShieldAlert,
  Feather,
  AlertTriangle,
  ClipboardList,
  Trees,
  BarChart3,
  Users,
  TrendingUp,
  Search,
  X,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  Eye,
  CheckCircle2,
  CloudSun,
  Map as MapIcon,
  FileText,
} from 'lucide-react';
import { AppState, DEFAULT_OFFICERS, DinasAktifSummary, UserRole, WeatherAlertLevel } from '../types';
import { isDateInMonth } from '../utils/calculations';
import { QuickReportDetailModal, QuickSearchItem } from './QuickReportDetailModal';

export type TabKey =
  | 'dashboard'
  | 'zona-operasional'
  | 'weather'
  | 'tren-analisis'
  | 'harian'
  | 'pelumpuhan'
  | 'populasi'
  | 'strike'
  | 'occurrence'
  | 'habitat'
  | 'ringkasan'
  | 'laporan-resmi'
  | 'petugas';

interface SidebarProps {
  currentTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  appState: AppState;
  activeMonth: string;
  onMonthChange?: (month: string) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  weatherAlertLevel?: WeatherAlertLevel;
  isAdmin?: boolean;
  userRole?: UserRole;
  userPleton?: string;
  userName?: string;
  dinasAktif?: DinasAktifSummary | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onTabChange,
  appState,
  activeMonth,
  onMonthChange,
  mobileOpen = false,
  onCloseMobile,
  isCollapsed: controlledCollapsed,
  onToggleCollapse,
  weatherAlertLevel,
  isAdmin = false,
  userRole,
  userPleton,
  dinasAktif,
}) => {
  const [internalCollapsed, setInternalCollapsed] = useState<boolean>(false);
  const isCollapsed = controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;
  const effectiveCollapsed = isCollapsed && !mobileOpen;
  const toggleCollapse = onToggleCollapse || (() => setInternalCollapsed((prev) => !prev));

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedModuleFilter, setSelectedModuleFilter] = useState<string>('all');
  const [activeDetailItem, setActiveDetailItem] = useState<QuickSearchItem | null>(null);

  // Collapsible menu groups state
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (groupLabel: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupLabel]: !prev[groupLabel] }));
  };

  // Compute counts for active month
  const counts = {
    harian: appState.harian.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length,
    pelumpuhan: appState.pelumpuhan.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length,
    populasi: appState.populasi.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length,
    strike: appState.strike.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length,
    occurrence: appState.occurrence.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length,
    habitat: appState.habitat.filter((r) => isDateInMonth(r.tanggal, activeMonth)).length,
    officialReports: appState.officialReports?.length || 0,
    petugas: appState.officers?.length || DEFAULT_OFFICERS.length,
  };

  // Build unified search index across all modules
  const allSearchItems: QuickSearchItem[] = useMemo(() => {
    const list: QuickSearchItem[] = [];

    // 1. Kegiatan Harian
    (appState.harian || []).forEach((r) => {
      list.push({
        id: `har-${r.id}`,
        recordId: r.id,
        nomor: r.id,
        moduleKey: 'harian',
        moduleLabel: 'Kegiatan Harian',
        moduleBadgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
        tanggal: r.tanggal || '',
        waktu: r.waktu,
        shift: r.shift,
        zonaLokasi: r.zona,
        deskripsi: r.temuan || 'Patroli dan inspeksi sisi udara.',
        tindakan: r.tindak_lanjut,
        petugas: r.pic,
        pleton: r.pleton,
        kriteria: r.kriteria,
        risikoAwal: r.risiko_awal,
        risikoAkhir: r.risiko_akhir,
        status: r.status,
        hasAttachment: Boolean(r.lampiran),
        rawRecord: r,
      });
    });

    // 2. Kegiatan Pelumpuhan
    (appState.pelumpuhan || []).forEach((r) => {
      list.push({
        id: `pel-${r.id}`,
        recordId: r.id,
        nomor: r.id,
        moduleKey: 'pelumpuhan',
        moduleLabel: 'Kegiatan Pelumpuhan',
        moduleBadgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
        tanggal: r.tanggal || '',
        waktu: r.waktu,
        shift: r.shift,
        zonaLokasi: r.lokasi,
        satwa: `${r.jenis_satwa || 'Satwa Liar'} (${r.jumlah || 1} ekor)`,
        deskripsi: `Penanganan satwa ${r.jenis_satwa || '-'} sejumlah ${r.jumlah || 1} ekor. Metode: ${r.metode || '-'}.`,
        tindakan: r.tindak_lanjut || r.metode,
        petugas: r.petugas,
        pleton: r.pleton,
        kriteria: r.kriteria,
        risikoAwal: r.risiko_awal,
        risikoAkhir: r.risiko_akhir,
        status: r.status,
        hasAttachment: Boolean(r.lampiran),
        rawRecord: r,
      });
    });

    // 3. Wildlife Strike
    (appState.strike || []).forEach((r) => {
      list.push({
        id: `str-${r.id}`,
        recordId: r.id,
        nomor: r.nomor || r.id,
        moduleKey: 'strike',
        moduleLabel: 'Wildlife Strike',
        moduleBadgeColor: 'bg-red-50 text-red-700 border-red-200',
        tanggal: r.tanggal || '',
        waktu: r.waktu,
        zonaLokasi: `${r.runway ? `Runway ${r.runway}` : ''} ${r.lokasi || ''}`.trim(),
        satwa: r.jenis_satwa,
        deskripsi: `Tabrakan pesawat ${r.maskapai || '-'} dengan ${r.jenis_satwa || 'satwa'}. Kerusakan: ${r.kerusakan || 'No'}`,
        tindakan: r.tindakan_awal,
        petugas: r.personel,
        kriteria: r.kerusakan === 'Yes' ? 'Kerusakan Pesawat' : 'Nihil Kerusakan',
        hasAttachment: Boolean(r.lampiran),
        rawRecord: r,
      });
    });

    // 4. Wildlife Occurrence
    (appState.occurrence || []).forEach((r) => {
      list.push({
        id: `occ-${r.id}`,
        recordId: r.id,
        nomor: r.nomor || r.id,
        moduleKey: 'occurrence',
        moduleLabel: 'Occurrence',
        moduleBadgeColor: 'bg-orange-50 text-orange-700 border-orange-200',
        tanggal: r.tanggal || '',
        waktu: r.waktu,
        zonaLokasi: r.lokasi,
        satwa: r.jenis_satwa,
        deskripsi: r.deskripsi || 'Laporan potensi bahaya satwa liar.',
        tindakan: r.tindakan,
        petugas: r.pelapor,
        hasAttachment: Boolean(r.lampiran),
        rawRecord: r,
      });
    });

    // 5. Monitoring Habitat
    (appState.habitat || []).forEach((r) => {
      list.push({
        id: `hab-${r.id}`,
        recordId: r.id,
        nomor: r.id,
        moduleKey: 'habitat',
        moduleLabel: 'Monitoring Habitat',
        moduleBadgeColor: 'bg-teal-50 text-teal-700 border-teal-200',
        tanggal: r.tanggal || '',
        waktu: r.waktu,
        zonaLokasi: r.lokasi,
        deskripsi: `Inspeksi vegetasi & habitat di ${r.lokasi || '-'}. Kondisi: ${r.kondisi_rumput || '-'}, genangan: ${r.genangan_air || '-'}`,
        tindakan: r.tindakan,
        petugas: r.petugas,
        hasAttachment: Boolean(r.lampiran),
        rawRecord: r,
      });
    });

    // 6. Populasi Burung
    (appState.populasi || []).forEach((r) => {
      list.push({
        id: `pop-${r.id}`,
        recordId: r.id,
        nomor: r.id,
        moduleKey: 'populasi',
        moduleLabel: 'Populasi Burung',
        moduleBadgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
        tanggal: r.tanggal || '',
        waktu: r.waktu,
        zonaLokasi: r.lokasi,
        satwa: r.spesies,
        deskripsi: `Sensus satwa ${r.spesies || '-'} teramati ${r.jumlah || 1} ekor di ${r.lokasi || '-'}.`,
        tindakan: r.aktivitas,
        petugas: r.observer,
        rawRecord: r,
      });
    });

    return list;
  }, [appState]);

  // Filter search items
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    const tokens = q.split(/\s+/).filter(Boolean);

    return allSearchItems.filter((item) => {
      const combined = [
        item.recordId,
        item.nomor,
        item.deskripsi,
        item.tindakan,
        item.satwa,
        item.zonaLokasi,
        item.petugas,
        item.moduleLabel,
      ]
        .join(' ')
        .toLowerCase();
      return tokens.every((token) => combined.includes(token));
    });
  }, [searchQuery, allSearchItems]);

  const searchModuleCounts = useMemo(() => {
    const countsMap: Record<string, number> = {};
    searchResults.forEach((item) => {
      countsMap[item.moduleKey] = (countsMap[item.moduleKey] || 0) + 1;
    });
    return countsMap;
  }, [searchResults]);

  const displayedResults = useMemo(() => {
    if (selectedModuleFilter === 'all') return searchResults;
    return searchResults.filter((item) => item.moduleKey === selectedModuleFilter);
  }, [searchResults, selectedModuleFilter]);

  const handleNavigateToRecord = (item: QuickSearchItem) => {
    if (item.tanggal && onMonthChange) {
      const recMonth = item.tanggal.slice(0, 7);
      if (recMonth && recMonth.length === 7 && recMonth !== activeMonth) {
        onMonthChange(recMonth);
      }
    }
    onTabChange(item.moduleKey);
    onCloseMobile?.();
  };

  const menuGroups = [
    {
      label: 'Analitik & Performa',
      key: 'analitik',
      items: [
        {
          key: 'dashboard' as TabKey,
          label: 'Dashboard Performa',
          icon: LayoutDashboard,
          badge: null,
          badgeColor: '',
          pillarTag: null,
        },
        {
          key: 'zona-operasional' as TabKey,
          label: 'Peta & Analitik 6 Zona',
          icon: MapIcon,
          badge: 'Z1-Z6',
          badgeColor: 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/60 font-bold',
          pillarTag: null,
        },
        {
          key: 'weather' as TabKey,
          label: 'Weather Monitoring',
          icon: CloudSun,
          badge:
            weatherAlertLevel === 'ALERT'
              ? 'ALERT'
              : weatherAlertLevel === 'WARNING'
              ? 'WARN'
              : 'WIII',
          badgeColor:
            weatherAlertLevel === 'ALERT'
              ? 'bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/50 font-bold'
              : weatherAlertLevel === 'WARNING'
              ? 'bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/60 font-bold'
              : 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/60 font-bold',
          pillarTag: null,
        },
        {
          key: 'tren-analisis' as TabKey,
          label: 'Tren Analisis',
          icon: TrendingUp,
          badge: 'AI',
          badgeColor: 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/50 font-bold',
          pillarTag: null,
        },
        {
          key: 'ringkasan' as TabKey,
          label: 'Ringkasan Bulanan',
          icon: BarChart3,
          badge: null,
          badgeColor: '',
          pillarTag: null,
        },
        {
          key: 'laporan-resmi' as TabKey,
          label: 'Laporan Resmi WHU',
          icon: FileText,
          badge: counts.officialReports > 0 ? counts.officialReports : 'A4',
          badgeColor: 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/60 font-bold',
          pillarTag: null,
        },
        {
          key: 'petugas' as TabKey,
          label: isAdmin ? 'Pleton, Jadwal & Akun' : 'Pleton & Jadwal Dinas',
          icon: Users,
          badge: dinasAktif?.pletonBertugas
            ? dinasAktif.pletonBertugas.replace('Pleton ', '')
            : counts.petugas,
          badgeColor: dinasAktif?.pletonBertugas
            ? 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/60 font-bold'
            : 'bg-[#F5F7F9] text-[#263238] border border-[#E5E7EB] font-bold',
          pillarTag: null,
        },
      ],
    },
    {
      label: 'WOR — Observasi & Sensus',
      key: 'wor',
      items: [
        {
          key: 'harian' as TabKey,
          label: 'Patroli Harian (WOR)',
          icon: Route,
          badge: counts.harian,
          badgeColor: 'bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/50 font-bold',
          pillarTag: 'WOR',
          pillarClass: 'bg-[#E8F7F7] text-[#0E6B6E] border-[#79CDD0]/50',
        },
        {
          key: 'populasi' as TabKey,
          label: 'Sensus Satwa (Peak Count)',
          icon: Feather,
          badge: counts.populasi,
          badgeColor: 'bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/60 font-bold',
          pillarTag: 'PEAK',
          pillarClass: 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]/60',
        },
      ],
    },
    {
      label: 'WHR — Mitigasi Bahaya',
      key: 'whr',
      items: [
        {
          key: 'pelumpuhan' as TabKey,
          label: 'Kegiatan Pelumpuhan',
          icon: ShieldAlert,
          badge: counts.pelumpuhan,
          badgeColor: 'bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/60 font-bold',
          pillarTag: 'WHR',
          pillarClass: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/60',
        },
        {
          key: 'occurrence' as TabKey,
          label: 'Occurrence Satwa',
          icon: ClipboardList,
          badge: counts.occurrence,
          badgeColor: 'bg-[#FFF4E5] text-[#9A5B00] border border-[#FCB040]/60 font-bold',
          pillarTag: 'WHR',
          pillarClass: 'bg-[#FFF4E5] text-[#9A5B00] border-[#FCB040]/60',
        },
        {
          key: 'habitat' as TabKey,
          label: 'Monitoring Habitat',
          icon: Trees,
          badge: counts.habitat,
          badgeColor: 'bg-[#F2F7E8] text-[#4A5D0E] border border-[#A2C02F]/60 font-bold',
          pillarTag: 'WHR',
          pillarClass: 'bg-[#F2F7E8] text-[#4A5D0E] border-[#A2C02F]/60',
        },
      ],
    },
    {
      label: 'WSR — Strike Langsung',
      key: 'wsr',
      items: [
        {
          key: 'strike' as TabKey,
          label: 'Wildlife Strike',
          icon: AlertTriangle,
          badge: counts.strike,
          badgeColor:
            counts.strike > 0
              ? 'bg-[#FFF0EE] text-[#B92B1C] border border-[#F26657]/50 font-bold'
              : 'bg-[#F5F7F9] text-[#64748B] border border-[#E5E7EB]',
          pillarTag: 'WSR',
          pillarClass: 'bg-[#FFF0EE] text-[#B92B1C] border-[#F26657]/50',
        },
      ],
    },
  ];

  const isSearching = searchQuery.trim().length > 0;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-[#263238]/35 z-40 md:hidden backdrop-blur-xs transition-opacity"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-50 bg-white dark:bg-slate-900 border-r border-[#E5E7EB] dark:border-slate-800 text-[#263238] dark:text-slate-300 flex flex-col transition-all duration-200 ease-in-out md:static md:translate-x-0 flex-shrink-0 ${
          mobileOpen ? 'translate-x-0 shadow-2xl w-64' : '-translate-x-full md:translate-x-0'
        } ${isCollapsed ? 'md:w-16' : 'md:w-[238px]'}`}
      >
        {/* Corporate Identity Header in Sidebar */}
        {!effectiveCollapsed && (
          <div className="px-3 pt-2.5 pb-2 border-b border-[#E5E7EB] dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900">
            <div className="min-w-0">
              <div className="font-heading text-[11px] font-bold text-[#263238] dark:text-white tracking-tight truncate">
                WHU Operational CGK
              </div>
              <div className="text-[10px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                InJourney Airports · WHMS
              </div>
            </div>
            <span className="px-1.5 py-0.5 rounded-md bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0]/50 text-[9px] font-bold tracking-wide flex-shrink-0">
              WIII
            </span>
          </div>
        )}

        {/* Top: Compact Search or Collapse Toggle */}
        <div className="p-2 border-b border-[#E5E7EB] dark:border-slate-800 bg-[#F5F7F9]/60 dark:bg-slate-900/60 flex items-center gap-1.5">
          {!effectiveCollapsed ? (
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nomor ID, temuan..."
                className="w-full h-8 pl-8 pr-6 text-xs bg-white dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700 rounded-xl text-[#263238] dark:text-white placeholder-[#64748B] focus:outline-none focus:border-[#79CDD0] focus:ring-2 focus:ring-[#79CDD0]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-[#64748B] hover:text-[#263238]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={toggleCollapse}
              className="w-full h-8 flex items-center justify-center text-[#64748B] hover:text-[#263238] dark:hover:text-white hover:bg-[#E8F7F7] dark:hover:bg-slate-800 rounded-xl transition"
              title="Perluas Sidebar"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {/* Desktop Collapse / Expand Button */}
          <button
            type="button"
            onClick={toggleCollapse}
            className="hidden md:flex items-center justify-center w-7 h-7 text-[#64748B] hover:text-[#263238] dark:hover:text-slate-200 hover:bg-[#E8F7F7] dark:hover:bg-slate-800 rounded-lg transition cursor-pointer flex-shrink-0"
            title={isCollapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          {/* Mobile Close Button */}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="md:hidden p-1 text-[#64748B] hover:text-[#263238] rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Search Results or Navigation Menu */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-2 space-y-3">
          {isSearching && !effectiveCollapsed ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#64748B] font-medium px-1">
                <span>{searchResults.length} Hasil Ditemukan</span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[#0E6B6E] font-semibold hover:underline text-[10px]"
                >
                  Reset
                </button>
              </div>

              {/* Module Filter Chips */}
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedModuleFilter('all')}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                    selectedModuleFilter === 'all'
                      ? 'bg-[#79CDD0] text-[#263238]'
                      : 'bg-[#F5F7F9] dark:bg-slate-800 text-[#64748B] dark:text-slate-300'
                  }`}
                >
                  Semua ({searchResults.length})
                </button>
                {Object.entries(searchModuleCounts).map(([mKey, count]) => (
                  <button
                    key={mKey}
                    type="button"
                    onClick={() => setSelectedModuleFilter(mKey)}
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                      selectedModuleFilter === mKey
                        ? 'bg-[#79CDD0] text-[#263238]'
                        : 'bg-[#F5F7F9] dark:bg-slate-800 text-[#64748B] dark:text-slate-300'
                    }`}
                  >
                    {mKey} ({count})
                  </button>
                ))}
              </div>

              {/* Result List */}
              {displayedResults.length === 0 ? (
                <div className="py-4 text-center text-xs text-[#64748B]">
                  Tidak ada laporan yang cocok.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {displayedResults.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleNavigateToRecord(item)}
                      className="p-2 rounded-xl bg-[#F5F7F9] dark:bg-slate-800/60 border border-[#E5E7EB] dark:border-slate-700/60 hover:border-[#79CDD0] transition cursor-pointer text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-[#263238] dark:text-white truncate">
                          {item.nomor || item.recordId}
                        </span>
                        <span className="text-[10px] text-[#64748B]">{item.tanggal}</span>
                      </div>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-300 line-clamp-1">
                        {item.deskripsi}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Standard Menu Navigation */
            <div className="space-y-3">
              {menuGroups.map((group) => {
                const isGroupCollapsed = collapsedGroups[group.key] || false;
                return (
                  <div key={group.key} className="space-y-0.5">
                    {!effectiveCollapsed && (
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.key)}
                        className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-bold text-[#64748B] dark:text-slate-400 uppercase tracking-wider hover:text-[#263238] dark:hover:text-slate-200 transition cursor-pointer"
                      >
                        <span>{group.label}</span>
                        <ChevronDown
                          className={`w-3 h-3 transition-transform ${
                            isGroupCollapsed ? '-rotate-90' : ''
                          }`}
                        />
                      </button>
                    )}

                    {!isGroupCollapsed &&
                      group.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = currentTab === item.key;
                        return (
                          <button
                            key={item.key}
                            id={`tab-${item.key}`}
                            type="button"
                            onClick={() => {
                              onTabChange(item.key);
                              onCloseMobile?.();
                            }}
                            title={effectiveCollapsed ? item.label : undefined}
                            className={`w-full flex items-center ${
                              effectiveCollapsed ? 'justify-center px-0' : 'justify-between px-2.5'
                            } h-9 rounded-xl text-[13px] transition cursor-pointer select-none ${
                              isActive
                                ? 'bg-[#E8F7F7] dark:bg-[#79CDD0]/15 text-[#263238] dark:text-white font-semibold border border-[#79CDD0]/50 shadow-2xs'
                                : 'text-[#64748B] dark:text-slate-300 font-medium hover:bg-[#F5F7F9] dark:hover:bg-slate-800 hover:text-[#263238] border border-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 truncate">
                              <Icon
                                className={`w-4 h-4 flex-shrink-0 ${
                                  isActive ? 'text-[#0E6B6E] dark:text-[#79CDD0]' : 'text-[#64748B] dark:text-slate-400'
                                }`}
                              />
                              {!effectiveCollapsed && <span className="truncate">{item.label}</span>}
                            </div>

                            {!effectiveCollapsed && item.badge !== null && item.badge !== 0 && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold flex-shrink-0 tabular-nums ${
                                  isActive
                                    ? 'bg-[#79CDD0] text-[#263238] font-bold'
                                    : item.badgeColor || 'bg-[#F5F7F9] text-[#263238] border border-[#E5E7EB] font-bold'
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Status Tip */}
        {!effectiveCollapsed ? (
          <div className="p-2.5 border-t border-[#E5E7EB] dark:border-slate-800 text-[11px] text-[#64748B] dark:text-slate-400 flex items-center justify-between bg-[#F5F7F9]/50 dark:bg-slate-900">
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#A2C02F] flex-shrink-0" />
              <span className="font-medium text-[#263238] dark:text-slate-300 truncate">
                {isAdmin || userRole === 'admin'
                  ? 'Administrator'
                  : userRole === 'department_head'
                  ? 'Department Head'
                  : userRole === 'supervisor'
                  ? 'Supervisor'
                  : 'Petugas'}
              </span>
            </span>
            <span className="text-[10px] font-semibold text-[#0E6B6E] dark:text-[#79CDD0] flex-shrink-0">
              {userPleton || 'CGK WHU'}
            </span>
          </div>
        ) : (
          <div className="p-2 border-t border-[#E5E7EB] dark:border-slate-800 flex justify-center">
            <span className="w-2 h-2 rounded-full bg-[#A2C02F]" title="Sesi Terverifikasi" />
          </div>
        )}
      </aside>

      {/* Quick Detail Modal */}
      <QuickReportDetailModal
        item={activeDetailItem}
        onClose={() => setActiveDetailItem(null)}
        onNavigate={(modKey, tgl) => {
          if (tgl && onMonthChange) {
            const recMonth = tgl.slice(0, 7);
            if (recMonth && recMonth.length === 7 && recMonth !== activeMonth) {
              onMonthChange(recMonth);
            }
          }
          onTabChange(modKey);
          setActiveDetailItem(null);
          setSearchQuery('');
        }}
      />
    </>
  );
};

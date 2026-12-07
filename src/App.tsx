import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Navbar } from './components/Navbar';
import { Sidebar, TabKey } from './components/Sidebar';
import { MonthlyDashboard } from './components/MonthlyDashboard';
import { WeatherMonitoringView } from './components/WeatherMonitoringView';
import { GenericModuleView } from './components/GenericModuleView';
import { BirdPopulationView } from './components/BirdPopulationView';
import { MonthlySummaryView } from './components/MonthlySummaryView';
import { OfficersView } from './components/OfficersView';
import { AutoInputModal } from './components/AutoInputModal';
import { PrintReportModal } from './components/PrintReportModal';
import { IcaoExecutiveModal } from './components/IcaoExecutiveModal';
import { BackupModal } from './components/BackupModal';
import { DeviceAccessModal } from './components/DeviceAccessModal';
import { FieldModeBanner } from './components/FieldModeBanner';
import { TrendAnalysisView } from './components/TrendAnalysisView';
import { AuditLogModal } from './components/AuditLogModal';
import { MonthlyReportDraftJsonModal } from './components/MonthlyReportDraftJsonModal';
import { KkopAdminModal } from './components/KkopAdminModal';
import { OperationalZonesView } from './components/OperationalZonesView';
import { OperationalZoneAdminModal } from './components/OperationalZoneAdminModal';
import { OfficialReportsView } from './components/OfficialReportsView';
import {
  LayoutDashboard,
  Route,
  Plus,
  Feather,
  Menu,
  X,
  Zap,
  Sparkles,
} from 'lucide-react';
import {
  AppState,
  DEFAULT_OFFICERS,
  IntegratedReportResult,
  PetugasWildlife,
  PopulasiBurungRecord,
  ADMIN_EMAIL,
  KegiatanHarian,
  KegiatanPelumpuhan,
  ItemSatwaPelumpuhan,
  normalizeSpeciesName,
  normalizePopulasiCounts,
  BirdSpecies,
  MonitoringLocation,
  PatrolSession,
  BirdPatrolAuditLog,
  isReportSubmittedOrApproved,
  DEFAULT_KKOP_SURFACE_CONFIGS,
  KkopSurface,
  KkopSurfaceTypeConfig,
  KkopVersionRecord,
  WeatherAlertThresholdConfig,
  WeatherApiBundle,
  WeatherObservation,
  OperationalZonePolygon,
  OperationalZoneVersionRecord,
  UserAccountProfile,
  UserRole,
  OfficialReportDocument,
} from './types';
import {
  createEmptyAppState,
  getDeletedRecordIds,
  markRecordAsDeleted,
  saveAppState,
  hydrateFromIndexedDB,
} from './utils/storage';
import { exportWorkbook } from './utils/excelHandler';
import { getInitialSampleData } from './data/sampleData';
import { generateAutoNumber } from './utils/calculations';
import { syncHarianToPopulasi, syncSingleHarianToPopulasi } from './utils/populationSync';
import { reconcileHarianToPelumpuhan } from './utils/lethalControlParser';
import { auth, db, getAuthFetchHeaders, testConnection } from './firebase/config';
import { recordAuditAction, getAllAuditLogs, exportAuditLogsToCsv } from './utils/auditLogger';
import {
  saveRecordToCloud,
  deleteRecordFromCloud,
  batchSaveRecordsToCloud,
  seedInitialDataIfNeeded,
  subscribeToCollectionsScoped,
  fetchAllCloudDataScoped,
  COLLECTIONS,
} from './firebase/firestoreService';
import {
  fetchKkopDataLazy,
  loadKkopOfflineCache,
  saveKkopOfflineCache,
  subscribeKkopCollections,
} from './firebase/kkopService';
import {
  fetchWeatherObservationsFromCloud,
  fetchWeatherThresholdsFromCloud,
  loadLocalWeatherThresholds,
  loadWeatherOfflineCache,
  saveWeatherObservationToCloud,
  saveWeatherOfflineCache,
  saveWeatherThresholdsToCloud,
  subscribeWeatherObservations,
  subscribeWeatherThresholds,
} from './firebase/weatherService';
import { buildReportKkopMetadata, resolveActiveKkopVersion } from './utils/kkopGeo';
import { resolveRecordPrimaryZone } from './utils/operationalZones';
import {
  fetchOperationalZonesLazy,
  loadOperationalZoneOfflineCache,
  saveOperationalZoneOfflineCache,
  subscribeOperationalZoneCollections,
} from './firebase/operationalZoneService';
import { evaluateWeatherWildlifeAlert, formatWibDateTime } from './utils/weatherWiii';
import {
  AUTH_IDLE_TIMEOUT_MS,
  clearOperationalLocalCache,
  ensureOwnerBootstrapProfile,
  isInitialPasswordExpired,
  isOwnerEmail,
  lockExpiredSelfAccount,
  maskNik,
  recordSelfLoginTimestamp,
} from './firebase/authAccountService';
import { LoginGateView } from './components/LoginGateView';
import { ForcePasswordChangeView } from './components/ForcePasswordChangeView';
import {
  deleteOfficialReportFromCloud,
  loadOfficialReportsLocalCache,
  saveOfficialReportToCloud,
  saveOfficialReportsLocalCache,
  subscribeOfficialReportsScoped,
} from './firebase/officialReportService';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';

// Primary administrator authorized to delete reports across all devices
export { ADMIN_EMAIL };

const VALID_TABS: TabKey[] = [
  'dashboard',
  'zona-operasional',
  'weather',
  'tren-analisis',
  'harian',
  'pelumpuhan',
  'populasi',
  'strike',
  'occurrence',
  'habitat',
  'ringkasan',
  'laporan-resmi',
  'petugas',
];

function getInitialTabFromUrl(): TabKey {
  if (typeof window === 'undefined') return 'dashboard';
  try {
    const params = new URLSearchParams(window.location.search);
    const qTab = params.get('tab') as TabKey | null;
    if (qTab && VALID_TABS.includes(qTab)) return qTab;
    const pathSeg = window.location.pathname.replace(/^\/+|\/+$/g, '') as TabKey;
    if (pathSeg && VALID_TABS.includes(pathSeg)) return pathSeg;
  } catch {}
  return 'dashboard';
}

export default function App() {
  const intendedTabRef = useRef<TabKey>(getInitialTabFromUrl());
  const [appState, setAppState] = useState<AppState>(() => createEmptyAppState());
  const [currentTab, setCurrentTab] = useState<TabKey>(() => intendedTabRef.current);
  const mainContentRef = useRef<HTMLElement | null>(null);

  // Smooth scroll to top when switching tabs
  useEffect(() => {
    mainContentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentTab]);

  const [activeMonth, setActiveMonth] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('cgk_wildlife_active_month');
      if (saved) return saved;
    } catch {}
    return '2026-09';
  });

  const handleMonthChange = (m: string) => {
    setActiveMonth(m);
    try {
      localStorage.setItem('cgk_wildlife_active_month', m);
    } catch {}
  };

  // Premium Corporate Light Mode default (clean reset of any stale dark class)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('whu_theme_mode');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {}
    return 'light';
  });

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('whu_theme_mode', theme);
    } catch {}
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  // Cloud & Verified Auth Gate State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserAccountProfile | null>(null);
  const [authGateState, setAuthGateState] = useState<
    'loading' | 'unauthenticated' | 'must_change_password' | 'authenticated'
  >('loading');
  const [authGateError, setAuthGateError] = useState<string | null>(null);
  const lastRecordedLoginUidRef = useRef<string | null>(null);
  const lastActivityAtRef = useRef<number>(Date.now());
  const [cloudStatus, setCloudStatus] = useState<'connected' | 'syncing' | 'error' | 'offline'>('connected');
  const [dismissBanner, setDismissBanner] = useState<boolean>(false);

  const userRole: UserRole = userProfile?.role || 'petugas';
  const isAdmin =
    authGateState === 'authenticated' &&
    (userRole === 'admin' ||
      (Boolean(currentUser?.email) &&
        isOwnerEmail(currentUser?.email) &&
        Boolean(currentUser?.emailVerified)));

  const auditActor = useMemo(() => {
    if (!currentUser) return null;
    return {
      displayName: userProfile?.nama || currentUser.displayName || null,
      email: currentUser.email || userProfile?.email || null,
      uid: currentUser.uid,
    };
  }, [currentUser, userProfile]);

  // Modals state
  const [isAutoInputOpen, setIsAutoInputOpen] = useState<boolean>(false);
  const [isPrintReportOpen, setIsPrintReportOpen] = useState<boolean>(false);
  const [isIcaoExecutiveOpen, setIsIcaoExecutiveOpen] = useState<boolean>(false);
  const [isMonthlyReportDraftJsonOpen, setIsMonthlyReportDraftJsonOpen] = useState<boolean>(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(false);
  const [isDeviceAccessOpen, setIsDeviceAccessOpen] = useState<boolean>(false);
  const [isAuditLogOpen, setIsAuditLogOpen] = useState<boolean>(false);
  const [isKkopAdminOpen, setIsKkopAdminOpen] = useState<boolean>(false);
  const [isZoneAdminOpen, setIsZoneAdminOpen] = useState<boolean>(false);

  // Operational Zone Polygons CGK State (populated only after authentication)
  const [operationalZonePolygons, setOperationalZonePolygons] = useState<OperationalZonePolygon[]>([]);
  const [operationalZoneVersions, setOperationalZoneVersions] = useState<
    OperationalZoneVersionRecord[]
  >([]);
  const opZoneLoadedRef = useRef<boolean>(false);
  const opZoneUnsubRef = useRef<(() => void) | null>(null);

  const handleLazyLoadOpZones = useCallback(async () => {
    if (authGateState !== 'authenticated') return;
    if (opZoneLoadedRef.current) return;
    opZoneLoadedRef.current = true;
    const cached = loadOperationalZoneOfflineCache();
    if (cached) {
      setOperationalZonePolygons(cached.polygons || []);
      setOperationalZoneVersions(cached.versions || []);
    }
    try {
      const res = await fetchOperationalZonesLazy();
      setOperationalZonePolygons(res.polygons);
      setOperationalZoneVersions(res.versions);

      if (!opZoneUnsubRef.current) {
        opZoneUnsubRef.current = subscribeOperationalZoneCollections((update) => {
          if (update.polygons !== undefined) setOperationalZonePolygons(update.polygons);
          if (update.versions !== undefined) setOperationalZoneVersions(update.versions);
        });
      }
    } catch (err) {
      console.warn('Lazy load poligon 6 zona fallback ke cache lokal:', err);
    }
  }, [authGateState]);

  useEffect(() => {
    if (authGateState === 'authenticated') {
      handleLazyLoadOpZones();
    } else {
      opZoneLoadedRef.current = false;
      opZoneUnsubRef.current?.();
      opZoneUnsubRef.current = null;
      setOperationalZonePolygons([]);
      setOperationalZoneVersions([]);
    }
  }, [authGateState, handleLazyLoadOpZones]);

  // KKOP CGK State (Lazy-loaded when user activates KKOP layer, Cek KKOP, or Admin KKOP)
  const initialKkopCache = useRef(loadKkopOfflineCache());
  const [kkopSurfaces, setKkopSurfaces] = useState<KkopSurface[]>(
    () => initialKkopCache.current?.surfaces || []
  );
  const [kkopConfigs, setKkopConfigs] = useState<KkopSurfaceTypeConfig[]>(
    () => initialKkopCache.current?.configs || DEFAULT_KKOP_SURFACE_CONFIGS
  );
  const [kkopVersions, setKkopVersions] = useState<KkopVersionRecord[]>(
    () => initialKkopCache.current?.versions || []
  );
  const [isKkopOfflineCache, setIsKkopOfflineCache] = useState<boolean>(false);
  const [kkopCachedAt, setKkopCachedAt] = useState<string | null>(
    () => initialKkopCache.current?.cachedAt || null
  );
  const kkopLoadedRef = useRef<boolean>(false);
  const kkopUnsubRef = useRef<(() => void) | null>(null);

  const handleLazyLoadKkop = useCallback(async () => {
    if (kkopLoadedRef.current) return;
    kkopLoadedRef.current = true;
    try {
      const res = await fetchKkopDataLazy();
      setKkopSurfaces(res.surfaces);
      setKkopConfigs(res.configs);
      setKkopVersions(res.versions);
      setIsKkopOfflineCache(res.isFromCache || res.isStale);
      setKkopCachedAt(res.cachedAt);

      if (!kkopUnsubRef.current) {
        kkopUnsubRef.current = subscribeKkopCollections((update) => {
          if (update.surfaces !== undefined) setKkopSurfaces(update.surfaces);
          if (update.configs !== undefined) setKkopConfigs(update.configs);
          if (update.versions !== undefined) setKkopVersions(update.versions);
          if (update.isFromCache !== undefined) setIsKkopOfflineCache(update.isFromCache);
          if (update.cachedAt !== undefined) setKkopCachedAt(update.cachedAt);
        });
      }
    } catch (err) {
      console.warn('Lazy load KKOP fallback ke cache lokal:', err);
      setIsKkopOfflineCache(true);
    }
  }, []);

  useEffect(() => {
    return () => {
      kkopUnsubRef.current?.();
      kkopUnsubRef.current = null;
      opZoneUnsubRef.current?.();
      opZoneUnsubRef.current = null;
    };
  }, []);

  // Weather Monitoring WIII / Soekarno-Hatta State
  const initialWeatherCache = useRef(loadWeatherOfflineCache());
  const [weatherBundle, setWeatherBundle] = useState<WeatherApiBundle | null>(
    () => initialWeatherCache.current?.bundle || null
  );
  const [weatherHistory, setWeatherHistory] = useState<WeatherObservation[]>(
    () => initialWeatherCache.current?.history || []
  );
  const [weatherThresholds, setWeatherThresholds] = useState<WeatherAlertThresholdConfig | null>(
    () => loadLocalWeatherThresholds()
  );
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [weatherAutoRefreshMinutes, setWeatherAutoRefreshMinutes] = useState<10 | 15>(() => {
    try {
      const saved = localStorage.getItem('whu_weather_refresh_mins');
      return saved === '10' ? 10 : 15;
    } catch {
      return 15;
    }
  });
  const [weatherCountdownSec, setWeatherCountdownSec] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('whu_weather_refresh_mins');
      return (saved === '10' ? 10 : 15) * 60;
    } catch {
      return 15 * 60;
    }
  });
  const weatherFetchingRef = useRef<boolean>(false);

  const mergeWeatherHistoryList = useCallback(
    (incoming: WeatherObservation[], existing: WeatherObservation[]): WeatherObservation[] => {
      const byId = new Map<string, WeatherObservation>();
      existing.forEach((item) => {
        if (item && item.id) byId.set(item.id, item);
      });
      incoming.forEach((item) => {
        if (item && item.id) byId.set(item.id, item);
      });
      return Array.from(byId.values())
        .sort((a, b) => (b.timestampIso || '').localeCompare(a.timestampIso || ''))
        .slice(0, 240);
    },
    []
  );

  const fetchLiveWeatherWiii = useCallback(
    async (force = false) => {
      if (authGateState !== 'authenticated' || !auth.currentUser) return;
      if (weatherFetchingRef.current) return;
      weatherFetchingRef.current = true;
      setWeatherLoading(true);
      try {
        const headers = await getAuthFetchHeaders({ Accept: 'application/json' });
        const res = await fetch(`/api/weather/wiii${force ? '?force=true' : ''}`, {
          headers,
        });
        const data = (await res.json().catch(() => null)) as WeatherApiBundle | null;

        if (res.ok && data && data.ok && data.current) {
          setWeatherBundle(data);
          setWeatherHistory((prev) => {
            const merged = mergeWeatherHistoryList([data.current!], prev);
            saveWeatherOfflineCache({ bundle: data, history: merged });
            return merged;
          });
          saveWeatherObservationToCloud(data.current).catch(() => {});
          if (force) {
            showToast(
              `Cuaca WIII diperbarui (${data.current.sourceDetail || data.current.source})`
            );
          }
        } else {
          const failedBundle: WeatherApiBundle = {
            ok: false,
            icao: 'WIII',
            iata: 'CGK',
            airportName: 'Soekarno-Hatta International Airport',
            location: 'Tangerang, Banten, Indonesia',
            timezone: 'Asia/Jakarta',
            fetchedAtIso: new Date().toISOString(),
            fetchedAtWib: formatWibDateTime(new Date()),
            connectionStatus: data?.connectionStatus || 'disconnected',
            primarySource: null,
            sourceLabel: data?.sourceLabel || 'Koneksi API Cuaca Terputus',
            sources: Array.isArray(data?.sources) ? data.sources : [],
            current: null,
            hourly24h: [],
            daily7d: [],
            rawMetar: null,
            rawTaf: null,
            errorMessage:
              data?.errorMessage ||
              `HTTP ${res.status}: Sumber data meteorologi WIII tidak merespons`,
          };
          setWeatherBundle(failedBundle);
          saveWeatherOfflineCache({ bundle: failedBundle });
          if (force) {
            showToast(`Gagal memperbarui cuaca WIII: ${failedBundle.errorMessage}`);
          }
        }
      } catch (err: any) {
        const errBundle: WeatherApiBundle = {
          ok: false,
          icao: 'WIII',
          iata: 'CGK',
          airportName: 'Soekarno-Hatta International Airport',
          location: 'Tangerang, Banten, Indonesia',
          timezone: 'Asia/Jakarta',
          fetchedAtIso: new Date().toISOString(),
          fetchedAtWib: formatWibDateTime(new Date()),
          connectionStatus: 'disconnected',
          primarySource: null,
          sourceLabel: 'Koneksi API Cuaca Terputus',
          sources: [],
          current: null,
          hourly24h: [],
          daily7d: [],
          rawMetar: null,
          rawTaf: null,
          errorMessage: err?.message || 'Jaringan terputus saat menghubungi server cuaca WIII',
        };
        setWeatherBundle(errBundle);
        saveWeatherOfflineCache({ bundle: errBundle });
        if (force) {
          showToast(`Koneksi cuaca WIII terputus: ${errBundle.errorMessage}`);
        }
      } finally {
        weatherFetchingRef.current = false;
        setWeatherLoading(false);
        setWeatherCountdownSec(weatherAutoRefreshMinutes * 60);
      }
    },
    [authGateState, mergeWeatherHistoryList, weatherAutoRefreshMinutes]
  );

  // Initial weather fetch & auto-refresh interval ONLY after authentication
  useEffect(() => {
    if (authGateState !== 'authenticated') return;
    fetchLiveWeatherWiii(false);

    const refreshMs = weatherAutoRefreshMinutes * 60 * 1000;
    const fetchTimer = window.setInterval(() => {
      fetchLiveWeatherWiii(false);
    }, refreshMs);

    const countdownTimer = window.setInterval(() => {
      setWeatherCountdownSec((prev) =>
        prev <= 1 ? weatherAutoRefreshMinutes * 60 : prev - 1
      );
    }, 1000);

    return () => {
      window.clearInterval(fetchTimer);
      window.clearInterval(countdownTimer);
    };
  }, [authGateState, fetchLiveWeatherWiii, weatherAutoRefreshMinutes]);

  // Cloud Firestore persistence subscriptions for weather observations & Admin thresholds ONLY after authentication
  useEffect(() => {
    if (authGateState !== 'authenticated') return;
    let active = true;
    const cachedWeather = loadWeatherOfflineCache();
    if (cachedWeather?.bundle) setWeatherBundle(cachedWeather.bundle);
    if (cachedWeather?.history?.length) {
      setWeatherHistory((prev) => mergeWeatherHistoryList(cachedWeather.history!, prev));
    }

    fetchWeatherObservationsFromCloud(240).then((items) => {
      if (!active || !items.length) return;
      setWeatherHistory((prev) => {
        const merged = mergeWeatherHistoryList(items, prev);
        saveWeatherOfflineCache({ history: merged });
        return merged;
      });
    });

    fetchWeatherThresholdsFromCloud().then((cfg) => {
      if (active && cfg) setWeatherThresholds(cfg);
    });

    const unsubObs = subscribeWeatherObservations((items) => {
      if (!active || !items.length) return;
      setWeatherHistory((prev) => mergeWeatherHistoryList(items, prev));
    });

    const unsubThresholds = subscribeWeatherThresholds((cfg) => {
      if (active && cfg) setWeatherThresholds(cfg);
    });

    return () => {
      active = false;
      unsubObs();
      unsubThresholds();
    };
  }, [authGateState, mergeWeatherHistoryList]);

  const handleChangeAutoRefreshMinutes = (mins: 10 | 15) => {
    setWeatherAutoRefreshMinutes(mins);
    setWeatherCountdownSec(mins * 60);
    try {
      localStorage.setItem('whu_weather_refresh_mins', String(mins));
    } catch {}
    showToast(`Auto-refresh cuaca WIII diatur setiap ${mins} menit.`);
  };

  const handleSaveWeatherThresholds = async (cfg: WeatherAlertThresholdConfig) => {
    if (!isAdmin) {
      showToast(`Akses Ditolak: Hanya Administrator (${ADMIN_EMAIL}) yang dapat menyimpan threshold alert cuaca.`);
      return;
    }
    const res = await saveWeatherThresholdsToCloud(cfg, Boolean(currentUser));
    setWeatherThresholds(cfg);
    recordAuditAction(
      {
        action: 'EDIT',
        module: 'weather_alert_thresholds',
        recordId: cfg.id,
        recordSummary: `Validasi Threshold Alert Cuaca WIII (SOP: ${cfg.sopReference || '-'})`,
      },
      auditActor
    ).catch(() => {});

    if (res.savedToCloud) {
      showToast('Threshold Alert Cuaca WIII berhasil disimpan dan disinkronkan ke Cloud Firestore.');
    } else {
      showToast(
        'Threshold Alert Cuaca tersimpan di perangkat ini. Masuk via Google Admin untuk sinkronisasi Cloud Firestore.'
      );
    }
  };

  const weatherAlertEvaluation = useMemo(
    () =>
      evaluateWeatherWildlifeAlert(
        weatherBundle?.current || weatherHistory[0] || null,
        weatherThresholds
      ),
    [weatherBundle, weatherHistory, weatherThresholds]
  );

  // Mobile navigation & Quick Action sheet state
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [isMobileActionSheetOpen, setIsMobileActionSheetOpen] = useState<boolean>(false);
  const [harianModalTrigger, setHarianModalTrigger] = useState<'add' | null>(null);

  // Toast Notification state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleBlockedDelete = (customMsg?: string) => {
    showToast(
      customMsg ||
        `Akses Ditolak: Menghapus laporan yang sudah terkirim atau disetujui hanya dapat dilakukan oleh Administrator. Petugas hanya dapat membatalkan/menghapus draf yang belum terkirim.`
    );
  };

  // Download Audit Log (CSV) handler for administrators
  const handleDownloadAuditLog = async () => {
    if (!isAdmin) {
      showToast('Akses Ditolak: Hanya Administrator yang berwenang mengunduh Audit Log.');
      return;
    }
    showToast('Menyiapkan berkas Audit Log dari Cloud Firestore...');
    try {
      const logs = await getAllAuditLogs(appState, isAdmin);
      const count = exportAuditLogsToCsv(logs);
      if (count > 0) {
        showToast(`Audit Log (${count} riwayat aktivitas pengguna) berhasil diunduh dalam format CSV.`);
      } else {
        showToast('Belum ada data riwayat audit untuk diekspor.');
      }
    } catch (err: any) {
      showToast('Gagal mengunduh audit log: ' + (err.message || 'Kesalahan sistem'));
    }
  };

function mergeCollection<T extends { id: string }>(
  localList: T[] = [],
  cloudList: T[] = [],
  deletedIds: Set<string> = new Set()
): T[] {
  const map = new Map<string, T>();
  // Cloud records have highest precedence
  (cloudList || []).forEach((r) => {
    if (r && r.id && (!deletedIds.has(r.id) || (r as any).tanggal === '2026-09-28')) {
      map.set(r.id, r);
    }
  });

  if (cloudList && cloudList.length > 0) {
    // Only preserve local records that are genuine unsynced items, NOT default static template mock items
    (localList || []).forEach((r) => {
      if (
        r &&
        r.id &&
        (!deletedIds.has(r.id) || (r as any).tanggal === '2026-09-28') &&
        !map.has(r.id) &&
        !/^(harian|pelumpuhan|strike|occurrence|habitat|populasi)-\d{3}$/.test(r.id) &&
        !/^pop-\d{2}$/.test(r.id)
      ) {
        map.set(r.id, r);
      }
    });
  } else {
    // Cloud is empty, preserve local list
    (localList || []).forEach((r) => {
      if (r && r.id && (!deletedIds.has(r.id) || (r as any).tanggal === '2026-09-28') && !map.has(r.id)) {
        map.set(r.id, r);
      }
    });
  }

  return Array.from(map.values());
}

  // 1. Mandatory Auth Gate & Live /users/{uid} Profile Enforcement
  useEffect(() => {
    let unsubUserDoc: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }

      setCurrentUser(user);

      if (!user) {
        lastRecordedLoginUidRef.current = null;
        setUserProfile(null);
        setAppState(createEmptyAppState());
        setAuthGateState('unauthenticated');
        return;
      }

      setAuthGateState('loading');

      // Primary Owner Bootstrap if Google account donjuanwh@gmail.com signs in before /users doc exists
      if (isOwnerEmail(user.email) && user.emailVerified) {
        try {
          await ensureOwnerBootstrapProfile(user.uid, user.email!, user.displayName);
        } catch (err) {
          console.warn('Owner bootstrap check warning:', err);
        }
      }

      const userRef = doc(db, 'users', user.uid);
      unsubUserDoc = onSnapshot(
        userRef,
        async (snap) => {
          if (!snap.exists()) {
            clearOperationalLocalCache();
            setAppState(createEmptyAppState());
            setUserProfile(null);
            setAuthGateError(
              'Akun Anda belum terdaftar pada daftar personel Pleton WHU. Hubungi Administrator.'
            );
            await signOut(auth).catch(() => {});
            return;
          }

          const profile = snap.data() as UserAccountProfile;

          if (profile.accountStatus === 'nonaktif') {
            clearOperationalLocalCache();
            setAppState(createEmptyAppState());
            setUserProfile(null);
            setAuthGateError(
              'Akun Anda berstatus nonaktif. Hubungi Administrator Pleton WHU untuk mengaktifkan kembali.'
            );
            await signOut(auth).catch(() => {});
            return;
          }

          if (isInitialPasswordExpired(profile)) {
            await lockExpiredSelfAccount(user.uid);
            clearOperationalLocalCache();
            setAppState(createEmptyAppState());
            setUserProfile(null);
            setAuthGateError(
              'Kata sandi awal Anda telah melewati batas 7 hari tanpa diganti sehingga akun dikunci otomatis. Hubungi Administrator untuk membuka kunci & mereset kata sandi.'
            );
            await signOut(auth).catch(() => {});
            return;
          }

          if (profile.accountStatus === 'terkunci') {
            clearOperationalLocalCache();
            setAppState(createEmptyAppState());
            setUserProfile(null);
            setAuthGateError(
              'Akun Anda sedang terkunci sementara atau melewati batas ganti kata sandi 7 hari. Tunggu 15 menit atau hubungi Administrator untuk membuka kunci.'
            );
            await signOut(auth).catch(() => {});
            return;
          }

          setUserProfile(profile);
          setAuthGateError(null);

          if (profile.mustChangePassword || profile.accountStatus === 'belum_diaktifkan') {
            setAuthGateState('must_change_password');
            return;
          }

          // Active verified session
          lastActivityAtRef.current = Date.now();
          setAuthGateState('authenticated');

          // Deep-link restoration respecting RBAC
          const targetTab = intendedTabRef.current;
          if (targetTab === 'petugas' && profile.role !== 'admin') {
            setCurrentTab('dashboard');
          } else {
            setCurrentTab(targetTab);
          }

          if (lastRecordedLoginUidRef.current !== user.uid) {
            lastRecordedLoginUidRef.current = user.uid;
            recordSelfLoginTimestamp(user.uid).catch(() => {});
            recordAuditAction(
              {
                action: 'LOGIN_SUCCESS',
                module: 'auth',
                recordId: user.uid,
                recordSummary: `Login berhasil (${profile.role} · ${profile.pleton} · NIK ${maskNik(profile.nik)})`,
              },
              {
                displayName: profile.nama || user.displayName || 'Personel WHU',
                email: user.email || profile.email || '',
                uid: user.uid,
              }
            ).catch(() => {});
          }
        },
        async (err) => {
          console.error('Auth profile snapshot error:', err);
          clearOperationalLocalCache();
          setAppState(createEmptyAppState());
          setUserProfile(null);
          setAuthGateError('Gagal memverifikasi profil akun di server. Silakan masuk kembali.');
          await signOut(auth).catch(() => {});
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubUserDoc) unsubUserDoc();
    };
  }, []);

  // 2. Operational Hydration & Role-Scoped Cloud Subscriptions ONLY after verified auth
  useEffect(() => {
    if (authGateState !== 'authenticated' || !userProfile) return;

    let active = true;

    hydrateFromIndexedDB().then((cachedState) => {
      if (!active || !cachedState) return;
      setAppState((prev) => {
        const restoreAttachments = (currList: any[], cachedList: any[]) => {
          if (!cachedList || cachedList.length === 0) return currList;
          const cacheMap = new Map(cachedList.map((x) => [x.id, x]));
          return currList.map((item) => {
            const fromCache = cacheMap.get(item.id);
            if (fromCache && !item.lampiran && fromCache.lampiran) {
              return { ...item, lampiran: fromCache.lampiran };
            }
            return item;
          });
        };

        return {
          ...prev,
          harian: restoreAttachments(prev.harian, cachedState.harian),
          pelumpuhan: restoreAttachments(prev.pelumpuhan, cachedState.pelumpuhan),
          strike: restoreAttachments(prev.strike, cachedState.strike),
          occurrence: restoreAttachments(prev.occurrence, cachedState.occurrence),
          habitat: restoreAttachments(prev.habitat, cachedState.habitat),
        };
      });
    });

    testConnection();

    if (userProfile.role === 'admin') {
      seedInitialDataIfNeeded(appState);
    }

    const unsubFirestore = subscribeToCollectionsScoped(
      userProfile,
      (partial) => {
        if (!active) return;
        const deletedIds = getDeletedRecordIds();
        setAppState((prev) => {
          const mergedHarian = partial.harian
            ? mergeCollection(prev.harian, partial.harian, deletedIds)
            : prev.harian.filter((r) => !deletedIds.has(r.id));
          const mergedPelumpuhan = partial.pelumpuhan
            ? mergeCollection(prev.pelumpuhan, partial.pelumpuhan, deletedIds)
            : prev.pelumpuhan.filter((r) => !deletedIds.has(r.id));
          const mergedStrike = partial.strike
            ? mergeCollection(prev.strike, partial.strike, deletedIds)
            : prev.strike.filter((r) => !deletedIds.has(r.id));
          const mergedOccurrence = partial.occurrence
            ? mergeCollection(prev.occurrence, partial.occurrence, deletedIds)
            : prev.occurrence.filter((r) => !deletedIds.has(r.id));
          const mergedHabitat = partial.habitat
            ? mergeCollection(prev.habitat, partial.habitat, deletedIds)
            : prev.habitat.filter((r) => !deletedIds.has(r.id));
          const rawMergedPopulasi = partial.populasi
            ? mergeCollection(prev.populasi, partial.populasi, deletedIds)
            : prev.populasi.filter((r) => !deletedIds.has(r.id) || r.tanggal === '2026-09-28');

          const popMapByDate = new Map<string, PopulasiBurungRecord>();
          rawMergedPopulasi.forEach((p) => {
            if (!p || !p.tanggal) return;
            if (deletedIds.has(p.id) && p.tanggal !== '2026-09-28') return;
            const normCounts = normalizePopulasiCounts(p.counts);
            if (!popMapByDate.has(p.tanggal)) {
              popMapByDate.set(p.tanggal, { ...p, counts: normCounts });
            } else {
              const existing = popMapByDate.get(p.tanggal)!;
              const mergedCounts = { ...existing.counts };
              for (const [sp, c] of Object.entries(normCounts)) {
                if (!mergedCounts[sp]) {
                  mergedCounts[sp] = { ...c };
                } else {
                  mergedCounts[sp] = {
                    malam_awal: Math.max(Number(mergedCounts[sp].malam_awal) || 0, Number(c.malam_awal) || 0) || null,
                    malam_akhir: Math.max(Number(mergedCounts[sp].malam_akhir) || 0, Number(c.malam_akhir) || 0) || null,
                    pagi_awal: Math.max(Number(mergedCounts[sp].pagi_awal) || 0, Number(c.pagi_awal) || 0) || null,
                    pagi_akhir: Math.max(Number(mergedCounts[sp].pagi_akhir) || 0, Number(c.pagi_akhir) || 0) || null,
                  };
                }
              }
              popMapByDate.set(p.tanggal, {
                ...existing,
                counts: normalizePopulasiCounts(mergedCounts),
              });
            }
          });
          const mergedPopulasi = Array.from(popMapByDate.values()).sort((a, b) =>
            (a.tanggal || '').localeCompare(b.tanggal || '')
          );
          const mergedOfficers =
            partial.officers && partial.officers.length > 0 ? partial.officers : prev.officers;

          const merged: AppState = {
            ...prev,
            harian: mergedHarian,
            pelumpuhan: mergedPelumpuhan,
            strike: mergedStrike,
            occurrence: mergedOccurrence,
            habitat: mergedHabitat,
            populasi: mergedPopulasi,
            officers: mergedOfficers,
          };
          saveAppState(merged);

          return merged;
        });
      },
      (status) => setCloudStatus(status)
    );

    const unsubOfficialReports = subscribeOfficialReportsScoped(userProfile, (items) => {
      if (!active) return;
      saveOfficialReportsLocalCache(items);
      setAppState((prev) => ({
        ...prev,
        officialReports: items,
      }));
    });

    return () => {
      active = false;
      unsubFirestore();
      unsubOfficialReports();
    };
  }, [authGateState, userProfile?.uid, userProfile?.role, userProfile?.pleton]);

  // 3. Session Inactivity Timeout (8 Hours)
  useEffect(() => {
    if (authGateState !== 'authenticated') return;

    const bumpActivity = () => {
      lastActivityAtRef.current = Date.now();
    };

    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove'];
    events.forEach((evt) => window.addEventListener(evt, bumpActivity, { passive: true }));

    const intervalId = window.setInterval(async () => {
      if (Date.now() - lastActivityAtRef.current >= AUTH_IDLE_TIMEOUT_MS) {
        if (auditActor) {
          await recordAuditAction(
            {
              action: 'SESSION_TIMEOUT',
              module: 'auth',
              recordId: auditActor.uid || 'session',
              recordSummary: 'Sesi diakhiri otomatis karena tidak aktif selama 8 jam',
            },
            auditActor
          ).catch(() => {});
        }
        clearOperationalLocalCache();
        setAppState(createEmptyAppState());
        setUserProfile(null);
        setAuthGateError(
          'Sesi Anda telah berakhir otomatis karena tidak aktif selama 8 jam. Silakan masuk kembali.'
        );
        await signOut(auth).catch(() => {});
      }
    }, 30 * 1000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, bumpActivity));
      window.clearInterval(intervalId);
    };
  }, [authGateState, auditActor]);

  // Sync state to LocalStorage
  const updateAppState = (updater: (prev: AppState) => AppState) => {
    setAppState((prev) => {
      const next = updater(prev);
      saveAppState(next);
      return next;
    });
  };

  const handleSignOut = async () => {
    try {
      if (auditActor) {
        await recordAuditAction(
          {
            action: 'LOGOUT',
            module: 'auth',
            recordId: auditActor.uid || 'session',
            recordSummary: 'Pengguna keluar dari sesi operasional WHU',
          },
          auditActor
        ).catch(() => {});
      }
      clearOperationalLocalCache();
      setAppState(createEmptyAppState());
      setUserProfile(null);
      setAuthGateError(null);
      await signOut(auth);
    } catch (err: any) {
      console.error('Sign-out error:', err);
    }
  };

  // Sync all local state to Cloud Firestore
  const handleSyncAllToCloud = useCallback(async () => {
    setCloudStatus('syncing');
    try {
      await Promise.all([
        batchSaveRecordsToCloud(COLLECTIONS.harian, appState.harian),
        batchSaveRecordsToCloud(COLLECTIONS.pelumpuhan, appState.pelumpuhan),
        batchSaveRecordsToCloud(COLLECTIONS.strike, appState.strike),
        batchSaveRecordsToCloud(COLLECTIONS.occurrence, appState.occurrence),
        batchSaveRecordsToCloud(COLLECTIONS.habitat, appState.habitat),
        batchSaveRecordsToCloud(COLLECTIONS.populasi, appState.populasi),
        batchSaveRecordsToCloud(COLLECTIONS.officers, appState.officers),
      ]);
      setCloudStatus('connected');
    } catch (err) {
      setCloudStatus('error');
      throw err;
    }
  }, [appState]);

  // Save integrated Harian & Pelumpuhan record in real time
  const handleSaveIntegratedHarianPelumpuhan = (harianRecord: KegiatanHarian, pelumpuhanData?: any) => {
    if (!harianRecord.created_by_uid && userProfile?.uid) {
      harianRecord.created_by_uid = userProfile.uid;
    }
    if (!harianRecord.created_by_nama && userProfile?.nama) {
      harianRecord.created_by_nama = userProfile.nama;
    }
    if (!harianRecord.pleton && userProfile?.pleton) {
      harianRecord.pleton = userProfile.pleton;
    }
    const harianZone = resolveRecordPrimaryZone(harianRecord, operationalZonePolygons);
    harianRecord.zone_id = harianZone.zone_id;
    harianRecord.zone_name = harianZone.zone_name;
    if (harianZone.subarea_id) harianRecord.subarea_id = harianZone.subarea_id;
    if (harianZone.subarea_name) harianRecord.subarea_name = harianZone.subarea_name;
    harianRecord.operational_category = harianZone.operational_category;
    const isEdit = (appState.harian || []).some((r) => r.id === harianRecord.id);
    let linkedPelumpuhanRecord: KegiatanPelumpuhan | null = null;
    let pelumpuhanToDeleteId: string | null = null;

    if (harianRecord.has_pelumpuhan && pelumpuhanData) {
      const pelId =
        harianRecord.pelumpuhan_id ||
        `pel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      harianRecord.pelumpuhan_id = pelId;

      const existingPel = (appState.pelumpuhan || []).find(
        (p) => p.id === pelId || p.linked_harian_id === harianRecord.id
      );

      const items: ItemSatwaPelumpuhan[] =
        pelumpuhanData.item_satwa && pelumpuhanData.item_satwa.length > 0
          ? pelumpuhanData.item_satwa.map((it) => ({
              ...it,
              jenis_satwa: normalizeSpeciesName(it.jenis_satwa || 'KUNTUL'),
              jumlah: Number(it.jumlah) || 1,
              metode: it.metode || pelumpuhanData.metode || 'Senapan Angin Berperedam 4.5mm',
              status_akhir: it.status_akhir || pelumpuhanData.status_akhir || 'Dimusnahkan / Dikubur',
            }))
          : [
              {
                jenis_satwa: normalizeSpeciesName(pelumpuhanData.jenis_satwa || 'KUNTUL'),
                jumlah: Number(pelumpuhanData.jumlah) || 1,
                metode: pelumpuhanData.metode || 'Senapan Angin Berperedam 4.5mm',
                status_akhir: pelumpuhanData.status_akhir || 'Dimusnahkan / Dikubur',
              },
            ];

      const speciesCount = items.reduce((acc, it) => acc + (Number(it.jumlah) || 1), 0);
      const speciesName = items
        .map((it) => `${it.jenis_satwa} (${it.jumlah} ekor)`)
        .join(', ');
      const actionMethod = items[0]?.metode || pelumpuhanData.metode || 'Senapan Angin Berperedam 4.5mm';
      const actionStatus = items[0]?.status_akhir || pelumpuhanData.status_akhir || 'Dimusnahkan / Dikubur';

      // Update harianRecord with full multi-species list
      harianRecord.pelumpuhan_data = {
        ...pelumpuhanData,
        item_satwa: items,
        jumlah: speciesCount,
        jenis_satwa: speciesName,
        metode: actionMethod,
        status_akhir: actionStatus,
      };

      linkedPelumpuhanRecord = {
        id: pelId,
        nomor:
          existingPel?.nomor ||
          generateAutoNumber('WLL', appState.pelumpuhan || [], harianRecord.tanggal),
        linked_harian_id: harianRecord.id,
        tanggal: harianRecord.tanggal,
        waktu: harianRecord.waktu,
        shift: harianRecord.shift,
        jenis_patroli: harianRecord.jenis_patroli,
        lokasi: harianRecord.zona,
        jenis_satwa: speciesName,
        jumlah: speciesCount,
        metode: actionMethod,
        status_akhir: actionStatus,
        item_satwa: items,
        risiko_awal_p: harianRecord.risiko_awal_p || 3,
        risiko_awal_s: harianRecord.risiko_awal_s || 3,
        risiko_awal: harianRecord.risiko_awal || '9 - Medium',
        tindak_lanjut:
          harianRecord.tindak_lanjut ||
          `Tindakan penanganan selektif / selective lethal satwa ${speciesName} menggunakan ${actionMethod}.`,
        kriteria: 'Safe Condition',
        risiko_akhir_p: harianRecord.risiko_akhir_p || 1,
        risiko_akhir_s: harianRecord.risiko_akhir_s || 2,
        risiko_akhir: harianRecord.risiko_akhir || '2 - Low',
        status: 'Closed',
        petugas: harianRecord.pic,
        pleton: harianRecord.pleton,
        created_by_uid: existingPel?.created_by_uid || harianRecord.created_by_uid || userProfile?.uid,
        created_by_nama: existingPel?.created_by_nama || harianRecord.created_by_nama || userProfile?.nama,
        zone_id: harianRecord.zone_id,
        zone_name: harianRecord.zone_name,
        subarea_id: harianRecord.subarea_id,
        subarea_name: harianRecord.subarea_name,
        operational_category: harianRecord.operational_category,
      };
    } else if (!harianRecord.has_pelumpuhan && harianRecord.pelumpuhan_id) {
      pelumpuhanToDeleteId = harianRecord.pelumpuhan_id;
      harianRecord.pelumpuhan_id = undefined;
      harianRecord.pelumpuhan_data = undefined;
    }

    let modifiedPopulasiRecord: PopulasiBurungRecord | null = null;
    updateAppState((prev) => {
      // 1. Update Harian
      const nextHarian = [...(prev.harian || [])];
      const hIdx = nextHarian.findIndex((r) => r.id === harianRecord.id);
      if (hIdx >= 0) {
        nextHarian[hIdx] = harianRecord;
      } else {
        nextHarian.unshift(harianRecord);
      }

      // 2. Update Pelumpuhan
      let nextPelumpuhan = [...(prev.pelumpuhan || [])];
      if (linkedPelumpuhanRecord) {
        const pIdx = nextPelumpuhan.findIndex(
          (p) => p.id === linkedPelumpuhanRecord!.id || p.linked_harian_id === harianRecord.id
        );
        if (pIdx >= 0) {
          nextPelumpuhan[pIdx] = linkedPelumpuhanRecord;
        } else {
          nextPelumpuhan.unshift(linkedPelumpuhanRecord);
        }
      } else if (pelumpuhanToDeleteId) {
        nextPelumpuhan = nextPelumpuhan.filter(
          (p) => p.id !== pelumpuhanToDeleteId && p.linked_harian_id !== harianRecord.id
        );
      }

      // 3. Real-Time Population Synchronization
      const popSync = syncSingleHarianToPopulasi(harianRecord, prev.populasi || []);
      modifiedPopulasiRecord = popSync.modifiedRecord;

      return {
        ...prev,
        harian: nextHarian,
        pelumpuhan: nextPelumpuhan,
        populasi: popSync.updatedPopulasi,
      };
    });

    // 3. Real-time Cloud Push
    saveRecordToCloud('harian', harianRecord).catch(console.warn);
    if (linkedPelumpuhanRecord) {
      saveRecordToCloud('pelumpuhan', linkedPelumpuhanRecord).catch(console.warn);
    } else if (pelumpuhanToDeleteId) {
      markRecordAsDeleted(pelumpuhanToDeleteId);
      deleteRecordFromCloud('pelumpuhan', pelumpuhanToDeleteId).catch(console.warn);
    }
    if (modifiedPopulasiRecord) {
      saveRecordToCloud('populasi', modifiedPopulasiRecord).catch(console.warn);
    }

    // 4. Audit Log
    recordAuditAction(
      {
        action: isEdit ? 'EDIT' : 'SAVE',
        module: 'harian',
        recordId: harianRecord.id,
        recordSummary: `${isEdit ? 'Ubah' : 'Tambah'} Laporan Harian${
          linkedPelumpuhanRecord
            ? ` (Terintegrasi Real-Time: Pelumpuhan ${linkedPelumpuhanRecord.jumlah} ekor ${linkedPelumpuhanRecord.jenis_satwa})`
            : ''
        }`,
      },
      auditActor
    );

    showToast(
      linkedPelumpuhanRecord
        ? `Laporan Harian, Tindakan Pelumpuhan (${linkedPelumpuhanRecord.jumlah} ekor), & Populasi Satwa tersinkronisasi real-time!`
        : `Laporan Harian & Populasi Satwa berhasil tersinkronisasi real-time!`
    );
  };

  // Save single record to module
  const handleSaveGenericRecord = (
    moduleKey: 'harian' | 'pelumpuhan' | 'strike' | 'occurrence' | 'habitat',
    rawRecord: any
  ) => {
    const record = {
      ...rawRecord,
      pleton: rawRecord.pleton || userProfile?.pleton || 'Pleton Alpha',
      created_by_uid: rawRecord.created_by_uid || userProfile?.uid,
      created_by_nama: rawRecord.created_by_nama || userProfile?.nama,
    };
    if (
      (moduleKey === 'habitat' || moduleKey === 'occurrence' || moduleKey === 'strike') &&
      typeof record.latitude === 'number' &&
      typeof record.longitude === 'number' &&
      !Number.isNaN(record.latitude) &&
      !Number.isNaN(record.longitude) &&
      !record.kkop_info
    ) {
      record.kkop_info = buildReportKkopMetadata(
        record.latitude,
        record.longitude,
        kkopSurfaces,
        resolveActiveKkopVersion(kkopSurfaces)
      );
    }

    const zoneAttr = resolveRecordPrimaryZone(record, operationalZonePolygons);
    record.zone_id = zoneAttr.zone_id;
    record.zone_name = zoneAttr.zone_name;
    if (zoneAttr.subarea_id) record.subarea_id = zoneAttr.subarea_id;
    if (zoneAttr.subarea_name) record.subarea_name = zoneAttr.subarea_name;
    record.operational_category = zoneAttr.operational_category;

    const list = appState[moduleKey] || [];
    const isEdit = list.some((r: any) => r.id === record.id);
    const summary =
      record.temuan ||
      record.jenis_satwa ||
      record.maskapai ||
      record.jenis ||
      record.lokasi ||
      record.nomor ||
      `Record ${record.id}`;

    let modifiedPop: PopulasiBurungRecord | null = null;
    updateAppState((prev) => {
      const currentList = [...(prev[moduleKey] || [])];
      const existingIdx = currentList.findIndex((r) => r.id === record.id);
      if (existingIdx >= 0) {
        currentList[existingIdx] = record;
      } else {
        currentList.push(record);
      }

      // If updating a pelumpuhan record that is linked to a harian record, keep harian in sync
      let nextHarian = prev.harian;
      if (moduleKey === 'pelumpuhan' && record.linked_harian_id) {
        nextHarian = (prev.harian || []).map((h) => {
          if (h.id === record.linked_harian_id) {
            return {
              ...h,
              has_pelumpuhan: true,
              pelumpuhan_id: record.id,
              pelumpuhan_data: {
                jenis_satwa: record.jenis_satwa,
                jumlah: record.jumlah,
                metode: record.metode,
                status_akhir: record.status_akhir,
                item_satwa: record.item_satwa,
              },
            };
          }
          return h;
        });
      }

      let nextPopulasi = prev.populasi;
      if (moduleKey === 'harian') {
        const popSync = syncSingleHarianToPopulasi(record, prev.populasi || []);
        nextPopulasi = popSync.updatedPopulasi;
        modifiedPop = popSync.modifiedRecord;
      }

      return {
        ...prev,
        [moduleKey]: currentList,
        harian: nextHarian,
        populasi: nextPopulasi,
      };
    });

    saveRecordToCloud(moduleKey, record).catch((err) => {
      console.warn(`Cloud save fallback for ${moduleKey}:`, err);
    });

    if (modifiedPop) {
      saveRecordToCloud('populasi', modifiedPop).catch(console.warn);
    }

    recordAuditAction(
      {
        action: isEdit ? 'EDIT' : 'SAVE',
        module: moduleKey,
        recordId: record.id,
        recordSummary: `${isEdit ? 'Ubah' : 'Tambah'} data ${moduleKey.toUpperCase()}: ${summary}`,
      },
      auditActor
    );

    showToast(`Data ${moduleKey.toUpperCase()} berhasil disimpan.`);
  };

  // Delete single record - allows user to delete if wrong (only admin can delete submitted/approved)
  const handleDeleteGenericRecord = (
    moduleKey: 'harian' | 'pelumpuhan' | 'strike' | 'occurrence' | 'habitat',
    id: string
  ) => {
    const target = (appState[moduleKey] || []).find((r: any) => r.id === id);
    if (isReportSubmittedOrApproved(target) && !isAdmin) {
      showToast(
        `Akses Ditolak: Laporan ${moduleKey.toUpperCase()} yang sudah berstatus "${target?.status || 'Selesai'}" (terkirim/disetujui) hanya dapat dihapus oleh Admin (${ADMIN_EMAIL}).`
      );
      return;
    }

    const summary = target
      ? target.temuan || target.jenis_satwa || target.maskapai || target.jenis || target.lokasi || target.nomor || id
      : id;

    markRecordAsDeleted(id);

    // Cascade delete for integrated records
    let linkedPelIdToDelete: string | null = null;
    let linkedHarIdToUnpair: string | null = null;

    if (moduleKey === 'harian') {
      const linkedPel = (appState.pelumpuhan || []).find(
        (p) => p.linked_harian_id === id || p.id === target?.pelumpuhan_id
      );
      if (linkedPel) {
        linkedPelIdToDelete = linkedPel.id;
        markRecordAsDeleted(linkedPel.id);
        deleteRecordFromCloud('pelumpuhan', linkedPel.id).catch(console.warn);
      }
    } else if (moduleKey === 'pelumpuhan') {
      const linkedHar = (appState.harian || []).find(
        (h) => h.pelumpuhan_id === id || h.id === target?.linked_harian_id
      );
      if (linkedHar) {
        linkedHarIdToUnpair = linkedHar.id;
      }
    }

    updateAppState((prev) => {
      const nextPelumpuhan = linkedPelIdToDelete
        ? (prev.pelumpuhan || []).filter((r: any) => r.id !== linkedPelIdToDelete && r.id !== id)
        : moduleKey === 'pelumpuhan'
        ? (prev.pelumpuhan || []).filter((r: any) => r.id !== id)
        : prev.pelumpuhan;

      const nextHarian = linkedHarIdToUnpair
        ? (prev.harian || []).map((h: any) => {
            if (h.id === linkedHarIdToUnpair) {
              const cleaned = { ...h, has_pelumpuhan: false, pelumpuhan_id: undefined, pelumpuhan_data: undefined };
              saveRecordToCloud('harian', cleaned).catch(console.warn);
              return cleaned;
            }
            return h;
          })
        : moduleKey === 'harian'
        ? (prev.harian || []).filter((r: any) => r.id !== id)
        : prev.harian;

      return {
        ...prev,
        [moduleKey]: (prev[moduleKey] || []).filter((r: any) => r.id !== id),
        harian: nextHarian,
        pelumpuhan: nextPelumpuhan,
      };
    });

    deleteRecordFromCloud(moduleKey, id).catch((err) => {
      console.warn(`Cloud delete fallback for ${moduleKey}:`, err);
    });

    recordAuditAction(
      {
        action: 'DELETE',
        module: moduleKey,
        recordId: id,
        recordSummary: `Hapus data ${moduleKey.toUpperCase()}: ${summary}${
          linkedPelIdToDelete ? ' (beserta data pelumpuhan terintegrasi)' : ''
        }`,
      },
      auditActor
    );

    showToast('Laporan berhasil dihapus.');
  };

  // Save Population Record
  const handleSavePopulasiRecord = (rec: PopulasiBurungRecord) => {
    const isEdit = appState.populasi.some((p) => p.id === rec.id);

    updateAppState((prev) => {
      const list = [...prev.populasi];
      const idx = list.findIndex((r) => r.id === rec.id);
      if (idx >= 0) {
        list[idx] = rec;
      } else {
        list.push(rec);
      }
      return { ...prev, populasi: list };
    });

    saveRecordToCloud('populasi', rec).catch((err) => {
      console.warn('Cloud save fallback for populasi:', err);
    });

    recordAuditAction(
      {
        action: isEdit ? 'EDIT' : 'SAVE',
        module: 'populasi',
        recordId: rec.id,
        recordSummary: `${isEdit ? 'Ubah' : 'Input'} populasi burung tanggal ${rec.tanggal}`,
      },
      auditActor
    );

    showToast('Data populasi burung berhasil disimpan.');
  };

  const handleDeletePopulasiRecord = (id: string) => {
    const target = appState.populasi.find((r) => r.id === id);
    if (isReportSubmittedOrApproved(target) && !isAdmin) {
      showToast(
        `Akses Ditolak: Data populasi burung yang sudah terkirim atau disetujui hanya dapat dihapus oleh Administrator.`
      );
      return;
    }

    markRecordAsDeleted(id);

    updateAppState((prev) => ({
      ...prev,
      populasi: prev.populasi.filter((r) => r.id !== id),
    }));

    deleteRecordFromCloud('populasi', id).catch((err) => {
      console.warn('Cloud delete fallback for populasi:', err);
    });

    recordAuditAction(
      {
        action: 'DELETE',
        module: 'populasi',
        recordId: id,
        recordSummary: `Hapus rekaman populasi burung ID: ${id}`,
      },
      auditActor
    );

    showToast('Data populasi burung berhasil dihapus.');
  };

  // Bird Population Patrol Monitoring Handlers
  const handleSavePatrolSession = (rawSession: PatrolSession) => {
    const zoneAttr = resolveRecordPrimaryZone(rawSession, operationalZonePolygons);
    const session: PatrolSession = {
      ...rawSession,
      pleton: rawSession.pleton || userProfile?.pleton || 'Pleton Alpha',
      created_by_uid: rawSession.created_by_uid || userProfile?.uid,
      created_by_nama: rawSession.created_by_nama || userProfile?.nama,
      zone_id: rawSession.zone_id || zoneAttr.zone_id,
      zone_name: rawSession.zone_name || zoneAttr.zone_name,
      subarea_id: rawSession.subarea_id || zoneAttr.subarea_id,
      subarea_name: rawSession.subarea_name || zoneAttr.subarea_name,
      operational_category: rawSession.operational_category || zoneAttr.operational_category,
    };
    updateAppState((prev) => {
      const list = [...(prev.patrolSessions || [])];
      const idx = list.findIndex((s) => s.id === session.id);
      if (idx >= 0) {
        list[idx] = session;
      } else {
        list.unshift(session);
      }
      return { ...prev, patrolSessions: list };
    });

    recordAuditAction(
      {
        action: 'SAVE',
        module: 'populasi',
        recordId: session.id,
        recordSummary: `Laporan Patroli Populasi Burung ${session.nomor_laporan} (${session.tanggal})`,
      },
      auditActor
    );
  };

  const handleDeletePatrolSession = (id: string) => {
    const target = (appState.patrolSessions || []).find((s) => s.id === id);
    if (target && isReportSubmittedOrApproved(target) && !isAdmin) {
      const statusLabel =
        target.status === 'disetujui'
          ? 'Disetujui'
          : target.status === 'menunggu_verifikasi'
          ? 'Menunggu Verifikasi (Terkirim)'
          : target.status;
      showToast(
        `Akses Ditolak: Laporan patroli ${target.nomor_laporan || ''} dengan status "${statusLabel}" hanya dapat dihapus oleh Akun Admin (${ADMIN_EMAIL}).`
      );
      return;
    }

    markRecordAsDeleted(id);
    updateAppState((prev) => ({
      ...prev,
      patrolSessions: (prev.patrolSessions || []).filter((s) => s.id !== id),
    }));

    recordAuditAction(
      {
        action: 'DELETE',
        module: 'populasi',
        recordId: id,
        recordSummary: `Hapus sesi patroli populasi burung ${target?.nomor_laporan || id}`,
      },
      auditActor
    );

    showToast('Laporan patroli burung berhasil dihapus.');
  };

  const handleSaveBirdSpecies = (species: BirdSpecies) => {
    updateAppState((prev) => {
      const list = [...(prev.birdSpecies || [])];
      const idx = list.findIndex((s) => s.id === species.id);
      if (idx >= 0) {
        list[idx] = species;
      } else {
        list.push(species);
      }
      return { ...prev, birdSpecies: list };
    });
  };

  const handleSaveMonitoringLocation = (rawLocation: MonitoringLocation) => {
    const zoneAttr = resolveRecordPrimaryZone(rawLocation, operationalZonePolygons);
    const location: MonitoringLocation = {
      ...rawLocation,
      zone_id: rawLocation.zone_id || zoneAttr.zone_id,
      zone_name: rawLocation.zone_name || zoneAttr.zone_name,
      subarea_id: rawLocation.subarea_id || zoneAttr.subarea_id,
      subarea_name: rawLocation.subarea_name || zoneAttr.subarea_name,
      operational_category: rawLocation.operational_category || zoneAttr.operational_category,
    };
    updateAppState((prev) => {
      const list = [...(prev.monitoringLocations || [])];
      const idx = list.findIndex((l) => l.id === location.id);
      if (idx >= 0) {
        list[idx] = location;
      } else {
        list.push(location);
      }
      return { ...prev, monitoringLocations: list };
    });
  };

  // One-click Re-sync of all historical and current Kegiatan Harian to Populasi Burung
  const handleSyncAllHarianToPopulasi = () => {
    let syncedSpecies = 0;
    let changedDatesCount = 0;
    updateAppState((prev) => {
      const res = syncHarianToPopulasi(prev.harian || [], prev.populasi || []);
      syncedSpecies = res.syncedSpeciesCount;
      changedDatesCount = res.changedRecords.length;
      if (res.changedRecords.length > 0) {
        batchSaveRecordsToCloud('populasi', res.changedRecords).catch(console.warn);
      }
      return {
        ...prev,
        populasi: res.updatedPopulasi,
      };
    });

    recordAuditAction(
      {
        action: 'UPDATE',
        module: 'populasi',
        recordId: 'sync-all-harian',
        recordSummary: `Sinkronisasi real-time matriks populasi dari seluruh laporan kegiatan harian (${syncedSpecies} observasi di ${changedDatesCount} tanggal).`,
      },
      auditActor
    );

    showToast(
      `Sinkronisasi real-time sukses! ${syncedSpecies} observasi satwa dari seluruh laporan kegiatan harian diselaraskan ke matriks populasi.`
    );
  };

  // One-click Re-sync of all pelumpuhan from Kegiatan Harian (e.g. Dinas Malam & Dinas Pagi)
  const handleSyncPelumpuhanFromHarian = () => {
    let syncedCount = 0;
    updateAppState((prev) => {
      const res = reconcileHarianToPelumpuhan(prev.harian || [], prev.pelumpuhan || []);
      syncedCount = res.newPelumpuhan.length;

      if (res.updatedHarian.length > 0) {
        batchSaveRecordsToCloud('harian', res.updatedHarian).catch(console.warn);
      }
      if (res.newPelumpuhan.length > 0) {
        batchSaveRecordsToCloud('pelumpuhan', res.newPelumpuhan).catch(console.warn);
      }

      let nextHarian = [...prev.harian];
      res.updatedHarian.forEach((uh) => {
        const idx = nextHarian.findIndex((h) => h.id === uh.id);
        if (idx >= 0) nextHarian[idx] = uh;
      });

      let nextPelumpuhan = [...prev.pelumpuhan];
      res.newPelumpuhan.forEach((np) => {
        const idx = nextPelumpuhan.findIndex(
          (p) => p.id === np.id || (np.linked_harian_id && p.linked_harian_id === np.linked_harian_id)
        );
        if (idx >= 0) nextPelumpuhan[idx] = np;
        else nextPelumpuhan.push(np);
      });

      return {
        ...prev,
        harian: nextHarian,
        pelumpuhan: nextPelumpuhan,
      };
    });

    recordAuditAction(
      {
        action: 'UPDATE',
        module: 'pelumpuhan',
        recordId: 'sync-all-pelumpuhan-harian',
        recordSummary: `Sinkronisasi real-time integrasi pelumpuhan dari laporan kegiatan harian (${syncedCount} tindakan diselaraskan).`,
      },
      auditActor
    );

    showToast(
      syncedCount > 0
        ? `Sinkronisasi sukses! ${syncedCount} tindakan pelumpuhan dari laporan harian berhasil diintegrasikan secara real-time.`
        : 'Seluruh data tindakan pelumpuhan dari laporan harian sudah tersinkronisasi 100%.'
    );
  };

  // Save from Auto-Input Smart Parser
  const handleSaveParsedRecords = (targetModule: string, data: any) => {
    const validModule = (['harian', 'pelumpuhan', 'strike', 'occurrence', 'habitat'].includes(
      targetModule
    )
      ? targetModule
      : 'harian') as 'harian' | 'pelumpuhan' | 'strike' | 'occurrence' | 'habitat';

    const newRecord = {
      ...data,
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      pleton: data.pleton || userProfile?.pleton || 'Pleton Alpha',
      created_by_uid: data.created_by_uid || userProfile?.uid,
      created_by_nama: data.created_by_nama || userProfile?.nama,
    };

    updateAppState((prev) => ({
      ...prev,
      [validModule]: [newRecord, ...prev[validModule]],
    }));

    saveRecordToCloud(validModule, newRecord).catch((err) => {
      console.warn(`Cloud save fallback for ${validModule}:`, err);
    });

    recordAuditAction(
      {
        action: 'SAVE',
        module: validModule,
        recordId: newRecord.id,
        recordSummary: `Input otomatis via Smart Parser ke ${validModule.toUpperCase()}`,
      },
      auditActor
    );

    showToast(`Log otomatis berhasil dimasukkan ke modul ${validModule.toUpperCase()}!`);
  };

  // Save integrated daily report across Harian, Pelumpuhan, Populasi, and Officers
  const handleSaveIntegratedReport = (result: IntegratedReportResult) => {
    let newPopEntry: any = null;
    const stampedHarian = result.kegiatanHarian
      ? {
          ...result.kegiatanHarian,
          pleton: result.kegiatanHarian.pleton || userProfile?.pleton || 'Pleton Alpha',
          created_by_uid: (result.kegiatanHarian as any).created_by_uid || userProfile?.uid,
          created_by_nama: (result.kegiatanHarian as any).created_by_nama || userProfile?.nama,
        }
      : undefined;
    const stampedPelumpuhan = (result.kegiatanPelumpuhan || []).map((p) => ({
      ...p,
      pleton: p.pleton || userProfile?.pleton || 'Pleton Alpha',
      created_by_uid: (p as any).created_by_uid || userProfile?.uid,
      created_by_nama: (p as any).created_by_nama || userProfile?.nama,
    }));

    updateAppState((prev) => {
      const nextHarian = stampedHarian
        ? [stampedHarian, ...prev.harian]
        : prev.harian;

      const nextPelumpuhan =
        stampedPelumpuhan.length > 0
          ? [...stampedPelumpuhan, ...prev.pelumpuhan]
          : prev.pelumpuhan;

      // Update Bird Population matrix
      let nextPopulasi = [...prev.populasi];
      if (result.populasiBurung && Object.keys(result.populasiBurung.speciesCounts).length > 0) {
        const { tanggal, shiftSlot, speciesCounts } = result.populasiBurung;
        let existingDayIndex = nextPopulasi.findIndex((p) => p.tanggal === tanggal);

        let dayEntry: any;
        if (existingDayIndex >= 0) {
          dayEntry = { ...nextPopulasi[existingDayIndex] };
        } else {
          dayEntry = {
            id: 'pop-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            tanggal,
            data_spesies: {},
          };
        }

        const dataSpesies = { ...(dayEntry.data_spesies || {}) };
        for (const [speciesName, count] of Object.entries(speciesCounts)) {
          const currentSp = dataSpesies[speciesName] || {
            spesies: speciesName,
            pagi_awal: 0,
            pagi_akhir: 0,
            malam_awal: 0,
            malam_akhir: 0,
            total_harian: 0,
          };
          currentSp[shiftSlot] = count;
          currentSp.total_harian = Math.max(
            currentSp.pagi_awal || 0,
            currentSp.pagi_akhir || 0,
            currentSp.malam_awal || 0,
            currentSp.malam_akhir || 0
          );
          dataSpesies[speciesName] = currentSp;
        }
        dayEntry.data_spesies = dataSpesies;
        newPopEntry = dayEntry;

        if (existingDayIndex >= 0) {
          nextPopulasi[existingDayIndex] = dayEntry;
        } else {
          nextPopulasi.push(dayEntry);
        }
      }

      return {
        ...prev,
        harian: nextHarian,
        pelumpuhan: nextPelumpuhan,
        populasi: nextPopulasi,
      };
    });

    if (stampedHarian) {
      saveRecordToCloud('harian', stampedHarian).catch(console.warn);
    }
    if (stampedPelumpuhan.length) {
      batchSaveRecordsToCloud('pelumpuhan', stampedPelumpuhan).catch(console.warn);
    }
    if (newPopEntry) {
      saveRecordToCloud('populasi', newPopEntry).catch(console.warn);
    }

    const summaryNotes: string[] = [];
    if (stampedHarian) summaryNotes.push('Kegiatan Harian');
    if (stampedPelumpuhan.length)
      summaryNotes.push(
        `${stampedPelumpuhan.reduce((s, p) => s + p.jumlah, 0)} Ekor Pelumpuhan`
      );
    if (result.populasiBurung) summaryNotes.push('Populasi Burung');
    summaryNotes.push(result.officersAndPleton.pleton);

    recordAuditAction(
      {
        action: 'SAVE',
        module: 'harian',
        recordId: stampedHarian?.id || `int-${Date.now()}`,
        recordSummary: `Input terintegrasi (${result.officersAndPleton.pleton}): ${summaryNotes.join(', ')}`,
      },
      auditActor
    );

    showToast(`Laporan terintegrasi ke 4 modul: ${summaryNotes.join(' + ')}!`);
  };

  // Batch import from Excel
  const handleBatchImportExcel = (imported: {
    harian: any[];
    pelumpuhan: any[];
    strike: any[];
    occurrence: any[];
    habitat: any[];
  }) => {
    const addIds = (items: any[]) =>
      items.map((it) => ({
        ...it,
        id: it.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        pleton: it.pleton || userProfile?.pleton || 'Pleton Alpha',
        created_by_uid: it.created_by_uid || userProfile?.uid,
        created_by_nama: it.created_by_nama || userProfile?.nama,
      }));

    const nextHarian = addIds(imported.harian);
    const nextPelumpuhan = addIds(imported.pelumpuhan);
    const nextStrike = addIds(imported.strike);
    const nextOccurrence = addIds(imported.occurrence);
    const nextHabitat = addIds(imported.habitat);

    const totalImported =
      nextHarian.length +
      nextPelumpuhan.length +
      nextStrike.length +
      nextOccurrence.length +
      nextHabitat.length;

    updateAppState((prev) => ({
      ...prev,
      harian: [...nextHarian, ...prev.harian],
      pelumpuhan: [...nextPelumpuhan, ...prev.pelumpuhan],
      strike: [...nextStrike, ...prev.strike],
      occurrence: [...nextOccurrence, ...prev.occurrence],
      habitat: [...nextHabitat, ...prev.habitat],
    }));

    batchSaveRecordsToCloud('harian', nextHarian).catch(console.warn);
    batchSaveRecordsToCloud('pelumpuhan', nextPelumpuhan).catch(console.warn);
    batchSaveRecordsToCloud('strike', nextStrike).catch(console.warn);
    batchSaveRecordsToCloud('occurrence', nextOccurrence).catch(console.warn);
    batchSaveRecordsToCloud('habitat', nextHabitat).catch(console.warn);

    recordAuditAction(
      {
        action: 'SAVE',
        module: 'harian',
        recordId: `batch-import-${Date.now()}`,
        recordSummary: `Batch import Excel: ${totalImported} data (${nextHarian.length} harian, ${nextPelumpuhan.length} pelumpuhan, ${nextStrike.length} strike)`,
      },
      auditActor
    );

    showToast('Import batch dari Excel berhasil disatukan ke sistem.');
  };

  // Apply Multi-Month Trend Records
  const handleApplyTrendRecords = (records: {
    harian?: any[];
    pelumpuhan?: any[];
    strike?: any[];
    occurrence?: any[];
    populasi?: any[];
  }) => {
    const addIds = (items: any[] = []) =>
      items.map((it) => ({
        ...it,
        id: it.id || 'trend_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        pleton: it.pleton || userProfile?.pleton || 'Pleton Alpha',
        created_by_uid: it.created_by_uid || userProfile?.uid,
        created_by_nama: it.created_by_nama || userProfile?.nama,
      }));

    const nextHarian = addIds(records.harian);
    const nextPelumpuhan = addIds(records.pelumpuhan);
    const nextStrike = addIds(records.strike);
    const nextOccurrence = addIds(records.occurrence);
    const nextPopulasi = addIds(records.populasi);

    const totalTrend =
      nextHarian.length +
      nextPelumpuhan.length +
      nextStrike.length +
      nextOccurrence.length +
      nextPopulasi.length;

    updateAppState((prev) => ({
      ...prev,
      harian: [...nextHarian, ...prev.harian],
      pelumpuhan: [...nextPelumpuhan, ...prev.pelumpuhan],
      strike: [...nextStrike, ...prev.strike],
      occurrence: [...nextOccurrence, ...prev.occurrence],
      populasi: [...nextPopulasi, ...prev.populasi],
    }));

    if (nextHarian.length) batchSaveRecordsToCloud('harian', nextHarian).catch(console.warn);
    if (nextPelumpuhan.length) batchSaveRecordsToCloud('pelumpuhan', nextPelumpuhan).catch(console.warn);
    if (nextStrike.length) batchSaveRecordsToCloud('strike', nextStrike).catch(console.warn);
    if (nextOccurrence.length) batchSaveRecordsToCloud('occurrence', nextOccurrence).catch(console.warn);
    if (nextPopulasi.length) batchSaveRecordsToCloud('populasi', nextPopulasi).catch(console.warn);

    recordAuditAction(
      {
        action: 'SAVE',
        module: 'tren-analisis',
        recordId: `trend-${Date.now()}`,
        recordSummary: `Serap ${totalTrend} data tren multi-bulan ke database dan cloud`,
      },
      auditActor
    );

    showToast('Data tren analisis berhasil diserap ke database sistem & cloud.');
  };

  // Officers Management Handlers (Admin-only)
  const handleSaveOfficer = (officer: PetugasWildlife) => {
    if (!isAdmin) {
      showToast('Akses Ditolak: Hanya Administrator yang dapat mengelola data personel Pleton.');
      return;
    }
    const current = appState.officers || DEFAULT_OFFICERS;
    const exists = current.some((o) => o.id === officer.id);

    updateAppState((prev) => {
      const list = prev.officers || DEFAULT_OFFICERS;
      const nextOfficers = exists
        ? list.map((o) => (o.id === officer.id ? officer : o))
        : [...list, officer];
      return { ...prev, officers: nextOfficers };
    });

    saveRecordToCloud('officers', officer).catch((err) => {
      console.warn('Cloud save fallback for officer:', err);
    });

    recordAuditAction(
      {
        action: exists ? 'EDIT' : 'SAVE',
        module: 'officers',
        recordId: officer.id,
        recordSummary: `${exists ? 'Ubah profil' : 'Tambah'} personel ${officer.nama} (${officer.pleton})`,
      },
      auditActor
    );

    showToast(`Data personel ${officer.nama} (${officer.pleton}) berhasil disimpan.`);
  };

  const handleDeleteOfficer = (id: string) => {
    if (!isAdmin) {
      handleBlockedDelete();
      return;
    }

    const target = (appState.officers || DEFAULT_OFFICERS).find((o) => o.id === id);

    updateAppState((prev) => {
      const current = prev.officers || DEFAULT_OFFICERS;
      return { ...prev, officers: current.filter((o) => o.id !== id) };
    });

    deleteRecordFromCloud('officers', id).catch((err) => {
      console.warn('Cloud delete fallback for officer:', err);
    });
    deleteRecordFromCloud('staff_directory', id).catch(() => {});

    recordAuditAction(
      {
        action: 'DELETE',
        module: 'officers',
        recordId: id,
        recordSummary: `Hapus personel ${target?.nama || id} (${target?.pleton || '-'})`,
      },
      auditActor
    );

    showToast('Personel berhasil dihapus dari daftar regu.');
  };

  // Reset Sample Data
  const handleResetSampleData = () => {
    if (!isAdmin) {
      showToast('Akses Ditolak: Reset data simulasi dibatasi hanya untuk Administrator.');
      return;
    }

    const initial = getInitialSampleData();
    setAppState(initial);
    saveAppState(initial);
    batchSaveRecordsToCloud('harian', initial.harian).catch(console.warn);
    batchSaveRecordsToCloud('pelumpuhan', initial.pelumpuhan).catch(console.warn);
    batchSaveRecordsToCloud('strike', initial.strike).catch(console.warn);
    batchSaveRecordsToCloud('occurrence', initial.occurrence).catch(console.warn);
    batchSaveRecordsToCloud('habitat', initial.habitat).catch(console.warn);
    batchSaveRecordsToCloud('populasi', initial.populasi).catch(console.warn);
    batchSaveRecordsToCloud('officers', initial.officers).catch(console.warn);

    recordAuditAction(
      {
        action: 'EDIT',
        module: 'settings',
        recordId: `reset-${Date.now()}`,
        recordSummary: 'Reset database seluruh modul ke data simulasi default Bandara CGK',
      },
      auditActor
    );

    showToast('Data simulasi standar Bandara CGK berhasil dimuat.');
  };

  // Export Workbook Excel
  const handleExportExcel = () => {
    try {
      const filename = exportWorkbook(appState, activeMonth);
      showToast(`Excel berhasil diunduh: ${filename}`);
    } catch (err: any) {
      console.error(err);
      showToast('Gagal mengekspor Excel: ' + (err.message || 'Error'));
    }
  };

  // Force sync / pull latest records directly from Cloud Firestore (role-scoped)
  const handleForceSyncCloud = async (): Promise<{
    success: boolean;
    counts?: Record<string, number>;
    message?: string;
  }> => {
    if (!userProfile) {
      return { success: false, message: 'Sesi belum terverifikasi.' };
    }
    try {
      const { data, counts } = await fetchAllCloudDataScoped(userProfile);
      const deletedIds = getDeletedRecordIds();

      setAppState((prev) => {
        const mergedHarian = data.harian
          ? mergeCollection(prev.harian, data.harian, deletedIds)
          : prev.harian.filter((r) => !deletedIds.has(r.id));
        const mergedPelumpuhan = data.pelumpuhan
          ? mergeCollection(prev.pelumpuhan, data.pelumpuhan, deletedIds)
          : prev.pelumpuhan.filter((r) => !deletedIds.has(r.id));
        const mergedStrike = data.strike
          ? mergeCollection(prev.strike, data.strike, deletedIds)
          : prev.strike.filter((r) => !deletedIds.has(r.id));
        const mergedOccurrence = data.occurrence
          ? mergeCollection(prev.occurrence, data.occurrence, deletedIds)
          : prev.occurrence.filter((r) => !deletedIds.has(r.id));
        const mergedHabitat = data.habitat
          ? mergeCollection(prev.habitat, data.habitat, deletedIds)
          : prev.habitat.filter((r) => !deletedIds.has(r.id));
        const mergedPopulasi = data.populasi
          ? mergeCollection(prev.populasi, data.populasi, deletedIds)
          : prev.populasi.filter((r) => !deletedIds.has(r.id));
        const mergedOfficers =
          data.officers && data.officers.length > 0 ? data.officers : prev.officers;

        const merged: AppState = {
          ...prev,
          harian: mergedHarian,
          pelumpuhan: mergedPelumpuhan,
          strike: mergedStrike,
          occurrence: mergedOccurrence,
          habitat: mergedHabitat,
          populasi: mergedPopulasi,
          officers: mergedOfficers,
        };
        saveAppState(merged);
        return merged;
      });

      const totalDocs = Object.values(counts).reduce((a, b) => a + b, 0);
      showToast(`Berhasil menarik ${totalDocs} data terbaru dari Cloud Firestore!`);

      return {
        success: true,
        counts,
        message: `Sinkronisasi sukses: ${totalDocs} dokumen aktif di Cloud (${counts.harian || 0} harian, ${counts.pelumpuhan || 0} pelumpuhan, ${counts.populasi || 0} populasi, ${counts.officers || 0} personel).`,
      };
    } catch (err: any) {
      console.error('Failed to force sync cloud:', err);
      return {
        success: false,
        message: err.message || 'Gagal sinkronisasi dengan Cloud Firestore',
      };
    }
  };

  // MANDATORY LOGIN GATE: Do not mount any operational UI or data before verified authentication
  if (authGateState === 'loading') {
    return (
      <div className="min-h-[100dvh] bg-[#F5F7F9] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#E8F7F7] border border-[#79CDD0] flex items-center justify-center shadow-xs mb-3">
          <div className="w-6 h-6 border-3 border-[#0E6B6E] border-t-transparent rounded-full animate-spin" />
        </div>
        <h1 className="font-heading text-base font-bold text-[#263238]">
          WHU Operational System
        </h1>
        <p className="text-xs text-[#64748B] mt-1">
          Memverifikasi sesi &amp; hak akses personel Bandara CGK...
        </p>
      </div>
    );
  }

  if (authGateState === 'unauthenticated' || !currentUser) {
    return (
      <LoginGateView
        externalError={authGateError}
        onLoginAuditEvent={(info) => {
          recordAuditAction(
            {
              action: info.success ? 'LOGIN_SUCCESS' : 'LOGIN_FAILED',
              module: 'auth',
              recordId: info.uid || maskNik(info.nik) || 'login-attempt',
              recordSummary: info.success
                ? `Autentikasi berhasil (${maskNik(info.nik)})`
                : `Login gagal: ${info.reason || 'NIK atau kata sandi salah'}`,
            },
            info.uid ? { displayName: 'Login Attempt', email: '', uid: info.uid } : null
          ).catch(() => {});
        }}
      />
    );
  }

  if (authGateState === 'must_change_password' && userProfile) {
    return (
      <ForcePasswordChangeView
        profile={userProfile}
        onPasswordChanged={(updated) => {
          setUserProfile(updated);
          setAuthGateState('authenticated');
          lastActivityAtRef.current = Date.now();
          recordAuditAction(
            {
              action: 'PASSWORD_CHANGE',
              module: 'auth',
              recordId: updated.uid,
              recordSummary: `Aktivasi akun & ganti sandi awal berhasil (${updated.nama} · NIK ${maskNik(updated.nik)})`,
            },
            { displayName: updated.nama, email: updated.email || '', uid: updated.uid }
          ).catch(() => {});
          showToast('Kata sandi berhasil diperbarui. Selamat bertugas!');
        }}
        onLogout={handleSignOut}
      />
    );
  }

  return (
    <div className="h-screen h-[100dvh] max-h-screen overflow-hidden bg-[var(--bg-page)] text-[var(--text-primary)] flex flex-col font-sans overscroll-none">
      {/* Top Navbar - Rigid Fixed Position (Max 56px, Single Row) */}
      <div className="flex-shrink-0 z-40 w-full">
        <Navbar
          activeMonth={activeMonth}
          onMonthChange={handleMonthChange}
          onOpenAutoInput={() => setIsAutoInputOpen(true)}
          onOpenTrendAnalysis={() => setCurrentTab('tren-analisis')}
          onExportExcel={handleExportExcel}
          onOpenPrintReport={() => setIsPrintReportOpen(true)}
          onOpenIcaoExecutive={() => setIsIcaoExecutiveOpen(true)}
          onOpenBackupModal={() => setIsBackupModalOpen(true)}
          onOpenDeviceAccess={() => setIsDeviceAccessOpen(true)}
          onOpenAuditLog={() => setIsAuditLogOpen(true)}
          onDownloadAuditLog={handleDownloadAuditLog}
          onOpenMonthlyReportJson={() => setIsMonthlyReportDraftJsonOpen(true)}
          cloudStatus={cloudStatus}
          currentUser={currentUser}
          userProfile={userProfile}
          userRole={userRole}
          isAdmin={isAdmin}
          onSignOut={handleSignOut}
          onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenKkopAdmin={() => {
            handleLazyLoadKkop();
            setIsKkopAdminOpen(true);
          }}
        />
      </div>

      {/* Field Mode Information Banner with Unique QR Code */}
      {!dismissBanner && (
        <div className="flex-shrink-0 z-30">
          <FieldModeBanner
            isAdmin={isAdmin}
            userRole={userRole}
            userPleton={userProfile?.pleton}
            onOpenDeviceAccess={() => setIsDeviceAccessOpen(true)}
            onDismiss={() => setDismissBanner(true)}
          />
        </div>
      )}

      {/* Main Layout (Sidebar + Content) */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        <Sidebar
          currentTab={currentTab}
          onTabChange={setCurrentTab}
          appState={appState}
          activeMonth={activeMonth}
          onMonthChange={setActiveMonth}
          mobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          weatherAlertLevel={weatherAlertEvaluation.level}
          isAdmin={isAdmin}
          userRole={userRole}
          userPleton={userProfile?.pleton}
          userName={userProfile?.nama}
        />

        <main ref={mainContentRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 sm:p-3.5 lg:p-4 pb-20 md:pb-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              {/* DASHBOARD TAB */}
              {currentTab === 'dashboard' && (
                <MonthlyDashboard
                  appState={appState}
                  activeMonth={activeMonth}
                  onMonthChange={handleMonthChange}
                  onSelectTab={setCurrentTab}
                  onOpenAutoInput={() => setIsAutoInputOpen(true)}
                  onExportExcel={handleExportExcel}
                  onOpenIcaoExecutive={() => setIsIcaoExecutiveOpen(true)}
                  onOpenMonthlyReportJson={() => setIsMonthlyReportDraftJsonOpen(true)}
                  kkopSurfaces={kkopSurfaces}
                  kkopConfigs={kkopConfigs}
                  isKkopOfflineCache={isKkopOfflineCache}
                  kkopCachedAt={kkopCachedAt}
                  onLazyLoadKkop={handleLazyLoadKkop}
                  onOpenKkopAdmin={() => {
                    handleLazyLoadKkop();
                    setIsKkopAdminOpen(true);
                  }}
                  operationalZonePolygons={operationalZonePolygons}
                  onOpenZoneAdmin={() => {
                    handleLazyLoadOpZones();
                    setIsZoneAdminOpen(true);
                  }}
                  onSaveHabitatRecord={(rec) => handleSaveGenericRecord('habitat', rec)}
                  onDeleteHabitatRecord={(id) => handleDeleteGenericRecord('habitat', id)}
                  isAdmin={isAdmin}
                  weatherBundle={weatherBundle}
                  weatherHistory={weatherHistory}
                  weatherThresholds={weatherThresholds}
                  onRefreshWeather={() => fetchLiveWeatherWiii(true)}
                />
              )}

              {/* 6 ZONA OPERASIONAL CGK */}
              {currentTab === 'zona-operasional' && (
                <OperationalZonesView
                  appState={{
                    ...appState,
                    operationalZonePolygons,
                    operationalZoneVersions,
                  }}
                  activeMonth={activeMonth}
                  isAdmin={isAdmin}
                  onSaveHabitatRecord={(rec) => handleSaveGenericRecord('habitat', rec)}
                  onDeleteHabitatRecord={(id) => handleDeleteGenericRecord('habitat', id)}
                  onLazyLoadKkop={handleLazyLoadKkop}
                  onOpenKkopAdmin={() => {
                    handleLazyLoadKkop();
                    setIsKkopAdminOpen(true);
                  }}
                  onOpenZoneAdmin={() => {
                    handleLazyLoadOpZones();
                    setIsZoneAdminOpen(true);
                  }}
                  isKkopOfflineCache={isKkopOfflineCache}
                  kkopCachedAt={kkopCachedAt}
                />
              )}

              {/* WEATHER MONITORING WIII */}
              {currentTab === 'weather' && (
                <WeatherMonitoringView
                  bundle={weatherBundle}
                  history={weatherHistory}
                  thresholds={weatherThresholds}
                  isLoading={weatherLoading}
                  autoRefreshMinutes={weatherAutoRefreshMinutes}
                  onChangeAutoRefreshMinutes={handleChangeAutoRefreshMinutes}
                  nextRefreshInSec={weatherCountdownSec}
                  onManualRefresh={() => fetchLiveWeatherWiii(true)}
                  onSaveThresholds={handleSaveWeatherThresholds}
                  appState={appState}
                  activeMonth={activeMonth}
                  isAdmin={isAdmin}
                  adminEmail={ADMIN_EMAIL}
                  onSelectTab={setCurrentTab}
                />
              )}

              {/* TREN ANALISIS */}
              {currentTab === 'tren-analisis' && (
                <TrendAnalysisView
                  appState={appState}
                  onApplyRecordsToState={handleApplyTrendRecords}
                  onNavigateToTab={setCurrentTab}
                  isAdmin={isAdmin}
                />
              )}

              {/* KEGIATAN HARIAN */}
              {currentTab === 'harian' && (
                <GenericModuleView
                  moduleKey="harian"
                  title="WOR — Patroli Harian Sisi Udara"
                  subTitle="Wildlife Observation Report (WOR) • Log Patroli Harian, Observasi Satwa Per Zona, dan Mitigasi Lapangan"
                  records={appState.harian}
                  allRecords={{ harian: appState.harian, pelumpuhan: appState.pelumpuhan }}
                  activeMonth={activeMonth}
                  officers={appState.officers || DEFAULT_OFFICERS}
                  isAdmin={isAdmin}
                  currentUserProfile={userProfile}
                  userRole={userRole}
                  onSaveRecord={(rec) => handleSaveGenericRecord('harian', rec)}
                  onDeleteRecord={(id) => handleDeleteGenericRecord('harian', id)}
                  onBlockedDelete={handleBlockedDelete}
                  onSaveIntegratedHarianPelumpuhan={handleSaveIntegratedHarianPelumpuhan}
                  onSyncPelumpuhanFromHarian={handleSyncPelumpuhanFromHarian}
                  initialModalAction={harianModalTrigger}
                  onClearModalAction={() => setHarianModalTrigger(null)}
                  operationalZonePolygons={operationalZonePolygons}
                />
              )}

              {/* KEGIATAN PELUMPUHAN */}
              {currentTab === 'pelumpuhan' && (
                <GenericModuleView
                  moduleKey="pelumpuhan"
                  title="WHR — Kegiatan Pelumpuhan & Relokasi Satwa"
                  subTitle="Wildlife Hazard Report (Mitigasi) • Tindakan Penangkapan, Pengamanan, dan Pemindahan Satwa Berpotensi Bahaya"
                  records={appState.pelumpuhan}
                  allRecords={{ harian: appState.harian, pelumpuhan: appState.pelumpuhan }}
                  activeMonth={activeMonth}
                  officers={appState.officers || DEFAULT_OFFICERS}
                  isAdmin={isAdmin}
                  currentUserProfile={userProfile}
                  userRole={userRole}
                  onSaveRecord={(rec) => handleSaveGenericRecord('pelumpuhan', rec)}
                  onDeleteRecord={(id) => handleDeleteGenericRecord('pelumpuhan', id)}
                  onBlockedDelete={handleBlockedDelete}
                  onSyncPelumpuhanFromHarian={handleSyncPelumpuhanFromHarian}
                  operationalZonePolygons={operationalZonePolygons}
                />
              )}

              {/* POPULASI BURUNG */}
              {currentTab === 'populasi' && (
                <BirdPopulationView
                  records={appState.populasi}
                  harianRecords={appState.harian}
                  activeMonth={activeMonth}
                  isAdmin={isAdmin}
                  verifiedUserRole={userRole}
                  currentUserName={userProfile?.nama || currentUser?.displayName || ''}
                  currentUserPleton={userProfile?.pleton || ''}
                  currentUserUid={userProfile?.uid || currentUser?.uid || ''}
                  onMonthChange={handleMonthChange}
                  onSaveRecord={handleSavePopulasiRecord}
                  onDeleteRecord={handleDeletePopulasiRecord}
                  onBlockedDelete={handleBlockedDelete}
                  onSyncAllFromHarian={handleSyncAllHarianToPopulasi}
                  patrolSessions={appState.patrolSessions}
                  birdSpecies={appState.birdSpecies}
                  monitoringLocations={appState.monitoringLocations}
                  birdAuditLogs={appState.birdAuditLogs}
                  onSavePatrolSession={handleSavePatrolSession}
                  onDeletePatrolSession={handleDeletePatrolSession}
                  onSaveBirdSpecies={handleSaveBirdSpecies}
                  onSaveMonitoringLocation={handleSaveMonitoringLocation}
                  officers={appState.officers}
                  operationalZonePolygons={operationalZonePolygons}
                />
              )}

              {/* PELAPORAN WILDLIFE STRIKE */}
              {currentTab === 'strike' && (
                <GenericModuleView
                  moduleKey="strike"
                  title="WSR — Pelaporan Investigasi Wildlife Strike"
                  subTitle="Wildlife Strike Report (WSR • Lapor Langsung) • Pencatatan Dugaan/Kejadian Strike, Bukti Forensik, Kerusakan & Verifikasi ICAO IBIS"
                  records={appState.strike}
                  activeMonth={activeMonth}
                  officers={appState.officers || DEFAULT_OFFICERS}
                  isAdmin={isAdmin}
                  currentUserProfile={userProfile}
                  userRole={userRole}
                  onSaveRecord={(rec) => handleSaveGenericRecord('strike', rec)}
                  onDeleteRecord={(id) => handleDeleteGenericRecord('strike', id)}
                  onBlockedDelete={handleBlockedDelete}
                  kkopSurfaces={kkopSurfaces}
                  kkopConfigs={kkopConfigs}
                  isKkopOfflineCache={isKkopOfflineCache}
                  kkopCachedAt={kkopCachedAt}
                  onLazyLoadKkop={handleLazyLoadKkop}
                  onOpenKkopAdmin={() => {
                    handleLazyLoadKkop();
                    setIsKkopAdminOpen(true);
                  }}
                  operationalZonePolygons={operationalZonePolygons}
                  onOpenZoneAdmin={() => {
                    handleLazyLoadOpZones();
                    setIsZoneAdminOpen(true);
                  }}
                />
              )}

              {/* WILDLIFE OCCURRENCE */}
              {currentTab === 'occurrence' && (
                <GenericModuleView
                  moduleKey="occurrence"
                  title="WHR — Wildlife Hazard Occurrence Report"
                  subTitle="Wildlife Hazard Report (Temuan Bahaya) • Laporan Pengamatan Potensi Bahaya Satwa dari ATC Tower, Pilot, atau Unit Lain"
                  records={appState.occurrence}
                  activeMonth={activeMonth}
                  officers={appState.officers || DEFAULT_OFFICERS}
                  isAdmin={isAdmin}
                  currentUserProfile={userProfile}
                  userRole={userRole}
                  onSaveRecord={(rec) => handleSaveGenericRecord('occurrence', rec)}
                  onDeleteRecord={(id) => handleDeleteGenericRecord('occurrence', id)}
                  onBlockedDelete={handleBlockedDelete}
                  kkopSurfaces={kkopSurfaces}
                  kkopConfigs={kkopConfigs}
                  isKkopOfflineCache={isKkopOfflineCache}
                  kkopCachedAt={kkopCachedAt}
                  onLazyLoadKkop={handleLazyLoadKkop}
                  onOpenKkopAdmin={() => {
                    handleLazyLoadKkop();
                    setIsKkopAdminOpen(true);
                  }}
                  operationalZonePolygons={operationalZonePolygons}
                  onOpenZoneAdmin={() => {
                    handleLazyLoadOpZones();
                    setIsZoneAdminOpen(true);
                  }}
                />
              )}

              {/* MONITORING HABITAT */}
              {currentTab === 'habitat' && (
                <GenericModuleView
                  moduleKey="habitat"
                  title="WHR — Monitoring Vegetasi & Habitat Satwa"
                  subTitle="Wildlife Hazard Report (Habitat) • Pemantauan Ketinggian Rumput, Genangan Air, Saluran Drainase, dan Sumber Pakan Satwa"
                  records={appState.habitat}
                  activeMonth={activeMonth}
                  officers={appState.officers || DEFAULT_OFFICERS}
                  isAdmin={isAdmin}
                  currentUserProfile={userProfile}
                  userRole={userRole}
                  onSaveRecord={(rec) => handleSaveGenericRecord('habitat', rec)}
                  onDeleteRecord={(id) => handleDeleteGenericRecord('habitat', id)}
                  onBlockedDelete={handleBlockedDelete}
                  kkopSurfaces={kkopSurfaces}
                  kkopConfigs={kkopConfigs}
                  isKkopOfflineCache={isKkopOfflineCache}
                  kkopCachedAt={kkopCachedAt}
                  onLazyLoadKkop={handleLazyLoadKkop}
                  onOpenKkopAdmin={() => {
                    handleLazyLoadKkop();
                    setIsKkopAdminOpen(true);
                  }}
                  operationalZonePolygons={operationalZonePolygons}
                  onOpenZoneAdmin={() => {
                    handleLazyLoadOpZones();
                    setIsZoneAdminOpen(true);
                  }}
                />
              )}

              {/* 1.4 MANAJEMEN PETUGAS & PLETON (Administrator Only) */}
              {currentTab === 'petugas' && isAdmin && (
                <OfficersView
                  officers={appState.officers || DEFAULT_OFFICERS}
                  isAdmin={isAdmin}
                  onSaveOfficer={handleSaveOfficer}
                  onDeleteOfficer={handleDeleteOfficer}
                  onBlockedDelete={handleBlockedDelete}
                  onNotify={showToast}
                />
              )}

              {/* RINGKASAN REKAPITULASI */}
              {currentTab === 'ringkasan' && (
                <MonthlySummaryView
                  appState={appState}
                  activeMonth={activeMonth}
                  onExportExcel={handleExportExcel}
                  onOpenPrintReport={() => setIsPrintReportOpen(true)}
                  onOpenIcaoExecutive={() => setIsIcaoExecutiveOpen(true)}
                  onOpenMonthlyReportJson={() => setIsMonthlyReportDraftJsonOpen(true)}
                />
              )}

              {/* LAPORAN RESMI WHU (WOR / WSR / WHR) */}
              {currentTab === 'laporan-resmi' && userProfile && (
                <OfficialReportsView
                  reports={
                    (appState.officialReports && appState.officialReports.length > 0)
                      ? appState.officialReports
                      : loadOfficialReportsLocalCache()
                  }
                  appState={appState}
                  userProfile={userProfile}
                  userRole={userRole}
                  isAdmin={isAdmin}
                  officers={appState.officers || DEFAULT_OFFICERS}
                  zoneConfigVersion={
                    operationalZoneVersions[0]?.versi_baru
                      ? `Konfigurasi Zona ${operationalZoneVersions[0].versi_baru}`
                      : 'Konfigurasi Zona v1'
                  }
                  onSaveReport={async (report: OfficialReportDocument) => {
                    await saveOfficialReportToCloud(report);
                    setAppState((prev) => {
                      const list = [...(prev.officialReports || [])];
                      const idx = list.findIndex((x) => x.id === report.id);
                      if (idx >= 0) list[idx] = report;
                      else list.unshift(report);
                      saveOfficialReportsLocalCache(list);
                      return { ...prev, officialReports: list };
                    });
                    recordAuditAction(
                      {
                        action: 'SAVE',
                        module: 'official_reports',
                        recordId: report.id,
                        recordSummary: `${report.reportType} ${report.documentNumber} (${report.status})`,
                      },
                      auditActor
                    ).catch(() => {});
                  }}
                  onDeleteReport={async (reportId: string) => {
                    await deleteOfficialReportFromCloud(reportId);
                    setAppState((prev) => {
                      const list = (prev.officialReports || []).filter((x) => x.id !== reportId);
                      saveOfficialReportsLocalCache(list);
                      return { ...prev, officialReports: list };
                    });
                    recordAuditAction(
                      {
                        action: 'DELETE',
                        module: 'official_reports',
                        recordId: reportId,
                        recordSummary: `Hapus dokumen resmi ${reportId}`,
                      },
                      auditActor
                    ).catch(() => {});
                    showToast('Dokumen resmi berhasil dihapus.');
                  }}
                  onNotify={showToast}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Auto-Input Modal (AI / Text / Excel) */}
      <AutoInputModal
        isOpen={isAutoInputOpen}
        onClose={() => setIsAutoInputOpen(false)}
        appState={appState}
        onSaveParsedRecords={handleSaveParsedRecords}
        onSaveIntegratedReport={handleSaveIntegratedReport}
        onBatchImportExcel={handleBatchImportExcel}
        onResetSampleData={handleResetSampleData}
        onOpenTrendAnalysis={() => setCurrentTab('tren-analisis')}
      />

      {/* Print Executive Report Modal */}
      <PrintReportModal
        isOpen={isPrintReportOpen}
        onClose={() => setIsPrintReportOpen(false)}
        appState={appState}
        activeMonth={activeMonth}
      />

      {/* ICAO Executive Summary PDF Modal */}
      <IcaoExecutiveModal
        isOpen={isIcaoExecutiveOpen}
        onClose={() => setIsIcaoExecutiveOpen(false)}
        appState={appState}
        activeMonth={activeMonth}
      />

      {/* Monthly Report Draft JSON (Word/PDF Integration) Modal */}
      <MonthlyReportDraftJsonModal
        isOpen={isMonthlyReportDraftJsonOpen}
        onClose={() => setIsMonthlyReportDraftJsonOpen(false)}
        appState={appState}
        activeMonth={activeMonth}
        onMonthChange={setActiveMonth}
      />

      {/* Data Backup & Restore Modal */}
      <BackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        appState={appState}
        onStateUpdated={(newState) => setAppState(newState)}
        onResetSampleData={handleResetSampleData}
        onSyncAllToCloud={handleSyncAllToCloud}
        onOpenAuditLog={() => setIsAuditLogOpen(true)}
        onDownloadAuditLog={handleDownloadAuditLog}
        cloudStatus={cloudStatus}
        isAdmin={isAdmin}
      />

      {/* Device & Mobile Multi-Access QR Code Modal */}
      <DeviceAccessModal
        isOpen={isDeviceAccessOpen}
        onClose={() => setIsDeviceAccessOpen(false)}
        cloudStatus={cloudStatus}
        onForceSyncCloud={handleForceSyncCloud}
      />

      {/* Administrator Audit Log & Security Tracking Modal */}
      <AuditLogModal
        isOpen={isAuditLogOpen}
        onClose={() => setIsAuditLogOpen(false)}
        appState={appState}
        isAdmin={isAdmin}
        currentUser={currentUser}
        onShowToast={showToast}
      />

      {/* KKOP CGK Admin Management Modal (GeoJSON Upload, Config, Version History) */}
      <KkopAdminModal
        isOpen={isKkopAdminOpen}
        onClose={() => setIsKkopAdminOpen(false)}
        isAdmin={isAdmin}
        adminActor={currentUser?.email || ADMIN_EMAIL}
        isFirebaseAdminAuthed={Boolean(currentUser)}
        surfaces={kkopSurfaces}
        configs={kkopConfigs}
        versions={kkopVersions}
        onLocalStateUpdated={(next) => {
          if (next.surfaces !== undefined) {
            setKkopSurfaces(next.surfaces);
            saveKkopOfflineCache({ surfaces: next.surfaces });
          }
          if (next.configs !== undefined) {
            setKkopConfigs(next.configs);
            saveKkopOfflineCache({ configs: next.configs });
          }
          if (next.versions !== undefined) {
            setKkopVersions(next.versions);
            saveKkopOfflineCache({ versions: next.versions });
          }
        }}
        onNotify={showToast}
      />

      {/* Operational Zone Boundaries Admin Modal (Zona 1-6 Official GeoJSON) */}
      <OperationalZoneAdminModal
        isOpen={isZoneAdminOpen}
        onClose={() => setIsZoneAdminOpen(false)}
        isAdmin={isAdmin}
        adminActor={currentUser?.email || ADMIN_EMAIL}
        isFirebaseAdminAuthed={Boolean(currentUser)}
        polygons={operationalZonePolygons}
        versions={operationalZoneVersions}
        onLocalStateUpdated={(next) => {
          if (next.polygons !== undefined) {
            setOperationalZonePolygons(next.polygons);
            saveOperationalZoneOfflineCache({ polygons: next.polygons });
          }
          if (next.versions !== undefined) {
            setOperationalZoneVersions(next.versions);
            saveOperationalZoneOfflineCache({ versions: next.versions });
          }
        }}
        onNotify={showToast}
      />

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-5 right-5 z-50 bg-white dark:bg-slate-900 text-[#263238] dark:text-slate-100 border border-[#E5E7EB] dark:border-slate-700 border-l-4 border-l-[#79CDD0] px-4 py-2.5 rounded-xl shadow-[0_6px_20px_-4px_rgba(38,50,56,0.14)] text-xs font-medium animate-in fade-in slide-in-from-bottom-3 duration-200 flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-[#79CDD0] flex-shrink-0"></span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Mobile Quick Action Sheet / Menu for Officers */}
      {isMobileActionSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#263238]/40 backdrop-blur-xs">
          <div
            className="fixed inset-0"
            onClick={() => setIsMobileActionSheetOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl shadow-2xl border border-[#E5E7EB] dark:border-slate-800 overflow-hidden z-10 animate-in slide-in-from-bottom duration-200">
            <div className="bg-[#E8F7F7] dark:bg-slate-800 text-[#263238] dark:text-white p-4 flex items-center justify-between border-b border-[#E5E7EB] dark:border-slate-700">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#79CDD0] text-[#263238] flex items-center justify-center font-bold shadow-xs">
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#263238] dark:text-white">Buat Laporan Petugas (HP)</h3>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-300">Pilih jenis formulir pelaporan cepat:</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileActionSheetOpen(false)}
                className="text-[#64748B] hover:text-[#263238] dark:hover:text-white p-1 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-2.5 max-h-[75vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setIsMobileActionSheetOpen(false);
                  setCurrentTab('harian');
                  setHarianModalTrigger('add');
                }}
                className="w-full flex items-center gap-3 p-3 rounded-xl border border-[#E5E7EB] bg-[#FFF4E5] hover:bg-[#FFE9CB] text-left transition group cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#FCB040] text-[#263238] flex items-center justify-center flex-shrink-0 shadow-xs group-hover:scale-105 transition">
                  <Zap className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="font-bold text-xs text-[#263238]">Input Cepat Temuan Satuan</span>
                  <p className="text-[11px] text-[#64748B] line-clamp-1">
                    Log 1 sesi patroli harian atau insiden satwa spesifik
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileActionSheetOpen(false);
                  setIsAutoInputOpen(true);
                }}
                className="w-full flex items-center gap-3 p-3 rounded-xl border border-[#E5E7EB] bg-[#F5F7F9] hover:bg-[#E8F7F7] text-left transition group cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#79CDD0] text-[#263238] flex items-center justify-center flex-shrink-0 shadow-xs group-hover:scale-105 transition">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="font-bold text-xs text-[#263238]">Input Otomatis (Teks / AI)</span>
                  <p className="text-[11px] text-[#64748B] line-clamp-1">
                    Salin teks WhatsApp patroli atau unggah file log
                  </p>
                </div>
              </button>

              <div className="pt-2 border-t border-[#E5E7EB] grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileActionSheetOpen(false);
                    setCurrentTab('zona-operasional');
                  }}
                  className="p-2.5 rounded-xl border border-[#79CDD0]/60 bg-[#E8F7F7]/60 hover:bg-[#E8F7F7] text-left transition cursor-pointer"
                >
                  <span className="font-bold text-xs text-[#0E6B6E] block">Peta 6 Zona CGK</span>
                  <span className="text-[10px] text-[#64748B]">Zona 1–6 &amp; Layer KKOP</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileActionSheetOpen(false);
                    setCurrentTab('weather');
                  }}
                  className="p-2.5 rounded-xl border border-[#79CDD0]/60 bg-[#E8F7F7]/60 hover:bg-[#E8F7F7] text-left transition cursor-pointer"
                >
                  <span className="font-bold text-xs text-[#0E6B6E] block">Weather WIII</span>
                  <span className="text-[10px] text-[#64748B]">Cuaca BMKG &amp; METAR/TAF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileActionSheetOpen(false);
                    setCurrentTab('populasi');
                  }}
                  className="p-2.5 rounded-xl border border-[#E5E7EB] hover:bg-[#E8F7F7] text-left transition cursor-pointer"
                >
                  <span className="font-bold text-xs text-[#263238] block">Populasi Burung</span>
                  <span className="text-[10px] text-[#64748B]">Cek / Input sensus satwa</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileActionSheetOpen(false);
                    setCurrentTab('pelumpuhan');
                  }}
                  className="p-2.5 rounded-xl border border-[#E5E7EB] hover:bg-[#FFF4E5] text-left transition cursor-pointer"
                >
                  <span className="font-bold text-xs text-[#263238] block">Pelumpuhan Satwa</span>
                  <span className="text-[10px] text-[#64748B]">Log tindakan selektif</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileActionSheetOpen(false);
                    setCurrentTab('strike');
                  }}
                  className="p-2.5 rounded-xl border border-[#E5E7EB] hover:bg-[#FFF0EE] text-left transition cursor-pointer"
                >
                  <span className="font-bold text-xs text-[#B92B1C] block">Wildlife Strike</span>
                  <span className="text-[10px] text-[#64748B]">Lapor insiden strike (WSR)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileActionSheetOpen(false);
                    setCurrentTab('habitat');
                  }}
                  className="p-2.5 rounded-xl border border-[#E5E7EB] hover:bg-[#F2F7E8] text-left transition cursor-pointer"
                >
                  <span className="font-bold text-xs text-[#4A5D0E] block">Monitoring Habitat</span>
                  <span className="text-[10px] text-[#64748B]">Vegetasi, rumput &amp; genangan</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileActionSheetOpen(false);
                    setCurrentTab('laporan-resmi');
                  }}
                  className="col-span-2 p-2.5 rounded-xl border border-[#79CDD0]/60 bg-[#E8F7F7]/60 hover:bg-[#E8F7F7] text-left transition cursor-pointer"
                >
                  <span className="font-bold text-xs text-[#0E6B6E] block">Laporan Resmi WHU (WOR · WSR · WHR)</span>
                  <span className="text-[10px] text-[#64748B]">Cetak dokumen resmi A4 &amp; validasi Department Head</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar - Rigid Fixed Position */}
      <nav
        id="mobile-bottom-nav"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-[#E5E7EB] dark:border-slate-800 text-[#64748B] dark:text-slate-400 flex items-center justify-around py-1 px-1 shadow-[0_-2px_10px_rgba(38,50,56,0.05)] safe-area-bottom pointer-events-auto overscroll-none select-none"
        aria-label="Navigasi Utama Smartphone"
      >
        <button
          type="button"
          onClick={() => {
            setCurrentTab('dashboard');
            setIsMobileMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-lg transition min-w-[56px] cursor-pointer ${
            currentTab === 'dashboard' ? 'text-[#0E6B6E] dark:text-[#79CDD0] font-bold bg-[#E8F7F7]/60' : 'text-[#64748B] hover:text-[#263238] dark:hover:text-slate-200'
          }`}
        >
          <LayoutDashboard className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] leading-tight">Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setCurrentTab('harian');
            setIsMobileMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-lg transition min-w-[56px] cursor-pointer ${
            currentTab === 'harian' ? 'text-[#0E6B6E] dark:text-[#79CDD0] font-bold bg-[#E8F7F7]/60' : 'text-[#64748B] hover:text-[#263238] dark:hover:text-slate-200'
          }`}
        >
          <Route className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] leading-tight">Patroli</span>
        </button>

        {/* Center Floating Lapor Button for quick access */}
        <button
          type="button"
          onClick={() => setIsMobileActionSheetOpen(true)}
          className="flex flex-col items-center justify-center -mt-5 bg-[#79CDD0] hover:bg-[#64BEC1] text-[#263238] font-black p-3 rounded-full shadow-md border-2 border-white dark:border-slate-900 active:scale-95 transition cursor-pointer"
          title="Buat Laporan Baru"
        >
          <Plus className="w-6 h-6 stroke-[2.8]" />
          <span className="sr-only">Buat Laporan</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setCurrentTab('populasi');
            setIsMobileMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-lg transition min-w-[56px] cursor-pointer ${
            currentTab === 'populasi' ? 'text-[#0E6B6E] dark:text-[#79CDD0] font-bold bg-[#E8F7F7]/60' : 'text-[#64748B] hover:text-[#263238] dark:hover:text-slate-200'
          }`}
        >
          <Feather className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] leading-tight">Populasi</span>
        </button>

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen((prev) => !prev)}
          className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-lg transition min-w-[56px] cursor-pointer ${
            isMobileMenuOpen ? 'text-[#0E6B6E] dark:text-[#79CDD0] font-bold bg-[#E8F7F7]/60' : 'text-[#64748B] hover:text-[#263238] dark:hover:text-slate-200'
          }`}
        >
          <Menu className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] leading-tight">Menu</span>
        </button>
      </nav>
    </div>
  );
}


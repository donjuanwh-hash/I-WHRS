import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { sanitizeForFirestore } from './firestoreService';
import {
  WeatherAlertThresholdConfig,
  WeatherApiBundle,
  WeatherObservation,
} from '../types';

export const WEATHER_COLLECTIONS = {
  observations: 'weather_observations',
  thresholds: 'weather_alert_thresholds',
} as const;

export const DEFAULT_THRESHOLD_DOC_ID = 'wiii_cgk_default';

const WEATHER_OFFLINE_CACHE_KEY = 'whu_wiii_weather_cache_v1';
const WEATHER_THRESHOLD_CACHE_KEY = 'whu_wiii_weather_threshold_v1';

export interface WeatherOfflineCachePayload {
  bundle: WeatherApiBundle | null;
  history: WeatherObservation[];
  cachedAtIso: string;
}

export function loadWeatherOfflineCache(): WeatherOfflineCachePayload | null {
  try {
    const raw = localStorage.getItem(WEATHER_OFFLINE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      bundle: parsed.bundle || null,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      cachedAtIso: parsed.cachedAtIso || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveWeatherOfflineCache(payload: Partial<WeatherOfflineCachePayload>): void {
  try {
    const existing = loadWeatherOfflineCache() || {
      bundle: null,
      history: [],
      cachedAtIso: new Date().toISOString(),
    };
    const mergedHistory = payload.history
      ? payload.history.slice(0, 240)
      : existing.history;

    const next: WeatherOfflineCachePayload = {
      bundle: payload.bundle !== undefined ? payload.bundle : existing.bundle,
      history: mergedHistory,
      cachedAtIso: payload.cachedAtIso || new Date().toISOString(),
    };
    localStorage.setItem(WEATHER_OFFLINE_CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

export function loadLocalWeatherThresholds(): WeatherAlertThresholdConfig | null {
  try {
    const raw = localStorage.getItem(WEATHER_THRESHOLD_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WeatherAlertThresholdConfig;
  } catch {
    return null;
  }
}

export function saveLocalWeatherThresholds(cfg: WeatherAlertThresholdConfig): void {
  try {
    localStorage.setItem(WEATHER_THRESHOLD_CACHE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

/**
 * Strip fields not in Firestore rules whitelist to keep writes deterministic & schema-compliant
 */
function toFirestoreWeatherDoc(obs: WeatherObservation): Record<string, any> {
  return sanitizeForFirestore({
    id: obs.id,
    icao: 'WIII',
    iata: 'CGK',
    airportName: obs.airportName || 'Soekarno-Hatta International Airport',
    location: obs.location || 'Tangerang, Banten, Indonesia',
    timezone: 'Asia/Jakarta',
    timestampIso: obs.timestampIso,
    observedAtWib: obs.observedAtWib,
    fetchedAtIso: obs.fetchedAtIso,
    fetchedAtWib: obs.fetchedAtWib,
    temperatureC: obs.temperatureC,
    dewpointC: obs.dewpointC ?? null,
    humidityPct: obs.humidityPct,
    windSpeedKt: obs.windSpeedKt,
    windDirectionDeg: obs.windDirectionDeg,
    windDirectionCardinal: obs.windDirectionCardinal || 'VRB',
    windGustKt: obs.windGustKt,
    rainfallMm: obs.rainfallMm,
    visibilityM: obs.visibilityM,
    visibilityKm: obs.visibilityKm,
    cloudCoveragePct: obs.cloudCoveragePct,
    cloudOktas: obs.cloudOktas,
    pressureHpa: obs.pressureHpa,
    weatherCondition: String(obs.weatherCondition || '-').slice(0, 160),
    weatherDescriptionId: String(obs.weatherDescriptionId || '-').slice(0, 160),
    thunderstorm: Boolean(obs.thunderstorm),
    source: obs.source,
    sourceDetail: String(obs.sourceDetail || obs.source).slice(0, 160),
    rawMetar: obs.rawMetar ? String(obs.rawMetar).slice(0, 400) : null,
    rawTaf: obs.rawTaf ? String(obs.rawTaf).slice(0, 800) : null,
    connectionStatus: obs.connectionStatus,
    recordedBy: obs.recordedBy ? String(obs.recordedBy).slice(0, 120) : 'system-auto',
  });
}

export async function saveWeatherObservationToCloud(obs: WeatherObservation): Promise<boolean> {
  if (!obs || !obs.id) return false;
  const path = `${WEATHER_COLLECTIONS.observations}/${obs.id}`;
  try {
    const docRef = doc(db, WEATHER_COLLECTIONS.observations, obs.id);
    await setDoc(docRef, toFirestoreWeatherDoc(obs), { merge: true });
    return true;
  } catch (error) {
    console.warn(`Firestore weather observation save skipped (${path}):`, error);
    return false;
  }
}

export async function fetchWeatherObservationsFromCloud(
  maxItems: number = 240
): Promise<WeatherObservation[]> {
  const path = WEATHER_COLLECTIONS.observations;
  try {
    const q = query(
      collection(db, WEATHER_COLLECTIONS.observations),
      orderBy('timestampIso', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WeatherObservation);
  } catch (error) {
    console.warn(`Failed to fetch ${path}, falling back to local cache:`, error);
    return loadWeatherOfflineCache()?.history || [];
  }
}

export function subscribeWeatherObservations(
  onUpdate: (items: WeatherObservation[]) => void,
  onError?: (err: unknown) => void,
  maxItems: number = 240
): () => void {
  const path = WEATHER_COLLECTIONS.observations;
  try {
    const q = query(
      collection(db, WEATHER_COLLECTIONS.observations),
      orderBy('timestampIso', 'desc'),
      limit(maxItems)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => d.data() as WeatherObservation);
        onUpdate(items);
        if (items.length > 0) {
          saveWeatherOfflineCache({ history: items });
        }
      },
      (error) => {
        console.warn(`Weather onSnapshot notice for ${path}:`, error);
        onError?.(error);
      }
    );
  } catch (err) {
    console.warn('Could not subscribe to weather_observations:', err);
    return () => {};
  }
}

export async function fetchWeatherThresholdsFromCloud(): Promise<WeatherAlertThresholdConfig | null> {
  const path = `${WEATHER_COLLECTIONS.thresholds}/${DEFAULT_THRESHOLD_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, WEATHER_COLLECTIONS.thresholds, DEFAULT_THRESHOLD_DOC_ID));
    if (snap.exists()) {
      const cfg = snap.data() as WeatherAlertThresholdConfig;
      saveLocalWeatherThresholds(cfg);
      return cfg;
    }
    return loadLocalWeatherThresholds();
  } catch (error) {
    console.warn(`Could not read ${path}, using local cache if present:`, error);
    return loadLocalWeatherThresholds();
  }
}

export function subscribeWeatherThresholds(
  onUpdate: (cfg: WeatherAlertThresholdConfig | null) => void
): () => void {
  try {
    const docRef = doc(db, WEATHER_COLLECTIONS.thresholds, DEFAULT_THRESHOLD_DOC_ID);
    return onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const cfg = snap.data() as WeatherAlertThresholdConfig;
          saveLocalWeatherThresholds(cfg);
          onUpdate(cfg);
        }
      },
      (error) => {
        console.warn('Weather threshold subscription notice:', error);
      }
    );
  } catch {
    return () => {};
  }
}

export async function saveWeatherThresholdsToCloud(
  config: WeatherAlertThresholdConfig,
  isFirebaseAdminAuthed: boolean
): Promise<{ savedToCloud: boolean; savedLocally: boolean }> {
  saveLocalWeatherThresholds(config);
  if (!isFirebaseAdminAuthed) {
    return { savedToCloud: false, savedLocally: true };
  }
  const path = `${WEATHER_COLLECTIONS.thresholds}/${config.id || DEFAULT_THRESHOLD_DOC_ID}`;
  try {
    const docRef = doc(db, WEATHER_COLLECTIONS.thresholds, config.id || DEFAULT_THRESHOLD_DOC_ID);
    const payload = sanitizeForFirestore({
      id: config.id || DEFAULT_THRESHOLD_DOC_ID,
      windSpeedWarningKt: Number(config.windSpeedWarningKt),
      windSpeedAlertKt: Number(config.windSpeedAlertKt),
      windGustWarningKt: Number(config.windGustWarningKt),
      windGustAlertKt: Number(config.windGustAlertKt),
      rainfallWarningMm: Number(config.rainfallWarningMm),
      rainfallAlertMm: Number(config.rainfallAlertMm),
      visibilityWarningM: Number(config.visibilityWarningM),
      visibilityAlertM: Number(config.visibilityAlertM),
      tempHighWarningC: Number(config.tempHighWarningC),
      tempHighAlertC: Number(config.tempHighAlertC),
      humidityHighWarningPct: Number(config.humidityHighWarningPct),
      thunderstormAlert: Boolean(config.thunderstormAlert),
      isValidated: Boolean(config.isValidated),
      validatedByAdmin: String(config.validatedByAdmin || '').slice(0, 128),
      validatedAt: String(config.validatedAt || '').slice(0, 64),
      sopReference: String(config.sopReference || '').slice(0, 200),
      notes: String(config.notes || '').slice(0, 500),
      updatedAt: config.updatedAt || new Date().toISOString(),
    });
    await setDoc(docRef, payload, { merge: true });
    return { savedToCloud: true, savedLocally: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return { savedToCloud: false, savedLocally: true };
  }
}

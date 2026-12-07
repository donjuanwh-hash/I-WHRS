import { TrendAnalysisResult } from '../types';
import { idbGet, idbSet } from './idbStorage';

const TREND_STORAGE_PREFIX = 'cgk_wildlife_trend_result_v2_';
const ACTIVE_YEAR_KEY = 'cgk_wildlife_trend_active_year_v2';
const IDB_TREND_PREFIX = 'trend_analysis_data_v2_';

/**
 * Loads the last viewed/analyzed year from localStorage, defaulting to 2026.
 */
export function loadLastSelectedTrendYear(): number {
  try {
    const raw = localStorage.getItem(ACTIVE_YEAR_KEY);
    if (raw) {
      const parsed = parseInt(raw, 10);
      if (!isNaN(parsed) && parsed >= 2020 && parsed <= 2035) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read error
  }
  return 2026;
}

/**
 * Persists the currently selected trend year to localStorage.
 */
export function saveLastSelectedTrendYear(year: number): void {
  try {
    localStorage.setItem(ACTIVE_YEAR_KEY, String(year));
  } catch {
    // Ignore storage write error
  }
}

/**
 * Synchronously loads trend analysis data from localStorage cache for immediate render.
 */
export function loadTrendAnalysisFromLocalStorage(year: number): TrendAnalysisResult | null {
  try {
    const key = `${TREND_STORAGE_PREFIX}${year}`;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.monthlyData) && parsed.monthlyData.length > 0) {
      return parsed as TrendAnalysisResult;
    }
  } catch (err) {
    console.warn(`[TrendStorage] Error loading trend data from localStorage for year ${year}:`, err);
  }
  return null;
}

/**
 * Asynchronously loads trend analysis from IndexedDB (preserves full attachments and logs).
 */
export async function loadTrendAnalysisFromIndexedDB(year: number): Promise<TrendAnalysisResult | null> {
  try {
    const idbKey = `${IDB_TREND_PREFIX}${year}`;
    const data = await idbGet<TrendAnalysisResult>(idbKey);
    if (data && Array.isArray(data.monthlyData) && data.monthlyData.length > 0) {
      return data;
    }
  } catch (err) {
    console.warn(`[TrendStorage] Error reading trend data from IndexedDB for year ${year}:`, err);
  }
  return null;
}

/**
 * Saves trend analysis data permanently across localStorage and IndexedDB.
 * This ensures uploaded PDF analysis results remain completely intact across page refreshes and restarts.
 */
export async function saveTrendAnalysisPermanently(year: number, data: TrendAnalysisResult): Promise<void> {
  // 1. Save to IndexedDB with large storage quota
  try {
    const idbKey = `${IDB_TREND_PREFIX}${year}`;
    await idbSet(idbKey, data);
  } catch (err) {
    console.warn(`[TrendStorage] Error saving to IndexedDB for year ${year}:`, err);
  }

  // 2. Save fast-boot cache to localStorage with error handling for quota safety
  try {
    const key = `${TREND_STORAGE_PREFIX}${year}`;
    const raw = JSON.stringify(data);
    localStorage.setItem(key, raw);
  } catch (err) {
    console.warn(`[TrendStorage] LocalStorage quota limit for trend year ${year}, attempting sanitized cache:`, err);
    try {
      // If quota exceeded, trim any huge raw base64 or debug logs for localStorage
      const trimmed: TrendAnalysisResult = {
        ...data,
        extractedRecords: data.extractedRecords
          ? {
              harian: (data.extractedRecords.harian || []).map((r) => ({ ...r, lampiran: null })),
              pelumpuhan: (data.extractedRecords.pelumpuhan || []).map((r) => ({ ...r, lampiran: null })),
              strike: (data.extractedRecords.strike || []).map((r) => ({ ...r, lampiran: null })),
              occurrence: (data.extractedRecords.occurrence || []).map((r) => ({ ...r, lampiran: null })),
              populasi: data.extractedRecords.populasi || [],
            }
          : undefined,
      };
      localStorage.setItem(`${TREND_STORAGE_PREFIX}${year}`, JSON.stringify(trimmed));
    } catch {
      // Even if localStorage fails, IndexedDB retains the complete dataset safely
    }
  }

  // 3. Update active year
  saveLastSelectedTrendYear(year);
}

/**
 * Deletes custom saved trend data for a specific year (resets to system baseline).
 */
export async function clearSavedTrendAnalysis(year: number): Promise<void> {
  try {
    localStorage.removeItem(`${TREND_STORAGE_PREFIX}${year}`);
  } catch {}

  try {
    const idbKey = `${IDB_TREND_PREFIX}${year}`;
    await idbSet(idbKey, null);
  } catch {}
}

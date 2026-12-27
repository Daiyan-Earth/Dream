import {
  GameSettings,
  GENERATOR_VERSION,
  SAVE_SCHEMA_VERSION,
  SaveGame,
  Season,
  SEASONS,
  ShareParams,
  WEATHERS,
} from '../types';
import { normalizeSeed } from '../world/rng';

const DB_NAME = 'painted-valley-db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const SAVE_KEY = 'active-save';
const SETTINGS_KEY = 'painted-valley-settings';

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'balanced',
  masterVolume: 0.7,
  ambienceVolume: 0.75,
  effectsVolume: 0.8,
  muted: false,
  sensitivity: 1.0,
  invertY: false,
  reducedMotion: false,
  showCompass: true,
  runToggle: false,
};

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function validateSaveGame(raw: unknown): SaveGame | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<SaveGame>;
  if (typeof s.schemaVersion !== 'number' || s.schemaVersion !== SAVE_SCHEMA_VERSION) return null;
  if (typeof s.seed !== 'number' || !Number.isFinite(s.seed)) return null;
  if (!s.traveler || typeof s.traveler.x !== 'number' || typeof s.traveler.z !== 'number') return null;
  if (!s.bike || typeof s.bike.x !== 'number' || typeof s.bike.z !== 'number') return null;
  if (!s.environment || !SEASONS.includes(s.environment.season as Season)) return null;

  const weather = WEATHERS.includes(s.environment.weather) ? s.environment.weather : 'clear';
  const hour = Number.isFinite(s.environment.hour) ? ((s.environment.hour % 24) + 24) % 24 : 16;
  const day = Number.isFinite(s.environment.day) ? Math.max(0, Math.min(2, Math.floor(s.environment.day))) : 0;

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    generatorVersion: typeof s.generatorVersion === 'number' ? s.generatorVersion : GENERATOR_VERSION,
    seed: normalizeSeed(s.seed),
    traveler: {
      x: s.traveler.x,
      y: Number.isFinite(s.traveler.y) ? s.traveler.y : 0,
      z: s.traveler.z,
      yaw: Number.isFinite(s.traveler.yaw) ? s.traveler.yaw : Math.PI,
      mode: s.traveler.mode === 'bike' || s.traveler.mode === 'sitting' ? s.traveler.mode : 'foot',
      seatId: typeof s.traveler.seatId === 'string' ? s.traveler.seatId : null,
      lastSafeX: Number.isFinite(s.traveler.lastSafeX) ? s.traveler.lastSafeX : s.traveler.x,
      lastSafeY: Number.isFinite(s.traveler.lastSafeY) ? s.traveler.lastSafeY : s.traveler.y,
      lastSafeZ: Number.isFinite(s.traveler.lastSafeZ) ? s.traveler.lastSafeZ : s.traveler.z,
      lastSafeYaw: Number.isFinite(s.traveler.lastSafeYaw) ? s.traveler.lastSafeYaw : s.traveler.yaw,
    },
    bike: {
      x: s.bike.x,
      y: Number.isFinite(s.bike.y) ? s.bike.y : 0,
      z: s.bike.z,
      yaw: Number.isFinite(s.bike.yaw) ? s.bike.yaw : 0,
    },
    environment: {
      season: s.environment.season,
      day,
      hour,
      weather,
      clockFrozen: Boolean(s.environment.clockFrozen),
      auroraPreview: Boolean(s.environment.auroraPreview),
    },
    settings: sanitizeSettings(s.settings),
    updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
  };
}

export async function loadSaveGame(): Promise<{ save: SaveGame | null; storageAvailable: boolean }> {
  try {
    const db = await openDb();
    if (db) {
      const result = await new Promise<unknown>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });
      db.close();
      const valid = validateSaveGame(result);
      if (valid) return { save: valid, storageAvailable: true };
    }
  } catch {
    // Fall back to localStorage
  }

  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const valid = validateSaveGame(JSON.parse(raw));
      return { save: valid, storageAvailable: true };
    }
    return { save: null, storageAvailable: true };
  } catch {
    return { save: null, storageAvailable: false };
  }
}

export async function writeSaveGame(save: SaveGame): Promise<boolean> {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(save.settings));
  } catch {
    // Ignore storage block
  }
  try {
    const db = await openDb();
    if (db) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(save, SAVE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    }
  } catch {
    // Fall back to localStorage
  }
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

function sanitizeSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const s = raw as Partial<GameSettings>;
  const quality = s.quality === 'low' || s.quality === 'balanced' || s.quality === 'high' ? s.quality : DEFAULT_SETTINGS.quality;
  const num = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
  return {
    quality,
    masterVolume: num(s.masterVolume, 0, 1, DEFAULT_SETTINGS.masterVolume),
    ambienceVolume: num(s.ambienceVolume, 0, 1, DEFAULT_SETTINGS.ambienceVolume),
    effectsVolume: num(s.effectsVolume, 0, 1, DEFAULT_SETTINGS.effectsVolume),
    muted: Boolean(s.muted ?? DEFAULT_SETTINGS.muted),
    sensitivity: num(s.sensitivity, 0.4, 2.0, DEFAULT_SETTINGS.sensitivity),
    invertY: Boolean(s.invertY ?? DEFAULT_SETTINGS.invertY),
    reducedMotion: Boolean(s.reducedMotion ?? DEFAULT_SETTINGS.reducedMotion),
    showCompass: s.showCompass !== undefined ? Boolean(s.showCompass) : DEFAULT_SETTINGS.showCompass,
    runToggle: Boolean(s.runToggle ?? DEFAULT_SETTINGS.runToggle),
  };
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return sanitizeSettings(JSON.parse(raw));
    }
  } catch {
    // Ignore
  }
  return { ...DEFAULT_SETTINGS };
}

export function parseShareParams(search: string): {
  params: ShareParams | null;
  error: string | null;
} {
  if (!search || search.length <= 1) return { params: null, error: null };
  const qs = new URLSearchParams(search);
  if (!qs.has('seed') && !qs.has('v') && !qs.has('season') && !qs.has('hour')) {
    return { params: null, error: null };
  }

  const vRaw = qs.get('v') ?? '1';
  const version = Number(vRaw);
  if (!Number.isInteger(version) || version !== 1) {
    return { params: null, error: 'Unsupported shared valley link version.' };
  }

  const seedRaw = qs.get('seed') ?? '2718';
  if (!/^\d{1,10}$/.test(seedRaw)) {
    return { params: null, error: 'Invalid valley seed in shared link.' };
  }
  const seedNum = Number(seedRaw);
  if (!Number.isFinite(seedNum) || seedNum < 0 || seedNum > 4294967295) {
    return { params: null, error: 'Valley seed must be between 0 and 4294967295.' };
  }

  const seasonRaw = (qs.get('season') ?? 'autumn').toLowerCase();
  if (!SEASONS.includes(seasonRaw as Season)) {
    return { params: null, error: 'Invalid season in shared link.' };
  }

  const hourRaw = qs.get('hour') ?? '16';
  const hour = Number(hourRaw);
  if (!Number.isFinite(hour) || hour < 0 || hour >= 24) {
    return { params: null, error: 'Hour in shared link must be between 0 and 24.' };
  }

  return {
    params: {
      version: 1,
      seed: normalizeSeed(seedNum),
      season: seasonRaw as Season,
      hour,
    },
    error: null,
  };
}

export function buildShareUrl(seed: number, season: Season, hour: number): string {
  const base = window.location.origin + window.location.pathname;
  const h = Math.round((((hour % 24) + 24) % 24) * 10) / 10;
  const qs = new URLSearchParams({
    v: '1',
    seed: String(normalizeSeed(seed)),
    season,
    hour: String(h),
  });
  return `${base}?${qs.toString()}`;
}

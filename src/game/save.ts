/**
 * Save/load. One slot per mode, with a checksum so a truncated or tampered
 * save is rejected instead of loading half a game.
 *
 * Storage backends:
 *  - browser: localStorage (synchronous, survives reload)
 *  - Capacitor: Filesystem (JSON file in the app's data dir), used when the
 *    native plugin is present. Requests are async, so callers get a Promise.
 *
 * The checksum is FNV-1a over a canonical (key-sorted) JSON string. Sorting
 * means key order from JSON.parse never changes the hash.
 */

import { emptyMaterials, type GameState } from './state';
import { normalizeCityMap } from './cityMap';
import { normalizeStore } from './materials';

export const SAVE_VERSION = 6;
export const SAVE_KEY_PREFIX = 'empire-ledger.save.';
/** 15 manual slots per mode, plus slot 0 which every mode autosaves into. */
export const SLOT_COUNT = 15;
export const AUTOSAVE_SLOT = 0;

/**
 * Backfill anything a save written by an older build is missing. Kept here (not
 * in the scenes) so every load path normalizes identically.
 */
export function normalizeState(state: GameState): GameState {
  for (const city of Object.values(state.cities)) {
    city.map = normalizeCityMap(city.map);
    city.materials = normalizeStore(city.materials ?? emptyMaterials());
    if (!city.deposits) city.deposits = {};
  }
  if (typeof state.researchPoints !== 'number' || !Number.isFinite(state.researchPoints)) {
    state.researchPoints = 0;
  }
  if (typeof state.researchIncome !== 'number' || !Number.isFinite(state.researchIncome)) {
    state.researchIncome = 0;
  }
  if (!Array.isArray(state.craftQueue)) state.craftQueue = [];
  return state;
}

export interface SaveEnvelope {
  version: number;
  savedAt: string;
  checksum: string;
  state: GameState;
}

/** Stable stringify: object keys sorted, arrays kept in order. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

/** FNV-1a 32-bit over UTF-16 code units, hex padded to 8 chars. */
export function checksum(state: unknown): string {
  const text = canonicalJson(state);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function makeEnvelope(state: GameState, now = new Date()): SaveEnvelope {
  return {
    version: SAVE_VERSION,
    savedAt: now.toISOString(),
    checksum: checksum(state),
    state,
  };
}

export interface LoadResult {
  ok: boolean;
  state?: GameState;
  reason?: string;
}

/** Parses and verifies an envelope. Pure, so it is easy to unit test. */
export function parseEnvelope(raw: string): LoadResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'Save file is not valid JSON' };
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, reason: 'Save file is empty' };
  const env = parsed as Partial<SaveEnvelope>;
  if (typeof env.checksum !== 'string' || !env.state) {
    return { ok: false, reason: 'Save file is missing its checksum or state' };
  }
  if (env.version !== SAVE_VERSION) {
    return { ok: false, reason: `Save version ${String(env.version)} is not supported` };
  }
  const state = env.state as GameState;
  if (state.version !== 6) {
    return { ok: false, reason: `Game state version ${String(state.version)} is not supported` };
  }
  const actual = checksum(state);
  if (actual !== env.checksum) {
    return { ok: false, reason: 'Save checksum does not match (file may be corrupted)' };
  }
  normalizeState(state);
  return { ok: true, state };
}

// ------------------------------------------------------------ storage layer

export interface SaveBackend {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/**
 * Our own native plugin writes to the user-visible /storage/emulated/0/Empire
 * folder. Capacitor's Filesystem plugin cannot reach public storage, so it is
 * deliberately not used for saves.
 */
interface EmpireStoragePlugin {
  write(opts: { key: string; data: string }): Promise<{ path: string }>;
  read(opts: { key: string }): Promise<{ data: string; path: string } | null>;
  remove(opts: { key: string }): Promise<void>;
  location(): Promise<{ public: boolean; path: string; needsPermission: boolean }>;
  requestAccess(): Promise<void>;
}

function nativeStorage(): EmpireStoragePlugin | null {
  const cap = (globalThis as {
    Capacitor?: { isNative?: boolean; Plugins?: Record<string, unknown> };
  }).Capacitor;
  if (!cap?.isNative) return null;
  return (cap.Plugins?.EmpireStorage as EmpireStoragePlugin | undefined) ?? null;
}

/** Slot 0 is the legacy/autosave key so saves written before slots still load. */
export function keyFor(mode: string, slot = AUTOSAVE_SLOT): string {
  const safe = Math.max(0, Math.min(SLOT_COUNT, Math.round(slot)));
  return safe === 0 ? `${SAVE_KEY_PREFIX}${mode}` : `${SAVE_KEY_PREFIX}${mode}.${safe}`;
}

export function browserBackend(): SaveBackend {
  return {
    async read(key) {
      try {
        return globalThis.localStorage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    async write(key, value) {
      globalThis.localStorage?.setItem(key, value);
    },
    async remove(key) {
      globalThis.localStorage?.removeItem(key);
    },
  };
}

export function capacitorBackend(): SaveBackend | null {
  const fs = nativeStorage();
  if (!fs) return null;
  return {
    async read(key) {
      try {
        const res = await fs.read({ key });
        return res?.data ?? null;
      } catch {
        return null;
      }
    },
    async write(key, value) {
      await fs.write({ key, data: value });
    },
    async remove(key) {
      try {
        await fs.remove({ key });
      } catch {
        // Already gone.
      }
    },
  };
}

/** Where saves are stored, for display in the UI. Null off-device. */
export async function saveLocation(): Promise<{ path: string; isPublic: boolean; needsPermission: boolean } | null> {
  const fs = nativeStorage();
  if (!fs) return null;
  try {
    const loc = await fs.location();
    return { path: loc.path, isPublic: loc.public, needsPermission: loc.needsPermission };
  } catch {
    return null;
  }
}

/** True when running inside the Android shell. */
export function isNative(): boolean {
  return nativeStorage() !== null;
}

/** Asks Android for "All files access" so saves reach the public Empire folder. */
export async function requestSaveAccess(): Promise<void> {
  await nativeStorage()?.requestAccess();
}

/** Raw key helpers, shared with Story Mode's campaign snapshots. */
export async function readRaw(key: string): Promise<string | null> {
  const native = capacitorBackend();
  if (native) {
    const raw = await native.read(key);
    if (raw) return raw;
  }
  return browserBackend().read(key);
}

export async function writeRaw(key: string, value: string): Promise<void> {
  await browserBackend().write(key, value);
  const native = capacitorBackend();
  if (native) {
    try {
      await native.write(key, value);
    } catch {
      // localStorage remains authoritative.
    }
  }
}

export async function removeRaw(key: string): Promise<void> {
  await browserBackend().remove(key);
  const native = capacitorBackend();
  if (native) await native.remove(key);
}

/** Writes to both localStorage and native Filesystem when available. */
export async function saveGame(
  state: GameState,
  mode: string,
  slot = AUTOSAVE_SLOT,
): Promise<{ ok: boolean; checksum: string }> {
  const envelope = makeEnvelope(state);
  const json = JSON.stringify(envelope);
  const key = keyFor(mode, slot);
  await browserBackend().write(key, json);
  const native = capacitorBackend();
  if (native) {
    try {
      await native.write(key, json);
    } catch {
      // The localStorage copy is still authoritative; log via caller if needed.
    }
  }
  return { ok: true, checksum: envelope.checksum };
}

export async function loadGame(mode: string, slot = AUTOSAVE_SLOT): Promise<LoadResult> {
  const key = keyFor(mode, slot);
  const native = capacitorBackend();
  if (native) {
    const raw = await native.read(key);
    if (raw) return parseEnvelope(raw);
  }
  const raw = await browserBackend().read(key);
  if (!raw) return { ok: false, reason: 'No save in this slot' };
  return parseEnvelope(raw);
}

export async function hasSave(mode: string, slot = AUTOSAVE_SLOT): Promise<boolean> {
  const key = keyFor(mode, slot);
  const native = capacitorBackend();
  if (native) {
    const raw = await native.read(key);
    if (raw) return true;
  }
  return (await browserBackend().read(key)) !== null;
}

export async function clearSave(mode: string, slot?: number): Promise<void> {
  const slots = slot === undefined ? Array.from({ length: SLOT_COUNT + 1 }, (_, i) => i) : [slot];
  const native = capacitorBackend();
  for (const s of slots) {
    const key = keyFor(mode, s);
    await browserBackend().remove(key);
    if (native) await native.remove(key);
  }
}

/** One row in the Load Game list. Empty slots have `filled: false`. */
export interface SaveSlot {
  slot: number;
  filled: boolean;
  savedAt: string | null;
  turn: number;
  date: { year: number; season: number } | null;
  playerName: string;
  mode: string;
  summary: string;
}

/** Reads every slot for a mode and describes it without exposing the state. */
export async function listSaves(mode: string): Promise<SaveSlot[]> {
  const out: SaveSlot[] = [];
  for (let slot = 0; slot <= SLOT_COUNT; slot++) {
    const key = keyFor(mode, slot);
    let raw = await capacitorBackend()?.read(key).catch(() => null) ?? null;
    if (!raw) raw = await browserBackend().read(key);
    if (!raw) {
      out.push({ slot, filled: false, savedAt: null, turn: 0, date: null, playerName: '', mode, summary: '' });
      continue;
    }
    let env: Partial<SaveEnvelope> | null = null;
    try {
      env = JSON.parse(raw) as Partial<SaveEnvelope>;
    } catch {
      env = null;
    }
    const state = env?.state;
    out.push({
      slot,
      filled: Boolean(state),
      savedAt: typeof env?.savedAt === 'string' ? env.savedAt : null,
      turn: state?.turn ?? 0,
      date: state?.date ? { year: state.date.year, season: state.date.season } : null,
      playerName: state?.player?.name ?? '',
      mode,
      summary: state ? `Turn ${state.turn} · ${state.mode === 'story' ? 'Story' : 'Free Play'}` : '',
    });
  }
  return out;
}

/** Reads the most recent filled slot, preferring the autosave. */
export async function latestSaveSlot(mode: string): Promise<number | null> {
  const slots = await listSaves(mode);
  const filled = slots.filter((s) => s.filled);
  if (!filled.length) return null;
  if (filled.some((s) => s.slot === AUTOSAVE_SLOT)) return AUTOSAVE_SLOT;
  filled.sort((a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? ''));
  return filled[0]!.slot;
}

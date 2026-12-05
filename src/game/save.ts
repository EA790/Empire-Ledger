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

import type { GameState } from './state';

export const SAVE_VERSION = 5;
export const SAVE_KEY_PREFIX = 'empire-ledger.save.';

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
  if (state.version !== 5) {
    return { ok: false, reason: `Game state version ${String(state.version)} is not supported` };
  }
  const actual = checksum(state);
  if (actual !== env.checksum) {
    return { ok: false, reason: 'Save checksum does not match (file may be corrupted)' };
  }
  return { ok: true, state };
}

// ------------------------------------------------------------ storage layer

export interface SaveBackend {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

interface NativeFilesystem {
  writeFile(opts: { path: string; data: string; directory: string; encoding: string }): Promise<unknown>;
  readFile(opts: { path: string; directory: string; encoding: string }): Promise<{ data: string }>;
  deleteFile(opts: { path: string; directory: string }): Promise<void>;
}

function nativeFilesystem(): NativeFilesystem | null {
  const cap = (globalThis as { Capacitor?: { isNative?: boolean; Plugins?: Record<string, unknown> } })
    .Capacitor;
  if (!cap?.isNative) return null;
  return (cap.Plugins?.Filesystem as NativeFilesystem | undefined) ?? null;
}

export function keyFor(mode: string): string {
  return `${SAVE_KEY_PREFIX}${mode}`;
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
  const fs = nativeFilesystem();
  if (!fs) return null;
  return {
    async read(key) {
      try {
        const res = await fs.readFile({ path: `${key}.json`, directory: 'DATA', encoding: 'utf8' });
        return res.data;
      } catch {
        return null;
      }
    },
    async write(key, value) {
      await fs.writeFile({ path: `${key}.json`, directory: 'DATA', data: value, encoding: 'utf8' });
    },
    async remove(key) {
      try {
        await fs.deleteFile({ path: `${key}.json`, directory: 'DATA' });
      } catch {
        // Already gone.
      }
    },
  };
}

/** Writes to both localStorage and native Filesystem when available. */
export async function saveGame(state: GameState, mode: string): Promise<{ ok: boolean; checksum: string }> {
  const envelope = makeEnvelope(state);
  const json = JSON.stringify(envelope);
  const key = keyFor(mode);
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

export async function loadGame(mode: string): Promise<LoadResult> {
  const key = keyFor(mode);
  const native = capacitorBackend();
  if (native) {
    const raw = await native.read(key);
    if (raw) return parseEnvelope(raw);
  }
  const raw = await browserBackend().read(key);
  if (!raw) return { ok: false, reason: 'No save in this slot' };
  return parseEnvelope(raw);
}

export async function hasSave(mode: string): Promise<boolean> {
  const key = keyFor(mode);
  const native = capacitorBackend();
  if (native) {
    const raw = await native.read(key);
    if (raw) return true;
  }
  return (await browserBackend().read(key)) !== null;
}

export async function clearSave(mode: string): Promise<void> {
  const key = keyFor(mode);
  await browserBackend().remove(key);
  const native = capacitorBackend();
  if (native) await native.remove(key);
}

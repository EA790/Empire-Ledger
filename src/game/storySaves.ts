/**
 * Story Mode snapshots.
 *
 * A story run is not a GameState: it is a set of authored campaign runs keyed
 * by figure. It still gets the same 15-slot grammar as Free Play, with slot 0
 * as the autosave, so the Load menu can treat both modes the same way.
 *
 * Snapshots are checksummed with the save module's canonical hashing, which
 * means a truncated write is rejected instead of resuming mid-sentence.
 */

import { canonicalJson, checksum, readRaw, removeRaw, writeRaw, SLOT_COUNT, AUTOSAVE_SLOT } from './save';
import type { CampaignRun } from './campaign';

const STORY_KEY = 'empire-ledger.story.';
const STORY_VERSION = 1;

export interface StorySnapshot {
  runs: Record<string, CampaignRun>;
  lastCharacter: string | null;
}

interface StoryEnvelope extends StorySnapshot {
  version: number;
  savedAt: string;
  checksum: string;
}

export interface StorySlotInfo {
  slot: number;
  filled: boolean;
  savedAt: string | null;
  figures: number;
  chapter: number;
  title: string;
}

export function storyKey(slot: number): string {
  const safe = Math.max(0, Math.min(SLOT_COUNT, Math.round(slot)));
  return safe === 0 ? `${STORY_KEY}auto` : `${STORY_KEY}${safe}`;
}

export async function saveStory(
  slot: number,
  snapshot: StorySnapshot,
): Promise<{ ok: boolean }> {
  const payload = { runs: snapshot.runs, lastCharacter: snapshot.lastCharacter };
  const env: StoryEnvelope = {
    version: STORY_VERSION,
    savedAt: new Date().toISOString(),
    checksum: checksum(payload),
    ...payload,
  };
  await writeRaw(storyKey(slot), JSON.stringify(env));
  return { ok: true };
}

export async function loadStory(slot: number): Promise<StorySnapshot | null> {
  const raw = await readRaw(storyKey(slot));
  if (!raw) return null;
  let env: Partial<StoryEnvelope>;
  try {
    env = JSON.parse(raw) as Partial<StoryEnvelope>;
  } catch {
    return null;
  }
  if (env.version !== STORY_VERSION || !env.runs) return null;
  if (checksum({ runs: env.runs, lastCharacter: env.lastCharacter ?? null }) !== env.checksum) {
    return null;
  }
  return { runs: env.runs, lastCharacter: env.lastCharacter ?? null };
}

export async function listStorySlots(): Promise<StorySlotInfo[]> {
  const out: StorySlotInfo[] = [];
  for (let slot = 0; slot <= SLOT_COUNT; slot++) {
    const raw = await readRaw(storyKey(slot));
    if (!raw) {
      out.push({ slot, filled: false, savedAt: null, figures: 0, chapter: 0, title: '' });
      continue;
    }
    try {
      const env = JSON.parse(raw) as Partial<StoryEnvelope>;
      const runs = env.runs ?? {};
      const entries = Object.entries(runs);
      const last = env.lastCharacter ? runs[env.lastCharacter] : entries[0]?.[1];
      out.push({
        slot,
        filled: entries.length > 0,
        savedAt: typeof env.savedAt === 'string' ? env.savedAt : null,
        figures: entries.length,
        chapter: last ? last.index : 0,
        title: env.lastCharacter ?? entries[0]?.[0] ?? '',
      });
    } catch {
      out.push({ slot, filled: false, savedAt: null, figures: 0, chapter: 0, title: '' });
    }
  }
  return out;
}

export async function clearStory(slot: number): Promise<void> {
  await removeRaw(storyKey(slot));
}

export { STORY_KEY, AUTOSAVE_SLOT, SLOT_COUNT };
void canonicalJson;

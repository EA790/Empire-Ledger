/**
 * Free Play founder names.
 *
 * Three parts, because a person in a chronicle is written that way: given name,
 * a middle name you may leave out, and a house name that carries to the map and
 * the save list. Story Mode never touches this — those lives already have names.
 *
 * Sanitising lives here rather than in the scene so the rules can be tested
 * without a canvas: letters (including accents), spaces, hyphens and
 * apostrophes only, with a hard length cap.
 */

export interface FounderName {
  first: string;
  /** Optional. An empty string is valid and simply omitted when displayed. */
  middle: string;
  last: string;
}

export const NAME_MAX = { first: 18, middle: 18, last: 20 } as const;

export function emptyName(): FounderName {
  return { first: '', middle: '', last: '' };
}

/**
 * Strip anything that does not belong in a name. Runs on every keystroke, so it
 * must be idempotent: sanitising an already-clean value returns it unchanged.
 */
export function sanitizeNamePart(raw: string, max: number): string {
  const cleaned = raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}' -]/gu, '')
    .replace(/\s+/g, ' ')
    .replace(/^\s+/, '');
  return cleaned.slice(0, max);
}

/** Title-case a committed part: "alexander" -> "Alexander", "de la cruz" kept. */
export function titleNamePart(raw: string): string {
  const lower = raw.toLocaleLowerCase();
  return lower.replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toLocaleUpperCase());
}

/** Apply the per-part caps and trimming to a whole name. */
export function normalizeName(name: FounderName): FounderName {
  return {
    first: sanitizeNamePart(name.first, NAME_MAX.first).trim(),
    middle: sanitizeNamePart(name.middle, NAME_MAX.middle).trim(),
    last: sanitizeNamePart(name.last, NAME_MAX.last).trim(),
  };
}

/** First and last are required; the middle name is a choice. */
export function isNameComplete(name: FounderName): boolean {
  const n = normalizeName(name);
  return n.first.length > 0 && n.last.length > 0;
}

/** "Ada Lovelace" or "Ada Byron Lovelace" — never with a double space. */
export function formatName(name: FounderName): string {
  const n = normalizeName(name);
  return [n.first, n.middle, n.last].filter((part) => part.length > 0).join(' ');
}

/**
 * A short form for headers and slots: the given name, or the house name when a
 * player only filled that in.
 */
export function shortName(name: FounderName): string {
  const n = normalizeName(name);
  return n.first || n.last || 'Founder';
}

/** The house name, used where a realm is named after its founder. */
export function houseName(name: FounderName): string {
  const n = normalizeName(name);
  return n.last || n.first || '';
}

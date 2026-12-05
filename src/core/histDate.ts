/**
 * HistDate — historical calendar used by the whole simulation.
 *
 * Rules (see DECISIONS.md):
 *  - year is an integer, negative = BCE, positive = CE. There is NO year 0.
 *  - season is 0..3 (Spring, Summer, Autumn, Winter).
 *  - JS Date is never used for historical years.
 *
 * Internally a date maps to an "absolute season" index that is strictly
 * monotonic across the BCE/CE boundary:
 *    -1 Spring -> -4, -1 Winter -> -1, 1 Spring -> 0, 1 Winter -> 3
 */

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
export type Season = 0 | 1 | 2 | 3;

export interface HistDate {
  readonly year: number;
  readonly season: Season;
}

export const SEASON_NAMES: readonly string[] = SEASONS;
export const SEASONS_PER_YEAR = 4;

export class HistDateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HistDateError';
  }
}

function assertInteger(n: number, label: string): void {
  if (!Number.isInteger(n)) throw new HistDateError(`${label} must be an integer, got ${n}`);
}

export function isValidYear(year: number): boolean {
  return Number.isInteger(year) && year !== 0;
}

export function makeDate(year: number, season: number): HistDate {
  assertInteger(year, 'year');
  if (year === 0) throw new HistDateError('Year 0 does not exist; use -1 (1 BCE) or 1 (1 CE)');
  if (!Number.isInteger(season) || season < 0 || season > 3) {
    throw new HistDateError(`season must be 0..3, got ${season}`);
  }
  return { year, season: season as Season };
}

/** Year as an ordinal without a BCE/CE gap: -1 -> -1, 1 -> 0, 2 -> 1. */
export function yearIndex(year: number): number {
  if (!isValidYear(year)) throw new HistDateError(`invalid year ${year}`);
  return year < 0 ? year : year - 1;
}

/** Inverse of yearIndex. */
export function yearFromIndex(index: number): number {
  assertInteger(index, 'yearIndex');
  return index < 0 ? index : index + 1;
}

export function toAbsoluteSeason(d: HistDate): number {
  return yearIndex(d.year) * SEASONS_PER_YEAR + d.season;
}

export function fromAbsoluteSeason(abs: number): HistDate {
  assertInteger(abs, 'absolute season');
  const yi = Math.floor(abs / SEASONS_PER_YEAR);
  const season = ((abs % SEASONS_PER_YEAR) + SEASONS_PER_YEAR) % SEASONS_PER_YEAR;
  return { year: yearFromIndex(yi), season: season as Season };
}

export function addSeasons(d: HistDate, count: number): HistDate {
  assertInteger(count, 'season count');
  return fromAbsoluteSeason(toAbsoluteSeason(d) + count);
}

/** Adds whole years; season is preserved. Leap-free by design. */
export function addYears(d: HistDate, count: number): HistDate {
  assertInteger(count, 'year count');
  return addSeasons(d, count * SEASONS_PER_YEAR);
}

/** Negative if a is earlier than b, 0 if equal, positive if later. */
export function compare(a: HistDate, b: HistDate): number {
  return toAbsoluteSeason(a) - toAbsoluteSeason(b);
}

export function equals(a: HistDate, b: HistDate): boolean {
  return a.year === b.year && a.season === b.season;
}

export function isBefore(a: HistDate, b: HistDate): boolean {
  return compare(a, b) < 0;
}

export function seasonName(d: HistDate): string {
  return SEASONS[d.season];
}

export function eraLabel(year: number): 'BCE' | 'CE' {
  return year < 0 ? 'BCE' : 'CE';
}

/** "325 BCE · Summer" */
export function format(d: HistDate): string {
  return `${Math.abs(d.year)} ${eraLabel(d.year)} · ${seasonName(d)}`;
}

/** Compact machine form used in JSON: "325BCE-S2" */
export function toKey(d: HistDate): string {
  return `${Math.abs(d.year)}${eraLabel(d.year)}-S${d.season}`;
}

const SEASON_LOOKUP = new Map<string, Season>([
  ['spring', 0],
  ['summer', 1],
  ['autumn', 2],
  ['fall', 2],
  ['winter', 3],
]);

/**
 * Accepts "325 BCE · Summer", "325 bc summer", "325BCE-S2",
 * "44 BCE", "1162 CE · Autumn", "1162" (defaults to Spring).
 */
export function parse(input: string): HistDate {
  const raw = input.trim();
  if (!raw) throw new HistDateError('empty date string');

  const key = /^(?<y>\d+)\s*(?<era>BCE|BC|CE|AD)\s*-?\s*S(?<s>[0-3])$/i.exec(raw);
  if (key?.groups) {
    const year = Number(key.groups.y ?? '');
    const era = (key.groups.era ?? '').toUpperCase();
    const signed = era.startsWith('B') ? -year : year;
    return makeDate(signed, Number(key.groups.s));
  }

  const m = /^(?<y>\d+)\s*(?<era>BCE|BC|CE|AD)?(?<rest>.*)$/i.exec(raw);
  if (!m?.groups) throw new HistDateError(`Cannot parse date "${input}"`);

  const year = Number(m.groups.y ?? '');
  const era = m.groups.era?.toUpperCase();
  if (!era && year === 0) throw new HistDateError('Year 0 does not exist');
  const signed = era === 'BCE' || era === 'BC' ? -year : year;

  const rest = (m.groups.rest ?? '').replace(/^[\s·,./-]+/, '').trim();
  let season: Season = 0;
  let matchedSeason = rest === '';
  if (rest) {
    for (const [name, idx] of SEASON_LOOKUP) {
      if (rest.toLowerCase().startsWith(name)) {
        season = idx;
        matchedSeason = true;
        break;
      }
    }
  }
  if (!matchedSeason) throw new HistDateError(`Unknown season "${rest}" in "${input}"`);
  return makeDate(signed, season);
}

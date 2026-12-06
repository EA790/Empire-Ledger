/**
 * Historical political geography.
 *
 * data/historical_borders.json holds snapshots of who held what, in years.
 * A snapshot is a floor, not an era: asking for 334 BCE walks back to the
 * latest snapshot at or before that year, so every start date — slider or
 * story chapter — lands on a real political map instead of empty land.
 *
 * The player's civ never appears here. Their realm starts with nothing and is
 * grown by founding cities, which is the game.
 */

import { z } from 'zod';

const YearMap = z.record(z.string(), z.array(z.string()));

export const HistoricalBordersSchema = z.strictObject({
  version: z.literal(1),
  note: z.string(),
  civs: z.record(
    z.string(),
    z.strictObject({
      name: z.string().min(1),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      capital: z.string().min(1),
    }),
  ),
  snapshots: z
    .array(
      z.strictObject({
        /** Earliest year this snapshot describes; -334 is 334 BCE. */
        from: z.number().int(),
        label: z.string().min(1),
        ownership: YearMap,
      }),
    )
    .min(1),
});

export type HistoricalBorders = z.infer<typeof HistoricalBordersSchema>;
export type HistoricalCiv = HistoricalBorders['civs'][string];
export type HistoricalSnapshot = HistoricalBorders['snapshots'][number];

export interface HistoricalMap {
  /** Owner civ id per region, or null for unclaimed land. */
  owners: Record<string, string | null>;
  /** Which snapshot supplied the map. */
  snapshot: HistoricalSnapshot;
  /** The civs that actually hold land in this snapshot, in file order. */
  active: string[];
}

/** Latest snapshot at or before `year`. Older than the first snapshot -> first. */
export function snapshotFor(borders: HistoricalBorders, year: number): HistoricalSnapshot {
  const y = year === 0 ? 1 : year;
  let chosen = borders.snapshots[0]!;
  for (const s of borders.snapshots) {
    if (s.from <= y) chosen = s;
    else break;
  }
  return chosen;
}

/**
 * Resolve the political map for a year.
 *
 * A region claimed twice in one snapshot keeps the first claim; authoring is
 * ordered, so whoever is listed first wins, which makes overlaps visible in
 * review rather than silent.
 */
export function historicalMap(
  borders: HistoricalBorders,
  year: number,
  regionIds: ReadonlyArray<string>,
): HistoricalMap {
  const snapshot = snapshotFor(borders, year);
  const owners: Record<string, string | null> = {};
  for (const id of regionIds) owners[id] = null;

  for (const [civId, regions] of Object.entries(snapshot.ownership)) {
    for (const regionId of regions) {
      if (!(regionId in owners)) continue;
      if (owners[regionId] === null) owners[regionId] = civId;
    }
  }

  const active = Object.keys(snapshot.ownership).filter((civId) =>
    Object.values(owners).includes(civId),
  );
  return { owners, snapshot, active };
}

/** Colour + name for a civ in the historical file, with a readable fallback. */
export function historicalCiv(borders: HistoricalBorders, civId: string): HistoricalCiv {
  return (
    borders.civs[civId] ?? {
      name: civId.charAt(0).toUpperCase() + civId.slice(1),
      color: '#8f7a5c',
      capital: '',
    }
  );
}

/** Every civ that appears anywhere in the file, merged over the live civ table. */
export function historicalCivIds(borders: HistoricalBorders): string[] {
  return Object.keys(borders.civs);
}

/**
 * Owned regions grouped by civ, for one border pass per colour. The caller
 * supplies the colour table so this module stays pure data.
 */
export function ownershipByCiv(
  borderMap: HistoricalMap,
  colorOf: (civId: string) => string,
): Array<{ civId: string; color: string; regions: string[] }> {
  const groups = new Map<string, string[]>();
  for (const [regionId, civId] of Object.entries(borderMap.owners)) {
    if (!civId) continue;
    const list = groups.get(civId) ?? [];
    list.push(regionId);
    groups.set(civId, list);
  }
  return [...groups.entries()].map(([civId, regions]) => ({ civId, color: colorOf(civId), regions }));
}

/**
 * Free Play character creation: 10 talents, 25 traits, and the endings they
 * unlock.
 *
 * Story Mode does not use any of this: a historical figure's name and stats are
 * fixed, and the player only chooses what that life does (see game/profiles.ts).
 * Free Play is the sandbox where you build a person, so the sheet lives here.
 *
 * Everything is pure data + pure functions so the sheet, the save file and the
 * tests all agree on what "Genius + Wise" means.
 */

export type StatKey = 'smart' | 'looks' | 'happiness' | 'sadness' | 'fitness';
export type ModKey = StatKey | 'influence' | 'coin';

export const STAT_KEYS: readonly StatKey[] = [
  'smart',
  'looks',
  'happiness',
  'sadness',
  'fitness',
] as const;

export const STAT_LABELS: Record<StatKey, string> = {
  smart: 'Smart',
  looks: 'Looks',
  happiness: 'Happiness',
  sadness: 'Sadness',
  fitness: 'Fitness',
};

/** Influence and coin are resources, but a talent can bend them too. */
export const MOD_LABELS: Record<ModKey, string> = {
  ...STAT_LABELS,
  influence: 'Influence',
  coin: 'Coin',
};

export type Mods = Partial<Record<ModKey, number>>;

export interface Talent {
  id: string;
  name: string;
  blurb: string;
  mods: Mods;
}

export interface Trait {
  id: string;
  name: string;
  blurb: string;
  mods: Mods;
}

export interface CharacterStats {
  smart: number;
  looks: number;
  happiness: number;
  sadness: number;
  fitness: number;
}

export interface CharacterSheet {
  talent: string | null;
  traits: string[];
  /** Base stats before the talent and traits are applied. */
  base: CharacterStats;
  /** Base resources the talent's influence/coin mods add to. */
  resources: { influence: number; coin: number };
}

export const TALENT_CHOICES = 1;
export const TRAIT_CHOICES = 5;
export const MAX_TRAITS = TRAIT_CHOICES;

export const BASE_STATS: Readonly<CharacterStats> = {
  smart: 45,
  looks: 45,
  happiness: 50,
  sadness: 20,
  fitness: 45,
};

export const BASE_RESOURCES = { influence: 0, coin: 40 } as const;

export const TALENTS: readonly Talent[] = [
  {
    id: 'born-leader',
    name: 'Born Leader',
    blurb: 'People fall in behind you before you have explained why. The body pays for the voice.',
    mods: { influence: 2, fitness: -1, looks: 1 },
  },
  {
    id: 'genius',
    name: 'Genius',
    blurb: 'You see the shape of a problem three moves before the room does. Books before mirrors.',
    mods: { smart: 3, looks: -1 },
  },
  {
    id: 'beauty',
    name: 'Beauty',
    blurb: 'Doors open before you knock. Fewer of them lead to a library.',
    mods: { looks: 3, smart: -1, happiness: 1 },
  },
  {
    id: 'athlete',
    name: 'Athlete',
    blurb: 'A body built for the long march. Restlessness makes an ordinary room unbearable.',
    mods: { fitness: 3, smart: -1, happiness: 1 },
  },
  {
    id: 'stoic',
    name: 'Stoic',
    blurb: 'You have already imagined the worst, so it arrives quietly. Joy is quieter too.',
    mods: { sadness: -2, happiness: 1, fitness: 1 },
  },
  {
    id: 'charmer',
    name: 'Charmer',
    blurb: 'You make strangers feel chosen. The effort is invisible until the evening ends.',
    mods: { looks: 2, happiness: 1, fitness: -1 },
  },
  {
    id: 'merchant',
    name: "Merchant's Eye",
    blurb: 'You price a cart by the sixth step. Nothing is ever merely given to you.',
    mods: { coin: 2, smart: 2, looks: -1 },
  },
  {
    id: 'zealot',
    name: 'Zealot',
    blurb: 'Certainty is a kind of armour. It does not leave much room inside.',
    mods: { influence: 2, fitness: 1, happiness: -2, smart: -1 },
  },
  {
    id: 'scholar',
    name: 'Scholar',
    blurb: 'You would rather be right than liked, and you usually are. Neither is restful.',
    mods: { smart: 2, happiness: -1, fitness: -1 },
  },
  {
    id: 'survivor',
    name: 'Survivor',
    blurb: 'You have outlived something that should have finished you, and you remember it daily.',
    mods: { fitness: 2, sadness: 1, looks: -1, happiness: 1 },
  },
] as const;

export const TRAITS: readonly Trait[] = [
  { id: 'brave', name: 'Brave', blurb: 'You step forward when the line bends.', mods: { happiness: 1, fitness: 1 } },
  { id: 'cruel', name: 'Cruel', blurb: 'Mercy looks like a leak in the roof.', mods: { sadness: 1, happiness: -2, influence: 1 } },
  { id: 'wise', name: 'Wise', blurb: 'You know what a victory will cost before you take it.', mods: { smart: 2, sadness: 1 } },
  { id: 'kind', name: 'Kind', blurb: 'You remember the names of the people who carry things.', mods: { happiness: 2, influence: -1 } },
  { id: 'ambitious', name: 'Ambitious', blurb: 'The room is never quite the right size.', mods: { influence: 2, happiness: -1 } },
  { id: 'honest', name: 'Honest', blurb: 'You say the true thing at the wrong hour.', mods: { influence: 1, happiness: 1, smart: -1 } },
  { id: 'deceitful', name: 'Deceitful', blurb: 'You keep two versions of every promise.', mods: { smart: 1, happiness: -1, influence: 1 } },
  { id: 'patient', name: 'Patient', blurb: 'You can wait out a siege and a season of gossip.', mods: { smart: 1, happiness: 1, fitness: -1 } },
  { id: 'reckless', name: 'Reckless', blurb: 'The gap in the wall is an invitation.', mods: { fitness: 2, smart: -2 } },
  { id: 'loyal', name: 'Loyal', blurb: 'You do not leave, even when leaving is correct.', mods: { happiness: 1, influence: 1, smart: -1 } },
  { id: 'ruthless', name: 'Ruthless', blurb: 'You finish what others only threaten.', mods: { influence: 2, happiness: -2 } },
  { id: 'curious', name: 'Curious', blurb: 'Every locked door is a personal insult.', mods: { smart: 2, looks: -1 } },
  { id: 'pious', name: 'Pious', blurb: 'The ritual holds the day together.', mods: { happiness: 1, sadness: -1, influence: 1 } },
  { id: 'pragmatic', name: 'Pragmatic', blurb: 'You keep the custom that still pays.', mods: { smart: 1, coin: 1, happiness: -1 } },
  { id: 'generous', name: 'Generous', blurb: 'Your purse has more exits than entrances.', mods: { happiness: 2, coin: -2 } },
  { id: 'greedy', name: 'Greedy', blurb: 'You count the room as you enter it.', mods: { coin: 2, happiness: -1, looks: 1 } },
  { id: 'stubborn', name: 'Stubborn', blurb: 'You would rather be consistent than corrected.', mods: { fitness: 1, smart: -1, influence: 1 } },
  { id: 'disciplined', name: 'Disciplined', blurb: 'The same hour, the same work, every day.', mods: { fitness: 2, smart: 1, happiness: -1 } },
  { id: 'impulsive', name: 'Impulsive', blurb: 'The decision is already made when you hear it.', mods: { happiness: 1, smart: -1, fitness: 1 } },
  { id: 'tolerant', name: 'Tolerant', blurb: 'You can hold two customs without breaking either.', mods: { smart: 1, happiness: 1, influence: -1 } },
  { id: 'vengeful', name: 'Vengeful', blurb: 'You keep a list and you keep it current.', mods: { sadness: 2, influence: 1, happiness: -1 } },
  { id: 'humble', name: 'Humble', blurb: 'You let someone else be praised, and mean it.', mods: { happiness: 2, influence: -1, looks: -1 } },
  { id: 'proud', name: 'Proud', blurb: 'You will starve before you ask twice.', mods: { looks: 1, influence: 1, happiness: -1 } },
  { id: 'superstitious', name: 'Superstitious', blurb: 'The omen decides, and you feel lighter for it.', mods: { happiness: 1, smart: -1, sadness: 1 } },
  { id: 'artistic', name: 'Artistic', blurb: 'You notice the proportion of a doorway.', mods: { looks: 1, smart: 1, fitness: -1 } },
] as const;

export const TALENT_BY_ID = new Map(TALENTS.map((t) => [t.id, t]));
export const TRAIT_BY_ID = new Map(TRAITS.map((t) => [t.id, t]));

export function emptySheet(): CharacterSheet {
  return { talent: null, traits: [], base: { ...BASE_STATS }, resources: { ...BASE_RESOURCES } };
}

/** Total, clamped stat line for a sheet: base + talent + chosen traits. */
export function statsFor(sheet: CharacterSheet): CharacterStats {
  const out: CharacterStats = { ...sheet.base };
  const apply = (mods: Mods) => {
    for (const key of STAT_KEYS) out[key] += mods[key] ?? 0;
  };
  const talent = sheet.talent ? TALENT_BY_ID.get(sheet.talent) : undefined;
  if (talent) apply(talent.mods);
  for (const id of sheet.traits) {
    const trait = TRAIT_BY_ID.get(id);
    if (trait) apply(trait.mods);
  }
  for (const key of STAT_KEYS) out[key] = Math.max(0, Math.min(100, out[key]));
  return out;
}

/** Influence and coin the sheet starts with, after talent/trait modifiers. */
export function resourcesFor(sheet: CharacterSheet): { influence: number; coin: number } {
  const out = { ...sheet.resources };
  const apply = (mods: Mods) => {
    out.influence += mods.influence ?? 0;
    out.coin += mods.coin ?? 0;
  };
  const talent = sheet.talent ? TALENT_BY_ID.get(sheet.talent) : undefined;
  if (talent) apply(talent.mods);
  for (const id of sheet.traits) {
    const trait = TRAIT_BY_ID.get(id);
    if (trait) apply(trait.mods);
  }
  out.influence = Math.max(0, out.influence);
  out.coin = Math.max(0, out.coin);
  return out;
}

export function toggleTrait(sheet: CharacterSheet, id: string): CharacterSheet {
  if (!TRAIT_BY_ID.has(id)) return sheet;
  const has = sheet.traits.includes(id);
  if (!has && sheet.traits.length >= MAX_TRAITS) return sheet;
  return {
    ...sheet,
    traits: has ? sheet.traits.filter((t) => t !== id) : [...sheet.traits, id],
  };
}

export function setTalent(sheet: CharacterSheet, id: string | null): CharacterSheet {
  if (id !== null && !TALENT_BY_ID.has(id)) return sheet;
  // Tapping the selected talent again clears it, so the choice is reversible.
  return { ...sheet, talent: sheet.talent === id ? null : id };
}

export function isSheetComplete(sheet: CharacterSheet): boolean {
  return sheet.talent !== null && sheet.traits.length === TRAIT_CHOICES;
}

/** One-line reason a sheet is not ready, or null. */
export function sheetGap(sheet: CharacterSheet): string | null {
  if (!sheet.talent) return 'Choose one talent';
  if (sheet.traits.length < TRAIT_CHOICES) {
    const left = TRAIT_CHOICES - sheet.traits.length;
    return `Choose ${left} more trait${left === 1 ? '' : 's'}`;
  }
  return null;
}

// --------------------------------------------------------------- endings

export type EndingKind = 'legacy' | 'conquest' | 'wealth' | 'culture' | 'survival';

export interface EndingRequirement {
  /** Talent id required, e.g. "genius". */
  talent?: string;
  /** Every listed trait must be held. */
  traits?: string[];
  /** Minimum final stat values. */
  minStats?: Partial<Record<StatKey, number>>;
}

export interface FreeEnding {
  id: string;
  title: string;
  kind: EndingKind;
  /** Shown on the character sheet, before play. */
  hint: string;
  text: string;
  requires: EndingRequirement;
  /** How specific the requirement is, for ranking when several match. */
  weight: number;
}

/**
 * Free Play endings. These are the sandbox's answer to Story Mode's authored
 * finales: your run ends with the life your sheet and your realm earned.
 *
 * "Philosopher King" is the named example from the brief: it is only reachable
 * with the Genius talent and the Wise trait.
 */
export const FREE_ENDINGS: readonly FreeEnding[] = [
  {
    id: 'philosopher-king',
    title: 'Philosopher King',
    kind: 'culture',
    hint: 'Genius + Wise',
    text: 'You govern by argument and leave behind a school, a code of law and a city that argues with itself in three languages. The throne was never the point; the library was.',
    requires: { talent: 'genius', traits: ['wise'] },
    weight: 10,
  },
  {
    id: 'iron-crown',
    title: 'The Iron Crown',
    kind: 'conquest',
    hint: 'Cruel + Ruthless',
    text: 'You hold the realm together with fear and a very good map of everyone’s debts. It outlives you by a generation, and nobody mourns at the funeral.',
    requires: { traits: ['cruel', 'ruthless'] },
    weight: 9,
  },
  {
    id: 'beloved-mother',
    title: 'The Beloved Name',
    kind: 'legacy',
    hint: 'Kind + Generous, Happiness 70',
    text: 'They name wells and daughters after you. The treasury is thin, the granaries are full, and the songs are still sung when the walls are gone.',
    requires: { traits: ['kind', 'generous'], minStats: { happiness: 70 } },
    weight: 8,
  },
  {
    id: 'merchant-prince',
    title: 'Merchant Prince',
    kind: 'wealth',
    hint: 'Greedy or Mercantile, Coin 900',
    text: 'Your seal is honoured from the straits to the inland sea. You never take a throne; you own the roads that reach it.',
    requires: { traits: ['greedy'], minStats: {} },
    weight: 7,
  },
  {
    id: 'last-hearth',
    title: 'The Last Hearth',
    kind: 'survival',
    hint: 'Survivor + Loyal',
    text: 'Everything you built was burned at least once. You are still here, with the same fire and the same names, and that is the whole achievement.',
    requires: { talent: 'survivor', traits: ['loyal'] },
    weight: 8,
  },
  {
    id: 'beautiful-tyrant',
    title: 'The Golden Mask',
    kind: 'legacy',
    hint: 'Beauty + Proud',
    text: 'Your face is on the coinage for two centuries. The administration is a rumour, the festivals are magnificent, and the border is wherever the last garrison stopped walking.',
    requires: { talent: 'beauty', traits: ['proud'] },
    weight: 7,
  },
  {
    id: 'stoic-republic',
    title: 'The Quiet Republic',
    kind: 'culture',
    hint: 'Stoic + Tolerant + Patient',
    text: 'You hand power to a council and retire to a farm, which nobody believes until the third succession happens without a murder.',
    requires: { talent: 'stoic', traits: ['tolerant', 'patient'] },
    weight: 9,
  },
  {
    id: 'warlord',
    title: 'The Long March',
    kind: 'conquest',
    hint: 'Athlete + Disciplined',
    text: 'You walk the whole frontier yourself, twice. The maps you leave are accurate, the veterans are loyal, and the next generation has no idea how thin the margin was.',
    requires: { talent: 'athlete', traits: ['disciplined'] },
    weight: 7,
  },
  {
    id: 'unknown-ledger',
    title: 'A Name in the Ledger',
    kind: 'legacy',
    hint: 'No special requirement',
    text: 'No epic is written about you. A tax roll, a boundary stone and a list of grain prices carry your name, and that turns out to be enough.',
    requires: {},
    weight: 1,
  },
] as const;

export interface EndingContext {
  /** Winning condition label, e.g. "Hold 8 regions". */
  winLabel: string;
  coin: number;
  regions: number;
  population: number;
  turns: number;
}

/**
 * Picks the most specific ending the sheet qualifies for. A requirement is met
 * when the talent matches, every required trait is held, and the final stats
 * clear the stated minimums. Endings with unmet requirements stay locked.
 */
export function endingFor(sheet: CharacterSheet, context: EndingContext): FreeEnding {
  const stats = statsFor(sheet);
  const matches = FREE_ENDINGS.filter((ending) => {
    const req = ending.requires;
    if (req.talent && sheet.talent !== req.talent) return false;
    if (req.traits && !req.traits.every((t) => sheet.traits.includes(t))) return false;
    if (req.minStats) {
      for (const [key, min] of Object.entries(req.minStats)) {
        if (stats[key as StatKey] < (min ?? 0)) return false;
      }
    }
    // Wealth and conquest endings still need the realm to have done the thing.
    if (ending.id === 'merchant-prince' && context.coin < 900) return false;
    if (ending.kind === 'conquest' && context.regions < 8) return false;
    return true;
  });
  return (
    [...matches].sort((a, b) => b.weight - a.weight)[0] ??
    (FREE_ENDINGS.find((e) => e.id === 'unknown-ledger') as FreeEnding)
  );
}

/** True when a sheet could still reach this ending. Used for the lock list. */
export function canReach(sheet: CharacterSheet, ending: FreeEnding): boolean {
  const req = ending.requires;
  if (req.talent && sheet.talent !== req.talent) return false;
  if (req.traits && !req.traits.every((t) => sheet.traits.includes(t))) return false;
  if (req.minStats) {
    const stats = statsFor(sheet);
    for (const [key, min] of Object.entries(req.minStats)) {
      if (stats[key as StatKey] < (min ?? 0)) return false;
    }
  }
  return true;
}

export function formatMod(key: ModKey, amount: number): string {
  const sign = amount > 0 ? '+' : amount < 0 ? '−' : '±';
  return `${sign}${Math.abs(amount)} ${MOD_LABELS[key]}`;
}

/** Every non-zero modifier of an item, in a stable display order. */
export function modsOf(mods: Mods): Array<{ key: ModKey; amount: number }> {
  const order: ModKey[] = ['influence', 'coin', ...STAT_KEYS];
  return order
    .filter((k) => (mods[k] ?? 0) !== 0)
    .map((k) => ({ key: k, amount: mods[k] as number }));
}

/**
 * City society + army: the data behind the People and Army tabs.
 *
 * Both are derived from the city map plus the saved city state, so they stay in
 * sync with building/zone changes without a second source of truth. Player
 * decisions (give supplies, pay the army) are applied through returned patches
 * rather than in-place mutation, so the caller owns persistence and undo.
 */

import { CITY_SIZE, type CityMap } from './cityMap';
import { countZones, countRoadAdjacent, zoneCoverage, zoningImbalance } from './zones';
import type { GameState } from './state';

// --------------------------------------------------------------------- people

export type ProblemKind =
  | 'harvest'
  | 'temple'
  | 'water'
  | 'roads'
  | 'crowding'
  | 'smoke'
  | 'taxes'
  | 'none';

export interface Problem {
  kind: ProblemKind;
  title: string;
  detail: string;
  /** What the fix costs. */
  cost: { coin: number; food: number };
  /** Happiness gained if given, lost if ignored. */
  happiness: number;
  /** Unrest added if ignored. */
  unrest: number;
}

export interface PopGroup {
  id: string;
  name: string;
  /** Households in this group. */
  households: number;
  happiness: number;
  problem: Problem;
  /** Tile the group lives on, for tap-to-inspect. */
  tileIndex: number;
}

const PROBLEMS: Record<Exclude<ProblemKind, 'none'>, Omit<Problem, 'kind'>> = {
  harvest: {
    title: 'The harvest failed',
    detail: 'Frost took the barley before it ripened. The granary is nearly empty and the children are thin.',
    cost: { coin: 12, food: 18 },
    happiness: 14,
    unrest: 12,
  },
  temple: {
    title: 'The temple is too far',
    detail: 'We walk half the morning to make offering. The gods hear us late, and the old people cannot manage the road.',
    cost: { coin: 30, food: 0 },
    happiness: 10,
    unrest: 8,
  },
  water: {
    title: 'The well runs low',
    detail: 'The river has dropped and the well is brackish. We queue before dawn and still come home dry.',
    cost: { coin: 20, food: 0 },
    happiness: 12,
    unrest: 10,
  },
  roads: {
    title: 'The road is a bog',
    detail: 'Carters will not come down our lane in the wet. We cannot sell, and what we buy costs double.',
    cost: { coin: 16, food: 0 },
    happiness: 9,
    unrest: 6,
  },
  crowding: {
    title: 'Six families, one roof',
    detail: 'We sleep in shifts. The landlord raises the rent each season because there is nowhere else to go.',
    cost: { coin: 24, food: 4 },
    happiness: 11,
    unrest: 11,
  },
  smoke: {
    title: 'The kilns never stop',
    detail: 'The potters fire day and night. The smoke sits in the lane, the washing is grey, and the little ones cough.',
    cost: { coin: 14, food: 0 },
    happiness: 9,
    unrest: 9,
  },
  taxes: {
    title: 'The tax gatherer came twice',
    detail: 'Once for the satrap, once for the garrison. We have paid what we had and sold the goat.',
    cost: { coin: 26, food: 0 },
    happiness: 13,
    unrest: 14,
  },
};

/** Deterministic pick so the same city always reports the same problems. */
function pickProblem(seed: number, allowed: ProblemKind[]): Problem {
  const list = allowed.filter((k): k is Exclude<ProblemKind, 'none'> => k !== 'none');
  if (list.length === 0) {
    return {
      kind: 'none',
      title: 'Content, for now',
      detail: 'No one is at the door with a complaint this season.',
      cost: { coin: 0, food: 0 },
      happiness: 0,
      unrest: 0,
    };
  }
  const kind = list[Math.abs(seed) % list.length]!;
  return { kind, ...PROBLEMS[kind] };
}

export interface SocietyView {
  population: number;
  /** Population the zones can house. */
  capacity: number;
  households: number;
  happiness: number;
  unrest: number;
  groups: PopGroup[];
  zones: ReturnType<typeof countZones>;
  coverage: ReturnType<typeof zoneCoverage>;
  imbalance: number;
}

/**
 * Derives the neighbourhoods. Groups are built from residential zone clusters
 * so tapping a zone points at the people who live there.
 */
export function societyView(
  map: CityMap,
  opts: { population: number; baseHappiness: number; seed?: number },
): SocietyView {
  const zones = countZones(map);
  const coverage = zoneCoverage(map);
  const imbalance = zoningImbalance(map);
  const capacity = zones.residential * 4;

  const happiness = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        opts.baseHappiness +
          Math.min(8, zones.residential * 0.4) +
          Math.min(6, zones.commercial * 0.5) -
          zones.industrial * 1.2 -
          imbalance * 18,
      ),
    ),
  );
  // Restore balance first, then penalise harm. Industry improves balance (good)
  // but pollutes (bad); keeping the terms separate stops one masking the other.
  const imbalanceTerm = (1 - Math.max(0, Math.min(1, imbalance))) * 26;
  const pollution = zones.industrial * 1.6;
  const crowding = Math.max(0, opts.population - capacity) * 0.8;
  const unrest = Math.max(0, Math.min(100, Math.round(12 + imbalanceTerm + pollution + crowding)));

  // Group residential tiles into simple districts by 8-tile bands of x.
  const districts = new Map<number, number>();
  for (const t of map.tiles) {
    if (t.zone !== 'residential') continue;
    const x = t.i % CITY_SIZE;
    const band = Math.floor(x / 6);
    districts.set(band, (districts.get(band) ?? 0) + 1);
  }

  const seed = opts.seed ?? 1;
  const groups: PopGroup[] = [];
  const sortedBands = [...districts.entries()].sort((a, b) => a[0] - b[0]);
  sortedBands.forEach(([band, tiles], index) => {
    const tileIndex = [...map.tiles].find(
      (t) => t.zone === 'residential' && Math.floor((t.i % CITY_SIZE) / 6) === band,
    )?.i ?? 0;

    const allowed: ProblemKind[] = ['harvest', 'taxes'];
    if (countRoadAdjacent(map, tileIndex % CITY_SIZE, Math.floor(tileIndex / CITY_SIZE)) === 0) {
      allowed.push('roads');
    }
    if (map.tiles.filter((t) => t.buildingId === 'temple').length === 0) allowed.push('temple');
    if (tiles > 7) allowed.push('crowding');
    if (zones.industrial > 0) allowed.push('smoke');
    if (unrest > 42) allowed.push('water');

    const names = [
      'The Riverside Quarter',
      'The Potters’ Lane',
      'The Old Town',
      'The North Gate',
      'The Weavers’ Row',
      'The Market Side',
    ];
    groups.push({
      id: `pop-${band}`,
      name: names[index % names.length]!,
      households: tiles * 4,
      happiness: Math.max(0, Math.min(100, happiness - (index % 3) * 4)),
      problem: pickProblem(seed + index * 7 + band, allowed),
      tileIndex,
    });
  });

  return {
    population: opts.population,
    capacity,
    households: groups.reduce((n, g) => n + g.households, 0),
    happiness,
    unrest,
    groups,
    zones,
    coverage,
    imbalance,
  };
}

/** The group whose tile was tapped, if any (tolerance for fat fingers). */
export function groupAt(view: SocietyView, x: number, y: number): PopGroup | null {
  for (const g of view.groups) {
    const gx = g.tileIndex % CITY_SIZE;
    const gy = Math.floor(g.tileIndex / CITY_SIZE);
    if (Math.abs(gx - x) <= 2 && Math.abs(gy - y) <= 2) return g;
  }
  return null;
}

export interface SupplyResult {
  ok: boolean;
  reason?: string;
  /** Happiness delta to apply to the district. */
  happiness: number;
  /** Resources to deduct. */
  spend: { coin: number; food: number };
  message: string;
}

export function giveSupplies(
  group: PopGroup,
  state: Pick<GameState, 'resources'>,
): SupplyResult {
  const need = group.problem.cost;
  if (need.coin > state.resources.coin || need.food > state.resources.food) {
    return {
      ok: false,
      reason: `Not enough ${need.coin > state.resources.coin ? 'coin' : 'food'}`,
      happiness: 0,
      spend: { coin: 0, food: 0 },
      message: 'The steward opens the chest and it is nearly bare.',
    };
  }
  return {
    ok: true,
    happiness: group.problem.happiness,
    spend: need,
    message:
      group.problem.kind === 'harvest'
        ? 'The grain carts reach the quarter before dusk. The children eat tonight.'
        : 'It is done, and word of it travels faster than the tax gatherer.',
  };
}

export function ignoreProblem(group: PopGroup): { unrest: number; happiness: number; message: string } {
  return {
    unrest: group.problem.unrest,
    happiness: -Math.round(group.problem.happiness / 2),
    message: `${group.name} is told to endure it. They will remember the telling.`,
  };
}

// ---------------------------------------------------------------------- army

export interface Commander {
  id: string;
  name: string;
  role: string;
  /** 0..100. */
  morale: number;
  /** 0..100, aptitude. */
  skill: number;
  note: string;
}

export interface ArmyView {
  commanders: Commander[];
  /** Soldiers in the city itself. */
  garrison: number;
  morale: number;
  /** 0..100; below 40 the men start to grumble about pay. */
  supply: number;
  /** Gold per pay event to restore morale. */
  payCost: number;
}

const ROSTER: Array<Omit<Commander, 'morale'>> = [
  {
    id: 'ptolemy',
    name: 'Ptolemy son of Lagus',
    role: 'Companion cavalry',
    skill: 88,
    note: 'Cautious, keeps accounts better than most keeps oaths. Trusts you with the left.',
  },
  {
    id: 'hephaestion',
    name: 'Hephaestion',
    role: 'Bodyguard & second',
    skill: 82,
    note: 'Your closest friend since boyhood. Says what you want to hear, then what you need to.',
  },
  {
    id: 'craterus',
    name: 'Craterus',
    role: 'Phalanx commander',
    skill: 85,
    note: 'Holds the line when others break. Grumbles loudly and obeys anyway.',
  },
  {
    id: 'parmenion',
    name: 'Parmenion',
    role: 'Senior general',
    skill: 90,
    note: 'Old, careful, and usually right. Advises against the bold plan; you take it anyway.',
  },
  {
    id: 'cleitus',
    name: 'Cleitus the Black',
    role: 'Royal squadron',
    skill: 80,
    note: 'Saved your life at the Granicus. Says hard things at the wine, and means them.',
  },
];

/**
 * Derives the garrison. Barracks in the city raise the troop count; morale
 * follows supply and the excess of taxes over pay.
 */
export function armyView(
  map: CityMap,
  opts: { morale?: number; supply?: number; seed?: number },
): ArmyView {
  const barracks = map.tiles.filter((t) => t.buildingId === 'barracks').length;
  const garrison = barracks * 120;
  const supply = opts.supply ?? Math.max(25, Math.min(100, 70 - barracks * 2));
  const morale = opts.morale ?? Math.max(20, Math.min(100, Math.round(supply * 0.7 + 25)));
  const seed = opts.seed ?? 1;
  const commanders = ROSTER.map((c, i) => ({
    ...c,
    morale: Math.max(10, Math.min(100, morale + ((seed + i * 13) % 15) - 7)),
  }));
  return {
    commanders,
    garrison,
    morale,
    supply,
    payCost: Math.max(15, Math.round(garrison / 8)),
  };
}

export function commanderAt(view: ArmyView, index: number): Commander | null {
  return view.commanders[index] ?? null;
}

export interface PayResult {
  ok: boolean;
  reason?: string;
  /** Gold to deduct. */
  spend: number;
  /** Morale delta. */
  morale: number;
  message: string;
}

export function distributePay(view: ArmyView, state: Pick<GameState, 'resources'>): PayResult {
  const cost = view.payCost;
  if (state.resources.coin < cost) {
    return {
      ok: false,
      reason: `Need ${cost} coin (you have ${Math.floor(state.resources.coin)})`,
      spend: 0,
      morale: 0,
      message: 'The pay chest is short. The men count it twice and say nothing.',
    };
  }
  const morale = view.morale < 55 ? 18 : 9;
  return {
    ok: true,
    spend: cost,
    morale,
    message:
      view.morale < 40
        ? 'The arrears are paid in full. Someone cheers; it spreads.'
        : 'Pay is distributed at the gate. The grumbling quietens.',
  };
}

export const COMMANDER_ORDER = ROSTER.map((c) => c.id);

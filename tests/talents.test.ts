import { describe, expect, it } from 'vitest';
import {
  BASE_STATS,
  FREE_ENDINGS,
  MAX_TRAITS,
  TALENTS,
  TRAITS,
  TRAIT_CHOICES,
  canReach,
  emptySheet,
  endingFor,
  isSheetComplete,
  modsOf,
  resourcesFor,
  setTalent,
  sheetGap,
  statsFor,
  toggleTrait,
  type CharacterSheet,
} from '../src/game/talents';

function sheetWith(talent: string, traits: string[]): CharacterSheet {
  const sheet = setTalent(emptySheet(), talent);
  return { ...sheet, traits };
}

const context = { winLabel: 'Hold 8 regions', coin: 1200, regions: 9, population: 600, turns: 80 };

describe('talent and trait catalogue', () => {
  it('offers exactly ten talents and twenty-five traits', () => {
    expect(TALENTS).toHaveLength(10);
    expect(TRAITS).toHaveLength(25);
    expect(new Set(TALENTS.map((t) => t.id)).size).toBe(10);
    expect(new Set(TRAITS.map((t) => t.id)).size).toBe(25);
  });

  it('gives every talent and trait a name, description and real modifiers', () => {
    for (const item of [...TALENTS, ...TRAITS]) {
      expect(item.name.length).toBeGreaterThan(2);
      expect(item.blurb.length).toBeGreaterThan(10);
      expect(modsOf(item.mods).length).toBeGreaterThan(0);
      for (const mod of modsOf(item.mods)) expect(mod.amount).not.toBe(0);
    }
  });

  it('includes both positive and negative modifiers in the brief examples', () => {
    const leader = TALENTS.find((t) => t.id === 'born-leader')!;
    expect(leader.mods.influence).toBeGreaterThan(0);
    expect(leader.mods.fitness).toBeLessThan(0);
    const genius = TALENTS.find((t) => t.id === 'genius')!;
    expect(genius.mods.smart).toBeGreaterThan(0);
    expect(genius.mods.looks).toBeLessThan(0);
    const cruel = TRAITS.find((t) => t.id === 'cruel')!;
    expect(cruel.mods.sadness).toBeGreaterThan(0);
    expect(cruel.mods.happiness).toBeLessThan(0);
  });
});

describe('choosing a sheet', () => {
  it('holds exactly one talent and clears it when tapped again', () => {
    let sheet = setTalent(emptySheet(), 'genius');
    expect(sheet.talent).toBe('genius');
    sheet = setTalent(sheet, 'genius');
    expect(sheet.talent).toBeNull();
    sheet = setTalent(sheet, 'genius');
    sheet = setTalent(sheet, 'athlete');
    expect(sheet.talent).toBe('athlete');
    expect(setTalent(sheet, 'not-a-talent').talent).toBe('athlete');
  });

  it('caps traits at five and allows deselection', () => {
    let sheet = emptySheet();
    for (const trait of TRAITS.slice(0, MAX_TRAITS)) sheet = toggleTrait(sheet, trait.id);
    expect(sheet.traits).toHaveLength(TRAIT_CHOICES);
    const sixth = TRAITS[MAX_TRAITS]!;
    sheet = toggleTrait(sheet, sixth.id);
    expect(sheet.traits).toHaveLength(TRAIT_CHOICES);
    expect(sheet.traits).not.toContain(sixth.id);
    sheet = toggleTrait(sheet, sheet.traits[0]!);
    expect(sheet.traits).toHaveLength(TRAIT_CHOICES - 1);
    expect(toggleTrait(sheet, 'not-a-trait')).toBe(sheet);
  });

  it('reports the remaining gap until the sheet is complete', () => {
    let sheet = emptySheet();
    expect(sheetGap(sheet)).toMatch(/talent/i);
    sheet = setTalent(sheet, 'stoic');
    expect(sheetGap(sheet)).toBe('Choose 5 more traits');
    sheet = { ...sheet, traits: TRAITS.slice(0, 4).map((t) => t.id) };
    expect(sheetGap(sheet)).toBe('Choose 1 more trait');
    sheet = { ...sheet, traits: TRAITS.slice(0, 5).map((t) => t.id) };
    expect(sheetGap(sheet)).toBeNull();
    expect(isSheetComplete(sheet)).toBe(true);
  });
});

describe('stats and resources', () => {
  it('applies talent and trait modifiers and clamps to 0..100', () => {
    const sheet = sheetWith('genius', ['wise']);
    const stats = statsFor(sheet);
    expect(stats.smart).toBe(BASE_STATS.smart + 3 + 2);
    expect(stats.looks).toBe(BASE_STATS.looks - 1);
    expect(stats.sadness).toBe(BASE_STATS.sadness + 1);

    const maxed: CharacterSheet = {
      ...sheet,
      base: { smart: 99, looks: 1, happiness: 99, sadness: 1, fitness: 99 },
    };
    const clamped = statsFor(maxed);
    expect(clamped.smart).toBe(100);
    expect(clamped.looks).toBe(0);
  });

  it('starts with non-negative resources after modifiers', () => {
    const resources = resourcesFor(emptySheet());
    expect(resources.influence).toBeGreaterThanOrEqual(0);
    expect(resources.coin).toBeGreaterThanOrEqual(0);
    const leader = resourcesFor(setTalent(emptySheet(), 'born-leader'));
    expect(leader.influence).toBe(resources.influence + 2);
  });
});

describe('endings gated by talents and traits', () => {
  const philosopher = FREE_ENDINGS.find((e) => e.id === 'philosopher-king')!;

  it('locks Philosopher King until Genius and Wise are both held', () => {
    expect(canReach(emptySheet(), philosopher)).toBe(false);
    expect(canReach(sheetWith('genius', []), philosopher)).toBe(false);
    expect(canReach(sheetWith('athlete', ['wise']), philosopher)).toBe(false);
    expect(canReach(sheetWith('genius', ['wise']), philosopher)).toBe(true);
  });

  it('awards Philosopher King over weaker matches for Genius + Wise', () => {
    const ending = endingFor(sheetWith('genius', ['wise']), context);
    expect(ending.id).toBe('philosopher-king');
  });

  it('does not award a locked ending', () => {
    const ending = endingFor(sheetWith('athlete', ['brave', 'cruel', 'ruthless', 'proud', 'honest']), {
      ...context,
      regions: 9,
    });
    expect(ending.id).not.toBe('philosopher-king');
    expect(ending.id).toBe('iron-crown');
  });

  it('requires the realm to actually be rich or large for wealth and conquest endings', () => {
    const merchantSheet = sheetWith('merchant', ['greedy']);
    expect(endingFor(merchantSheet, { ...context, coin: 50, regions: 2 }).id).not.toBe(
      'merchant-prince',
    );
    expect(endingFor(merchantSheet, context).id).toBe('merchant-prince');

    const warlordSheet = sheetWith('athlete', ['disciplined']);
    expect(endingFor(warlordSheet, { ...context, regions: 3 }).id).not.toBe('warlord');
    expect(endingFor(warlordSheet, context).id).toBe('warlord');
  });

  it('falls back to the plain ledger ending when nothing special matches', () => {
    const ending = endingFor(sheetWith('athlete', ['brave']), { ...context, regions: 1 });
    expect(ending.id).toBe('unknown-ledger');
  });

  it('only names attainable hints on the destiny list', () => {
    for (const ending of FREE_ENDINGS) {
      expect(ending.title.length).toBeGreaterThan(3);
      expect(ending.text.length).toBeGreaterThan(30);
      expect(ending.weight).toBeGreaterThan(0);
    }
    expect(philosopher.hint).toMatch(/Genius/i);
    expect(philosopher.hint).toMatch(/Wise/i);
  });
});

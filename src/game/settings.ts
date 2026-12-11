/**
 * Settings: forty real options across six categories.
 *
 * Every option is data, so the screen, the save file and the map all read the
 * same defaults. Values live in localStorage (a settings file is not a game
 * save) and are validated on read: a hand-edited file falls back to defaults
 * option by option instead of breaking the UI.
 */

export type Category = 'audio' | 'graphics' | 'gameplay' | 'map' | 'accessibility' | 'saves';

export const CATEGORY_ORDER: readonly Category[] = [
  'audio',
  'graphics',
  'gameplay',
  'map',
  'accessibility',
  'saves',
];

export const CATEGORY_LABELS: Record<Category, string> = {
  audio: 'Audio',
  graphics: 'Graphics',
  gameplay: 'Gameplay',
  map: 'Map',
  accessibility: 'Accessibility',
  saves: 'Saves',
};

export interface ChoiceOption {
  value: string;
  label: string;
}

export interface SettingSpec {
  id: string;
  category: Category;
  label: string;
  help: string;
  type: 'toggle' | 'choice' | 'slider' | 'action';
  /** Toggle default; slider and choice use `initial`. */
  default: boolean | number | string;
  /** Toggle text, e.g. On / Off. */
  choices?: ChoiceOption[];
  min?: number;
  max?: number;
  step?: number;
  /** Action button label. */
  actionLabel?: string;
  /** Options that only make sense together, for greying out. */
  needs?: string;
}

export const SETTINGS: readonly SettingSpec[] = [
  // ---------------------------------------------------------------- audio (6)
  { id: 'music', category: 'audio', label: 'Music', help: 'The low strings under the map and the campaigns.', type: 'toggle', default: true },
  { id: 'musicVolume', category: 'audio', label: 'Music volume', help: 'Loud enough to hear, quiet enough to think.', type: 'slider', default: 60, min: 0, max: 100, step: 5, needs: 'music' },
  { id: 'effects', category: 'audio', label: 'Sound effects', help: 'Marches, coins, gates and dice.', type: 'toggle', default: true },
  { id: 'effectsVolume', category: 'audio', label: 'Effects volume', help: 'Independent of the music bed.', type: 'slider', default: 75, min: 0, max: 100, step: 5, needs: 'effects' },
  { id: 'uiSounds', category: 'audio', label: 'Interface ticks', help: 'A soft click when a card is chosen.', type: 'toggle', default: false },
  { id: 'ambience', category: 'audio', label: 'Ambience', help: 'Wind, gulls and market noise by era.', type: 'toggle', default: true },

  // ------------------------------------------------------------- graphics (7)
  { id: 'motion', category: 'graphics', label: 'Full motion', help: 'Off keeps transitions instant and stills the particles.', type: 'toggle', default: true },
  { id: 'particles', category: 'graphics', label: 'Particles', help: 'Drifting motes on the character sheet and the menu.', type: 'toggle', default: true, needs: 'motion' },
  { id: 'shake', category: 'graphics', label: 'Screen shake', help: 'Impact feedback in battles and sieges.', type: 'toggle', default: true },
  { id: 'glow', category: 'graphics', label: 'Gold glow', help: 'Soft halos behind selected items.', type: 'toggle', default: true },
  { id: 'contrast', category: 'graphics', label: 'High contrast', help: 'Stronger borders and brighter muted text.', type: 'toggle', default: false },
  { id: 'quality', category: 'graphics', label: 'Render quality', help: 'Detailed coasts and labels, or the lighter path.', type: 'choice', default: 'high', choices: [{ value: 'high', label: 'High' }, { value: 'balanced', label: 'Balanced' }, { value: 'light', label: 'Light' }] },
  { id: 'fps', category: 'graphics', label: 'Frame rate', help: 'A 30 fps cap saves battery on long campaigns.', type: 'choice', default: '60', choices: [{ value: '60', label: '60 fps' }, { value: '30', label: '30 fps' }] },

  // ------------------------------------------------------------- gameplay (8)
  { id: 'autosave', category: 'gameplay', label: 'Autosave', help: 'Writes the autosave slot after every season.', type: 'toggle', default: true },
  { id: 'autosaveEvery', category: 'gameplay', label: 'Autosave interval', help: 'How often the autosave slot is rewritten.', type: 'choice', default: '1', choices: [{ value: '1', label: 'Every season' }, { value: '3', label: 'Every 3 seasons' }, { value: '5', label: 'Every 5 seasons' }], needs: 'autosave' },
  { id: 'hints', category: 'gameplay', label: 'Hints', help: 'The one-line prompts above the map.', type: 'toggle', default: true },
  { id: 'tutorials', category: 'gameplay', label: 'First-time tips', help: 'Explains a screen the first time it opens.', type: 'toggle', default: true },
  { id: 'confirm', category: 'gameplay', label: 'Confirm destructive actions', help: 'Asks before abandoning a city or a run.', type: 'toggle', default: true },
  { id: 'difficulty', category: 'gameplay', label: 'Difficulty', help: 'How hard the rival powers press their claims.', type: 'choice', default: 'standard', choices: [{ value: 'relaxed', label: 'Relaxed' }, { value: 'standard', label: 'Standard' }, { value: 'harsh', label: 'Harsh' }] },
  { id: 'battleSpeed', category: 'gameplay', label: 'Battle speed', help: 'The pace of a resolved battle report.', type: 'choice', default: 'normal', choices: [{ value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Fast' }] },
  { id: 'logDetail', category: 'gameplay', label: 'Chronicle detail', help: 'Short notes, or every event the realm records.', type: 'choice', default: 'full', choices: [{ value: 'short', label: 'Short' }, { value: 'full', label: 'Full' }] },

  // ------------------------------------------------------------------ map (7)
  { id: 'mapLabels', category: 'map', label: 'Region names', help: 'Draw country names on the strategic map.', type: 'toggle', default: true },
  { id: 'cityPins', category: 'map', label: 'City pins', help: 'Show towns as soon as the camera zooms in.', type: 'toggle', default: true },
  { id: 'troopCounts', category: 'map', label: 'Army counts', help: 'Numbers beside every stack on the map.', type: 'toggle', default: true },
  { id: 'autoFrame', category: 'map', label: 'Frame on claim', help: 'Zoom to a new country the moment it is yours.', type: 'toggle', default: true },
  { id: 'borders', category: 'map', label: 'Border weight', help: 'How strongly region edges separate.', type: 'choice', default: 'normal', choices: [{ value: 'thin', label: 'Thin' }, { value: 'normal', label: 'Normal' }, { value: 'thick', label: 'Thick' }] },
  { id: 'compass', category: 'map', label: 'Compass rose', help: 'A small ornament in the corner of the map.', type: 'toggle', default: true },
  { id: 'scaleBar', category: 'map', label: 'Scale bar', help: 'Distance in stadia and kilometres.', type: 'toggle', default: true },

  // --------------------------------------------------------- accessibility (6)
  { id: 'textSize', category: 'accessibility', label: 'Text size', help: 'Body text scale across every screen.', type: 'choice', default: 'standard', choices: [{ value: 'standard', label: 'Standard' }, { value: 'large', label: 'Large' }, { value: 'xlarge', label: 'Extra large' }] },
  { id: 'colourBlind', category: 'accessibility', label: 'Palette', help: 'Colour-safe faction colours for the map.', type: 'choice', default: 'default', choices: [{ value: 'default', label: 'Default' }, { value: 'deuteranopia', label: 'Deuteranopia' }, { value: 'tritanopia', label: 'Tritanopia' }] },
  { id: 'reduceFlash', category: 'accessibility', label: 'Reduce flashes', help: 'Replaces bright flashes with a border pulse.', type: 'toggle', default: false },
  { id: 'bigTargets', category: 'accessibility', label: 'Larger tap targets', help: 'Expands invisible hit areas by a few pixels.', type: 'toggle', default: false },
  { id: 'boldText', category: 'accessibility', label: 'Bold controls', help: 'Heavier weight on buttons and tabs.', type: 'toggle', default: false },
  { id: 'readerHints', category: 'accessibility', label: 'Spoken labels', help: 'Draw longer labels that screen readers can follow.', type: 'toggle', default: true },

  // ---------------------------------------------------------------- saves (6)
  { id: 'showTimestamps', category: 'saves', label: 'Show save dates', help: 'Prints the date on every filled slot.', type: 'toggle', default: true },
  { id: 'confirmOverwrite', category: 'saves', label: 'Confirm overwrite', help: 'Asks before writing over a filled slot.', type: 'toggle', default: true },
  { id: 'backupBeforeLoad', category: 'saves', label: 'Backup before load', help: 'Copies the current autosave before loading.', type: 'toggle', default: false },
  { id: 'saveLocation', category: 'saves', label: 'Save location', help: 'Where these files live on this device.', type: 'action', default: '', actionLabel: 'Show path' },
  { id: 'clearAll', category: 'saves', label: 'Delete all saves', help: 'Removes every slot for both modes. Cannot be undone.', type: 'action', default: '', actionLabel: 'Delete everything' },
  { id: 'resetSettings', category: 'saves', label: 'Reset settings', help: 'Returns all forty options to their defaults.', type: 'action', default: '', actionLabel: 'Restore defaults' },
];

export type SettingsValues = Record<string, boolean | number | string>;

const STORAGE_KEY = 'empire-ledger.settings';

export function defaults(): SettingsValues {
  const out: SettingsValues = {};
  for (const spec of SETTINGS) out[spec.id] = spec.default;
  return out;
}

export function specById(id: string): SettingSpec | undefined {
  return SETTINGS.find((s) => s.id === id);
}

export function optionsFor(category: Category): SettingSpec[] {
  return SETTINGS.filter((s) => s.category === category);
}

export function countByCategory(): Record<Category, number> {
  const out = { audio: 0, graphics: 0, gameplay: 0, map: 0, accessibility: 0, saves: 0 };
  for (const spec of SETTINGS) out[spec.category] += 1;
  return out;
}

/** Deep-check a stored value against its spec, falling back to the default. */
function coerce(spec: SettingSpec, raw: unknown): boolean | number | string {
  if (spec.type === 'toggle') return typeof raw === 'boolean' ? raw : (spec.default as boolean);
  if (spec.type === 'slider') {
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n)) return spec.default as number;
    const min = spec.min ?? 0;
    const max = spec.max ?? 100;
    return Math.max(min, Math.min(max, Math.round(n)));
  }
  if (spec.type === 'choice') {
    const value = typeof raw === 'string' ? raw : String(raw);
    return spec.choices?.some((c) => c.value === value) ? value : spec.default;
  }
  return spec.default;
}

export function normalize(raw: unknown): { values: SettingsValues; repaired: number } {
  const out = defaults();
  let repaired = 0;
  if (!raw || typeof raw !== 'object') return { values: out, repaired: SETTINGS.length };
  const obj = raw as Record<string, unknown>;
  for (const spec of SETTINGS) {
    if (!(spec.id in obj)) continue;
    const next = coerce(spec, obj[spec.id]);
    if (next !== obj[spec.id]) repaired += 1;
    out[spec.id] = next;
  }
  return { values: out, repaired };
}

export function loadSettings(): SettingsValues {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return defaults();
    return normalize(JSON.parse(raw)).values;
  } catch {
    return defaults();
  }
}

export function saveSettings(values: SettingsValues): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(values));
  } catch {
    // Storage full or blocked: the in-memory values still apply this session.
  }
}

/** Effective value of an option, useful for dependent options. */
export function isOn(values: SettingsValues, id: string): boolean {
  const spec = specById(id);
  if (!spec) return false;
  if (spec.needs && values[spec.needs] === false) return false;
  return values[id] === true;
}

/** Toggle / cycle a value, returning the next value for that option. */
export function nextValue(spec: SettingSpec, current: boolean | number | string): boolean | number | string {
  if (spec.type === 'toggle') return current !== true;
  if (spec.type === 'choice' && spec.choices) {
    const i = spec.choices.findIndex((c) => c.value === current);
    return spec.choices[(i + 1) % spec.choices.length]!.value;
  }
  return current;
}

export function labelFor(spec: SettingSpec, value: boolean | number | string): string {
  if (spec.type === 'toggle') return value ? 'On' : 'Off';
  if (spec.type === 'choice') {
    return spec.choices?.find((c) => c.value === value)?.label ?? String(value);
  }
  if (spec.type === 'slider') return `${value}%`;
  return spec.actionLabel ?? 'Open';
}

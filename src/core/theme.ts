/**
 * Theme + layout tokens, in design units.
 *
 * The design space is 1080 units wide and as tall as the real screen implies
 * (see core/layout.ts). LOGICAL_HEIGHT is a live binding rather than a
 * constant: screens are authored against it and reflow automatically when the
 * window changes, which is what makes the UI fill the screen with no bars.
 */

import { layout } from './layout';

export const LOGICAL_WIDTH = 1080;

/**
 * Live design-space height. This is `let`, not `const`: ESM live bindings make
 * every importer observe the new value when the window changes, so code like
 * `LOGICAL_HEIGHT - 210` stays correct across rotation and resize.
 */
function currentHeight(): number {
  // Reference-phone fallback when there is no window (tests, data checks).
  if (typeof window === 'undefined') return 2338;
  return Math.round((window.innerHeight / (window.innerWidth / LOGICAL_WIDTH)) * 100) / 100;
}

export let LOGICAL_HEIGHT = currentHeight();
export let TOP_SAFE_PX = Math.round(LOGICAL_HEIGHT * 0.15);
export let BOTTOM_ZONE_PX = Math.round(LOGICAL_HEIGHT * 0.4);
export let CONTENT_TOP = TOP_SAFE_PX;
export let CONTENT_BOTTOM = LOGICAL_HEIGHT - 32;

/** Called by the shell whenever geometry changes. */
export function syncLayoutTokens(): void {
  LOGICAL_HEIGHT = typeof window === 'undefined' ? currentHeight() : layout.height;
  TOP_SAFE_PX = Math.round(LOGICAL_HEIGHT * 0.15);
  BOTTOM_ZONE_PX = Math.round(LOGICAL_HEIGHT * 0.4);
  CONTENT_TOP = TOP_SAFE_PX;
  CONTENT_BOTTOM = LOGICAL_HEIGHT - 32;
}

export const COLORS = {
  backdrop: '#08070a',
  parchment: '#efe2c8',
  parchmentDim: '#c9b8a1',
  ink: '#231a12',
  gold: '#d9a441',
  goldBright: '#f3c766',
  crimson: '#a6293a',
  verdigris: '#3f7d6b',
  sky: '#1a2533',
  panel: '#17110d',
  panelRaised: '#211811',
  hairline: '#3a2b1f',
  text: '#f3e6d0',
  textMuted: '#a08d78',
  danger: '#d9563f',
  positive: '#7bbf8a',
} as const;

/** Danger zone geometry, in fractions of logical height. */
export const LAYOUT = {
  /** Status/date area only. Nothing interactive goes here. */
  topSafeFraction: 0.15,
  /** Thumb arc. All primary interaction lives in the bottom 40%. */
  bottomZoneFraction: 0.4,
  /** Global screen padding inside the portrait frame. */
  gutter: 32,
  radius: 18,
  radiusSmall: 10,
} as const;



/**
 * Android/Google Play minimum touch target.
 *
 * Design units are 1080 wide, so on a 360 CSS-px phone one unit is 1/3 of a
 * CSS pixel. 44 CSS px therefore needs 132 design units, not 44.
 */
export const TAP_MIN_CSS = 44;
export function tapMin(): number {
  const cssWidth = typeof window === 'undefined' ? 390 : window.innerWidth;
  return Math.ceil(TAP_MIN_CSS * (LOGICAL_WIDTH / Math.max(1, cssWidth)));
}
/** Fallback for module-level use; callers that can should use tapMin(). */
export const TAP_TARGET_MIN = 132;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const ZERO_INSETS: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };

export const FONTS = {
  display: (size: number, weight: number | string = 600) =>
    `${weight} ${size}px "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif`,
  body: (size: number, weight: number | string = 400) =>
    `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`,
  mono: (size: number, weight: number | string = 500) =>
    `${weight} ${size}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`,
} as const;

export function isInThumbZone(y: number, h = 0): boolean {
  return y + h >= LOGICAL_HEIGHT - BOTTOM_ZONE_PX;
}

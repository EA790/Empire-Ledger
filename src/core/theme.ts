/**
 * Theme + layout tokens. Every scene draws against the logical 1080x1920
 * portrait design space; these constants are in that space.
 */

export const LOGICAL_WIDTH = 1080;
export const LOGICAL_HEIGHT = 1920;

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

export const TOP_SAFE_PX = Math.round(LOGICAL_HEIGHT * LAYOUT.topSafeFraction);
export const BOTTOM_ZONE_PX = Math.round(LOGICAL_HEIGHT * LAYOUT.bottomZoneFraction);
export const CONTENT_TOP = TOP_SAFE_PX;
export const CONTENT_BOTTOM = LOGICAL_HEIGHT - LAYOUT.gutter;

/** Android/Google Play minimum touch target; keep in logical px. */
export const TAP_TARGET_MIN = 44;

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

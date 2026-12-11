/**
 * Easing curves.
 *
 * The same cubic easing was written out six times across the character sheet,
 * the settings rows and the map toast. It is one line, but six copies of one
 * line is how a codebase starts to drift: the next person changes five of them.
 */

/** 0..1 progress to an eased 0..1 position. Clamped, so overshoot is impossible. */
export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

/** Gentler start than cubic; used for short fades where cubic feels abrupt. */
export function easeOutQuad(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - (1 - clamped) * (1 - clamped);
}

/** Symmetric in-out cubic, for movement that starts and ends at rest. */
export function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5 ? 4 * clamped * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

/** Linear progress of a duration that may not have started yet. */
export function progress(now: number, start: number, duration: number): number {
  if (duration <= 0) return 1;
  return Math.max(0, Math.min(1, (now - start) / duration));
}

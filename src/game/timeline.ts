/**
 * Story timeline maths.
 *
 * Card heights are computed *before* anything is drawn, because the scroll
 * extent and every hit rect depend on them. They used to live at the bottom of
 * StoryScene, where they could only be checked by looking at a screenshot.
 *
 * There is no canvas here: the scene measures text at layout time, sometimes
 * before webfonts have loaded. `estimateLines` therefore approximates a glyph
 * at 0.52 em, which matches the real metrics closely enough that a card never
 * clips. Every height below is built from the same constants the renderer
 * walks, so the two must be changed together.
 */

import { COLORS, FONTS } from '../core/theme';
import type { StoryEnding, StoryEvent } from '../data/storySchema';

/** Average glyph width as a fraction of font size, for canvas-free measurement. */
export const GLYPH_RATIO = 0.52;

/** Widest the text column ever gets, so a stray call cannot ask for infinity. */
const MIN_LINE_WIDTH = 8;

/** Approximate word wrap that does not need a canvas context. */
export function estimateLines(text: string, width: number, font: string): string[] {
  const size = Number(/(\d+)px/.exec(font)?.[1] ?? 28);
  const perLine = Math.max(MIN_LINE_WIDTH, Math.floor(width / (size * GLYPH_RATIO)));
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if ((`${line} ${word}`).trim().length > perLine && line) {
      lines.push(line.trim());
      line = word;
    } else {
      line = `${line} ${word}`.trim();
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Height of a chapter the player has already answered. */
export function pastCardHeight(event: StoryEvent, textW: number): number {
  const titleLines = Math.min(2, estimateLines(event.title, textW - 20, FONTS.display(36, 700)).length);
  return Math.max(210, 34 + 62 + titleLines * 42 + 48);
}

/**
 * Height of the expanded current card. The renderer walks the same sequence,
 * so a change here must be mirrored in drawEventCard's cursor arithmetic.
 */
export function currentCardHeight(event: StoryEvent, textW: number): number {
  const titleLines = Math.min(
    2,
    estimateLines(event.title, textW - 20, FONTS.display(44, 700)).length,
  );
  const summaryLines = estimateLines(event.summary, textW, FONTS.body(27, 400)).length;
  const whyLines = estimateLines(event.why, textW, FONTS.body(24, 400)).length;
  const choiceLines = Math.min(2, estimateLines(event.choice, textW, FONTS.body(25, 500)).length);
  return (
    34 +
    62 +
    titleLines * 50 +
    10 +
    summaryLines * 39 +
    8 +
    whyLines * 34 +
    26 +
    24 +
    choiceLines * 32 +
    30 +
    2 * 132 +
    18 +
    34
  );
}

/** Height of the closing plaque, which must hold the ending text and buttons. */
export function epilogueHeight(ending: StoryEnding | null, textW: number): number {
  if (!ending) return 420;
  const titleLines = Math.min(2, estimateLines(ending.title, textW, FONTS.display(38, 700)).length);
  const textLines = estimateLines(ending.text, textW, FONTS.body(22, 400)).length;
  return 34 + 40 + titleLines * 44 + 10 + textLines * 31 + 16 + 28 + 28 + 30 + 34 + 100 + 34;
}

/** Accent colour for an ending type; canon uses royal gold. */
export function endingAccent(type: StoryEnding['type'] | undefined): string {
  switch (type) {
    case 'battle':
      return '#C98C6A';
    case 'assassination':
      return '#C97A7A';
    case 'old-age':
      return '#8FA7C9';
    case 'alt-history':
      return '#B49AC9';
    default:
      return COLORS.gold;
  }
}

/** Small all-caps label above an ending's title. */
export function endingLabel(type: StoryEnding['type']): string {
  switch (type) {
    case 'battle':
      return 'BATTLE ENDING';
    case 'assassination':
      return 'ASSASSINATION';
    case 'old-age':
      return 'OLD AGE';
    case 'alt-history':
      return 'ALTERNATE HISTORY';
    default:
      return 'CANON ENDING';
  }
}

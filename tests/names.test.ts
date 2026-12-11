import { describe, expect, it } from 'vitest';
import {
  NAME_MAX,
  emptyName,
  formatName,
  houseName,
  isNameComplete,
  normalizeName,
  sanitizeNamePart,
  shortName,
  titleNamePart,
} from '../src/game/names';

describe('founder names', () => {
  it('keeps letters, spaces, hyphens and apostrophes', () => {
    expect(sanitizeNamePart("Ada O'Neil-Smith", 40)).toBe("Ada O'Neil-Smith");
    expect(sanitizeNamePart('Zoë Müller', 40)).toBe('Zoë Müller');
    expect(sanitizeNamePart('李 明', 40)).toBe('李 明');
  });

  it('drops punctuation and digits, and collapses runs of spaces', () => {
    expect(sanitizeNamePart('Ada3 <script>', 40)).toBe('Ada script');
    expect(sanitizeNamePart('Ada    Lovelace', 40)).toBe('Ada Lovelace');
    expect(sanitizeNamePart('   Ada', 40)).toBe('Ada');
  });

  it('caps each part instead of rejecting the whole name', () => {
    expect(sanitizeNamePart('a'.repeat(30), NAME_MAX.first)).toHaveLength(NAME_MAX.first);
    expect(sanitizeNamePart('a'.repeat(30), NAME_MAX.last)).toHaveLength(NAME_MAX.last);
  });

  it('is idempotent, so a keystroke handler can run it every time', () => {
    const once = sanitizeNamePart("  Ada   O'Neil ", 18);
    expect(sanitizeNamePart(once, 18)).toBe(once);
  });

  it('title-cases a committed part and keeps particles readable', () => {
    expect(titleNamePart('ada')).toBe('Ada');
    expect(titleNamePart('mary ann')).toBe('Mary Ann');
    expect(titleNamePart('o-neil')).toBe('O-Neil');
    expect(titleNamePart('de la cruz')).toBe('De La Cruz');
  });

  it('requires a given name and a house name, not a middle one', () => {
    expect(isNameComplete(emptyName())).toBe(false);
    expect(isNameComplete({ first: 'Ada', middle: '', last: '' })).toBe(false);
    expect(isNameComplete({ first: 'Ada', middle: '', last: 'Lovelace' })).toBe(true);
    expect(isNameComplete({ first: '  ', middle: 'B', last: 'Lovelace' })).toBe(false);
  });

  it('formats without a hole where the middle name would be', () => {
    expect(formatName({ first: 'Ada', middle: '', last: 'Lovelace' })).toBe('Ada Lovelace');
    expect(formatName({ first: 'Ada', middle: 'Byron', last: 'Lovelace' })).toBe(
      'Ada Byron Lovelace',
    );
    expect(formatName({ first: ' Ada ', middle: '  ', last: ' Lovelace ' })).toBe('Ada Lovelace');
  });

  it('falls back to whichever part exists for short labels', () => {
    expect(shortName({ first: 'Ada', middle: '', last: 'Lovelace' })).toBe('Ada');
    expect(shortName({ first: '', middle: '', last: 'Lovelace' })).toBe('Lovelace');
    expect(shortName(emptyName())).toBe('Founder');
    expect(houseName({ first: 'Ada', middle: '', last: 'Lovelace' })).toBe('Lovelace');
  });

  it('normalises a whole name in one pass', () => {
    expect(normalizeName({ first: '  ADA1 ', middle: '', last: 'love-lace' })).toEqual({
      first: 'ADA',
      middle: '',
      last: 'love-lace',
    });
  });
});

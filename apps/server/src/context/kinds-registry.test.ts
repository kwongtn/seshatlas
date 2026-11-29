// The guard of the kinds registry on the server (MM.D Wave 0, ADR-0132): the three per-kind tables of the export route as they
// were before the registry, pinned VERBATIM. Written and run green against the hand-written `Record`s first; at the migration
// only the accessors (the imports and `kindsWithRows`: a `Record` read became a function call) changed, never an expected value (contract 2.3).

import { BUILTIN_KINDS } from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import { familyOf } from './chart-style.js';
import { fileKindOf, providersOf } from './charts-export.js';

const kindsWithRows = () => [
  BUILTIN_KINDS.filter((k) => familyOf(k) !== null),
  BUILTIN_KINDS.filter((k) => fileKindOf(k) !== null),
  BUILTIN_KINDS.filter((k) => providersOf(k) !== null),
];

const OLD = {
  western: { family: 'western', file: 'western-wheel', providers: ['western-astrology'] },
  ziwei: { family: 'ziwei', file: 'ziwei-chart', providers: ['ziwei'] },
  'bazi-pillars': { family: 'bazi', file: 'bazi-pillars', providers: ['bazi'] },
  'bazi-sky': { family: 'bazi', file: 'bazi-sky', providers: ['bazi', 'western-astrology'] },
  'vedic-north': { family: 'vedic', file: 'vedic-north', providers: ['vedic'] },
  'vedic-south': { family: 'vedic', file: 'vedic-south', providers: ['vedic'] },
} as const;

describe('the style family, the file name and the payloads of each of the six old kinds', () => {
  // A kind added later is a new row, not a line here: its values are pinned where it is built.
  it.each(Object.entries(OLD))('%s', (kind, want) => {
    const k = kind as keyof typeof OLD;
    expect(familyOf(k), 'family').toBe(want.family);
    expect(fileKindOf(k), 'file name word').toBe(want.file);
    expect([...providersOf(k)], 'providers').toEqual([...want.providers]);
  });

  it('every built-in kind has a family, a file name word and a payload list, and a pack kind has none (null: the plugin build fills that branch)', () => {
    expect(Object.keys(OLD)).toEqual(BUILTIN_KINDS.slice(0, Object.keys(OLD).length));
    for (const kinds of kindsWithRows()) expect(kinds).toEqual([...BUILTIN_KINDS]);
    const pack = 'pack:kwongtn/demo/ring';
    expect([familyOf(pack), fileKindOf(pack), providersOf(pack)]).toEqual([null, null, null]);
  });
});

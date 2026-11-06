// Leaving out the strangers whose names appear nowhere must give the same bytes as keeping them all
// (relevant.ts, ADR-0031): the redactor is the judge, so these cases pit the two against each other.
import { createRedactor, type RedactableEntity } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { collectStrings, relevantNameOnly } from './relevant.js';

let n = 0;
const person = (name: string, o: Partial<RedactableEntity> = {}): RedactableEntity => ({
  id: `01a00000-0000-7000-8000-${String(++n).padStart(12, '0')}`,
  type: 'person',
  name,
  aliases: [],
  relationship: null,
  pseudonym: undefined,
  is_client: false,
  consent: undefined,
  summary: undefined,
  stories: [],
  birth: null,
  ...o,
});

const linked = person('Lena Voss', { aliases: ['Lena'], pseudonym: 'Person A' });
const strangers = [
  person('Priya Nair', { aliases: ['Priya'], pseudonym: 'Person B' }),
  person('Person', { pseudonym: 'Person Z' }), // a name that is a prefix of other pseudonyms
  person('Zed Quince', { pseudonym: 'Person Q', relationship: 'uncle' }), // named nowhere below, pseudonym is
  person('Νίκος Σοφός', { pseudonym: 'Person G' }), // final sigma and capitals
  person('Ｓｍｉｔｈ Ｊｏｎｅｓ', { pseudonym: 'Person S' }), // full width
  person('小亚', { pseudonym: 'Person X' }),
  person('Mo Trash'),
  ...Array.from({ length: 40 }, (_, i) => person(`Unused Name${i}`, { aliases: [`Nick${i}z`] })),
];

const TEXTS = [
  'Does Lena trust Priya Nair? PRIYA said no.',
  'The earlier answer said Person Q was wrong and Person agreed.', // kept pseudonyms must still protect
  'ΝΊΚΟΣ ΣΟΦΌΣ and νίκος σοφός both came.',
  'Smith Jones (smith jones, Al​ex) and 小亚怎么想？ Call mo  trash.',
  'Nobody from the list is named here at all.',
  '',
];

describe('relevantNameOnly', () => {
  for (const profile of ['pseudonymize', 'strip'] as const)
    it(`gives the same text as the full list under ${profile}`, () => {
      const haystack = TEXTS.join('\n');
      const kept = relevantNameOnly(strangers, haystack);
      expect(kept.length).toBeGreaterThan(0);
      expect(kept.length).toBeLessThan(strangers.length); // the unused ones are gone
      expect(kept.map((e) => e.name)).not.toContain('Unused Name0');
      const full = createRedactor(profile, [linked, ...strangers]);
      const lean = createRedactor(profile, [linked, ...kept]);
      for (const t of TEXTS) expect(lean.text(t), t).toBe(full.text(t));
      for (const t of [haystack, ...TEXTS.map((x) => x.toUpperCase())])
        expect(lean.text(t), t).toBe(full.text(t));
    });

  it('keeps an entity whose pseudonym alone appears, so it still protects a longer pseudonym', () => {
    const kept = relevantNameOnly(strangers, 'it said Person Q once');
    expect(kept.map((e) => e.name)).toContain('Zed Quince');
  });

  it('drops everyone when nothing is there, and collects every string of a nested value', () => {
    expect(relevantNameOnly(strangers, '')).toEqual([]);
    expect(relevantNameOnly(strangers, 'nothing at all')).toEqual([]);
    expect(collectStrings({ a: ['x', { b: 'y' }], c: 3, d: null }).sort()).toEqual(['x', 'y']);
  });
});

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

// MM.3c.1: a spelling typed for numerology or gematria names the person when it is pasted into a note, so an entity whose
// only mention is its spelling is still a candidate, and the lean redactor gives the bytes of the full one.
describe('relevantNameOnly: spellings', () => {
  const spelled = person('Odette Marsh', {
    pseudonym: 'Person O',
    spellings: { latin: 'Odet Marshal', hebrew: 'אודט מרש' },
  });
  const others = [
    spelled,
    person('Unspelled Wren', { pseudonym: 'Person W', spellings: null }),
    person('Initials Only', { pseudonym: 'Person I', spellings: { latin: 'IO' } }),
  ];

  it('keeps the entity whose Latin spelling, or Hebrew one with its points, is in the text', () => {
    expect(relevantNameOnly(others, 'my note: odet MARSHAL asked').map((e) => e.name)).toEqual([
      'Odette Marsh',
    ]);
    expect(relevantNameOnly(others, 'ושאלתי את אָודֶט מַרְש').map((e) => e.name)).toEqual([
      'Odette Marsh',
    ]);
    expect(relevantNameOnly(others, 'nothing of theirs here')).toEqual([]);
  });

  it('a spelling of two capitals is looked for as written', () => {
    expect(relevantNameOnly(others, 'we met at noon')).toEqual([]);
    expect(relevantNameOnly(others, 'IO said so').map((e) => e.name)).toEqual(['Initials Only']);
  });

  for (const profile of ['pseudonymize', 'strip'] as const)
    it(`gives the same text as the full list under ${profile}`, () => {
      const text = 'Odet Marshal, אודט מרש, io and IO met Unspelled Wren';
      const kept = relevantNameOnly(others, text);
      const full = createRedactor(profile, others);
      const lean = createRedactor(profile, kept);
      expect(lean.text(text)).toBe(full.text(text));
      expect(full.text(text)).not.toContain('Odet Marshal');
      expect(full.text(text)).not.toContain('אודט');
    });
});

// J2: the relevance filter compiled the redactor's full pattern for every stranger on every export (about 2 ms each, so
// 2 s for a thousand people, 20 s for ten thousand, and the mcp tools pay it too). A bare-literal pre-check now rules most
// people out first. It must never rule out someone the redactor's matcher would find: compared here with testing every
// person with that matcher, on tricky spellings.
import {
  type NameTerm,
  nameReplacer,
  pseudonymOf,
  type RedactableEntity,
  roleWord,
  stripEmails,
  stripPhones,
} from '@seshatlas/core';
import { describe, expect, it, vi } from 'vitest';

const built = vi.hoisted(() => ({ n: 0 }));
vi.mock('@seshatlas/core', async (orig) => {
  const core = await orig<typeof import('@seshatlas/core')>();
  return {
    ...core,
    nameReplacer: (...a: Parameters<typeof core.nameReplacer>) => {
      built.n++;
      return core.nameReplacer(...a);
    },
  };
});

const { relevantNameOnly } = await import('./relevant.js');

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

/**
 * What the filter did before the pre-check: the redactor's matcher on every person, on the text as the redactor sees it
 * (composed, with emails and phone numbers already taken out: M4.2 review, K8).
 */
const naive = (list: readonly RedactableEntity[], raw: string) =>
  list.filter((e) => {
    const haystack = stripPhones(stripEmails(raw.normalize('NFC')));
    const at = (text: string, alias = false): NameTerm => ({ text, replacement: '\u0000', alias });
    const terms = [
      at(e.name),
      ...(e.aliases ?? []).map((a) => at(a, true)),
      at(pseudonymOf(e)),
      at(roleWord(e)),
    ];
    return nameReplacer(terms)(haystack) !== haystack;
  });

describe('relevantNameOnly pre-check', () => {
  it('builds the redactor matcher only for people whose spellings occur, not for the whole journal', () => {
    const people = Array.from({ length: 300 }, (_, i) =>
      person(`Journal Person${i} Surname${i}`, { aliases: [`Nick${i}q`] }),
    );
    built.n = 0;
    const found = relevantNameOnly(people, 'Does JOURNAL person7 surname7 know? Nick8q says so.');
    expect(found.map((e) => e.name)).toEqual([
      'Journal Person7 Surname7',
      'Journal Person8 Surname8',
    ]);
    expect(built.n).toBe(2);
    built.n = 0;
    expect(relevantNameOnly(people, 'Nothing from the list.')).toEqual([]);
    expect(built.n).toBe(0);
  });

  it('never rules out a person the redactor would find (tricky spellings, seeded)', () => {
    let seed = 20261104;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)] as T;
    const NAMES = [
      'Ann',
      'Ann Lee',
      'AT',
      'Jo',
      'Al​ex',
      'Ａｌｅｘa',
      'José',
      'José',
      'O’Brien',
      "O'Brien",
      '小亚',
      '小亚怎么',
      '李',
      'Νίκος',
      'ΝΊΚΟΣ',
      'Σοφός',
      'a  b',
      'A-B',
      'a‑b',
      'Mr Smith',
      'Smith',
      'Straße',
      'STRASSE',
      'ẞ',
      'ß',
      'ſun',
      'sun',
      'Kelvin',
      'Kelvin',
      'İstanbul',
      'ISTANBUL',
      '가나다',
      'カタカナ',
      'ｶﾀｶﾅ',
      'x@y.com',
      'Person A',
      'Person B',
      'ab',
      'abc',
      '(Ann)',
      'Ann-',
    ];
    const SEP = [' ', '  ', '\n', '.', ',', '-', '的', '​', ' ', "'", '’', '(', ')'];
    for (let round = 0; round < 400; round++) {
      const people = Array.from({ length: 2 + Math.floor(rnd() * 8) }, () =>
        person(pick(NAMES), {
          aliases: rnd() < 0.4 ? [pick(NAMES)] : [],
          pseudonym: rnd() < 0.5 ? pick(['Person A', 'Person C', 'Person AA']) : undefined,
          relationship: pick([null, 'uncle', 'friend']),
        }),
      );
      const text = Array.from(
        { length: 1 + Math.floor(rnd() * 6) },
        (_, i) => (i ? pick(SEP) : '') + pick(rnd() < 0.8 ? NAMES : ['Person A', 'Person C']),
      ).join('');
      expect(
        relevantNameOnly(people, text).map((e) => e.id),
        JSON.stringify({ text, people: people.map((e) => [e.name, e.aliases, e.pseudonym]) }),
      ).toEqual(naive(people, text).map((e) => e.id));
    }
  }, 60_000);
});

// M4.2 review (K4, K6): the case-insensitive name rule against hostile spellings, and the "which strangers can a bundle
// name" pre-check against the redactor it stands in for. A pre-check that rules out someone the redactor would have
// found is a leak; one that rules out nobody is a stall (J2). Both are compared with the real thing, seeded.

import type { ExportResult, ReadingDetail } from '@seshatlas/core';
import {
  createRedactor,
  type NameTerm,
  nameReplacer,
  type RedactableEntity,
  type RedactionProfile,
} from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { textScrubber } from '../entities/scrub.js';
import { callTool, localToken } from '../mcp/testing.js';
import { testServer, threeCard } from '../test/harness.js';
import { relevantNameOnly } from './relevant.js';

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

describe('K4: case-insensitive means every way a keyboard writes the name in capitals', () => {
  const T = (text: string, alias = false): NameTerm => ({ text, replacement: 'X', alias });
  const hides = (name: string, written: string) =>
    nameReplacer([T(name)])(`so ${written} said`) === 'so X said';

  it.each([
    ['Weiß', 'WEISS'],
    ['Weiß', 'weiss'],
    ['Weiss', 'WEIß'],
    ['Strauß', 'STRAUSS'],
    ['Groß Müller', 'GROSS MÜLLER'],
    ['Straße', 'STRASSE'],
    ['STRASSE', 'Straße'],
    ['ẞ ẞ', 'ss ss'],
    ['Ismail', 'İSMAİL'],
    ['Ismail', 'ısmaıl'],
    ['İsmail', 'ISMAIL'],
    ['İsmail', 'ismail'],
    ['İsmail', 'İSMAİL'],
    ['ısmail', 'ISMAIL'],
    ['Işık', 'IŞIK'],
    ['Kelvin', 'KELVIN'],
    ['Kelvin', 'Kelvin'],
    ['ANNA', 'Anna'],
    ['JOHN SMITH', 'john  smith'],
    ['Émile', 'ÉMILE'],
    ['Émile', 'ÉMILE'],
    ['Alex', 'ＡＬＥＸ'],
  ])('%j is hidden when written %j', (name, written) => {
    expect(hides(name, written)).toBe(true);
  });

  it('the ß and İ rule does not reach into other words or into a case-sensitive alias', () => {
    const r = nameReplacer([T('Mas')]);
    expect(r('Maß and Mass and MAS')).toBe('Maß and Mass and X'); // "Mas" is not "Mass"
    expect(nameReplacer([T('Mass')])('Maß')).toBe('X');
    // alias SS is exact: the capital ß is "SS", the small one is "ss"
    const alias = nameReplacer([T('SS', true)]);
    expect(alias('ss ß SS ẞ')).toBe('ss ß X X');
    // dotted capitals keep their case for an alias of capitals
    expect(nameReplacer([T('İI', true)])('İI ii iI')).toBe('X ii iI');
  });

  it('terms that are not names keep their boundaries (nothing is cut out of a longer word)', () => {
    const r = nameReplacer([T('Ann')]);
    expect(r('Anna ANNE Ann')).toBe('Anna ANNE X');
    expect(nameReplacer([T('Ismail')])('Ismailia')).toBe('Ismailia');
  });
});

describe('K4: the new rule, attacked', () => {
  const run = (terms: NameTerm[], text: string) => nameReplacer(terms)(text);
  const N = (text: string, replacement: string): NameTerm => ({ text, replacement });
  const A = (text: string, replacement: string): NameTerm => ({ text, replacement, alias: true });

  it('alias AT and name At: the order of the list never decides', () => {
    const text = 'at At AT aT';
    const a = run([A('AT', 'ALIAS'), N('At', 'NAME')], text);
    const b = run([N('At', 'NAME'), A('AT', 'ALIAS')], text);
    expect(a).toBe(b);
    expect(a).toBe('NAME NAME NAME NAME'); // a name is never case-sensitive, so it hides every spelling
    // an alias AT beside a different person called "Atlas": nothing of "at" or "Atlas" is hidden by AT
    expect(run([A('AT', 'ALIAS'), N('Atlas', 'MAP')], 'at AT Atlas ATLAS atlas')).toBe(
      'at ALIAS MAP MAP MAP',
    );
    expect(run([N('Atlas', 'MAP'), A('AT', 'ALIAS')], 'at AT Atlas ATLAS atlas')).toBe(
      'at ALIAS MAP MAP MAP',
    );
  });

  it('two or three capitals are exact in every script and width; one letter more is not', () => {
    const alias = (a: string, text: string) => run([A(a, 'X')], text);
    expect(alias('ＡＴ', 'AT at ＡＴ ａｔ')).toBe('X at X ａｔ'); // full-width capitals fold to AT
    expect(alias('ÀT', 'ÀT àt ÀT')).toBe('X àt X');
    expect(alias('ΑΤ', 'ΑΤ ατ AT')).toBe('X ατ AT'); // Greek capitals are not the Latin ones
    expect(alias('ЖК', 'ЖК жк')).toBe('X жк');
    expect(alias('KK', 'KK kk KK')).toBe('X kk X'); // Kelvin sign folds to K
    expect(alias('ATK', 'ATK atk Atk ATKINS ATK2 xATK ATK.')).toBe('X atk Atk ATKINS ATK2 xATK X.');
    expect(alias('MJWS', 'MJWS mjws Mjws')).toBe('X X X'); // four capitals: any case
    expect(alias('A B', 'A B a b')).toBe('X X'); // several words: any case
    expect(alias('AT', 'at')).toBe('at');
  });

  it('an alias of capitals plus a mark or a digit is not an acronym and matches in any case (the safe side)', () => {
    expect(run([A('AT2', 'X')], 'at2 AT2')).toBe('X X');
    expect(run([A('A.T.', 'X')], 'a.t. A.T.')).toBe('X X');
    expect(run([A('ǅ', 'X')], 'ǆ Ǆ ǅ')).toBe('X X X'); // titlecase digraph: not Lu, so any case
  });

  it('entities ANNA, Anna and an alias ANNA are one person for the matcher, and idempotent', () => {
    const terms = [N('ANNA', 'P1'), N('Anna', 'P1'), A('ANNA', 'P1'), N('P1', 'P1')];
    const once = run(terms, 'Anna ANNA anna aNNa');
    expect(once).toBe('P1 P1 P1 P1');
    expect(run(terms, once)).toBe(once);
  });

  it('a stranger written in capitals inside a longer all-caps sentence is hidden, the sentence is not', () => {
    const r = createRedactor('pseudonymize', [
      person('Dana Cho', { pseudonym: 'Person D', aliases: ['DC'] }),
    ]);
    expect(r.text('I MET DANA CHO AT THE STATION. DC SAID HI. dc and Dc did not.')).toBe(
      'I MET Person D AT THE STATION. Person D SAID HI. dc and Dc did not.',
    );
  });

  it('hostile regex-looking names are text, and cost nothing', () => {
    const hostile = [
      '(a+)+$',
      '(a|aa)+',
      '.*',
      '[a-z]+',
      'a|b',
      '\\',
      '\\d+',
      '^',
      '$',
      'a{1,99999}',
      '(?<n>x)',
      '\\1',
      '(?=x)',
      '(?!x)',
      '*',
      '+',
      '?',
      '(',
      ')',
      '[',
      ']',
      '{',
      '}',
      '|',
      '/',
      '\\u{1F600}',
      '(a*)*b',
      'x'.repeat(200),
      'a '.repeat(60),
    ];
    for (const name of hostile) {
      const text = `${name} and ${name.toUpperCase()} and plain aaaa b x`;
      const start = performance.now();
      const out = nameReplacer([N(name, 'P'), A(name, 'P')])(text);
      expect(performance.now() - start, name).toBeLessThan(200);
      if ([...name].length >= 2 && /^[\p{L}\p{N}]/u.test(name)) expect(out).toContain('P');
      expect(out).toContain('plain aaaa b x');
    }
    const flood = `${'a'.repeat(100_000)} ${' '.repeat(100_000)}${'AT '.repeat(30_000)}`;
    const start = performance.now();
    nameReplacer([N('(a+)+$', 'P'), A('AT', 'Q'), N('a a a a a b', 'R')])(flood);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('K6: the pre-check never rules out a stranger the redactor would hide, and does not let everyone through', () => {
  const NAMES = [
    'Anna',
    'ANNA',
    'Anna Lee',
    'ANNA LEE',
    'AT',
    'JT',
    'ATK',
    'MJWS',
    'At',
    'Jo',
    'JO',
    'Weiß',
    'WEISS',
    'Straße',
    'İsmail',
    'Ismail',
    'Işık',
    'José',
    'JOSÉ',
    'O’Brien',
    "O'Brien",
    'Ａｌｅｘ',
    'Alex',
    'ÀT',
    'ΑΤ',
    'ЖК',
    '小亚',
    '李',
    '가나다',
    'Person A',
    'x@y.com',
    '(Ann)',
    'a  b',
    'A-B',
    'Kelvin',
    'ß',
    'ǅ',
  ];
  const SEP = [
    ' ',
    '  ',
    '\n',
    '.',
    ',',
    '-',
    '_',
    '2',
    'x',
    '的',
    String.fromCharCode(0x200b),
    '(',
    ')',
    "'",
    '’',
    '/',
  ];
  const CASES: ((s: string) => string)[] = [
    (s) => s,
    (s) => s.toUpperCase(),
    (s) => s.toLowerCase(),
    (s) => s.normalize('NFD'),
    (s) => s.toLocaleUpperCase('tr'),
    (s) => s.toLocaleUpperCase('de'),
  ];

  it('rebuilds exactly the bytes of the redactor over everyone, under both profiles (seeded)', () => {
    let seed = 20261104;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)] as T;
    for (let round = 0; round < 250; round++) {
      const people = Array.from({ length: 2 + Math.floor(rnd() * 9) }, () =>
        person(pick(NAMES), {
          aliases: rnd() < 0.5 ? [pick(NAMES), ...(rnd() < 0.3 ? [pick(NAMES)] : [])] : [],
          pseudonym: rnd() < 0.4 ? pick(['Person A', 'Person C', 'Person AA', 'P1']) : undefined,
          relationship: pick([null, 'uncle', 'friend', 'AT']),
        }),
      );
      const text = Array.from(
        { length: 1 + Math.floor(rnd() * 7) },
        (_, i) =>
          (i ? pick(SEP) : '') + pick(CASES)(pick(rnd() < 0.85 ? NAMES : ['Person A', 'Person C'])),
      ).join('');
      for (const profile of ['pseudonymize', 'strip'] as RedactionProfile[]) {
        const all = createRedactor(profile, people).text(text);
        const some = createRedactor(profile, relevantNameOnly(people, text)).text(text);
        expect(
          some,
          JSON.stringify({
            profile,
            text,
            people: people.map((e) => [e.name, e.aliases, e.pseudonym]),
          }),
        ).toBe(all);
      }
    }
  }, 90_000);

  it('K7: whoever a found person names in their relationship counts too (the role word carries it)', () => {
    const alex = person('Alex Tan', { relationship: "Alice Wong's sister-in-law" });
    const alice = person('Alice Wong', { relationship: 'neighbour' });
    const bob = person('Bob Lim', { relationship: 'Alice Wong'.toUpperCase() });
    const carol = person('Carol Ng');
    const text = 'I met Alex Tan today.';
    expect(relevantNameOnly([alex, alice, bob, carol], text).map((e) => e.name)).toEqual([
      'Alex Tan',
      'Alice Wong',
    ]);
    // a chain: the second person names a third in theirs
    const dan = person('Dan Roe', { relationship: "Eve Fox's cousin" });
    const eve = person('Eve Fox');
    expect(relevantNameOnly([eve, dan, carol], 'Dan Roe called').map((e) => e.name)).toEqual([
      'Eve Fox',
      'Dan Roe',
    ]);
    for (const profile of ['pseudonymize', 'strip'] as RedactionProfile[]) {
      const all = createRedactor(profile, [alex, alice]).text(text);
      const some = createRedactor(profile, relevantNameOnly([alex, alice], text)).text(text);
      expect(some).toBe(all);
      expect(some).not.toMatch(/alice|wong/i);
    }
  });

  it('K8: the pre-check sees what the redactor sees (composed, and with emails and phones taken out)', () => {
    const korean = person('가나다');
    expect(relevantNameOnly([korean], `${'가나다'.normalize('NFD')} nodded`)).toEqual([korean]);
    const cyr = person('ЖК');
    // the e-mail goes first, and "ЖК" is then a word of its own
    const text = 'PERSON A.ЖК_X@Y.COM';
    expect(relevantNameOnly([cyr], text)).toEqual([cyr]);
    expect(createRedactor('pseudonymize', [cyr]).text(text)).not.toContain('ЖК');
  });

  it('a short capital alias does not drag the whole journal through the matcher', () => {
    // Everyone has initials ("AT"); the text says "that", "at" and "state" like any text does.
    const people = Array.from({ length: 400 }, (_, i) =>
      person(`Firstname${i} Lastname${i}`, {
        aliases: [
          `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + (((i / 26) | 0) % 26))}`,
        ],
      }),
    );
    const text =
      'We looked at the state of that attic at five, and SEATTLE was ATTENTIVE. Firstname7 Lastname7 AT.';
    const hit = relevantNameOnly(people, text).map((e) => e.name);
    // "AT" written as capitals is Firstname0..'s initials (A + A... pattern): only exact words count, never "ATTIC"
    expect(hit).toContain('Firstname7 Lastname7');
    for (const e of relevantNameOnly(people, text)) {
      const alias = e.aliases?.[0] ?? '';
      expect(alias === 'AT' || e.name === 'Firstname7 Lastname7', e.name).toBe(true);
    }
    expect(hit.length).toBeLessThan(400 / 26 + 2);
  });

  it('10 000 people with initials and nicknames: the bundle check stays well under the old cost', () => {
    const people = Array.from({ length: 10_000 }, (_, i) =>
      person(`Given${i} Family${i}`, {
        aliases: [
          `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + (((i / 26) | 0) % 26))}`,
          `Nick${i}x`,
        ],
      }),
    );
    const text = `${'We looked at the state of that attic at five. '.repeat(400)}GIVEN12 FAMILY12 and Nick34x and AT.`;
    const start = performance.now();
    const found = relevantNameOnly(people, text);
    const took = performance.now() - start;
    expect(found.map((e) => e.name)).toEqual(expect.arrayContaining(['Given12 Family12']));
    expect(found.length).toBeLessThan(60);
    expect(took).toBeLessThan(20_000); // about 0.5 s alone, 1.1 s in ADR-0033; before K6 it was tens of seconds
  }, 90_000);
});

describe('K4: the purge scrub with capitals', () => {
  const plain = { mentions: false, plain_names: true };
  const target = { name: 'ANNA LEE', aliases: ['AT', 'ß'], pseudonym: 'Person A1' };

  it('hides the name in any spelling and the short alias only as written', () => {
    const s = textScrubber(target, [], 'gone', plain);
    expect(s.text('Anna Lee, ANNA  LEE, anna lee; AT, at, At, Person A1')).toBe(
      'gone, gone, gone; gone, at, At, gone',
    );
  });

  it('a longer name of someone else around the alias stays, in any case', () => {
    const s = textScrubber(target, ['Atkins', 'At Home'], 'gone', plain);
    expect(s.text('ATKINS at AT, At Home, AT HOME, AT')).toBe(
      'ATKINS at gone, At Home, AT HOME, gone',
    );
  });

  it('a term two people share is left alone and counted, whatever its case', () => {
    const s = textScrubber(
      { name: 'Anna', aliases: [], pseudonym: 'Person A1' },
      ['ANNA'],
      'gone',
      plain,
    );
    expect(s.skipped).toBeGreaterThan(0);
    expect(s.text('Anna ANNA')).toBe('Anna ANNA');
  });
});

describe('K4, K7, K8: through a real owner export and a real MCP bundle', () => {
  it('hides strangers written in capitals, with ß, named in a role word, or decomposed', async () => {
    const solo = await testServer();
    try {
      const o = solo.client;
      await o.setup();
      const make = (b: Record<string, unknown>) => o.ok(o.post('/api/entities', b), 201);
      await make({ type: 'person', name: 'Weiß Müller', aliases: ['WM'] });
      // K7: the role word under `strip` is a relationship that names another stranger who is not in the reading
      await make({ type: 'person', name: 'Alex Tan', relationship: "Alice Wong's sister-in-law" });
      await make({ type: 'person', name: 'Alice Wong' });
      await make({ type: 'person', name: '가나다' });
      const id = (
        await o.ok<ReadingDetail>(
          o.post(
            '/api/readings',
            threeCard({
              question: `Does WEISS MÜLLER know? weiß müller did. WM did, wm did not. Alex Tan asked. ${'가나다'.normalize('NFD')} nodded.`,
            }),
          ),
          201,
        )
      ).reading.id;
      const check = (text: string) => {
        expect(text).not.toMatch(/weiss|weiß|müller|alice|wong|alex|tan\b/i);
        expect(text).not.toContain('가나다');
        expect(text).not.toContain('가나다'.normalize('NFD'));
        expect(text).not.toContain('WM did');
        expect(text).toContain('wm did not');
      };
      for (const redaction_profile of ['pseudonymize', 'strip'] as const) {
        const out = await o.ok<ExportResult>(
          o.post(`/api/readings/${id}/exports`, {
            destination: 'clipboard',
            format: 'markdown',
            redaction_profile,
          }),
          201,
        );
        check(out.content);
      }
      for (const redaction_profile of ['pseudonymize', 'strip'] as const) {
        const t = await localToken(o, { redaction_profile, scopes: ['readings:read'] });
        const out = await callTool(solo.app, t.token, 'get_context_bundle', { reading_id: id });
        expect(out.isError).toBe(false);
        check(out.text);
      }
    } finally {
      await solo.close();
    }
  }, 60_000);
});

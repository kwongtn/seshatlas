// D5 (docs/security-review.md): names must be found whatever width, invisible characters or
// normalisation form they were typed in, while the text around them stays exactly as written.
import { describe, expect, it } from 'vitest';
import { nameReplacer, termBody } from './names.js';
import { createRedactor } from './redactor.js';
import type { RedactableEntity } from './types.js';

const alex: RedactableEntity = {
  id: '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b',
  type: 'person',
  name: 'Alex Tan',
  aliases: ['Alex', 'AT', 'Ｓａｎｄｙ'],
  pseudonym: 'Person A',
};
const zoe: RedactableEntity = { id: 'z', type: 'person', name: 'Zoë', pseudonym: 'Person Z' };
const zoeNfd: RedactableEntity = {
  id: 'y',
  type: 'person',
  name: 'Re\u0301my',
  pseudonym: 'Person R',
};
const damin: RedactableEntity = {
  id: 'd',
  type: 'person',
  name: '陈大明',
  aliases: ['欧阳 娜娜', '李郎'],
  pseudonym: '甲',
};
const meiling: RedactableEntity = {
  id: 'm',
  type: 'person',
  name: '美玲',
  // Traditional and Simplified are different code points; the owner adds the other form as an alias.
  aliases: ['美鈴'],
  pseudonym: '乙',
};
const entities = [alex, zoe, zoeNfd, damin, meiling];
const pseudo = createRedactor('pseudonymize', entities);
const names = nameReplacer(
  entities.flatMap((e) => [
    { text: e.name, replacement: e.pseudonym ?? '' },
    ...(e.aliases ?? []).map((text) => ({ text, replacement: e.pseudonym ?? '', alias: true })),
  ]),
);

const ZW = ['\u200B', '\u200C', '\u200D', '\u2060', '\uFEFF', '\u00AD'];
const BIDI = ['\u200E', '\u200F', '\u202A', '\u202B', '\u202C', '\u202D', '\u202E', '\u2066'];

describe('D5: names in other spellings', () => {
  it.each([
    ['Ａｌｅｘ Ｔａｎ said hi', 'Person A said hi'], // fullwidth Latin name
    ['ａｌｅｘ said hi', 'Person A said hi'], // fullwidth alias, case-insensitive
    ['Ａｌｅｘ\u3000Ｔａｎ came', 'Person A came'], // fullwidth space inside a fullwidth name
    ['Alex\u3000Tan came', 'Person A came'], // ideographic space inside a Latin name
    ['Sandy is here', 'Person A is here'], // alias stored fullwidth, typed ASCII
    ['我和Ａｌｅｘ去开会', '我和Person A去开会'], // CJK neighbours still a boundary
    ['Zoe\u0308 called', 'Person Z called'], // decomposed text, precomposed name
    ['Rémy called', 'Person R called'], // precomposed text, decomposed name
    ['欧阳\u3000娜娜来了', '甲来了'], // ideographic space between CJK name parts
    ['陈\u2F24明很紧张', '甲很紧张'], // Kangxi radical U+2F24 for 大
    ['李\uF92C到了', '甲到了'], // CJK compatibility ideograph U+F92C for 郎
    ['美鈴和美玲', '乙和乙'], // Traditional form covered by its alias
  ])('%j -> %j', (input, output) => {
    expect(names(input)).toBe(output);
    expect(pseudo.text(input)).toBe(output);
  });

  it.each(ZW)('finds a name with U+%s inside it', (zw) => {
    const code = zw.codePointAt(0)?.toString(16);
    expect(names(`hi Al${zw}ex and A${zw}lex T${zw}an!`), code).toBe('hi Person A and Person A!');
    expect(names(`陈${zw}大明`), code).toBe('甲');
  });

  it.each(BIDI)('finds a name with bidi control U+%s around and inside it', (b) => {
    const code = b.codePointAt(0)?.toString(16);
    expect(names(`x ${b}Alex${b} y`), code).toBe(`x ${b}Person A${b} y`);
    expect(names(`x Al${b}ex${'\u202C'} y`), code).toBe(`x Person A${'\u202C'} y`);
  });

  it('keeps word boundaries in every spelling', () => {
    for (const s of [
      'Alexander',
      'Ａｌｅｘａｎｄｅｒ',
      'Alex\u200Bander',
      'Ａｌｅｘ\u00ADａｎｄｅｒ',
      'metalex',
      'ｍｅｔａｌｅｘ',
    ])
      expect(names(s)).toBe(s);
  });

  it('keeps every character outside a match exactly as written', () => {
    const s = '好，Ａｌｅｘ。真的！\u200B ①\u3000ﬁne ｘ\u200D ＡＢＣ（注）';
    expect(names(s)).toBe('好，Person A。真的！\u200B ①\u3000ﬁne ｘ\u200D ＡＢＣ（注）');
    expect(pseudo.text(s)).toBe(names(s));
    const untouched = '，。！？；：「」（）\u3000①ﬁ\u200B\u202Eabc\u2066';
    expect(names(untouched)).toBe(untouched);
  });

  it('is idempotent with these spellings', () => {
    for (const s of [
      'Ａｌｅｘ and Al\u200Dex met 陈\u2F24明 and 李\uF92C',
      'Zoe\u0308 and Re\u0301my, ＡＴ and AT',
      '\u202EAlex\u202C，美鈴。',
    ])
      expect(names(names(s))).toBe(names(s));
  });

  it('keeps acronym aliases case-sensitive in fullwidth too', () => {
    expect(names('ＡＴ said meet at noon')).toBe('Person A said meet at noon');
    expect(names('ａｔ noon, Ａｔ least')).toBe('ａｔ noon, Ａｔ least');
    expect(names('A\u200BT said')).toBe('Person A said');
  });

  it('counts the minimum term length after normalising', () => {
    const r = nameReplacer([
      { text: 'X\u200B', replacement: 'Q' },
      { text: '\u00ADＹ', replacement: 'Q' },
    ]);
    expect(r('X marks Y here')).toBe('X marks Y here');
  });

  it('scans 2 MB of adversarial non-ASCII text in linear time', () => {
    const inputs = [
      'Ａ\u200B'.repeat(1_000_000),
      'ｅ\u0301'.repeat(1_000_000),
      'Ａｌｅｘ\u200B，'.repeat(333_000),
      '陈\u200D大'.repeat(700_000),
    ];
    for (const s of inputs) {
      const t0 = performance.now();
      pseudo.text(s);
      const ms = performance.now() - t0;
      expect(ms).toBeLessThan(3000);
    }
  }, 20_000);
});

describe('mention mode (purge scrub, ADR-0024)', () => {
  const swap = nameReplacer(
    [
      { text: 'Alex Tan', replacement: 'a1b2c3d4' },
      { text: 'Alex', replacement: 'a1b2c3d4' },
      { text: 'AT', replacement: 'a1b2c3d4' },
      { text: '陈大明', replacement: 'a1b2c3d4' },
    ],
    { mentions: true },
  );

  it('replaces only what follows an @', () => {
    expect(swap('Asked @Alex Tan about Alex and @alex.')).toBe(
      'Asked @a1b2c3d4 about Alex and @a1b2c3d4.',
    );
    expect(swap('我和@陈大明去了，陈大明很好')).toBe('我和@a1b2c3d4去了，陈大明很好');
  });

  it('leaves emails and longer words alone', () => {
    expect(swap('mail me@alex.example or x@Alexander')).toBe('mail me@alex.example or x@Alexander');
    expect(swap('@Alexander and @Alex2')).toBe('@Alexander and @Alex2');
  });

  it('matches the width and invisible-character spellings the importer links', () => {
    expect(swap('＠Ａｌｅｘ ok')).toBe('@a1b2c3d4 ok');
    expect(swap('@Al\u200Bex ok')).toBe('@a1b2c3d4 ok');
  });

  it('does not make an acronym alias case-sensitive after an @', () => {
    expect(swap('@at noon, at noon')).toBe('@a1b2c3d4 noon, at noon');
  });

  it('is idempotent', () => {
    const once = swap('hi @Alex');
    expect(swap(once)).toBe(once);
  });
});

describe('termBody (the pre-check of the unlinked-names filter, J2)', () => {
  it('is the term as nameReplacer normalises it, without the boundary parts', () => {
    expect(termBody('Ａｌｅｘ\u200B  Tan')).toBe('Alex\\s+Tan');
    expect(termBody('O\u2019Brien (Jr.)')).toBe("O'Brien\\s+\\(Jr\\.\\)");
    expect(termBody('小亚')).toBe('小亚');
  });

  it('is null where nameReplacer ignores the term', () => {
    expect(termBody('A')).toBeNull();
    expect(termBody('\u200B A \u200B')).toBeNull();
    expect(nameReplacer([{ text: 'A', replacement: 'X' }])('A and a')).toBe('A and a');
  });
});

// J4 (ADR-0034): a name is found in any case; only an alias of two or three capitals in one word ("AT") is exact.
describe('J4: case-insensitive names, case-sensitive short aliases', () => {
  const person = (id: string, name: string, aliases: string[] = []): RedactableEntity => ({
    id,
    type: 'person',
    name,
    aliases,
    pseudonym: `Person ${id.toUpperCase()}`,
  });
  const redact = (list: RedactableEntity[]) => {
    const r = createRedactor('pseudonymize', list);
    return (s: string) => r.text(s);
  };

  it('redacts every spelling of a name stored in capitals', () => {
    expect(redact([person('a', 'ANNA')])('Anna met ANNA and anna')).toBe(
      'Person A met Person A and Person A',
    );
    expect(redact([person('b', 'JOHN SMITH')])('John Smith, john  smith, JOHN SMITH')).toBe(
      'Person B, Person B, Person B',
    );
    // Even three and two letters: a primary name is never case-sensitive.
    expect(redact([person('c', 'BOB')])('Bob and bob and BOB')).toBe(
      'Person C and Person C and Person C',
    );
    expect(redact([person('d', 'AL')])('Al, al and AL, but not alone')).toBe(
      'Person D, Person D and Person D, but not alone',
    );
  });

  it('redacts a name that is stored twice in different case (the duplicate check is not fail-open)', () => {
    for (const list of [
      [person('a', 'ANNA'), person('b', 'Anna')],
      [person('b', 'Anna'), person('a', 'ANNA')],
    ])
      expect(redact(list)('Anna met ANNA and anna')).not.toMatch(/anna/i);
  });

  it('keeps an alias of 2 or 3 capitals exact', () => {
    const r = redact([person('a', 'Alex Tan', ['AT', 'ATK'])]);
    expect(r('AT said meet at noon, At least, aT')).toBe(
      'Person A said meet at noon, At least, aT',
    );
    expect(r('ATK, atk, Atk')).toBe('Person A, atk, Atk');
    expect(r('我和ATK去，at小明')).toBe('我和Person A去，at小明');
    expect(r('Ａｔ and ＡＴ and A\u200BT')).toBe('Ａｔ and Person A and Person A');
  });

  it('matches an alias of four capitals, or of several words, in any case', () => {
    const r = redact([person('a', 'Alex Tan', ['ANNA', 'A B', 'JOHN SMITH'])]);
    expect(r('Anna, anna, ANNA')).toBe('Person A, Person A, Person A');
    expect(r('a b, A B and A  b')).toBe('Person A, Person A and Person A');
    expect(r('john smith and John Smith')).toBe('Person A and Person A');
  });

  it('does not let a name drop an alias that differs only in case, nor the other way round', () => {
    // alias `AT` of one person, name `At` of another, both orders: the name still redacts "at".
    const a = person('a', 'Alex Tan', ['AT']);
    const b = person('b', 'At');
    for (const list of [
      [a, b],
      [b, a],
    ])
      expect(redact(list)('AT and At and at').replace(/Person [AB]/g, 'X')).toBe('X and X and X');
    // Two aliases `AT` and `At`: the second is not a duplicate of the first.
    const both = person('c', 'Cy Rus', ['AT', 'At']);
    expect(redact([both])('AT and At and at')).toBe('Person C and Person C and Person C');
    // The exact alias alone leaves the lower-case word alone.
    expect(redact([person('c', 'Cy Rus', ['AT'])])('AT and At and at')).toBe(
      'Person C and At and at',
    );
  });

  it('leaves CJK and the mentions mode as they were', () => {
    expect(redact([person('x', '小明', ['小亚'])])('小明和小亚')).toBe('Person X和Person X');
    const mention = nameReplacer([{ text: 'AT', replacement: 'q', alias: true }], {
      mentions: true,
    });
    expect(mention('@at noon, at noon')).toBe('@q noon, at noon');
  });

  it('is idempotent', () => {
    const r = redact([person('a', 'ANNA', ['AT']), person('b', 'JOHN SMITH', ['JS'])]);
    const s = 'Anna met ANNA and anna, john smith at noon; AT, js and JS, at';
    expect(r(r(s))).toBe(r(s));
  });

  it('keeps termBody, the prefilter body, matching whatever case the real pattern matched', () => {
    for (const t of ['AT', 'ANNA', 'JOHN SMITH']) {
      const body = new RegExp(termBody(t) ?? '', 'iu');
      expect(body.test(t)).toBe(true);
      expect(body.test(t.toLowerCase())).toBe(true);
    }
  });
});

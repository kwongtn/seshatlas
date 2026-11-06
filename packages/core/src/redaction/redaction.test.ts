import { describe, expect, it } from 'vitest';
import type { Entity } from '../domain/entity.js';
import { isCaseSensitiveTerm, nameReplacer } from './names.js';
import { stripEmails, stripPhones } from './patterns.js';
import { entityFloor, mayExport, resolveProfile, strictestProfile } from './profile.js';
import { createRedactor, pseudonymOf, roleWord } from './redactor.js';
import type { RedactableEntity } from './types.js';

const alex: RedactableEntity = {
  id: '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b',
  type: 'person',
  name: 'Alex Tan',
  aliases: ['Alex', 'AT'],
  relationship: 'colleague',
  pseudonym: 'Person A',
  birth: {
    datetime: '1995-03-02T09:40:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    location: { name: 'Kuala Lumpur, Malaysia', lat: 3.139, lon: 101.6869 },
    time_known: 'exact',
    calendar: 'solar',
  },
};
const xiaoming: RedactableEntity = {
  id: '0192f3a0-0000-7000-8000-00000000aaaa',
  type: 'person',
  name: '陈小明',
  aliases: ['小明'],
  relationship: '同事',
  pseudonym: '甲',
};
const lighthouse: RedactableEntity = {
  id: '0192f3a0-aaaa-7bbb-8ccc-ddddeeeeffff',
  type: 'project',
  name: 'Project Lighthouse',
  aliases: ['Lighthouse'],
  pseudonym: 'Project B',
};
const pseudo = createRedactor('pseudonymize', [alex, xiaoming, lighthouse]);
const strip = createRedactor('strip', [alex, xiaoming, lighthouse]);

describe('pseudonymize: names and aliases', () => {
  it.each([
    ['Alex Tan said hi', 'Person A said hi'],
    ['alex tan said hi', 'Person A said hi'], // Latin: case-insensitive
    ['ALEX said hi', 'Person A said hi'],
    ["Alex's plan", "Person A's plan"],
    ['Alex-led sprint', 'Person A-led sprint'],
    ['Alexander and Alexa are not Alex', 'Alexander and Alexa are not Person A'], // word boundaries
    ['metalex, Alex.', 'metalex, Person A.'],
    ['Alex  Tan (two spaces)', 'Person A (two spaces)'],
    ['Alex\nTan across a line', 'Person A across a line'],
    ['AT said meet at noon, At least', 'Person A said meet at noon, At least'], // acronym alias is case-sensitive
    ['AT&T is not AT', 'AT&T is not Person A'.replace('AT&T', 'Person A&T')], // & is a boundary
    ['陈小明很紧张', '甲很紧张'], // CJK: exact substring
    ['小明的邮箱', '甲的邮箱'],
    ['我和Alex去开会', '我和Person A去开会'], // mixed script: CJK neighbours count as boundaries
    ['Alex和小明', 'Person A和甲'],
    ['the Lighthouse beta and Project Lighthouse', 'the Project B beta and Project B'], // longest first
    ['lighthouses are not Lighthouse', 'lighthouses are not Project B'],
    ['« Alex »', '« Person A »'],
    ['Alex?Alex!Alex.', 'Person A?Person A!Person A.'],
  ])('%j -> %j', (input, output) => {
    expect(pseudo.text(input)).toBe(output);
  });

  it('is idempotent', () => {
    const samples = [
      'Alex Tan met 小明 at the Lighthouse; email alex@example.com, +60 12-345 6789.',
      '我和Alex去开会，陈小明也来了。',
      'Person A and Project B are already pseudonyms.',
    ];
    for (const s of samples) {
      expect(pseudo.text(pseudo.text(s))).toBe(pseudo.text(s));
      expect(strip.text(strip.text(s))).toBe(strip.text(s));
    }
  });

  it('keeps text as stored under none', () => {
    const none = createRedactor('none', [alex]);
    const s = 'Alex Tan, alex@example.com, +60 12-345 6789';
    expect(none.text(s)).toBe(s);
    expect(none.entityName(alex)).toBe('Alex Tan');
  });

  it('prefers real names over pseudonyms when they collide', () => {
    const a: RedactableEntity = {
      id: 'a',
      type: 'person',
      name: 'Person B',
      pseudonym: 'Person C',
    };
    const b: RedactableEntity = { id: 'b', type: 'person', name: 'Bo', pseudonym: 'Person B' };
    expect(createRedactor('pseudonymize', [a, b]).text('Person B met Bo')).toBe(
      'Person C met Person B',
    );
  });

  it('ignores one-character terms, which would rewrite every letter', () => {
    const x: RedactableEntity = { id: 'x', type: 'person', name: 'X', aliases: ['宝', ' '] };
    expect(createRedactor('pseudonymize', [x]).text('X marks 宝剑 here')).toBe('X marks 宝剑 here');
  });

  it('escapes regex syntax in names', () => {
    const odd: RedactableEntity = {
      id: 'o',
      type: 'other',
      name: 'C++ (beta)',
      pseudonym: 'Thing',
    };
    expect(createRedactor('pseudonymize', [odd]).text('we use C++ (beta) daily')).toBe(
      'we use Thing daily',
    );
    // Matched literally, never as a pattern: '.*' is the two characters, not "anything".
    expect(nameReplacer([{ text: '.*', replacement: 'Z' }])('abc a.*b')).toBe('abc aZb');
  });

  it('normalises text to NFC so composed and decomposed names match', () => {
    const jose: RedactableEntity = { id: 'j', type: 'person', name: 'José', pseudonym: 'Person J' };
    expect(createRedactor('pseudonymize', [jose]).text('José called')).toBe('Person J called');
  });

  it('derives a stable pseudonym when none is stored', () => {
    const e = { id: '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b', type: 'pet' as const };
    expect(pseudonymOf(e)).toBe('Pet 6F7A8B');
    expect(pseudonymOf(e)).toBe(pseudonymOf({ ...e }));
    expect(pseudonymOf({ ...e, pseudonym: '  ' })).toBe('Pet 6F7A8B');
  });

  it('is case-sensitive only for an alias of two or three capitals in one word (ADR-0034)', () => {
    const alias = (text: string) => isCaseSensitiveTerm({ text, alias: true });
    expect(alias('AT')).toBe(true);
    expect(alias('ATK')).toBe(true);
    expect(alias('ＡＴ')).toBe(true); // folded first
    expect(alias('ANNA')).toBe(false); // four letters
    expect(alias('A T')).toBe(false); // two words
    expect(alias('JOHN SMITH')).toBe(false);
    expect(alias('At')).toBe(false);
    expect(alias('A')).toBe(false);
    expect(alias('小明')).toBe(false);
    // A primary name, or any term without the flag, is never case-sensitive.
    expect(isCaseSensitiveTerm({ text: 'BOB' })).toBe(false);
    expect(isCaseSensitiveTerm({ text: 'AT', alias: false })).toBe(false);
  });
});

describe('strip: role words', () => {
  it.each([
    [{ relationship: 'colleague' }, '[a colleague]'],
    [{ relationship: 'uncle' }, '[an uncle]'],
    [{ relationship: 'university friend' }, '[a university friend]'],
    [{ relationship: 'hour-long acquaintance' }, '[an hour-long acquaintance]'],
    [{ relationship: 'my condo' }, '[my condo]'],
    [{ relationship: 'The landlord' }, '[The landlord]'],
    [{ relationship: '同事' }, '[同事]'],
    [{ relationship: null }, '[someone]'],
    [{ relationship: '  ' }, '[someone]'],
  ])('%j -> %s', (rel, word) => {
    expect(roleWord({ type: 'person', ...rel })).toBe(word);
  });

  it('falls back to the entity type', () => {
    expect(roleWord({ type: 'project' })).toBe('[a project]');
    expect(roleWord({ type: 'event' })).toBe('[an event]');
  });

  it('replaces mentions with the role word', () => {
    expect(strip.text('Alex Tan and 小明 work on Lighthouse')).toBe(
      '[a colleague] and [同事] work on [a project]',
    );
  });

  // M4 independent review I2: the relationship is free text; a name in it must not become the role word.
  it('does not let a name, alias or email in a relationship reach the role word', () => {
    const sister: RedactableEntity = {
      id: '0192f3a0-1111-7000-8000-000000000001',
      type: 'person',
      name: 'Mei Ling Tan',
      aliases: ['Meiling'],
      relationship: "Alex Tan's sister-in-law, mail mei@example.org, 小明的朋友",
      pseudonym: 'Person S',
    };
    const r = createRedactor('strip', [alex, xiaoming, sister]);
    const word = r.entityName(sister);
    expect(word).toBe("[a Person A's sister-in-law, mail [email], 甲的朋友]");
    expect(r.text('Meiling called')).toBe(`${word} called`);
    for (const secret of ['Alex', 'mei@example', '小明', 'Mei Ling'])
      expect(`${word} ${r.text('Mei Ling Tan wrote')}`).not.toContain(secret);
  });
});

describe('smart punctuation in names (M4 independent review I3)', () => {
  const obrien: RedactableEntity = {
    id: '0192f3a0-2222-7000-8000-000000000002',
    type: 'person',
    name: "Siobhán O'Brien",
    aliases: ['Jean-Luc', 'D’Arcy'],
    pseudonym: 'Person O',
  };
  const r = createRedactor('pseudonymize', [obrien]);

  it.each([
    ['Siobhán O’Brien called', 'Person O called'],
    ['Siobhán O\u02BCBrien called', 'Person O called'],
    [
      'Jean‑Luc (non-breaking hyphen) and Jean–Luc (en dash)',
      'Person O (non-breaking hyphen) and Person O (en dash)',
    ],
    ["D'Arcy and D’Arcy", 'Person O and Person O'],
  ])('%s', (text, out) => {
    expect(r.text(text)).toBe(out);
  });

  it('leaves the rest of the text as written', () => {
    expect(r.text('It’s Jean–Luc — really.')).toBe('It’s Person O — really.');
  });
});

describe('contact details', () => {
  it.each([
    ['mail alex.tan@example.com now', 'mail [email] now'],
    ['<a+b@sub.example.co.uk>', '<[email]>'],
    ['用户名 xiaoming@例子.中国 了', '用户名 [email] 了'],
    ['邮箱xiaoming@example.com。', '邮箱[email]。'],
    ['not an email: a@b', 'not an email: a@b'],
    ['@handle and user@ alone', '@handle and user@ alone'],
  ])('emails %j', (input, output) => {
    expect(stripEmails(input)).toBe(output);
  });

  it.each([
    ['call +60 12-345 6789 today', 'call [phone] today'],
    ['(03) 1234 5678', '[phone]'],
    ['+1 (555) 123-4567', '[phone]'],
    ['电话13800138000。', '电话[phone]。'],
    ['号码13800138000号', '号码[phone]号'],
    ['+86 138 0013 8000', '[phone]'],
    ['0123456789', '[phone]'],
    // Not phone numbers:
    ['on 2026-10-31 at 17:48', 'on 2026-10-31 at 17:48'],
    ['31/10/2026', '31/10/2026'],
    ['2025-2026', '2025-2026'],
    ['pi is 3.14159265', 'pi is 3.14159265'],
    ['1,234,567 cards', '1,234,567 cards'],
    ['1234567', '1234567'], // 7 digits
    ['2026-10-31T17:48:00+08:00', '2026-10-31T17:48:00+08:00'],
    ['ref A12345678', 'ref A12345678'], // part of a token
  ])('phones %j', (input, output) => {
    expect(stripPhones(input)).toBe(output);
  });

  // D5 follow-up (ADR-0024): contact details in full-width forms or with invisible characters inside.
  it.each([
    ['电话１３８００１３８０００。', '电话[phone]。'],
    ['call ＋６０　１２－３４５　６７８９ today', 'call [phone] today'],
    ['１３８\u200B００１３８０００', '[phone]'],
    ['（０３）　１２３４　５６７８', '[phone]'],
    // Folded forms of dates and decimals are still not phone numbers.
    ['on ２０２６－１０－３１ ok', 'on ２０２６－１０－３１ ok'],
    ['π ３．１４１５９２６５', 'π ３．１４１５９２６５'],
  ])('full-width phones %j', (input, output) => {
    expect(stripPhones(input)).toBe(output);
    expect(pseudo.text(input)).toBe(output);
  });

  it.each([
    ['写信给ａｌｅｘ＠ｅｘａｍｐｌｅ．ｃｏｍ。', '写信给[email]。'],
    ['x\u200B@example.com', '[email]'],
    ['ＡＬＥＸ＠例子．中国 了', '[email] 了'],
  ])('full-width emails %j', (input, output) => {
    expect(stripEmails(input)).toBe(output);
  });

  it('leaves the text around a full-width match exactly as written', () => {
    expect(stripPhones('，（。）１３８００１３８０００！Ａｌｅｘ…')).toBe(
      '，（。）[phone]！Ａｌｅｘ…',
    );
  });

  it('scans adversarial input in linear time', () => {
    const inputs = [
      'a'.repeat(200_000),
      `${'a.'.repeat(100_000)}@`,
      `x@${'b'.repeat(200_000)}`,
      '1'.repeat(200_000),
      '1 '.repeat(100_000),
      `${'-1'.repeat(100_000)}`,
    ];
    for (const s of inputs) {
      const t0 = performance.now();
      pseudo.text(s);
      expect(performance.now() - t0).toBeLessThan(500);
    }
  });
});

describe('birth, locations, dates', () => {
  it('coarsens birth data to year-month under pseudonymize', () => {
    expect(pseudo.birth(alex.birth)).toEqual({
      date: '1995-03',
      time: null,
      time_known: null,
      calendar: null,
      tz: null,
      place: null,
    });
  });

  it('keeps birth data and places when asked', () => {
    const keep = createRedactor('pseudonymize', [alex], {
      keep_birth_data: true,
      keep_locations: true,
    });
    expect(keep.birth(alex.birth)).toEqual({
      date: '1995-03-02',
      time: '09:40',
      time_known: 'exact',
      calendar: 'solar',
      tz: 'Asia/Kuala_Lumpur',
      place: 'Kuala Lumpur, Malaysia',
    });
    expect(
      createRedactor('pseudonymize', [], { keep_birth_data: true }).birth(alex.birth)?.place,
    ).toBe(null);
  });

  it('hides the time when it is not known', () => {
    const none = createRedactor('none', []);
    expect(
      none.birth({ ...alex.birth, time_known: 'date_only' } as RedactableEntity['birth'])?.time,
    ).toBe(null);
  });

  it('removes birth data entirely under strip', () => {
    expect(strip.birth(alex.birth)).toBe(null);
    expect(pseudo.birth(null)).toBe(null);
  });

  it('removes locations unless kept', () => {
    const loc = { name: 'Home', lat: 1, lon: 2 };
    expect(pseudo.location(loc)).toBe(null);
    expect(createRedactor('none', []).location(loc)).toBe(loc);
    expect(createRedactor('pseudonymize', [], { keep_locations: true }).location(loc)).toBe(loc);
  });

  it('coarsens dates to months only when asked, and never under none', () => {
    expect(pseudo.date('2026-10-31')).toBe('2026-10-31');
    const month = createRedactor('pseudonymize', [], { coarsen_dates: 'month' });
    expect(month.coarsenDates).toBe(true);
    expect(month.date('2026-10-31')).toBe('2026-10');
    expect(month.date('2026-10-31T17:48:00+08:00')).toBe('2026-10');
    expect(month.date('soon')).toBe('soon');
    expect(createRedactor('none', [], { coarsen_dates: 'month' }).coarsenDates).toBe(false);
  });
});

describe('resolveProfile', () => {
  it('orders profiles none < pseudonymize < strip', () => {
    expect(strictestProfile()).toBe('none');
    expect(strictestProfile('none', undefined, null)).toBe('none');
    expect(strictestProfile('pseudonymize', 'none')).toBe('pseudonymize');
    expect(strictestProfile('none', 'strip', 'pseudonymize')).toBe('strip');
  });

  it.each([
    ['none', undefined, [], 'none'],
    ['none', 'pseudonymize', [], 'pseudonymize'],
    ['pseudonymize', 'none', [], 'pseudonymize'],
    ['none', null, [{ consent: { llm_export: true, redaction_min: 'strip' } }], 'strip'],
    ['none', null, [{ is_client: true, consent: { llm_export: true } }], 'pseudonymize'],
    [
      'none',
      null,
      [{ is_client: true, consent: { llm_export: true, redaction_min: 'none' } }],
      'none',
    ],
    ['strip', null, [{ consent: { llm_export: true, redaction_min: 'none' } }], 'strip'],
  ] as const)('max(%s, %s, consents %j) = %s', (dest, client, entities, profile) => {
    const es = entities.map((e, i) => ({ id: `e${i}`, ...e }));
    expect(resolveProfile(dest, client, es)).toEqual({ ok: true, profile });
  });

  it('refuses a client without consent, as a value', () => {
    const r = resolveProfile('none', null, [
      { id: 'b', is_client: true },
      { id: 'a', is_client: true, consent: { llm_export: false } },
      { id: 'c', is_client: true, consent: { llm_export: true } },
      { id: 'a', is_client: true },
    ]);
    expect(r).toMatchObject({ ok: false, code: 'CONSENT_REQUIRED', entity_ids: ['a', 'b'] });
  });

  it('respects an explicit no from anyone', () => {
    expect(mayExport({ consent: { llm_export: false } })).toBe(false);
    expect(mayExport({})).toBe(true);
    expect(mayExport({ is_client: true })).toBe(false);
    expect(entityFloor({})).toBe('none');
    expect(entityFloor({ is_client: true })).toBe('pseudonymize');
    // A non-client's own choice is its floor (ADR-0024).
    expect(entityFloor({ consent: { llm_export: true, redaction_min: 'strip' } })).toBe('strip');
    expect(entityFloor({ consent: { llm_export: true, redaction_min: 'none' } })).toBe('none');
  });

  it('accepts the domain Entity record as a RedactableEntity', () => {
    const e: Entity = {
      schema: 'seshatlas/entity/v1',
      id: alex.id,
      type: 'person',
      name: 'Alex Tan',
    };
    const asInput: RedactableEntity = e;
    expect(createRedactor('pseudonymize', [asInput]).text('Alex Tan')).toBe('Person 6F7A8B');
  });
});

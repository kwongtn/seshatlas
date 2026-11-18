import { AppError, lunarFacts } from '@seshatlas/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadArea } from '../i18n/index.svelte.js';
import {
  birthBody,
  birthDraft,
  changedFields,
  clientDraft,
  clientHeld,
  clientWrite,
  entityBody,
  entityDraft,
  listSearch,
  lunarDayName,
  lunarLabel,
  lunarMonthName,
  readListQuery,
  serverFindings,
  suggestAliases,
} from './entity.js';
import { entityView, TZ } from './test-fixtures.js';

describe('农历 names', () => {
  it('names months and days as the lunar provider does', () => {
    expect(lunarMonthName(1)).toBe('正月');
    expect(lunarMonthName(6, true)).toBe('闰六月');
    expect(lunarMonthName(12)).toBe('十二月');
    expect([1, 10, 11, 20, 21, 29, 30].map(lunarDayName)).toEqual([
      '初一',
      '初十',
      '十一',
      '二十',
      '廿一',
      '廿九',
      '三十',
    ]);
    for (const day of ['2025-07-25', '2025-08-13', '2026-02-17', '2024-03-10']) {
      const d = lunarFacts({ occurred_at: `${day}T12:00:00+08:00`, tz: TZ }).date;
      expect(lunarDayName(d.day)).toBe(d.day_name);
      expect(lunarMonthName(d.month, d.leap_month)).toBe(d.month_name);
    }
    expect(lunarLabel({ year: 2025, month: 6, day: 1, leap_month: true })).toBe('2025年闰六月初一');
  });
});

describe('birth data', () => {
  const base = birthDraft(null, TZ);

  it('writes a 公历 date with the offset of its zone', () => {
    const { birth, errors } = birthBody({
      ...base,
      calendar: 'solar',
      date: '2025-07-25',
      time: '09:30',
    });
    expect(errors.size).toBe(0);
    expect(birth).toEqual({
      calendar: 'solar',
      datetime: '2025-07-25T09:30:00+08:00',
      tz: TZ,
      time_known: 'exact',
    });
  });

  it('writes a 农历 date for the server to convert; no time means midday', () => {
    const { birth } = birthBody({
      ...base,
      calendar: 'lunar',
      lunar_year: 2025,
      lunar_month: '6',
      lunar_day: '1',
      leap_month: true,
      time_known: 'date_only',
      place: ' Kuala Lumpur ',
      lat: 3.139,
      lon: 101.6869,
      source: 'told me directly',
    });
    expect(birth).toEqual({
      calendar: 'lunar',
      lunar: { year: 2025, month: 6, day: 1, leap_month: true },
      time: '12:00',
      tz: TZ,
      time_known: 'date_only',
      location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
      source: 'told me directly',
    });
  });

  it('checks the year, the time and the coordinates', () => {
    const lunar = birthBody({ ...base, calendar: 'lunar', lunar_year: 1900, time: '09:30' });
    expect(lunar.errors.get('birth/lunar')).toBe('entities.birth.yearRange');
    const solar = birthBody({ ...base, calendar: 'solar', date: '', time: '', lat: 95, lon: null });
    expect(Object.fromEntries(solar.errors)).toEqual({
      'birth/datetime': 'entities.birth.dateRequired',
      'birth/time': 'entities.birth.timeRequired',
      'birth/location/lat': 'entities.birth.latRange',
      'birth/location/lon': 'entities.birth.pair',
    });
    expect(birthBody({ ...base, calendar: 'none', lat: 95 }).birth).toBeNull();
  });

  it('opens a 农历 entry as 农历, with its wall-clock time', () => {
    const d = birthDraft(entityView(), 'UTC');
    expect(d).toMatchObject({
      calendar: 'lunar',
      lunar_year: 2025,
      lunar_month: '6',
      lunar_day: '1',
      leap_month: true,
      time: '09:30',
      tz: TZ,
      date: '2025-07-25',
    });
  });

  it('keeps the reliability grade and the source of an Adopt when another birth field is saved', () => {
    const stored = entityView({
      birth: {
        datetime: '2025-07-25T09:30:00+08:00',
        tz: TZ,
        time_known: 'approximate',
        calendar: 'solar',
        source: 'rectified (MRE case c1, window 1-2, 2026-11-12)',
        reliability: 'C',
      },
      birth_lunar: null,
    });
    const before = entityBody(entityDraft(stored, TZ), true).body;
    const d = entityDraft(stored, TZ);
    d.birth.place = 'Kuala Lumpur';
    const changes = changedFields(entityBody(d, true).body, before);
    expect(changes.birth).toMatchObject({
      reliability: 'C',
      source: 'rectified (MRE case c1, window 1-2, 2026-11-12)',
      location: { name: 'Kuala Lumpur' },
    });
    // Nothing changed: nothing is sent, and a birth without a grade sends none.
    expect(changedFields(entityBody(entityDraft(stored, TZ), true).body, before)).toEqual({});
    expect(
      birthBody({ ...base, calendar: 'solar', date: '2025-07-25', time: '09:30' }).birth,
    ).not.toHaveProperty('reliability');
  });
});

describe('the entity form', () => {
  it('leaves an empty pseudonym to the server on create, and needs one on edit', () => {
    const d = entityDraft(null, TZ);
    d.name = ' Clara Client ';
    expect(entityBody(d, false).body).toEqual({
      type: 'person',
      name: 'Clara Client',
      aliases: [],
      relationship: null,
      summary: '',
      privacy_class: 'private',
      is_client: false,
      gender: null,
      birth: null,
    });
    expect(entityBody(d, true).errors.get('pseudonym')).toBe('entities.form.pseudonymRequired');
  });

  it('sends only what changed', () => {
    const e = entityView();
    const before = entityBody(entityDraft(e, TZ), true).body;
    const d = entityDraft(e, TZ);
    d.relationship = 'friend';
    d.aliases = [...d.aliases, 'AT'];
    expect(changedFields(entityBody(d, true).body, before)).toEqual({
      relationship: 'friend',
      aliases: ['Alex', '小亚', 'AT'],
    });
  });
});

describe('server findings', () => {
  it('maps pseudonym and 农历 codes to the fields', () => {
    expect(serverFindings(new AppError('PSEUDONYM_TAKEN')).get('pseudonym')).toBe(
      'Another entry already uses this pseudonym.',
    );
    const lunar = new AppError('VALIDATION_FAILED', {
      errors: [{ code: 'LUNAR_DATE_INVALID', detail: 'x', pointer: '/body/birth/lunar' }],
    });
    expect(serverFindings(lunar).get('birth/lunar')).toMatch(/does not exist/);
  });
});

describe('the list URL', () => {
  it('round-trips search, types, clients and the trash', () => {
    const f = readListQuery(
      new URLSearchParams(
        'q=%20clara%20&type=person&type=pet&type=bogus&is_client=true&deleted=only',
      ),
    );
    expect(f).toEqual({ q: 'clara', types: ['person', 'pet'], clients: true, trash: true });
    expect(listSearch(f)).toBe('q=clara&type=person&type=pet&is_client=true&deleted=only');
    expect(listSearch({ q: '', types: [], clients: false, trash: false })).toBe('');
  });
});

describe('suggestAliases', () => {
  const cases: [string, string, string[], string[]][] = [
    ['first name, then initials', 'Alex Tan', [], ['Alex', 'AT']],
    ['three words', 'Mary Jane Watson', [], ['Mary', 'MJW']],
    ['extra whitespace', '  Alex \t  Tan  ', [], ['Alex', 'AT']],
    ['a single word has nothing to shorten', 'Alex', [], []],
    ['an empty name', '   ', [], []],
    ['first name already an alias (any case)', 'Alex Tan', ['alex'], ['AT']],
    ['initials already an alias (any case)', 'Alex Tan', ['at'], ['Alex']],
    ['both already aliases', 'Alex Tan', ['Alex', 'AT'], []],
    ['unrelated aliases change nothing', 'Alex Tan', ['Lexi'], ['Alex', 'AT']],
    ['an initial that spells the name itself', 'Al Tan', [], ['Al', 'AT']],
    ['accents stay in the first name, not in the initials', 'Émile Zola', [], ['Émile', 'EZ']],
    ['a lower-case accented initial', 'élodie Bon', [], ['élodie', 'EB']],
    ['decomposed accents', 'E\u0301mile Zola', [], ['\u00c9mile', 'EZ']],
    ['CJK only', '王小明', [], []],
    ['CJK with spaces', '王 小明', [], []],
    ['kana and Hangul', '山田 太郎 김민수', [], []],
    ['CJK name with a Latin part', '王小明 Alex Tan', [], ['Alex', 'AT']],
    ['a Latin part of one word', '王小明 Alex', [], []],
    ['a Latin first, CJK last', 'Alex Tan 王小明', [], ['Alex', 'AT']],
    ['a word starting with a digit is not a word', 'Alex 2nd Tan', [], ['Alex', 'AT']],
    ['a one-letter first name is no use', 'J Smith', [], ['JS']],
    ['the name itself is never suggested', 'AT Wu', ['AW'], ['AT']],
  ];
  it.each(cases)('%s', (_label, name, existing, want) => {
    expect(suggestAliases(name, existing)).toEqual(want);
  });
});

// M9: the client fields. A write carries only the keys that changed, `null` for an emptied box, and never a locked contact.
describe('clientWrite', () => {
  beforeAll(() => loadArea('professional'));
  const stored = {
    contact: 'a@example.org',
    contact_locked: false,
    preferred_language: 'en',
    intake_notes: 'Came for a year review.',
    referral_source: null,
    purge_after_months: 24,
  };

  it('sends nothing when nothing changed, and only the changed keys otherwise', () => {
    expect(clientWrite(clientDraft(stored), stored).write).toBeUndefined();
    const d = { ...clientDraft(stored), intake_notes: '  A new note  ', purge_after_months: 12 };
    expect(clientWrite(d, stored).write).toEqual({
      intake_notes: 'A new note',
      purge_after_months: 12,
    });
  });

  it('sends null for an emptied box and leaves an empty box alone when nothing was stored', () => {
    const d = {
      ...clientDraft(stored),
      contact: '  ',
      referral_source: '',
      purge_after_months: null,
    };
    expect(clientWrite(d, stored).write).toEqual({ contact: null, purge_after_months: null });
  });

  it('a new client sends only what was filled in', () => {
    const d = { ...clientDraft(null), referral_source: 'A friend' };
    expect(clientWrite(d, null).write).toEqual({ referral_source: 'A friend' });
    expect(clientWrite(clientDraft(null), null).write).toBeUndefined();
  });

  it('never sends a contact the server cannot open', () => {
    const locked = { ...stored, contact: null, contact_locked: true };
    const d = { ...clientDraft(locked), contact: 'typed anyway', referral_source: 'A friend' };
    expect(clientWrite(d, locked).write).toEqual({ referral_source: 'A friend' });
  });

  it('refuses what the server refuses, at the field', () => {
    const d = {
      ...clientDraft(null),
      contact: 'x'.repeat(501),
      preferred_language: 'English',
      intake_notes: 'y'.repeat(5001),
      referral_source: 'z'.repeat(201),
      purge_after_months: 0,
    };
    expect([...clientWrite(d, null).errors.keys()].sort()).toEqual([
      'client/contact',
      'client/intake_notes',
      'client/preferred_language',
      'client/purge_after_months',
      'client/referral_source',
    ]);
    expect(clientWrite({ ...clientDraft(null), purge_after_months: 241 }, null).errors.size).toBe(
      1,
    );
    expect(clientWrite({ ...clientDraft(null), purge_after_months: 1.5 }, null).errors.size).toBe(
      1,
    );
    expect(
      clientWrite({ ...clientDraft(null), preferred_language: 'zh-CN' }, null).errors.size,
    ).toBe(0);
  });

  it('lists what a client holds, a locked contact included', () => {
    expect(clientHeld(null)).toEqual([]);
    expect(
      clientHeld({ ...stored, contact: null, contact_locked: true, intake_notes: null }),
    ).toEqual(['contact', 'preferred_language', 'purge_after_months']);
    expect(
      clientHeld({
        contact: null,
        contact_locked: false,
        preferred_language: null,
        intake_notes: null,
        referral_source: null,
        purge_after_months: null,
      }),
    ).toEqual([]);
  });

  it('puts the answers of the server at their fields', () => {
    const e = (code: 'FIELD_KEY_REQUIRED' | 'CLIENT_DATA_PRESENT' | 'CLIENT_REQUIRED') =>
      new AppError(code);
    expect(serverFindings(e('FIELD_KEY_REQUIRED')).get('client/contact')).toMatch(
      /SESHATLAS_FIELD_KEY/,
    );
    expect(serverFindings(e('CLIENT_DATA_PRESENT')).has('is_client')).toBe(true);
    expect(serverFindings(e('CLIENT_REQUIRED')).has('is_client')).toBe(true);
  });
});

// MM.3c.1: the spellings in the form drafts and bodies (SPEC 5.9): typed by the person, never taken from the name, the
// same rules as the server (core's `Spellings`), the findings by pointer.
import { AppError } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { changedFields, entityBody, entityDraft, serverFindings } from './entity.js';
import { entityView, TZ } from './test-fixtures.js';

const stored = (spellings: { latin?: string; hebrew?: string } | null) =>
  entityView({ birth: null, birth_lunar: null, spellings });

// bet with a dagesh and a sheva, resh with a qamats, aleph, and the direction marks around them (a pointed paste)
const POINTED = '\u200F\u05D1\u05B0\u05BC\u05E8\u05B8\u05D0\u200E';
const BARA = '\u05D1\u05E8\u05D0';

const body = (
  edit: (d: ReturnType<typeof entityDraft>) => void = () => {},
  e = stored(null),
  editing = true,
) => {
  const d = entityDraft(e, TZ);
  d.name = d.name || 'Clara';
  edit(d);
  return entityBody(d, editing);
};

describe('the spellings draft', () => {
  it('starts empty, and never takes the name', () => {
    const d = entityDraft(null, TZ);
    expect([d.spelling_latin, d.spelling_hebrew]).toEqual(['', '']);
    d.name = 'Clara Client';
    expect(d.spelling_latin).toBe('');
    expect(entityDraft(stored(null), TZ)).toMatchObject({
      spelling_latin: '',
      spelling_hebrew: '',
    });
  });

  it('shows what is stored, for one field or both', () => {
    expect(entityDraft(stored({ latin: 'Clara', hebrew: BARA }), TZ)).toMatchObject({
      spelling_latin: 'Clara',
      spelling_hebrew: BARA,
    });
    expect(entityDraft(stored({ hebrew: BARA }), TZ)).toMatchObject({
      spelling_latin: '',
      spelling_hebrew: BARA,
    });
  });
});

describe('the spellings body', () => {
  it('sends null for none on edit, and leaves the key out on create (the server default)', () => {
    expect(body().body.spellings).toBeNull();
    expect(body((d) => (d.spelling_latin = '   '), stored(null)).body.spellings).toBeNull();
    expect(body(() => {}, stored(null), false).body).not.toHaveProperty('spellings');
  });

  it('sends only the fields that hold something', () => {
    expect(body((d) => (d.spelling_latin = ' Clara  Client ')).body.spellings).toEqual({
      latin: 'Clara  Client',
    });
    expect(body((d) => (d.spelling_hebrew = BARA)).body.spellings).toEqual({ hebrew: BARA });
    expect(
      body((d) => {
        d.spelling_latin = 'Clara';
        d.spelling_hebrew = BARA;
      }).body.spellings,
    ).toEqual({ latin: 'Clara', hebrew: BARA });
  });

  it('sends a create with the spellings typed', () => {
    const r = body((d) => (d.spelling_latin = 'Clara'), stored(null), false);
    expect(r.errors.size).toBe(0);
    expect(r.body.spellings).toEqual({ latin: 'Clara' });
  });

  it('accepts a pointed Hebrew paste and sends it without points, accents and direction marks', () => {
    const r = body((d) => (d.spelling_hebrew = POINTED));
    expect(r.errors.size).toBe(0);
    expect(r.body.spellings).toEqual({ hebrew: BARA });
  });

  it('collapses runs of spaces in Hebrew, like the server', () => {
    expect(body((d) => (d.spelling_hebrew = '\u05D0\u05D1  \u05D2\u05D3')).body.spellings).toEqual({
      hebrew: '\u05D0\u05D1 \u05D2\u05D3',
    });
  });

  it('refuses a Latin spelling of 201 characters, or with a control character', () => {
    expect(body((d) => (d.spelling_latin = 'a'.repeat(200))).errors.size).toBe(0);
    for (const bad of ['a'.repeat(201), 'Cla\u0007ra', 'Cla\tra']) {
      expect(body((d) => (d.spelling_latin = bad)).errors.get('spellings/latin')).toBe(
        'entities.form.spellingLatinInvalid',
      );
    }
  });

  it('refuses Hebrew with a Latin letter, a digit, a maqaf, or nothing but marks', () => {
    for (const bad of [
      '\u05D0\u05D1a',
      '\u05D0\u05D11',
      '\u05D0\u05D1\u05BE\u05D2',
      '\u05B0',
      '\u05D0'.repeat(201),
    ]) {
      expect(body((d) => (d.spelling_hebrew = bad)).errors.get('spellings/hebrew')).toBe(
        'entities.form.spellingHebrewInvalid',
      );
    }
  });

  it('puts each failure at its own field', () => {
    const r = body((d) => {
      d.spelling_latin = 'Cla\u0007ra';
      d.spelling_hebrew = 'abc';
    });
    expect([...r.errors.keys()].sort()).toEqual(['spellings/hebrew', 'spellings/latin']);
  });

  it('sends only a change, and null when both are cleared', () => {
    const e = stored({ latin: 'Clara', hebrew: BARA });
    const before = entityBody(entityDraft(e, TZ), true).body;
    expect(changedFields(entityBody(entityDraft(e, TZ), true).body, before)).toEqual({});
    const d = entityDraft(e, TZ);
    d.spelling_hebrew = POINTED;
    expect(changedFields(entityBody(d, true).body, before)).toEqual({});
    d.spelling_hebrew = '\u05D0\u05D1\u05D2';
    expect(changedFields(entityBody(d, true).body, before)).toEqual({
      spellings: { latin: 'Clara', hebrew: '\u05D0\u05D1\u05D2' },
    });
    d.spelling_latin = '';
    d.spelling_hebrew = '';
    expect(changedFields(entityBody(d, true).body, before)).toEqual({ spellings: null });
  });

  it('sends nothing for an entry with none that stays so', () => {
    const e = stored(null);
    const before = entityBody(entityDraft(e, TZ), true).body;
    expect(changedFields(entityBody(entityDraft(e, TZ), true).body, before)).toEqual({});
  });
});

describe('the server findings', () => {
  const found = (pointer: string) =>
    serverFindings(
      new AppError('VALIDATION_FAILED', {
        errors: [{ code: 'SPELLING_INVALID', detail: 'x', pointer }],
      }),
    );

  it('puts SPELLING_INVALID at its field, with the message of that field', () => {
    expect(found('/body/spellings/latin').get('spellings/latin')).toBe(
      'Use 1 to 200 characters, with no control characters.',
    );
    expect(found('/body/spellings/hebrew').get('spellings/hebrew')).toBe(
      'Use Hebrew letters and spaces only.',
    );
    expect(found('/body/spellings/latin').has('spellings/hebrew')).toBe(false);
  });
});

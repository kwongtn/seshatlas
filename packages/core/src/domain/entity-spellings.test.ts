// MM.3c.1: the `spellings` of an entity (SPEC 5.9, A.10) in the write forms, the stored form and the view.
import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import { EntityView } from '../api/views/entities.js';
import { appErrorFromZod } from '../errors.js';
import {
  CreateEntity,
  Entity,
  PatchEntity,
  Spellings,
  spellingsOrNull,
  spellingTerms,
} from './entity.js';

const findings = (schema: ZodType, v: unknown) => {
  const r = schema.safeParse(v);
  return r.success ? [] : appErrorFromZod(r.error, 'body').errors;
};
const codes = (schema: ZodType, v: unknown) => findings(schema, v).map((e) => e.code);

// shalom with a shin dot, a qamats and a holam; the same word without its marks
const POINTED = 'שָׁלוֹם';
const PLAIN = 'שלום';

describe('Spellings', () => {
  it('takes either key, both, or none', () => {
    for (const v of [
      {},
      { latin: 'Alex Tan' },
      { hebrew: PLAIN },
      { latin: 'Alex', hebrew: PLAIN },
    ])
      expect(Spellings.safeParse(v).success).toBe(true);
  });

  it('is NFC and trimmed', () => {
    // "e" + a combining acute, with spaces around
    expect(Spellings.parse({ latin: '  Renée Lowe \t' })).toEqual({ latin: 'Renée Lowe' });
    expect(Spellings.parse({ hebrew: `  ${PLAIN}  ` })).toEqual({ hebrew: PLAIN });
  });

  it('keeps 1 to 200 characters in each field and refuses 0 and 201 with SPELLING_INVALID at the field', () => {
    expect(Spellings.safeParse({ latin: 'a' }).success).toBe(true);
    expect(Spellings.safeParse({ latin: 'x'.repeat(200) }).success).toBe(true);
    expect(Spellings.safeParse({ hebrew: 'א'.repeat(200) }).success).toBe(true);
    for (const bad of [{ latin: '' }, { latin: '   ' }, { latin: 'x'.repeat(201) }]) {
      expect(findings(Spellings, bad), JSON.stringify(bad).slice(0, 30)).toEqual([
        expect.objectContaining({ code: 'SPELLING_INVALID', pointer: '/body/latin' }),
      ]);
    }
    for (const bad of [{ hebrew: '' }, { hebrew: ' ' }, { hebrew: 'א'.repeat(201) }])
      expect(findings(Spellings, bad)).toEqual([
        expect.objectContaining({ code: 'SPELLING_INVALID', pointer: '/body/hebrew' }),
      ]);
  });

  it('counts characters, not UTF-16 units, so 200 letters outside the BMP are allowed', () => {
    expect(Spellings.safeParse({ latin: '\u{1D4D0}'.repeat(200) }).success).toBe(true);
    expect(codes(Spellings, { latin: '\u{1D4D0}'.repeat(201) })).toEqual(['SPELLING_INVALID']);
  });

  it('refuses a control character in either field', () => {
    expect(codes(Spellings, { latin: 'Al\u0000ex' })).toEqual(['SPELLING_INVALID']);
    expect(codes(Spellings, { latin: 'Al\nex' })).toEqual(['SPELLING_INVALID']);
    expect(codes(Spellings, { latin: 'Al\tex' })).toEqual(['SPELLING_INVALID']);
    expect(codes(Spellings, { hebrew: 'של\u0007ום' })).toEqual(['SPELLING_INVALID']);
  });

  it('removes Hebrew points, accents and direction marks when it saves, and keeps the final forms', () => {
    expect(Spellings.parse({ hebrew: POINTED })).toEqual({ hebrew: PLAIN });
    // cantillation (U+0591), meteg (U+05BD), rafe (U+05BF), sin dot (U+05C2), upper dot (U+05C4), lower dot (U+05C5), qamats qatan (U+05C7)
    expect(Spellings.parse({ hebrew: 'א֑בֽגֿדׂהׄוׅזׇ' })).toEqual({ hebrew: 'אבגדהוז' });
    // direction marks that a paste often carries
    expect(Spellings.parse({ hebrew: `‏${PLAIN}‎` })).toEqual({ hebrew: PLAIN });
    // the five final forms stay as typed
    expect(Spellings.parse({ hebrew: 'ך ם ן ף ץ' })).toEqual({ hebrew: 'ך ם ן ף ץ' });
    // the presentation form of a shin with its dot is decomposed by NFC, and its dot removed
    expect(Spellings.parse({ hebrew: 'שׁלום' })).toEqual({ hebrew: PLAIN });
  });

  it('collapses runs of spaces to one and drops the ones at the ends', () => {
    expect(Spellings.parse({ hebrew: `  דוד   כהן  לוי  ` })).toEqual({
      hebrew: 'דוד כהן לוי',
    });
  });

  it('refuses anything else in a Hebrew spelling with SPELLING_INVALID', () => {
    for (const bad of [
      'שלוםx', // a Latin letter
      'שלום1', // a digit
      'של-ום', // a hyphen
      'שלום־עולם', // maqaf is punctuation, not a mark
      'ש׀לום', // paseq
      'ﬠל', // a wide letter that NFC leaves alone
      'ﬡ', // another presentation form
      'ש׳ם', // geresh
      'שלום،עולם', // an Arabic comma
      '漢字',
    ])
      expect(findings(Spellings, { hebrew: bad }), bad).toEqual([
        expect.objectContaining({ code: 'SPELLING_INVALID', pointer: '/body/hebrew' }),
      ]);
    // marks alone leave nothing, which is empty
    expect(codes(Spellings, { hebrew: 'ְֱ' })).toEqual(['SPELLING_INVALID']);
  });

  it('puts no Hebrew rule on the Latin spelling, which the providers fold and refuse later', () => {
    for (const ok of ['Åsa Öberg', 'José', 'שלום', 'Zoë 王', "O'Brien-Smith", 'ß ø æ ł']) {
      expect(Spellings.safeParse({ latin: ok }).success, ok).toBe(true);
    }
  });

  it('is strict about keys and types', () => {
    expect(Spellings.safeParse({ latin: 'x', greek: 'y' }).success).toBe(false);
    expect(Spellings.safeParse({ latin: 5 }).success).toBe(false);
    expect(Spellings.safeParse({ latin: null }).success).toBe(false);
    expect(Spellings.safeParse('Alex').success).toBe(false);
  });

  it('is idempotent: a saved value saves again as itself', () => {
    const once = Spellings.parse({ latin: ' Åså ', hebrew: POINTED });
    expect(Spellings.parse(once)).toEqual(once);
  });
});

describe('spellingTerms and spellingsOrNull', () => {
  it('lists the typed keys as redaction terms', () => {
    expect(spellingTerms(null)).toEqual([]);
    expect(spellingTerms(undefined)).toEqual([]);
    expect(spellingTerms({})).toEqual([]);
    expect(spellingTerms({ latin: 'Alex Tan' })).toEqual(['Alex Tan']);
    expect(spellingTerms({ latin: 'Alex Tan', hebrew: PLAIN })).toEqual(['Alex Tan', PLAIN]);
  });

  it('stores an object with no key as null', () => {
    expect(spellingsOrNull({})).toBeNull();
    expect(spellingsOrNull(null)).toBeNull();
    expect(spellingsOrNull(undefined)).toBeNull();
    expect(spellingsOrNull({ hebrew: PLAIN })).toEqual({ hebrew: PLAIN });
    // a value that was validated but not parsed (a mirror or a transfer file) is stored as a save would keep it
    expect(spellingsOrNull({ hebrew: POINTED })).toEqual({ hebrew: PLAIN });
  });
});

describe('the write forms', () => {
  const base = { type: 'person', name: 'Rowan Pike' } as const;

  it('CreateEntity defaults spellings to null and takes both keys, normalised', () => {
    expect(CreateEntity.parse(base).spellings).toBeNull();
    expect(
      CreateEntity.parse({ ...base, spellings: { latin: 'Rowan  Pike ', hebrew: POINTED } })
        .spellings,
    ).toEqual({ latin: 'Rowan  Pike', hebrew: PLAIN });
  });

  it('the typed spelling is never taken from the name, and nothing is filled in', () => {
    expect(CreateEntity.parse({ ...base, name: 'Zoë Park' }).spellings).toBeNull();
    expect(PatchEntity.parse({ name: 'Zoë Park' })).not.toHaveProperty('spellings');
  });

  it('PatchEntity replaces with an object and clears with null; absent leaves it', () => {
    expect(PatchEntity.parse({ spellings: { hebrew: POINTED } })).toEqual({
      spellings: { hebrew: PLAIN },
    });
    expect(PatchEntity.parse({ spellings: null })).toEqual({ spellings: null });
    expect(PatchEntity.parse({ spellings: {} })).toEqual({ spellings: {} });
    expect(PatchEntity.parse({ summary: 'x' })).not.toHaveProperty('spellings');
  });

  it('both refuse a bad spelling at its pointer with SPELLING_INVALID', () => {
    for (const schema of [CreateEntity, PatchEntity]) {
      const input = schema === CreateEntity ? { ...base } : {};
      expect(
        findings(schema, { ...input, spellings: { latin: 'x'.repeat(201), hebrew: 'abc' } }),
      ).toEqual([
        expect.objectContaining({ code: 'SPELLING_INVALID', pointer: '/body/spellings/latin' }),
        expect.objectContaining({ code: 'SPELLING_INVALID', pointer: '/body/spellings/hebrew' }),
      ]);
    }
  });

  it('both refuse an unknown key and a non-object', () => {
    for (const bad of [{ greek: 'x' }, 'Alex', 5, []]) {
      expect(CreateEntity.safeParse({ ...base, spellings: bad }).success).toBe(false);
      expect(PatchEntity.safeParse({ spellings: bad }).success).toBe(false);
    }
  });
});

describe('the stored form and the view', () => {
  const alex = {
    schema: 'seshatlas/entity/v1',
    id: '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b',
    type: 'person',
    name: 'Alex Tan',
  };

  it('Entity accepts spellings, null and absent, in schema key order or not', () => {
    expect(
      Entity.parse({ ...alex, spellings: { latin: 'Alex Tan', hebrew: PLAIN } }).spellings,
    ).toEqual({
      latin: 'Alex Tan',
      hebrew: PLAIN,
    });
    expect(Entity.parse({ ...alex, spellings: null }).spellings).toBeNull();
    expect(Entity.parse(alex).spellings).toBeUndefined();
  });

  it('Entity refuses an unknown key and a bad value, and removes points like a save does', () => {
    expect(Entity.safeParse({ ...alex, spellings: { greek: 'x' } }).success).toBe(false);
    expect(codes(Entity, { ...alex, spellings: { hebrew: 'abc' } })).toEqual(['SPELLING_INVALID']);
    expect(Entity.parse({ ...alex, spellings: { hebrew: POINTED } }).spellings).toEqual({
      hebrew: PLAIN,
    });
  });

  it('EntityView returns the spellings and does not strip them', () => {
    const view = {
      id: alex.id,
      type: 'person',
      name: alex.name,
      aliases: [],
      relationship: null,
      summary: '',
      pseudonym: 'Person A',
      privacy_class: 'private',
      is_client: false,
      consent: null,
      gender: null,
      birth: null,
      birth_lunar: null,
      links: [],
      created_at: '2026-11-26T10:00:00+08:00',
      updated_at: '2026-11-26T10:00:00+08:00',
      deleted_at: null,
    };
    expect(
      EntityView.parse({ ...view, spellings: { latin: 'Alex Tan', hebrew: PLAIN } }).spellings,
    ).toEqual({ latin: 'Alex Tan', hebrew: PLAIN });
    expect(EntityView.parse({ ...view, spellings: null }).spellings).toBeNull();
  });
});

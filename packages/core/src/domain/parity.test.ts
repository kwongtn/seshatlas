// Parity between the normative JSON Schemas (schemas/*.json, Ajv) and the Zod schemas (ADR-0002):
// same verdict on every shared case; the cases where Zod is deliberately stricter are listed apart.
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { z } from 'zod';
import type { ResolvedMeaningView } from '../api/views/packs.js';
import type { StatsResult } from '../api/views/stats.js';
import type { ResolvedMeaning } from '../meanings/resolve.js';
import type { OrientationModel } from '../packs/types.js';
import type { StatsReport } from '../stats/report.js';
import { BirthInput, Entity } from './entity.js';
import { OrientationModel as OrientationModelZod } from './orientation-model.js';
import { Reading } from './reading.js';
import { ReadingFile, toReadingFile } from './reading-file.js';
import { Trailer } from './trailer.js';

const root = new URL('../../../../', import.meta.url);
const json = (path: string): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
addFormats(ajv);
ajv.addSchema(json('schemas/common.v1.json'));
const validateReading = ajv.compile(json('schemas/reading.v1.json'));
const validateTrailer = ajv.compile(json('schemas/trailer.v1.json'));
const validateEntity = ajv.compile(json('schemas/entity.v1.json'));
const validateModel = ajv.compile({
  $ref: 'https://seshatlas.local/schemas/common.v1.json#/$defs/orientationModel',
});

type Doc = Record<string, unknown> & { placements: Record<string, unknown>[] };
const fixture = parse(
  readFileSync(new URL('fixtures/readings/horseshoe.reading.yaml', root), 'utf8'),
) as Doc;
const variant = (edit: (d: Doc) => void): Doc => {
  const d = structuredClone(fixture);
  edit(d);
  return d;
};
function zodCodes(schema: z.ZodType, value: unknown): string[] {
  const r = schema.safeParse(value);
  return r.success
    ? []
    : r.error.issues.map((i) => {
        const custom = i.code === 'custom' ? i.params?.code : undefined;
        return typeof custom === 'string' ? custom : i.code;
      });
}

describe('reading storage form: schemas/reading.v1.json vs ReadingFile', () => {
  it('accepts the Appendix C front matter in both', () => {
    expect(validateReading(fixture), JSON.stringify(validateReading.errors)).toBe(true);
    expect(zodCodes(ReadingFile, fixture)).toEqual([]);
  });

  const invalid: [string, (d: Doc) => void][] = [
    ['missing revision', (d) => delete d.revision],
    ['unknown top-level key', (d) => (d.mood = 'tired')],
    ['rotation 360', (d) => (d.placements[0] = { ...d.placements[0], rotation_deg: 360 })],
    ['negative rotation', (d) => (d.placements[0] = { ...d.placements[0], rotation_deg: -5 })],
    ['unknown role', (d) => (d.placements[0] = { ...d.placements[0], role: 'reader' })],
    ['timestamp without offset', (d) => (d.occurred_at = '2026-10-31T17:48:00')],
    [
      'card ref without deck',
      (d) => (d.placements[0] = { ...d.placements[0], card_ref: 'pentacles-08' }),
    ],
    ['other schema version', (d) => (d.schema = 'seshatlas/reading/v2')],
    ['sequence 0', (d) => (d.placements[0] = { ...d.placements[0], sequence: 0 })],
    ['unknown kind', (d) => (d.kind = 'tarot')],
    ['latitude 91', (d) => (d.location = { lat: 91, lon: 0 })],
    ['querent without type', (d) => (d.querent = {})],
    ['unknown privacy', (d) => (d.privacy = 'public')],
    ['id not a uuid', (d) => (d.id = 'reading-1')],
    ['unknown placement key', (d) => (d.placements[1] = { ...d.placements[1], reversed: true })],
    ['uppercase deck ref', (d) => (d.deck_ref = 'RWS-1909@1.0.0')],
    ['mention not a uuid', (d) => (d.mentions = ['project-lighthouse'])],
  ];
  it.each(invalid)('rejects in both: %s', (_name, edit) => {
    const doc = variant(edit);
    expect(validateReading(doc)).toBe(false);
    expect(zodCodes(ReadingFile, doc)).not.toEqual([]);
  });

  // SPEC §5.3/§5.4 rules JSON Schema cannot express, plus the stricter shared primitives.
  const zodOnly: [string, (d: Doc) => void, string][] = [
    [
      'position card without position_key',
      (d) => (d.placements[0] = { ...d.placements[0], position_key: null }),
      'POSITION_KEY_REQUIRED',
    ],
    [
      'clarifier without clarifies',
      (d) => (d.placements[7] = { ...d.placements[7], role: 'clarifier' }),
      'CLARIFIES_REQUIRED',
    ],
    ['empty question on a reading', (d) => (d.question = ''), 'QUESTION_REQUIRED'],
    [
      'card from another deck',
      (d) => (d.placements[0] = { ...d.placements[0], card_ref: 'marseille/major-01' }),
      'CARD_NOT_IN_DECK',
    ],
    [
      'offset not the zone offset',
      (d) => (d.occurred_at = '2026-10-31T09:48:00Z'),
      'OFFSET_TZ_MISMATCH',
    ],
    ['unknown time zone', (d) => (d.tz = 'Mars/Olympus_Mons'), 'TZ_UNKNOWN'],
    [
      'duplicate sequence',
      (d) => (d.placements[1] = { ...d.placements[1], sequence: 1 }),
      'SEQUENCE_DUPLICATE',
    ],
    [
      'label on a self querent',
      (d) => (d.querent = { type: 'self', label: 'me' }),
      'unrecognized_keys',
    ],
    ['empty location', (d) => (d.location = {}), 'LOCATION_EMPTY'],
    ['deck ref without semver', (d) => (d.deck_ref = 'rws-1909@latest'), 'invalid_format'],
  ];
  it.each(zodOnly)('Zod is stricter: %s', (_name, edit, code) => {
    const doc = variant(edit);
    expect(validateReading(doc)).toBe(true);
    expect(zodCodes(ReadingFile, doc)).toContain(code);
  });

  // The one place Zod is looser (ADR-0024): Appendix A's reader is `self` or `entity`; a purge that
  // replaces a reader writes `anonymous`, because `self` would falsely name the owner as the reader.
  it('Zod is looser: a reader who was purged is anonymous', () => {
    const doc = variant((d) => (d.reader = { type: 'anonymous', label: 'a1b2c3d4' }));
    expect(validateReading(doc)).toBe(false);
    expect(zodCodes(ReadingFile, doc)).toEqual([]);
  });

  it('writes the same front matter back from the stored reading', () => {
    const { schema: _schema, ...rest } = fixture;
    const reading = Reading.parse({
      ...rest,
      location: null,
      placements: fixture.placements.map((p) => ({
        clarifies: null,
        deck_override: null,
        face_down: false,
        note: null,
        ...p,
      })),
      attachments: ['0192f3b2-aaaa-7000-8000-000000000001'],
      context_snapshots: [],
      session: null,
      deleted_at: null,
    });
    const file = toReadingFile(reading, () => '9f2c…');
    expect(JSON.stringify(file)).toBe(JSON.stringify(fixture)); // values and key order
  });
});

const appendixCTrailer = {
  seshatlas_trailer: 1,
  summary: 'A partial, staged beta is favoured over an all-or-nothing launch.',
  themes: ['pacing', 'visibility', 'team fatigue'],
  card_notes: [
    { position: 'advice', card: 'Temperance', note: 'Blend the two options: a limited beta.' },
  ],
  advice: ['Run a closed beta with two friendly teams before year end; keep the public date open.'],
  predictions: [
    {
      text: 'Stakeholder pressure eases once something visible ships.',
      horizon: { kind: 'relative', relative: '4-6 weeks' },
      confidence: 0.6,
      check_in_after_days: 35,
    },
  ],
  questions_for_querent: [
    'Who are the stakeholders asking for a demo, and what do they actually need to see?',
  ],
  cards_referenced: ['Eight of Pentacles', 'Two of Swords', 'The Moon', 'Temperance', 'The Star'],
  flags: [],
};
const withTrailer = (patch: Record<string, unknown>) => ({ ...appendixCTrailer, ...patch });
const prediction = (patch: Record<string, unknown>) =>
  withTrailer({ predictions: [{ text: 'x', ...patch }] });

describe('trailer: schemas/trailer.v1.json vs Trailer', () => {
  const valid: [string, unknown][] = [
    ['Appendix C trailer', appendixCTrailer],
    ['only the marker', { seshatlas_trailer: 1 }],
    [
      'absolute horizon',
      prediction({ horizon: { kind: 'absolute', from: '2026-11-01', to: '2026-12-31' } }),
    ],
    ['800 code points of emoji', withTrailer({ summary: '🌙'.repeat(800) })],
    [
      'every flag',
      withTrailer({
        flags: ['sensitive_topic', 'needs_professional_referral', 'insufficient_context'],
      }),
    ],
  ];
  it.each(valid)('accepts in both: %s', (_name, value) => {
    expect(validateTrailer(value), JSON.stringify(validateTrailer.errors)).toBe(true);
    expect(zodCodes(Trailer, value)).toEqual([]);
  });

  const invalid: [string, unknown][] = [
    ['marker 2', withTrailer({ seshatlas_trailer: 2 })],
    ['no marker', { summary: 'x' }],
    ['unknown key', withTrailer({ verdict: 'yes' })],
    ['unknown flag', withTrailer({ flags: ['lucky'] })],
    ['confidence above 1', prediction({ confidence: 1.5 })],
    ['check-in after 0 days', prediction({ check_in_after_days: 0 })],
    ['fractional check-in days', prediction({ check_in_after_days: 1.5 })],
    ['impossible date', prediction({ horizon: { kind: 'absolute', from: '2026-13-01' } })],
    ['unknown horizon kind', prediction({ horizon: { kind: 'soon' } })],
    ['unknown horizon key', prediction({ horizon: { kind: 'open', when: 'later' } })],
    ['prediction without text', withTrailer({ predictions: [{ confidence: 0.5 }] })],
    ['card note without note', withTrailer({ card_notes: [{ card: 'The Moon' }] })],
    ['summary of 801 characters', withTrailer({ summary: 'a'.repeat(801) })],
    ['themes not a list', withTrailer({ themes: 'pacing' })],
  ];
  it.each(invalid)('rejects in both: %s', (_name, value) => {
    expect(validateTrailer(value)).toBe(false);
    expect(zodCodes(Trailer, value)).not.toEqual([]);
  });
});

describe('orientation model: common.v1.json#/$defs/orientationModel vs OrientationModel (Zod)', () => {
  const bands = [
    { key: 'upright', from: 315, to: 45, label: { en: 'Upright' } },
    { key: 'reversed', from: 45, to: 315, fallback: 'upright', hint: 'Turned away' },
  ];
  const valid: [string, unknown][] = [
    ['none', { type: 'none' }],
    [
      'binary with labels',
      { type: 'binary', labels: { upright: { en: 'Upright', 'zh-CN': '正位' }, reversed: '逆位' } },
    ],
    ['banded', { type: 'banded', zero: 'top', direction: 'clockwise', bands }],
    ['continuous', { type: 'continuous', continuous_hint: { en: 'Read the angle' } }],
  ];
  it.each(valid)('accepts in both: %s', (_name, value) => {
    expect(validateModel(value), JSON.stringify(validateModel.errors)).toBe(true);
    expect(zodCodes(OrientationModelZod, value)).toEqual([]);
  });

  const invalid: [string, unknown][] = [
    ['banded without bands', { type: 'banded' }],
    ['one band', { type: 'banded', bands: [bands[0]] }],
    ['band to 360', { type: 'banded', bands: [{ ...bands[0], to: 360 }, bands[1]] }],
    ['band without key', { type: 'banded', bands: [{ from: 0, to: 180 }, bands[1]] }],
    ['unknown type', { type: 'quad' }],
    ['unknown key', { type: 'binary', snap: true }],
    ['uppercase label key', { type: 'binary', labels: { Upright: 'x' } }],
    ['zero at bottom', { type: 'binary', zero: 'bottom' }],
    ['empty i18n object', { type: 'continuous', continuous_hint: {} }],
  ];
  it.each(invalid)('rejects in both: %s', (_name, value) => {
    expect(validateModel(value)).toBe(false);
    expect(zodCodes(OrientationModelZod, value)).not.toEqual([]);
  });
});

// Compile-time parity with the engine (checked by `pnpm typecheck`): values flow both ways without casts.
export const toEngineModel = (m: z.output<typeof OrientationModelZod>): OrientationModel => m;
export const fromEngineModel = (m: OrientationModel): z.input<typeof OrientationModelZod> => m;
export const fromEngineMeaning = (m: ResolvedMeaning): z.input<typeof ResolvedMeaningView> => m;
export const fromStatsReport = (r: StatsReport): z.input<typeof StatsResult> => r;

describe('entity storage form: schemas/entity.v1.json vs Entity', () => {
  // SPEC §9 example (fictional).
  const alex = {
    schema: 'seshatlas/entity/v1',
    id: '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b',
    type: 'person',
    name: 'Alex Tan',
    aliases: ['Alex', 'AT'],
    relationship: 'colleague',
    summary: 'Works with me on the platform migration; asks about career moves.',
    pseudonym: 'Person A',
    privacy_class: 'private',
    is_client: false,
    consent: {
      llm_export: true,
      redaction_min: 'pseudonymize',
      recorded_at: '2026-10-20T10:00:00+08:00',
    },
    gender: 'female',
    birth: {
      datetime: '1995-03-02T09:40:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      location: { name: 'Kuala Lumpur, Malaysia', lat: 3.139, lon: 101.6869 },
      time_known: 'exact',
      calendar: 'solar',
      source: 'told me directly',
    },
    stories: [
      {
        id: '0192f3a1-0000-7000-8000-000000000001',
        date: '2026-09-12',
        text: 'Offered a transfer to the Singapore team; undecided.',
        tags: ['career'],
      },
    ],
    links: [
      {
        entity_id: '0192f3a0-aaaa-7bbb-8ccc-ddddeeeeffff',
        relation: 'works on',
        note: 'Project Lighthouse',
      },
    ],
  };
  it('accepts the SPEC §9 example in both', () => {
    expect(validateEntity(alex), JSON.stringify(validateEntity.errors)).toBe(true);
    expect(zodCodes(Entity, alex)).toEqual([]);
  });
  it.each(['AA', 'A', 'B', 'C', 'DD', 'X', 'XX'])(
    'accepts birth reliability %s in both',
    (grade) => {
      const value = { ...alex, birth: { ...alex.birth, reliability: grade } };
      expect(validateEntity(value), JSON.stringify(validateEntity.errors)).toBe(true);
      expect(zodCodes(Entity, value)).toEqual([]);
    },
  );
  const invalid: [string, Record<string, unknown>][] = [
    ['unknown key', { ...alex, mood: 'x' }],
    [
      'birth reliability outside the grades',
      { ...alex, birth: { ...alex.birth, reliability: 'Z' } },
    ],
    ['empty name', { ...alex, name: '' }],
    ['unknown type', { ...alex, type: 'robot' }],
    ['consent without llm_export', { ...alex, consent: { redaction_min: 'strip' } }],
    ['unknown consent key', { ...alex, consent: { llm_export: true, scope: 'all' } }],
    ['birth without time_known', { ...alex, birth: { datetime: alex.birth.datetime, tz: 'UTC' } }],
    ['story without date', { ...alex, stories: [{ id: alex.stories[0]?.id, text: 'x' }] }],
    ['link without relation', { ...alex, links: [{ entity_id: alex.id }] }],
    ['facing of 360', { ...alex, type: 'property', property: { facing_degrees: 360 } }],
    ['negative facing', { ...alex, type: 'property', property: { facing_degrees: -0.5 } }],
    ['facing as text', { ...alex, type: 'property', property: { facing_degrees: '90' } }],
    ['period 0', { ...alex, type: 'property', property: { period: 0 } }],
    ['period 10', { ...alex, type: 'property', property: { period: 10 } }],
    ['period 3.5', { ...alex, type: 'property', property: { period: 3.5 } }],
    ['unknown key in property', { ...alex, type: 'property', property: { floor: 3 } }],
  ];
  it.each(invalid)('rejects in both: %s', (_name, value) => {
    expect(validateEntity(value)).toBe(false);
    expect(zodCodes(Entity, value)).not.toEqual([]);
  });
  // MM.7.1 (SPEC 5.9, A.10): `property` facts on a property entity.
  it.each([
    ['both facts', { facing_degrees: 123.456, period: 8 }],
    ['the facing only', { facing_degrees: 0 }],
    ['the period only', { period: 9 }],
    ['the largest facing below 360', { facing_degrees: 359.999 }],
    ['an empty object', {}],
    ['null', null],
  ])('accepts property facts in both: %s', (_name, property) => {
    const value = { ...alex, type: 'property', property };
    expect(validateEntity(value), JSON.stringify(validateEntity.errors)).toBe(true);
    expect(zodCodes(Entity, value)).toEqual([]);
  });
  it('Zod is stricter: property facts on another type (PROPERTY_NOT_ALLOWED), which the schema leaves to the code', () => {
    const value = { ...alex, property: { facing_degrees: 90 } };
    expect(validateEntity(value), JSON.stringify(validateEntity.errors)).toBe(true);
    expect(zodCodes(Entity, value)).toEqual(['PROPERTY_NOT_ALLOWED']);
  });
  // MM.3c.1 (SPEC 5.9, A.10): `spellings`.
  it.each([
    ['a Latin spelling', { latin: 'Alex Tan' }],
    ['a Hebrew spelling', { hebrew: 'שלום' }],
    ['both', { latin: 'Alex Tan', hebrew: 'אלכס טן' }],
    ['the five final forms', { hebrew: 'ך ם ן ף ץ' }],
    ['200 Latin characters', { latin: 'x'.repeat(200) }],
    ['200 Hebrew letters', { hebrew: 'א'.repeat(200) }],
    ['an empty object', {}],
    ['null', null],
  ])('accepts spellings in both: %s', (_name, spellings) => {
    const value = { ...alex, spellings };
    expect(validateEntity(value), JSON.stringify(validateEntity.errors)).toBe(true);
    expect(zodCodes(Entity, value)).toEqual([]);
  });
  it.each([
    ['an empty Latin spelling', { latin: '' }],
    ['201 Latin characters', { latin: 'x'.repeat(201) }],
    ['an empty Hebrew spelling', { hebrew: '' }],
    ['201 Hebrew letters', { hebrew: 'א'.repeat(201) }],
    ['a Latin letter in the Hebrew spelling', { hebrew: 'שלוםx' }],
    ['a hyphen in the Hebrew spelling', { hebrew: 'של-ום' }],
    ['an unknown key', { greek: 'x' }],
    ['a string', 'Alex'],
  ])('rejects spellings in both: %s', (_name, spellings) => {
    const value = { ...alex, spellings };
    expect(validateEntity(value)).toBe(false);
    expect(zodCodes(Entity, value)).not.toEqual([]);
  });
  // The schema holds the lengths and the alphabet; the Zod schema also normalises what a person types (NFC, trimming,
  // the points and direction marks of a Hebrew spelling, runs of spaces) and refuses control characters, so these
  // are refused by the schema and saved normalised by Zod, and this one is accepted by the schema and refused by Zod.
  it.each([
    ['points', { hebrew: 'שָׁלוֹם' }, { hebrew: 'שלום' }],
    ['a direction mark', { hebrew: '\u200Fשלום' }, { hebrew: 'שלום' }],
    ['a double space', { hebrew: 'דוד  כהן' }, { hebrew: 'דוד כהן' }],
    ['a leading space', { hebrew: ' שלום' }, { hebrew: 'שלום' }],
  ])('Zod normalises what the schema refuses: %s', (_name, spellings, saved) => {
    const value = { ...alex, spellings };
    expect(validateEntity(value)).toBe(false);
    expect(Entity.parse(value).spellings).toEqual(saved);
  });
  it('Zod is stricter: a control character in a Latin spelling, which the schema leaves to the code', () => {
    const value = { ...alex, spellings: { latin: 'Alex\u0000Tan' } };
    expect(validateEntity(value), JSON.stringify(validateEntity.errors)).toBe(true);
    expect(zodCodes(Entity, value)).toEqual(['SPELLING_INVALID']);
  });
});

// The write form (BirthInput, the person routes) takes the same grade; it stays strict about every other key.
describe('BirthInput write form: reliability (MRE A1)', () => {
  const input = {
    datetime: '1995-03-02T09:40:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    time_known: 'approximate',
  };
  it('accepts a grade', () => {
    expect(BirthInput.safeParse({ ...input, reliability: 'C' }).success).toBe(true);
  });
  it('refuses a grade outside the list', () => {
    expect(BirthInput.safeParse({ ...input, reliability: 'Z' }).success).toBe(false);
  });
  it('still refuses an unknown key', () => {
    expect(BirthInput.safeParse({ ...input, grade: 'C' }).success).toBe(false);
  });
});

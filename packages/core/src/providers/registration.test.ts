// MM.0 registration guard: a chart id that is added to one list and forgotten in another fails here, not in a tab.
import { describe, expect, it } from 'vitest';
import { BUILTIN_CHART_IDS, CHART_PROVIDER_IDS } from '../api/views/context.js';
import type { EntityBirth } from '../domain/entity.js';
import { CHART_NEEDS, chartApplicability } from './chart.js';
import { CONTEXT_PROVIDER_IDS, getProvider } from './registry.js';

/** Providers that apply to an entity but are computed on request, not stored with it (MM.4a adds `western-timing`). */
const ON_DEMAND: readonly string[] = ['western-timing'];

const at = (time_known: EntityBirth['time_known']): EntityBirth => ({
  datetime: '1990-07-01T12:00:00+01:00',
  tz: 'Europe/London',
  time_known,
});

describe('chart registration guard', () => {
  it('every chart id is a registered entity provider with a CHART_NEEDS row', () => {
    for (const id of CHART_PROVIDER_IDS) {
      expect(getProvider(id)?.appliesTo, id).toContain('entity');
      expect(CHART_NEEDS[id], id).toBeDefined();
    }
    expect(Object.keys(CHART_NEEDS).sort()).toEqual([...CHART_PROVIDER_IDS].sort());
  });

  it('the built-in ids are chart ids', () => {
    for (const id of BUILTIN_CHART_IDS) expect(CHART_PROVIDER_IDS).toContain(id);
  });

  it('the entity providers are exactly the chart ids plus the declared on-demand ones', () => {
    const entity = CONTEXT_PROVIDER_IDS.filter((id) =>
      getProvider(id)?.appliesTo.includes('entity'),
    );
    expect(entity.sort()).toEqual([...CHART_PROVIDER_IDS, ...ON_DEMAND].sort());
  });
});

describe('chartApplicability by id', () => {
  const exact = at('exact');
  it('keeps the three live charts as they were', () => {
    expect(chartApplicability('ziwei', { birth: null, gender: 'male' })).toMatchObject({
      code: 'BIRTH_REQUIRED',
    });
    expect(chartApplicability('bazi', { birth: at('date_only'), gender: 'male' })).toMatchObject({
      code: 'BIRTH_TIME_UNKNOWN',
    });
    expect(chartApplicability('ziwei', { birth: exact, gender: null })).toMatchObject({
      code: 'GENDER_REQUIRED',
    });
    expect(chartApplicability('bazi', { birth: exact, gender: 'other' })).toMatchObject({
      code: 'GENDER_UNSUPPORTED',
    });
    expect(
      chartApplicability('bazi', { birth: exact, gender: 'other' }, { gender_other_as: 'female' }),
    ).toEqual({
      ok: true,
    });
    // Western needs the birth and its time, never a gender.
    expect(chartApplicability('western-astrology', { birth: exact, gender: null })).toEqual({
      ok: true,
    });
    expect(
      chartApplicability('western-astrology', { birth: at('unknown'), gender: null }),
    ).toMatchObject({
      code: 'BIRTH_TIME_UNKNOWN',
    });
  });
});

describe('chartApplicability for Human Design (SPEC 12.12, MM.6)', () => {
  it('needs the birth and a time of day, never a gender or a place', () => {
    expect(CHART_NEEDS['human-design']).toEqual({ time: 'time', gender: false, place: 'none' });
    expect(chartApplicability('human-design', { birth: null, gender: null })).toMatchObject({
      code: 'BIRTH_REQUIRED',
    });
    for (const t of ['date_only', 'unknown'] as const)
      expect(chartApplicability('human-design', { birth: at(t), gender: null })).toMatchObject({
        code: 'BIRTH_TIME_UNKNOWN',
      });
    // an approximate time is computed (and flagged by the provider)
    for (const t of ['exact', 'approximate'] as const)
      expect(chartApplicability('human-design', { birth: at(t), gender: null })).toEqual({
        ok: true,
      });
    expect(chartApplicability('human-design', { birth: at('exact'), gender: 'other' })).toEqual({
      ok: true,
    });
  });
});

describe('chartApplicability for Vedic (SPEC 12.13, MM.5a)', () => {
  it('needs the birth and a time of day, never a gender, and takes the place as optional', () => {
    expect(CHART_NEEDS.vedic).toEqual({ time: 'time', gender: false, place: 'optional' });
    expect(chartApplicability('vedic', { birth: null, gender: null })).toMatchObject({
      code: 'BIRTH_REQUIRED',
    });
    for (const t of ['date_only', 'unknown'] as const)
      expect(chartApplicability('vedic', { birth: at(t), gender: null })).toMatchObject({
        code: 'BIRTH_TIME_UNKNOWN',
      });
    // an approximate time is computed (and flagged by the provider); no place is needed to say the chart is applicable
    for (const t of ['exact', 'approximate'] as const)
      expect(chartApplicability('vedic', { birth: at(t), gender: null })).toEqual({ ok: true });
    expect(chartApplicability('vedic', { birth: at('exact'), gender: 'other' })).toEqual({
      ok: true,
    });
    expect(
      chartApplicability('vedic', {
        birth: { ...at('exact'), location: { name: 'a town' } },
        gender: null,
      }),
    ).toEqual({ ok: true });
  });
});

describe('chartApplicability for KP (SPEC 12.17, MM.5c)', () => {
  it('needs the birth and a time of day, never a gender, and takes the place as optional', () => {
    expect(CHART_NEEDS.kp).toEqual({ time: 'time', gender: false, place: 'optional' });
    expect(chartApplicability('kp', { birth: null, gender: null })).toMatchObject({
      ok: false,
      code: 'BIRTH_REQUIRED',
    });
    for (const t of ['date_only', 'unknown'] as const)
      expect(chartApplicability('kp', { birth: at(t), gender: null })).toMatchObject({
        ok: false,
        code: 'BIRTH_TIME_UNKNOWN',
      });
    // an approximate time is computed (and flagged by the provider); no place is needed to say the chart is applicable
    for (const t of ['exact', 'approximate'] as const)
      expect(chartApplicability('kp', { birth: at(t), gender: null })).toEqual({ ok: true });
    expect(chartApplicability('kp', { birth: at('exact'), gender: 'other' })).toEqual({ ok: true });
    expect(
      chartApplicability('kp', {
        birth: { ...at('exact'), location: { name: 'a town' } },
        gender: null,
      }),
    ).toEqual({ ok: true });
  });
});

describe('chartApplicability for Feng Shui (SPEC 12.14, MM.7)', () => {
  it('has a row with no time of day, no gender and no place: the check of the three blocks decides', () => {
    expect(CHART_NEEDS['feng-shui']).toEqual({ time: 'none', gender: false, place: 'none' });
  });
  it('is applicable when the Kua block (a birth and a gender) or the Flying Stars block (a facing, and a period or a birth) can be computed', () => {
    for (const t of ['exact', 'approximate', 'date_only', 'unknown'] as const)
      expect(
        chartApplicability('feng-shui', { birth: at(t), gender: 'female', entity_type: 'person' }),
      ).toEqual({ ok: true });
    expect(
      chartApplicability('feng-shui', {
        birth: null,
        gender: null,
        entity_type: 'property',
        property: { facing_degrees: 0, period: 1 },
      }),
    ).toEqual({ ok: true });
    expect(
      chartApplicability('feng-shui', {
        birth: at('date_only'),
        gender: null,
        entity_type: 'property',
        property: { facing_degrees: 359.5 },
      }),
    ).toEqual({ ok: true });
  });
  it('is not computable with the code of the entity own missing input: a property its facing or its period, any other type its gender or birth', () => {
    const property = (
      p: { facing_degrees?: number; period?: number } | null,
      birth: EntityBirth | null = null,
    ) =>
      chartApplicability('feng-shui', {
        birth,
        gender: null,
        entity_type: 'property',
        property: p,
      });
    // the time value 'none' must not fall through to the birth check of the other charts (a property has no birth to ask for)
    expect(property(null)).toMatchObject({ ok: false, code: 'FACING_REQUIRED' });
    expect(property({ period: 9 })).toMatchObject({ code: 'FACING_REQUIRED' });
    expect(property({ facing_degrees: 90 })).toMatchObject({ code: 'PERIOD_REQUIRED' });
    expect(chartApplicability('feng-shui', { birth: null, gender: null })).toMatchObject({
      code: 'GENDER_REQUIRED',
    });
    expect(
      chartApplicability('feng-shui', { birth: null, gender: 'male', entity_type: 'person' }),
    ).toMatchObject({ code: 'BIRTH_REQUIRED' });
    expect(
      chartApplicability('feng-shui', {
        birth: at('exact'),
        gender: 'other',
        entity_type: 'person',
      }),
    ).toMatchObject({ code: 'GENDER_UNSUPPORTED' });
    expect(
      chartApplicability(
        'feng-shui',
        { birth: at('exact'), gender: 'other', entity_type: 'person' },
        { gender_other_as: 'female' },
      ),
    ).toEqual({ ok: true });
  });
  it('leaves the other seven rows as they were', () => {
    expect(CHART_NEEDS.ziwei).toEqual({ time: 'time', gender: true, place: 'none' });
    expect(CHART_NEEDS.mesoamerican).toEqual({ time: 'date', gender: false, place: 'none' });
    expect(chartApplicability('mesoamerican', { birth: null, gender: null })).toMatchObject({
      code: 'BIRTH_REQUIRED',
    });
  });
});

describe('chartApplicability for numerology (SPEC 12.15, MM.3c)', () => {
  it('has a row that reads the civil date and a spelling that some parts need: no time of day, gender or place', () => {
    expect(CHART_NEEDS.numerology).toEqual({
      time: 'date',
      gender: false,
      place: 'none',
      spelling: 'optional',
    });
    expect(getProvider('numerology')?.requires).toEqual(['birth', 'spelling']);
    expect(getProvider('numerology')?.appliesTo).toEqual(['entity']);
  });
  it('is applicable with a birth of any time_known, or with a spelling the table can read', () => {
    for (const t of ['exact', 'approximate', 'date_only', 'unknown'] as const)
      expect(chartApplicability('numerology', { birth: at(t), gender: null })).toEqual({
        ok: true,
      });
    expect(
      chartApplicability('numerology', {
        birth: null,
        gender: null,
        spelling: { latin: 'José Müller' },
      }),
    ).toEqual({ ok: true });
    // a birth is enough whatever the spelling holds: the date parts are computed and the name parts say why they are not
    expect(
      chartApplicability('numerology', {
        birth: at('exact'),
        gender: null,
        spelling: { latin: 'Łukasz' },
      }),
    ).toEqual({ ok: true });
  });
  it('is BIRTH_REQUIRED with neither a birth nor a spelling, and SPELLING_UNSUPPORTED with no birth and a spelling that cannot be read', () => {
    const no = (spelling: { latin?: string; hebrew?: string } | null | undefined) =>
      chartApplicability('numerology', { birth: null, gender: null, spelling });
    expect(no(undefined)).toMatchObject({ ok: false, code: 'BIRTH_REQUIRED' });
    expect(no(null)).toMatchObject({ code: 'BIRTH_REQUIRED' });
    expect(no({})).toMatchObject({ code: 'BIRTH_REQUIRED' });
    expect(no({ latin: '   ' })).toMatchObject({ code: 'BIRTH_REQUIRED' });
    expect(no({ hebrew: 'שלום' })).toMatchObject({ code: 'BIRTH_REQUIRED' });
    expect(no({ latin: 'Łukasz' })).toMatchObject({ code: 'SPELLING_UNSUPPORTED' });
    expect(no({ latin: 'R2D2' })).toMatchObject({ code: 'SPELLING_UNSUPPORTED' });
    expect(no({ latin: '- . -' })).toMatchObject({ code: 'SPELLING_UNSUPPORTED' });
  });
});

describe('chartApplicability for gematria (SPEC 12.16, MM.3c)', () => {
  it('has a row that reads no birth, gender or place and needs the spelling', () => {
    expect(CHART_NEEDS.gematria).toEqual({
      time: 'none',
      gender: false,
      place: 'none',
      spelling: 'required',
    });
    expect(getProvider('gematria')?.requires).toEqual(['spelling']);
    expect(getProvider('gematria')?.appliesTo).toEqual(['entity']);
  });
  it('is applicable with a Hebrew spelling, for an entity of any type, with no birth', () => {
    for (const entity_type of ['person', 'property', 'pet'] as const)
      expect(
        chartApplicability('gematria', {
          birth: null,
          gender: null,
          entity_type,
          spelling: { hebrew: 'שלום' },
        }),
      ).toEqual({ ok: true });
    // a pointed spelling that was carried in from elsewhere still has letters
    expect(
      chartApplicability('gematria', { birth: null, gender: null, spelling: { hebrew: 'שָׁלום' } }),
    ).toEqual({ ok: true });
  });
  it('is SPELLING_REQUIRED without a Hebrew letter: no spelling, a Latin one, blank, marks only, and a birth does not help', () => {
    const no = (spelling: { latin?: string; hebrew?: string } | null | undefined, birth = null) =>
      chartApplicability('gematria', { birth, gender: null, spelling });
    expect(no(undefined)).toMatchObject({ ok: false, code: 'SPELLING_REQUIRED' });
    expect(no(null)).toMatchObject({ code: 'SPELLING_REQUIRED' });
    expect(no({})).toMatchObject({ code: 'SPELLING_REQUIRED' });
    expect(no({ latin: 'Shalom' })).toMatchObject({ code: 'SPELLING_REQUIRED' });
    expect(no({ hebrew: '   ' })).toMatchObject({ code: 'SPELLING_REQUIRED' });
    expect(no({ hebrew: '123 abc' })).toMatchObject({ code: 'SPELLING_REQUIRED' });
    expect(no({ hebrew: 'ָׁ' })).toMatchObject({ code: 'SPELLING_REQUIRED' });
    expect(chartApplicability('gematria', { birth: at('exact'), gender: 'male' })).toMatchObject({
      code: 'SPELLING_REQUIRED',
    });
  });
  it('leaves the other rows as they were, without a spelling column', () => {
    expect(CHART_NEEDS.ziwei).toEqual({ time: 'time', gender: true, place: 'none' });
    expect(CHART_NEEDS['feng-shui']).toEqual({ time: 'none', gender: false, place: 'none' });
  });
});

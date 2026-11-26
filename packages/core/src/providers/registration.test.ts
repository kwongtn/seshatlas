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

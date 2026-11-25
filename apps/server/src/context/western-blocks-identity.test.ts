// MM.4b byte identity at the server layer (SPEC 12.4, the central rule): with no block option set, the Western payload, its Markdown, the
// options passed to the provider, the cache key, the prompt variables and the text for a tool are what they were before the blocks
// existed. The core proves the payload and the Markdown against files written before the blocks were built
// (`western-blocks-off.test.ts`); here the server's own parts are held to the same line. The expected strings of the existing server
// tests (charts, charts-houses, charts-privacy, chart-options, registration and the Hebrew and Mesoamerican suites) must pass unchanged.
import {
  type ChartSettingsInput,
  getProvider,
  inputHash,
  providerFooter,
  westernAstrologyProvider,
  westernVariables,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type ChartSource, chartOptionsFor } from './chart-options.js';
import {
  CHART_VARIABLES,
  type ChartSubject,
  chartKeys,
  chartsAsOf,
  chartText,
  chartVariables,
  noonOf,
} from './charts.js';
import { AS_OF, BORN, type Fixture, openFixture } from './western-blocks-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture({ SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' });
}, 90_000);
afterAll(() => f.close());

const TZ = 'Asia/Kuala_Lumpur';
const source = (western?: NonNullable<ChartSettingsInput['western']>): ChartSource => ({
  tz: TZ,
  late_zi_next_day: false,
  ui_locale: 'en',
  charts: western ? { western } : undefined,
});
const SUBJECT: ChartSubject = {
  birth: { ...BORN, calendar: 'solar', time_known: 'exact' },
  gender: 'female',
};
const WHEN = { at: noonOf(AS_OF, TZ), tz: TZ };
const BLOCK_OPTIONS = ['lots', 'lot_set', 'sect_rule', 'patterns', 'parallels'];
const FOOTER = (() => {
  const p = getProvider('western-astrology');
  return p ? providerFooter(p) : '';
})();
const western = (s: ChartSource) => chartOptionsFor(f.s.ctx, 'western-astrology', s);

describe('the options the provider is given', () => {
  it('hold no block key unless the person set one (null and absent are the same)', () => {
    const legacy = {
      house_system: 'equal',
      node: 'mean',
      orbs: { sextile: 4 },
      extra_bodies: ['ceres'],
    } as const;
    const plain = western(source({ ...legacy, extra_bodies: [...legacy.extra_bodies] }));
    expect(Object.keys(plain).sort()).toEqual(
      ['chart_data', 'chart_pack', 'extra_bodies', 'house_system', 'node', 'orbs'].sort(),
    );
    const nulled = western(
      source({
        ...legacy,
        extra_bodies: [...legacy.extra_bodies],
        lots: null,
        lot_set: null,
        sect_rule: null,
        patterns: null,
        parallels: null,
      }),
    );
    expect(nulled).toEqual(plain);
    expect(Object.keys(western(source())).filter((k) => BLOCK_OPTIONS.includes(k))).toEqual([]);
  });

  it('carry a block key the person set, and only that one', () => {
    expect(western(source({ lots: true }))).toMatchObject({ lots: true });
    const one = Object.keys(western(source({ patterns: true }))).filter((k) =>
      BLOCK_OPTIONS.includes(k),
    );
    expect(one).toEqual(['patterns']);
    expect(
      western(source({ lots: true, lot_set: 'ptolemy-lilly', sect_rule: 'sun-horizon' })),
    ).toMatchObject({
      lots: true,
      lot_set: 'ptolemy-lilly',
      sect_rule: 'sun-horizon',
    });
  });

  it('give a cache key that does not move for a key that is off, false, or unset, and moves for a block that is on', () => {
    const p = westernAstrologyProvider;
    const input = { occurred_at: WHEN.at, tz: TZ, birth: SUBJECT.birth, gender: SUBJECT.gender };
    const key = (s: ChartSource) => inputHash(p, input, western(s));
    const off = key(source());
    expect(key(source({ lots: false, patterns: false, parallels: false }))).toBe(off);
    expect(key(source({ lot_set: 'ptolemy-lilly', sect_rule: 'sun-horizon' }))).toBe(off);
    const on = ['lots', 'patterns', 'parallels'].map((k) => key(source({ [k]: true })));
    expect(new Set([off, ...on]).size).toBe(4);
    // The ETag of the charts route is made of these keys.
    expect(chartKeys(f.s.ctx, source(), SUBJECT, WHEN)).toContain(`western-astrology:1:${off}`);
  });
});

describe('the chart, its variables and the text for a tool with every block off', () => {
  it('is the payload without a block key, rendered by the provider, with the three old sections only', async () => {
    const [w] = (await chartsAsOf(f.s.ctx, source(), SUBJECT, WHEN)).filter(
      (e) => e.state.provider_id === 'western-astrology',
    );
    const payload = w?.snapshot?.payload as {
      options: Record<string, unknown>;
      labels: Record<string, unknown>;
      natal: Record<string, unknown>;
    };
    expect(Object.keys(payload.options)).toEqual([
      'zodiac',
      'ayanamsa',
      'ayanamsa_degrees',
      'frame',
      'orbs',
      'orb_preset',
      'body_orbs',
      'minor_aspects',
      'node',
      'lilith',
      'houses',
      'pack',
    ]);
    expect(Object.keys(payload.labels)).toEqual(['bodies', 'aspects', 'preset']);
    expect(Object.keys(payload.natal)).not.toEqual(expect.arrayContaining(['lots']));
    expect(JSON.stringify(payload)).not.toMatch(/"lots"|"patterns"|"parallels"|lot_set|sect_rule/);
    const en = w?.snapshot?.rendered_text?.en ?? '';
    expect(en).not.toMatch(/### (Lots|Aspect patterns|Declination parallels)/);
    expect(en).toBe(westernAstrologyProvider.render(payload as never, 'en'));
  });

  it('gives {{western.natal}}, {{western.transits}} and the footer, and the three block names as missing with their reason', async () => {
    const { values, reasons } = await chartVariables(f.s.ctx, source(), SUBJECT, WHEN, 'en');
    const w = values.western as Record<string, string>;
    expect(Object.keys(w).sort()).toEqual(['footer', 'natal', 'transits']);
    expect(w.footer).toBe(FOOTER);
    expect(reasons).toEqual({
      'western.lots': 'block_off',
      'western.patterns': 'block_off',
      'western.parallels': 'block_off',
    });
    expect(CHART_VARIABLES.western).toEqual([
      'natal',
      'transits',
      'lots',
      'patterns',
      'parallels',
      'footer',
    ]);
  });

  it('with no chart to read, every western variable is missing for the same reason (the new names too)', async () => {
    const { reasons } = await chartVariables(f.s.ctx, source(), null, WHEN, 'en');
    for (const k of ['natal', 'transits', 'lots', 'patterns', 'parallels'])
      expect(reasons[`western.${k}`], k).toBe('no_querent_entity');
    const withheld = await chartVariables(f.s.ctx, source(), SUBJECT, WHEN, 'en', true);
    for (const k of ['natal', 'transits', 'lots', 'patterns', 'parallels'])
      expect(withheld.reasons[`western.${k}`], k).toBe('redaction_profile');
  });

  it('gives the text for a tool exactly as before: the natal part (and the transits when periods are asked for), then the footer', async () => {
    const [w] = (await chartsAsOf(f.s.ctx, source(), SUBJECT, WHEN)).filter(
      (e) => e.state.provider_id === 'western-astrology',
    );
    const payload = w?.snapshot?.payload;
    const v = westernVariables(payload as never, 'en');
    expect(chartText('western-astrology', payload, 'en', [])).toBe(`${v.natal}\n\n${FOOTER}`);
    expect(chartText('western-astrology', payload, 'en', ['daily'])).toBe(
      `${v.natal}\n\n${v.transits}\n\n${FOOTER}`,
    );
  });
});

describe('with the blocks on, the text for a tool adds the three sections after the natal part', () => {
  it('lists natal, lots, patterns, parallels, then the transits when asked for, and ends with the footer', async () => {
    const [w] = (
      await chartsAsOf(
        f.s.ctx,
        source({ lots: true, patterns: true, parallels: true }),
        SUBJECT,
        WHEN,
      )
    ).filter((e) => e.state.provider_id === 'western-astrology');
    const payload = w?.snapshot?.payload;
    const v = westernVariables(payload as never, 'en');
    expect(Object.keys(v).sort()).toEqual(['lots', 'natal', 'parallels', 'patterns', 'transits']);
    const text = chartText('western-astrology', payload, 'en', ['daily']);
    const at = [v.natal, v.lots, v.patterns, v.parallels, v.transits].map((x) =>
      text.indexOf(x ?? ''),
    );
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(text.endsWith(FOOTER)).toBe(true);
    const natalOnly = chartText('western-astrology', payload, 'en', []);
    expect(natalOnly).not.toContain(v.transits);
    expect(natalOnly).toContain(v.lots);
    expect(natalOnly.endsWith(FOOTER)).toBe(true);
    // Each block variable is Markdown that can stand alone: a heading, the facts, the frame note.
    for (const [k, head] of [
      ['lots', 'Lots'],
      ['patterns', 'Aspect patterns'],
      ['parallels', 'Declination parallels'],
    ] as const)
      expect(v[k]?.startsWith(`### ${head}`), k).toBe(true);
  });
});

describe('the sky of a reading, with no block set, is what it was', () => {
  it('has the options and labels of the old payload and no natal part', async () => {
    const ctx = await f.c.ok<{
      snapshots: { provider_id: string; payload: Record<string, unknown> }[];
    }>(f.c.get(`/api/readings/${f.readingId}/context`));
    const w = ctx.snapshots.find((x) => x.provider_id === 'western-astrology');
    expect(Object.keys((w?.payload.options ?? {}) as object)).not.toEqual(
      expect.arrayContaining(['lots']),
    );
    expect(Object.keys((w?.payload.labels ?? {}) as object)).toEqual([
      'bodies',
      'aspects',
      'preset',
    ]);
    expect(w?.payload.natal).toBeNull();
  });
});

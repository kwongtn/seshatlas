// MM.4b byte identity at the server layer (SPEC 12.4, the central rule; the fixed-star block of the later slice is held to the same line): with no block option set, the Western payload, its Markdown, the
// options passed to the provider, the cache key, the prompt variables and the text for a tool are what they were before the blocks
// existed. The core proves the payload and the Markdown against files written before the blocks were built
// (`western-blocks-off.test.ts`); here the server's own parts are held to the same line. The expected strings of the existing server
// tests (charts, charts-houses, charts-privacy, chart-options, registration and the Hebrew and Mesoamerican suites) must pass unchanged.
import {
  type ChartSettingsInput,
  getProvider,
  inputHash,
  providerFooter,
  setEphemerisBackend,
  westernAstrologyProvider,
  westernVariables,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type ChartSource,
  chartOptionsFor,
  skyOptions,
  timingOptionsFor,
} from './chart-options.js';
import {
  CHART_VARIABLES,
  type ChartSubject,
  chartKeys,
  chartsAsOf,
  chartText,
  chartVariables,
  noonOf,
} from './charts.js';
import {
  AS_OF,
  BORN,
  type Fixture,
  openFixture,
  swissWithoutStars,
  swissWithStars,
} from './western-blocks-fixture.js';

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
  type: 'person',
  property: null,
  spellings: null,
};
const WHEN = { at: noonOf(AS_OF, TZ), tz: TZ };
const BLOCK_OPTIONS = [
  'lots',
  'lot_set',
  'sect_rule',
  'patterns',
  'parallels',
  'fixed_stars',
  'star_set',
];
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
        fixed_stars: null,
        star_set: null,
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

describe('the star block in the options and the cache key', () => {
  it('carries the star keys the person set, and only those', () => {
    expect(western(source({ fixed_stars: true }))).toMatchObject({ fixed_stars: true });
    expect(
      Object.keys(western(source({ fixed_stars: true }))).filter((k) => BLOCK_OPTIONS.includes(k)),
    ).toEqual(['fixed_stars']);
    expect(western(source({ fixed_stars: true, star_set: 'behenian' }))).toMatchObject({
      fixed_stars: true,
      star_set: 'behenian',
    });
  });

  it('moves the cache key only while the block is on, and by the star set only while it is on', () => {
    const p = westernAstrologyProvider;
    const input = { occurred_at: WHEN.at, tz: TZ, birth: SUBJECT.birth, gender: SUBJECT.gender };
    const key = (s: ChartSource) => inputHash(p, input, western(s));
    const off = key(source());
    expect(key(source({ fixed_stars: false }))).toBe(off);
    expect(key(source({ star_set: 'behenian' }))).toBe(off);
    const on = key(source({ fixed_stars: true }));
    expect(on).not.toBe(off);
    // The pack's default set and the set named alike are one resolved option.
    expect(key(source({ fixed_stars: true, star_set: 'royal' }))).toBe(on);
    expect(key(source({ fixed_stars: true, star_set: 'behenian' }))).not.toBe(on);
    for (const other of ['lots', 'patterns', 'parallels'])
      expect(key(source({ [other]: true }))).not.toBe(on);
    expect(chartKeys(f.s.ctx, source(), SUBJECT, WHEN)).toContain(`western-astrology:1:${off}`);
  });

  it('is dropped by the options of every path that has no natal chart (the sky, the tool, the learn window, the timing view)', () => {
    const all = western(
      source({
        lots: true,
        lot_set: 'ptolemy-lilly',
        sect_rule: 'sun-horizon',
        patterns: true,
        parallels: true,
        fixed_stars: true,
        star_set: 'behenian',
      }),
    );
    expect(Object.keys(all)).toEqual(expect.arrayContaining(BLOCK_OPTIONS));
    expect(Object.keys(skyOptions(all)).filter((k) => BLOCK_OPTIONS.includes(k))).toEqual([]);
    // Nothing else is dropped: the sky keeps the pack and the old options.
    expect(skyOptions(all)).toEqual(skyOptions(western(source())));
    const timing = timingOptionsFor(f.s.ctx, source({ fixed_stars: true, star_set: 'behenian' }));
    expect(Object.keys(timing).filter((k) => BLOCK_OPTIONS.includes(k))).toEqual([]);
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
    expect(JSON.stringify(payload)).not.toMatch(
      /"lots"|"patterns"|"parallels"|"fixed_stars"|lot_set|sect_rule|star_set/,
    );
    const en = w?.snapshot?.rendered_text?.en ?? '';
    expect(en).not.toMatch(/### (Lots|Aspect patterns|Declination parallels|Fixed stars)/);
    expect(en).toBe(westernAstrologyProvider.render(payload as never, 'en'));
  });

  it('gives {{western.natal}}, {{western.transits}} and the footer, and the four block names as missing with their reason', async () => {
    const { values, reasons } = await chartVariables(f.s.ctx, source(), SUBJECT, WHEN, 'en');
    const w = values.western as Record<string, string>;
    expect(Object.keys(w).sort()).toEqual(['footer', 'natal', 'transits']);
    expect(w.footer).toBe(FOOTER);
    expect(reasons).toEqual({
      'western.lots': 'block_off',
      'western.patterns': 'block_off',
      'western.parallels': 'block_off',
      'western.fixed_stars': 'block_off',
    });
    expect(CHART_VARIABLES.western).toEqual([
      'natal',
      'transits',
      'lots',
      'patterns',
      'parallels',
      'fixed_stars',
      'footer',
    ]);
  });

  it('with no chart to read, every western variable is missing for the same reason (the new names too)', async () => {
    const { reasons } = await chartVariables(f.s.ctx, source(), null, WHEN, 'en');
    for (const k of ['natal', 'transits', 'lots', 'patterns', 'parallels', 'fixed_stars'])
      expect(reasons[`western.${k}`], k).toBe('no_querent_entity');
    const withheld = await chartVariables(f.s.ctx, source(), SUBJECT, WHEN, 'en', true);
    for (const k of ['natal', 'transits', 'lots', 'patterns', 'parallels', 'fixed_stars'])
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

describe('with the star block on, the text for a tool puts it after the parallels', () => {
  it('lists natal, lots, patterns, parallels, fixed stars, then the transits, and ends with the footer', async () => {
    setEphemerisBackend(await swissWithStars());
    try {
      const [w] = (
        await chartsAsOf(
          f.s.ctx,
          source({ lots: true, patterns: true, parallels: true, fixed_stars: true }),
          SUBJECT,
          WHEN,
        )
      ).filter((e) => e.state.provider_id === 'western-astrology');
      const payload = w?.snapshot?.payload;
      const v = westernVariables(payload as never, 'en');
      expect(Object.keys(v).sort()).toEqual([
        'fixed_stars',
        'lots',
        'natal',
        'parallels',
        'patterns',
        'transits',
      ]);
      expect(v.fixed_stars?.startsWith('### Fixed stars')).toBe(true);
      const text = chartText('western-astrology', payload, 'en', ['daily']);
      const at = [v.natal, v.lots, v.patterns, v.parallels, v.fixed_stars, v.transits].map((x) =>
        text.indexOf(x ?? ''),
      );
      expect(at.every((i) => i >= 0)).toBe(true);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
      expect(text.endsWith(FOOTER)).toBe(true);
      // With only the star block on, the natal part is followed by it and nothing else of the blocks.
      const [only] = (
        await chartsAsOf(f.s.ctx, source({ fixed_stars: true }), SUBJECT, WHEN)
      ).filter((e) => e.state.provider_id === 'western-astrology');
      const ov = westernVariables(only?.snapshot?.payload as never, 'en');
      expect(chartText('western-astrology', only?.snapshot?.payload, 'en', [])).toBe(
        `${ov.natal}\n\n${ov.fixed_stars}\n\n${FOOTER}`,
      );
    } finally {
      setEphemerisBackend(await swissWithoutStars());
    }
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

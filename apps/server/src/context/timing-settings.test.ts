// MM.4a: the settings group `western_timing` (SPEC 5.13, 12.8, 12.11): strict keys, null clears, the year-length row and the rulership
// set must be rows of the western pack in use (a fixed sentence, nothing the client sent is echoed), PUT and PATCH agree, the pack answers
// what the pickers need (names, days and sources; no ruler table), the options reach the result and are recorded in it, and the group
// travels in the mirror like the other switches.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ChartSettingsView } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { testServer } from '../test/harness.js';
import {
  computed,
  type Fixture,
  openFixture,
  payloadOf,
  setTiming,
  switchOn,
} from './timing-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture();
}, 90_000);
afterAll(() => f.close());

const view = () => f.c.ok<ChartSettingsView>(f.c.get('/api/settings/charts'));
const refused = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    code: string;
    errors?: { code: string; detail: string; pointer: string }[];
  };
  return {
    status: r.status,
    code: body.code,
    errors: body.errors ?? [],
    raw: JSON.stringify(body),
  };
};
const reset = () =>
  setTiming(f.c, {
    enabled: null,
    solar_arc: null,
    progression_year_length: null,
    profection_rulers: null,
  });

describe('the settings group', () => {
  it('PATCH takes the group, null clears a key, a save that sends one key leaves the others, and an unknown key is refused', async () => {
    const set = await setTiming(f.c, {
      enabled: true,
      solar_arc: 'naibod',
      progression_year_length: 'julian',
      profection_rulers: 'modern',
    });
    expect(set.western_timing).toEqual({
      enabled: true,
      solar_arc: 'naibod',
      progression_year_length: 'julian',
      profection_rulers: 'modern',
    });
    expect(set.explicit).toEqual(
      expect.arrayContaining([
        'western_timing.enabled',
        'western_timing.solar_arc',
        'western_timing.progression_year_length',
        'western_timing.profection_rulers',
      ]),
    );
    // it is not a chart: no pack row of its own
    expect(set.packs.map((x) => x.adapter)).toEqual(['ziwei', 'bazi', 'western-astrology']);
    expect((await setTiming(f.c, { solar_arc: 'true' })).western_timing).toEqual({
      enabled: true,
      solar_arc: 'true',
      progression_year_length: 'julian',
      profection_rulers: 'modern',
    });
    const cleared = await reset();
    expect(cleared.western_timing).toEqual({
      enabled: false,
      solar_arc: null,
      progression_year_length: null,
      profection_rulers: null,
    });
    expect(cleared.explicit.filter((k) => k.startsWith('western_timing'))).toEqual([]);
    // the western group is untouched by all of it
    expect(cleared.western.orb_preset).toBeNull();

    for (const bad of [
      { bogus: true },
      { enabled: 'yes' },
      { solar_arc: 'naibodd' },
      { solar_arc: 5 },
      { progression_year_length: 1 },
      { profection_rulers: 'Traditional' },
      { profection_rulers: 'a b' },
      { progression_year_length: 'x'.repeat(41) },
    ])
      expect(
        (await f.c.patch('/api/settings/charts', { western_timing: bad })).status,
        JSON.stringify(bad),
      ).toBe(422);
    expect((await view()).western_timing.enabled).toBe(false);
  });

  it('a year length or a rulership set that the pack in use does not hold is refused at save, with a fixed sentence', async () => {
    const r = await refused(
      f.c.patch('/api/settings/charts', {
        western_timing: {
          enabled: true,
          progression_year_length: 'zzz-secret-year',
          profection_rulers: 'zzz-secret-rulers',
        },
      }),
    );
    expect(r.status).toBe(422);
    expect(r.code).toBe('VALIDATION_FAILED');
    expect(r.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_YEAR_LENGTH_UNKNOWN', '/body/western_timing/progression_year_length'],
      ['CHART_RULERSHIP_UNKNOWN', '/body/western_timing/profection_rulers'],
    ]);
    expect(r.raw).not.toContain('zzz-secret');
    expect((await view()).western_timing.enabled).toBe(false);
    // the rows of the built-in pack are accepted, and a null clears without being checked
    for (const [k, ids] of [
      ['progression_year_length', ['tropical', 'julian']],
      ['profection_rulers', ['traditional', 'modern']],
    ] as const)
      for (const id of ids) await setTiming(f.c, { [k]: id });
    await reset();
  });

  it('PUT /api/settings takes the group and refuses a row that is not one, with the pointer of the save', async () => {
    const cur = await f.c.ok<Record<string, unknown> & { charts?: Record<string, unknown> }>(
      f.c.get('/api/settings'),
    );
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    const put = (western_timing: Record<string, unknown>) =>
      f.c.put('/api/settings', { ...doc, charts: { ...doc.charts, western_timing } });
    const bad = await refused(put({ enabled: true, profection_rulers: 'zzz-secret-rulers' }));
    expect(bad.status).toBe(422);
    expect(bad.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_RULERSHIP_UNKNOWN', '/body/charts/western_timing/profection_rulers'],
    ]);
    expect(bad.raw).not.toContain('zzz-secret');
    expect((await view()).western_timing.enabled).toBe(false);
    expect(
      (await put({ enabled: true, solar_arc: 'naibod', profection_rulers: 'modern' })).status,
    ).toBe(200);
    expect(await view()).toMatchObject({
      western_timing: { enabled: true, solar_arc: 'naibod', profection_rulers: 'modern' },
    });
    expect((await put({ enabled: true, nope: 1 })).status).toBe(422);
    expect((await put({ enabled: true, solar_arc: 'sidereal' })).status).toBe(422);
    // a PUT that sends the group replaces it; null clears a key
    expect((await put({ enabled: null, solar_arc: null, profection_rulers: null })).status).toBe(
      200,
    );
    expect((await view()).western_timing).toEqual({
      enabled: false,
      solar_arc: null,
      progression_year_length: null,
      profection_rulers: null,
    });
  });

  it('the western pack answers what the pickers need: the rows with their names, days and sources, and no ruler table', async () => {
    const packs = await f.c.ok<{ items: { id: string; version: string; adapter: string }[] }>(
      f.c.get('/api/methods'),
    );
    const west = packs.items.find((p) => p.adapter === 'western-astrology');
    expect(west).toBeDefined();
    const d = await f.c.ok<{
      data: {
        year_lengths: {
          id: string;
          name: string;
          days: number;
          default: boolean;
          source: string;
        }[];
        rulership_sets: { id: string; name: string; default: boolean; source: string }[];
      };
    }>(f.c.get(`/api/methods/${west?.id}@${west?.version}/data`));
    expect(d.data.year_lengths.map((x) => [x.id, x.days, x.default])).toEqual([
      ['tropical', 365.2422, true],
      ['julian', 365.25, false],
    ]);
    expect(d.data.rulership_sets.map((x) => [x.id, x.default])).toEqual([
      ['traditional', true],
      ['modern', false],
    ]);
    for (const row of [...d.data.year_lengths, ...d.data.rulership_sets]) {
      expect(row.name.length).toBeGreaterThan(0);
      expect(row.source.length).toBeGreaterThan(0);
    }
    expect(JSON.stringify(d)).not.toContain('"rulers"');
  });
});

describe('the options reach the result and are recorded in it', () => {
  const sun = (p: ReturnType<typeof payloadOf>) => p.natal.bodies.find((b) => b.body === 'sun');

  it('the pack defaults decide while nothing is set; each option changes only the technique that reads it', async () => {
    await reset();
    await switchOn(f.c);
    const q = { target: '2026-06-15' };
    const arc = payloadOf(await computed(f, { technique: 'solar-arc', ...q }));
    expect(arc.technique.options).toMatchObject({
      solar_arc: 'true',
      progression_year_length: { id: 'tropical', days: 365.2422 },
    });
    expect(arc.technique.options).not.toHaveProperty('profection_rulers');
    expect(arc.technique.arc).toEqual({ kind: 'true', degrees: 34.3445 });
    const prof = payloadOf(await computed(f, { technique: 'profection', ...q }));
    expect(prof.technique.options).toMatchObject({ profection_rulers: 'traditional' });
    expect(prof.technique.options).not.toHaveProperty('solar_arc');
    expect(prof.technique.options).not.toHaveProperty('progression_year_length');
    // a return reads none of the three
    const ret = payloadOf(await computed(f, { technique: 'solar-return', ...q }));
    expect(Object.keys(ret.technique.options)).toEqual(['place']);
  });

  it('COMPUTED ONLY, not a published value: solar_arc naibod: the arc is the age times 0.9856473 degrees (35.4841 for 36.00077 years), and the Sun moves by it', async () => {
    await setTiming(f.c, { solar_arc: 'naibod' });
    const p = payloadOf(await computed(f, { technique: 'solar-arc', target: '2026-06-15' }));
    expect(p.technique.options).toMatchObject({ solar_arc: 'naibod' });
    expect(p.technique.arc?.kind).toBe('naibod');
    expect(p.technique.arc?.degrees).toBeCloseTo(35.48406, 3);
    // 84.12957 + 35.48406 = 119.61363
    expect(sun(p)?.longitude).toBeCloseTo(119.61, 2);
    await reset();
    await switchOn(f.c);
  });

  it('COMPUTED ONLY, not a published value: progression_year_length julian: one day of the ephemeris is 365.25 days of life, so a birthday is exactly the same time of day', async () => {
    await setTiming(f.c, { progression_year_length: 'julian' });
    const p = payloadOf(
      await computed(f, { technique: 'secondary-progression', target: '2026-06-15' }),
    );
    expect(p.technique.options).toMatchObject({
      progression_year_length: { id: 'julian', days: 365.25 },
    });
    // 13,149 days at 365.25 days a year is exactly 36 years: the progressed moment is 36 days after birth to the minute
    expect(p.technique.instant).toBe('1990-07-21T12:00:00.000Z');
    expect(sun(p)?.longitude).toBeCloseTo(118.47337, 1);
    // the solar arc reads the same row
    const arc = payloadOf(await computed(f, { technique: 'solar-arc', target: '2026-06-15' }));
    expect(arc.technique.arc?.degrees).toBeCloseTo(34.3438, 3);
    await reset();
    await switchOn(f.c);
  });

  it('HAND-WORKED, not a published value: profection_rulers modern: the ruler of Pisces is Neptune, not Jupiter; the sign and the house do not change', async () => {
    const q = { technique: 'profection', target: '2020' };
    const trad = payloadOf(await computed(f, q)).technique.profection;
    await setTiming(f.c, { profection_rulers: 'modern' });
    const modern = payloadOf(await computed(f, q));
    expect(trad).toEqual({ age: 30, house: 7, sign: 'pisces', ruler: 'jupiter' });
    expect(modern.technique.profection).toEqual({
      age: 30,
      house: 7,
      sign: 'pisces',
      ruler: 'neptune',
    });
    expect(modern.technique.options).toMatchObject({ profection_rulers: 'modern' });
    // the labels carry the names of the set and of the ruler, so a render needs no pack
    expect(modern.labels).toHaveProperty('rulership_set');
    await reset();
    await switchOn(f.c);
  });

  it('the Western chart options apply to the chart of the view, and the three extra blocks never do', async () => {
    await f.c.ok(
      f.c.patch('/api/settings/charts', {
        western: { house_system: 'whole-sign', lots: true, patterns: true, parallels: true },
      }),
    );
    try {
      const p = payloadOf(await computed(f, { technique: 'solar-return', target: '2026' }));
      expect(p.natal.houses).toMatchObject({ status: 'ok', system: 'whole-sign' });
      expect(p.natal).not.toHaveProperty('lots');
      expect(p.natal).not.toHaveProperty('patterns');
      expect(p.natal).not.toHaveProperty('parallels');
      for (const k of ['lots', 'patterns', 'parallels', 'lot_set', 'sect_rule'])
        expect(p.options, k).not.toHaveProperty(k);
    } finally {
      await f.c.ok(
        f.c.patch('/api/settings/charts', {
          western: { house_system: null, lots: null, patterns: null, parallels: null },
        }),
      );
    }
  });
});

describe('the group travels in the mirror', () => {
  it('a mirror of a server that switched it on restores the group, and nothing else about the view', async () => {
    await setTiming(f.c, {
      enabled: true,
      solar_arc: 'naibod',
      progression_year_length: 'julian',
      profection_rulers: 'modern',
    });
    const before = await view();
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm4a-'));
    const t = await testServer();
    try {
      await exportMirror(f.s.ctx, dir);
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const after = await t.client.ok<ChartSettingsView>(t.client.get('/api/settings/charts'));
      expect(after.western_timing).toEqual(before.western_timing);
      expect(after.packs.map((x) => x.adapter)).toEqual(['ziwei', 'bazi', 'western-astrology']);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
      await reset();
    }
  }, 120_000);
});

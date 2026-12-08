// MM.5b and MM.5d typed states of the Vedic blocks (SPEC 12.13; status files 5b 8.1 and 5d 8.1). A block that cannot be shown is
// `{ status: 'unavailable', reason }` INSIDE a computed chart and never refuses it: `not_in_pack` (the active pack has no file),
// `location_required` and `place_withheld` (the Ascendant), `ephemeris_not_loaded` (the Saturn rule at the as-of instant). The only
// codes the options can earn are OPTION_INVALID (an id the pack's file lacks) and CHART_DATA_INVALID (a bad file); a bad file cannot
// fail a chart with the block off. The astronomy-engine fallback is EPHEMERIS_UNAVAILABLE, never a chart without the nodes. Fixtures
// are coordinate pairs and instants, no person: every pinned sky value is "computed, not a published value".

import {
  ChartError,
  type EntityView,
  julianDay,
  setEphemerisBackend,
  type VedicPayload,
  vedicProvider,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { packs } from '../db/schema.js';
import { chartOptionsFor } from './chart-options.js';
import { chartPack } from './chart-packs.js';
import { type ChartSubject, chartsAsOf } from './charts.js';
import {
  ALL_ON,
  AS_OF,
  AYODHYA,
  editFile,
  type Fixture,
  importPack,
  openFixture,
  PAYLOAD_KEYS,
  PROBE,
  SUBJECT,
  source,
  WHEN,
  withoutBlockFiles,
} from './vedic-blocks-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture();
}, 90_000);
afterAll(() => f.close());
beforeEach(() => setEphemerisBackend(f.swiss));

type Source = ReturnType<typeof source>;
/** The vedic entry of `chartsAsOf`, always recomputed. */
async function run(src: Source, o: { subject?: ChartSubject; withholdPlace?: boolean } = {}) {
  const entries = await chartsAsOf(f.s.ctx, src, o.subject ?? SUBJECT, WHEN, {
    force: true,
    withholdPlace: o.withholdPlace ?? false,
  });
  const e = entries.find((x) => x.state.provider_id === 'vedic');
  if (!e) throw new Error('no vedic entry');
  return {
    state: e.state,
    payload: e.snapshot?.payload as VedicPayload | undefined,
    text: e.snapshot?.rendered_text?.en ?? '',
  };
}
const ok = async (src: Source, o: Parameters<typeof run>[1] = {}) => {
  const r = await run(src, o);
  expect(r.state, 'the chart is computed').toMatchObject({ status: 'ok', code: null });
  return r as { state: typeof r.state; payload: VedicPayload; text: string };
};
const NO_PLACE_SUBJECT = (() => {
  const { location: _l, ...birth } = SUBJECT.birth as typeof SUBJECT.birth & { location?: unknown };
  return { ...SUBJECT, birth } as ChartSubject;
})();

describe('OPTION_INVALID: an id the pack in use lacks is a typed state with a fixed sentence, never a default', () => {
  // Not reachable through the API (the save check refuses the id and the stored settings are parsed again): the state is held at the
  // function the routes call, with a source that was not parsed.
  it.each([
    ['varga_set', { vargas: true, varga_set: 'zzz-set' }],
    ['varga_rules', { vargas: true, varga_rules: 'zzz-rules' }],
    ['ashtakavarga_table', { ashtakavarga: true, ashtakavarga_table: 'zzz-table' }],
    ['rule_set', { rule_held: true, rule_set: 'zzz-set' }],
  ])('a stale %s is OPTION_INVALID / option_invalid and echoes nothing', async (_k, o) => {
    const r = await run(source(o));
    expect(r.payload).toBeUndefined();
    expect(r.state).toMatchObject({
      status: 'not_computable',
      code: 'OPTION_INVALID',
      reason: 'option_invalid',
    });
    expect(JSON.stringify(r.state)).not.toContain('zzz');
  });

  it('an id of a block that is OFF is never read: the chart computes and the payload holds nothing of it', async () => {
    const r = await ok(
      source({ vargas: false, varga_set: 'zzz-set', rule_held: false, rule_set: 'zzz-set' }),
    );
    for (const k of PAYLOAD_KEYS) expect(r.payload).not.toHaveProperty(k);
  });
});

describe('CHART_DATA_INVALID: a hostile block file is refused at import, and a chart reads a file only while its block is on', () => {
  const notImported = /*@m11*/async (id: string) =>
    expect(await f.s.ctx.db.rows(f.s.ctx.db.select().from(packs).where(eq(packs.pack_id, id)))).toHaveLength(0);

  it.each([
    [
      'a reserved key as a table id of vargas.yaml',
      'vargas.yaml',
      (t: string) => t.replace('\ntables:\n', '\ntables:\n  __proto__:\n    name: { en: "x" }\n'),
    ],
    [
      'an id with a space in vargas.yaml',
      'vargas.yaml',
      (t: string) => t.replace('\n  d60-from-aries:', '\n  "d60 from aries":'),
    ],
    [
      'a target whose row sum differs from its total in ashtakavarga.yaml',
      'ashtakavarga.yaml',
      (t: string) => t.replace('totals: { sun: 48,', 'totals: { sun: 49,'),
    ],
    [
      'a reserved key as a table id of ashtakavarga.yaml',
      'ashtakavarga.yaml',
      (t: string) => t.replace('\ntables:\n', '\ntables:\n  __proto__:\n    name: { en: "x" }\n'),
    ],
    [
      'a set that names a rule the pack lacks in rules.yaml',
      'rules.yaml',
      (t: string) =>
        t.replace(
          'rules: [mars-core, seven-in-arc, saturn-moon-3]',
          'rules: [mars-core, no-such-rule]',
        ),
    ],
  ])('%s is refused at import and no pack is stored', async (what, file, change) => {
    const res = await importPack(f.c, 'vedic-hostile', (files) => editFile(files, file, change));
    expect(res.status, what).toBeGreaterThanOrEqual(400);
    expect(res.status, what).toBeLessThan(500);
    await notImported('vedic-hostile');
  });

  // The provider itself, with files that bypass the installer: the typed error with the block on, a normal chart with it off.
  const builtIn = () => {
    const data = chartPack(f.s.ctx, undefined, 'vedic').data as Record<string, unknown> | null;
    if (!data) throw new Error('the built-in pack');
    return data;
  };
  const keyOf = (data: Record<string, unknown>, name: string) => {
    const k = Object.keys(data).find((x) => x.endsWith(`/${name}.yaml`) || x === `${name}.yaml`);
    if (!k) throw new Error(name);
    return k;
  };
  const hostile = (name: string) => {
    const data = { ...builtIn() };
    const k = keyOf(data, name);
    data[k] = { ...(data[k] as object), tables: JSON.parse('{"__proto__":{"name":{"en":"x"}}}') };
    return data;
  };
  const compute = (chart_data: Record<string, unknown>, extra: Record<string, unknown>) =>
    vedicProvider.compute(
      { occurred_at: WHEN.at, tz: WHEN.tz, birth: SUBJECT.birth, gender: null },
      { ...chartOptionsFor(f.s.ctx, 'vedic', source()), chart_data, ...extra },
    );

  it.each([
    ['vargas', 'vargas.yaml', { vargas: true }],
    ['ashtakavarga', 'ashtakavarga.yaml', { ashtakavarga: true }],
    ['rules', 'rules.yaml', { rule_held: true }],
  ])(
    'a bad %s file is CHART_DATA_INVALID while its block is on, and harmless while it is off',
    async (_n, file, on) => {
      const files = hostile(file.replace('.yaml', ''));
      const err = await compute(files, on).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ChartError);
      expect((err as ChartError).code).toBe('CHART_DATA_INVALID');
      expect((err as ChartError).message).not.toContain('__proto__');
      // the same files, block off: a normal chart, byte-identical to the built-in's
      const off = (await compute(files, {})) as VedicPayload;
      const plain = (await compute(builtIn(), {})) as VedicPayload;
      expect(JSON.stringify(off)).toBe(JSON.stringify(plain));
      // another block's bad file does not fail a block whose own file is good
      const other = file === 'vargas.yaml' ? { ashtakavarga: true } : { vargas: true };
      expect(((await compute(files, other)) as VedicPayload).options).toMatchObject(other);
    },
  );
});

describe('not_in_pack: a pack of the seven files with a block on gives an unavailable block, and the chart is otherwise unchanged', () => {
  const PACK = 'vedic-sevenfiles';
  let seven: Source;
  beforeAll(async () => {
    const res = await importPack(f.c, PACK, withoutBlockFiles);
    expect(res.status).toBe(201);
    seven = { ...source(ALL_ON), method_packs: { active: { vedic: PACK } } };
  });
  afterAll(/*@m11*/async () => {
    await f.s.ctx.db.exec(f.s.ctx.db.delete(packs).where(eq(packs.pack_id, PACK)));
    await f.s.ctx.packs.reload();
  });

  it('every block is `{ status: "unavailable", reason: "not_in_pack" }` and the options carry the ids as null', async () => {
    const r = await ok(seven);
    const gone = { status: 'unavailable', reason: 'not_in_pack' };
    for (const k of PAYLOAD_KEYS) expect(r.payload[k], k).toEqual(gone);
    expect(r.payload.options).toMatchObject({
      vargas: true,
      varga_set: null,
      varga_rules: null,
      ashtakavarga: true,
      ashtakavarga_table: null,
      rule_held: true,
      rule_set: null,
    });
    expect(r.payload.labels).not.toHaveProperty('vargas');
    expect(r.payload.pack.pack).toBe(`${PACK}@1.0.0`);
  });

  it('the rest of the chart equals the same pack with the blocks off (keys, order and values)', async () => {
    const on = await ok(seven);
    const off = await ok({ ...source(), method_packs: { active: { vedic: PACK } } });
    const strip = (p: VedicPayload) => {
      const { vargas: _v, ashtakavarga: _a, rule_held: _r, ...rest } = p;
      const { options, ...others } = rest;
      const base = Object.fromEntries(
        Object.entries(options).filter(([k]) => !/vargas|varga_|ashtakavarga|rule_/.test(k)),
      );
      return { ...others, options: base };
    };
    expect(strip(on.payload)).toEqual(off.payload);
    expect(Object.keys(on.payload).slice(Object.keys(on.payload).indexOf('panchang'))).toEqual([
      'panchang',
      ...PAYLOAD_KEYS,
      'library',
      'options',
      'pack',
      'approximate_time',
      'labels',
    ]);
  });

  it('the render says so, in words, for each block, and shows no empty table', async () => {
    const r = await ok(seven);
    expect(r.text).toContain(
      'The active pack has no divisional-chart table: choose a pack that has one, or switch the block off',
    );
    expect(r.text).toContain('This pack has no Ashtakavarga table');
    expect(r.text).toContain('This pack has no rule table');
    expect(r.text).not.toContain('| Varga |');
    expect(r.text).not.toContain('| Rashi | Sun | Moon');
  });
});

describe('location_required and place_withheld: the Ascendant column and the Ashtakavarga block, nothing replaced by a place-free reading', () => {
  it('no place: the Ascendant column is unavailable, every row has `lagna: null`, the Ashtakavarga says why, the grahas stay', async () => {
    const withPlace = await ok(source(ALL_ON));
    const r = await ok(source(ALL_ON), { subject: NO_PLACE_SUBJECT });
    const gone = { status: 'unavailable', reason: 'location_required' };
    expect(r.payload.vargas).toMatchObject({ status: 'ok', lagna: gone });
    if (r.payload.vargas?.status !== 'ok' || withPlace.payload.vargas?.status !== 'ok')
      throw new Error('vargas');
    expect(r.payload.vargas.rows.every((x) => x.lagna === null)).toBe(true);
    expect(r.payload.vargas.rows).toHaveLength(16);
    // the nine grahas' cells read no place: identical with and without
    expect(r.payload.vargas.rows.map((x) => x.grahas)).toEqual(
      withPlace.payload.vargas.rows.map((x) => x.grahas),
    );
    expect(r.payload.ashtakavarga).toEqual(gone);
    expect(r.text).toContain('Not shown: the birth place (latitude and longitude) is not known');
    expect(r.text).not.toMatch(/\| Rashi \| Sun[^\n]*Ascendant/); // no points table
    expect(JSON.stringify(r.payload)).not.toContain('"bav"');
  });

  it('no place: the Moon and Venus references, the arc and the Saturn rule are searched; the Ascendant reference is not searched', async () => {
    const r = await ok(source({ ...ALL_ON, rule_set: 'wide' }), { subject: NO_PLACE_SUBJECT });
    const rh = r.payload.rule_held;
    if (rh?.status !== 'ok') throw new Error('rule_held');
    expect(rh.searched).toEqual(['mars-wide', 'seven-in-arc', 'saturn-moon-5']);
    expect(rh.not_searched).toEqual([
      { rule: 'mars-wide', reference: 'lagna', reason: 'location_required' },
    ]);
    // the probe's Mars is in house 4 from the Moon (computed, not a published value): that line is there, the Ascendant's is not
    expect(rh.held).toContainEqual(
      expect.objectContaining({ rule: 'mars-wide', reference: 'moon', house: 4 }),
    );
    expect(rh.held.some((h) => 'reference' in h && h.reference === 'lagna')).toBe(false);
  });

  it('a withheld place is `place_withheld` for the same parts, and nothing is computed from the place', async () => {
    const open = await ok(source({ ...ALL_ON, rule_set: 'wide' }));
    const shut = await ok(source({ ...ALL_ON, rule_set: 'wide' }), { withholdPlace: true });
    const gone = { status: 'unavailable', reason: 'place_withheld' };
    expect(shut.payload.lagna).toEqual(gone);
    expect(shut.payload.vargas).toMatchObject({ status: 'ok', lagna: gone });
    if (shut.payload.vargas?.status !== 'ok' || open.payload.vargas?.status !== 'ok')
      throw new Error('vargas');
    expect(shut.payload.vargas.rows.every((x) => x.lagna === null)).toBe(true);
    expect(open.payload.vargas.rows.every((x) => typeof x.lagna === 'string')).toBe(true);
    expect(shut.payload.vargas.rows.map((x) => x.grahas)).toEqual(
      open.payload.vargas.rows.map((x) => x.grahas),
    );
    expect(shut.payload.ashtakavarga).toEqual(gone);
    const rh = shut.payload.rule_held;
    if (rh?.status !== 'ok') throw new Error('rule_held');
    expect(rh.not_searched).toEqual([
      { rule: 'mars-wide', reference: 'lagna', reason: 'place_withheld' },
    ]);
    expect(rh.held.some((h) => 'reference' in h && h.reference === 'lagna')).toBe(false);
    expect(rh.held.some((h) => 'reference' in h && h.reference === 'moon')).toBe(true);
    expect(shut.payload.library['astronomy-engine'], 'no sun time was computed').toBeUndefined();
    expect(shut.text).toContain('the birth place is not part of this export');
    expect(shut.text).not.toContain('| Mesha | Ashvini');
    // the rest of the chart is the open chart without its place parts, and the open one still has them
    expect(open.payload.ashtakavarga?.status).toBe('ok');
    expect(open.text).toContain('Ascendant');
  });
});

describe('ephemeris_not_loaded: a body that cannot be placed at the as-of instant leaves the Saturn rule not searched, and nothing else', () => {
  it('the Saturn rule is `not_searched` with `ephemeris_not_loaded`; the chart, the other rules and the other blocks are unchanged', async () => {
    const cutoff = julianDay(Date.parse('2000-01-01T00:00:00Z')); // the birth is 1990, the as-of instant 2026
    const limited = Object.create(f.swiss, {
      body: {
        value: (q: Parameters<typeof f.swiss.body>[0]) =>
          q.jd > cutoff ? { ok: false, reason: 'needs_data_files' } : f.swiss.body(q),
      },
    });
    const src = source({ ...ALL_ON, rule_set: 'wide' });
    const normal = await ok(src);
    setEphemerisBackend(limited);
    const r = await ok(src);
    const rh = r.payload.rule_held;
    if (rh?.status !== 'ok') throw new Error('rule_held');
    expect(rh.not_searched).toContainEqual({
      rule: 'saturn-moon-5',
      reference: 'moon',
      reason: 'ephemeris_not_loaded',
    });
    expect(rh.held.some((h) => h.rule === 'saturn-moon-5')).toBe(false);
    expect(r.text).toContain('Not shown: the position at the as-of instant could not be computed');
    // the Mars and arc rules read the birth sky and are unaffected
    const base = normal.payload.rule_held;
    if (base?.status !== 'ok') throw new Error('rule_held');
    expect(rh.held.filter((h) => h.rule !== 'saturn-moon-5')).toEqual(
      base.held.filter((h) => h.rule !== 'saturn-moon-5'),
    );
    expect(r.payload.vargas).toEqual(normal.payload.vargas);
    expect(r.payload.ashtakavarga).toEqual(normal.payload.ashtakavarga);
    expect(r.payload.grahas).toEqual(normal.payload.grahas);
  });
});

describe('EPHEMERIS_UNAVAILABLE: the astronomy-engine fallback has no sidereal zodiac and no nodes, with the blocks on too', () => {
  it('the whole chart is refused, with no payload and no block', async () => {
    setEphemerisBackend(null);
    const r = await run(source(ALL_ON));
    expect(r.payload).toBeUndefined();
    expect(r.state).toMatchObject({
      status: 'not_computable',
      code: 'EPHEMERIS_UNAVAILABLE',
      reason: 'ephemeris_unavailable',
    });
    expect(JSON.stringify(r.state)).not.toMatch(/vargas|ashtakavarga|rule_held/);
  });

  it('the route says the same and the Swiss backend, restored, computes the blocks again', async () => {
    setEphemerisBackend(null);
    const e = await f.c.ok<EntityView>(
      f.c.post('/api/entities', {
        type: 'person',
        name: 'Fallback Fay',
        birth: {
          calendar: 'solar',
          datetime: PROBE,
          tz: 'Asia/Kolkata',
          time_known: 'exact',
          location: AYODHYA,
        },
      }),
      201,
    );
    await f.c.ok(f.c.patch('/api/settings/charts', { vedic: ALL_ON }));
    try {
      const res = await f.c.ok<{
        charts: { provider_id: string; status: string; code?: string; reason?: string }[];
      }>(f.c.get(`/api/entities/${e.id}/charts?as_of=${AS_OF}`));
      expect(res.charts.find((x) => x.provider_id === 'vedic')).toMatchObject({
        status: 'not_computable',
        code: 'EPHEMERIS_UNAVAILABLE',
        reason: 'ephemeris_unavailable',
      });
      setEphemerisBackend(f.swiss);
      const back = await ok(source(ALL_ON));
      expect(back.payload.vargas?.status).toBe('ok');
    } finally {
      await f.c.ok(
        f.c.patch('/api/settings/charts', {
          vedic: { vargas: null, ashtakavarga: null, rule_held: null },
        }),
      );
    }
  });
});

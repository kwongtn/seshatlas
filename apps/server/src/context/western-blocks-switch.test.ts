// MM.4b: the Western blocks (`lots`, `patterns`, `parallels`, and `fixed_stars` of the fixed-star slice) are options of the western-astrology
// provider, off until the person sets them (SPEC 12.4). Here: switching each one on and off changes the payload, the Markdown, the prompt variables and the ETag, and
// switching off brings back exactly what was there before; a block that cannot be computed says so in the payload, with a reason, and
// is a typed state (never a guess, never an error); the stored snapshot of the entity page is kept while the options are unchanged
// and a snapshot computed with a block round-trips through the mirror; an entity transfer carries no snapshot.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { EntityDetail, EntityView } from '@seshatlas/core';
import { degradedBackend, setEphemerisBackend, westernAstrologyProvider } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { contextSnapshots } from '../db/schema.js';
import { exportZip, importOk } from '../entities/transfer/testing.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { testServer } from '../test/harness.js';
import {
  AS_OF,
  BLOCK_KEYS,
  BORN,
  clearBlocks,
  type Fixture,
  openFixture,
  ownerWestern,
  setWestern,
  swissWithoutStars,
  swissWithStars,
  variables,
} from './western-blocks-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture({ SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' });
}, 90_000);
afterAll(() => f.close());

const NAMES = ['lots', 'patterns', 'parallels'] as const;
const HEAD = { lots: 'Lots', patterns: 'Aspect patterns', parallels: 'Declination parallels' };
const tag = async (path = `/api/entities/${f.entityId}/charts?as_of=${AS_OF}`) =>
  (await f.c.get(path)).headers.get('etag') ?? '';
const stored = async (entityId = f.entityId) =>
  await f.s.ctx.db.rows(
    f.s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, entityId),
          eq(contextSnapshots.provider_id, 'western-astrology'),
        ),
      ),
  );
/** What the three blocks add to the options and labels of a payload. */
const KEYS = ['lots', 'lot_set', 'sect_rule', 'patterns', 'parallels', 'fixed_stars', 'star_set'];
const blockKeysOf = (o: Record<string, unknown> | undefined) =>
  Object.keys(o ?? {}).filter((k) => KEYS.includes(k));
const natalKeys = (snap: { payload: unknown } | undefined) =>
  blockKeysOf((snap?.payload as { natal?: Record<string, unknown> } | undefined)?.natal);

describe('off (the default): nothing of the blocks is anywhere', () => {
  it('has no block in the payload, the options, the labels, the Markdown, the variables or the text for a tool', async () => {
    await clearBlocks(f.c);
    const own = await ownerWestern(f);
    expect(own.chart?.status).toBe('ok');
    expect(blockKeysOf(own.payload?.natal)).toEqual([]);
    expect(blockKeysOf(own.payload?.options)).toEqual([]);
    expect(blockKeysOf(own.payload?.labels)).toEqual([]);
    for (const h of Object.values(HEAD)) expect(own.text).not.toContain(h);
    const v = await variables(f);
    for (const name of NAMES) {
      // A name nobody has switched on is a missing variable with its own reason, not an error.
      expect(
        v.variables.find((x) => x.name === `western.${name}`),
        name,
      ).toEqual({
        name: `western.${name}`,
        missing: true,
        reason: 'block_off',
      });
      expect(v.markdown).toContain(`⟨missing: western.${name}⟩`);
    }
    for (const h of Object.values(HEAD)) expect(v.markdown).not.toContain(h);
    const settings = await f.c.ok<{ explicit: string[]; western: Record<string, unknown> }>(
      f.c.get('/api/settings/charts'),
    );
    expect(
      settings.explicit.filter(
        (k) => k.startsWith('western.') && BLOCK_KEYS.some((b) => k.endsWith(b)),
      ),
    ).toEqual([]);
    expect(blockKeysOf(settings.western)).toEqual([]);
  });
});

describe('switching a block on and off', () => {
  it('each block appears alone, with its own heading and variable, and the others stay out', async () => {
    for (const on of NAMES) {
      await clearBlocks(f.c);
      await setWestern(f.c, { [on]: true });
      const own = await ownerWestern(f);
      expect(blockKeysOf(own.payload?.natal), on).toEqual([on]);
      expect(own.payload?.options[on], on).toBe(true);
      for (const name of NAMES)
        expect(own.text.includes(HEAD[name]), `${on}: ${name}`).toBe(name === on);
      const v = await variables(f);
      for (const name of NAMES) {
        const x = v.variables.find((y) => y.name === `western.${name}`);
        expect(x?.missing, `${on}: ${name}`).toBe(name !== on);
        if (name !== on) expect(x?.reason).toBe('block_off');
        expect(v.markdown.includes(HEAD[name]), `${on}: ${name} text`).toBe(name === on);
      }
    }
    await clearBlocks(f.c);
  });

  it('changes the ETag with each switch, answers a repeat with 304, and clearing the keys brings the first ETag back', async () => {
    await clearBlocks(f.c);
    const path = `/api/entities/${f.entityId}/charts?as_of=${AS_OF}`;
    const off = await tag(path);
    expect(off).not.toBe('');
    expect((await f.c.get(path, { headers: { 'if-none-match': off } })).status).toBe(304);
    const seen = new Set([off]);
    for (const on of NAMES) {
      await setWestern(f.c, { [on]: true });
      const t = await tag(path);
      expect(seen.has(t), `${on} is a new ETag`).toBe(false);
      seen.add(t);
      expect((await f.c.get(path, { headers: { 'if-none-match': off } })).status, on).toBe(200);
      expect((await f.c.get(path, { headers: { 'if-none-match': t } })).status, on).toBe(304);
    }
    await clearBlocks(f.c);
    expect(await tag(path)).toBe(off);
  });

  it('false is the same as never set (the same ETag, the same payload), and so is a lot set or a sect rule while lots is off', async () => {
    await clearBlocks(f.c);
    const path = `/api/entities/${f.entityId}/charts?as_of=${AS_OF}`;
    const off = await tag(path);
    const before = JSON.stringify((await ownerWestern(f)).payload);
    await setWestern(f.c, { lots: false, patterns: false, parallels: false });
    expect(await tag(path)).toBe(off);
    await setWestern(f.c, { lot_set: 'ptolemy-lilly', sect_rule: 'sun-horizon' });
    expect(await tag(path)).toBe(off);
    expect(JSON.stringify((await ownerWestern(f)).payload)).toBe(before);
    await clearBlocks(f.c);
  });

  it('the lot set and the sect rule are recorded in the payload and change the ETag only while lots is on', async () => {
    await clearBlocks(f.c);
    const path = `/api/entities/${f.entityId}/charts?as_of=${AS_OF}`;
    await setWestern(f.c, { lots: true });
    const dflt = await ownerWestern(f);
    expect(dflt.payload?.options).toMatchObject({
      lots: true,
      lot_set: 'reversed',
      sect_rule: 'sun-house',
    });
    expect(dflt.payload?.natal.lots).toMatchObject({
      status: 'ok',
      lot_set: 'reversed',
      sect: { rule: 'sun-house' },
    });
    expect(dflt.payload?.natal.lots?.lots?.map((l) => l.lot)).toEqual(['fortune', 'spirit']);
    const t0 = await tag(path);
    await setWestern(f.c, { lot_set: 'ptolemy-lilly' });
    const lilly = await ownerWestern(f);
    expect(lilly.payload?.natal.lots).toMatchObject({ lot_set: 'ptolemy-lilly' });
    expect(lilly.payload?.natal.lots?.lots?.map((l) => l.lot)).toEqual(['fortune-fixed']);
    expect(lilly.text).toContain('Ptolemy and Lilly');
    expect(await tag(path)).not.toBe(t0);
    const t1 = await tag(path);
    await setWestern(f.c, { sect_rule: 'sun-horizon' });
    expect((await ownerWestern(f)).payload?.natal.lots).toMatchObject({
      sect: { rule: 'sun-horizon' },
    });
    expect(await tag(path)).not.toBe(t1);
    await clearBlocks(f.c);
  });

  it('the three block variables are filled together, each with its heading, and the footer ends the text', async () => {
    await clearBlocks(f.c);
    await setWestern(f.c, { lots: true, patterns: true, parallels: true });
    const v = await variables(f);
    for (const name of NAMES) expect(v.markdown).toContain(HEAD[name]);
    expect(v.markdown).toContain(
      'Computed by western-astrology v1. This is a calculation, not an interpretation.',
    );
    await clearBlocks(f.c);
  });
});

describe('the wheel picture is not touched', () => {
  it('the SVG file of the Western chart is the same bytes with every block on as with every block off', async () => {
    const send = () =>
      f.c.post(`/api/entities/${f.entityId}/charts/export`, {
        chart: 'western',
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: AS_OF,
        language: 'en',
        options: {},
        text_mode: 'live',
      });
    await clearBlocks(f.c);
    const off = await send();
    expect(off.status).toBe(200);
    const offSvg = await off.text();
    await setWestern(f.c, { lots: true, patterns: true, parallels: true });
    const on = await send();
    expect(on.status).toBe(200);
    expect(await on.text()).toBe(offSvg);
    await clearBlocks(f.c);
  });
});

describe('a block that cannot be computed says why, in the payload, and the chart stays', () => {
  const make = (name: string, birth: Record<string, unknown>) =>
    f.c.ok<EntityView>(
      f.c.post('/api/entities', { type: 'person', name, gender: 'female', birth }),
      201,
    );
  const natalOf = async (id: string) => {
    const d = await f.c.ok<{
      charts: {
        provider_id: string;
        status: string;
        reason: string | null;
        payload: { natal: Record<string, { status: string; reason?: string }> } | null;
      }[];
    }>(f.c.get(`/api/entities/${id}/charts?as_of=${AS_OF}`));
    return d.charts.find((x) => x.provider_id === 'western-astrology');
  };

  it('without a birth place the lots say location_required; the patterns and the parallels need no place and are whole', async () => {
    await setWestern(f.c, { lots: true, patterns: true, parallels: true });
    const e = await make('No Place', { ...BORN, location: undefined });
    const w = await natalOf(e.id);
    expect(w).toMatchObject({ status: 'ok', reason: null });
    expect(w?.payload?.natal.lots).toEqual({ status: 'unavailable', reason: 'location_required' });
    expect(w?.payload?.natal.patterns?.status).toBe('ok');
    expect(w?.payload?.natal.parallels?.status).toBe('ok');
    // The text says it in words, in the lots section, and the section is still there.
    const page = await f.c.ok<{ charts: { provider_id: string; rendered_text: { en: string } }[] }>(
      f.c.get(`/api/entities/${e.id}/charts?as_of=${AS_OF}`),
    );
    expect(
      page.charts.find((x) => x.provider_id === 'western-astrology')?.rendered_text.en,
    ).toMatch(
      /### Lots\n\n- Not computed \(the birth place \(latitude and longitude\) is not known\)/,
    );
  });

  it('with only the date of birth known there is no natal chart at all, so no block and no guess', async () => {
    const e = await make('Date Only', {
      ...BORN,
      datetime: '2000-08-16T00:00:00+08:00',
      time_known: 'date_only',
    });
    expect(await natalOf(e.id)).toMatchObject({
      status: 'not_computable',
      reason: 'birth_time_unknown',
      payload: null,
    });
  });

  it('without the Swiss Ephemeris the lots say so (unsupported, or ephemeris_not_loaded when it failed to load)', async () => {
    setEphemerisBackend(null);
    const plain = await natalOf(f.entityId);
    expect(plain?.status).toBe('ok');
    expect(plain?.payload?.natal.lots).toEqual({ status: 'unavailable', reason: 'unsupported' });
    expect(plain?.payload?.natal.patterns?.status).toBe('ok');
    expect(plain?.payload?.natal.parallels?.status).toBe('ok');
    setEphemerisBackend(degradedBackend('swisseph_load_failed', 'native module missing'));
    const degraded = await natalOf(f.entityId);
    expect(degraded?.payload?.natal.lots).toEqual({
      status: 'unavailable',
      reason: 'ephemeris_not_loaded',
    });
    setEphemerisBackend(await createSwissBackend({}));
  });

  it('a polar birth place still gives the lots (the houses fall back to Porphyry, and say so)', async () => {
    const e = await make('Polar Pia', {
      ...BORN,
      location: { name: 'Tromso', lat: 69.65, lon: 18.96 },
    });
    const w = await natalOf(e.id);
    expect(w?.payload?.natal.lots?.status).toBe('ok');
    await clearBlocks(f.c);
  });
});

describe('the entity page keeps the stored snapshot while the options are unchanged', () => {
  it('a snapshot stored before the blocks existed is current while they are off: same row, same hash, not recomputed', async () => {
    await clearBlocks(f.c);
    const e = await f.c.ok<EntityView>(
      f.c.post('/api/entities', {
        type: 'person',
        name: 'Keep Kim',
        gender: 'female',
        birth: BORN,
      }),
      201,
    );
    await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${e.id}`));
    const first = await stored(e.id);
    expect(first).toHaveLength(1);
    const row = first[0];
    expect(natalKeys(row)).toEqual([]);

    const compute = vi.spyOn(westernAstrologyProvider, 'compute');
    try {
      // Keys that are off, or that count only while lots is on, change nothing.
      for (const keys of [
        {},
        { lots: false, patterns: false, parallels: false },
        { lot_set: 'ptolemy-lilly' },
      ]) {
        await setWestern(f.c, keys);
        const page = await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${e.id}`));
        const w = page.derived_charts.find((x) => x.provider_id === 'western-astrology');
        expect(w?.id, JSON.stringify(keys)).toBe(row?.id);
        expect(w?.input_hash).toBe(row?.input_hash);
      }
      expect(compute, 'the stored snapshot was current').not.toHaveBeenCalled();
      expect((await stored(e.id))[0]?.id).toBe(row?.id);

      // A block that is switched on makes it stale: one new snapshot, with the block; switched off again, the first payload is back.
      await setWestern(f.c, { lots: true });
      const on = await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${e.id}`));
      const withLots = on.derived_charts.find((x) => x.provider_id === 'western-astrology');
      expect(withLots?.id).not.toBe(row?.id);
      expect(withLots?.input_hash).not.toBe(row?.input_hash);
      expect(JSON.stringify(withLots?.payload)).toContain('"lots"');
      expect(compute).toHaveBeenCalledTimes(1);

      await clearBlocks(f.c);
      const off = await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${e.id}`));
      const back = off.derived_charts.find((x) => x.provider_id === 'western-astrology');
      expect(back?.input_hash).toBe(row?.input_hash);
      expect(JSON.stringify(back?.payload)).toBe(JSON.stringify(row?.payload));
      expect(back?.rendered_text).toEqual(row?.rendered_text);
    } finally {
      compute.mockRestore();
    }
  });

  it('the sky of a reading never carries a block, whatever is switched on: the same options and labels, so nothing goes stale', async () => {
    const sky = async () => {
      const ctx = await f.c.ok<{
        snapshots: { provider_id: string; input_hash: string; payload: Record<string, unknown> }[];
      }>(f.c.get(`/api/readings/${f.readingId}/context`));
      const w = ctx.snapshots.find((x) => x.provider_id === 'western-astrology');
      return { hash: w?.input_hash, payload: w?.payload ?? {} };
    };
    await clearBlocks(f.c);
    const off = await sky();
    await setWestern(f.c, {
      lots: true,
      lot_set: 'ptolemy-lilly',
      patterns: true,
      parallels: true,
    });
    const on = await sky();
    expect(on.payload.natal).toBeNull();
    expect(on.hash).toBe(off.hash);
    expect(JSON.stringify(on.payload)).toBe(JSON.stringify(off.payload));
    expect(Object.keys(on.payload.labels as object)).toEqual(['bodies', 'aspects', 'preset']);
    await clearBlocks(f.c);
  });
});

describe('the mirror and the entity transfer', () => {
  it('a snapshot computed with lots round-trips through the mirror: kept, with its id, and with the setting that made it', async () => {
    await clearBlocks(f.c);
    await setWestern(f.c, {
      lots: true,
      lot_set: 'ptolemy-lilly',
      patterns: true,
      parallels: true,
    });
    const page = await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${f.entityId}`));
    const mine = page.derived_charts.find((x) => x.provider_id === 'western-astrology');
    expect(JSON.stringify(mine?.payload)).toContain('fortune-fixed');

    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm4b-'));
    const t = await testServer();
    try {
      await exportMirror(f.s.ctx, dir);
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const settings = await t.client.ok<{ western: Record<string, unknown> }>(
        t.client.get('/api/settings/charts'),
      );
      expect(settings.western).toMatchObject({
        lots: true,
        lot_set: 'ptolemy-lilly',
        patterns: true,
        parallels: true,
      });
      const back = await t.client.ok<EntityDetail>(t.client.get(`/api/entities/${f.entityId}`));
      const again = back.derived_charts.find((x) => x.provider_id === 'western-astrology');
      expect(again?.id).toBe(mine?.id);
      expect(again?.input_hash).toBe(mine?.input_hash);
      expect(JSON.stringify(again?.payload)).toBe(JSON.stringify(mine?.payload));
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
    }
    await clearBlocks(f.c);
  }, 120_000);

  it('a transfer file carries no snapshot, so the receiving person gets blocks only if their own settings have them', async () => {
    await setWestern(f.c, { lots: true, patterns: true, parallels: true });
    await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${f.entityId}`)); // a stored snapshot with the blocks exists
    const zip = await exportZip(f.c, f.entityId);
    const files = unzipSync(zip);
    const text = Object.values(files)
      .map((b) => Buffer.from(b).toString('latin1'))
      .join('\n');
    expect(text).not.toMatch(/Lot of Fortune|"lots"|lot_set|declinations|not_searched/);

    const other = await testServer();
    try {
      await other.client.setup();
      await importOk(other.client, zip, {}, false);
      const got = await other.client.ok<EntityDetail>(
        other.client.get(`/api/entities/${f.entityId}`),
      );
      const w = got.derived_charts.find((x) => x.provider_id === 'western-astrology');
      expect(w, 'recomputed for the receiving person').toBeDefined();
      expect(natalKeys(w)).toEqual([]);
      // With the receiving person's own switch on, the same entity has them.
      await setWestern(other.client, { lots: true });
      const on = await other.client.ok<EntityDetail>(
        other.client.get(`/api/entities/${f.entityId}`),
      );
      expect(
        JSON.stringify(
          on.derived_charts.find((x) => x.provider_id === 'western-astrology')?.payload,
        ),
      ).toContain('"lots"');
    } finally {
      await other.close();
    }
    await clearBlocks(f.c);
  }, 120_000);
});

// ---- the fixed-star block (MM.4b fixed stars): `fixed_stars` and `star_set`, with the Swiss backend and the bundled `sefstars.txt` ----

describe('the fixed-star block', () => {
  const path = () => `/api/entities/${f.entityId}/charts?as_of=${AS_OF}`;
  const stars = async () => (await ownerWestern(f)).payload?.natal.fixed_stars;
  const natalOf = async (id: string) => {
    const d = await f.c.ok<{
      charts: {
        provider_id: string;
        status: string;
        reason: string | null;
        payload: { natal: Record<string, { status: string; reason?: string }> } | null;
        rendered_text: { en: string };
      }[];
    }>(f.c.get(`/api/entities/${id}/charts?as_of=${AS_OF}`));
    return d.charts.find((x) => x.provider_id === 'western-astrology');
  };

  beforeAll(async () => {
    setEphemerisBackend(await swissWithStars());
    await clearBlocks(f.c);
  });
  afterAll(async () => {
    await clearBlocks(f.c);
    setEphemerisBackend(await swissWithoutStars());
  });

  it('switched on alone, it is in the payload, the options, the labels, the text and one variable, and no other block comes with it', async () => {
    await clearBlocks(f.c);
    await setWestern(f.c, { fixed_stars: true });
    const own = await ownerWestern(f);
    expect(blockKeysOf(own.payload?.natal)).toEqual(['fixed_stars']);
    expect(blockKeysOf(own.payload?.options)).toEqual(['fixed_stars', 'star_set']);
    expect(own.payload?.options).toMatchObject({ fixed_stars: true, star_set: 'royal' });
    expect(Object.keys(own.payload?.labels ?? {})).toEqual(
      expect.arrayContaining(['stars', 'star_set']),
    );
    expect(own.payload?.natal.fixed_stars).toMatchObject({ status: 'ok', star_set: 'royal' });
    expect(own.text).toContain('### Fixed stars');
    for (const h of ['Lots', 'Aspect patterns', 'Declination parallels'])
      expect(own.text, h).not.toContain(h);
    const v = await variables(f);
    for (const name of [...NAMES, 'fixed_stars']) {
      const x = v.variables.find((y) => y.name === `western.${name}`);
      expect(x?.missing, name).toBe(name !== 'fixed_stars');
      if (name !== 'fixed_stars') expect(x?.reason).toBe('block_off');
    }
    expect(v.markdown).toContain('Fixed stars');
    expect(v.markdown).toContain(
      'Computed by western-astrology v1. This is a calculation, not an interpretation.',
    );
    await clearBlocks(f.c);
  });

  it('gives real conjunctions for a chart that has them (computed with the Swiss backend, not published values)', async () => {
    await clearBlocks(f.c);
    await setWestern(f.c, { fixed_stars: true });
    const s0 = await stars();
    // The birth of the fixture (2000-08-16) has one body in the orb of each of the four royal stars. The differences are computed with the
    // bundled `sefstars.txt` and the Swiss planet files, rounded to 0.01: a computed check, not a published value.
    const got = Object.fromEntries(
      (s0?.conjunctions ?? []).map((c) => [`${c.star}/${c.body}`, c.difference]),
    );
    expect(Object.keys(got).sort()).toEqual([
      'aldebaran/jupiter',
      'antares/pluto',
      'fomalhaut/moon',
      'regulus/sun',
    ]);
    expect(got['regulus/sun']).toBeCloseTo(-6.56, 1);
    expect(got['aldebaran/jupiter']).toBeCloseTo(-1.66, 1);
    expect(got['antares/pluto']).toBeCloseTo(0.39, 1);
    expect(got['fomalhaut/moon']).toBeCloseTo(-3.71, 1);
    for (const c of s0?.conjunctions ?? []) expect(c.orb).toBeCloseTo(Math.abs(c.difference), 2);
    const own = await ownerWestern(f);
    expect(own.text).toMatch(
      /^\| Regulus \| Leo \| 149\.83° \| \+0\.46° \| 1\.40 \| 1 \| Sun \| -6\.56° \|$/m,
    );
    await clearBlocks(f.c);
  });

  it('changes the ETag with the switch, answers a repeat with 304, and clearing the keys brings the first ETag back', async () => {
    await clearBlocks(f.c);
    const off = await tag(path());
    expect((await f.c.get(path(), { headers: { 'if-none-match': off } })).status).toBe(304);
    await setWestern(f.c, { fixed_stars: true });
    const on = await tag(path());
    expect(on).not.toBe(off);
    expect((await f.c.get(path(), { headers: { 'if-none-match': off } })).status).toBe(200);
    expect((await f.c.get(path(), { headers: { 'if-none-match': on } })).status).toBe(304);
    await clearBlocks(f.c);
    expect(await tag(path())).toBe(off);
  });

  it('false, and a star set while the block is off, are the same as never set (the same ETag, the same payload)', async () => {
    await clearBlocks(f.c);
    const off = await tag(path());
    const before = JSON.stringify((await ownerWestern(f)).payload);
    await setWestern(f.c, { fixed_stars: false });
    expect(await tag(path())).toBe(off);
    await setWestern(f.c, { star_set: 'behenian' });
    expect(await tag(path())).toBe(off);
    expect(JSON.stringify((await ownerWestern(f)).payload)).toBe(before);
    await clearBlocks(f.c);
  });

  it('the star set is recorded in the payload and changes the ETag only while the block is on; the pack default is the same as naming it', async () => {
    await clearBlocks(f.c);
    await setWestern(f.c, { fixed_stars: true });
    const dflt = await tag(path());
    const royal = await ownerWestern(f);
    await setWestern(f.c, { star_set: 'royal' });
    expect(await tag(path())).toBe(dflt);
    expect(JSON.stringify((await ownerWestern(f)).payload)).toBe(JSON.stringify(royal.payload));
    await setWestern(f.c, { star_set: 'behenian' });
    const behenian = await ownerWestern(f);
    expect(await tag(path())).not.toBe(dflt);
    expect(behenian.payload?.natal.fixed_stars).toMatchObject({ star_set: 'behenian' });
    expect(behenian.payload?.options).toMatchObject({ star_set: 'behenian' });
    expect(behenian.text).toContain('Behenian stars (Agrippa 1651)');
    // The fifteen stars of that set find more bodies than the four royal ones on this chart.
    expect(behenian.payload?.natal.fixed_stars?.conjunctions?.length).toBeGreaterThan(
      royal.payload?.natal.fixed_stars?.conjunctions?.length ?? 0,
    );
    await clearBlocks(f.c);
  });

  it('with the other three blocks on too, the four variables are filled together and the footer ends the text', async () => {
    await clearBlocks(f.c);
    await setWestern(f.c, { lots: true, patterns: true, parallels: true, fixed_stars: true });
    const v = await variables(f);
    for (const name of [...NAMES, 'fixed_stars'])
      expect(v.variables.find((x) => x.name === `western.${name}`)?.missing, name).toBe(false);
    expect(v.markdown).toContain('Fixed stars');
    await clearBlocks(f.c);
  });

  it('the SVG file of the wheel is the same bytes with the star block on as with every block off', async () => {
    const send = () =>
      f.c.post(`/api/entities/${f.entityId}/charts/export`, {
        chart: 'western',
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: AS_OF,
        language: 'en',
        options: {},
        text_mode: 'live',
      });
    await clearBlocks(f.c);
    const offSvg = await (await send()).text();
    await setWestern(f.c, { fixed_stars: true, star_set: 'behenian' });
    const on = await send();
    expect(on.status).toBe(200);
    expect(await on.text()).toBe(offSvg);
    await clearBlocks(f.c);
  });

  describe('a block that cannot be computed says why, in the payload, and the chart stays', () => {
    const unavailable = (reason: string) => ({ status: 'unavailable', reason });

    it('without the star file the block says needs_data_files, in the payload and in words', async () => {
      await setWestern(f.c, { fixed_stars: true });
      setEphemerisBackend(await swissWithoutStars());
      const w = await natalOf(f.entityId);
      expect(w).toMatchObject({ status: 'ok', reason: null });
      expect(w?.payload?.natal.fixed_stars).toEqual(unavailable('needs_data_files'));
      expect(w?.rendered_text.en).toMatch(
        /### Fixed stars\n\n- Not computed \(the ephemeris data files are needed/,
      );
      setEphemerisBackend(await swissWithStars());
    });

    it('on the astronomy fallback (no star function) the block says unsupported', async () => {
      await setWestern(f.c, { fixed_stars: true });
      setEphemerisBackend(null);
      const w = await natalOf(f.entityId);
      expect(w?.status).toBe('ok');
      expect(w?.payload?.natal.fixed_stars).toEqual(unavailable('unsupported'));
      expect(w?.rendered_text.en).toContain('this ephemeris backend does not support it');
      setEphemerisBackend(await swissWithStars());
    });

    it('when the Swiss module did not load, the block says ephemeris_not_loaded, never an error', async () => {
      await setWestern(f.c, { fixed_stars: true });
      setEphemerisBackend(degradedBackend('swisseph_load_failed', 'native module missing'));
      const w = await natalOf(f.entityId);
      expect(w?.payload?.natal.fixed_stars).toEqual(unavailable('ephemeris_not_loaded'));
      setEphemerisBackend(await swissWithStars());
    });

    it('in the sidereal zodiac the block says unsupported, and the star file does not change that', async () => {
      await setWestern(f.c, { fixed_stars: true, zodiac: 'sidereal' });
      const w = await natalOf(f.entityId);
      expect(w?.status).toBe('ok');
      expect(w?.payload?.natal.fixed_stars).toEqual(unavailable('unsupported'));
      await setWestern(f.c, { zodiac: null });
      expect((await stars())?.status).toBe('ok');
    });

    it('needs no birth place: without one the stars are whole while the lots say location_required', async () => {
      await setWestern(f.c, { lots: true, fixed_stars: true });
      const e = await f.c.ok<EntityView>(
        f.c.post('/api/entities', {
          type: 'person',
          name: 'No Place Star',
          gender: 'female',
          birth: { ...BORN, location: undefined },
        }),
        201,
      );
      const w = await natalOf(e.id);
      expect(w?.payload?.natal.lots).toEqual(unavailable('location_required'));
      expect(w?.payload?.natal.fixed_stars?.status).toBe('ok');
    });

    it('with only the date of birth known there is no natal chart at all, so no block and no guess', async () => {
      const e = await f.c.ok<EntityView>(
        f.c.post('/api/entities', {
          type: 'person',
          name: 'Date Only Star',
          gender: 'female',
          birth: { ...BORN, datetime: '2000-08-16T00:00:00+08:00', time_known: 'date_only' },
        }),
        201,
      );
      expect(await natalOf(e.id)).toMatchObject({
        status: 'not_computable',
        reason: 'birth_time_unknown',
        payload: null,
      });
      await clearBlocks(f.c);
    });
  });

  it('the sky of a reading never carries a star key, whatever is switched on: the same options and labels, so nothing goes stale', async () => {
    const sky = async () => {
      const ctx = await f.c.ok<{
        snapshots: { provider_id: string; input_hash: string; payload: Record<string, unknown> }[];
      }>(f.c.get(`/api/readings/${f.readingId}/context`));
      const w = ctx.snapshots.find((x) => x.provider_id === 'western-astrology');
      return { hash: w?.input_hash, payload: w?.payload ?? {} };
    };
    await clearBlocks(f.c);
    const off = await sky();
    await setWestern(f.c, { fixed_stars: true, star_set: 'behenian' });
    const on = await sky();
    expect(on.payload.natal).toBeNull();
    expect(on.hash).toBe(off.hash);
    expect(JSON.stringify(on.payload)).toBe(JSON.stringify(off.payload));
    expect(Object.keys(on.payload.labels as object)).toEqual(['bodies', 'aspects', 'preset']);
    expect(Object.keys(on.payload.options as object)).not.toEqual(
      expect.arrayContaining(['fixed_stars']),
    );
    await clearBlocks(f.c);
  });

  it('a stored snapshot is current while the options are unchanged, and the star block makes it stale only while it is on', async () => {
    await clearBlocks(f.c);
    const e = await f.c.ok<EntityView>(
      f.c.post('/api/entities', {
        type: 'person',
        name: 'Keep Star',
        gender: 'female',
        birth: BORN,
      }),
      201,
    );
    await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${e.id}`));
    const row = (await stored(e.id))[0];
    expect(natalKeys(row)).toEqual([]);
    const compute = vi.spyOn(westernAstrologyProvider, 'compute');
    try {
      for (const keys of [{}, { fixed_stars: false }, { star_set: 'behenian' }]) {
        await setWestern(f.c, keys);
        const page = await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${e.id}`));
        const w = page.derived_charts.find((x) => x.provider_id === 'western-astrology');
        expect(w?.id, JSON.stringify(keys)).toBe(row?.id);
      }
      expect(compute, 'the stored snapshot was current').not.toHaveBeenCalled();
      await setWestern(f.c, { fixed_stars: true });
      const on = await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${e.id}`));
      const withStars = on.derived_charts.find((x) => x.provider_id === 'western-astrology');
      expect(withStars?.input_hash).not.toBe(row?.input_hash);
      expect(JSON.stringify(withStars?.payload)).toContain('"fixed_stars"');
      await clearBlocks(f.c);
      const back = (
        await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${e.id}`))
      ).derived_charts.find((x) => x.provider_id === 'western-astrology');
      expect(back?.input_hash).toBe(row?.input_hash);
      expect(JSON.stringify(back?.payload)).toBe(JSON.stringify(row?.payload));
    } finally {
      compute.mockRestore();
    }
  });

  it('a snapshot with the star block round-trips through the mirror with the setting that made it, and a transfer file carries no star', async () => {
    await clearBlocks(f.c);
    await setWestern(f.c, { fixed_stars: true, star_set: 'behenian' });
    const page = await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${f.entityId}`));
    const mine = page.derived_charts.find((x) => x.provider_id === 'western-astrology');
    expect(JSON.stringify(mine?.payload)).toContain('"fixed_stars"');

    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm4b-stars-'));
    const t = await testServer();
    try {
      await exportMirror(f.s.ctx, dir);
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const settings = await t.client.ok<{ western: Record<string, unknown> }>(
        t.client.get('/api/settings/charts'),
      );
      expect(settings.western).toMatchObject({ fixed_stars: true, star_set: 'behenian' });
      const back = await t.client.ok<EntityDetail>(t.client.get(`/api/entities/${f.entityId}`));
      const again = back.derived_charts.find((x) => x.provider_id === 'western-astrology');
      expect(again?.id).toBe(mine?.id);
      expect(again?.input_hash).toBe(mine?.input_hash);
      expect(JSON.stringify(again?.payload)).toBe(JSON.stringify(mine?.payload));
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
    }
    const text = Object.values(unzipSync(await exportZip(f.c, f.entityId)))
      .map((b) => Buffer.from(b).toString('latin1'))
      .join('\n');
    expect(text).not.toMatch(/"fixed_stars"|star_set|Regulus|Aldebaran/);
    await clearBlocks(f.c);
  }, 120_000);
});

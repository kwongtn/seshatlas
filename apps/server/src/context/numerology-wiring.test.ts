// MM.3c wiring: the entity's `spellings` reach the numerology chart (the Latin one) and the gematria chart (the Hebrew one) wherever a chart
// subject is built, so a spelling is never dropped and never stale. Held against the DATABASE rows, not against a GET (a GET recomputes
// whenever the hash moves and would pass with a stale row), the way the MM.7 wiring test holds `property`: the PATCH of `spellings`
// refreshes the stored snapshots at once; a mirror import keeps a carried snapshot only when it equals the recomputation (a subject without
// `spellings` would drop it, and a text that was changed in the file is not trusted); an entity transfer writes the snapshots of a brought
// entity and of a merge that changes only a spelling. Values are computed, not published values.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { EntityDetail, EntityView, GematriaPayload, NumerologyPayload } from '@seshatlas/core';
import { newId } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextSnapshots, entities } from '../db/schema.js';
import { importOk, transferZip } from '../entities/transfer/testing.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { chartKeys, noonOf } from './charts.js';

let a: TestServer;
let b: TestServer;
let c: TestClient;
const BORN = {
  calendar: 'solar',
  datetime: '1990-07-15T12:00:00+00:00',
  tz: 'UTC',
  time_known: 'exact',
};

beforeAll(async () => {
  [a, b] = [await testServer(), await testServer()];
  c = a.client;
  await c.setup();
  await c.ok(
    c.patch('/api/settings/charts', { numerology: { enabled: true }, gematria: { enabled: true } }),
  );
  // `b` is left empty: a mirror is imported into a new, empty data directory, and it carries the settings (the two switches) with it
}, 60_000);
afterAll(async () => {
  await Promise.all([a, b].map((x) => x?.close()));
});

/** The stored snapshot rows of an entity for one system, straight from the table. */
const stored = async (srv: TestServer, id: string, provider: 'numerology' | 'gematria') =>
  await srv.ctx.db.rows(
    srv.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, id),
          eq(contextSnapshots.provider_id, provider),
        ),
      ),
  );
const num = (row: { payload: unknown } | undefined) => (row?.payload ?? {}) as NumerologyPayload;
const gem = (row: { payload: unknown } | undefined) => (row?.payload ?? {}) as GematriaPayload;
const make = (body: Record<string, unknown>) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name: 'Wired Person', ...body }), 201);
const read = (id: string) => c.ok<EntityDetail>(c.get(`/api/entities/${id}`));
const n = (number: number, compound: number) => ({ number, compound });

describe('a PATCH of `spellings` refreshes the stored charts at once', () => {
  it('replaces the stored snapshot of each system (new numbers, new hash) before any read, leaves the other one as it is, and removes it when the spelling is cleared', async () => {
    const e = await make({
      birth: BORN,
      spellings: { latin: 'Tobias Lindqvist', hebrew: 'שלום' },
    });
    await read(e.id); // the page stores the snapshots
    const [n0, g0] = [await stored(a, e.id, 'numerology'), await stored(a, e.id, 'gematria')];
    expect(n0).toHaveLength(1);
    expect(g0).toHaveLength(1);
    expect(num(n0[0]).expression).toEqual(n(3, 66));
    expect(gem(g0[0]).values.standard).toBe(376);

    // the Latin spelling only: numerology is replaced, gematria is kept (same row, same id)
    await c.ok(
      c.patch(`/api/entities/${e.id}`, { spellings: { latin: 'Tobias Hale', hebrew: 'שלום' } }),
    );
    const [n1, g1] = [await stored(a, e.id, 'numerology'), await stored(a, e.id, 'gematria')]; // no GET in between
    expect(n1).toHaveLength(1);
    expect(num(n1[0]).expression).toEqual(n(11, 38));
    expect(n1[0]?.input_hash).not.toBe(n0[0]?.input_hash);
    expect(g1[0]?.id).toBe(g0[0]?.id);

    // the Hebrew spelling only: gematria is replaced, numerology is kept
    await c.ok(
      c.patch(`/api/entities/${e.id}`, { spellings: { latin: 'Tobias Hale', hebrew: 'חי' } }),
    );
    const [n2, g2] = [await stored(a, e.id, 'numerology'), await stored(a, e.id, 'gematria')];
    expect(gem(g2[0]).values.standard).toBe(18);
    expect(g2[0]?.input_hash).not.toBe(g1[0]?.input_hash);
    expect(n2[0]?.id).toBe(n1[0]?.id);

    // a patch of a field that is not a chart input leaves both stored charts as they are, the name included
    await c.ok(c.patch(`/api/entities/${e.id}`, { summary: 'a note', name: 'Renamed Person' }));
    expect((await stored(a, e.id, 'numerology'))[0]?.id).toBe(n2[0]?.id);
    expect((await stored(a, e.id, 'gematria'))[0]?.id).toBe(g2[0]?.id);

    // cleared: the entity has a birth, so numerology stays a chart whose name parts say why; gematria has nothing to read and is gone
    await c.ok(c.patch(`/api/entities/${e.id}`, { spellings: null }));
    const none = await stored(a, e.id, 'numerology');
    expect(none).toHaveLength(1);
    expect(num(none[0]).expression).toEqual({ status: 'unavailable', reason: 'spelling_required' });
    expect(num(none[0]).life_path).toEqual(n(5, 14));
    expect(
      await stored(a, e.id, 'gematria'),
      'a cleared spelling leaves no stale chart',
    ).toHaveLength(0);
    const page = await read(e.id);
    expect(page.chart_states.find((x) => x.provider_id === 'gematria')).toMatchObject({
      status: 'not_computable',
      code: 'SPELLING_REQUIRED',
      reason: 'spelling_missing',
    });
  });

  it('an entity with no birth: the Latin spelling alone makes the chart, and clearing it removes the row', async () => {
    const e = await make({ spellings: { latin: 'Tobias Hale' } });
    await read(e.id);
    const first = await stored(a, e.id, 'numerology');
    expect(first).toHaveLength(1);
    expect(num(first[0]).life_path).toEqual({ status: 'unavailable', reason: 'birth_required' });
    expect(num(first[0]).expression).toEqual(n(11, 38));
    await c.ok(c.patch(`/api/entities/${e.id}`, { spellings: { latin: 'Tobias Lindqvist' } }));
    expect(num((await stored(a, e.id, 'numerology'))[0]).expression).toEqual(n(3, 66));
    await c.ok(c.patch(`/api/entities/${e.id}`, { spellings: null }));
    expect(await stored(a, e.id, 'numerology')).toHaveLength(0);
  });
});

describe('a mirror round trip keeps the carried charts (the import recomputes them with the spellings)', () => {
  it('imports into a fresh server with the same snapshot ids, payloads and texts, and the same spellings on the entity', async () => {
    const both = await make({
      name: 'Mirror Both',
      birth: BORN,
      spellings: { latin: 'Tobias Lindqvist', hebrew: 'שלום' },
    });
    const hebrewOnly = await make({ name: 'Mirror Hebrew', spellings: { hebrew: 'חסד' } });
    await read(both.id);
    await read(hebrewOnly.id);
    const was = {
      bn: await stored(a, both.id, 'numerology'),
      bg: await stored(a, both.id, 'gematria'),
      hg: await stored(a, hebrewOnly.id, 'gematria'),
    };
    expect(was.bn).toHaveLength(1);
    expect(was.bg).toHaveLength(1);
    expect(was.hg).toHaveLength(1);

    const dir = join(a.dir, 'mirror-fs');
    await mkdir(dir, { recursive: true });
    await exportMirror(a.ctx, dir);
    await importMirror(b.ctx, dir);

    for (const [id, provider, before] of [
      [both.id, 'numerology', was.bn],
      [both.id, 'gematria', was.bg],
      [hebrewOnly.id, 'gematria', was.hg],
    ] as const) {
      const now = await stored(b, id, provider);
      expect(now, `${id} ${provider}`).toHaveLength(1);
      // the same id: the carried snapshot equalled the recomputation, so it was kept and not replaced
      expect(now[0]?.id).toBe(before[0]?.id);
      expect(now[0]?.input_hash).toBe(before[0]?.input_hash);
      expect(now[0]?.payload).toEqual(before[0]?.payload);
      expect(now[0]?.rendered_text).toEqual(before[0]?.rendered_text);
    }
    const spelled = await b.ctx.db.row(
      b.ctx.db.select().from(entities).where(eq(entities.id, both.id)),
    );
    expect(spelled?.spellings).toEqual({ latin: 'Tobias Lindqvist', hebrew: 'שלום' });
    expect(gem((await stored(b, hebrewOnly.id, 'gematria'))[0]).values.standard).toBe(72);
  });

  it('a mirror file whose carried text was changed is not trusted: the recomputed chart replaces it', async () => {
    const e = await make({
      name: 'Tamper Person',
      birth: BORN,
      spellings: { latin: 'Tobias Lindqvist', hebrew: 'שלום' },
    });
    await read(e.id);
    const dir = join(a.dir, 'mirror-fs-tampered');
    await mkdir(dir, { recursive: true });
    await exportMirror(a.ctx, dir);
    const { readdir, readFile, writeFile } = await import('node:fs/promises');
    const files = await readdir(join(dir, 'entities'));
    let changed = 0;
    for (const f of files) {
      const text = await readFile(join(dir, 'entities', f), 'utf8');
      if (!text.includes('Tamper Person')) continue;
      const edited = text
        .replace('| Standard | 376 |', '| Standard | 999 |')
        .replace('| 3 | 66 |', '| 3 | 99 |');
      changed += edited === text ? 0 : 1;
      await writeFile(join(dir, 'entities', f), edited);
    }
    expect(changed, 'the carried text held both rows').toBe(1);
    const t = await testServer();
    try {
      await importMirror(t.ctx, dir);
      const text = JSON.stringify([
        await stored(t, e.id, 'numerology'),
        await stored(t, e.id, 'gematria'),
      ]);
      expect(text).toContain('| Standard | 376 |');
      expect(text).toContain('| 3 | 66 |');
      expect(text).not.toContain('999');
      expect(text).not.toContain('| 3 | 99 |');
    } finally {
      await t.close();
    }
  });
});

describe('an entity transfer writes the charts of a brought entity and of a merge that changes only a spelling', () => {
  const merge = (into: string, prefer: 'mine' | 'theirs') => ({ action: 'merge', into, prefer });

  it('creates the brought entity with its charts computed from the file’s spellings', async () => {
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          type: 'person',
          name: 'Brought Person',
          birth: BORN,
          front: { spellings: { latin: 'Tobias Hale', hebrew: 'אדם' } },
        },
      ],
    });
    await importOk(c, zip, {}, false);
    expect(num((await stored(a, i, 'numerology'))[0]).expression).toEqual(n(11, 38));
    expect(gem((await stored(a, i, 'gematria'))[0]).values).toMatchObject({
      standard: 45,
      'with-finals': 605,
    });
  });

  it('a merge that changes only the spellings leaves the target with the charts of the new spellings, before any read', async () => {
    const target = (
      await make({
        name: 'Old Spelling Person',
        birth: BORN,
        spellings: { latin: 'Tobias Lindqvist', hebrew: 'שלום' },
      })
    ).id;
    await read(target);
    expect(num((await stored(a, target, 'numerology'))[0]).expression).toEqual(n(3, 66));
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          type: 'person',
          name: 'Old Spelling Person',
          birth: BORN,
          front: { spellings: { latin: 'Tobias Hale', hebrew: 'חי' } },
        },
      ],
    });
    await importOk(c, zip, { decisions: { [i]: merge(target, 'theirs') } }, false);
    const [rn, rg] = [await stored(a, target, 'numerology'), await stored(a, target, 'gematria')];
    expect(rn).toHaveLength(1);
    expect(rg).toHaveLength(1);
    expect(num(rn[0]).expression).toEqual(n(11, 38));
    expect(gem(rg[0]).values.standard).toBe(18);
  });

  it('a merge with `mine` keeps the spellings and the charts of the target, and fills a spelling it had none of', async () => {
    const target = (
      await make({
        name: 'Mine Spelling Person',
        birth: BORN,
        spellings: { latin: 'Tobias Lindqvist' },
      })
    ).id;
    await read(target);
    const before = (await stored(a, target, 'numerology'))[0];
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          type: 'person',
          name: 'Mine Spelling Person',
          birth: BORN,
          front: { spellings: { latin: 'Tobias Hale', hebrew: 'חי' } },
        },
      ],
    });
    await importOk(c, zip, { decisions: { [i]: merge(target, 'mine') } }, false);
    // the Latin spelling stays (the target's own wins), the Hebrew one is new: gematria appears, numerology is the same chart (the merge
    // writes the snapshots again, so the row is a new one with the same hash and the same payload)
    expect((await stored(a, target, 'numerology'))[0]?.input_hash).toBe(before?.input_hash);
    expect((await stored(a, target, 'numerology'))[0]?.payload).toEqual(before?.payload);
    expect(num((await stored(a, target, 'numerology'))[0]).expression).toEqual(n(3, 66));
    expect(gem((await stored(a, target, 'gematria'))[0]).values.standard).toBe(18);
  });
});

describe('a spelling moves the key of its own system only', () => {
  // Every system is on, so the keys of all ten ids are read (a key is built without computing, so no ephemeris is needed). The entity is
  // a person with a birth and a gender, which gives each of the other systems a key of its own to compare.
  const SOURCE = {
    tz: 'UTC',
    late_zi_next_day: false,
    ui_locale: 'en',
    charts: {
      mesoamerican: { enabled: true },
      hebrew: { enabled: true },
      human_design: { enabled: true },
      vedic: { enabled: true },
      feng_shui: { enabled: true },
      numerology: { enabled: true },
      gematria: { enabled: true },
    },
  } as ChartSource;
  const subject = (spellings: { latin?: string; hebrew?: string } | null) => ({
    birth: { datetime: '1990-07-15T12:00:00+00:00', tz: 'UTC', time_known: 'exact' as const },
    gender: 'female' as const,
    type: 'person' as const,
    property: null,
    spellings,
  });
  const keys = (spellings: { latin?: string; hebrew?: string } | null) =>
    chartKeys(a.ctx, SOURCE, subject(spellings), { at: noonOf('2026-11-26', 'UTC'), tz: 'UTC' });

  it('retyping the Latin spelling moves numerology and nothing else, retyping the Hebrew one moves gematria and nothing else, and no key holds a letter', () => {
    const base = keys({ latin: 'Tobias Lindqvist', hebrew: 'שלום' });
    expect(base.map((k) => k.split(':')[0])).toEqual([
      'ziwei',
      'bazi',
      'western-astrology',
      'mesoamerican',
      'hebrew',
      'human-design',
      'vedic',
      'feng-shui',
      'numerology',
      'gematria',
    ]);
    const moved = (other: ReturnType<typeof keys>) =>
      base.flatMap((k, i) => (k === other[i] ? [] : [k.split(':')[0]]));
    expect(moved(keys({ latin: 'Tobias Hale', hebrew: 'שלום' }))).toEqual(['numerology']);
    expect(moved(keys({ latin: 'Tobias Lindqvist', hebrew: 'חי' }))).toEqual(['gematria']);
    expect(moved(keys(null))).toEqual(['numerology', 'gematria']);
    // a Hebrew point is not a letter: the pointed and the unpointed spelling are one key (a hash of the letters)
    expect(moved(keys({ latin: 'Tobias Lindqvist', hebrew: 'שָׁלוֹם' }))).toEqual([]);
    for (const k of base) expect(k).not.toMatch(/tobias|lindqvist|[\u0590-\u05FF]/i);
  });
});

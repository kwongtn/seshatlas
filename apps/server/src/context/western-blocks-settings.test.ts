// MM.4b: the settings of the Western blocks and what the Charts form needs to fill its selects. `charts.western` takes `lots`,
// `patterns`, `parallels` (booleans, no default: absent unless the person sets them), `lot_set` and `sect_rule` (rows of the pack in
// use). PUT and PATCH take them, null clears one, and a lot set or a sect rule that the pack in use does not declare is refused at save
// with a fixed sentence. `GET /api/methods/:ref/data` gives the picker the lot sets and sect rules by name, with no table and no path.
import { join } from 'node:path';
import type { ChartSettingsView, MethodDataView } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { packs } from '../db/schema.js';
import { ALL_SCOPES, callTool, localToken } from '../mcp/testing.js';
import { type Fixture, openFixture } from './western-blocks-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture({ SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' });
}, 90_000);
afterAll(() => f.close());

const PACK_DIR = join(import.meta.dirname, '../../../../packages/packs/methods/western-astrology');
const view = () => f.c.ok<ChartSettingsView>(f.c.get('/api/settings/charts'));
const patch = (western: Record<string, unknown>) => f.c.patch('/api/settings/charts', { western });
type Problem = { code: string; detail: string; pointer: string };
const refused = async (res: Response) => {
  const body = (await res.json()) as { code: string; errors?: Problem[] };
  return {
    status: res.status,
    code: body.code,
    errors: body.errors ?? [],
    raw: JSON.stringify(body),
  };
};
async function putSettings(over: Record<string, unknown>) {
  const cur = await f.c.ok<Record<string, unknown>>(f.c.get('/api/settings'));
  for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
  return f.c.put('/api/settings', { ...cur, ...over });
}
const text = (files: Map<string, Uint8Array>, path: string, edit: (t: string) => string) =>
  files.set(path, new TextEncoder().encode(edit(new TextDecoder().decode(files.get(path)))));
/** The built-in western pack under another id, edited by `edit`, installed as a person's own pack. */
async function installPack(id: string, edit: (files: Map<string, Uint8Array>) => void) {
  const files = await readPackDir(PACK_DIR);
  text(files, 'method.yaml', (t) =>
    t.replace('id: western-astrology', `id: ${id}`).replace(/^publisher: builtin\n/m, ''),
  );
  edit(files);
  const form = new FormData();
  form.set(
    'file',
    new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'p.zip', {
      type: 'application/zip',
    }),
  );
  return f.c.request('POST', '/api/packs/import', { form });
}
const dataOf = async (ref: string) =>
  (await f.c.ok<MethodDataView>(f.c.get(`/api/methods/${encodeURIComponent(ref)}/data`))).data as {
    lot_sets: { id: string; name: string; source: string }[];
    sect_rules: { id: string; name: string; source: string }[];
  };

describe('the five keys of the western group', () => {
  it('are absent until the person sets them (no default, nothing in `explicit`)', async () => {
    const v = await view();
    for (const k of ['lots', 'lot_set', 'sect_rule', 'patterns', 'parallels'])
      expect(v.western, k).not.toHaveProperty(k);
    expect(
      v.explicit.filter((k) => /western\.(lots|lot_set|sect_rule|patterns|parallels)$/.test(k)),
    ).toEqual([]);
  });

  it('PATCH sets them, key by key, and the view says which ones the person set', async () => {
    const res = await f.c.ok<ChartSettingsView>(
      patch({
        lots: true,
        lot_set: 'ptolemy-lilly',
        sect_rule: 'sun-horizon',
        patterns: true,
        parallels: false,
      }),
    );
    expect(res.western).toMatchObject({
      lots: true,
      lot_set: 'ptolemy-lilly',
      sect_rule: 'sun-horizon',
      patterns: true,
      parallels: false,
    });
    expect(res.explicit).toEqual(
      expect.arrayContaining([
        'western.lots',
        'western.lot_set',
        'western.sect_rule',
        'western.patterns',
        'western.parallels',
      ]),
    );
    // A key the PATCH leaves out keeps its value; the old keys are untouched.
    const more = await f.c.ok<ChartSettingsView>(patch({ house_system: 'equal' }));
    expect(more.western).toMatchObject({
      lots: true,
      lot_set: 'ptolemy-lilly',
      house_system: 'equal',
    });
    await f.c.ok(patch({ house_system: null }));
  });

  it('null clears one key at a time, and false is a value, not a clear', async () => {
    await f.c.ok(patch({ lots: true, lot_set: 'reversed', patterns: true, parallels: true }));
    const cleared = await f.c.ok<ChartSettingsView>(patch({ lot_set: null, patterns: null }));
    expect(cleared.western).not.toHaveProperty('lot_set');
    expect(cleared.western).not.toHaveProperty('patterns');
    expect(cleared.western).toMatchObject({ lots: true, parallels: true });
    const off = await f.c.ok<ChartSettingsView>(patch({ lots: false }));
    expect(off.western.lots).toBe(false);
    expect(off.explicit).toContain('western.lots');
    const gone = await f.c.ok<ChartSettingsView>(
      patch({ lots: null, lot_set: null, sect_rule: null, patterns: null, parallels: null }),
    );
    for (const k of ['lots', 'lot_set', 'sect_rule', 'patterns', 'parallels'])
      expect(gone.western, k).not.toHaveProperty(k);
    expect(
      gone.explicit.filter((k) => /western\.(lots|lot_set|sect_rule|patterns|parallels)$/.test(k)),
    ).toEqual([]);
  });

  it('PUT replaces the document with the keys it carries, null included, and refuses a key of the wrong type or an unknown one', async () => {
    const ok = await putSettings({
      charts: {
        western: {
          lots: true,
          lot_set: 'reversed',
          sect_rule: 'sun-house',
          patterns: true,
          parallels: true,
        },
      },
    });
    expect(ok.status).toBe(200);
    expect((await view()).western).toMatchObject({
      lots: true,
      lot_set: 'reversed',
      patterns: true,
    });
    const clear = await putSettings({ charts: { western: { lots: null, lot_set: null } } });
    expect(clear.status).toBe(200);
    const v = await view();
    expect(v.western).not.toHaveProperty('lots');
    expect(v.western).not.toHaveProperty('parallels');
    // The group is strict: there is no star option, and a block is a boolean.
    for (const bad of [
      { fixed_stars: true },
      { star_set: 'x' },
      { lots: 'yes' },
      { patterns: 1 },
      { lot_set: '' },
      { sect_rule: 'a b' },
    ])
      expect((await patch(bad)).status, JSON.stringify(bad)).toBe(422);
    expect((await view()).western).not.toHaveProperty('fixed_stars');
  });
});

describe('a lot set or sect rule the pack in use does not declare is refused at save', () => {
  it('PATCH answers 422 with a fixed sentence that echoes nothing the client sent, and saves nothing', async () => {
    const before = await view();
    const bad = await refused(
      await patch({ lot_set: 'zz-secret-set', sect_rule: 'zz-secret-rule' }),
    );
    expect(bad.status).toBe(422);
    expect(bad.code).toBe('VALIDATION_FAILED');
    expect(bad.errors).toEqual([
      {
        code: 'CHART_LOT_SET_UNKNOWN',
        detail: 'The western pack in use has no lot set with that id.',
        pointer: '/body/western/lot_set',
      },
      {
        code: 'CHART_SECT_UNKNOWN',
        detail: 'The western pack in use has no sect rule with that id.',
        pointer: '/body/western/sect_rule',
      },
    ]);
    expect(bad.raw).not.toContain('zz-secret');
    expect(await view()).toEqual(before);
  });

  it('PUT answers the same, under the pointer of the whole document, and only for what the save changes', async () => {
    const bad = await refused(await putSettings({ charts: { western: { lot_set: 'zz-nope' } } }));
    expect(bad.errors).toEqual([
      {
        code: 'CHART_LOT_SET_UNKNOWN',
        detail: 'The western pack in use has no lot set with that id.',
        pointer: '/body/charts/western/lot_set',
      },
    ]);
    const sect = await refused(
      await putSettings({ charts: { western: { sect_rule: 'zz-nope' } } }),
    );
    expect(sect.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_SECT_UNKNOWN', '/body/charts/western/sect_rule'],
    ]);
  });

  it('accepts the ids of the built-in pack, lots on or off, and a null that clears', async () => {
    for (const body of [
      { lot_set: 'reversed' },
      { lot_set: 'ptolemy-lilly', sect_rule: 'sun-horizon' },
      { lot_set: null, sect_rule: null },
    ])
      expect((await patch(body)).status, JSON.stringify(body)).toBe(200);
    await f.c.ok(patch({ lot_set: null, sect_rule: null }));
  });
});

describe('the picker data: lot sets and sect rules, by name', () => {
  it('the built-in pack gives exactly {id, name, source} for each, with no formula, no table and no path', async () => {
    const res = await f.c.get('/api/methods/western-astrology%401.0.0/data');
    const raw = await res.text();
    expect(raw).not.toMatch(/\.\/|packs\/|\/data\/|reverse_at_night|"plus"|"subtract"/);
    const d = (JSON.parse(raw) as MethodDataView).data as Record<string, unknown>;
    expect(d.lot_sets).toEqual([
      expect.objectContaining({ id: 'reversed', name: 'Reversed at night (Firmicus, Valens)' }),
      expect.objectContaining({ id: 'ptolemy-lilly', name: 'Ptolemy and Lilly' }),
    ]);
    expect(d.sect_rules).toEqual([
      expect.objectContaining({ id: 'sun-house', name: 'Sun in houses 7 to 12' }),
      expect.objectContaining({
        id: 'sun-horizon',
        name: 'Sun above the horizon (Ascendant test)',
      }),
    ]);
    for (const row of [...(d.lot_sets as object[]), ...(d.sect_rules as object[])]) {
      expect(Object.keys(row).sort()).toEqual(['id', 'name', 'source']);
      expect((row as { source: string }).source.length).toBeGreaterThan(0);
    }
    // The old keys of the view are unchanged.
    expect(Object.keys(d)).toEqual(
      expect.arrayContaining([
        'presets',
        'aspects',
        'bodies',
        'default_preset',
        'lot_sets',
        'sect_rules',
      ]),
    );
  });

  it('every id the picker offers is accepted by the save, and every one refused is not offered', async () => {
    const d = await dataOf('western-astrology@1.0.0');
    for (const x of d.lot_sets) expect((await patch({ lot_set: x.id })).status, x.id).toBe(200);
    for (const x of d.sect_rules) expect((await patch({ sect_rule: x.id })).status, x.id).toBe(200);
    await f.c.ok(patch({ lot_set: null, sect_rule: null }));
  });
});

describe('a pack of the person that declares its own lot sets and sect rules', () => {
  const REF = 'my-western@1.0.0';
  const MINE = `  - { id: mine, names: { en: "My set", zh-CN: "我的点组" }, lots: [fortune], source: "A set of this pack." }\n`;

  it('is installed, shows its rows by name in the language of the person, and the built-in rows stay with the built-in', async () => {
    const res = await installPack('my-western', (files) =>
      text(files, 'lots.yaml', (t) => `${t.trimEnd()}\n${MINE}`),
    );
    expect(res.status).toBe(201);
    const d = await dataOf(REF);
    expect(d.lot_sets.map((x) => x.id)).toEqual(['reversed', 'ptolemy-lilly', 'mine']);
    expect(d.lot_sets.find((x) => x.id === 'mine')).toEqual({
      id: 'mine',
      name: 'My set',
      source: 'A set of this pack.',
    });
    expect((await dataOf('western-astrology@1.0.0')).lot_sets.map((x) => x.id)).toEqual([
      'reversed',
      'ptolemy-lilly',
    ]);
    await f.c.ok(await putSettings({ ui_locale: 'zh-CN' }));
    expect((await dataOf(REF)).lot_sets.find((x) => x.id === 'mine')?.name).toBe('我的点组');
    await f.c.ok(await putSettings({ ui_locale: 'en' }));
  });

  it('a lot set of the pack is refused while the built-in serves, accepted once the pack is chosen, and a change of pack re-checks it', async () => {
    expect((await patch({ lot_set: 'mine' })).status).toBe(422);
    const choose = (id: string | null) =>
      putSettings({ method_packs: { active: id ? { 'western-astrology': id } : {} } });
    expect((await choose('my-western')).status).toBe(200);
    expect((await patch({ lot_set: 'mine' })).status).toBe(200);
    // Back to the built-in: the saved lot set is not in it, so the save that moves the pack is refused.
    const back = await refused(await choose(null));
    expect(back.status).toBe(422);
    expect(back.errors.map((e) => e.code)).toEqual(['CHART_LOT_SET_UNKNOWN']);
    expect(back.errors[0]?.pointer).toBe('/body/charts/western/lot_set');
    await f.c.ok(patch({ lot_set: null }));
    expect((await choose(null)).status).toBe(200);
  });

  it('a pack whose lots table is not valid is refused at install', async () => {
    for (const [name, edit] of [
      ['an operand the pack does not hold', (t: string) => t.replace('plus: asc', 'plus: nowhere')],
      ['a reserved key', (t: string) => `${t}\n__proto__: { x: 1 }\n`],
      [
        'a lot set that names a lot the pack lacks',
        (t: string) => t.replace('lots: [fortune, spirit]', 'lots: [fortune, nope]'),
      ],
    ] as const) {
      const res = await installPack(`bad-${name.split(' ')[0]}`, (files) =>
        text(files, 'lots.yaml', edit),
      );
      const body = (await res.json()) as { code: string };
      expect([res.status, body.code], name).toEqual([422, 'PACK_INVALID']);
    }
  });

  it('a lot set the pack no longer holds is a typed state for the entity chart, and never an error for a sky that has no natal part', async () => {
    const choose = (id: string | null) =>
      putSettings({ method_packs: { active: id ? { 'western-astrology': id } : {} } });
    expect((await choose('my-western')).status).toBe(200);
    expect((await patch({ lots: true, lot_set: 'mine' })).status).toBe(200);
    // The pack goes away behind the person's back (disabled): the built-in serves, and it has no lot set `mine`.
    f.s.ctx.db.update(packs).set({ enabled: false }).where(eq(packs.pack_id, 'my-western')).run();
    f.s.ctx.packs.reload();
    const d = await f.c.ok<{
      charts: { provider_id: string; status: string; reason: string | null }[];
    }>(f.c.get(`/api/entities/${f.entityId}/charts`));
    expect(d.charts.find((x) => x.provider_id === 'western-astrology')).toMatchObject({
      status: 'not_computable',
      reason: 'option_invalid',
    });
    // The sky of a reading and the sky tool read no natal chart, so they have no use for the blocks and are not touched by them.
    expect((await f.c.get(`/api/readings/${f.readingId}/context`)).status).toBe(200);
    expect(
      (await f.c.post(`/api/readings/${f.readingId}/bundle-preview`, { toggles: { astro: true } }))
        .status,
    ).toBe(200);
    const { token } = await localToken(f.c, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    const sky = await callTool(f.s.app, token, 'get_astro_context', {
      datetime: '2026-10-31T17:48:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
    });
    expect(sky.isError).toBe(false);
    // The person puts it right.
    await f.c.ok(patch({ lots: null, lot_set: null }));
    expect((await choose(null)).status).toBe(200);
  });
});

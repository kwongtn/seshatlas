// MM.5b and MM.5d: the settings of the Vedic blocks and what the Charts form needs to fill its selects. `charts.vedic` takes `vargas`,
// `ashtakavarga` and `rule_held` (booleans, no default: absent unless the person sets them) and `varga_set`, `varga_rules`,
// `ashtakavarga_table` and `rule_set` (ids of the optional files of the pack in use). PATCH and PUT take them, null clears one, and an id the
// pack in use does not declare is refused at save with a fixed sentence that echoes nothing (the two 5b ids with the codes of ADR-0121, the
// two 5d ids as OPTION_INVALID, SPEC 12.13). A save checks only what it changes, and a change of pack re-checks the ids. The picker data holds
// names and source notes only. The sky paths never read the Vedic group.
import type { ChartSettingsView, MethodDataView } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chartOptionsFor, skyOptions } from './chart-options.js';
import {
  BLOCK_KEYS,
  blocksOff,
  type Fixture,
  importPack,
  openFixture,
  putActive,
  setVedic,
  source,
  withoutBlockFiles,
} from './vedic-blocks-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture();
}, 90_000);
afterAll(() => f.close());

const view = () => f.c.ok<ChartSettingsView>(f.c.get('/api/settings/charts'));
const patch = (vedic: Record<string, unknown>) => f.c.patch('/api/settings/charts', { vedic });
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
const REF = 'vedic-default%401.0.0';
type Pick = { id: string; name: string; source: string | null };
const dataOf = async (ref = REF) =>
  (await f.c.ok<MethodDataView>(f.c.get(`/api/methods/${ref}/data`))).data as unknown as {
    varga_sets: Pick[];
    varga_tables: Pick[];
    ashtakavarga_tables: Pick[];
    rule_sets: Pick[];
  };

describe('the seven keys of the vedic group', () => {
  it('are absent until the person sets them (no default, nothing in `explicit`)', async () => {
    const v = await view();
    for (const k of BLOCK_KEYS) expect(v.vedic, k).not.toHaveProperty(k);
    expect(v.explicit.filter((k) => BLOCK_KEYS.some((b) => k === `vedic.${b}`))).toEqual([]);
  });

  it('PATCH sets them key by key; the view says which ones the person set; a key the PATCH leaves out keeps its value', async () => {
    const res = await f.c.ok<ChartSettingsView>(
      patch({
        vargas: true,
        varga_set: 'dashavarga',
        varga_rules: 'd60-from-aries',
        ashtakavarga: true,
        ashtakavarga_table: 'libraries-form',
        rule_held: false,
        rule_set: 'wide',
      }),
    );
    expect(res.vedic).toMatchObject({
      vargas: true,
      varga_set: 'dashavarga',
      varga_rules: 'd60-from-aries',
      ashtakavarga: true,
      ashtakavarga_table: 'libraries-form',
      rule_held: false,
      rule_set: 'wide',
    });
    expect(res.explicit).toEqual(expect.arrayContaining(BLOCK_KEYS.map((k) => `vedic.${k}`)));
    const more = await f.c.ok<ChartSettingsView>(patch({ node: 'mean' }));
    expect(more.vedic).toMatchObject({ vargas: true, varga_set: 'dashavarga', node: 'mean' });
    await f.c.ok(patch({ node: null }));
  });

  it('null clears one key at a time, and false is a value, not a clear', async () => {
    await setVedic(f.c, { vargas: true, ashtakavarga: true, rule_held: true });
    const cleared = await f.c.ok<ChartSettingsView>(patch({ varga_set: null, ashtakavarga: null }));
    expect(cleared.vedic).not.toHaveProperty('varga_set');
    expect(cleared.vedic).not.toHaveProperty('ashtakavarga');
    expect(cleared.vedic).toMatchObject({ vargas: true, rule_held: true });
    const off = await f.c.ok<ChartSettingsView>(patch({ vargas: false }));
    expect(off.vedic.vargas).toBe(false);
    expect(off.explicit).toContain('vedic.vargas');
    await blocksOff(f.c);
    const gone = await view();
    for (const k of BLOCK_KEYS) expect(gone.vedic, k).not.toHaveProperty(k);
    expect(gone.explicit.filter((k) => BLOCK_KEYS.some((b) => k === `vedic.${b}`))).toEqual([]);
  });

  it('PUT replaces the document with the keys it carries, and the group refuses a key of the wrong type, an empty id or a spaced one', async () => {
    const ok = await putSettings({
      charts: { vedic: { enabled: true, vargas: true, varga_set: 'saptavarga', rule_held: true } },
    });
    expect(ok.status).toBe(200);
    expect((await view()).vedic).toMatchObject({ vargas: true, varga_set: 'saptavarga' });
    const clear = await putSettings({ charts: { vedic: { enabled: true, vargas: null } } });
    expect(clear.status).toBe(200);
    expect((await view()).vedic).not.toHaveProperty('vargas');
    for (const bad of [
      { vargas: 'yes' },
      { vargas: 1 },
      { ashtakavarga: 'on' },
      { rule_held: 0 },
      { varga_set: '' },
      { varga_rules: 'a b' },
      { ashtakavarga_table: '' },
      { rule_set: 'a b' },
      { varga_extra: true },
    ])
      expect((await patch(bad)).status, JSON.stringify(bad)).toBe(422);
    await blocksOff(f.c);
  });

  it('chartOptionsFor forwards only the keys the person set (null and absent are the same; false is forwarded and means off)', () => {
    const keys = (o: object) =>
      Object.keys(o).filter((k) => (BLOCK_KEYS as readonly string[]).includes(k));
    expect(keys(chartOptionsFor(f.s.ctx, 'vedic', source()))).toEqual([]);
    expect(
      keys(
        chartOptionsFor(
          f.s.ctx,
          'vedic',
          source({ vargas: undefined, varga_set: null, ashtakavarga_table: null } as never),
        ),
      ),
    ).toEqual([]);
    const some = chartOptionsFor(f.s.ctx, 'vedic', source({ vargas: true, rule_set: 'core' }));
    expect(keys(some).sort()).toEqual(['rule_set', 'vargas']);
    expect(some).toMatchObject({ vargas: true, rule_set: 'core' });
    expect(chartOptionsFor(f.s.ctx, 'vedic', source({ rule_held: false }))).toMatchObject({
      rule_held: false,
    });
    // `enabled` is the switch and is never a provider option
    expect(chartOptionsFor(f.s.ctx, 'vedic', source({ vargas: true }))).not.toHaveProperty(
      'enabled',
    );
  });

  it('no sky path reads the Vedic group: skyOptions only ever gets the western options, which carry none of the seven keys', () => {
    const all = source({
      vargas: true,
      varga_set: 'dashavarga',
      varga_rules: 'bphs',
      ashtakavarga: true,
      ashtakavarga_table: 'pvr-form',
      rule_held: true,
      rule_set: 'core',
    });
    // The callers (snapshots, the learn sky window, get_astro_context) pass `chartOptionsFor(..., 'western-astrology', ...)` through
    // `skyOptions`: a Vedic key is not a western one, so a stale Vedic id cannot fail a reading's context.
    const west = chartOptionsFor(f.s.ctx, 'western-astrology', all);
    for (const k of BLOCK_KEYS) {
      expect(west, k).not.toHaveProperty(k);
      expect(skyOptions(west), k).not.toHaveProperty(k);
    }
    // and the Vedic options keep them (the chart reads them, the sky does not)
    expect(chartOptionsFor(f.s.ctx, 'vedic', all)).toMatchObject({
      vargas: true,
      rule_set: 'core',
    });
  });
});

describe('an id the pack in use does not declare is refused at save', () => {
  const FIXED = [
    {
      code: 'CHART_VARGA_SET_UNKNOWN',
      detail: 'The Vedic pack in use has no divisional-chart set with that id.',
      pointer: '/body/vedic/varga_set',
    },
    {
      code: 'CHART_VARGA_RULES_UNKNOWN',
      detail: 'The Vedic pack in use has no divisional-chart rule table with that id.',
      pointer: '/body/vedic/varga_rules',
    },
    {
      code: 'OPTION_INVALID',
      detail: 'The Vedic pack in use has no Ashtakavarga table with that id.',
      pointer: '/body/vedic/ashtakavarga_table',
    },
    {
      code: 'OPTION_INVALID',
      detail: 'The Vedic pack in use has no rule set with that id.',
      pointer: '/body/vedic/rule_set',
    },
  ];

  it('PATCH answers 422 with fixed sentences that echo nothing the client sent, and saves nothing', async () => {
    const before = await view();
    const bad = await refused(
      await patch({
        varga_set: 'zz-secret-set',
        varga_rules: 'zz-secret-rules',
        ashtakavarga_table: 'zz-secret-table',
        rule_set: 'zz-secret-rule-set',
      }),
    );
    expect(bad.status).toBe(422);
    expect(bad.code).toBe('VALIDATION_FAILED');
    expect(bad.errors).toEqual(FIXED);
    expect(bad.raw).not.toContain('zz-secret');
    expect(await view()).toEqual(before);
  });

  it('PUT answers the same under the pointer of the whole document, one key at a time', async () => {
    for (const [i, key] of [
      'varga_set',
      'varga_rules',
      'ashtakavarga_table',
      'rule_set',
    ].entries()) {
      const bad = await refused(
        await putSettings({ charts: { vedic: { enabled: true, [key]: 'zz-nope' } } }),
      );
      const want = FIXED[i] as Problem;
      expect(bad.errors, key).toEqual([
        { ...want, pointer: want.pointer.replace('/body/', '/body/charts/') },
      ]);
    }
  });

  it('accepts the ids of the built-in pack, with the block off or on, and a null that clears', async () => {
    for (const body of [
      { varga_set: 'shadvarga' },
      { varga_rules: 'd2-parivritti' },
      { varga_set: 'dashavarga', varga_rules: 'd60-from-aries' },
      { ashtakavarga_table: 'libraries-form', rule_set: 'core' },
      { varga_set: null, varga_rules: null, ashtakavarga_table: null, rule_set: null },
    ])
      expect((await patch(body)).status, JSON.stringify(body)).toBe(200);
    await blocksOff(f.c);
  });

  it('a pack that has none of the three files refuses every id, accepts the switches and the nulls', async () => {
    expect((await importPack(f.c, 'vedic-bare', withoutBlockFiles)).status).toBe(201);
    try {
      expect((await putActive(f.c, { vedic: 'vedic-bare' })).status).toBe(200);
      const bad = await refused(await patch({ varga_set: 'shodasavarga', rule_set: 'core' }));
      expect(bad.errors.map((e) => [e.code, e.pointer])).toEqual([
        ['CHART_VARGA_SET_UNKNOWN', '/body/vedic/varga_set'],
        ['OPTION_INVALID', '/body/vedic/rule_set'],
      ]);
      expect((await patch({ vargas: true, ashtakavarga: true, rule_held: true })).status).toBe(200);
      expect((await patch({ varga_set: null, rule_set: null })).status).toBe(200);
      const d = await dataOf('vedic-bare%401.0.0');
      expect([d.varga_sets, d.varga_tables, d.ashtakavarga_tables, d.rule_sets]).toEqual([
        [],
        [],
        [],
        [],
      ]);
    } finally {
      await blocksOff(f.c);
      await putActive(f.c, {});
    }
  });

  it('a save checks only what it changes; a change of pack re-checks the saved ids', async () => {
    // a pack that holds an extra set, chosen by the person
    const extra = (files: Map<string, Uint8Array>) =>
      files.set(
        'vargas.yaml',
        new TextEncoder().encode(
          new TextDecoder()
            .decode(files.get('vargas.yaml'))
            .replace(
              '\ntables:\n',
              '\n  - id: alt-set\n    latin: Alt\n    vargas: [1, 9]\ntables:\n',
            ),
        ),
      );
    expect((await importPack(f.c, 'vedic-alt', extra)).status).toBe(201);
    try {
      expect((await putActive(f.c, { vedic: 'vedic-alt' })).status).toBe(200);
      expect((await patch({ varga_set: 'alt-set' })).status).toBe(200);
      // back to the built-in with the other pack's id still saved: the pack moved, so the value is re-checked
      const back = await refused(await putActive(f.c, {}));
      expect(back.status).toBe(422);
      expect(back.errors.map((e) => [e.code, e.pointer])).toEqual([
        ['CHART_VARGA_SET_UNKNOWN', '/body/charts/vedic/varga_set'],
      ]);
      expect(back.raw).not.toContain('alt-set');
    } finally {
      await patch({ varga_set: null });
      await putActive(f.c, {});
    }
  });
});

describe('the picker data: sets and tables, by name', () => {
  it('the built-in pack gives exactly {id, name, source} for each, with no rule, list, range or path', async () => {
    const res = await f.c.get(`/api/methods/${REF}/data`);
    const raw = await res.text();
    expect(raw).not.toMatch(
      /\.\/|packs\/|\/data\/|start_from_natal|start_sign|"ranges"|"lists"|"totals"/,
    );
    const d = await dataOf();
    expect(d.varga_sets.map((x) => x.id)).toEqual([
      'shodasavarga',
      'dashavarga',
      'saptavarga',
      'shadvarga',
    ]);
    expect(d.varga_sets.map((x) => x.name)).toEqual([
      'Shodasavarga',
      'Dashavarga',
      'Saptavarga',
      'Shadvarga',
    ]);
    expect(d.varga_tables.map((x) => x.id)).toEqual(['bphs', 'd60-from-aries', 'd2-parivritti']);
    expect(d.ashtakavarga_tables.map((x) => x.id)).toEqual(['pvr-form', 'libraries-form']);
    expect(d.rule_sets.map((x) => x.id)).toEqual(['with-2', 'core', 'wide']);
    for (const row of [
      ...d.varga_sets,
      ...d.varga_tables,
      ...d.ashtakavarga_tables,
      ...d.rule_sets,
    ]) {
      expect(Object.keys(row).sort()).toEqual(['id', 'name', 'source']);
      expect(row.name.length).toBeGreaterThan(0);
      expect(row.source, row.id).not.toBeNull();
    }
    // no default flag in a row (the key check above): an unset id means the pack's default, and the picker says so itself
  });

  it('every id the picker offers is accepted by the save, and every one refused is not offered', async () => {
    const d = await dataOf();
    for (const [key, rows] of [
      ['varga_set', d.varga_sets],
      ['varga_rules', d.varga_tables],
      ['ashtakavarga_table', d.ashtakavarga_tables],
      ['rule_set', d.rule_sets],
    ] as const)
      for (const x of rows)
        expect((await patch({ [key]: x.id })).status, `${key} ${x.id}`).toBe(200);
    expect((await patch({ varga_set: 'd60-from-aries' })).status).toBe(422); // a table id is not a set id
    await blocksOff(f.c);
  });
});

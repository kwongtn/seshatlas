// `charts.mesoamerican.glyph_set`: a DISPLAY option. (1) PUT and PATCH accept `null`, `none`, the built-in id and the id of a valid
// local set, and refuse any other value with GLYPH_SET_UNKNOWN and a fixed sentence that echoes nothing sent; a value that is not
// touched by a save never blocks it. (2) It never reaches the provider: two charts that differ only in it have the same options,
// the same stored `input_hash` and the same payload.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BUILTIN_GLYPH_SET_ID,
  type ChartSettingsView,
  type EntityCharts,
  type EntityView,
  GLYPH_KEYS,
} from '@seshatlas/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chartOptionsFor } from '../context/chart-options.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
const root = () => s.ctx.paths.glyphSets;
const svg = (n: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 ${n}h10v1z"/></svg>`;

function makeSet(id: string, bad = false) {
  const dir = join(root(), id);
  mkdirSync(dir, { recursive: true });
  for (const [i, k] of GLYPH_KEYS.entries())
    writeFileSync(join(dir, `${k}.svg`), bad && i === 0 ? `${svg(i)}<script/>` : svg(i));
  writeFileSync(
    join(dir, 'set.yaml'),
    [
      `id: ${id}`,
      'name: "Mine"',
      'adapter: mesoamerican',
      'kind: tzolkin-day-signs',
      'licence: "CC0-1.0"',
      'monochrome: true',
      'glyphs:',
      ...GLYPH_KEYS.map((k) => `  ${k}: ${k}.svg`),
    ].join('\n'),
  );
}

const view = () => c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
const patch = (glyph_set: string | null) =>
  c.patch('/api/settings/charts', { mesoamerican: { glyph_set } });
const put = async (glyph_set: string | null) => {
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  const charts = (doc.charts ?? {}) as { mesoamerican?: Record<string, unknown> };
  return c.put('/api/settings', {
    ...doc,
    charts: { ...charts, mesoamerican: { ...charts.mesoamerican, glyph_set } },
  });
};
const refusal = async (res: Response, pointer: string, sent: string) => {
  expect(res.status).toBe(422);
  const text = await res.text();
  const body = JSON.parse(text) as { code: string; errors: Record<string, string>[] };
  expect(body.code).toBe('VALIDATION_FAILED');
  expect(body.errors).toEqual([
    { code: 'GLYPH_SET_UNKNOWN', detail: 'No glyph set with that id.', pointer },
  ]);
  expect(text).not.toContain(sent);
};

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());
beforeEach(async () => {
  rmSync(root(), { recursive: true, force: true });
  await patch(null);
});

describe('PATCH /api/settings/charts', () => {
  it('takes none, the built-in id and a valid local set, lists it as explicit, and null clears it', async () => {
    makeSet('mine');
    for (const id of ['none', BUILTIN_GLYPH_SET_ID, 'mine']) {
      const res = await patch(id);
      expect(res.status, id).toBe(200);
      const v = (await res.json()) as ChartSettingsView;
      expect(v.mesoamerican.glyph_set).toBe(id); // stored as given
      expect(v.explicit).toContain('mesoamerican.glyph_set');
    }
    const cleared = await c.ok<ChartSettingsView>(patch(null));
    expect(cleared.explicit).not.toContain('mesoamerican.glyph_set');
    expect(cleared.mesoamerican).not.toHaveProperty('glyph_set');
    expect((await view()).explicit).not.toContain('mesoamerican.glyph_set');
  });

  it('refuses an id that names no valid set, with a fixed sentence that echoes nothing', async () => {
    makeSet('hostile', true);
    await refusal(await patch('nothere'), '/body/mesoamerican/glyph_set', 'nothere');
    await refusal(await patch('hostile'), '/body/mesoamerican/glyph_set', 'hostile');
    expect((await view()).explicit).not.toContain('mesoamerican.glyph_set');
  });
});

describe('PUT /api/settings', () => {
  it('takes none, the built-in id and a valid local set, and null clears it', async () => {
    makeSet('mine');
    for (const id of ['none', BUILTIN_GLYPH_SET_ID, 'mine'])
      expect((await put(id)).status, id).toBe(200);
    expect((await view()).mesoamerican.glyph_set).toBe('mine');
    expect((await put(null)).status).toBe(200);
    expect((await view()).explicit).not.toContain('mesoamerican.glyph_set');
  });

  it('refuses an id that names no valid set, with a fixed sentence that echoes nothing', async () => {
    makeSet('hostile', true);
    await refusal(await put('nothere'), '/body/charts/mesoamerican/glyph_set', 'nothere');
    await refusal(await put('hostile'), '/body/charts/mesoamerican/glyph_set', 'hostile');
  });

  it('a set that went away does not block a save that does not touch it', async () => {
    makeSet('mine');
    expect((await patch('mine')).status).toBe(200);
    rmSync(root(), { recursive: true, force: true });
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    expect((await c.put('/api/settings', { ...doc, show_streaks: !doc.show_streaks })).status).toBe(
      200,
    );
    expect((await view()).mesoamerican.glyph_set).toBe('mine');
    // choosing it again, or another missing one, is a change and is checked
    await refusal(await put('other'), '/body/charts/mesoamerican/glyph_set', 'other');
  });
});

describe('a display option, never a provider option', () => {
  const BORN = {
    calendar: 'solar',
    datetime: '2000-08-16T04:00:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    time_known: 'exact',
  };

  it('chartOptionsFor drops it, with the switch, and nothing else changes', () => {
    const src = (mesoamerican: Record<string, unknown>) => ({
      tz: 'Asia/Kuala_Lumpur',
      late_zi_next_day: false,
      ui_locale: 'en' as const,
      charts: { mesoamerican },
    });
    const base = chartOptionsFor(s.ctx, 'mesoamerican', src({ enabled: true, show_kiche: true }));
    for (const glyph_set of ['none', 'mine', BUILTIN_GLYPH_SET_ID, null]) {
      const o = chartOptionsFor(
        s.ctx,
        'mesoamerican',
        src({ enabled: true, show_kiche: true, glyph_set }),
      );
      expect(o).toEqual(base);
      expect(o).not.toHaveProperty('glyph_set');
    }
    expect(base).toHaveProperty('show_kiche', true);
  });

  it('two charts that differ only in the glyph set have the same cache key (input_hash) and payload', async () => {
    makeSet('mine');
    await c.ok(c.patch('/api/settings/charts', { mesoamerican: { enabled: true } }));
    const entity = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Glyph Test', birth: BORN }),
      201,
    );
    const mesoamerican = async () => {
      const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entity.id}/charts`));
      const m = d.charts.find((x) => x.provider_id === 'mesoamerican');
      expect(m?.status).toBe('ok');
      return { input_hash: m?.input_hash, payload: m?.payload };
    };
    const first = await mesoamerican();
    expect(first.input_hash).toMatch(/\S/);
    for (const id of ['none', 'mine', BUILTIN_GLYPH_SET_ID, null]) {
      expect((await patch(id)).status).toBe(200);
      const again = await mesoamerican();
      expect(again, String(id)).toEqual(first);
    }
    expect(JSON.stringify(first.payload)).not.toContain('glyph_set');
  });
});

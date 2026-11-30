// MM.3b: the server contracts the Charts form and the entity tabs rely on (the web is another writer's). Each test names the
// contract it holds: (1) a state and a `labels` payload only while the switch is on, and the copy route takes the id; (2) GET
// and PATCH /api/settings/charts carry and merge the `hebrew` group, whatever the web sends on a save; (3) GET /api/methods lists
// the pack with its schools; (4) GET /api/methods/:ref/data answers what the school picker needs, and no table.
import type {
  ChartSettingsView,
  EntityChartCopy,
  EntityCharts,
  EntityDetail,
  EntityView,
  MethodDataView,
  MethodSummary,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
const REF = encodeURIComponent('hebrew-default@1.0.0');
/** A day of the Omer count, after the sunset of Kuala Lumpur. */
const BORN = {
  calendar: 'solar',
  datetime: '2000-05-10T21:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { lat: 3.139, lon: 101.6869 },
};
/** The six keys of SPEC 12.10 in their order, then `labels` (the names a render needs: an addition the slice ADR records). */
const PAYLOAD_KEYS = ['date', 'omer', 'angel', 'library', 'options', 'pack', 'labels'];

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  // The clipboard leaves unredacted: what the copy test sees is the route's contract, not a profile's.
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', { ...doc, redaction_defaults: { clipboard: 'none', file: 'none' } }),
  );
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Web Contract', birth: BORN }),
      201,
    )
  ).id;
}, 60_000);
afterAll(() => s.close());

const view = () => c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
const patch = (hebrew: Record<string, unknown>) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { hebrew }));
const hebrew = (d: EntityCharts) => d.charts.find((x) => x.provider_id === 'hebrew');

describe('1. a chart state only while the switch is on', () => {
  it('sends no state while off, and a state with the 7 payload keys (`labels` last) while on', async () => {
    await patch({ enabled: false });
    const off = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    expect(hebrew(off)).toBeUndefined();
    const offPage = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(offPage.chart_states.some((x) => x.provider_id === 'hebrew')).toBe(false);

    await patch({ enabled: true, angel_dating: 'quinaries' });
    const on = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    const h = hebrew(on);
    expect(h).toMatchObject({ status: 'ok', code: null, reason: null });
    expect(Object.keys(h?.payload ?? {})).toEqual(PAYLOAD_KEYS);
    // `labels` carries the name of the month, the pairing and the name the payload uses, by pack key, then the year's months and the seven sefirot (R-3b3).
    const p = h?.payload as {
      date: { year: number; month: string; day: number; leap: boolean };
      omer: number;
      angel: { index: number; key: string };
      options: { day_begins: string; angel_dating: string };
      pack: { pack: string; hash: string; school: string };
      labels: {
        months: Record<string, unknown>;
        omer: { key: string; inner: unknown; outer: unknown };
        angel: { root: string; suffix: string; latin: string };
      };
    };
    expect(Object.keys(p.labels)).toEqual(['months', 'omer', 'angel', 'year_months', 'sefirot']);
    expect(Object.keys(p.labels.months)).toEqual([p.date.month]);
    expect(p.labels.omer.key).toMatch(/-she-be-/);
    expect(p.labels.omer.inner).toBeDefined();
    expect(p.labels.omer.outer).toBeDefined();
    expect(p.labels.angel).toMatchObject({ latin: expect.any(String) });
    expect(p.angel.key).toBe(p.labels.angel.latin.toLowerCase());
    expect(p.pack).toMatchObject({ pack: 'hebrew-default@1.0.0', school: 'default' });
    expect(p.options).toEqual({ day_begins: 'midnight', angel_dating: 'quinaries' });
    // The text of each language ends with the fixed footer and carries the three sections.
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const)
      expect(
        h?.rendered_text?.[language]?.endsWith('This is a calculation, not an interpretation.'),
      ).toBe(true);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(page.chart_states.find((x) => x.provider_id === 'hebrew')).toMatchObject({
      status: 'ok',
    });
    await patch({ angel_dating: null });
  });

  it('a date outside the count has an omer of null and no pairing label; no angel dating has a null angel and label', async () => {
    const other = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Outside Count',
        birth: { ...BORN, datetime: '2000-12-01T12:00:00+08:00' },
      }),
      201,
    );
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${other.id}/charts`));
    const p = hebrew(d)?.payload as {
      omer: unknown;
      angel: unknown;
      labels: { omer: unknown; angel: unknown };
    };
    expect(p.omer).toBeNull();
    expect(p.angel).toBeNull();
    expect(p.labels).toMatchObject({ omer: null, angel: null });
  });

  it('the entity-page copy route accepts the id, in each of the three languages', async () => {
    await patch({ enabled: true });
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
      const out = await c.ok<EntityChartCopy>(
        c.post(`/api/entities/${entityId}/charts/copy`, { provider_id: 'hebrew', language }),
        201,
      );
      expect(out.export_record.chart_ref).toMatchObject({
        kind: 'entity_chart',
        providers: ['hebrew'],
        language,
      });
      // The footer is fixed text, the same in every language.
      expect(out.content.trim().endsWith('This is a calculation, not an interpretation.')).toBe(
        true,
      );
      expect(out.content.length).toBeGreaterThan(100);
    }
  });
});

describe('2. GET and PATCH /api/settings/charts carry and merge the group', () => {
  it('the web sends the group on every save, even `enabled: false`: nothing is lost and a key sent alone merges', async () => {
    await patch({
      enabled: true,
      day_begins: 'sunset',
      angel_dating: 'quinaries',
      school: 'quinaries',
    });
    // A save that sends only the switch leaves the options as they were.
    const off = await patch({ enabled: false });
    expect(off.hebrew).toEqual({
      enabled: false,
      day_begins: 'sunset',
      angel_dating: 'quinaries',
      school: 'quinaries',
    });
    expect(off.explicit).toContain('hebrew.enabled'); // an explicit false is a value the person set
    expect(off.packs.map((x) => x.adapter)).not.toContain('hebrew');
    expect((await view()).hebrew).toEqual(off.hebrew);

    // The whole group at once, with `false` and nulls (a form's save), is one valid merge.
    const whole = await patch({
      enabled: false,
      day_begins: null,
      angel_dating: null,
      school: null,
    });
    expect(whole.hebrew).toEqual({
      enabled: false,
      day_begins: null,
      angel_dating: null,
      school: null,
    });
    expect(whole.explicit.filter((k) => k.startsWith('hebrew'))).toEqual(['hebrew.enabled']);
    expect(whole).toEqual(await view());
    // The other groups are untouched by it.
    expect(whole.ziwei).toEqual((await view()).ziwei);
    expect(whole.mesoamerican).toEqual((await view()).mesoamerican);
    await patch({ enabled: null });
  });
});

describe('3. GET /api/methods lists the pack with its schools', () => {
  it('answers 200 and gives the hebrew pack its schools, default school and no presets', async () => {
    const res = await c.get('/api/methods');
    expect(res.status).toBe(200);
    const mine = ((await res.json()) as { items: MethodSummary[] }).items.find(
      (m) => m.id === 'hebrew-default',
    );
    expect(mine).toMatchObject({ adapter: 'hebrew', default_school: 'default' });
    expect(mine?.schools?.map((x) => x.id)).toEqual(['default', 'quinaries']);
    expect(mine?.schools?.every((x) => x.name.length > 0)).toBe(true);
    expect(mine).not.toHaveProperty('presets');
  });
});

describe('4. GET /api/methods/:ref/data answers what the school picker needs', () => {
  it('has the schools with the two conventions each presets, and no month, Omer or name table', async () => {
    const res = await c.get(`/api/methods/${REF}/data`);
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toMatch(/\.\/|packs\/|\/data\//); // no file reference, no path
    const { data } = JSON.parse(raw) as MethodDataView;
    const d = data as Record<string, unknown>;
    expect(d.default_school).toBe('default');
    expect(d.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(d.schools).toEqual([
      expect.objectContaining({
        id: 'default',
        conventions: { day_begins: 'midnight', angel_dating: 'none' },
      }),
      expect.objectContaining({
        id: 'quinaries',
        conventions: { day_begins: 'midnight', angel_dating: 'quinaries' },
      }),
    ]);
    // Not the raw tables: no month, sefirah or name rows leave here.
    expect(Object.keys(d).sort()).toEqual(['default_school', 'hash', 'schools']);
    expect(raw).not.toMatch(/Vehuiah|Lauiah|Tishri|Malkhut|אייר/);
  });
});

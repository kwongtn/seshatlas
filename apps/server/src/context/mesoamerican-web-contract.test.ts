// MM.3a: the server contracts the Charts form and the entity tabs rely on (the web is another writer's). Each test names the
// contract it holds: (1) a state and a `labels` payload only while the switch is on, and the copy route takes the id;
// (2) GET and PATCH /api/settings/charts carry and merge the `mesoamerican` group, whatever the web sends on a save;
// (3) GET /api/methods lists the pack with its schools; (4) GET /api/methods/:ref/data answers what the two selects need.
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
const REF = encodeURIComponent('mesoamerican-default@1.0.0');
const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};
const PAYLOAD_KEYS = [
  'long_count',
  'tzolkin',
  'haab',
  'calendar_round',
  'thirteen_day_group',
  'lord_of_night',
  'year_bearer',
  'aztec',
  'library',
  'options',
  'pack',
  'labels',
  'dreamspell',
];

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
const patch = (mesoamerican: Record<string, unknown>) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { mesoamerican }));
const mesoamerican = (d: EntityCharts) => d.charts.find((x) => x.provider_id === 'mesoamerican');

describe('1. a chart state only while the switch is on', () => {
  it('sends no state while off, and a state with the 13 payload keys (`dreamspell` last, after `labels`) while on', async () => {
    await patch({ enabled: false });
    const off = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    expect(mesoamerican(off)).toBeUndefined();
    const offPage = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(offPage.chart_states.some((x) => x.provider_id === 'mesoamerican')).toBe(false);

    await patch({ enabled: true });
    const on = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    const m = mesoamerican(on);
    expect(m).toMatchObject({ status: 'ok', code: null, reason: null });
    expect(Object.keys(m?.payload ?? {})).toEqual(PAYLOAD_KEYS);
    // `labels` carries the names of exactly the signs, period and lord the payload uses, by pack key.
    const p = m?.payload as {
      tzolkin: { sign: string };
      haab: { month: string };
      thirteen_day_group: { first_sign: string };
      year_bearer: { sign: string };
      lord_of_night: { g: number };
      aztec: { sign: string; group: { first_sign: string } };
      labels: Record<string, Record<string, { name: unknown }>>;
      dreamspell: { count: string; kin: number; seal: string; tone: number };
    };
    expect(Object.keys(p.labels)).toEqual([
      'maya',
      'nahuatl',
      'haab',
      'lords',
      'dreamspell',
      'day_signs',
      'haab_months',
    ]);
    // The Dreamspell block (R-3a4): the kin of the civil date, and the names of its seal and tone, by pack key and by number.
    expect(p.dreamspell).toMatchObject({ count: 'dreamspell', kin: expect.any(Number) });
    const dl = p.labels as unknown as Record<
      'dreamspell',
      Record<string, Record<string, { name: unknown }>>
    >;
    expect(dl.dreamspell.seals?.[p.dreamspell.seal]?.name).toBeDefined();
    expect(dl.dreamspell.tones?.[String(p.dreamspell.tone)]?.name).toBeDefined();
    for (const key of [p.tzolkin.sign, p.thirteen_day_group.first_sign, p.year_bearer.sign])
      expect(p.labels.maya?.[key]?.name, key).toBeDefined();
    for (const key of [p.aztec.sign, p.aztec.group.first_sign])
      expect(p.labels.nahuatl?.[key]?.name, key).toBeDefined();
    expect(p.labels.haab?.[p.haab.month]?.name).toBeDefined();
    expect(p.labels.lords?.[`g${p.lord_of_night.g}`]?.name).toBeDefined();
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(page.chart_states.find((x) => x.provider_id === 'mesoamerican')).toMatchObject({
      status: 'ok',
    });
  });

  it('the entity-page copy route accepts the id, in each of the three languages', async () => {
    await patch({ enabled: true });
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
      const out = await c.ok<EntityChartCopy>(
        c.post(`/api/entities/${entityId}/charts/copy`, { provider_id: 'mesoamerican', language }),
        201,
      );
      expect(out.export_record.chart_ref).toMatchObject({
        kind: 'entity_chart',
        providers: ['mesoamerican'],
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
      correlation: 584285,
      aztec_alignment: 'caso-1519',
      show_kiche: true,
    });
    // A save that sends only the switch leaves the options as they were.
    const off = await patch({ enabled: false });
    expect(off.mesoamerican).toEqual({
      enabled: false,
      correlation: 584285,
      aztec_alignment: 'caso-1519',
      school: null,
      show_kiche: true,
    });
    expect(off.explicit).toContain('mesoamerican.enabled'); // an explicit false is a value the person set
    expect(off.packs.map((x) => x.adapter)).not.toContain('mesoamerican');
    expect((await view()).mesoamerican).toEqual(off.mesoamerican);

    // The whole group at once, with `false` and nulls (a form's save), is one valid merge.
    const whole = await patch({
      enabled: false,
      correlation: null,
      aztec_alignment: null,
      school: null,
      show_kiche: false,
    });
    expect(whole.mesoamerican).toEqual({
      enabled: false,
      correlation: null,
      aztec_alignment: null,
      school: null,
      show_kiche: false,
    });
    expect(whole.explicit.filter((k) => k.startsWith('mesoamerican'))).toEqual([
      'mesoamerican.enabled',
      'mesoamerican.show_kiche',
    ]);
    expect(whole).toEqual(await view());
    // The other groups are untouched by it.
    expect(whole.ziwei).toEqual((await view()).ziwei);
    await patch({ enabled: null, show_kiche: null });
  });
});

describe('3. GET /api/methods lists the pack with its schools', () => {
  it('answers 200 and gives the mesoamerican pack its schools, default school and no presets', async () => {
    const res = await c.get('/api/methods');
    expect(res.status).toBe(200);
    const mine = ((await res.json()) as { items: MethodSummary[] }).items.find(
      (m) => m.id === 'mesoamerican-default',
    );
    expect(mine).toMatchObject({ adapter: 'mesoamerican', default_school: 'default' });
    expect(mine?.schools?.map((x) => x.id)).toEqual([
      'default',
      'thompson-584285',
      'martin-skidmore-584286',
      'akbal-set',
      'kan-set',
      'occult-same-tone', // R-3a4 (ADR-0133)
      'traditional-names',
    ]);
    expect(mine?.schools?.every((x) => x.name.length > 0)).toBe(true);
    expect(mine).not.toHaveProperty('presets');
  });
});

describe('4. GET /api/methods/:ref/data answers what the two selects need', () => {
  it('has the correlation rows (id, jdn, name, source) and the Aztec alignment rows (id, name, source)', async () => {
    const res = await c.get(`/api/methods/${REF}/data`);
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toMatch(/\.\/|packs\/|\/data\//); // no file reference, no path
    const { data } = JSON.parse(raw) as MethodDataView;
    const d = data as {
      correlations: { id: string; jdn: number; name: string; source: string | null }[];
      aztec_alignments: { id: string; name: string; source: string | null }[];
    };
    expect(d.correlations.map((x) => [x.id, x.jdn, x.name])).toEqual([
      ['c584283', 584283, '584283'],
      ['c584285', 584285, '584285'],
      ['c584286', 584286, '584286'],
    ]);
    expect(d.aztec_alignments.map((x) => x.id)).toEqual(['caso', 'caso-1519', 'follows-tzolkin']);
    for (const row of [...d.correlations, ...d.aztec_alignments]) {
      expect(row.name.length).toBeGreaterThan(0);
      expect(row.source?.length ?? 0).toBeGreaterThan(0); // every row cites its source
    }
    // Not the raw tables: no day sign or lord rows leave here.
    expect(Object.keys(data)).not.toEqual(expect.arrayContaining(['day_signs', 'lords']));
  });
});

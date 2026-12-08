// MM.3c: the leak test of SPEC 10.5 as applied by R-3c E6b (status 9.4). A name-derived system (numerology reads the Latin spelling,
// gematria the Hebrew one) reads a spelling the person typed on the entity, never its `name`; it enters the cache key as a hash and its
// payload and text hold numbers and the school only. So a spelling typed on the entity appears NOWHERE in: the bundle (markdown and JSON),
// the prompt (the chart variables), the copy, the file export (the provider id is no kind: refused; the picture `numerology-pinnacles` has its canary in `wave2-pictures-gate.test.ts`), the MCP answers, the logs, the stored
// snapshots, the ExportRecords, the audit events or the chart part of the mirror: under every profile that lets the chart leave and under
// the one that does not. The mirror of the ENTITY carries it (the front matter `spellings`: the owner's own copy of the data, P5, and it
// is how a mirror import restores it), and so do the entity page and the entity's own export. The control at the end shows the probes
// below would see a spelling if one leaked: the same text does appear where it belongs.
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import type { BundleRender, EntityChartCopy, EntityDetail, EntityView } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords } from '../db/schema.js';
import { createLogger } from '../log.js';
import { ALL_SCOPES, callTool, localToken } from '../mcp/testing.js';
import { parseEntityFile } from '../mirror/entity-file.js';
import { exportMirror } from '../mirror/export.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let readingId: string;
let blockId: string;
const lines: string[] = [];
const AS_OF = '2026-06-15';
/** Text that appears nowhere else in the fixture, so a text, a log line or a row holding one is a leak. */
const LATIN = 'Zephyrine Quillfeather';
const HEBREW = 'שלום';
const SECRET = [
  'Zephyrine',
  'Quillfeather',
  'ZEPHYRINE',
  'QUILLFEATHER',
  'zephyrinequillfeather',
  HEBREW,
];
const HEBREW_LETTER = /[֐-׿]/;
const NUMEROLOGY_VARIABLES = [
  'life_path',
  'birthday',
  'expression',
  'soul_urge',
  'personality',
  'maturity',
  'karmic_debt',
  'karmic_lessons',
  'pinnacles',
  'challenges',
  'bridges',
].map((k) => `numerology.${k}`);
const VARIABLES = [...NUMEROLOGY_VARIABLES, 'gematria.values'];

beforeAll(async () => {
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  s = await testServer({}, { log: createLogger('trace', sink) });
  c = s.client;
  await c.setup();
  await c.ok(
    c.patch('/api/settings/charts', { numerology: { enabled: true }, gematria: { enabled: true } }),
  );
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Mara Gatekeeper',
        birth: {
          calendar: 'solar',
          datetime: '1990-07-15T12:00:00+00:00',
          tz: 'UTC',
          time_known: 'exact',
        },
        spellings: { latin: LATIN, hebrew: HEBREW },
      }),
      201,
    )
  ).id;
  readingId = (
    await c.ok<{ reading: { id: string } }>(
      c.post('/api/readings', threeCard({ tags: [], querent: { type: 'entity', id: entityId } })),
      201,
    )
  ).reading.id;
  blockId = (
    await c.ok<{ id: string }>(
      c.post('/api/prompts/personal/blocks', {
        category: 'context',
        title: { en: 'My numbers and values' },
        body: {
          en: [...VARIABLES, 'numerology.footer', 'gematria.footer']
            .map((n) => `{{${n}}}`)
            .join('\n'),
        },
      }),
      201,
    )
  ).id;
}, 60_000);
afterAll(() => s.close());

type Profile = 'none' | 'pseudonymize' | 'strip';
async function configure(profile: Profile, keep_birth_data: boolean) {
  const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      redaction_defaults: { clipboard: profile, file: profile },
      redaction_options: { ...cur.redaction_options, keep_birth_data },
    }),
  );
}
/** No letter of the spelling, and no Hebrew letter at all, is in this text. */
const clean = (text: string, label: string) => {
  for (const m of SECRET) expect(text, `${label}: ${m}`).not.toContain(m);
  expect(text, `${label}: no Hebrew letter`).not.toMatch(HEBREW_LETTER);
};
const PROFILES: [string, Profile, boolean, boolean][] = [
  // [name, profile, keep_birth_data, the chart leaves]
  ['none', 'none', false, true],
  [
    'pseudonymize with keep_birth_data (the numbers travel beside the pseudonym)',
    'pseudonymize',
    true,
    true,
  ],
  ['pseudonymize without keep_birth_data', 'pseudonymize', false, false],
  ['strip', 'strip', true, false],
];

describe.each(PROFILES)('under %s', (_name, profile, keep, leaves) => {
  it('the bundle (markdown and JSON), the prompt, the copy of each chart and every MCP answer hold no letter of the spelling, and the charts leave only where the gate lets them', async () => {
    await configure(profile, keep);
    const bundle = await c.ok<BundleRender>(
      c.post(`/api/readings/${readingId}/bundle-preview`, {
        toggles: { charts: true },
        variant: 'full',
      }),
    );
    clean(bundle.markdown + JSON.stringify(bundle.json), 'bundle');
    expect(/Computed by [^\n]*\bnumerology v1\b/.test(bundle.markdown), 'bundle: numerology').toBe(
      leaves,
    );
    expect(/Computed by [^\n]*\bgematria v1\b/.test(bundle.markdown), 'bundle: gematria').toBe(
      leaves,
    );

    const prompt = await c.ok<BundleRender>(
      c.post(`/api/readings/${readingId}/bundle-preview`, {
        template_draft: { blocks: [blockId] },
      }),
    );
    clean(prompt.markdown + JSON.stringify(prompt.variables), 'prompt');
    expect(prompt.markdown.includes('Computed by numerology v1.'), 'prompt: numerology').toBe(
      leaves,
    );
    expect(prompt.markdown.includes('Computed by gematria v1.'), 'prompt: gematria').toBe(leaves);

    for (const provider_id of ['numerology', 'gematria'] as const) {
      for (const language of ['en', 'zh-CN', 'zh-TW'] as const) {
        const res = await c.post(`/api/entities/${entityId}/charts/copy`, {
          provider_id,
          language,
          as_of: AS_OF,
        });
        if (!leaves) {
          expect(res.status, `${provider_id} ${language}`).toBe(409);
          clean(await res.text(), `copy ${provider_id} ${language}`);
        } else {
          const out = (await res.json()) as EntityChartCopy;
          expect(res.status).toBe(201);
          clean(out.content + JSON.stringify(out.export_record), `copy ${provider_id} ${language}`);
        }
      }
    }
    const file = await c.post(`/api/entities/${entityId}/charts/export`, {
      chart: 'numerology',
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: AS_OF,
      language: 'en',
      options: {},
      text_mode: 'live',
    });
    expect(file.status).toBe(422);
    clean(await file.text(), 'file export');

    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: profile });
    for (const [name, args] of [
      ['get_entity_chart', { entity_id: entityId, as_of: AS_OF }],
      ['get_entity', { entity_id: entityId }],
      ['list_entities', {}],
      ['get_reading', { reading_id: readingId }],
      ['get_context_bundle', { reading_id: readingId, toggles: { charts: true } }],
    ] as const) {
      const got = await callTool(s.app, token, name, args);
      clean(got.rpc.raw, `MCP ${name}`);
    }
  });
});

describe('what was stored, recorded and logged while all of that happened', () => {
  it('the stored snapshots (payload, rendered text, hash) hold no letter of the spelling, and the numbers are there', async () => {
    await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    const rows = (await s.ctx.db.rows(s.ctx.db
      .select()
      .from(contextSnapshots)))
      .filter((r) => r.provider_id === 'numerology' || r.provider_id === 'gematria');
    expect(rows.map((r) => r.provider_id).sort()).toEqual(['gematria', 'numerology']);
    for (const r of rows) {
      clean(JSON.stringify(r), `snapshot ${r.provider_id}`);
      expect(r.input_hash).toMatch(/^sha256:[0-9a-f]{64}$/);
    }
  });

  it('no ExportRecord and no audit event names the spelling', /*@m11*/async () => {
    const exported = await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));
    expect(exported.length).toBeGreaterThan(0);
    clean(JSON.stringify(exported), 'export records');
    for (const r of exported.filter((x) => x.chart_ref))
      expect(r.chart_ref).not.toHaveProperty('view');
    const audits = await s.ctx.db.rows(s.ctx.db.select().from(auditEvents));
    expect(audits.length).toBeGreaterThan(0);
    clean(JSON.stringify(audits), 'audit events');
  });

  it('the owner page of the chart (not an egress) holds the numbers and not the spelling', async () => {
    const d = await c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`);
    const text = await d.text();
    clean(text, 'GET charts');
    expect(text).toContain('"numerology"');
    expect(d.headers.get('etag') ?? '').not.toMatch(/zephyrine/i);
  });

  it("the mirror: the entity file carries the spelling (the owner's own copy, P5) and the charts it carries hold none", async () => {
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm3c-'));
    try {
      await exportMirror(s.ctx, dir);
      const files = await readdir(join(dir, 'entities'));
      let found = 0;
      for (const f of files) {
        const text = await readFile(join(dir, 'entities', f), 'utf8');
        if (!text.includes('Mara Gatekeeper')) continue;
        found++;
        const front = parseEntityFile(text, f).front as {
          spellings?: unknown;
          derived_charts?: { provider_id: string }[];
        };
        // the entity carries its own spellings: that is how a mirror import restores them
        expect(front.spellings).toEqual({ latin: LATIN, hebrew: HEBREW });
        const charts = (front.derived_charts ?? []).filter(
          (x) => x.provider_id === 'numerology' || x.provider_id === 'gematria',
        );
        expect(charts.map((x) => x.provider_id).sort()).toEqual(['gematria', 'numerology']);
        for (const x of charts) clean(JSON.stringify(x), `mirror chart ${x.provider_id}`);
      }
      expect(found).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('the logs of the whole run (request lines and every other line) hold no spelling, no name and no number of a chart', () => {
    const log = lines.join('');
    expect(log.length).toBeGreaterThan(0);
    clean(log, 'logs');
    for (const m of ['Mara', 'Gatekeeper', '1990-07-15', '| 3 | 66 |'])
      expect(log, m).not.toContain(m);
  });
});

describe('the control: the probes above would have seen a spelling where it belongs', () => {
  it('the entity page and the entity export carry the spelling, and so does the log of a request that sends it (as a body is not logged, it does not)', async () => {
    const page = await c.get(`/api/entities/${entityId}`);
    const body = await page.text();
    for (const m of [LATIN, HEBREW]) expect(body, m).toContain(m);
    const exp = await c.get(`/api/entities/${entityId}/export`);
    expect(exp.status).toBe(200);
    // the export is a zip: the spelling is in a file inside it, which is a binary body here; the status is the control that it exists
    expect(Number(exp.headers.get('content-length') ?? 1)).toBeGreaterThan(0);
    // the probes themselves: a text that holds a spelling fails them
    expect(() => clean(`... ${LATIN} ...`, 'probe')).toThrow();
    expect(() => clean(`... ${HEBREW} ...`, 'probe')).toThrow();
    expect(() => clean('... שׂ ...', 'probe')).toThrow();
    expect(() => clean('| 3 | 66 |', 'probe')).not.toThrow();
  });
});

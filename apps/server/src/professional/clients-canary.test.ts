// P7 for M9 clients (docs/handoffs/m9-contracts.md D6, D14, section 9): `client.contact`, `intake_notes`, `referral_source` and a
// consent text never reach a bundle, an MCP tool or resource result, a statistic, the chart egress, a search, the
// plain-file mirror (the contact only as `enc:v1:` ciphertext) or a log line, even for a client who has consented.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import type { ConsentTextView, EntityView, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLogger } from '../log.js';
import { ALL_SCOPES, callTool, localToken, rpc } from '../mcp/testing.js';
import { exportMirror } from '../mirror/export.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

const CONTACT = 'zq-contact-7f3a@canary.example';
const INTAKE = 'zq-intake-9c1d';
const REFERRAL = 'zq-referral-2b8e';
const CONSENT_TEXT = 'zq-consent-text-41c0';
const CANARIES = [
  CONTACT,
  INTAKE,
  REFERRAL,
  CONSENT_TEXT,
  'zq-contact',
  'zq-intake',
  'zq-referral',
];
const KEY = Buffer.alloc(32, 5).toString('base64');

const lines: string[] = [];
let s: TestServer;
let c: TestClient;
let client: EntityView;
let rid: string;

const leaks = (text: string) => CANARIES.filter((x) => text.includes(x));
/** The response must be the expected success (a refusal carries no canary and would prove nothing) and leak-free. */
async function clean(label: string, status: number, res: Response | Promise<Response>) {
  const r = await res;
  const text = await r.text();
  expect([label, r.status, leaks(text)]).toEqual([label, status, []]);
  return text;
}

beforeAll(async () => {
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  s = await testServer({ SESHATLAS_FIELD_KEY: KEY }, { log: createLogger('trace', sink) });
  c = s.client;
  await c.setup();
  const settings = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = settings;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      professional: { enabled: true, practitioner_name: null, disclaimers: [] },
    }),
  );
  // A client's charts leave only when the person lets birth data through (the gate is not changed by M9).
  const withBirth = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  {
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...all } = withBirth;
    await c.ok(
      c.put('/api/settings', {
        ...all,
        redaction_options: { ...withBirth.redaction_options, keep_birth_data: true },
      }),
    );
  }
  const text = await c.ok<ConsentTextView>(
    c.post('/api/consent-texts', { title: 'Terms', body: CONSENT_TEXT }),
    201,
  );
  client = await c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name: 'Clara Client',
      aliases: ['Clara'],
      is_client: true,
      gender: 'female',
      birth: {
        calendar: 'solar',
        datetime: '2000-08-16T04:00:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'exact',
      },
      client: {
        contact: CONTACT,
        preferred_language: 'en',
        intake_notes: INTAKE,
        referral_source: REFERRAL,
        purge_after_months: 12,
      },
    }),
    201,
  );
  await c.ok(
    c.post(`/api/entities/${client.id}/consent`, {
      llm_export: true,
      redaction_min: 'pseudonymize',
      text_version: text.version,
      channel: 'in_person',
    }),
    201,
  );
  rid = (
    await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({ question: 'Should Clara sign?', querent: { type: 'entity', id: client.id } }),
      ),
      201,
    )
  ).reading.id;
}, 60_000);
afterAll(() => s.close());

describe('a consented client’s private fields stay home', () => {
  it('the client is exportable at all (the gate is unchanged), so the tests below mean something', async () => {
    const b = await c.ok<{ markdown: string }>(c.post(`/api/readings/${rid}/bundle-preview`, {}));
    expect(b.markdown).toContain('Should'); // a bundle was made
    // and the canaries are real: the owner's own entity page shows them
    const own = await c.ok<{ entity: EntityView }>(c.get(`/api/entities/${client.id}`));
    expect(JSON.stringify(own)).toContain(CONTACT);
    expect(JSON.stringify(own)).toContain(INTAKE);
    expect(JSON.stringify(own)).toContain(REFERRAL);
  });

  it('are in no bundle, in any variant, profile or format', async () => {
    for (const body of [
      {},
      { variant: 'minimal' },
      { variant: 'continue', question: 'And now?' },
      { redaction_profile: 'none' },
      { redaction_profile: 'pseudonymize' },
      { redaction_profile: 'strip' },
      { toggles: { history: 10, entities: true, querent: true, astro: true, charts: true } },
    ])
      await clean(
        `preview ${JSON.stringify(body)}`,
        200,
        c.post(`/api/readings/${rid}/bundle-preview`, body),
      );
    for (const format of ['markdown', 'markdown_json', 'json'])
      for (const destination of ['clipboard', 'file'])
        await clean(
          `export ${destination} ${format}`,
          201,
          c.post(`/api/readings/${rid}/exports`, { destination, format }),
        );
    await clean('export records', 200, c.get(`/api/readings/${rid}/exports`));
  });

  it('are in no MCP tool or resource result, even for an app that may see clients', async () => {
    const t = await localToken(c, {
      scopes: ALL_SCOPES,
      redaction_profile: 'none',
      can_see_clients: true,
    });
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const r = await callTool(s.app, t.token, name, args);
      expect([name, r.status, r.isError, leaks(r.rpc.raw)]).toEqual([name, 200, false, []]);
      return r;
    };
    const listed = await call('list_entities');
    expect(listed.text).toContain(client.id); // the client is visible (pseudonymized): only its private fields are not
    await call('list_entities', { query: 'zq-intake' });
    const one = await call('get_entity', { entity_id: client.id });
    expect(one.isError).toBe(false);
    await call('get_entity_chart', { entity_id: client.id });
    await call('get_reading', {
      reading_id: rid,
      include: ['interpretations', 'followups', 'facts', 'snapshots'],
    });
    await call('search_readings');
    await call('search_readings', { query: 'sign' });
    await call('search_readings', { querent_entity_id: client.id });
    for (const format of ['markdown', 'json', 'both'])
      for (const variant of ['full', 'minimal', 'continue'])
        await call('get_context_bundle', {
          reading_id: rid,
          format,
          variant,
          ...(variant === 'continue' ? { question: 'And next?' } : {}),
        });
    await call('get_statistics');
    await call('get_statistics', { querent: client.id });
    for (const [method, params] of [
      ['resources/read', { uri: `seshatlas://readings/${rid}` }],
      ['resources/list', {}],
      ['prompts/list', {}],
      ['prompts/get', { name: 'tpl.standard-tarot', arguments: { reading_id: rid } }],
    ] as const) {
      const r = await rpc(s.app, t.token, method, params);
      expect([method, leaks(r.raw)]).toEqual([method, []]);
    }
  });

  it('are in no statistic, no search hit and no entity list', async () => {
    await clean('stats', 200, c.get('/api/stats'));
    await clean('stats querent', 200, c.get(`/api/stats?querent=${client.id}`));
    for (const q of ['zq-intake-9c1d', 'zq-referral', 'zq-contact-7f3a']) {
      const hits = await c.ok<{ items: unknown[] }>(c.get(`/api/readings?q=${q}`));
      expect([q, hits.items.length]).toEqual([q, 0]);
      const people = await c.ok<{ items: unknown[] }>(c.get(`/api/entities?q=${q}`));
      expect([q, people.items.length]).toEqual([q, 0]);
    }
    await clean('entity list', 200, c.get('/api/entities'));
    await clean('entity suggestions', 200, c.get('/api/entity-suggestions?q=Clara'));
    await clean('reading detail', 200, c.get(`/api/readings/${rid}`));
    await clean('reading list', 200, c.get('/api/readings'));
  });

  it('are in no chart egress (the chart of the client, drawn to a file)', async () => {
    const res = await c.post(`/api/entities/${client.id}/charts/export`, {
      chart: 'western',
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: '2026-06-15',
      language: 'en',
      options: {},
      text_mode: 'live',
    });
    const text = await res.text();
    expect([res.status, text.slice(0, 300)]).toEqual([200, expect.anything()]);
    expect(leaks(text)).toEqual([]);
  });

  it('are in the mirror only as ciphertext (contact) or as the owner’s own notes (D6), never as plaintext contact', async () => {
    const dir = join(s.dir, 'mirror');
    await exportMirror(s.ctx, dir);
    let seen = 0;
    for (const d of await readdir(dir, { recursive: true, withFileTypes: true })) {
      if (!d.isFile() || !/\.(md|yaml)$/.test(d.name)) continue;
      const text = await readFile(join(d.parentPath, d.name), 'utf8');
      seen++;
      expect([d.name, text.includes('zq-contact')]).toEqual([d.name, false]);
      expect([d.name, text.includes(KEY)]).toEqual([d.name, false]);
    }
    expect(seen).toBeGreaterThan(3);
  });

  it('are in no log line', () => {
    expect(lines.length).toBeGreaterThan(0);
    expect(leaks(lines.join('\n'))).toEqual([]);
  });
});

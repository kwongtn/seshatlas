// sqlite-only: raw SQLite handle (sqliteClient)
// What leaves through MCP is on the record, and the record holds no content (P7, SPEC §10.5, §11.1): one
// ExportRecord per content-bearing response, one AuditEvent per call, nothing about the text in either, and
// no log line with a token, a question or a name.
import { Writable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { createLogger } from '../log.js';
import { connect } from '../oauth/testing.js';
import { T0, type TestServer, testServer } from '../test/harness.js';
import { buildWorld, CANARIES, EMAIL, errorCode, tokenFor, type World } from './fixtures-b.js';
import {
  auditRows,
  bundleHashOf,
  bytes,
  callTool,
  type ExportRow,
  exportRows,
  localToken,
  rpc,
  scopesExcept,
  sha256,
} from './testing.js';

const lines: string[] = [];
let srv: TestServer;
let w: World;
const owner = () => srv.client;
const QUESTION = 'Will Alexandra Quill take the job?';

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 }); // OAuth tokens expire against the wall clock too
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  srv = await testServer({}, { log: createLogger('trace', sink) });
  w = await buildWorld(srv);
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await srv.close();
});

interface Done {
  text: string;
  isError: boolean;
  status: number;
  /** Export rows this call added. */
  added: ExportRow[];
  addedAudit: Awaited<ReturnType<typeof auditRows>>;
}
async function run(token: string, name: string, args: Record<string, unknown> = {}): Promise<Done> {
  const e = (await exportRows(srv)).length;
  const a = (await auditRows(srv)).length;
  const r = await callTool(srv.app, token, name, args);
  return {
    ...r,
    added: (await exportRows(srv)).slice(e),
    addedAudit: (await auditRows(srv)).slice(a),
  };
}
const ids = (row: ExportRow) => (JSON.parse(row.entity_ids) as string[]).sort();

describe('ExportRecord per content-bearing call', () => {
  let c: { token: string; id: string };
  beforeAll(async () => {
    c = await tokenFor(srv, { redaction_profile: 'pseudonymize', name: 'Recorder' });
  });
  const dest = () => `mcp:${c.id}`;

  it('get_reading: the reading, its revision and entities, the hash and size of the exact response', async () => {
    const r = await run(c.token, 'get_reading', {
      reading_id: w.rAlex,
      include: ['interpretations', 'followups'],
    });
    expect(r.isError).toBe(false);
    expect(r.added).toHaveLength(1);
    const row = r.added[0] as ExportRow;
    expect(row).toMatchObject({
      reading_id: w.rAlex,
      reading_revision: 1,
      redaction_profile: 'pseudonymize',
      destination: dest(),
      variant: 'minimal',
      prompt_ref: null,
      bundle_hash: sha256(r.text),
      bytes: bytes(r.text),
    });
    expect(ids(row)).toEqual([w.alex.id]);
    // The context notes hold Chinese text: bytes are UTF-8 bytes, not characters.
    expect(bytes(r.text)).toBeGreaterThan([...r.text].length);
  });

  it('get_context_bundle: its own bundle_hash and prompt_ref, the variant asked, every format', async () => {
    for (const variant of ['full', 'minimal', 'continue'] as const)
      for (const format of ['markdown', 'json', 'both'] as const) {
        const r = await run(c.token, 'get_context_bundle', {
          reading_id: w.rAlex,
          variant,
          format,
          ...(variant === 'continue' ? { question: 'And then?' } : {}),
        });
        expect(r.added, `${variant} ${format}`).toHaveLength(1);
        const row = r.added[0] as ExportRow;
        expect(row.bundle_hash, `${variant} ${format}`).toBe(bundleHashOf(r.text));
        expect(row.bytes).toBe(bytes(r.text));
        expect(row).toMatchObject({
          reading_id: w.rAlex,
          reading_revision: 1,
          variant,
          redaction_profile: 'pseudonymize',
          destination: dest(),
        });
        expect(row.prompt_ref).toBeTruthy();
        expect(ids(row)).toContain(w.alex.id);
      }
  });

  it('prompts/get and the reading resource are bundles and are recorded as such', async () => {
    const before = (await exportRows(srv)).length;
    const p = await rpc(srv.app, c.token, 'prompts/get', {
      name: 'tpl.standard-tarot',
      arguments: { reading_id: w.rAlex },
    });
    expect(p.message?.error).toBeUndefined();
    const res = await rpc(srv.app, c.token, 'resources/read', {
      uri: `seshatlas://readings/${w.rAlex}`,
    });
    expect(res.message?.error).toBeUndefined();
    const added = (await exportRows(srv)).slice(before);
    expect(added).toHaveLength(2);
    for (const row of added)
      expect(row).toMatchObject({ reading_id: w.rAlex, destination: dest(), variant: 'full' });
    const audited = (await auditRows(srv)).slice(-2).map((a) => JSON.parse(a.details).tool);
    expect(audited).toEqual(['prompt:tpl.standard-tarot', 'resource:reading']);
  });

  it('multi-reading and entity tools: one record, no reading id, the entities they showed', async () => {
    const search = await run(c.token, 'search_readings', { limit: 50 });
    expect(search.added).toHaveLength(1);
    expect(search.added[0]).toMatchObject({
      reading_id: null,
      reading_revision: null,
      bundle_hash: sha256(search.text),
      bytes: bytes(search.text),
    });
    expect(ids(search.added[0] as ExportRow)).toEqual(expect.arrayContaining([w.alex.id]));
    const list = await run(c.token, 'list_entities');
    expect(list.added).toHaveLength(1);
    expect(list.added[0]).toMatchObject({
      reading_id: null,
      bundle_hash: sha256(list.text),
      bytes: bytes(list.text),
    });
    expect(ids(list.added[0] as ExportRow)).toEqual([w.alex.id, w.project.id].sort());
    const one = await run(c.token, 'get_entity', { entity_id: w.alex.id });
    expect(one.added).toHaveLength(1);
    // the project it links to is named in the response, so it is on record too (Clara is hidden)
    expect(ids(one.added[0] as ExportRow)).toEqual([w.alex.id, w.project.id].sort());
    expect(one.added[0]).toMatchObject({
      bundle_hash: sha256(one.text),
      bytes: bytes(one.text),
      variant: 'minimal',
      prompt_ref: null,
    });
    const stats = await run(c.token, 'get_statistics', { tags: ['career'] });
    expect(stats.added).toHaveLength(1);
    expect(ids(stats.added[0] as ExportRow)).toEqual([]);
    expect(stats.added[0]).toMatchObject({
      redaction_profile: 'pseudonymize',
      bundle_hash: sha256(stats.text),
    });
    const open = await run(c.token, 'list_open_predictions', { until: '2027-12-31T00:00:00Z' });
    expect(open.added).toHaveLength(1);
    expect(open.added[0]).toMatchObject({
      reading_id: null,
      bundle_hash: sha256(open.text),
      bytes: bytes(open.text),
    });
  });

  it('get_entity_chart is recorded when it is given out (profile none)', async () => {
    const n = await tokenFor(srv, { redaction_profile: 'none' });
    const r = await run(n.token, 'get_entity_chart', { entity_id: w.alex.id });
    expect(r.isError).toBe(false);
    expect(r.added).toHaveLength(1);
    expect(r.added[0]).toMatchObject({
      redaction_profile: 'none',
      destination: `mcp:${n.id}`,
      bundle_hash: sha256(r.text),
      bytes: bytes(r.text),
    });
  });

  it('pack tools, the policy, astro context and add_interpretation record nothing', async () => {
    for (const [name, args] of [
      ['get_policy', {}],
      ['list_decks', {}],
      ['get_deck', { deck_id: 'rws-1909' }],
      ['get_card', { canonical: 'tarot:major:18' }],
      ['list_spreads', {}],
      ['get_spread', { spread_id: 'three-card' }],
      ['get_astro_context', { datetime: '2026-10-31T17:48:00+08:00', tz: 'Asia/Kuala_Lumpur' }],
      ['search_readings', { query: 'nothingmatchesthis' }],
    ] as const) {
      const r = await run(c.token, name, args as never);
      expect(r.isError, name).toBe(false);
      expect(r.added, name).toEqual([]);
      expect(r.addedAudit, name).toHaveLength(1); // ... but the call itself is audited
    }
    const wr = await tokenFor(srv, { scopes: ['interpretations:write'] });
    const add = await run(wr.token, 'add_interpretation', {
      reading_id: w.rAlex,
      body_markdown: 'A pending text.',
      author: { provider: 'anthropic', model: 'm' },
    });
    expect(add.isError).toBe(false);
    expect(add.added).toEqual([]);
    for (const uri of ['seshatlas://decks/rws-1909', 'seshatlas://spreads/three-card']) {
      const before = (await exportRows(srv)).length;
      const res = await rpc(srv.app, c.token, 'resources/read', { uri });
      expect(res.message?.error, uri).toBeUndefined();
      expect((await exportRows(srv)).length, uri).toBe(before);
    }
  });

  it('the person sees the records on the reading: GET /api/readings/:id/exports', async () => {
    const mine = (await exportRows(srv)).filter(
      (r) => r.destination === dest() && r.reading_id === w.rAlex,
    );
    expect(mine.length).toBeGreaterThanOrEqual(11);
    const listed = await owner().ok<
      {
        id: string;
        destination: string;
        redaction_profile: string;
        bytes: number;
        bundle_hash: string;
        entity_ids: string[];
      }[]
    >(owner().get(`/api/readings/${w.rAlex}/exports`));
    for (const row of mine) {
      const view = listed.find((l) => l.id === row.id);
      expect(view, row.id).toMatchObject({
        destination: dest(),
        redaction_profile: 'pseudonymize',
        bytes: row.bytes,
        bundle_hash: row.bundle_hash,
      });
    }
    // The entity's page lists them too ("what left the system").
    const page = await owner().ok<{ left_system: { exports: { id: string }[] } }>(
      owner().get(`/api/entities/${w.alex.id}`),
    );
    expect(page.left_system.exports.map((e) => e.id)).toEqual(
      expect.arrayContaining(mine.map((m) => m.id)),
    );
  });

  it('the profile recorded is the effective one: the consent floor raises it, and so do the entity ids', async () => {
    const seer = await tokenFor(srv, { redaction_profile: 'none', can_see_clients: true });
    await owner().ok(
      owner().post(`/api/entities/${w.clara.id}/consent`, {
        llm_export: true,
        redaction_min: 'strip',
      }),
      201,
    );
    try {
      const r = await run(seer.token, 'get_context_bundle', { reading_id: w.rClara });
      expect(r.isError).toBe(false);
      expect(r.added[0]).toMatchObject({
        redaction_profile: 'strip',
        destination: `mcp:${seer.id}`,
        reading_id: w.rClara,
      });
      expect(ids(r.added[0] as ExportRow)).toEqual(expect.arrayContaining([w.clara.id]));
      const g = await run(seer.token, 'get_reading', { reading_id: w.rClara });
      expect(g.added[0]).toMatchObject({ redaction_profile: 'strip' });
    } finally {
      await owner().ok(
        owner().post(`/api/entities/${w.clara.id}/consent`, { llm_export: false }),
        201,
      );
    }
  });
});

describe('failed calls: no ExportRecord, one AuditEvent', () => {
  it('NOT_FOUND, CONSENT_REQUIRED, INVALID_ARGUMENT and UNAVAILABLE are audited with their code and carry no content', async () => {
    const pseudo = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    const seer = await tokenFor(srv, { redaction_profile: 'none', can_see_clients: true });
    const cases = [
      [pseudo, 'get_reading', { reading_id: '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e' }, 'NOT_FOUND'],
      [pseudo, 'get_reading', { reading_id: w.rClara }, 'NOT_FOUND'], // a client reading: hidden
      [pseudo, 'get_entity', { entity_id: w.zed.id }, 'NOT_FOUND'],
      [seer, 'get_reading', { reading_id: w.rClara }, 'CONSENT_REQUIRED'],
      [seer, 'get_context_bundle', { reading_id: w.rClara }, 'CONSENT_REQUIRED'],
      [seer, 'get_entity', { entity_id: w.clara.id }, 'CONSENT_REQUIRED'],
      [
        pseudo,
        'get_context_bundle',
        { reading_id: w.rAlex, variant: 'history' },
        'INVALID_ARGUMENT',
      ],
      [
        pseudo,
        'get_astro_context',
        { datetime: '2026-10-31T17:48:00+08:00', tz: 'Europe/London' },
        'INVALID_ARGUMENT',
      ],
      [pseudo, 'get_entity_chart', { entity_id: w.alex.id }, 'UNAVAILABLE'],
    ] as const;
    for (const [t, name, args, code] of cases) {
      const r = await run(t.token, name, args as never);
      expect(r.isError, `${name} ${code}`).toBe(true);
      expect(errorCode(r.text), `${name} ${code}`).toBe(code);
      expect(r.added, `${name} ${code}`).toEqual([]);
      expect(r.addedAudit, `${name} ${code}`).toHaveLength(1);
      const a = r.addedAudit[0];
      expect(a).toMatchObject({ actor: `mcp:${t.id}`, action: 'mcp.tool_call' });
      expect(JSON.parse(a?.details ?? '{}')).toMatchObject({ tool: name, result: code });
      expect(a?.details).not.toContain('export_record_id');
    }
  });

  it('FORBIDDEN: a call without the scope is refused (403) and is audited as FORBIDDEN', async () => {
    const t = await tokenFor(srv, { scopes: scopesExcept('stats:read') });
    const e = (await exportRows(srv)).length;
    const a = (await auditRows(srv)).length;
    const r = await callTool(srv.app, t.token, 'get_statistics', {});
    expect(r.status).toBe(403);
    expect(r.text).toBe('');
    expect((await exportRows(srv)).length).toBe(e);
    // Every call is audited (ADR-0022), also the refused one: the person sees an app probing for a scope.
    const rows = (await auditRows(srv)).slice(a);
    expect(rows.map((x) => JSON.parse(x.details))).toEqual([
      { tool: 'get_statistics', result: 'FORBIDDEN', missing: ['stats:read'] },
    ]);
  });

  it('a call the SDK rejects for its arguments reaches no data (no export)', async () => {
    const t = await tokenFor(srv);
    const e = (await exportRows(srv)).length;
    const r = await callTool(srv.app, t.token, 'get_reading', {
      reading_id: w.rAlex,
      include: ['nope'],
    });
    expect(r.isError).toBe(true);
    expect((await exportRows(srv)).length).toBe(e);
    expect(r.text).not.toContain(QUESTION);
  });
});

describe('the record holds no content', () => {
  it('audit details and export rows hold ids, names of tools, codes, hashes and sizes only', async () => {
    const audits = await auditRows(srv);
    const exports = await exportRows(srv);
    expect(audits.length).toBeGreaterThan(30);
    expect(exports.length).toBeGreaterThan(15);
    const allowed = new Set([
      'tool',
      'result',
      'ids',
      'export_record_id',
      'reading_id',
      'pending',
      'missing',
    ]);
    for (const a of audits) {
      expect(a.action).toBe('mcp.tool_call');
      expect(a.actor).toMatch(/^mcp:mcp_/);
      const d = JSON.parse(a.details) as Record<string, unknown>;
      expect(
        Object.keys(d).filter((k) => !allowed.has(k)),
        JSON.stringify(d),
      ).toEqual([]);
      expect(typeof d.tool).toBe('string');
      expect(typeof d.result).toBe('string');
    }
    const dump = JSON.stringify([audits, exports]);
    for (const needle of [
      QUESTION,
      'job?',
      'stubborn',
      'Lexi thinks',
      'written offer',
      EMAIL,
      '345 6789',
      ...CANARIES,
    ])
      expect(dump.toLowerCase(), needle).not.toContain(needle.toLowerCase());
    // The export record links to its audit event, not the other way round for content.
    const linked = audits
      .map((a) => (JSON.parse(a.details) as { export_record_id?: string }).export_record_id)
      .filter(Boolean);
    expect(linked.length).toBeGreaterThan(10);
    expect(new Set(linked).size).toBe(linked.length); // one record per call
    for (const id of linked)
      expect(
        exports.some((e) => e.id === id),
        String(id),
      ).toBe(true);
  });

  it('every export record of an app names its destination', async () => {
    for (const row of (await exportRows(srv)).filter((r) => r.destination.startsWith('mcp:')))
      expect(row.destination).toMatch(/^mcp:mcp_[A-Za-z0-9_-]{22}$/);
  });
});

describe('GET /api/audit-events', () => {
  it('lists the app calls by actor prefix, exact actor, action and target type', async () => {
    const all = await owner().ok<{
      items: {
        actor: string;
        action: string;
        target_type: string;
        details: Record<string, unknown>;
      }[];
      next_cursor: string | null;
    }>(owner().get('/api/audit-events?actor=mcp:&limit=200'));
    expect(all.items.length).toBeGreaterThan(30);
    for (const i of all.items) {
      expect(i.actor.startsWith('mcp:')).toBe(true);
      expect(i.action).toBe('mcp.tool_call');
      expect(typeof i.details.tool).toBe('string');
    }
    const one = (await auditRows(srv))[0] as { actor: string };
    const exact = await owner().ok<{ items: { actor: string }[] }>(
      owner().get(`/api/audit-events?actor=${encodeURIComponent(one.actor)}&limit=200`),
    );
    expect(exact.items.length).toBeGreaterThan(0);
    expect(new Set(exact.items.map((i) => i.actor))).toEqual(new Set([one.actor]));
    const byAction = await owner().ok<{ items: { action: string }[] }>(
      owner().get('/api/audit-events?action=mcp.tool_call&limit=200'),
    );
    expect(byAction.items.every((i) => i.action === 'mcp.tool_call')).toBe(true);
    const byType = await owner().ok<{ items: { target_type: string }[] }>(
      owner().get('/api/audit-events?actor=mcp:&target_type=entity&limit=200'),
    );
    expect(byType.items.length).toBeGreaterThan(0);
    expect(byType.items.every((i) => i.target_type === 'entity')).toBe(true);
    const none = await owner().ok<{ items: unknown[] }>(
      owner().get('/api/audit-events?actor=mcp:&target_type=nothing'),
    );
    expect(none.items).toEqual([]);
    // The prefix is not a pattern: `%` and `_` match nothing special.
    const pattern = await owner().ok<{ items: unknown[] }>(
      owner().get('/api/audit-events?actor=mc%25:'),
    );
    expect(pattern.items).toEqual([]);
    // The person's own events are there without a filter, and not under `mcp:`.
    const mine = await owner().ok<{ items: { actor: string }[] }>(
      owner().get('/api/audit-events?actor=user&limit=200'),
    );
    expect(mine.items.every((i) => i.actor === 'user')).toBe(true);
  });

  it('pages with limit and cursor, without duplicates or gaps, newest first', async () => {
    srv.advance(1000); // give the next calls different timestamps
    const t = await tokenFor(srv);
    for (let i = 0; i < 12; i++) {
      await callTool(srv.app, t.token, 'get_policy');
      if (i % 3 === 0) srv.advance(1000);
    }
    const seen: { id: string; created_at: string }[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const q: string = `/api/audit-events?actor=mcp:&limit=7${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const page = await owner().ok<{
        items: { id: string; created_at: string }[];
        next_cursor: string | null;
      }>(owner().get(q));
      expect(page.items.length).toBeLessThanOrEqual(7);
      seen.push(...page.items);
      cursor = page.next_cursor;
      pages++;
    } while (cursor && pages < 100);
    expect(cursor).toBeNull();
    expect(pages).toBeGreaterThan(5);
    expect(new Set(seen.map((s) => s.id)).size).toBe(seen.length);
    expect(seen.length).toBe((await auditRows(srv)).length);
    const stamps = seen.map((s) => s.created_at);
    expect([...stamps].sort().reverse()).toEqual(stamps);
    // Validation: limit is bounded, a forged cursor is a plain 4xx.
    expect((await owner().get('/api/audit-events?limit=0')).status).toBe(422);
    expect((await owner().get('/api/audit-events?limit=201')).status).toBe(422);
    expect((await owner().get('/api/audit-events?cursor=not-a-cursor')).status).toBe(400);
  });
});

describe('logs', () => {
  it('hold no token, question, name or passphrase through a whole session', async () => {
    lines.length = 0;
    const secrets: string[] = [];
    const local = await localToken(owner(), {
      scopes: ['readings:read', 'entities:read', 'interpretations:write'],
      redaction_profile: 'none',
    });
    secrets.push(local.token);
    const oauth = await connect(srv, owner(), {
      name: 'Log Session',
      approve: {
        decision: 'approve',
        scopes: ['readings:read', 'entities:read', 'interpretations:write'],
        redaction_profile: 'none',
        can_see_clients: false,
      },
    });
    secrets.push(oauth.access_token, oauth.refresh_token, oauth.code, oauth.verifier);
    for (const token of [local.token, oauth.access_token]) {
      await callTool(srv.app, token, 'get_reading', {
        reading_id: w.rAlex,
        include: ['interpretations'],
      });
      await callTool(srv.app, token, 'search_readings', { query: 'Alexandra' });
      await callTool(srv.app, token, 'get_context_bundle', {
        reading_id: w.rAlex,
        variant: 'continue',
        question: 'What did Alexandra Quill mean?',
      });
      await callTool(srv.app, token, 'get_reading', { reading_id: w.rClara }); // NOT_FOUND
      await callTool(srv.app, token, 'get_statistics', {}); // 403: no scope
      await callTool(srv.app, token, 'add_interpretation', {
        reading_id: w.rAlex,
        body_markdown: 'Alexandra Quill should call Clara on +60 12 345 6789.',
        author: { provider: 'anthropic', model: 'claude-test-1' },
      });
    }
    // Failures at the door: a wrong token, a token for another resource, a broken body, a bad method.
    await callTool(srv.app, 'mcp_not_a_token_Alexandra', 'get_policy');
    await srv.app.request('/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        host: 'localhost',
        authorization: `Bearer ${local.token}`,
      },
      body: '{"jsonrpc": "2.0", "method": "tools/call", "params": {"name": "get_reading", "arguments": {"reading_id": "Alexandra Quill',
    });
    await rpc(srv.app, local.token, 'no/such-method', { query: 'Alexandra Quill' });
    await srv.app.request('/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&client_id=${oauth.client_id}&refresh_token=${oauth.refresh_token}`,
    });
    await srv.app.request('/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&client_id=${oauth.client_id}&refresh_token=stolen-${oauth.refresh_token}`,
    });
    // A stored value that cannot be read: the server fails, and the log may say so but not what was stored.
    const row = sqliteClient(srv.ctx.db)
      .prepare(
        "SELECT id FROM interpretations WHERE reading_id = ? AND status = 'accepted' LIMIT 1",
      )
      .get(w.rAlex) as { id: string };
    sqliteClient(srv.ctx.db)
      .prepare('UPDATE interpretations SET structured = ? WHERE id = ?')
      .run('{"summary": "Alexandra Quill is {broken', row.id);
    const broken = await callTool(srv.app, local.token, 'get_reading', {
      reading_id: w.rAlex,
      include: ['interpretations'],
    });
    expect(broken.isError).toBe(true);
    expect(errorCode(broken.text)).toBe('INTERNAL');
    expect(broken.text).not.toMatch(/Alexandra|Quill/);
    // The owner revokes the app; its token is refused afterwards.
    await owner().ok(owner().post(`/api/connected-apps/${local.id}/revoke`, {}));
    await callTool(srv.app, local.token, 'get_policy');
    const log = lines.join('');
    expect(log).toContain('mcp tool failed'); // the log is not empty: the failure above was logged
    for (const secret of secrets) expect(log, secret.slice(0, 12)).not.toContain(secret);
    expect(log).not.toMatch(/Bearer\s/i);
    expect(log).not.toMatch(/mcp_[A-Za-z0-9_-]{30,}/); // no token-shaped string
    for (const needle of [
      QUESTION,
      'Alexandra',
      'Quill',
      'Lexi',
      'Clara',
      EMAIL,
      '345 6789',
      'stubborn',
      'What did',
      'correct horse battery staple',
    ])
      expect(log.toLowerCase(), needle).not.toContain(needle.toLowerCase());
  });
});

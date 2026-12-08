// sqlite-only: raw SQLite handle (sqliteClient)
// Bugs the first test pass found in the MCP server (ADR-0022). Each test failed before its fix.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestServer, testServer } from '../test/harness.js';
import { buildWorld, call, errorCode, leak, tokenFor, type World } from './fixtures-b.js';
import { hostAllowed } from './http.js';

let srv: TestServer;
let w: World;

beforeAll(async () => {
  srv = await testServer();
  w = await buildWorld(srv);
});
afterAll(() => srv.close());

describe('add_interpretation uses the same gate as every read', () => {
  it('refuses a reading that names a client who has not consented, even for an app that may see clients', async () => {
    const t = await tokenFor(srv, { can_see_clients: true });
    const body = 'A careful reading.';
    const author = { provider: 'anthropic', model: 'm1' };
    const r = await call(srv, t.token, 'add_interpretation', {
      reading_id: w.rClara,
      body_markdown: body,
      author,
    });
    expect(errorCode(r.text)).toBe('CONSENT_REQUIRED');
    // Nothing was queued.
    const n = sqliteClient(srv.ctx.db)
      .prepare("SELECT count(*) AS n FROM interpretations WHERE channel = 'mcp'")
      .get() as { n: number };
    expect(n.n).toBe(0);
  });

  it('answers NOT_FOUND for an app that may not see clients at all', async () => {
    const t = await tokenFor(srv);
    const r = await call(srv, t.token, 'add_interpretation', {
      reading_id: w.rClara,
      body_markdown: 'x',
      author: { provider: 'anthropic', model: 'm1' },
    });
    expect(errorCode(r.text)).toBe('NOT_FOUND');
  });
});

describe('links between entities respect the consent gate', () => {
  it('does not name an unconsented client (nor its note) through another entity, under profile none', async () => {
    const t = await tokenFor(srv, { redaction_profile: 'none', can_see_clients: true });
    const r = await call(srv, t.token, 'get_entity', { entity_id: w.alex.id });
    expect(r.text).toContain('leads'); // the project link is still there
    expect(r.text).not.toMatch(/Clara/i);
    expect(r.text).not.toContain('advises');
    const list = await call(srv, t.token, 'list_entities', {});
    expect(list.text).not.toMatch(/Clara Client pays/i);
  });

  it('records the entities a response named through links in the ExportRecord', async () => {
    const t = await tokenFor(srv, { redaction_profile: 'none' });
    await call(srv, t.token, 'get_entity', { entity_id: w.alex.id });
    const row = sqliteClient(srv.ctx.db)
      .prepare(
        'SELECT entity_ids FROM export_records WHERE destination = ? ORDER BY created_at DESC, id DESC LIMIT 1',
      )
      .get(`mcp:${t.id}`) as { entity_ids: string };
    expect(JSON.parse(row.entity_ids)).toEqual([w.alex.id, w.project.id].sort());
  });
});

describe('the Host header must be exactly host[:port]', () => {
  const ok = (h: string | undefined) => hostAllowed(srv.ctx, h);
  it('accepts loopback names, real IP literals and ports in range', () => {
    for (const h of ['localhost', 'localhost:8787', '127.0.0.1:8731', '[::1]:8731', '10.0.0.5'])
      expect(ok(h), h).toBe(true);
  });
  it('refuses userinfo, paths, queries, bad octets, bad ports and other names', () => {
    for (const h of [
      undefined,
      '',
      'evil.example',
      'evil.example@localhost',
      'localhost/evil',
      'localhost?x',
      'localhost#x',
      'localhost:99999',
      'localhost:',
      '999.999.999.999',
      '256.1.1.1',
      'local host',
      'localhost\r\nX: y',
    ])
      expect(ok(h), String(h)).toBe(false);
  });
});

describe('statistics: a tag filter is no name oracle', () => {
  it('matches tags as the client sees them, not as stored', async () => {
    const t = await tokenFor(srv); // pseudonymize
    // Alexandra Quill is a tag on a reading (fixtures); the real name finds nothing, the pseudonym does.
    const real = await call(srv, t.token, 'get_statistics', { tags: ['Alexandra Quill'] });
    const pseudo = await call(srv, t.token, 'get_statistics', {
      tags: [w.alex.pseudonym ?? 'Person A'],
    });
    expect(JSON.parse(real.text).readings).toBe(0);
    expect(JSON.parse(pseudo.text).readings).toBeGreaterThan(0);
    expect(leak(real.text)).toBeUndefined();
    expect(leak(pseudo.text)).toBeUndefined();
  });
});

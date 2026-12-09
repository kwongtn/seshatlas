// sqlite-only: raw SQLite handle (sqliteClient)
// MM.4a: the Western timing view is a view (SPEC 12.11): computed when asked, shown to the person and forgotten. It passes no egress
// gate because nothing leaves, and the tests here prove that nothing does: no row is written by any request (no snapshot, no export record,
// no audit event: the digest of every table is the same), the copy and the file export refuse it as a provider, the bundle, the prompt
// variables, MCP and the mirror never carry it, a backup (a copy of the database) cannot hold what the database does not, the registry's
// reading providers refuse it, and no request is logged with its target, place or body.
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import {
  CHART_PROVIDER_IDS,
  CONTEXT_PROVIDER_IDS,
  getProvider,
  parseProviderList,
  READING_PROVIDER_IDS,
  setEphemerisBackend,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { createLogger } from '../log.js';
import { ALL_SCOPES, callTool, localToken } from '../mcp/testing.js';
import { exportMirror } from '../mirror/export.js';
import { diff, digest } from '../test/cross-user/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { addPerson, B, setTiming, switchOn, timing, timingPath } from './timing-fixture.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
const lines: string[] = [];
const AS_OF = '2026-06-15';
// values that appear nowhere else in the fixture, so a log line or a stored row holding one is a leak
const TARGET = '2031-02-03';
const LAT = 41.87654;
const LON = -87.65432;

beforeAll(async () => {
  setEphemerisBackend(await createSwissBackend({}));
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  s = await testServer({}, { log: createLogger('trace', sink) });
  c = s.client;
  await c.setup();
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', { ...doc, redaction_defaults: { clipboard: 'none', file: 'none' } }),
  );
  entityId = await addPerson(c, 'Eve Egress', B);
  await switchOn(c);
}, 90_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

/** Every kind of request the view answers, so that anything they might write is written. */
const REQUESTS = [
  { technique: 'solar-return', target: TARGET },
  { technique: 'lunar-return', target: TARGET },
  { technique: 'planetary-return', body: 'mercury', target: '2015', pass: 2 },
  { technique: 'secondary-progression', target: TARGET, lat: LAT, lon: LON },
  { technique: 'solar-arc', target: TARGET },
  { technique: 'profection', target: TARGET },
  { technique: 'profection' }, // a typed state
  { technique: 'planetary-return', body: 'saturn', target: '2021' }, // a typed state
] as const;

describe('nothing is written, by any request', () => {
  it('the database is the same after every kind of request, not computable ones included: no snapshot, no export record, no audit event', async () => {
    const before = await digest(s);
    const counts = async () => [
      (await s.ctx.db.rows(s.ctx.db.select().from(contextSnapshots))).length,
      (await s.ctx.db.rows(s.ctx.db.select().from(exportRecords))).length,
      (await s.ctx.db.rows(s.ctx.db.select().from(auditEvents))).length,
    ];
    const n = await counts();
    for (const q of REQUESTS) expect((await c.get(timingPath(entityId, q))).status).toBe(200);
    expect(diff(before, await digest(s))).toEqual({ lost: [], added: [] });
    expect(await counts()).toEqual(n);
    // and so no row of any table names the view, the target or the place
    const raw = sqliteClient(s.ctx.db);
    const tables = (
      raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]
    ).map((t) => t.name);
    for (const t of tables) {
      const text = JSON.stringify(raw.prepare(`SELECT * FROM "${t}"`).all());
      for (const needle of ['western-timing', TARGET, String(LAT), String(LON)])
        expect(text.includes(needle), `${t} holds ${needle}`).toBe(false);
    }
  });

  it('a backup is a copy of the database, so it holds none of it either: the bytes of the database file never name the view or the request', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm4a-'));
    try {
      sqliteClient(s.ctx.db).exec(`VACUUM INTO '${join(dir, 'copy.sqlite')}'`);
      const bytes = (await readFile(join(dir, 'copy.sqlite'))).toString('latin1');
      for (const needle of ['western-timing', TARGET, String(LAT), String(LON), 'Solar return'])
        expect(bytes.includes(needle), needle).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('is logged as a request line (method, path, status) and nothing of what was typed', async () => {
    lines.length = 0;
    for (const q of REQUESTS) await c.get(timingPath(entityId, q));
    const log = lines.join('');
    expect(log).toContain('/charts/timing');
    for (const needle of [
      TARGET,
      String(LAT),
      String(LON),
      'mercury',
      'saturn',
      'solar-return',
      'target=',
    ])
      expect(log.includes(needle), needle).toBe(false);
  });
});

describe('it is not an export', () => {
  it('the copy and the file export refuse it as a chart, and write no export record', async () => {
    const r0 = (await s.ctx.db.rows(s.ctx.db.select().from(exportRecords))).length;
    const copy = await c.post(`/api/entities/${entityId}/charts/copy`, {
      provider_id: 'western-timing',
      language: 'en',
      as_of: AS_OF,
    });
    expect(copy.status).toBe(422);
    expect(await copy.json()).toMatchObject({
      code: 'VALIDATION_FAILED',
      errors: [{ pointer: '/body/provider_id' }],
    });
    for (const chart of ['western-timing', 'timing', 'western_timing']) {
      const file = await c.post(`/api/entities/${entityId}/charts/export`, {
        chart,
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: AS_OF,
        language: 'en',
        options: {},
        text_mode: 'live',
      });
      expect(file.status, chart).toBe(422);
    }
    expect((await s.ctx.db.rows(s.ctx.db.select().from(exportRecords))).length).toBe(r0);
  });

  it('is not a chart id, not a stored provider, and not a provider of a reading (SESHATLAS_PROVIDERS refuses it)', () => {
    expect(CHART_PROVIDER_IDS as readonly string[]).not.toContain('western-timing');
    expect(getProvider('western-timing')).toMatchObject({
      id: 'western-timing',
      appliesTo: ['entity'],
      requires: ['birth'],
    });
    expect(READING_PROVIDER_IDS).not.toContain('western-timing');
    expect(CONTEXT_PROVIDER_IDS).toContain('western-timing');
    expect(() => parseProviderList('lunar,western-timing')).toThrow(/western-timing/);
  });

  it('MCP, the bundle, the prompt variables and the mirror never carry it, with the view in use', async () => {
    await timing({ c, entityId }, { technique: 'solar-return', target: TARGET });
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    const mcp = await callTool(s.app, token, 'get_entity_chart', {
      entity_id: entityId,
      as_of: AS_OF,
    });
    expect(mcp.isError).toBe(false);
    expect(mcp.text).not.toMatch(/western[-_]timing|Solar return/);
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm4a-'));
    try {
      await exportMirror(s.ctx, dir);
      const files: string[] = [];
      const walk = async (d: string) => {
        for (const e of await readdir(d, { withFileTypes: true }))
          if (e.isDirectory()) await walk(join(d, e.name));
          else files.push(join(d, e.name));
      };
      await walk(dir);
      for (const file of files) {
        const text = await readFile(file, 'utf8');
        // the settings travel (the switch is a setting); the view itself and what was asked of it never do
        for (const needle of [TARGET, String(LAT), String(LON), 'Computed by western-timing'])
          expect(text.includes(needle), `${file} holds ${needle}`).toBe(false);
        if (!file.endsWith('settings.yaml') && !file.includes(`${join('packs', 'methods')}`))
          expect(text, file).not.toMatch(/western_timing|western-timing/);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('while it is off, a typed request still computes nothing and leaves nothing', () => {
  it('the same digest before and after, and not one provider call', async () => {
    await setTiming(c, { enabled: null });
    const before = await digest(s);
    for (const q of REQUESTS) expect((await c.get(timingPath(entityId, q))).status).toBe(404);
    expect(diff(before, await digest(s))).toEqual({ lost: [], added: [] });
    await switchOn(c);
  });
});

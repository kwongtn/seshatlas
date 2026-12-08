// sqlite-only: raw SQLite handle (sqliteClient)
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type BackupStatus, CSRF_HEADER, Problem } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { sqliteClient } from '../db/sqlite.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
});
afterEach(() => s.close());

async function putSettings(c: TestClient, patch: Record<string, unknown>) {
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _f, providers: _p, updated_at: _u, ...rest } = cur;
  return c.ok(c.put('/api/settings', { ...rest, ...patch }));
}
const status = (c: TestClient) => c.ok<BackupStatus>(c.get('/api/backups'));
const mode = async (p: string) => (await stat(p)).mode & 0o777;

describe('POST /api/backups/run and GET /api/backups', () => {
  test('needs a session and the CSRF token, and answers in problem+json', async () => {
    const anon = await s.app.request('/api/backups');
    expect(anon.status).toBe(401);
    expect(Problem.parse(await anon.json()).code).toBe('UNAUTHENTICATED');
    await s.client.setup();
    expect((await s.client.get('/api/backups')).status).toBe(200);
    const noCsrf = await s.client.post('/api/backups/run', undefined, { noCsrf: true });
    expect(noCsrf.status).toBe(403);
    expect(Problem.parse(await noCsrf.json()).code).toBe('CSRF_FAILED');
    const cross = await s.client.post('/api/backups/run', undefined, {
      headers: {
        origin: 'https://evil.example',
        'sec-fetch-site': 'cross-site',
        [CSRF_HEADER]: s.client.csrf ?? '',
      },
    });
    expect(cross.status).toBe(403);
    expect(await readdir(s.ctx.paths.backups).catch(() => [])).toEqual([]);
  });

  test('writes an archive (0600 in a 0700 folder) and lists it; the audit log has the run, no content', async () => {
    const c = s.client;
    await c.setup();
    const before = await status(c);
    expect(before).toMatchObject({
      enabled: true,
      time: '03:30',
      keep: 7,
      tz: 'Asia/Kuala_Lumpur',
      encrypted: false,
      backup: null,
      mirror: null,
      items: [],
    });
    expect(before.next_run_at).toBe('2026-11-01T03:30:00+08:00');

    const run = await c.ok<{ name: string; bytes: number; encrypted: boolean; pruned: number }>(
      c.post('/api/backups/run'),
      201,
    );
    expect(run).toMatchObject({ encrypted: false, pruned: 0 });
    expect(run.name).toBe('seshatlas-backup-20261031T094800Z.tar.gz');
    expect(await mode(s.ctx.paths.backups)).toBe(0o700);
    expect(await mode(join(s.ctx.paths.backups, run.name))).toBe(0o600);

    const after = await status(c);
    expect(after.items).toEqual([
      {
        name: run.name,
        bytes: run.bytes,
        created_at: '2026-10-31T17:48:00+08:00',
        encrypted: false,
      },
    ]);
    expect(after.backup).toEqual({
      at: expect.any(String),
      ok: true,
      trigger: 'manual',
      bytes: run.bytes,
      error: null,
    });
    const rows = sqliteClient(s.ctx.db)
      .prepare("SELECT actor, action, details FROM audit_events WHERE action = 'backup.created'")
      .all() as { actor: string; action: string; details: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actor).toBe('user');
    expect(rows[0]?.details).not.toContain('Ada');
  });

  test('keeps the newest N (fake clock), never touches other files, always keeps one', async () => {
    const c = s.client;
    await c.setup();
    await putSettings(c, { backup_keep: 3 });
    await writeFile(join(s.ctx.paths.backups, 'notes.txt'), 'mine').catch(async () => {
      await mkdir(s.ctx.paths.backups, { recursive: true });
      await writeFile(join(s.ctx.paths.backups, 'notes.txt'), 'mine');
    });
    const names: string[] = [];
    for (let i = 0; i < 5; i++) {
      s.advance(24 * 3_600_000);
      const r = await c.ok<{ name: string; pruned: number }>(c.post('/api/backups/run'), 201);
      names.push(r.name);
      expect(r.pruned).toBe(i < 3 ? 0 : 1); // one old archive goes per new one once N are kept
    }
    const left = (await readdir(s.ctx.paths.backups)).sort();
    expect(left).toEqual(['notes.txt', ...names.slice(-3)].sort());
    expect((await status(c)).items.map((i) => i.name)).toEqual(names.slice(-3).reverse());

    await putSettings(c, { backup_keep: 1 });
    s.advance(24 * 3_600_000);
    const last = await c.ok<{ name: string; pruned: number }>(c.post('/api/backups/run'), 201);
    expect(last.pruned).toBe(3);
    expect((await readdir(s.ctx.paths.backups)).sort()).toEqual(['notes.txt', last.name]);
  });

  test('a second run while one is in progress is JOB_RUNNING (409)', async () => {
    const c = s.client;
    await c.setup();
    const [a, b] = await Promise.all([c.post('/api/backups/run'), c.post('/api/backups/run')]);
    const codes = [a.status, b.status].sort();
    expect(codes).toEqual([201, 409]);
    const loser = a.status === 409 ? a : b;
    expect(Problem.parse(await loser.json()).code).toBe('JOB_RUNNING');
    // and it is free again afterwards
    s.advance(1000);
    expect((await c.post('/api/backups/run')).status).toBe(201);
  });

  test('a failure is a BACKUP_FAILED problem, an audit event and the status; no path or content leaks', async () => {
    const c = s.client;
    await c.setup();
    await rm(s.ctx.paths.backups, { recursive: true, force: true });
    await writeFile(s.ctx.paths.backups, 'not a folder'); // mkdir of the backups folder will fail
    const res = await c.post('/api/backups/run');
    expect(res.status).toBe(500);
    const p = Problem.parse(await res.json());
    expect(p.code).toBe('BACKUP_FAILED');
    expect(p.detail).not.toContain(s.dir);
    const st = await status(c);
    expect(st.backup).toMatchObject({ ok: false, trigger: 'manual', bytes: null });
    expect(st.backup?.error).toBeTruthy();
    expect(st.backup?.error).not.toContain(s.dir);
    const ev = sqliteClient(s.ctx.db)
      .prepare("SELECT details FROM audit_events WHERE action = 'backup.failed'")
      .all() as { details: string }[];
    expect(ev).toHaveLength(1);
    expect(ev[0]?.details).not.toContain(s.dir);
    await rm(s.ctx.paths.backups, { force: true });
    expect((await c.post('/api/backups/run')).status).toBe(201); // recovers on the next try
  });
});

describe('mirror export through the same status', () => {
  test('the manual mirror export shows as the last mirror run; files are owner-only', async () => {
    const c = s.client;
    await c.setup();
    await c.ok(c.post('/api/mirror/export'));
    const st = await status(c);
    expect(st.mirror).toMatchObject({ ok: true, trigger: 'manual', error: null });
    expect(await mode(s.ctx.paths.mirror)).toBe(0o700);
    expect(await mode(join(s.ctx.paths.mirror, 'index.yaml'))).toBe(0o600);
    for (const d of await readdir(s.ctx.paths.mirror, { recursive: true, withFileTypes: true })) {
      const m = await mode(join(d.parentPath, d.name));
      expect(m & 0o077, `${d.parentPath}/${d.name}`).toBe(0);
    }
  });
});

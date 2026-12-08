// sqlite-only: raw SQLite handle (sqliteClient)
// M9: a session round-trips through the plain-file mirror (its fields travel in the reading file's front matter),
// and reports stay out of it (contract section 5: they are regenerable from the reading).
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { EntityView, ReadingDetail, ReportView } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readings } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { exportMirror } from './export.js';
import { importMirror } from './import.js';

const SESSION = {
  duration_min: 50,
  mode: 'online',
  fee: 120.5,
  currency: 'MYR',
  booking_ref: 'https://cal.example/booking/42',
  client_visible_summary: 'Slow down, and write it down.',
};
let a: TestServer;
let b: TestServer;
let dir: string;
let id: string;
let reportId: string;

beforeAll(async () => {
  a = await testServer();
  b = await testServer();
  dir = await mkdtemp(join(tmpdir(), 'seshatlas-session-mirror-'));
  const c = a.client;
  await c.setup();
  const client = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Clara Client', is_client: true }),
    201,
  );
  const r = await c.ok<ReadingDetail>(
    c.post(
      '/api/readings',
      threeCard({
        kind: 'session',
        querent: { type: 'entity', id: client.id },
        session: SESSION,
      }),
    ),
    201,
  );
  id = r.reading.id;
  const report = await c.ok<ReportView>(
    c.post(`/api/readings/${id}/reports`, { include_fee: true }),
    201,
  );
  reportId = report.id;
  await exportMirror(a.ctx, dir);
}, 60_000);
afterAll(async () => {
  await a.close();
  await b.close();
  await rm(dir, { recursive: true, force: true });
});

describe('sessions in the mirror', () => {
  it('writes the session in the reading file and rebuilds it on import', async () => {
    const file = (await readdir(dir, { recursive: true })).find(
      (f) => f.startsWith('journal/') && f.endsWith('.md'),
    );
    const text = await readFile(join(dir, file ?? ''), 'utf8');
    expect(text).toContain('kind: session');
    expect(text).toContain('booking_ref:');
    await importMirror(b.ctx, dir);
    const row = (await b.ctx.db.rows(b.ctx.db.select().from(readings)))[0];
    expect(row).toMatchObject({ id, kind: 'session', session: SESSION });
    const before = (await a.ctx.db.rows(a.ctx.db.select().from(readings)))[0];
    expect(row).toEqual(before);
  });

  it('leaves reports out: no file, no snapshot, none after import', async () => {
    const all = await readdir(dir, { recursive: true });
    expect(all.filter((f) => /report/i.test(f))).toEqual([]);
    // The snapshot is nowhere; the only trace is the audit row (counts and ids, no text) in records.yaml.
    const mentions: string[] = [];
    for (const f of all) {
      if (!/\.(md|ya?ml|json)$/.test(f)) continue;
      const text = await readFile(join(dir, f), 'utf8');
      expect(text, f).not.toContain('template_version');
      if (text.includes(reportId)) mentions.push(f);
    }
    expect(mentions).toEqual(['records.yaml']);
    expect(sqliteClient(b.ctx.db).prepare('SELECT count(*) AS n FROM reports').get()).toEqual({
      n: 0,
    });
    expect(sqliteClient(a.ctx.db).prepare('SELECT count(*) AS n FROM reports').get()).toEqual({
      n: 1,
    });
  });
});

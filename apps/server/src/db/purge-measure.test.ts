// Opt-in (SESHATLAS_PERF=1), PostgreSQL only: what the rewrite after a purge costs on the perf diary (ADR-0157, open item "duration").
// Seeds SESHATLAS_PERF_READINGS readings (default 10 000, 10 cards each, as src/perf/perf.test.ts does), then times the rewrite of each purge kind,
// of each table on its own, and one real `POST /api/readings/:id/purge` request, and prints the WAL each wrote. Numbers are printed, not asserted:
// they depend on the machine, the container's settings and the load. Run it on a server of your own, nothing else running:
//   SESHATLAS_PERF=1 SESHATLAS_TEST_DATABASE_URL=<url> corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=1 src/db/purge-measure.test.ts
import { shortId } from '@seshatlas/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedReadings } from '../perf/seed.js';
import { type TestServer, testServer } from '../test/harness.js';
import { backend } from './backend.js';
import { rewriteAfterPurge } from './purge-rewrite.js';
import { PURGE_TABLES } from './purge-tables.js';
import { users } from './schema.js';

const ON = process.env.SESHATLAS_PERF === '1' && backend === 'pg';
const N = Number(process.env.SESHATLAS_PERF_READINGS ?? 10_000);
const out = (...a: unknown[]) => process.stdout.write(`[purge-measure] ${a.join(' ')}\n`);
const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;

describe.skipIf(!ON)(`the rewrite after a purge, on ${N} readings`, () => {
  let s: TestServer;
  beforeAll(async () => {
    s = await testServer();
    await s.client.setup();
  }, 120_000);
  afterAll(() => s?.close());

  const wal = async (since?: string) => {
    const row = await s.ctx.db.rawRow<{ lsn: string; bytes: string | null }>(
      since
        ? sql`SELECT pg_current_wal_lsn()::text AS lsn, pg_wal_lsn_diff(pg_current_wal_lsn(), ${since}::pg_lsn)::bigint::text AS bytes`
        : sql`SELECT pg_current_wal_lsn()::text AS lsn, NULL AS bytes`,
    );
    return { lsn: row?.lsn ?? '', bytes: Number(row?.bytes ?? 0) };
  };

  it('times a plain REPACK of each kind, of each table, and of a purge request', async () => {
    const db = s.ctx.db;
    const user = await db.row(db.select({ id: users.id }).from(users).limit(1));
    const seeded = await seedReadings(s.ctx, user?.id ?? '', N);
    out(`seeded ${seeded.readings} readings / ${seeded.placements} placements in ${seeded.ms} ms`);
    await db.rawExec(sql`ANALYZE`);
    await db.rawExec(sql`CHECKPOINT`);
    const settings = await db.rawRows<{ name: string; setting: string; unit: string | null }>(
      sql`SELECT name, setting, unit FROM pg_settings WHERE name IN ('shared_buffers','fsync','synchronous_commit','full_page_writes','wal_compression','data_checksums','max_wal_size')`,
    );
    out('settings:', settings.map((r) => `${r.name}=${r.setting}${r.unit ?? ''}`).join(' '));
    const sizes = await db.rawRows<{ name: string; total: string; rows: string }>(sql`
      SELECT c.relname AS name, pg_total_relation_size(c.oid)::text AS total, c.reltuples::bigint::text AS rows
        FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' ORDER BY pg_total_relation_size(c.oid) DESC`);
    out(
      `public tables: ${mb(sizes.reduce((a, r) => a + Number(r.total), 0))}; over 1 MB (with TOAST and indexes):`,
      sizes
        .filter((r) => Number(r.total) > 1_000_000)
        .map((r) => `${r.name}=${mb(Number(r.total))} (${r.rows} rows)`)
        .join(', '),
    );

    for (const kind of ['reading', 'person'] as const) {
      const before = await wal();
      const t0 = performance.now();
      expect(await rewriteAfterPurge(db, PURGE_TABLES[kind])).toEqual({ done: true });
      const ms = Math.round(performance.now() - t0);
      out(
        `kind ${kind}: ${PURGE_TABLES[kind].length} tables in ${ms} ms, WAL ${mb((await wal(before.lsn)).bytes)}`,
      );
    }
    const per: [string, number, number][] = [];
    for (const t of PURGE_TABLES.person) {
      const before = await wal();
      const t0 = performance.now();
      await rewriteAfterPurge(db, [t]);
      per.push([t, Math.round(performance.now() - t0), (await wal(before.lsn)).bytes]);
    }
    out(
      'per table over 20 ms:',
      per
        .filter((p) => p[1] >= 20)
        .sort((x, y) => y[1] - x[1])
        .map(([t, ms, w]) => `${t}=${ms} ms/${mb(w)}`)
        .join(', '),
      `(all ${per.length} tables: ${per.reduce((a, p) => a + p[1], 0)} ms)`,
    );

    const list = await s.client.ok<{ items: { id: string }[] }>(
      s.client.get('/api/readings?limit=1'),
    );
    const id = list.items[0]?.id ?? '';
    await s.client.ok(s.client.delete(`/api/readings/${id}`));
    const t0 = performance.now();
    await s.client.ok(s.client.post(`/api/readings/${id}/purge`, { confirm: shortId(id) }));
    out(
      `POST /api/readings/:id/purge, the whole request with the rewrite: ${Math.round(performance.now() - t0)} ms`,
    );
  }, 3_600_000);
});

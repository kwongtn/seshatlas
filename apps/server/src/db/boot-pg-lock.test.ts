// The one-server lock against a real PostgreSQL when its backend is ended from another session (ADR-0148 decision 4).
// Ending a backend is destructive, so this runs only when SESHATLAS_TEST_OUTAGE_CONTAINER names a container of the test's
// own (docs/handoffs/m11-boot.md), never on the shared test container. The cases that end nothing are in boot-pg.test.ts.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseConfig } from '../config.js';
import { createLogger } from '../log.js';
import { Cluster, outageCluster } from '../test/pg-cluster.js';
import { openPostgres } from './boot-pg.js';
import { migratePg } from './migrate-pg.js';
import { SERVER_LOCK_KEY } from './pg-locks.js';
import { StorageGuardError } from './storage-guards.js';

const outage = process.env.SESHATLAS_TEST_OUTAGE_CONTAINER;

describe.skipIf(!outage)('the one-server lock in a PostgreSQL container of its own', () => {
  let cluster = new Cluster('postgres://x@localhost/postgres');
  let template = '';
  let dir = '';
  const log = createLogger('info', { write: () => {} });
  const paths = () => ({ data: dir, db: join(dir, 'db.sqlite') });

  /** A migrated database of its own and the login the server would use on it. */
  async function database(): Promise<DatabaseConfig> {
    const name = await cluster.create(template);
    const u = new URL(cluster.urlOf(name));
    return {
      host: u.hostname,
      port: Number(u.port),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: name,
      ssl: 'off',
      caFile: null,
      poolMax: 4,
      migrate: null,
    };
  }

  beforeAll(async () => {
    cluster = await outageCluster(outage as string);
    template = await cluster.create();
    await migratePg({ connectionString: cluster.urlOf(template) });
  }, 120_000);
  afterAll(() => cluster.dropAll());
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'seshatlas-bootlock-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('is taken again when the server ends its connection, and a second server is still refused', async () => {
    const d = await database();
    const lostFor = vi.fn();
    const db = await openPostgres(d, paths(), log, { server: true, onLockLost: lostFor });
    const [before] = await cluster.holders(d.database);
    await cluster.ask(d.database, 'SELECT pg_terminate_backend($1)', [before]);
    await vi.waitFor(
      async () => {
        const [now] = await cluster.holders(d.database);
        expect(now).toBeDefined();
        expect(now).not.toBe(before);
      },
      { timeout: 10_000, interval: 100 },
    );
    expect(lostFor).not.toHaveBeenCalled();
    await expect(openPostgres(d, paths(), log, { server: true })).rejects.toThrow(
      StorageGuardError,
    );
    await db.ping(); // the pool never noticed
    await db.close();
    expect(await cluster.holders(d.database)).toEqual([]);
  }, 30_000);

  it('tells the process to stop when another server took the lock in the gap', async () => {
    const d = await database();
    const lostFor = vi.fn();
    const db = await openPostgres(d, paths(), log, { server: true, onLockLost: lostFor });
    const [before] = await cluster.holders(d.database);
    const thief = new pg.Client({ connectionString: cluster.urlOf(d.database) });
    await thief.connect();
    await cluster.ask(d.database, 'SELECT pg_terminate_backend($1)', [before]);
    // the server waits a second before it asks again: the thief asks at once and keeps asking
    await vi.waitFor(
      async () => {
        const got = await thief.query('SELECT pg_try_advisory_lock($1) AS ok', [SERVER_LOCK_KEY]);
        expect(got.rows[0]?.ok).toBe(true);
      },
      { timeout: 5000, interval: 10 },
    );
    await vi.waitFor(() => expect(lostFor).toHaveBeenCalledTimes(1), { timeout: 10_000 });
    expect(lostFor.mock.calls[0]?.[0]).toMatch(/another server/);
    await db.close();
    await thief.end();
  }, 30_000);
});

// `GET /api/settings/storage` (M11.4): the administrator's read-only view of where the diary is stored. Portable: it runs against SQLite in the
// `server` project and against PostgreSQL 19 in `server-pg`. The cases that need a database that fails use a stand-in `Db`.
import { PROBLEM_CONTENT_TYPE, Problem, StorageInfo } from '@seshatlas/core';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppContext } from '../context.js';
import { backend } from '../db/backend.js';
import { DbError } from '../db/exec.js';
import { SERVER_LOCK_KEY } from '../db/pg-locks.js';
import { type TestServer, testServer } from '../test/harness.js';
import { storageInfo } from './storage.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
});
afterEach(() => s.close());

const getStorage = () => s.client.ok<StorageInfo>(s.client.get('/api/settings/storage'));

describe('GET /api/settings/storage', () => {
  it('says which engine holds the diary, and nothing else about it', async () => {
    const info = await getStorage();
    if (backend === 'sqlite') {
      // exactly these keys: a new one needs a privacy review of this test as well as of the route
      expect(Object.keys(info).sort()).toEqual(['backend', 'file_bytes']);
      expect(info.backend).toBe('sqlite');
      expect((info as { file_bytes: number }).file_bytes).toBeGreaterThan(0);
      return;
    }
    const d = s.ctx.config.database;
    expect(d).not.toBeNull();
    expect(info).toEqual({
      backend: 'postgres',
      host: d?.host,
      port: d?.port,
      database: d?.database,
      tls: d?.ssl,
      pool_max: d?.poolMax,
      reachable: true,
      server_version: expect.stringMatching(/^19\.\d+$/),
      migrations: expect.any(Number),
      server_lock_held: false, // the harness never took the one-server lock: only a server process does
    });
    expect((info as { migrations: number }).migrations).toBeGreaterThan(0);
  });

  it('names no connection string or folder, and only these keys', async () => {
    const info = await getStorage();
    const text = JSON.stringify(info);
    for (const leak of ['://', '@', s.dir]) expect(text).not.toContain(leak);
    expect(Object.keys(info).sort()).toEqual(
      backend === 'sqlite'
        ? ['backend', 'file_bytes']
        : [
            'backend',
            'database',
            'host',
            'migrations',
            'pool_max',
            'port',
            'reachable',
            'server_lock_held',
            'server_version',
            'tls',
          ],
    );
  });

  it('is for an administrator: a member gets 403 ADMIN_ONLY, nobody logged in gets 401', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    const res = await bea.get('/api/settings/storage');
    expect(res.status).toBe(403);
    expect(res.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
    expect(Problem.parse(await res.json()).code).toBe('ADMIN_ONLY');
    const anon = s.newClient();
    await anon.get('/api/session');
    expect((await anon.get('/api/settings/storage')).status).toBe(401);
  });

  it('is never kept: no-store', async () => {
    expect((await s.client.get('/api/settings/storage')).headers.get('cache-control')).toBe(
      'no-store',
    );
  });

  it.runIf(backend === 'pg')(
    'shows the one-server lock as held while a session holds it',
    async () => {
      // a pool session takes it, as a server does from boot (on a connection of its own); `pg_locks` sees every session's
      await s.ctx.db.rawRow(sql`SELECT pg_try_advisory_lock(${SERVER_LOCK_KEY}) AS ok`);
      expect(await getStorage()).toMatchObject({ backend: 'postgres', server_lock_held: true });
    },
  );
});

describe('the session says where the diary is stored (the purge dialogs read it)', () => {
  it('says so to a member as well as to an administrator, and nothing about the host', async () => {
    const want = backend === 'pg' ? 'postgres' : 'sqlite';
    const bea = await s.addUser({ name: 'Bea' });
    for (const c of [s.client, bea]) {
      const info = await c.ok<{ state: string; storage?: string }>(c.get('/api/session'));
      expect(info).toMatchObject({ state: 'logged_in', storage: want });
    }
  });

  it('is absent before anybody has logged in', async () => {
    const anon = s.newClient();
    expect(await anon.ok<object>(anon.get('/api/session'))).not.toHaveProperty('storage');
  });
});

// A PostgreSQL that answers or fails as told, for what a real one cannot be made to do from here.
describe('storageInfo on a PostgreSQL that misbehaves', () => {
  const login = {
    host: 'db.example',
    port: 5432,
    database: 'diary',
    user: 'seshat-user',
    password: 'seshat-password',
    ssl: 'verify-full',
    caFile: null,
    poolMax: 4,
    migrate: null,
  };
  const dbError = (kind: DbError['kind'], code: string) =>
    new DbError({ kind, code, backend: 'pg', message: 'no detail' });
  function fake() {
    const db = {
      kind: 'pg' as const,
      ping: vi.fn(async () => {}),
      rawRow: vi.fn(async (_q: unknown): Promise<unknown> => undefined),
    };
    return {
      db,
      app: {
        db,
        config: { database: { ...login } },
        paths: { db: '/none' },
      } as unknown as AppContext,
    };
  }

  it('reads 190001 as 19.1, and reads the version again only after a failed ping', async () => {
    const { db, app } = fake();
    db.rawRow
      .mockResolvedValueOnce({ server_version_num: '190001' })
      .mockResolvedValueOnce({ n: 12 })
      .mockResolvedValueOnce({ '?column?': 1 });
    const answer = await storageInfo(app);
    expect(answer).toMatchObject({
      reachable: true,
      server_version: '19.1',
      migrations: 12,
      server_lock_held: true,
    });
    expect(JSON.stringify(answer)).not.toMatch(/seshat-(user|password)/); // the login is never part of the answer
    expect(db.rawRow).toHaveBeenCalledTimes(3);
    db.rawRow.mockResolvedValueOnce({ n: 12 }).mockResolvedValueOnce(undefined);
    expect(await storageInfo(app)).toMatchObject({
      server_version: '19.1',
      server_lock_held: false,
    });
    expect(db.rawRow).toHaveBeenCalledTimes(5); // the version came from the cache: no `SHOW` this time
    db.ping.mockRejectedValueOnce(dbError('unavailable', 'ECONNREFUSED'));
    await storageInfo(app);
    db.rawRow
      .mockResolvedValueOnce({ server_version_num: '190002' })
      .mockResolvedValueOnce({ n: 12 })
      .mockResolvedValueOnce(undefined);
    expect(await storageInfo(app)).toMatchObject({ server_version: '19.2' });
  });

  it.each(['off', 'require', 'verify-full'])(
    'passes the TLS mode %s on as configured, in a form the route table accepts',
    async (ssl) => {
      const { db, app } = fake();
      (app.config.database as { ssl: string }).ssl = ssl;
      db.rawRow
        .mockResolvedValueOnce({ server_version_num: '190000' })
        .mockResolvedValueOnce({ n: 3 })
        .mockResolvedValueOnce(undefined);
      const answer = StorageInfo.parse(await storageInfo(app));
      expect(answer).toMatchObject({ backend: 'postgres', tls: ssl });
    },
  );

  it('answers "not reachable" when the ping fails, and asks nothing else', async () => {
    const { db, app } = fake();
    db.ping.mockRejectedValueOnce(dbError('unavailable', 'ECONNREFUSED'));
    expect(await storageInfo(app)).toEqual({
      backend: 'postgres',
      host: 'db.example',
      port: 5432,
      database: 'diary',
      tls: 'verify-full',
      pool_max: 4,
      reachable: false,
      server_version: null,
      migrations: null,
      server_lock_held: null,
    });
    expect(db.rawRow).not.toHaveBeenCalled();
  });

  it('says "unknown" for the migrations when the login may not read their schema (42501), and still answers', async () => {
    const { db, app } = fake();
    db.rawRow
      .mockResolvedValueOnce({ server_version_num: '190000' })
      .mockRejectedValueOnce(dbError('other', '42501'))
      .mockResolvedValueOnce({ '?column?': 1 });
    expect(await storageInfo(app)).toMatchObject({
      reachable: true,
      server_version: '19.0',
      migrations: null,
      server_lock_held: true,
    });
  });

  it('does not hide a failure that is not an outage, and lets an outage mid-request through to the boundary', async () => {
    const a = fake();
    a.db.ping.mockRejectedValueOnce(dbError('misuse', 'DB_CLOSED'));
    await expect(storageInfo(a.app)).rejects.toMatchObject({ code: 'DB_CLOSED' });
    const b = fake();
    b.db.rawRow
      .mockResolvedValueOnce({ server_version_num: '190000' })
      .mockRejectedValueOnce(dbError('unavailable', 'ECONNRESET'));
    await expect(storageInfo(b.app)).rejects.toMatchObject({ kind: 'unavailable' });
  });
});

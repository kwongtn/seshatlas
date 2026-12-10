// `GET /api/settings/storage` (M11.4): where the diary is stored, read-only. Administrators only: `access: 'admin'` is in the
// route table and the dispatcher refuses everybody else with 403 before this runs. Nothing here is about a person (P7). It names the
// engine and what `storageSummary` allows (host, port, database, TLS mode, pool size), plus what the database itself says. Never a user,
// a password, a connection string or a path.
import { stat } from 'node:fs/promises';
import type { StorageInfo } from '@seshatlas/core';
import { sql } from 'drizzle-orm';
import { storageSummary } from '../config.js';
import type { AppContext } from '../context.js';
import { type Db, isRetryable } from '../db/exec.js';
import { SERVER_LOCK_KEY } from '../db/pg-locks.js';
import type { Handlers } from '../http/handlers.js';

/** The version of a database stays as it was read until a ping fails (a server that was upgraded went down first). */
const versions = new WeakMap<Db, string>();

/** `190001` is 19.1: since PostgreSQL 10 the number is major * 10000 + minor. */
const versionOf = (num: number): string => `${Math.floor(num / 10_000)}.${num % 10_000}`;

/** Read-only: every statement below only looks. A failed ping is an answer ("not reachable"), any other failure is the boundary's. */
export async function storageInfo(app: AppContext): Promise<StorageInfo> {
  const { db } = app;
  const summary = storageSummary(app.config);
  if (db.kind !== 'pg' || summary.backend !== 'postgres')
    // shortcut: the main file only, the write-ahead log beside it is not counted; add it if the size is ever compared with a backup
    return {
      backend: 'sqlite',
      file_bytes: await stat(app.paths.db).then(
        (s) => s.size,
        () => null,
      ),
    };

  const info = {
    backend: 'postgres',
    host: summary.host,
    port: summary.port,
    database: summary.database,
    tls: summary.tls,
    pool_max: summary.poolMax,
  } as const;
  try {
    await db.ping();
  } catch (e) {
    if (!isRetryable(e)) throw e;
    versions.delete(db);
    return {
      ...info,
      reachable: false,
      server_version: null,
      migrations: null,
      server_lock_held: null,
    };
  }

  let server_version = versions.get(db) ?? null;
  if (server_version === null) {
    const row = await db.rawRow<{ server_version_num: string }>(sql`SHOW server_version_num`);
    server_version = versionOf(Number(row?.server_version_num));
    versions.set(db, server_version);
  }

  // A least-privilege runtime login may not read the migrations' schema (42501): the answer is "unknown", not a 500.
  let migrations: number | null = null;
  try {
    migrations =
      (
        await db.rawRow<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations`,
        )
      )?.n ?? null;
  } catch (e) {
    if (isRetryable(e)) throw e;
  }

  // The same read as `inspect()` in db/boot-pg.ts: `pg_locks` takes nothing, a try-lock would hold the lock for an instant and
  // a server starting in that instant would be refused. It cannot tell this process from another one; the server holds the lock
  // from boot, so "held" is this server and "not held" means a process that started without it (seshatctl, a test).
  const held = await db.rawRow(
    sql`SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objsubid = 1 AND granted
          AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
          AND classid = ${Number(SERVER_LOCK_KEY >> 32n)} AND objid = ${Number(SERVER_LOCK_KEY & 0xffffffffn)} LIMIT 1`,
  );
  return {
    ...info,
    reachable: true,
    server_version,
    migrations,
    server_lock_held: held !== undefined,
  };
}

export const storageHandlers = {
  'GET /api/settings/storage': async (_i, req) => await storageInfo(req.app),
} satisfies Partial<Handlers>;

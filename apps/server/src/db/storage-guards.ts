// The boot guards that decide, before the database is touched, whether Seshatlas may start on the storage it was given
// (ADR-0148; plan docs/ideas/m11-postgres.md 3.2). Each one is a named check with a plain message and no value in it.
// This module imports no database driver, so every entry point (server, seshatctl, tests) can use it.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** What the process entry tells the opener about the process (db/open.ts). */
export interface StorageOptions {
  /**
   * This process is the server. On PostgreSQL it takes the one-server lock and keeps it until `db.close()`, so a second
   * server on the same database is refused, and it writes the storage marker. seshatctl leaves it off: it may run beside
   * a server, and a URL it picked up from its shell must not mark the data folder it was pointed at.
   */
  server?: boolean;
  /**
   * The server lock was lost for good: another server holds it now, or it could not be taken again. The process should
   * stop (main.ts exits 1). Called at most once; without it the loss is only logged.
   */
  onLockLost?: (why: string) => void;
  /** How long to wait for PostgreSQL to answer at boot, and for a migration in progress elsewhere, in milliseconds (default 60 000). */
  waitMs?: number;
}

/** The file in the data folder that remembers a folder was used with PostgreSQL (written by the server at its first successful start there, never by seshatctl). */
export const MARKER_FILE = '.storage-backend';

/** A refusal to start on this storage. The process entry exits 78 (EX_CONFIG), like a configuration error. */
export class StorageGuardError extends Error {
  override readonly name = 'StorageGuardError';
}

/** The storage cannot be reached or opened, so nothing can start; the process entry exits 1. The message is safe to print. */
export class StorageUnavailableError extends Error {
  override readonly name = 'StorageUnavailableError';
}

/** `'postgres'` when the marker says so, otherwise undefined (no file, or anything else in it). */
export function readMarker(dataDir: string): 'postgres' | undefined {
  try {
    return readFileSync(join(dataDir, MARKER_FILE), 'utf8').trim() === 'postgres'
      ? 'postgres'
      : undefined;
  } catch {
    return undefined;
  }
}

/** Idempotent. Mode 0600 like everything else in the data folder. */
export function writeMarker(dataDir: string): void {
  if (readMarker(dataDir) !== 'postgres')
    writeFileSync(join(dataDir, MARKER_FILE), 'postgres\n', { mode: 0o600 });
}

/**
 * Guard (b): no PostgreSQL URL, but this folder was last used with PostgreSQL. Starting on SQLite would show an empty
 * journal that looks like data loss, and it would hide the real one.
 */
export function assertNotLeftOnPostgres(dataDir: string): void {
  const file = join(dataDir, MARKER_FILE);
  if (readMarker(dataDir) === 'postgres')
    throw new StorageGuardError(
      `This data folder was last used with PostgreSQL (the file ${file} says so), but SESHATLAS_DATABASE_URL is not set, so Seshatlas would start on an empty SQLite journal: set the URL again, or move the data back to SQLite before starting. If this folder never held a diary on PostgreSQL, delete ${file} and start again.`,
    );
}

/**
 * Guard (f): the folder says PostgreSQL (the marker), and the database has no `users` table at all: it was dropped and made
 * again, or the URL names another database. Starting would migrate a new, empty diary there, and the old one would look lost.
 * It is not the first start of a folder (no marker yet), and not a migrated database that nobody has set up: the marker is
 * written at the first start, long before the first account (POST /api/setup), so that database has its tables and no row.
 */
export function assertPostgresNotReplaced(dataDir: string, noUsersTable: boolean): void {
  if (!noUsersTable || readMarker(dataDir) !== 'postgres') return;
  const file = join(dataDir, MARKER_FILE);
  throw new StorageGuardError(
    `This data folder was last used with PostgreSQL (the file ${file} says so), but the PostgreSQL database that SESHATLAS_DATABASE_URL names has no tables: it was dropped and made again, or the URL names another database. Seshatlas will not start an empty diary there: fix the URL or restore the database, or, if this empty database is meant, delete ${file} and start again.`,
  );
}

/** True when `db.sqlite` exists and is not empty: any journal that was ever opened has tables in it. */
export function sqliteHoldsData(file: string): boolean {
  try {
    return statSync(file).size > 0;
  } catch {
    return false;
  }
}

/**
 * Guard (a): the PostgreSQL database is empty, but this folder holds a SQLite journal. Starting would create an empty
 * diary next to the real one after a typo in the environment; the move is `seshatctl db migrate`, which the person runs on purpose.
 */
export function assertNoUnmigratedSqlite(sqliteFile: string, postgresIsEmpty: boolean): void {
  if (postgresIsEmpty && sqliteHoldsData(sqliteFile))
    throw new StorageGuardError(
      `SESHATLAS_DATABASE_URL points at an empty PostgreSQL database, but this data folder holds a SQLite journal (db.sqlite): run \`seshatctl db migrate\` to move it, unset SESHATLAS_DATABASE_URL to keep using SQLite, or move db.sqlite away if it holds nothing you need.`,
    );
}

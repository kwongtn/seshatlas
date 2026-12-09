// sqlite-only: the SQLite side of the opener (assertBackend refuses a SQLite configuration in the PostgreSQL project)
// The opener of the server and of seshatctl, on SQLite: what it opens, and the refusal that comes before it touches a file.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { createContext, dataPaths } from '../context.js';
import { createLogger } from '../log.js';
import { openDb } from './open.js';
import { users } from './schema.js';
import { StorageGuardError, writeMarker } from './storage-guards.js';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'seshatlas-open-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const configFor = () =>
  loadConfig({ SESHATLAS_ENV: 'test', SESHATLAS_DATA_DIR: dir, SESHATLAS_LOG_LEVEL: 'silent' });

describe('openDb(config, paths, log) on SQLite', () => {
  it('opens and migrates the db.sqlite of the data folder', async () => {
    const paths = dataPaths(dir);
    const db = await openDb(configFor(), paths, createLogger('silent'));
    try {
      expect(existsSync(paths.db)).toBe(true);
      expect(await db.rows(db.select().from(users))).toEqual([]); // migrated: the table is there
    } finally {
      await db.close();
    }
  });

  it('refuses a folder marked as used with PostgreSQL before it creates db.sqlite', async () => {
    writeMarker(dir);
    const paths = dataPaths(dir);
    await expect(openDb(configFor(), paths, createLogger('silent'))).rejects.toThrow(
      StorageGuardError,
    );
    expect(existsSync(paths.db)).toBe(false);
  });
});

describe('createContext', () => {
  it('stops at the marker, so a server never starts on an empty SQLite journal', async () => {
    writeMarker(dir);
    await expect(createContext(configFor())).rejects.toThrow(/last used with PostgreSQL/);
  });

  it('leaves the `:memory:` override of tests alone: no folder is looked at', async () => {
    writeMarker(dir);
    const ctx = await createContext(configFor(), { dbFile: ':memory:' });
    await ctx.db.close();
  });
});

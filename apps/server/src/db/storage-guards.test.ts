// The boot guards that need no database (ADR-0148): the storage marker and the two refusals built on it. The guards that
// talk to PostgreSQL are tested in boot-pg.test.ts.
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  assertNotLeftOnPostgres,
  assertNoUnmigratedSqlite,
  assertPostgresNotReplaced,
  MARKER_FILE,
  readMarker,
  StorageGuardError,
  sqliteHoldsData,
  writeMarker,
} from './storage-guards.js';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'seshatlas-guards-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the storage marker', () => {
  it('is absent in a new folder, written once with mode 0600, and read back', () => {
    expect(readMarker(dir)).toBeUndefined();
    writeMarker(dir);
    writeMarker(dir); // idempotent
    expect(readMarker(dir)).toBe('postgres');
    expect(statSync(join(dir, MARKER_FILE)).mode & 0o777).toBe(0o600);
  });

  it.each(['', 'sqlite\n', 'POSTGRES', 'postgres and more'])(
    'reads only the word postgres: %j is no marker',
    (text) => {
      writeFileSync(join(dir, MARKER_FILE), text);
      expect(readMarker(dir)).toBeUndefined();
    },
  );

  it('reads as absent when the folder does not exist', () => {
    expect(readMarker(join(dir, 'missing'))).toBeUndefined();
  });
});

describe('guard (b): no URL, but the folder was last used with PostgreSQL', () => {
  it('lets an unmarked folder start on SQLite', () => {
    expect(() => assertNotLeftOnPostgres(dir)).not.toThrow();
  });

  it('refuses a marked folder with a message that names the marker file and says it may be deleted', () => {
    writeMarker(dir);
    const e = (() => {
      try {
        assertNotLeftOnPostgres(dir);
      } catch (x) {
        return x;
      }
    })();
    expect(e).toBeInstanceOf(StorageGuardError);
    const text = (e as Error).message;
    expect(text).toContain('last used with PostgreSQL');
    expect(text).toContain('SESHATLAS_DATABASE_URL');
    // the way out when the folder never held a diary on PostgreSQL (a stray URL, a start that failed after the marker)
    expect(text).toContain(`delete ${join(dir, MARKER_FILE)}`);
  });
});

describe("guard (f): a folder that is PostgreSQL's, and a database without tables", () => {
  it('refuses a marked folder when there is no users table, naming the marker file, the way out and no value', () => {
    writeMarker(dir);
    const e = (() => {
      try {
        assertPostgresNotReplaced(dir, true);
      } catch (x) {
        return x;
      }
    })();
    expect(e).toBeInstanceOf(StorageGuardError);
    const text = (e as Error).message;
    expect(text).toContain('has no tables');
    expect(text).toContain(`delete ${join(dir, MARKER_FILE)}`);
    expect(text).toContain('SESHATLAS_DATABASE_URL');
  });

  it('lets the first start of a folder, and a migrated database nobody has set up yet, through', () => {
    expect(() => assertPostgresNotReplaced(dir, true)).not.toThrow(); // no marker: nothing was ever there
    writeMarker(dir);
    expect(() => assertPostgresNotReplaced(dir, false)).not.toThrow(); // the table is there (no row in it is fine)
  });
});

describe('guard (a): an empty PostgreSQL database next to a SQLite journal', () => {
  const journal = () => join(dir, 'db.sqlite');

  it('counts a file with content as data, a missing or empty one as none', () => {
    expect(sqliteHoldsData(journal())).toBe(false);
    writeFileSync(journal(), '');
    expect(sqliteHoldsData(journal())).toBe(false);
    writeFileSync(journal(), 'x');
    expect(sqliteHoldsData(journal())).toBe(true);
  });

  it('refuses an empty database when a journal holds data, naming `seshatctl db migrate`', () => {
    writeFileSync(journal(), 'x');
    const refusal = () => assertNoUnmigratedSqlite(journal(), true);
    expect(refusal).toThrow(StorageGuardError);
    expect(refusal).toThrow(/seshatctl db migrate/);
    expect(refusal).toThrow(/unset SESHATLAS_DATABASE_URL/);
  });

  it('lets a database that already holds data start, whatever the folder holds', () => {
    writeFileSync(journal(), 'x');
    expect(() => assertNoUnmigratedSqlite(journal(), false)).not.toThrow();
  });

  it('lets an empty database start when the folder holds no journal', () => {
    expect(() => assertNoUnmigratedSqlite(journal(), true)).not.toThrow();
    writeFileSync(journal(), '');
    expect(() => assertNoUnmigratedSqlite(journal(), true)).not.toThrow();
  });
});

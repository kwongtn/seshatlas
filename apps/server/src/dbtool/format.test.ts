// Values, canonical lines, the manifest, key order and the fitness scan (ADR-0145). Every message is checked for the
// marker text the planted values carry: a value must never reach a message.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../db/exec.js';
import { openSqliteDb, sqliteClient } from '../db/sqlite.js';
import { compareKeys } from './checksum.js';
import { TABLES, type TableSpec } from './columns.js';
import { fitness, preflight } from './fitness.js';
import { fillAllTables } from './fixtures-dbtool.js';
import {
  type DbToolError,
  decodeLine,
  decodeRow,
  encodeLine,
  problemOf,
  readManifest,
  rowRef,
} from './format.js';

const MARKER = 'SECRET-MARKER';
const spec = (name: string) => TABLES.find((t) => t.name === name) as TableSpec;
const thrown = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e as DbToolError;
  }
  throw new Error('did not throw');
};

let db: Db | undefined;
let dir: string | undefined;
afterEach(async () => {
  await db?.close();
  db = undefined;
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = undefined;
});

describe('values', () => {
  it('accepts each kind and names what is wrong without the value', () => {
    expect(problemOf('text', true, 'ok 灯塔 😀', 'pg')).toBeUndefined();
    expect(problemOf('text', true, `a\0${MARKER}`, 'sqlite')).toMatch(/NUL/);
    expect(problemOf('text', true, `\ud800${MARKER}`, 'dump')).toMatch(/lone surrogate/);
    expect(problemOf('text', true, 5, 'sqlite')).toBe('is not text');
    expect(problemOf('json-text', false, '{ "a" : 1.0 }', 'sqlite')).toBeUndefined();
    expect(problemOf('json-text', false, `{${MARKER}`, 'sqlite')).toBe('is not valid JSON');
    expect(problemOf('int', true, 2 ** 53 - 1, 'pg')).toBeUndefined();
    expect(problemOf('int', true, 2 ** 53, 'sqlite')).toMatch(/2\^53/);
    expect(problemOf('int', true, 1.5, 'sqlite')).toMatch(/integer/);
    expect(problemOf('bool', true, 1, 'sqlite')).toBeUndefined();
    expect(problemOf('bool', true, 2, 'sqlite')).toBe('is not a boolean');
    expect(problemOf('bool', true, 1, 'dump')).toBe('is not a boolean');
    expect(problemOf('real', true, Number.POSITIVE_INFINITY, 'sqlite')).toMatch(/finite/);
    expect(problemOf('real', false, null, 'pg')).toBeUndefined();
    expect(problemOf('real', true, null, 'pg')).toMatch(/NOT NULL/);
  });

  it('names a row by its opaque ids and its ordinal, never by a name or a token hash', () => {
    expect(rowRef(spec('tags'), ['01JUSER', MARKER, null, null], 3)).toBe(
      'tags row 3 in key order (user_id 01JUSER, name not shown)',
    );
    expect(rowRef(spec('sessions'), [MARKER], 1)).toBe(
      'sessions row 1 in key order (token_hash not shown)',
    );
    expect(rowRef(spec('readings'), [42], 9)).toContain('(seq 42)');
    const tags = spec('tags');
    const err = thrown(() =>
      decodeRow(
        tags,
        { user_id: 'u1', name: `x\0${MARKER}`, color: null, description: null },
        'sqlite',
        7,
      ),
    );
    expect(err.code).toBe('UNFIT');
    expect(err.message).toBe(
      'tags row 7 in key order (user_id u1, name not shown): name holds a NUL character, which PostgreSQL cannot store',
    );
  });

  it('writes canonical lines and refuses a line that is not one, without quoting it', () => {
    const settings = spec('settings');
    const row = ['u1', '{ "a" : 1.0 }', true, null, '2026-12-09'];
    const line = encodeLine(row);
    expect(line).toBe('["u1","{ \\"a\\" : 1.0 }",true,null,"2026-12-09"]');
    expect(decodeLine(settings, line, 'settings.ndjson line 1', 1)).toEqual(row);
    const bad = thrown(() => decodeLine(settings, `["u1", ${MARKER}`, 'settings.ndjson line 2', 2));
    expect(bad.message).toBe('settings.ndjson line 2 is not valid JSON');
    const short = thrown(() => decodeLine(settings, '["u1"]', 'settings.ndjson line 3', 3));
    expect(short.message).toMatch(/not an array of 5 values/);
    const surrogate = thrown(() =>
      decodeLine(settings, `["u1","\\ud800${MARKER}",true,null,"x"]`, 'settings.ndjson line 4', 4),
    );
    expect(surrogate.code).toBe('UNFIT');
    expect(surrogate.message).not.toContain(MARKER);
  });
});

describe('key order', () => {
  it('compares text by UTF-8 bytes, not by UTF-16 code units', () => {
    const emoji = '\u{1F600}';
    const privateUse = '';
    expect(emoji < privateUse).toBe(true); // what JavaScript says
    expect(compareKeys([privateUse], [emoji])).toBeLessThan(0); // what SQLite and C.UTF-8 say
    expect(compareKeys(['a', 2], ['a', 10])).toBeLessThan(0);
    expect(compareKeys(['b', 1], ['a', 9])).toBeGreaterThan(0);
    expect(compareKeys(['x'], ['x'])).toBe(0);
  });
});

describe('manifest', () => {
  it('refuses another format version, something that is not a dump, and broken JSON without quoting it', async () => {
    dir = await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-'));
    const file = join(dir, 'manifest.json');
    await writeFile(file, JSON.stringify({ format: 'seshatlas-dump', format_version: 2 }));
    await expect(readManifest(file)).rejects.toMatchObject({
      code: 'FORMAT_VERSION',
      message: 'the dump has format version 2; this tool reads version 1 only',
    });
    await writeFile(file, JSON.stringify({ format: 'other' }));
    await expect(readManifest(file)).rejects.toMatchObject({ code: 'DUMP' });
    await writeFile(file, `{"format": ${MARKER}`);
    await expect(readManifest(file)).rejects.toMatchObject({
      message: 'manifest.json is not valid JSON',
    });
    await writeFile(
      file,
      JSON.stringify({ format: 'seshatlas-dump', format_version: 1, tables: [{ name: '../x' }] }),
    );
    await expect(readManifest(file)).rejects.toMatchObject({ code: 'DUMP' });
    await expect(readManifest(join(dir, 'none.json'))).rejects.toMatchObject({ code: 'DUMP' });
  });
});

describe('fitness scan', () => {
  it('passes a sound database', async () => {
    db = await openSqliteDb(':memory:');
    await fillAllTables(db, 2);
    expect(await fitness(db, { keepSessions: true })).toEqual([]);
    const checks = await preflight(db);
    expect(checks.every((c) => c.ok)).toBe(true);
  });

  it('finds every unfit value and broken foreign key, naming table, row and column but never the value', async () => {
    db = await openSqliteDb(':memory:');
    await fillAllTables(db, 2);
    const raw = sqliteClient(db);
    raw.prepare('UPDATE users SET username = ? WHERE rowid = 1').run(`a\0${MARKER}`);
    raw.prepare('UPDATE settings SET data = ? WHERE rowid = 1').run(`{${MARKER}`);
    raw.prepare('UPDATE settings SET mcp_enabled = 2 WHERE rowid = 2').run();
    raw
      .prepare('UPDATE instance_settings SET default_quota_bytes = ? WHERE rowid = 1')
      .run(2n ** 53n + 1n);
    raw.prepare('UPDATE placements SET sequence = ? WHERE rowid = 1').run(MARKER);
    raw.prepare('UPDATE placements SET rotation_deg = 9e999 WHERE rowid = 2').run();
    raw.prepare("UPDATE tags SET color = x'00ff' WHERE rowid = 1").run();
    raw.pragma('foreign_keys = OFF');
    raw.prepare("UPDATE reading_tags SET reading_id = 'gone' WHERE rowid = 1").run();
    raw.pragma('foreign_keys = ON');
    const problems = await fitness(db);
    expect(problems.join('\n')).not.toContain(MARKER);
    expect(problems).toEqual(
      expect.arrayContaining([
        'foreign key: a row of reading_tags points at no row of readings',
        // the fixture's ids hold spaces, so they are not shown; real ids (ULIDs) are
        expect.stringMatching(/^users row 1 in key order \(id not shown\): username holds a NUL/),
        expect.stringMatching(/^settings row 1 .*: data is not valid JSON$/),
        expect.stringMatching(/^settings row 2 .*: mcp_enabled is not a boolean$/),
        expect.stringMatching(/^instance_settings row 1 .*: default_quota_bytes is not an integer/),
        expect.stringMatching(/^placements row 1 .*: sequence is not an integer/),
        expect.stringMatching(/^placements row 2 .*: rotation_deg is not a finite number$/),
        expect.stringMatching(
          /^tags row 1 in key order \(user_id not shown, name not shown\): color is not text$/,
        ),
      ]),
    );
    expect(problems).toHaveLength(8);
    const checks = await preflight(db);
    expect(checks.find((c) => c.name === 'source data fitness')?.ok).toBe(false);
  });
});

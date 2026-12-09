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

  it("refuses JSON text whose strings or keys hold a NUL or an unpaired surrogate escape, which PostgreSQL's jsonb refuses", () => {
    const refused =
      "holds a NUL or a lone surrogate in a JSON string or key, which PostgreSQL's jsonb refuses";
    const json = (text: string) => problemOf('json-text', true, text, 'sqlite');
    for (const bad of [
      '{"a":"\\ud800"}', // a lone high surrogate
      '{"a":"x\\udc00y"}', // a lone low one, inside a text
      '{"a":"\\uD800"}', // the hex digits in capitals
      '{"a":"\\ud800\\u0041"}', // a high one that no low one follows
      '{"a":"\\udc00\\ud800"}', // a low one, then a high one: not a pair
      '{"a":"\\u0000"}',
      '{"a":"x\\u0000y"}',
      '{"\\u0000":1}', // a key
      '{"ok":{"\\ud800":1}}', // a nested key
      '["x",{"y":["\\udc00"]}]', // a nested value
      '"\\u0000"', // the document is the string
      '{"a":"\\ud83d\\ude00\\ud800"}', // a valid pair, then a lone one
    ])
      expect(json(bad), bad).toBe(refused);
    for (const fine of [
      '{"a":"\\ud83d\\ude00"}', // a valid pair, written as two escapes
      '{"a":"\u{1F600}"}', // the same character, written as itself
      '{"a":"C:\\\\users"}', // an escaped backslash before a u: the text `\users`
      '{"a":"\\\\u0000"}', // an escaped backslash, then the five characters u0000: no NUL
      '{"a":"\\u00e9\\u0041"}', // escapes of ordinary characters
      '{"a":"\\u001f\\n"}', // other controls are not the concern here
      '{"a":["x",null,true,1.5],"b":{}}',
      '"plain"',
      '[]',
      'null',
    ])
      expect(json(fine), fine).toBeUndefined();
    // a deep document is walked without recursion
    expect(json(`${'['.repeat(50_000)}"\\u0000"${']'.repeat(50_000)}`)).toBe(refused);
    // a dump line says the same, in a column that holds JSON
    const settings = spec('settings');
    const line = (data: string) => `["u1",${JSON.stringify(data)},true,null,"x"]`;
    const err = thrown(() =>
      decodeLine(settings, line(`{"a":"\\ud800${MARKER}"}`), 'settings.ndjson line 5', 5),
    );
    expect(err.code).toBe('UNFIT');
    expect(err.message).toBe(
      `settings.ndjson line 5, settings row 5 in key order (user_id u1): data ${refused}`,
    );
    expect(
      decodeLine(settings, line('{"a":"\\ud83d\\ude00"}'), 'settings.ndjson line 6', 6),
    ).toHaveLength(5);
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

  it("finds an author document that PostgreSQL's jsonb refuses, by table, row and column, and passes a clean one and a valid pair", async () => {
    db = await openSqliteDb(':memory:');
    await fillAllTables(db, 4);
    const author = (name: string) =>
      JSON.stringify({ type: 'llm', name, provider: 'anthropic', model: 'm', client_id: 'c' });
    const raw = sqliteClient(db);
    const set = raw.prepare('UPDATE interpretations SET author = ? WHERE rowid = ?');
    set.run(author(`a\ud800${MARKER}`), 1); // JSON.stringify spells a lone surrogate as the escape \ud800
    set.run(author(`fine ${MARKER} \u{1F600}`), 2); // a valid pair, written as itself
    set.run(author(`fine ${MARKER}`).replace(MARKER, '\\ud83d\\ude00'), 3); // a valid pair, written as two escapes
    set.run(author(`x\0${MARKER}`), 4); // JSON.stringify spells a NUL as the escape \u0000
    const problems = await fitness(db);
    expect(problems.join('\n')).not.toContain(MARKER);
    // rows are numbered in key order, not in the order they were written
    const order = (
      raw.prepare('SELECT rowid AS r FROM interpretations ORDER BY id').all() as { r: number }[]
    ).map((x) => x.r);
    const reported = [1, 4].map((rowid) => order.indexOf(rowid) + 1).sort((a, b) => a - b);
    expect(problems).toEqual(
      reported.map(
        (n) =>
          `interpretations row ${n} in key order (id not shown): author holds a NUL or a lone surrogate in a JSON string or key, which PostgreSQL's jsonb refuses`,
      ),
    );
    const checks = await preflight(db);
    expect(checks.find((c) => c.name === 'source data fitness')?.ok).toBe(false);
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

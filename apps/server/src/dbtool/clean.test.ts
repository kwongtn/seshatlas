// sqlite-only: plants NUL characters and JSON escapes with sqliteClient and reads the source back raw, to prove the source is not touched.
// `--clean` (ADR-0151): a cell PostgreSQL would refuse is mended in the copy with `wellFormed`'s rule, never in the source, noted
// by table, row and column and never by value; a key is never mended. SQLite on both ends; the PostgreSQL end of the same engine
// is proved through the CLI (packages/cli/src/db.test.ts).
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { wellFormed } from '@seshatlas/core';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../db/exec.js';
import { openSqliteDb, sqliteClient } from '../db/sqlite.js';
import { copy } from './copy.js';
import { exportDump } from './export.js';
import { fitness, preflight } from './fitness.js';
import { fillAllTables, readOnly } from './fixtures-dbtool.js';
import { CleanReport, mend, mendJsonEscapes, problemOf } from './format.js';
import { formatReport, importDump } from './index.js';

const MARKER = 'SECRET-MARKER';

describe('mending a JSON document', () => {
  // Every pair is [what is written in a JSON string, what mending makes of it, standing alone].
  const pieces: [string, string][] = [
    ['a', 'a'],
    ['灯塔', '灯塔'],
    ['\\u0000', ''],
    ['\\ud800', '\\ufffd'],
    ['\\uDC00', '\\ufffd'],
    ['\\ud83d\\ude00', '\\ud83d\\ude00'],
    ['\\uD83D\\uDE00', '\\uD83D\\uDE00'],
    ['\\\\u0000', '\\\\u0000'], // an escaped backslash, then the five characters u0000: no NUL at all
    ['\\\\\\u0000', '\\\\'], // an escaped backslash, then a real NUL escape
    ['\\\\', '\\\\'],
    ['\\"', '\\"'],
    ['\\n', '\\n'],
    ['\\u0041', '\\u0041'],
    ['\\ud800\\u0041', '\\ufffd\\u0041'],
    ['\\ud800\\ud83d\\ude00', '\\ufffd\\ud83d\\ude00'],
    ['\\udc00\\ud800', '\\ufffd\\ufffd'],
  ];

  // The meaning of a document, written as the parsed value: every string and key made well-formed.
  const meaning = (v: unknown): unknown =>
    typeof v === 'string'
      ? wellFormed(v)
      : Array.isArray(v)
        ? v.map(meaning)
        : v !== null && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [wellFormed(k), meaning(x)]))
          : v;

  // mulberry32: the same sequence on every run (the no-randomness guard, and a failure that can be run again).
  const seeded = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  it('mends each piece alone as wellFormed would, and leaves a fit document byte for byte as it was', () => {
    for (const [written, mended] of pieces) {
      const doc = `{"k${written}":["${written}"]}`;
      const out = mendJsonEscapes(doc);
      expect(out, written).toBe(`{"k${mended}":["${mended}"]}`);
      expect(mendJsonEscapes(out), `idempotent: ${written}`).toBe(out);
    }
    const fit = '{ "a" : [1.0, "\\u0041\\ud83d\\ude00", {"b\\\\u0000": null}],\n "z":"\\\\" }';
    expect(mendJsonEscapes(fit)).toBe(fit);
    expect(mend('json-text', fit)).toBe(fit);
  });

  it('keeps the meaning of 2000 generated documents: parsed, the result is the original with every string and key made well-formed, and PostgreSQL would take it', () => {
    const next = seeded(20261210);
    const some = () => {
      let s = '';
      for (let n = Math.floor(next() * 5); n >= 0; n--)
        s += (pieces[Math.floor(next() * pieces.length)] as [string, string])[0];
      return s;
    };
    for (let i = 0; i < 2000; i++) {
      const doc = `{"${some()}":"${some()}","${some()}":["${some()}",{"${some()}":"${some()}"}]}`;
      const original = JSON.parse(doc);
      const out = mend('json-text', doc) as string;
      expect(JSON.parse(out), doc).toEqual(meaning(original));
      expect(problemOf('json-text', true, out, 'sqlite'), doc).toBeUndefined();
      expect(mendJsonEscapes(out), doc).toBe(out);
      if (!problemOf('json-text', true, doc, 'sqlite')) expect(out, doc).toBe(doc);
    }
  });

  it('mends text as wellFormed does, and leaves what is not text to the caller', () => {
    expect(mend('text', `a\0b\ud800${MARKER}`)).toBe(`ab�${MARKER}`);
    expect(mend('text', 'fine \u{1F600}')).toBe('fine \u{1F600}');
    expect(mend('int', 5)).toBeUndefined();
    expect(mend('bool', true)).toBeUndefined();
    expect(mend('text', null)).toBeUndefined();
    expect(mend('real', 'x')).toBeUndefined();
  });
});

const open: Db[] = [];
const dirs: string[] = [];
afterEach(async () => {
  for (const db of open.splice(0)) await db.close();
  for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
});
const fresh = async () => {
  const db = await openSqliteDb(':memory:');
  open.push(db);
  return db;
};
const scratch = async () => {
  const d = await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-'));
  dirs.push(d);
  return d;
};
const text = (db: Db, query: string, ...args: unknown[]) =>
  Object.values(
    sqliteClient(db)
      .prepare(query)
      .get(...args) as Record<string, unknown>,
  )[0];

// Three rows everywhere; row 2 of users and of settings and row 3 of interpretations carry what PostgreSQL refuses.
const DOC = '{"a":"x\\u0000y","b\\ud800":"ok","c":"\\ud83d\\ude00"}';
const MENDED_DOC = '{"a":"xy","b\\ufffd":"ok","c":"\\ud83d\\ude00"}';
async function unfitSource() {
  const src = await fresh();
  await fillAllTables(src, 3);
  const raw = sqliteClient(src);
  raw.prepare('UPDATE users SET username = ? WHERE rowid = 2').run(`x\0${MARKER}`);
  raw.prepare('UPDATE settings SET data = ? WHERE rowid = 2').run(DOC);
  raw
    .prepare('UPDATE interpretations SET author = ? WHERE rowid = 3')
    .run(JSON.stringify({ type: 'llm', name: `a\ud800${MARKER}`, provider: 'p', model: 'm' }));
  return src;
}
const NOTED = [
  /^users row \d+ in key order \(id not shown\): username$/,
  /^settings row \d+ in key order \(user_id not shown\): data$/,
  /^interpretations row \d+ in key order \(id not shown\): author$/,
];

describe('copying with --clean', () => {
  it('refuses without it, by table and row, and copies with it: the source untouched, every mended cell noted, none by value', async () => {
    const src = await unfitSource();
    const bad = await copy(readOnly(src), await fresh()).catch((e: Error) => e);
    expect(bad).toMatchObject({ code: 'UNFIT' });
    expect((bad as Error).message).not.toContain(MARKER);

    const clean = new CleanReport();
    const dst = await fresh();
    const r = await copy(readOnly(src), dst, { clean });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    const lines = clean.lines();
    expect(lines).toHaveLength(3);
    for (const re of NOTED) expect(lines.filter((l) => re.test(l))).toHaveLength(1);
    expect(lines.join('\n')).not.toContain(MARKER);
    expect(formatReport(r.report)).not.toContain(MARKER);

    // the copy holds the mended values; the source still holds what it held
    const id = text(src, 'SELECT id FROM users WHERE rowid = 2');
    expect(text(dst, 'SELECT username FROM users WHERE id = ?', id)).toBe(`x${MARKER}`);
    expect(text(src, 'SELECT username FROM users WHERE id = ?', id)).toBe(`x\0${MARKER}`);
    const owner = text(src, 'SELECT user_id FROM settings WHERE rowid = 2');
    expect(text(dst, 'SELECT data FROM settings WHERE user_id = ?', owner)).toBe(MENDED_DOC);
    expect(text(src, 'SELECT data FROM settings WHERE user_id = ?', owner)).toBe(DOC);
    expect(await fitness(dst)).toEqual([]);
    expect((await fitness(src)).length).toBeGreaterThan(0);
  });

  it('the scan and the preflight see through --clean the same way, and still refuse what cannot be mended', async () => {
    const src = await unfitSource();
    expect((await fitness(src)).length).toBe(3);
    const clean = new CleanReport();
    expect(await fitness(src, { clean })).toEqual([]);
    expect(clean.size).toBe(3);
    const checks = await preflight(readOnly(src), undefined, { clean: new CleanReport() });
    expect(checks.every((c) => c.ok)).toBe(true);

    // a column that is not text, and a key, stay refusals
    sqliteClient(src).prepare('UPDATE settings SET mcp_enabled = 2 WHERE rowid = 1').run();
    sqliteClient(src).prepare('UPDATE tags SET name = ? WHERE rowid = 1').run(`k\0${MARKER}`);
    const problems = await fitness(src, { clean: new CleanReport() });
    expect(problems).toHaveLength(2);
    expect(problems.join('\n')).not.toContain(MARKER);
    expect(problems.find((p) => p.startsWith('tags row'))).toMatch(
      /name holds a NUL character, which PostgreSQL cannot store$/,
    );
    const err = await copy(readOnly(src), await fresh(), { clean: new CleanReport() }).catch(
      (e: Error) => e,
    );
    expect(err).toMatchObject({ code: 'UNFIT' });
    expect((err as Error).message).not.toContain(MARKER);
  });

  it('writes the mended form into a dump, which imports and verifies; without --clean the export refuses', async () => {
    const src = await unfitSource();
    const dir = join(await scratch(), 'dump');
    await expect(exportDump(readOnly(src), join(await scratch(), 'no'))).rejects.toMatchObject({
      code: 'UNFIT',
    });
    const clean = new CleanReport();
    const m = await exportDump(readOnly(src), dir, { clean });
    expect(clean.size).toBe(3);
    const users = await readFile(join(dir, 'users.ndjson'), 'utf8');
    expect(users).not.toContain('\\u0000');
    expect(users).toContain(`x${MARKER}`);
    expect(m.tables.every((t) => t.sha256 === t.checksum)).toBe(true);

    const dst = await fresh();
    const r = await importDump(dir, dst);
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(await fitness(dst)).toEqual([]);
  });
});

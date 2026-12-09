// The portable SQL fragments (db/fragments.ts) on real databases: ONE fixture, run on SQLite and (with
// SESHATLAS_TEST_DATABASE_URL, which `corepack pnpm test:pg` requires) on PostgreSQL 19, so a row that one backend selects and the
// other does not shows up here first. The rendering tests pin the SQLite text byte for byte as the call sites wrote it before M11.2.
// The PostgreSQL scratch database is named m11c_* and dropped at the end; no value is ever put into a statement text.
import { type SQL, sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backend } from './backend.js';
import { type Db, isDbError } from './exec.js';
import { type Fragments, fragmentsFor, jsonArrayHas, jsonAt, textContains } from './fragments.js';
import { openPgDb } from './pg.js';
import * as pgSchema from './schema.pg.js';
import * as liteSchema from './schema.sqlite.js';
import { openSqliteDb } from './sqlite.js';

const url = process.env.SESHATLAS_TEST_DATABASE_URL;
const lite = new SQLiteSyncDialect();
const pgd = new PgDialect();

describe('rendering', () => {
  const r = (kind: 'sqlite' | 'pg', q: SQL) => {
    const { sql: text, params } = (kind === 'pg' ? pgd : lite).sqlToQuery(q);
    return { sql: text, params };
  };

  it('SQLite: the text the call sites wrote before the port, byte for byte, values as parameters', () => {
    const f = fragmentsFor('sqlite');
    expect(r('sqlite', f.jsonAt(liteSchema.readings.reader, ['id']))).toEqual({
      sql: `json_extract("readings"."reader", '$.id')`,
      params: [],
    });
    expect(r('sqlite', f.jsonAt(sql`r.reader`, ['id']))).toEqual({
      sql: `json_extract(r.reader, '$.id')`,
      params: [],
    });
    expect(r('sqlite', f.jsonAt(liteSchema.revisions.snapshot, ['querent', 'id']))).toEqual({
      sql: `json_extract("revisions"."snapshot", '$.querent.id')`,
      params: [],
    });
    expect(r('sqlite', f.jsonArrayHas(liteSchema.readings.mentions, 'x'))).toEqual({
      sql: `EXISTS (SELECT 1 FROM json_each("readings"."mentions") j WHERE j.value = ?)`,
      params: ['x'],
    });
    expect(r('sqlite', f.jsonArrayHas(sql`r.mentions`, 'x'))).toEqual({
      sql: 'EXISTS (SELECT 1 FROM json_each(r.mentions) j WHERE j.value = ?)',
      params: ['x'],
    });
    expect(r('sqlite', f.textContains(liteSchema.tags.name, 'ab'))).toEqual({
      sql: 'instr("tags"."name", ?) > 0',
      params: ['ab'],
    });
  });

  it('PostgreSQL: a cast and an operator, the path in the text, values as parameters', () => {
    const f = fragmentsFor('pg');
    expect(r('pg', f.jsonAt(pgSchema.readings.reader, ['id']))).toEqual({
      sql: `("readings"."reader"::jsonb #>> '{id}')`,
      params: [],
    });
    expect(r('pg', f.jsonAt(sql`r.reader`, ['querent', 'id']))).toEqual({
      sql: `(r.reader::jsonb #>> '{querent,id}')`,
      params: [],
    });
    expect(r('pg', f.jsonArrayHas(pgSchema.exportRecords.entity_ids, 'x'))).toEqual({
      sql: 'coalesce("export_records"."entity_ids"::jsonb @> to_jsonb($1::text), false)',
      params: ['x'],
    });
    expect(r('pg', f.textContains(pgSchema.tags.name, 'ab'))).toEqual({
      sql: 'strpos("tags"."name", $1) > 0',
      params: ['ab'],
    });
  });

  it('the exports the server uses are the rendering of the backend this process loaded', () => {
    const f = fragmentsFor(backend);
    const same = (a: SQL, b: SQL) => expect(r(backend, a)).toEqual(r(backend, b));
    same(jsonAt(sql`r.reader`, 'querent', 'id'), f.jsonAt(sql`r.reader`, ['querent', 'id']));
    same(jsonArrayHas(sql`r.mentions`, 'x'), f.jsonArrayHas(sql`r.mentions`, 'x'));
    same(textContains(sql`t.name`, 'x'), f.textContains(sql`t.name`, 'x'));
  });

  it('a path that is not plain identifiers is refused before any SQL exists (it is written into the text)', () => {
    for (const kind of ['sqlite', 'pg'] as const)
      for (const bad of [[], [''], ['a.b'], ["a'b"], ['a b'], ['$'], ['1a'], ['a', 'b}'], ['a,b']])
        expect(() => fragmentsFor(kind).jsonAt(sql`x`, bad)).toThrow(/plain identifiers/);
  });
});

interface Target {
  kind: 'sqlite' | 'pg';
  db: Db;
  close(): Promise<void>;
}
let seq = 0;

async function sqliteTarget(): Promise<Target> {
  const db = await openSqliteDb(':memory:');
  return { kind: 'sqlite', db, close: () => db.close() };
}

async function pgTarget(): Promise<Target> {
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  const name = `m11c_${process.pid}_${Date.now().toString(36)}_${seq++}`;
  await admin.query(`CREATE DATABASE "${name}"`);
  const scratch = new URL(url as string);
  scratch.pathname = `/${name}`;
  const db = await openPgDb({ connectionString: scratch.toString(), max: 2 });
  return {
    kind: 'pg',
    db,
    close: async () => {
      await db.close();
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    },
  };
}

/** A table of (id, body) rows, for one fragment. */
async function load(db: Db, table: string, rows: readonly [string, string | null][]) {
  await db.rawExec(sql`CREATE TABLE ${sql.identifier(table)} (id text PRIMARY KEY, body text)`);
  for (const [id, body] of rows)
    await db.rawExec(sql`INSERT INTO ${sql.identifier(table)} (id, body) VALUES (${id}, ${body})`);
}

/** The ids a WHERE condition selects, sorted here (code units), so no collation decides. */
const where = async (db: Db, table: string, cond: SQL) =>
  (await db.rawRows<{ id: string }>(sql`SELECT id FROM ${sql.identifier(table)} WHERE ${cond}`))
    .map((r) => r.id)
    .sort();
const sorted = (ids: string[]) => [...ids].sort();
/** The value of an expression for every row, by id. */
const values = async (db: Db, table: string, expr: SQL) =>
  Object.fromEntries(
    (
      await db.rawRows<{ id: string; v: unknown }>(
        sql`SELECT id, ${expr} AS v FROM ${sql.identifier(table)}`,
      )
    ).map((r) => [r.id, r.v]),
  );

const targets: [string, boolean, () => Promise<Target>][] = [
  ['SQLite', false, sqliteTarget],
  ['PostgreSQL 19', !url, pgTarget],
];

for (const [name, skip, open] of targets)
  describe.skipIf(skip)(`the fragments on ${name}`, () => {
    let t: Target;
    let f: Fragments;
    beforeAll(async () => {
      t = await open();
      f = fragmentsFor(t.kind);
    }, 60_000);
    afterAll(async () => {
      await t?.close();
    });

    it('jsonAt: the text at a path; NULL for a missing key, a NULL column, a JSON null and a document that is not an object', async () => {
      await load(t.db, 'at_docs', [
        ['obj-a', '{"id":"a","x":{"id":"deep"}}'],
        ['obj-b', '{"id":"b","x":"not an object"}'],
        ['unicode', '{"id":"日本語-ß \\"q\\" \\\\"}'],
        ['missing', '{"other":"a"}'],
        ['sql-null', null],
        ['json-null', 'null'],
        ['member-null', '{"id":null,"x":null}'],
        ['array', '["a","b"]'],
        ['array-of-objects', '[{"id":"a"}]'],
        ['empty-array', '[]'],
        ['empty-object', '{}'],
        ['string-doc', '"a"'],
        ['number-doc', '5'],
        ['bool-doc', 'true'],
      ]);
      expect(await values(t.db, 'at_docs', f.jsonAt(sql`body`, ['id']))).toEqual({
        'obj-a': 'a',
        'obj-b': 'b',
        unicode: '日本語-ß "q" \\',
        missing: null,
        'sql-null': null,
        'json-null': null,
        'member-null': null,
        array: null,
        'array-of-objects': null,
        'empty-array': null,
        'empty-object': null,
        'string-doc': null,
        'number-doc': null,
        'bool-doc': null,
      });
      expect(await values(t.db, 'at_docs', f.jsonAt(sql`body`, ['x', 'id']))).toEqual({
        'obj-a': 'deep',
        'obj-b': null, // x is a string: no member to read
        unicode: null,
        missing: null,
        'sql-null': null,
        'json-null': null,
        'member-null': null,
        array: null,
        'array-of-objects': null,
        'empty-array': null,
        'empty-object': null,
        'string-doc': null,
        'number-doc': null,
        'bool-doc': null,
      });
    });

    it('jsonAt: compared with a bound value it selects the same rows; coalesce(.., "") IN (..) never selects a missing one', async () => {
      const at = f.jsonAt(sql`body`, ['id']);
      expect(await where(t.db, 'at_docs', sql`${at} = ${'a'}`)).toEqual(['obj-a']);
      expect(await where(t.db, 'at_docs', sql`${at} IN (${'a'}, ${'b'})`)).toEqual([
        'obj-a',
        'obj-b',
      ]);
      // the shape of mcp/visibility.ts: NOT (.. OR coalesce(json id, '') IN ids OR ..) keeps every row that names none of them
      expect(
        await where(t.db, 'at_docs', sql`NOT (coalesce(${at}, '') IN (${'a'}, ${'b'}))`),
      ).toEqual(
        sorted([
          'array',
          'array-of-objects',
          'bool-doc',
          'empty-array',
          'empty-object',
          'json-null',
          'member-null',
          'missing',
          'number-doc',
          'sql-null',
          'string-doc',
          'unicode',
        ]),
      );
    });

    it('jsonAt: a number at the path is the one difference (documented in fragments.ts): 5 on SQLite, "5" on PostgreSQL', async () => {
      await load(t.db, 'num_docs', [['n', '{"id":5}']]);
      const at = f.jsonAt(sql`body`, ['id']);
      expect(await values(t.db, 'num_docs', at)).toEqual({ n: t.kind === 'pg' ? '5' : 5 });
      expect(await where(t.db, 'num_docs', sql`${at} = ${'5'}`)).toEqual(
        t.kind === 'pg' ? ['n'] : [],
      );
    });

    it('jsonArrayHas: true for an element, false (never NULL) for everything else, and the complement is exact', async () => {
      const rows: [string, string | null][] = [
        ['array', '["a","b"]'],
        ['array-other', '["c"]'],
        ['empty-array', '[]'],
        ['sql-null', null],
        ['json-null', 'null'],
        ['nested', '[["a"],{"k":"a"}]'],
        ['numbers', '[5,7]'],
        ['special', '["say \\"hi\\"","日本語","a\\\\b",""]'],
        ['dup', '["a","a"]'],
        ['string-doc', '"a"'],
        ['number-doc', '5'],
        ['object-doc', '{"k":"a"}'],
      ];
      await load(t.db, 'arr_docs', rows);
      const all = rows.map(([id]) => id).sort();
      const has = async (v: string) => {
        const yes = await where(t.db, 'arr_docs', f.jsonArrayHas(sql`body`, v));
        const no = await where(t.db, 'arr_docs', sql`NOT (${f.jsonArrayHas(sql`body`, v)})`);
        expect([...yes, ...no].sort()).toEqual(all); // never NULL: every row is on one side
        return yes;
      };
      // the object document is the documented difference: SQLite's json_each walks the member values of an object
      const onObject = (id: string) => (t.kind === 'sqlite' ? [id] : []);
      // a string document equal to the value is true on both (json_each yields a scalar as one row, `@>` holds a scalar of itself)
      expect(await has('a')).toEqual(
        sorted(['array', 'dup', 'string-doc', ...onObject('object-doc')]),
      );
      expect(await has('c')).toEqual(['array-other']);
      expect(await has('zzz')).toEqual([]);
      expect(await has('5')).toEqual([]); // a number in the array is not the text '5' on either backend
      expect(await has('')).toEqual(['special']);
      expect(await has('say "hi"')).toEqual(['special']);
      expect(await has('日本語')).toEqual(['special']);
      expect(await has('a\\b')).toEqual(['special']);
      // a container inside the array: SQLite's json_each yields its JSON text as the value, PostgreSQL never compares it to a string
      expect(await has('["a"]')).toEqual(t.kind === 'sqlite' ? ['nested'] : []);
    });

    it('jsonArrayHas and textContains: a value is a bound parameter, never SQL', async () => {
      const evil = `a"]'; DROP TABLE arr_docs; --`;
      expect(await where(t.db, 'arr_docs', f.jsonArrayHas(sql`body`, evil))).toEqual([]);
      expect(
        (await t.db.rawRows<{ n: number }>(sql`SELECT count(*) AS n FROM arr_docs`))[0]?.n,
      ).toBe(12);
      expect(await where(t.db, 'at_docs', f.textContains(sql`body`, evil))).toEqual([]);
      expect(
        (await t.db.rawRows<{ n: number }>(sql`SELECT count(*) AS n FROM at_docs`))[0]?.n,
      ).toBe(14);
    });

    it('textContains: a case-sensitive substring; the needle is text, not a pattern; NULL never matches', async () => {
      const rows: [string, string | null][] = [
        ['lower', 'abc'],
        ['upper', 'ABC'],
        ['japanese', '日本語テキスト'],
        ['percent', 'a%b'],
        ['underscore', 'a_b'],
        ['empty', ''],
        ['sql-null', null],
      ];
      await load(t.db, 'texts', rows);
      const has = (s: string) => where(t.db, 'texts', f.textContains(sql`body`, s));
      expect(await has('b')).toEqual(['lower', 'percent', 'underscore']);
      expect(await has('B')).toEqual(['upper']);
      expect(await has('本語')).toEqual(['japanese']);
      expect(await has('%')).toEqual(['percent']);
      expect(await has('_')).toEqual(['underscore']);
      expect(await has('zzz')).toEqual([]);
      expect(await has('abcd')).toEqual([]);
      // the empty needle is found in every non-NULL text, the empty one too, on both backends
      expect(await has('')).toEqual(
        sorted(['empty', 'japanese', 'lower', 'percent', 'underscore', 'upper']),
      );
    });

    it('a corrupt (non-JSON) document fails the statement on both backends, as a DbError; it is not hidden', async () => {
      await load(t.db, 'corrupt', [
        ['ok', '{"id":"a"}'],
        ['bad', 'not json'],
      ]);
      for (const cond of [
        sql`${f.jsonAt(sql`body`, ['id'])} = ${'a'}`,
        f.jsonArrayHas(sql`body`, 'a'),
      ]) {
        const failed = await where(t.db, 'corrupt', cond).then(
          () => undefined,
          (e: unknown) => e,
        );
        expect(isDbError(failed)).toBe(true);
      }
    });
  });

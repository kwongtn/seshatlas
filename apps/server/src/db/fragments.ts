// The portable SQL fragments (M11.2, docs/handoffs/m11-contracts.md section 8 rule 5): the three expressions the server writes
// as raw SQL that SQLite and PostgreSQL spell differently, rendered for the backend this process loaded (db/backend.ts, the
// same switch that hands out the tables). Everything else stays in the Drizzle builder; a fourth expression is added here,
// with its row in the table of fragments.test.ts, never at a call site.
//
//   jsonAt(doc, ...path)     the text at a path of a JSON document held in a text column
//                            SQLite  json_extract(doc, '$.a.b')            PostgreSQL  (doc::jsonb #>> '{a,b}')
//   jsonArrayHas(doc, v)     this JSON array in a text column holds this string
//                            SQLite  EXISTS (SELECT 1 FROM json_each(doc) j WHERE j.value = v)
//                            PostgreSQL  coalesce(doc::jsonb @> to_jsonb(v::text), false)
//   textContains(text, s)    the text holds s (a case-sensitive substring, as `instr(...) > 0`)
//                            SQLite  instr(text, s) > 0                    PostgreSQL  strpos(text, s) > 0
//
// What both backends do the same, and what the shared fixture of fragments.test.ts pins on each: a missing key, a NULL column,
// a JSON `null` and a document that is not an object (an array, a string, a number) give NULL from `jsonAt`; the same, or an
// empty array, give "no" (never NULL, never an error) from `jsonArrayHas`; a value is only ever a bound parameter. A corrupt
// (non-JSON) text value fails the query on both. The path is the one thing written into the SQL text: plain identifiers only,
// checked here, so nothing a person wrote can reach it.
//
// Where they differ (none of it occurs in the columns that use them: every document is written by JSON.stringify of a validated
// value, and the ids are UUID or ULID strings):
//   - `jsonAt` yields TEXT on PostgreSQL and the JSON value's own type on SQLite: a number at the path is 5 there and '5' here.
//     The paths read (a reader's `id`, `querent.id`, `client_id`, `trigger`) hold strings.
//   - `jsonArrayHas` on an OBJECT document is false on PostgreSQL, while SQLite's json_each walks the member values; `mentions`
//     and `entity_ids` are string arrays. `@>` keeps the other edges of json_each: false for a number in the array (5 is not
//     '5' there either) and true for a string document equal to the value (json_each yields a scalar as one row).
//   - Two equal keys and JSON5: SQLite's json_extract reads the FIRST of two equal keys and accepts `{id:"x"}`; PostgreSQL's jsonb
//     keeps the LAST and refuses JSON5. JSON.stringify writes neither, so only a hand-edited SQLite file that a tool moved over
//     could hold one (the dump preflight parses with JSON.parse, which accepts duplicate keys).
//   - PostgreSQL's jsonb refuses a string with a `\u0000` or an unpaired surrogate escape ANYWHERE in the document (22P05 or
//     22P02) where SQLite answers: the cast fails the query, it never answers NULL (a NULL would let `hiddenSql` keep a reading
//     it should hide). Documents of ids and fixed words cannot hold one, but several columns carry a person's or an app's text
//     (`readings.reader` and `querent` labels, `revisions.snapshot`, `interpretations.author`, the audit `details`). What keeps such
//     a string out of these queries: the PostgreSQL JSON codec cleans every string VALUE on write (`db/pg-codecs.ts`; object keys
//     are not reached), the dump preflight refuses a journal that holds one (`dbtool/format.ts`), and a query that reads rows of
//     several accounts carries a `user_id` condition wherever it can. What is left is a row written before the codec: a SQLite
//     journal moved over by a tool that does not scan, or a PostgreSQL database that ran before it (docs/handoffs/m11-notes/t3-J.md).
import { type AnyColumn, type SQL, sql } from 'drizzle-orm';
import { backend } from './backend.js';

/** A text column that holds JSON (or text), or SQL that yields one (`sql\`r.reader\`` for an alias the query declares). */
export type Doc = AnyColumn | SQL;

export interface Fragments {
  /** The text at the path (`['querent', 'id']`) of the JSON document in `doc`; NULL when there is none. */
  jsonAt(doc: Doc, path: readonly string[]): SQL;
  /** True when the JSON array in `doc` holds the string `value`; false (never NULL) for anything else. */
  jsonArrayHas(doc: Doc, value: string): SQL;
  /** True when `text` holds `needle`; NULL when `text` is NULL. */
  textContains(text: Doc, needle: string): SQL;
}

const KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** The path is written into the SQL text, so it is a plain identifier path or nothing. */
function keys(path: readonly string[]): string[] {
  if (path.length === 0 || !path.every((k) => KEY.test(k)))
    throw new Error('a JSON path is made of plain identifiers (letters, digits, underscore)');
  return [...path];
}

const SQLITE: Fragments = {
  jsonAt: (doc, path) => sql`json_extract(${doc}, ${sql.raw(`'$.${keys(path).join('.')}'`)})`,
  jsonArrayHas: (doc, value) =>
    sql`EXISTS (SELECT 1 FROM json_each(${doc}) j WHERE j.value = ${value})`,
  textContains: (text, needle) => sql`instr(${text}, ${needle}) > 0`,
};

const PG: Fragments = {
  jsonAt: (doc, path) => sql`(${doc}::jsonb #>> ${sql.raw(`'{${keys(path).join(',')}}'`)})`,
  jsonArrayHas: (doc, value) => sql`coalesce(${doc}::jsonb @> to_jsonb(${value}::text), false)`,
  textContains: (text, needle) => sql`strpos(${text}, ${needle}) > 0`,
};

/** Both renderings, for the tests that run one fixture on both backends; the server uses the three functions below. */
export const fragmentsFor = (kind: 'sqlite' | 'pg'): Fragments => (kind === 'pg' ? PG : SQLITE);

const here = fragmentsFor(backend);
export const jsonAt = (doc: Doc, ...path: [string, ...string[]]): SQL => here.jsonAt(doc, path);
export const jsonArrayHas = (doc: Doc, value: string): SQL => here.jsonArrayHas(doc, value);
export const textContains = (text: Doc, needle: string): SQL => here.textContains(text, needle);

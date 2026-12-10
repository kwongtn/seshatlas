// The drift test of the purge lists (ADR-0157, db/purge-tables.ts). A purge on PostgreSQL rewrites the tables it touched; a table that holds a
// copy of the purged text and is in no list keeps that copy for ever. So this test knows every table, and fails, with what to do, when
//   1. a table is in no list and not in NOT_REWRITTEN (a new table nobody decided about),
//   2. a table that a purge root reaches through foreign keys is missing from that purge's list,
//   3. a table that holds a reference with no foreign key (`owner_id`, `entity_id`...) is missing from the lists of the records it names,
//   4. a purge file deletes from or updates a table that its lists do not name (the scrub of an entity purge is the one no key shows).
// It reads the SQLite schema objects, which are the source of the tables on both backends, so it runs in both projects; on PostgreSQL it also
// compares the lists with the tables of the migrated database (that is where the search tables are).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTableName, is, sql } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { describe, expect, inject, it } from 'vitest';
import { openScratch } from '../test/pg-scratch.js';
import { backend } from './backend.js';
import {
  NOT_REWRITTEN,
  PURGE_KINDS,
  PURGE_TABLE_NAMES,
  PURGE_TABLES,
  type PurgeKind,
} from './purge-tables.js';
import * as lite from './schema.sqlite.js';

const here = dirname(fileURLToPath(import.meta.url));
const src = (file: string) => readFileSync(join(here, '..', file), 'utf8');

/** The tables of `schema.sqlite.ts` by name, with the facts this test needs. */
const configs = (Object.values(lite) as unknown[])
  .filter((v): v is SQLiteTable => is(v, SQLiteTable))
  .map((t) => getTableConfig(t));
const byName = new Map(configs.map((c) => [c.name, c]));
const exportOf = new Map(
  Object.entries(lite)
    .filter(([, v]) => is(v, SQLiteTable))
    .map(([key, v]) => [key, getTableName(v as SQLiteTable)]),
);
/** Tables of the PostgreSQL migrations that the SQLite schema does not have (ADR-0140, drizzle-pg/0001_search.sql): the derived search copies. */
const PG_ONLY = ['readings_search', 'entities_search'];
const ALL = [...byName.keys(), ...PG_ONLY];

const LIST = '`PURGE_TABLES` in apps/server/src/db/purge-tables.ts';
const WHY =
  'A purge on PostgreSQL leaves the old copy of what it deleted or updated in the table until the table is rewritten, so a table that ' +
  'holds a copy of the purged text and is missing from a list keeps it after "purge".';

/** The tables that reference `roots` through a foreign key, and those that reference them, and so on (the rows a delete takes or changes). */
function referencing(roots: readonly string[]): Set<string> {
  const reached = new Set<string>();
  const queue = [...roots];
  for (let next = queue.shift(); next !== undefined; next = queue.shift())
    for (const c of configs)
      if (
        !reached.has(c.name) &&
        c.foreignKeys.some((fk) => getTableName(fk.reference().foreignTable) === next)
      ) {
        reached.add(c.name);
        queue.push(c.name);
      }
  return reached;
}

describe('every table is decided about', () => {
  it('is in a purge list, or in NOT_REWRITTEN with its reason (and nowhere twice)', () => {
    const listed = new Set<string>(PURGE_TABLE_NAMES);
    const exempt = new Set(Object.keys(NOT_REWRITTEN));
    const problems = [
      ...ALL.filter((t) => !listed.has(t) && !exempt.has(t)).map(
        (t) =>
          `table "${t}" is in no purge list and not in NOT_REWRITTEN. ${WHY}\n    Decide: does a purge of a reading, an entity, a case or an account delete from it, update it, or take rows from it through a foreign key? Yes: add it to every kind of ${LIST} that does, and to \`person\`. No (instance-wide, nothing of a person): add it to NOT_REWRITTEN with the reason.`,
      ),
      ...[...listed, ...exempt]
        .filter((t) => !ALL.includes(t))
        .map(
          (t) =>
            `"${t}" is named in purge-tables.ts but is no table of the schema: a rename or a removal left it behind. Fix the name.`,
        ),
      ...[...exempt]
        .filter((t) => listed.has(t))
        .map((t) => `"${t}" is both in a purge list and in NOT_REWRITTEN: decide which.`),
    ];
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('has no table twice in a list', () => {
    for (const kind of PURGE_KINDS) {
      const names: readonly string[] = PURGE_TABLES[kind];
      expect(names.length, `${kind} names a table twice`).toBe(new Set(names).size);
    }
  });

  it('keeps `person` as the whole database but the instance-wide tables (it is also the order of a merged rewrite)', () => {
    const person = new Set<string>(PURGE_TABLES.person);
    const want = ALL.filter((t) => !(t in NOT_REWRITTEN));
    const missing = want.filter((t) => !person.has(t));
    const extra = [...person].filter((t) => !want.includes(t));
    expect(
      { missing, extra },
      `\`person\` in ${LIST} is every table an account can have a row in: the whole database but NOT_REWRITTEN. ${WHY}\n    Add the missing tables to \`person\`, or move an instance-wide table to NOT_REWRITTEN.`,
    ).toEqual({ missing: [], extra: [] });
    for (const kind of PURGE_KINDS)
      for (const t of PURGE_TABLES[kind])
        expect(person.has(t), `${t} of ${kind} is missing from person`).toBe(true);
  });
});

/** What each purge deletes from, by the root of its foreign keys. */
const ROOTS: Record<PurgeKind, readonly string[]> = {
  reading: ['readings'],
  entity: ['entities'],
  person: ['users'],
  case: ['rectification_cases'],
};

describe('what the foreign keys take with a purged row', () => {
  it.each(PURGE_KINDS)(
    'the %s purge names the root and every table that references it, through any chain',
    (kind) => {
      const need = [...ROOTS[kind], ...referencing(ROOTS[kind])];
      const have: readonly string[] = PURGE_TABLES[kind];
      const missing = need.filter((t) => !have.includes(t));
      expect(
        missing,
        `the ${kind} purge deletes from or changes ${missing.map((t) => `"${t}"`).join(', ')} through a foreign key, and it is missing from \`${kind}\` in ${LIST}. ${WHY}\n    Add it.`,
      ).toEqual([]);
    },
  );
});

/**
 * References that no foreign key declares: text columns that name a record by its id. The tables must be in the lists of the kinds they name;
 * an `owner_type` enum must be exactly the values mapped here, so a new owner type fails until it is mapped.
 */
const LOOSE: {
  table: string;
  column: string;
  /** The kinds whose lists must name `table` (the records the column can name). */
  kinds: readonly PurgeKind[];
  /** For a polymorphic column: its type column and, per value, the kind of record that value names. */
  typeColumn?: string;
  owners?: Record<string, PurgeKind>;
}[] = [
  {
    table: 'attachments',
    column: 'owner_id',
    kinds: ['reading', 'entity', 'person'],
    typeColumn: 'owner_type',
    owners: { reading: 'reading', interpretation: 'reading', entity: 'entity' },
  },
  {
    table: 'context_snapshots',
    column: 'owner_id',
    kinds: ['reading', 'entity', 'person'],
    typeColumn: 'owner_type',
    owners: { reading: 'reading', entity: 'entity' },
  },
  { table: 'reports', column: 'entity_id', kinds: ['entity', 'person'] }, // "plain text, no foreign key" (schema.sqlite.ts)
  { table: 'export_records', column: 'entity_ids', kinds: ['entity', 'person'] }, // a JSON list of entity ids
  { table: 'invites', column: 'used_by', kinds: ['person'] },
  { table: 'tombstones', column: 'user_id', kinds: ['person'] },
  { table: 'oauth_requests', column: 'user_id', kinds: ['person'] },
];

/** Id-like columns without a foreign key that name no record a purge removes: a pack, a feed, or the id of the row in a log of ids. */
const NOT_A_RECORD: Record<string, string> = {
  'audit_events.target_id':
    'an id in the audit trail (ids and counts, never text); the account purge deletes the account’s rows',
  'tombstones.record_id': 'the id of a purged record: an id and nothing else',
  'context_snapshots.provider_id': 'the id of a context provider (a built-in), not a record',
  'pack_overlays.deck_id': 'a deck pack id',
  'user_annotations.pack_id': 'a pack id',
  'packs.pack_id': 'a pack id',
  'readings.deck_id': 'a deck pack id',
  'readings.spread_id': 'a spread pack id',
  'settings.ics_feed_id': 'the id of the account’s calendar feed: no text',
};

describe('references no foreign key declares', () => {
  it('are all declared: an id-like column without a foreign key is in LOOSE or says why it is not a reference', () => {
    const unknown: string[] = [];
    for (const c of configs) {
      const keyed = new Set(
        c.foreignKeys.flatMap((fk) => fk.reference().columns.map((k) => k.name)),
      );
      for (const col of c.columns) {
        const name = `${c.name}.${col.name}`;
        if (!/(_id|_ids|_by)$/.test(col.name) || keyed.has(col.name)) continue;
        if (LOOSE.some((l) => l.table === c.name && l.column === col.name) || name in NOT_A_RECORD)
          continue;
        unknown.push(name);
      }
    }
    expect(
      unknown,
      `${unknown.join(', ')}: an id-like column with no foreign key may name a record a purge removes, and nothing then takes its rows when that record goes. ${WHY}\n    Add it to LOOSE in purge-tables.test.ts (with the kinds it can name, and its type column if it has one), or to NOT_A_RECORD with the reason.`,
    ).toEqual([]);
  });

  it.each(LOOSE)(
    '$table / $column: the column exists, and the table is in the lists of the records it names',
    (l) => {
      const config = byName.get(l.table);
      expect(config, `${l.table} is no table: the declaration is stale`).toBeDefined();
      const column = config?.columns.find((c) => c.name === l.column);
      expect(column, `${l.table}.${l.column} is no column: the declaration is stale`).toBeDefined();
      for (const kind of l.kinds)
        expect(
          (PURGE_TABLES[kind] as readonly string[]).includes(l.table),
          `${l.table}.${l.column} can name a record of the ${kind} purge and ${l.table} is missing from \`${kind}\` in ${LIST}. ${WHY}\n    Add it.`,
        ).toBe(true);
      if (l.typeColumn && l.owners) {
        const type = config?.columns.find((c) => c.name === l.typeColumn);
        expect(
          [...(type?.enumValues ?? [])].sort(),
          `${l.table}.${l.typeColumn} gained or lost a value: map every owner type to the kind of record it names in LOOSE (purge-tables.test.ts), and put ${l.table} in that kind's list. ${WHY}`,
        ).toEqual(Object.keys(l.owners).sort());
        for (const kind of Object.values(l.owners))
          expect(
            l.kinds,
            `${l.table} owner type names a ${kind} record: add the kind to LOOSE`,
          ).toContain(kind);
      }
    },
  );

  it('has no stale NOT_A_RECORD entry', () => {
    for (const name of Object.keys(NOT_A_RECORD)) {
      const [table, column] = name.split('.');
      expect(
        byName.get(table ?? '')?.columns.some((c) => c.name === column),
        `${name} is no column: delete the entry`,
      ).toBe(true);
    }
  });
});

/** The purge files, and the kinds of purge that run what they hold. A file lists the statements of its kinds only. */
const SOURCES: Record<string, readonly PurgeKind[]> = {
  'readings/purge.ts': ['reading', 'person'],
  'entities/purge.ts': ['entity'],
  'people/purge.ts': ['person'],
  'rectify/case-trash.ts': ['case'],
  'rectify/purge.ts': ['entity'],
  'context/snapshots.ts': ['reading', 'entity', 'person'],
};

/** `.update(t)`, `.delete(t)` and raw `DELETE FROM t` / `UPDATE t SET` in a source, as table names (an `const x = table;` alias is followed). */
function written(text: string): Set<string> {
  const alias = new Map<string, string>();
  for (const [, name, target] of text.matchAll(/^const (\w+) = (\w+);$/gm))
    alias.set(name ?? '', target ?? '');
  const out = new Set<string>();
  for (const [, id] of text.matchAll(/\.(?:update|delete)\(\s*(\w+)\s*\)/g)) {
    const table = exportOf.get(alias.get(id ?? '') ?? id ?? '');
    if (table) out.add(table);
  }
  for (const [, t] of text.matchAll(/\bDELETE\s+FROM\s+(\w+)/g)) out.add(t ?? '');
  for (const [, t] of text.matchAll(/\bUPDATE\s+(\w+)\s+SET\b/g)) out.add(t ?? '');
  return out;
}

describe('what the purge files delete from and update', () => {
  it.each(Object.entries(SOURCES))('%s names only tables its lists name', (file, kinds) => {
    const listed = new Set(kinds.flatMap((k) => PURGE_TABLES[k] as readonly string[]));
    const tables = written(src(file));
    expect(
      tables.size,
      `${file}: the scan found no statement: has the file moved?`,
    ).toBeGreaterThan(0);
    const missing = [...tables].filter((t) => !listed.has(t));
    expect(
      missing,
      `${file} deletes from or updates ${missing.map((t) => `"${t}"`).join(', ')}, and no ${kinds.join(' or ')} list in ${LIST} names it. ${WHY}\n    Add it to the lists of the purge this file belongs to (and to \`person\`).`,
    ).toEqual([]);
  });
});

const run = backend === 'pg' ? inject('pgRun') : undefined;

describe.skipIf(!run)('the migrated PostgreSQL database', () => {
  it('has exactly the tables the lists and NOT_REWRITTEN name', async () => {
    if (!run) return;
    const scratch = await openScratch(run);
    try {
      const rows = await scratch.db.rawRows<{ name: string }>(
        sql`SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'`,
      );
      const found = rows.map((r) => r.name).sort();
      const want = [...PURGE_TABLE_NAMES, ...Object.keys(NOT_REWRITTEN)].sort();
      const extra = found.filter((t) => !want.includes(t));
      const absent = want.filter((t) => !found.includes(t));
      expect(
        { extra, absent },
        `the database has ${extra.join(', ') || 'no extra table'} that no purge list decides about; and the lists name ${absent.join(', ') || 'no table'} that it does not have. ${WHY}`,
      ).toEqual({ extra: [], absent: [] });
    } finally {
      await scratch.db.close();
      await scratch.drop();
    }
  });
});

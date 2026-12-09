// The table set, its order and the schema hash (ADR-0145).
import { primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../db/exec.js';
import { openSqliteDb, sqliteClient } from '../db/sqlite.js';
import { pgSchema } from './backend.js';
import { TABLES, type TableSpec, tableSpecs } from './columns.js';
import { copyOrder, DERIVED, OrderError, SESSIONS } from './order.js';
import { assertSchema, catalogLines, hashLines, schemaHash, schemaLines } from './schema-hash.js';

let db: Db | undefined;
afterEach(async () => {
  await db?.close();
  db = undefined;
});

const spec = (name: string) => TABLES.find((t) => t.name === name) as TableSpec;
const col = (table: string, column: string) => spec(table).columns.find((c) => c.name === column);

describe('table specs', () => {
  it('describes the 41 tables identically from the SQLite and the PostgreSQL schema modules', () => {
    expect(TABLES).toHaveLength(41);
    expect(tableSpecs(pgSchema)).toEqual(TABLES);
  });

  it('maps the dialect column classes onto the neutral kinds', () => {
    expect(col('settings', 'data')?.kind).toBe('json-text');
    expect(col('settings', 'mcp_enabled')?.kind).toBe('bool');
    expect(col('placements', 'rotation_deg')?.kind).toBe('real');
    expect(col('readings', 'occurred_ms')?.kind).toBe('int');
    expect(col('users', 'role')?.kind).toBe('text');
    const identities = TABLES.flatMap((t) =>
      t.columns.filter((c) => c.identity).map((c) => `${t.name}.${c.name}`),
    );
    expect(identities).toEqual(['entities.seq', 'readings.seq']);
  });

  it('reads rows by the primary key, composite keys in key order, and identities by its unique index', () => {
    expect(spec('readings').key).toEqual(['seq']);
    expect(spec('tags').key).toEqual(['user_id', 'name']);
    expect(spec('entity_links').key).toEqual(['entity_id', 'target_id', 'relation']);
    expect(spec('identities').key).toEqual(['provider', 'subject']);
    expect(col('tags', 'name')?.pk).toBe(2);
    expect(col('identities', 'provider')?.pk).toBe(0);
  });
});

describe('key columns (review R-dbtool S1)', () => {
  it('refuses a key column that can hold NULL, because keyset pagination cannot go past it', () => {
    const loose = sqliteTable('loose', { a: text('a'), b: text('b') }, (t) => [
      primaryKey({ columns: [t.a, t.b] }),
    ]);
    expect(() => tableSpecs({ loose })).toThrow(/loose\.a is a key column that is not NOT NULL/);
    const tight = sqliteTable('tight', { a: text('a').notNull(), b: text('b').notNull() }, (t) => [
      primaryKey({ columns: [t.a, t.b] }),
    ]);
    expect(tableSpecs({ tight })[0]?.key).toEqual(['a', 'b']);
  });
});

describe('copy order', () => {
  it('copies every table but the sessions, parents first; a new table fails this list until it is decided', () => {
    const order = copyOrder();
    expect(order.map((t) => t.name).sort()).toEqual([
      'attachments',
      'audit_events',
      'client_scope_usage',
      'consent_records',
      'consent_texts',
      'context_snapshots',
      'entities',
      'entity_aliases',
      'entity_links',
      'entity_stories',
      'export_records',
      'followups',
      'identities',
      'instance_settings',
      'interpretations',
      'invites',
      'oauth_clients',
      'oauth_codes',
      'oauth_grants',
      'oauth_requests',
      'oauth_tokens',
      'pack_overlays',
      'packs',
      'permission_requests',
      'placements',
      'predictions',
      'pseudonym_counters',
      'reading_mentions',
      'reading_tags',
      'readings',
      'rectification_case_revisions',
      'rectification_cases',
      'reports',
      'revisions',
      'settings',
      'tags',
      'tombstones',
      'user_annotations',
      'user_prompts',
      'users',
    ]);
    const seen = new Set<string>();
    for (const t of order) {
      for (const p of t.parents) expect(seen.has(p), `${t.name} after ${p}`).toBe(true);
      seen.add(t.name);
    }
    expect(copyOrder({ keepSessions: true }).map((t) => t.name)).toContain(SESSIONS);
    expect(TABLES.filter((t) => t.selfReference)).toEqual([]);
    expect(Object.keys(DERIVED).filter((d) => TABLES.some((t) => t.name === d))).toEqual([]);
  });

  it('refuses a cycle, a self-reference and a reference to a table that is not copied', () => {
    const t = (name: string, parents: string[], selfReference = false): TableSpec => ({
      name,
      columns: [],
      key: ['id'],
      parents,
      selfReference,
    });
    expect(() => copyOrder({}, [t('a', ['b']), t('b', ['a'])])).toThrow(OrderError);
    expect(() => copyOrder({}, [t('a', [], true)])).toThrow(/references itself/);
    expect(() => copyOrder({}, [t('a', [SESSIONS]), t(SESSIONS, [])])).toThrow(/not copied/);
    expect(copyOrder({}, [t('c', ['a']), t('b', []), t('a', [])]).map((x) => x.name)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });
});

describe('schema hash', () => {
  it('is the same from both schema modules and from a migrated SQLite database, and has no column position', async () => {
    expect(schemaHash(tableSpecs(pgSchema))).toBe(schemaHash());
    expect(schemaLines()).toContain('readings\tseq\tint\tnot null\t1');
    expect(schemaLines()).toContain('identities\tprovider\ttext\tnot null\t0');
    db = await openSqliteDb(':memory:');
    const live = await catalogLines(db);
    expect(live).toEqual(schemaLines());
    expect(hashLines(live)).toBe(schemaHash());
    await expect(assertSchema(db, 'source')).resolves.toBeUndefined();
  });

  it('refuses a database with a column the schema does not know, and names it', async () => {
    db = await openSqliteDb(':memory:');
    sqliteClient(db).exec('ALTER TABLE tags ADD COLUMN weight integer');
    sqliteClient(db).exec('CREATE TABLE later_table (id text PRIMARY KEY)');
    const err = await assertSchema(db, 'target').catch((e: Error) => e);
    expect(err).toMatchObject({ code: 'SCHEMA' });
    expect((err as Error).message).toContain('tags.weight ?integer null');
    expect((err as Error).message).toContain('later_table.id');
  });
});

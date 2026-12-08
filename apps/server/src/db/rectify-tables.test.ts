// sqlite-only: raw SQLite handle (sqliteClient)
// The MRE case tables (migration 0012, docs/handoffs/mre-contracts.md section 5): revisions go with their case,
// and a purged person leaves the case behind with entity_id null.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CaseSettings } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { type Db, openDb } from './open.js';
import * as s from './schema.js';
import { sqliteClient } from './sqlite.js';

const dir = mkdtempSync(join(tmpdir(), 'seshatlas-mre-tables-'));
const opened: Db[] = [];
afterAll(() => {
  for (const db of opened) sqliteClient(db).close();
  rmSync(dir, { recursive: true, force: true });
});

const T = '2026-11-12T10:00:00+08:00';

async function fresh(name: string): Promise<Db> {
  const db = await openDb(join(dir, `${name}.sqlite`));
  opened.push(db);
  await db.exec(db.insert(s.users).values({ id: 'u1', created_at: T, updated_at: T }));
  await db.exec(
    db.insert(s.entities).values({
      id: 'e1',
      user_id: 'u1',
      type: 'person',
      name: 'Alice',
      name_key: 'alice',
      summary: '',
      pseudonym: 'Ab12cd34',
      pseudonym_key: 'ab12cd34',
      privacy_class: 'private',
      is_client: false,
      created_at: T,
      updated_at: T,
    }),
  );
  await db.exec(
    db.insert(s.rectificationCases).values({
      id: 'c1',
      user_id: 'u1',
      entity_id: 'e1',
      title: 'Case',
      answers: {},
      settings: CaseSettings.parse({}),
      engine_version: '1',
      packs: { rectification: null },
      selection: null,
      notes: '',
      status: 'open',
      summary: null,
      input_hash: null,
      revision: 1,
      created_at: T,
      updated_at: T,
      updated_ms: 1,
      deleted_at: null,
    }),
  );
  await db.exec(
    db.insert(s.rectificationCaseRevisions).values({
      id: 'r1',
      case_id: 'c1',
      revision: 1,
      snapshot: {
        answers: {},
        settings: CaseSettings.parse({}),
        packs: { rectification: null },
        engine_version: '1',
        selection: null,
      },
      reason: 'leave',
      created_at: T,
    }),
  );
  return db;
}

describe('MRE case tables', () => {
  it('deleting a case removes its revisions (cascade)', async () => {
    const db = await fresh('cascade');
    await db.exec(db.delete(s.rectificationCases).where(eq(s.rectificationCases.id, 'c1')));
    expect(await db.rows(db.select().from(s.rectificationCaseRevisions))).toEqual([]);
  });

  it('a revision number is unique per case', async () => {
    const db = await fresh('unique');
    const again = {
      id: 'r2',
      case_id: 'c1',
      revision: 1,
      snapshot: {
        answers: {},
        settings: CaseSettings.parse({}),
        packs: { rectification: null },
        engine_version: '1',
        selection: null,
      },
      reason: null,
      created_at: T,
    };
    await expect(db.exec(db.insert(s.rectificationCaseRevisions).values(again))).rejects.toThrow(
      /UNIQUE/,
    );
  });

  it('deleting the person sets the case entity_id to null and keeps the case', async () => {
    const db = await fresh('purge');
    await db.exec(db.delete(s.entities).where(eq(s.entities.id, 'e1')));
    expect(
      await db.row(
        db
          .select({ entity_id: s.rectificationCases.entity_id, title: s.rectificationCases.title })
          .from(s.rectificationCases)
          .where(eq(s.rectificationCases.id, 'c1')),
      ),
    ).toEqual({ entity_id: null, title: 'Case' });
  });
});

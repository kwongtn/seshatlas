import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { format, scan, schemaTables } from './check-user-scope.mjs';

const SCHEMA = `
import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
export const users = sqliteTable('users', { id: text('id').primaryKey() });
export const settings = sqliteTable('settings', { user_id: text('user_id'), tz: text('tz') });
export const readings = sqliteTable('readings', { id: text('id'), user_id: text('user_id') });
export const userNotes = sqliteTable('user_notes', { id: text('id'), 'user_id': text('user_id') });
export const packs = sqliteTable('packs', { id: text('id') });
export const placements = sqliteTable('placements', { id: text('id'), reading_id: text('reading_id') });
`;
const HEAD = "import { readings, packs, users, settings, placements } from '../db/schema.js';\n";

function tree(files: Record<string, string>, schema = SCHEMA) {
  const root = mkdtempSync(join(tmpdir(), 'scope-'));
  const all = { 'apps/server/src/db/schema.ts': schema, ...files };
  for (const [path, body] of Object.entries(all)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}
const src = (body: string, head = HEAD) => ({ 'apps/server/src/x/store.ts': head + body });
const lines = (r: { violations: unknown[] }) => r.violations.map((v) => format(v));

describe('user-scope guard', () => {
  it('derives the user tables from the schema, not from a list', () => {
    const t = schemaTables(SCHEMA);
    const user = [...t].filter(([, v]) => v.user).map(([k]) => k);
    expect(user).toEqual(['settings', 'readings', 'userNotes']);
    expect(t.get('userNotes')?.sql).toBe('user_notes');
  });

  it('passes a statement that names the user (user_id, userId, uid)', () => {
    const r = scan(
      tree(
        src(`
export function a(db, userId) { return db.select().from(readings).where(eq(readings.user_id, userId)).all(); }
export function b(db, req) { db.update(readings).set({ x: 1 }).where(eq(readings.user_id, uid(req))).run(); }
export function c(db, row) { db.insert(readings).values({ user_id: row.user_id }).run(); }
export const d = (db, userId) => db.delete(readings).where(eq(readings.user_id, userId));
`),
      ),
    );
    expect(r.violations).toEqual([]);
    expect(r).toMatchObject({ checked: 4, scoped: 4, annotated: 0 });
  });

  it('does not count reading, assigning or dropping the user_id column as naming the user', () => {
    const r = scan(
      tree(
        src(`
export const a = (db) => db.select({ user_id: settings.user_id }).from(settings).all();
export const b = (db, id, userId) => db.update(readings).set({ user_id: userId }).where(eq(readings.id, id)).run();
export const c = (db, id) => db.select().from(readings).where(eq(readings.id, id)).all().map(({ user_id: _u, ...r }) => r);
`),
      ),
    );
    expect(lines(r).map((l: string) => l.split(' does not')[0])).toEqual([
      'apps/server/src/x/store.ts:3: .from(settings)',
      'apps/server/src/x/store.ts:4: .update(readings)',
      'apps/server/src/x/store.ts:5: .from(readings)',
    ]);
  });

  it('flags an unscoped statement with its file and line, for each of from, update, delete and insert', () => {
    const r = scan(
      tree(
        src(`
export function a(db, id) {
  return db.select().from(readings).where(eq(readings.id, id)).get();
}
export function b(db, id) {
  db.update(readings).set({ x: 1 }).where(eq(readings.id, id)).run();
}
export function c(db, id) {
  db.delete(readings).where(eq(readings.id, id)).run();
}
export function d(db, row) {
  db.insert(readings).values(row).run();
}
`),
      ),
    );
    expect(lines(r)).toEqual([
      'apps/server/src/x/store.ts:4: .from(readings) does not name the user (user_id, userId or uid)',
      'apps/server/src/x/store.ts:7: .update(readings) does not name the user (user_id, userId or uid)',
      'apps/server/src/x/store.ts:10: .delete(readings) does not name the user (user_id, userId or uid)',
      'apps/server/src/x/store.ts:13: .insert(readings) does not name the user (user_id, userId or uid)',
    ]);
  });

  it('reports the statement line when a chain spans lines, and judges the whole statement', () => {
    const r = scan(
      tree(
        src(`
export function a(db, id) {
  const row = db
    .select()
    .from(readings)
    .where(eq(readings.id, id))
    .get();
  return row;
}
export function b(db, id, userId) {
  const row = db
    .select()
    .from(readings)
    .where(and(eq(readings.id, id), eq(readings.user_id, userId)))
    .get();
  return row;
}
`),
      ),
    );
    expect(lines(r)).toEqual([
      'apps/server/src/x/store.ts:6: .from(readings) does not name the user (user_id, userId or uid) (the statement starts at line 4)',
    ]);
  });

  it('accepts a // scope: reason on the line above, or trailing inside the statement', () => {
    const r = scan(
      tree(
        src(`
export function a(db, id) {
  // scope: by id after ownReading(req)
  return db.select().from(readings).where(eq(readings.id, id)).get();
}
export function b(db, id) {
  const row = db
    .select()
    .from(readings) // scope: by id after ownReading(req)
    .where(eq(readings.id, id))
    .get();
  return row;
}
export function c(db, id) {
  // scope: global expiry prune, every user's
  // rows go on the same day
  db.delete(readings).where(lt(readings.id, id)).run();
}
`),
      ),
    );
    expect(r.violations).toEqual([]);
    expect(r).toMatchObject({ checked: 3, scoped: 0, annotated: 3 });
  });

  it('lets a comment above an unbraced for or if cover the statement it controls', () => {
    const r = scan(
      tree(
        src(`
export function a(db, ids) {
  // scope: by id; ids were selected with the user filter
  for (const id of ids) db.update(readings).set({ x: 1 }).where(eq(readings.id, id)).run();
  // scope: by id; the caller checked the owner
  if (ids.length) db.delete(readings).where(eq(readings.id, ids[0])).run();
  else db.update(readings).set({ x: 2 }).where(eq(readings.id, 'a')).run();
}
export function b(db, ids) {
  for (const id of ids) db.update(readings).set({ x: 1 }).where(eq(readings.id, id)).run();
}
`),
      ),
    );
    expect(lines(r)).toEqual([
      'apps/server/src/x/store.ts:11: .update(readings) does not name the user (user_id, userId or uid)',
    ]);
    expect(r.annotated).toBe(3);
  });

  it('refuses an empty or short reason, and a comment that is not directly above', () => {
    const r = scan(
      tree(
        src(`
export function a(db, id) {
  // scope:
  return db.select().from(readings).where(eq(readings.id, id)).get();
}
export function b(db, id) {
  // scope: todo
  return db.select().from(readings).where(eq(readings.id, id)).get();
}
export function c(db, id) {
  // scope: by id after ownReading(req)

  return db.select().from(readings).where(eq(readings.id, id)).get();
}
export function d(db, id) {
  // scope: seven c
  return db.select().from(readings).where(eq(readings.id, id)).get();
}
`),
      ),
    );
    expect(lines(r)).toEqual([
      'apps/server/src/x/store.ts:5: .from(readings): the `// scope:` reason must be at least 8 characters',
      'apps/server/src/x/store.ts:9: .from(readings): the `// scope:` reason must be at least 8 characters',
      'apps/server/src/x/store.ts:14: .from(readings) does not name the user (user_id, userId or uid)',
      'apps/server/src/x/store.ts:18: .from(readings): the `// scope:` reason must be at least 8 characters',
    ]);
  });

  it('follows local aliases, import aliases and a namespace import of the schema', () => {
    const r = scan(
      tree({
        'apps/server/src/x/a.ts': `import { readings as R } from '../db/schema.js';
const Table = R;
export const a = (db, id) => db.select().from(Table).where(eq(Table.id, id)).get();
`,
        'apps/server/src/x/b.ts': `import * as s from '../db/schema.js';
const Rows = s.readings;
export const b = (db, id) => db.select().from(s.readings).where(eq(s.readings.id, id)).get();
export const c = (db, id) => db.delete(Rows).where(eq(Rows.id, id)).run();
`,
        'apps/server/src/x/c.ts': `const readings = new Map();
export const d = (m) => m.delete(readings);
`,
      }),
    );
    expect(r.violations.map((v: { file: string; line: number }) => `${v.file}:${v.line}`)).toEqual([
      'apps/server/src/x/a.ts:3',
      'apps/server/src/x/b.ts:3',
      'apps/server/src/x/b.ts:4',
    ]);
  });

  it('flags limit(1) on users and on settings unless the statement names the user', () => {
    const r = scan(
      tree(
        src(`
export function a(db) { return db.select().from(users).limit(1).get(); }
export function b(db) { return db.select({ tz: settings.tz }).from(settings).limit(1).get(); }
export function c(db, userId) { return db.select().from(users).where(eq(users.id, userId)).limit(1).get(); }
export function d(db, userId) { return db.select().from(settings).where(eq(settings.user_id, userId)).limit(1).get(); }
export function e(db) { return db.select().from(users).where(eq(users.id, 'x')).all(); }
`),
      ),
    );
    expect(lines(r)).toEqual([
      'apps/server/src/x/store.ts:3: .limit(1) on users does not name the user (user_id, userId or uid)',
      'apps/server/src/x/store.ts:4: .from(settings), .limit(1) on settings does not name the user (user_id, userId or uid)',
    ]);
  });

  it('flags a sql template that names a user table and mentions no user', () => {
    const r = scan(
      tree(
        src(
          `
export const a = (db, id) => db.all(sql\`SELECT id FROM readings WHERE id = \${id}\`);
export const b = (db, userId) => db.all(sql\`SELECT id FROM readings WHERE user_id = \${userId}\`);
export const c = (db, id) => db.all(sql\`SELECT id FROM readings_fts WHERE id = \${id}\`);
export const d = (db, id) => db.run(sql\`DELETE FROM user_notes WHERE id = \${id}\`);
export const e = (db, id) => db.all(sql\`SELECT * FROM packs WHERE id = \${id}\`);
export const f = (db, id) => db.all(sql\`SELECT a FROM placements p JOIN readings r ON r.id = p.reading_id WHERE p.id = \${id}\`);
// scope: by id after ownReading(req)
export const g = (db, id) => db.all(sql\`UPDATE readings SET x = 1 WHERE id = \${id}\`);
`,
          "import { sql } from 'drizzle-orm';\n",
        ),
      ),
    );
    expect(lines(r)).toEqual([
      'apps/server/src/x/store.ts:3: sql FROM readings does not name the user (user_id, userId or uid)',
      'apps/server/src/x/store.ts:6: sql FROM user_notes does not name the user (user_id, userId or uid)',
      'apps/server/src/x/store.ts:8: sql JOIN readings does not name the user (user_id, userId or uid)',
    ]);
    expect(r.annotated).toBe(1);
  });

  it('ignores tables with no user_id column and chains in an expression body', () => {
    const r = scan(
      tree(
        src(`
export const a = (db) => db.select().from(packs).all();
export const b = (db) => db.update(packs).set({ x: 1 }).run();
export const c = (db, ids) => ids.map((id) => db.select().from(placements).where(eq(placements.reading_id, id)).all());
`),
      ),
    );
    expect(r).toMatchObject({ checked: 0, violations: [] });
  });

  it('picks up a user table the moment the schema has it, and skips tests and helpers', () => {
    const files = {
      ...src(
        `export const a = (db, id) => db.select().from(extras).where(eq(extras.id, id)).get();`,
        "import { extras } from '../db/schema.js';\n",
      ),
      'apps/server/src/x/store.test.ts': `import { readings } from '../db/schema.js';
export const t = (db) => db.select().from(readings).all();`,
      'apps/server/src/test/harness.ts': `import { readings } from '../db/schema.js';
export const t = (db) => db.select().from(readings).all();`,
      'apps/server/src/x/testing.ts': `import { readings } from '../db/schema.js';
export const t = (db) => db.select().from(readings).all();`,
      'apps/server/src/x/fixtures-a.ts': `import { readings } from '../db/schema.js';
export const t = (db) => db.select().from(readings).all();`,
    };
    const without = scan(tree(files));
    expect(without.checked).toBe(0);
    const grown = `${SCHEMA}
export const extras = sqliteTable('extras', { id: text('id'), user_id: text('user_id') });
`;
    const r = scan(tree(files, grown));
    expect(lines(r)).toEqual([
      'apps/server/src/x/store.ts:2: .from(extras) does not name the user (user_id, userId or uid)',
    ]);
  });

  it('passes on the real repository, and quickly', () => {
    const t = Date.now();
    const r = scan(join(import.meta.dirname, '..'));
    expect(lines(r)).toEqual([]);
    expect(r.checked).toBeGreaterThan(200);
    expect(Date.now() - t).toBeLessThan(5000);
  });
});

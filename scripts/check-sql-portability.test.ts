import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { check, PATTERNS, scan } from './check-sql-portability.mjs';

type Baseline = {
  adapters?: { file: string; patterns: string[]; reason: string }[];
  entries?: { file: string; pattern: string; max: number; reason: string }[];
};

function tree(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'sqlport-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}
const SRC = 'apps/server/src/x.ts';
const reason = 'a sentence that says why this cannot be portable yet';

describe('SQL portability guard', () => {
  it('catches the sample line of every pattern', () => {
    for (const p of PATTERNS as { id: string; sample: string; only?: RegExp }[]) {
      const path = p.only ? 'apps/server/src/db/schema.ts' : SRC;
      const counts = scan(tree({ [path]: p.sample }));
      expect([...counts.keys()], p.id).toContain(`${path}\t${p.id}`);
    }
  });

  it('fails on a new SQLite-only construct and says how to fix or justify it', () => {
    const root = tree({
      'apps/server/drizzle/0012_new.sql': 'CREATE VIRTUAL TABLE `t_fts` USING fts5(a);',
    });
    const { problems } = check(root, {});
    expect(problems.join('\n')).toMatch(/0012_new\.sql: fts-table x3 \(baseline allows 0\)/);
    expect(problems.join('\n')).toMatch(
      /fix: .*\n.*or justify: in scripts\/sql-portability-baseline\.json/,
    );
    expect(problems.join('\n')).toContain('"max": 3');
  });

  it('allows up to the baseline, notes a lower count, fails above', () => {
    const root = tree({ [SRC]: "a(sql`json_extract(a, '$.x')`);\nb(sql`json_each(c)`);" });
    const base = (max: number): Baseline => ({
      entries: [{ file: SRC, pattern: 'json-fn', max, reason }],
    });
    expect(check(root, base(2))).toMatchObject({ problems: [], notes: [] });
    expect(check(root, base(3)).notes[0]).toMatch(/down to 2; lower "max".*from 3 to 2/);
    expect(check(root, base(1)).problems[0]).toMatch(/json-fn x2 \(baseline allows 1\)/);
  });

  it('exempts adapter modules and ignores the informational patterns', () => {
    const root = tree({
      [SRC]:
        "client.pragma('journal_mode = WAL');\nconst r = db.select().from(t).get();\ndb.transaction((tx) => {});",
    });
    const adapter = { file: SRC, patterns: ['pragma'], reason };
    expect(check(root, { adapters: [adapter] }).problems).toEqual([]);
    expect(check(root, {}).problems).toHaveLength(1);
    expect([...check(root, { adapters: [adapter] }).info.keys()]).toEqual([
      'sync-call',
      'sync-transaction',
    ]);
  });

  it('rejects a baseline entry without a reason or with an unknown pattern', () => {
    const root = tree({ [SRC]: 'const a = 1;' });
    const bad = check(root, {
      entries: [
        { file: SRC, pattern: 'rowid', max: 1, reason: 'todo' },
        { file: SRC, pattern: 'nope', max: 1, reason },
      ],
    });
    expect(bad.problems).toHaveLength(2);
  });

  it('skips comments, tests, test helpers and look-alikes', () => {
    const root = tree({
      [SRC]: [
        '// SELECT rowid FROM t, json_extract(a, b), PRAGMA x',
        ' * WITHOUT ROWID',
        "const h = { pragma: 'no-cache' };",
        "const m = new Date('1980-01-01T00:00:00Z');",
        'const q = { limit: 30, ...rest };',
        'const m2 = /a/.exec(text);',
        'const e = x.changes();',
        'run(sql`SELECT 1 FROM t LIMIT 5`); // MATCH in a trailing comment',
      ].join('\n'),
      'apps/server/src/x.test.ts': 'db.$client.prepare("PRAGMA x");',
      'apps/server/src/mcp/testing.ts': 'db.$client.prepare("PRAGMA x");',
      'apps/server/src/mcp/fixtures-a.ts': 'db.$client.prepare("PRAGMA x");',
      'apps/server/src/test/harness.ts': 'db.$client.prepare("PRAGMA x");',
      'apps/server/drizzle/0013.sql': '-- WITHOUT ROWID is not used\nCREATE TABLE `a` (`id` text);',
    });
    const real = [...scan(root).keys()].filter((k) => !/sync-/.test(k));
    expect(real).toEqual([]);
  });

  it('passes on the real repository', () => {
    const { problems } = check(join(import.meta.dirname, '..'));
    expect(problems).toEqual([]);
  });
});

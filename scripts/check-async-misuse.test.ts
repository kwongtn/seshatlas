import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { format, RULES, scan } from './check-async-misuse.mjs';

type Finding = {
  file: string;
  line: number;
  col: number;
  rule: string;
  source: string;
  short: boolean;
};
type Result = { files: number; findings: Finding[]; escapes: number; unused: string[] };

const SCRIPT = fileURLToPath(new URL('./check-async-misuse.mjs', import.meta.url));
const TSCONFIG = JSON.stringify({
  compilerOptions: {
    strict: true,
    target: 'ES2023',
    lib: ['esnext'],
    module: 'esnext',
    moduleResolution: 'bundler',
    noEmit: true,
    skipLibCheck: true,
    types: [],
  },
  include: ['src'],
});

// A line that must be flagged ends in `// R<n>` (one id per finding). Every other line must pass.
const FILES: Record<string, string> = {
  'apps/server/src/lib.ts': `
import { outside } from '../../../packages/core/src/outside';
/** Like Drizzle's QueryPromise: a builder that is thenable, with a synchronous terminal call. */
export class QueryPromise<T> implements PromiseLike<T> {
  then<A = T, B = never>(ok?: ((v: T) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null): Promise<A | B> {
    return Promise.resolve(undefined as T).then(ok, bad);
  }
  where(_c: string): this { return this; }
  all(): T[] { return []; }
}
export const db = {
  select: () => new QueryPromise<{ id: string }>(),
  insert: (_t: string) => ({ values: (_v: object) => new QueryPromise<void>() }),
};
export const sql = (s: TemplateStringsArray, ...v: unknown[]) => ({ s, v });
export async function writeAudit(_db: unknown, _what: string): Promise<void> {}
export async function hasPassphrase(_db: unknown): Promise<boolean> { return true; }
export async function getRow(id: string): Promise<{ id: string; name: string } | undefined> { return { id, name: id }; }
export function syncCount(): number { return outside(); }
export const cache: { has?: (k: string) => Promise<boolean> } = {};
export type Next = () => Promise<void>;
`,
  'apps/server/src/vitest-stub.ts': `
export interface AsyncAssertion { toBe(v: unknown): Promise<void>; toEqual(v: unknown): Promise<void>; toThrow(e?: unknown): Promise<void> }
export interface Assertion {
  not: Assertion; resolves: AsyncAssertion; rejects: AsyncAssertion;
  toBe(v: unknown): void; toEqual(v: unknown): void; toBeInstanceOf(c: unknown): void;
  toThrow(e?: unknown): void; toThrowError(e?: unknown): void; toThrowErrorMatchingInlineSnapshot(s?: string): void;
}
export declare function expect(v: unknown): Assertion;
`,
  'apps/server/src/r1.ts': `
import { cache, db, getRow, type Next, writeAudit } from './lib';
export async function fail(id: string) {
  writeAudit(db, id); // R1
  db.select().where('x'); // R1
  db.insert('t').values({}); // R1
  cache.has?.(id); // R1
  getRow(id).then((r) => r); // R1
  getRow(id).finally(() => {}); // R1
  id ? writeAudit(db, 'a') : undefined; // R1
}
export async function pass(id: string, next: Next) {
  await writeAudit(db, id);
  void writeAudit(db, id);
  writeAudit(db, id).catch(() => undefined);
  writeAudit(db, id).then(() => 1, () => 2);
  writeAudit(db, id).catch(() => undefined).finally(() => {});
  const p = writeAudit(db, id);
  let q: Promise<void> | undefined;
  q = writeAudit(db, id);
  await Promise.all([p, q, writeAudit(db, 'x')]);
  db.select().all();
  await next();
  return writeAudit(db, id);
}
export function notAsync(id: string) { return writeAudit(db, id); }
export const arrow = (id: string) => writeAudit(db, id);
export function middleware(next: Next) { return next(); }
export async function* gen() { yield writeAudit(db, 'g'); }
export async function usingAndForAwait() {
  await using res = { async [Symbol.asyncDispose]() {} };
  for await (const row of gen()) void row;
  void res;
}
`,
  'apps/server/src/r2.ts': `
import { cache, db, getRow, hasPassphrase, writeAudit } from './lib';
export async function fail(xs: string[]) {
  if (!hasPassphrase(db)) return 1; // R2
  if (hasPassphrase(db)) return 2; // R2
  while (getRow('a')) break; // R2
  const a = hasPassphrase(db) ? 1 : 2; // R2
  const b = hasPassphrase(db) && a; // R2
  const c = getRow('a') ?? null; // R2
  const d = Boolean(hasPassphrase(db)); // R2
  if (cache.has?.('k')) return 3; // R2
  if (a && hasPassphrase(db)) return 4; // R2
  const e = xs.filter(async (x) => x.length > 1); // R2
  const f = xs.find((x) => hasPassphrase(x)); // R2
  return [b, c, d, e, f];
}
export async function pass(xs: string[], pending: Promise<void> | null, locks: Map<string, Promise<void>>) {
  if (!(await hasPassphrase(db))) return 1;
  if (pending) await pending;
  const prev = locks.get('k') ?? Promise.resolve();
  if (!locks.get('k')) locks.set('k', prev);
  const ok = xs.filter((x) => x.length > 1);
  for (const x of xs) if (await hasPassphrase(x)) ok.push(x);
  xs.sort((l, r) => l.localeCompare(r));
  await writeAudit(db, 'x');
  return ok;
}
`,
  'apps/server/src/r3.ts': `
import { db, getRow, hasPassphrase, sql } from './lib';
export async function fail(id: string) {
  const s = \`row \${getRow(id)}\`; // R3
  const t = 'n=' + hasPassphrase(db); // R3
  const same = hasPassphrase(db) === false; // R3
  const o = { ...getRow(id) }; // R3
  const j = JSON.stringify(getRow(id)); // R3
  const { name } = getRow(id); // R3
  return [s, t, same, o, j, name];
}
export async function pass(id: string, a: Promise<void>, b: Promise<void>, pending: Promise<void> | null) {
  const s = \`row \${await getRow(id)}\`;
  const q = sql\`select \${db.select()}\`;
  const same = a === b;
  const none = pending === null;
  const row = await getRow(id);
  const { name } = row ?? { name: '' };
  const j = JSON.stringify(await getRow(id));
  return [s, q, same, none, name, j];
}
`,
  'apps/server/src/r4.test.ts': `
import { db, getRow, hasPassphrase, syncCount, writeAudit } from './lib';
import { expect } from './vitest-stub';
export async function fail() {
  expect(getRow('a')).toEqual(undefined); // R4
  expect(() => writeAudit(db, 'x')).not.toThrow(); // R4
  expect(async () => { await writeAudit(db, 'x'); }).toThrowError('x'); // R4
  expect(() => hasPassphrase(db)).toThrowErrorMatchingInlineSnapshot(); // R4
  expect(getRow('a')).resolves.toEqual(undefined); // R1
}
export async function pass() {
  await expect(getRow('a')).resolves.toEqual(undefined);
  await expect(writeAudit(db, 'x')).rejects.toThrow('x');
  expect(await getRow('a')).toEqual(undefined);
  expect(getRow('a')).toBeInstanceOf(Promise);
  expect(() => syncCount()).not.toThrow();
}
`,
  'apps/server/src/r5.ts': `
import { db, writeAudit } from './lib';
export async function fail(xs: string[]) {
  xs.forEach(async (x) => { await writeAudit(db, x); }); // R5
  xs.forEach((x) => writeAudit(db, x)); // R5
  xs.map(async (x) => writeAudit(db, x)); // R5
  await xs.map((x) => writeAudit(db, x)); // R5
}
export async function pass(xs: string[]) {
  for (const x of xs) await writeAudit(db, x);
  await Promise.all(xs.map((x) => writeAudit(db, x)));
  await Promise.allSettled(xs.flatMap(async (x) => [x]));
  const ps = xs.map(async (x) => writeAudit(db, x));
  await Promise.race(ps);
  xs.forEach((x) => void writeAudit(db, x));
  return xs.map((x) => writeAudit(db, x));
}
`,
  'apps/server/src/r6.ts': `
import { db, getRow, writeAudit } from './lib';
export async function fail(id: string) {
  try {
    writeAudit(db, id); // R6
  } catch {
    return 0;
  }
  try {
    return getRow(id); // R6
  } finally {
    void 0;
  }
}
export function failSync(id: string) {
  try {
    return getRow(id); // R6
  } catch {
    return undefined;
  }
}
export async function pass(id: string) {
  try {
    await writeAudit(db, id);
    const later = () => writeAudit(db, 'later');
    await later();
    return await getRow(id);
  } catch {
    return writeAudit(db, 'failed');
  } finally {
    void writeAudit(db, 'done');
  }
}
`,
  'apps/server/src/escape.ts': `
import { db, hasPassphrase, syncCount, writeAudit } from './lib';
export function escaped(id: string, xs: string[]) {
  // async-ok: the audit write may finish after the response
  writeAudit(db, id);
  writeAudit(db, id); // async-ok: background flush, errors are logged elsewhere
  // async-ok: short
  writeAudit(db, id); // R1
  if (!hasPassphrase(db)) return 1; // async-ok: testing the stub on purpose here
  // async-ok: the whole statement is covered,
  // on two comment lines
  const n = [
    xs.length,
  ].forEach(async () => { await writeAudit(db, 'x'); });
  // async-ok: this one covers nothing at all
  syncCount();
  return n;
}
`,
  'apps/server/src/types.d.ts': 'declare function floating(): Promise<void>;\n',
  'apps/server/tsconfig.json': TSCONFIG,
  // In the Program (imported) but outside the projects: not checked.
  'packages/core/src/outside.ts': `
async function w(): Promise<void> {}
export function outside() { w(); return 1; }
`,
  'packages/cli/src/main.ts': `
import { db, writeAudit } from '../../../apps/server/src/lib';
export function main() {
  writeAudit(db, 'cli'); // R1
}
`,
  'packages/cli/tsconfig.json': TSCONFIG,
};

function tree(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'asyncguard-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}

const marked = () =>
  Object.entries(FILES).flatMap(([file, body]) =>
    body.split('\n').flatMap((l, i) => {
      const m = /\/\/ ((?:R\d\s*)+)$/.exec(l);
      return m
        ? m[1]
            .trim()
            .split(/\s+/)
            .map((r) => `${file}:${i + 1} ${r}`)
        : [];
    }),
  );

describe('async misuse guard', () => {
  let root: string;
  let r: Result;
  beforeAll(() => {
    root = tree(FILES);
    r = scan({ root });
  });

  it('flags exactly the marked lines, one passing and one failing sample per rule and the edge cases', () => {
    const got = r.findings.map((f) => `${f.file}:${f.line} ${f.rule}`).sort();
    expect(got).toEqual(marked().sort());
    for (const id of Object.keys(RULES))
      expect(
        got.some((g) => g.endsWith(id)),
        id,
      ).toBe(true);
  });

  it('checks the files of both projects, tests included, not .d.ts or files outside the projects', () => {
    expect(r.files).toBe(10);
    const files = new Set(r.findings.map((f) => f.file));
    expect(files).toContain('packages/cli/src/main.ts');
    expect(files).toContain('apps/server/src/r4.test.ts');
    expect([...files].some((f) => f.startsWith('packages/core/') || f.endsWith('.d.ts'))).toBe(
      false,
    );
  });

  it('honours `// async-ok:` above or after the statement, counts it, and notes unused ones', () => {
    expect(r.escapes).toBe(4);
    expect(r.unused).toEqual(['apps/server/src/escape.ts:15']);
    const short = r.findings.filter((f) => f.short);
    expect(short.map((f) => `${f.file}:${f.line}`)).toEqual(['apps/server/src/escape.ts:8']);
    expect(format(short[0])).toMatch(/reason must be at least 8 characters/);
  });

  it('prints file:line:col, the rule id, the source line and how to fix it', () => {
    const f = r.findings.find((x) => x.file === 'apps/server/src/r2.ts' && x.line === 4);
    expect(format(f)).toBe(
      [
        'apps/server/src/r2.ts:4:8 R2 condition',
        '    if (!hasPassphrase(db)) return 1; // R2',
        `  why: ${RULES.R2.why}.`,
        `  fix: ${RULES.R2.fix}.`,
      ].join('\n'),
    );
  });

  it('fails the command line run (exit 1) and --report lists counts (exit 0)', () => {
    const run = spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' });
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/async misuse guard failed \(ADR-0141\): 38 finding\(s\)/);
    expect(run.stderr).toContain('packages/cli/src/main.ts:4:3 R1 floating');
    expect(run.stdout).toContain('note: apps/server/src/escape.ts:15:');
    const report = spawnSync(process.execPath, [SCRIPT, '--report'], {
      cwd: root,
      encoding: 'utf8',
    });
    expect(report.status).toBe(0);
    expect(report.stdout).toContain('7\tR1 floating\tapps/server/src/r1.ts');
    expect(report.stdout).toMatch(/R6 throw-boundary: 3\n/);
  });
});

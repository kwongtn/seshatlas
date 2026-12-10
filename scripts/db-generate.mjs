#!/usr/bin/env node
// The schema-change procedure in one command (docs/AGENT-RULES.md "Working in a shared tree", ADR-0139, ADR-0146):
// under apps/server/drizzle/.lock it runs `drizzle-kit generate` for SQLite, regenerates schema.pg.ts and the backend
// switch schema.ts, then generates the PostgreSQL migration in apps/server/drizzle-pg with the same tag suffix.
//
//   corepack pnpm db:generate [--name <name>] [--custom]   takes the lock (waits 30 s and retries while it is held)
//   corepack pnpm db:generate --have-lock [...]             you already hold the lock (you edited schema.sqlite.ts under it)
//   node scripts/db-generate.mjs --check                    part of `corepack pnpm check`; changes nothing
//
// `--check` fails when schema.pg.ts or the switch schema.ts is stale, when a SQLite migration after the baseline has no
// PostgreSQL twin (or the reverse), or when drizzle-kit would write a new PostgreSQL migration (tried in a temporary copy
// that is removed).
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_IN, generateDefaults } from './gen-pg-schema.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVER = join(ROOT, 'apps/server');
const SQLITE_OUT = join(SERVER, 'drizzle');
const PG_OUT = join(SERVER, 'drizzle-pg');
const LOCK = join(SQLITE_OUT, '.lock');
const KIT = join(SERVER, 'node_modules/drizzle-kit/bin.cjs');
const BIOME = join(ROOT, 'node_modules/@biomejs/biome/bin/biome');
const KIT_TIMEOUT_MS = 120_000;
const LOCK_WAIT_MS = 30_000;
const LOCK_TRIES = 20;

/**
 * The PostgreSQL history starts at a baseline of the schema at cutover, not a replay of the SQLite steps: `pg` is the
 * baseline migration, `sqlite` the last SQLite migration it contains. Every later SQLite migration has a PostgreSQL twin
 * with the same tag suffix, in the same order.
 */
export const BASELINE = { sqlite: '0017_mm3c_entity_spellings', pg: '0000_baseline' };

/**
 * PostgreSQL migrations with no SQLite twin, by design, left out of the pairing: `0001_search` builds the PostgreSQL search
 * tables (ADR-0140, ADR-0150), whose SQLite counterparts are the FTS5 tables of 0001_fts and 0003_entities_fts.
 */
export const PG_ONLY = ['0001_search'];

export const suffix = (tag) => tag.replace(/^\d+_/, '');
const tags = (dir) =>
  JSON.parse(readFileSync(join(dir, 'meta/_journal.json'), 'utf8')).entries.map((e) => e.tag);

/** Problems with the pairing of the two migration histories (pure, for the test). */
export function pairingProblems(sqliteTags, pgTags, baseline = BASELINE, pgOnly = PG_ONLY) {
  const at = sqliteTags.indexOf(baseline.sqlite);
  if (at < 0) return [`the SQLite journal has no ${baseline.sqlite} (the PostgreSQL baseline)`];
  if (pgTags[0] !== baseline.pg) return [`the PostgreSQL journal must start with ${baseline.pg}`];
  const lite = sqliteTags.slice(at + 1);
  const pg = pgTags.slice(1).filter((t) => !pgOnly.includes(t));
  const skipped = pgTags.length - 1 - pg.length;
  const problems = [];
  for (let i = 0; i < Math.max(lite.length, pg.length); i++) {
    if (lite[i] && pg[i] && suffix(lite[i]) === suffix(pg[i])) continue;
    if (lite[i])
      problems.push(
        `SQLite migration ${lite[i]} has no PostgreSQL twin at position ${i + 1} (expected drizzle-pg/${String(i + 1 + skipped).padStart(4, '0')}_${suffix(lite[i])}.sql)`,
      );
    if (pg[i])
      problems.push(`PostgreSQL migration ${pg[i]} has no SQLite twin at position ${i + 1}`);
  }
  return problems;
}

/** Runs drizzle-kit in apps/server. Interactive prompts reach the terminal only when `interactive`. */
function kit(args, { interactive = false, cwd = SERVER } = {}) {
  const r = spawnSync(process.execPath, [KIT, ...args], {
    cwd,
    encoding: 'utf8',
    stdio: interactive ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    timeout: interactive ? undefined : KIT_TIMEOUT_MS,
  });
  if (r.error || r.status !== 0)
    throw new Error(
      `drizzle-kit ${args.join(' ')} failed${r.error ? ` (${r.error.message})` : ''}${r.stdout ? `\n${r.stdout}` : ''}${r.stderr ? `\n${r.stderr}` : ''}`,
    );
  return r;
}

/** The generated files (schema.pg.ts and the switch schema.ts) that differ from a fresh run; `root` is the repository (a test passes a copy). */
export const schemaProblems = (root = ROOT) => {
  try {
    return generateDefaults(root)
      .filter(([path, text]) => (existsSync(path) ? readFileSync(path, 'utf8') : '') !== text)
      .map(
        ([path]) =>
          `${relative(root, path)} is stale (run: corepack pnpm schemas:pg --check for the diff)`,
      );
  } catch (e) {
    return [`${DEFAULT_IN} cannot be generated:\n${e.message}`];
  }
};

/**
 * drizzle-kit generate against a temporary copy of drizzle-pg: a new journal entry means the migrations lag the schema.
 * It runs in the temporary directory with a relative `out`, because drizzle-kit 0.31 prefixes `./` to an absolute one,
 * and it can print an error and still exit 0, so only its explicit "No schema changes" counts as in step.
 */
export function driftProblems({
  schema = join(SERVER, 'src/db/schema.pg.ts'),
  pgOut = PG_OUT,
} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'seshatlas-pg-drift-'));
  try {
    const out = join(dir, 'drizzle-pg');
    cpSync(pgOut, out, { recursive: true });
    writeFileSync(
      join(dir, 'drizzle.config.json'),
      JSON.stringify({ dialect: 'postgresql', schema, out: './drizzle-pg' }),
    );
    let r;
    try {
      r = kit(['generate', '--config', 'drizzle.config.json', '--name', 'drift_probe'], {
        cwd: dir,
      });
    } catch (e) {
      return [`drizzle-kit could not compare schema.pg.ts with drizzle-pg: ${e.message}`];
    }
    const added = tags(out).slice(tags(pgOut).length);
    if (added.length)
      return [
        `drizzle-kit would write a new PostgreSQL migration:\n${readFileSync(join(out, `${added[0]}.sql`), 'utf8')}`,
      ];
    if (!r.stdout.includes('No schema changes'))
      return [`drizzle-kit did not confirm that drizzle-pg is in step:\n${r.stdout}${r.stderr}`];
    return [];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function check() {
  const problems = [...schemaProblems(), ...pairingProblems(tags(SQLITE_OUT), tags(PG_OUT))];
  if (!problems.length) problems.push(...driftProblems());
  return problems;
}

function lock() {
  for (let i = 1; ; i++) {
    try {
      mkdirSync(LOCK);
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (i === LOCK_TRIES)
        throw new Error(
          `${LOCK} is still held after ${LOCK_TRIES} tries; someone is changing the schema`,
        );
      console.log(`db-generate: ${LOCK} is held; waiting 30 s (try ${i} of ${LOCK_TRIES})`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, LOCK_WAIT_MS);
    }
  }
}

function run(argv) {
  const pass = [];
  for (let i = 0; i < argv.length; i++)
    if (argv[i] === '--custom') pass.push('--custom');
    else if (argv[i] === '--name' && argv[i + 1]) pass.push('--name', argv[++i]);
    else if (argv[i] !== '--have-lock') throw new Error(`db-generate: unknown argument ${argv[i]}`);
  const before = tags(SQLITE_OUT);
  kit(['generate', '--config', 'drizzle.config.ts', ...pass], { interactive: true });
  const added = tags(SQLITE_OUT).slice(before.length);
  for (const [path, text] of generateDefaults()) {
    writeFileSync(path, text);
    console.log(`db-generate: wrote ${relative(ROOT, path)}`);
  }
  for (const tag of added) {
    const pgBefore = tags(PG_OUT).length;
    const custom = pass.includes('--custom') ? ['--custom'] : [];
    kit(['generate', '--config', 'drizzle.pg.config.ts', '--name', suffix(tag), ...custom], {
      interactive: true,
    });
    if (tags(PG_OUT).length === pgBefore) {
      // SQLite changed something PostgreSQL does not see (for example FTS5 DDL): an explicit, empty twin keeps the pairing.
      kit(['generate', '--config', 'drizzle.pg.config.ts', '--name', suffix(tag), '--custom']);
      const file = join(PG_OUT, `${tags(PG_OUT).at(-1)}.sql`);
      writeFileSync(file, `-- No PostgreSQL change for SQLite migration ${tag}; say why here.\n`);
      console.log(
        `db-generate: ${file} is an empty twin: write the PostgreSQL SQL or say why there is none`,
      );
    }
  }
  // drizzle-kit writes tabs and no final newline; the committed meta files are Biome-formatted.
  spawnSync(
    process.execPath,
    [BIOME, 'format', '--write', join(SQLITE_OUT, 'meta'), join(PG_OUT, 'meta')],
    { stdio: 'inherit' },
  );
  if (!added.length)
    console.log('db-generate: no SQLite migration was written (no schema change?)');
  if (pass.includes('--custom'))
    console.log('db-generate: --custom: write the SQL into both new files');
  const problems = check();
  if (problems.length) throw new Error(problems.join('\n'));
  console.log(
    'db-generate: SQLite and PostgreSQL migrations are in step; run the server tests next',
  );
}

function main(argv) {
  if (argv.includes('--check')) {
    const problems = check();
    if (problems.length) {
      console.error(
        `db-generate --check failed (ADR-0139, ADR-0146):\n${problems.join('\n')}\nFix: corepack pnpm db:generate (under the .lock rule, docs/AGENT-RULES.md).`,
      );
      return 1;
    }
    console.log(
      'db-generate --check: schema.pg.ts, the switch schema.ts and drizzle-pg are in step with schema.sqlite.ts',
    );
    return 0;
  }
  const haveLock = argv.includes('--have-lock');
  if (haveLock && !existsSync(LOCK)) {
    console.error(
      `db-generate --have-lock: ${LOCK} does not exist; take it first (mkdir) or drop --have-lock`,
    );
    return 1;
  }
  if (!haveLock) lock();
  try {
    run(argv);
    return 0;
  } catch (e) {
    console.error(e.message);
    return 1;
  } finally {
    if (!haveLock) rmdirSync(LOCK);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));

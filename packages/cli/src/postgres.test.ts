// seshatctl on a PostgreSQL deployment (ADR-0148, docs/handoffs/m11-cli-matrix.md): the data folder has no db.sqlite, only the marker
// a server leaves there, and the database is the one the environment names. Every command that opens a data directory is run once
// as a real process (tsx) in a scrubbed environment against a scratch database of the shared test container. Skipped without
// SESHATLAS_TEST_DATABASE_URL (`corepack pnpm pg:up`; scratch databases are named with SESHATLAS_TEST_DB_PREFIX and dropped).
// The test process itself never loads the server library: ADR-0146 picks the table objects when the module graph loads.
// The tests run in the order written: the first reads and exports, the second changes accounts, the third imports.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { migratePg } from '../../../apps/server/src/db/migrate-pg.js';
import { MARKER_FILE, writeMarker } from '../../../apps/server/src/db/storage-guards.js';
import { Cluster } from '../../../apps/server/src/test/pg-cluster.js';

const url = process.env.SESHATLAS_TEST_DATABASE_URL;
const run = promisify(execFile);
const main = join(import.meta.dirname, 'main.ts');
const tsx = join(import.meta.dirname, '../../../node_modules/.bin/tsx');

interface Out {
  code: number;
  stdout: string;
  stderr: string;
}
/** Everything the commands printed, for the one check that no connection password was ever among it. */
const printed: string[] = [];

describe.skipIf(!url)('seshatctl on PostgreSQL', () => {
  const cluster = new Cluster(url ?? 'postgres://x@localhost/postgres');
  const password = decodeURIComponent(new URL(url ?? 'postgres://x@localhost/').password);
  let tmp = '';
  let dir = ''; // the deployment's data folder: the marker, no db.sqlite
  let db = ''; // its database
  const uuid = (n: string) => `018f0000-0000-7000-8000-0000000000${n}`;
  const ADA = uuid('a1');
  const CY = uuid('c1');
  const BEA = uuid('b1');

  /** One seshatctl process in a scrubbed environment: the way a deployment's operator runs it, with the server's variables. */
  async function ctl(database: string, ...args: string[]): Promise<Out> {
    const env = {
      PATH: process.env.PATH ?? '',
      HOME: process.env.HOME ?? '',
      SESHATLAS_ENV: 'production',
      SESHATLAS_DATABASE_URL: cluster.urlOf(database),
    };
    try {
      const r = await run(tsx, [main, ...args], { env });
      printed.push(r.stdout, r.stderr);
      return { code: 0, ...r };
    } catch (e) {
      const err = e as Out;
      printed.push(err.stdout, err.stderr);
      return { code: err.code, stdout: err.stdout, stderr: err.stderr };
    }
  }
  const rows = (database: string, sql: string, ...values: unknown[]) =>
    cluster.ask(database, sql, values);
  const count = async (database: string, sql: string, ...values: unknown[]) =>
    ((await rows(database, sql, ...values))[0] as { n: number }).n;

  async function account(uid: string, username: string, role: string) {
    await rows(
      db,
      `INSERT INTO users (id, passphrase_hash, role, status, username, username_key, last_login_ms, created_at, updated_at)
       VALUES ($1, 'x', $2, 'active', $3, $3, NULL, '2026-10-31T10:00:00+08:00', '2026-10-31T10:00:00+08:00')`,
      uid,
      role,
      username,
    );
    await rows(
      db,
      `INSERT INTO sessions (token_hash, user_id, created_ms, last_seen_ms, expires_ms) VALUES ($1, $2, 1, 1, 9999999999999)`,
      `hash-${username}`,
      uid,
    );
  }

  beforeAll(async () => {
    tmp = await mkdtemp(join(tmpdir(), 'seshatctl-pg-'));
    dir = join(tmp, 'data');
    await mkdir(dir);
    db = await cluster.create();
    await migratePg({ connectionString: cluster.urlOf(db) }); // the marker below would otherwise meet guard (f): no tables
    writeMarker(dir); // what the server wrote at its first start
    await account(ADA, 'ada', 'admin');
    await account(CY, 'cy', 'admin');
    await account(BEA, 'bea', 'member');
  }, 120_000);
  afterAll(async () => {
    await cluster.dropAll();
    await rm(tmp, { recursive: true, force: true });
    // P7: a connection password reaches no output of any command
    if (password) for (const text of printed) expect(text).not.toContain(password);
  }, 120_000);

  const at = () => ['--data-dir', dir];

  test('users list, export mirror, users export and mcp token read and write PostgreSQL through a folder with no db.sqlite', async () => {
    const list = await ctl(db, 'users', 'list', ...at());
    expect(list.code, list.stderr).toBe(0);
    expect(list.stdout).toMatch(/ada\s+admin\s+active\s+never/);
    expect(list.stdout).toMatch(/bea\s+member\s+active\s+never/);

    const unsaid = await ctl(db, 'export', 'mirror', join(tmp, 'm-any'), ...at());
    expect(unsaid.code).toBe(2);
    expect(unsaid.stderr).toContain('more than one account');
    for (const [name, uid] of [
      ['ada', ADA],
      ['bea', BEA],
    ] as const) {
      const out = await ctl(
        db,
        'export',
        'mirror',
        join(tmp, `m-${name}`),
        '--user',
        name,
        ...at(),
      );
      expect(out, out.stderr).toMatchObject({
        code: 0,
        stdout: expect.stringContaining('mirror written to'),
      });
      expect(await readFile(join(tmp, `m-${name}`, 'settings.yaml'), 'utf8')).toContain(
        uid.slice(-4),
      );
    }
    const handover = await ctl(db, 'users', 'export', 'cy', join(tmp, 'u-cy'), ...at());
    expect(handover, handover.stderr).toMatchObject({
      code: 0,
      stdout: expect.stringContaining('written to'),
    });

    const made = await ctl(db, 'mcp', 'token', '--user', 'ada', ...at());
    expect(made, made.stderr).toMatchObject({ code: 0, stdout: expect.stringMatching(/^slp_/) });
    expect(
      await count(db, `SELECT count(*)::int AS n FROM oauth_clients WHERE user_id = $1`, ADA),
    ).toBe(1);
    expect(await count(db, `SELECT count(*)::int AS n FROM oauth_tokens`)).toBe(1);
    expect(made.stdout.trim()).not.toBe('');
    // the token is stored hashed: its text is nowhere in the database
    expect(
      await count(
        db,
        `SELECT count(*)::int AS n FROM oauth_tokens WHERE token_hash = $1`,
        made.stdout.trim(),
      ),
    ).toBe(0);

    expect(existsSync(join(dir, 'db.sqlite'))).toBe(false);
  }, 300_000);

  test('backup writes the portable dump of the deployment: the archive has a dump, not a db.sqlite, and the folder stays without one', async () => {
    const out = await ctl(db, 'backup', join(tmp, 'backups'), '--no-gzip', ...at());
    expect(out.code, out.stderr).toBe(0);
    expect(out.stdout).toContain('backup written to');
    const [name] = await readdir(join(tmp, 'backups'));
    const list = (await run('tar', ['-tf', join(tmp, 'backups', name ?? '')])).stdout.split('\n');
    expect(list).toEqual(expect.arrayContaining(['dump/manifest.json', 'backup-manifest.json']));
    expect(list).not.toContain('db.sqlite');
    expect(existsSync(join(dir, 'db.sqlite'))).toBe(false);
  }, 120_000);

  test('users disable, enable, reset and delete work, and the last administrator stays', async () => {
    const off = await ctl(db, 'users', 'disable', 'Bea', ...at());
    expect(off, off.stderr).toMatchObject({
      code: 0,
      stdout: expect.stringContaining('1 sessions'),
    });
    expect(await rows(db, `SELECT status FROM users WHERE id = $1`, BEA)).toEqual([
      { status: 'disabled' },
    ]);
    expect(await count(db, `SELECT count(*)::int AS n FROM sessions WHERE user_id = $1`, BEA)).toBe(
      0,
    );
    expect((await ctl(db, 'users', 'disable', 'cy', ...at())).code).toBe(0); // Ada is still an administrator
    const last = await ctl(db, 'users', 'disable', 'ada', ...at());
    expect(last.code).toBe(2);
    expect(last.stderr).toContain('last active administrator');
    expect(await rows(db, `SELECT status FROM users WHERE id = $1`, ADA)).toEqual([
      { status: 'active' },
    ]);
    expect((await ctl(db, 'users', 'enable', 'bea', ...at())).code).toBe(0);
    expect((await ctl(db, 'users', 'enable', 'cy', ...at())).code).toBe(0);
    expect(await rows(db, `SELECT status FROM users WHERE id = $1`, BEA)).toEqual([
      { status: 'active' },
    ]);

    const pass = join(tmp, 'pass.txt');
    await writeFile(pass, 'a brand new passphrase here\n');
    const reset = await ctl(
      db,
      'users',
      'reset',
      'bea',
      '--passphrase-file',
      pass,
      '--make-admin',
      ...at(),
    );
    expect(reset, reset.stderr).toMatchObject({
      code: 0,
      stdout: expect.stringContaining('now an administrator'),
    });
    expect(reset.stdout + reset.stderr).not.toContain('a brand new passphrase here');
    const [bea] = await rows(
      db,
      `SELECT role, passphrase_hash AS hash FROM users WHERE id = $1`,
      BEA,
    );
    expect(bea).toMatchObject({ role: 'admin', hash: expect.stringMatching(/^\$argon2id\$/) });

    const gone = await ctl(db, 'users', 'delete', 'bea', '--confirm', 'BEA', ...at());
    expect(gone, gone.stderr).toMatchObject({
      code: 0,
      stdout: expect.stringContaining('deleted bea'),
    });
    expect(await count(db, `SELECT count(*)::int AS n FROM users WHERE id = $1`, BEA)).toBe(0);
    // Ada and Cy are both administrators: Cy may go, then Ada is the last one
    expect((await ctl(db, 'users', 'delete', 'cy', '--confirm', 'cy', ...at())).code).toBe(0);
    const lastDelete = await ctl(db, 'users', 'delete', 'ada', '--confirm', 'ada', ...at());
    expect(lastDelete.code).toBe(2);
    expect(lastDelete.stderr).toContain('last active administrator');

    expect(existsSync(join(dir, 'db.sqlite'))).toBe(false);
    expect(await readFile(join(dir, MARKER_FILE), 'utf8')).toBe('postgres\n'); // seshatctl never writes or removes it
  }, 300_000);

  test('import mirror fills a PostgreSQL database that no server has started on: it migrates it, writes no marker, and --as adds an account', async () => {
    const target = await cluster.create(); // empty, no tables, no marker, no db.sqlite
    const fresh = join(tmp, 'fresh');
    await mkdir(fresh);
    const first = await ctl(target, 'import', 'mirror', join(tmp, 'm-ada'), '--data-dir', fresh);
    expect(first, first.stderr).toMatchObject({
      code: 0,
      stdout: expect.stringContaining('imported 0 readings'),
    });
    // the first account comes from the mirror as it is: no passphrase yet (the app's setup gives it one and makes it the administrator)
    expect(await rows(target, `SELECT id, passphrase_hash FROM users`)).toEqual([
      { id: ADA, passphrase_hash: null },
    ]);
    expect(
      await count(target, `SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations`),
    ).toBeGreaterThan(0);
    expect(existsSync(join(fresh, MARKER_FILE))).toBe(false); // only the server writes it
    expect(existsSync(join(fresh, 'db.sqlite'))).toBe(false);

    // an account into a database that has accounts: it is a new one, with no passphrase yet
    const as = await ctl(
      target,
      'import',
      'mirror',
      join(tmp, 'm-bea'),
      '--as',
      'bea2',
      '--data-dir',
      fresh,
    );
    expect(as, as.stderr).toMatchObject({
      code: 0,
      stdout: expect.stringContaining('no passphrase yet'),
    });
    expect(await rows(target, `SELECT id FROM users ORDER BY id`)).toEqual([
      { id: ADA },
      { id: BEA },
    ]);
    expect(
      await rows(target, `SELECT username, role, passphrase_hash FROM users WHERE id = $1`, BEA),
    ).toEqual([{ username: 'bea2', role: 'member', passphrase_hash: null }]);

    // a folder no server has run in has no marker, so the commands that need an existing deployment refuse it
    const refused = await ctl(target, 'users', 'list', '--data-dir', fresh);
    expect(refused.code).toBe(2);
    expect(refused.stderr).toContain(`no database in ${fresh}`);
  }, 300_000);
});

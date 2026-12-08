// sqlite-only: raw SQLite handle (sqliteClient)
// seshatctl users on a temp data directory, run as a real process (tsx): list, disable, enable, reset, delete, and the way back in
// when no administrator is left.
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { verify } from '@node-rs/argon2';
import { type AppContext, closeDataDir, openDataDir } from '@seshatlas/server/lib';
import { afterAll, beforeAll, expect, test } from 'vitest';
// a SQLite-only test reads through the raw handle (not exported by the server package)
import { sqliteClient } from '../../../apps/server/src/db/sqlite.js';

const run = promisify(execFile);
const main = join(import.meta.dirname, 'main.ts');
const tsx = join(import.meta.dirname, '../../../node_modules/.bin/tsx');
const env = {
  ...process.env,
  SESHATLAS_ENV: 'production',
  SESHATLAS_SESSION_SECRET: '',
  SESHATLAS_DATA_DIR: '',
  SESHATLAS_MAX_USERS: '5',
};
let tmp = '';
let dir = '';

async function ctl(...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const r = await run(tsx, [main, 'users', ...args, '--data-dir', dir], { env });
    return { code: 0, ...r };
  } catch (e) {
    const err = e as { code: number; stdout: string; stderr: string };
    return { code: err.code, stdout: err.stdout, stderr: err.stderr };
  }
}

const NEW_PASS = 'a brand new passphrase here';
const NAMES: Record<string, string> = { ada: 'Secret Ada', cy: 'Secret Cy', bea: 'Secret Bea' };

/** Accounts straight into the file (an operator tool has no login to go through). */
function seed(app: AppContext) {
  const raw = sqliteClient(app.db);
  const at = '2026-10-31T10:00:00+08:00';
  const add = (
    id: string,
    username: string,
    role: string,
    status: string,
    login: number | null,
  ) => {
    raw
      .prepare(
        `INSERT INTO users (id, passphrase_hash, role, status, username, username_key, last_login_ms, created_at, updated_at)
         VALUES (?, 'x', ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, role, status, username, username, login, at, at);
    raw.prepare(`INSERT INTO settings (user_id, data, updated_at) VALUES (?, ?, ?)`).run(
      id,
      JSON.stringify({
        name: NAMES[username],
        tz: 'Asia/Kuala_Lumpur',
        ui_locale: 'en',
        locale_chain: ['en'],
      }),
      at,
    );
    raw
      .prepare(
        `INSERT INTO sessions (token_hash, user_id, created_ms, last_seen_ms, expires_ms) VALUES (?, ?, 1, 1, 9999999999999)`,
      )
      .run(`hash-${username}`, id);
  };
  add('00000000-0000-7000-8000-00000000000a', 'ada', 'admin', 'active', 1793440080000);
  add('00000000-0000-7000-8000-00000000000c', 'cy', 'admin', 'active', null);
  add('00000000-0000-7000-8000-00000000000b', 'bea', 'member', 'active', null);
}

const row = (username: string) =>
  openAndRead(
    `SELECT role, status, passphrase_hash AS hash FROM users WHERE username = ?`,
    username,
  ) as { role: string; status: string; hash: string } | undefined;
const count = (table: string, where: string, ...args: string[]) =>
  (openAndRead(`SELECT count(*) AS n FROM ${table} WHERE ${where}`, ...args) as { n: number }).n;

function openAndRead(sql: string, ...args: string[]): unknown {
  return db.prepare(sql).get(...args);
}
let db: ReturnType<typeof sqliteClient>;

beforeAll(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'seshatctl-users-'));
  dir = join(tmp, 'data');
  const app = await openDataDir(dir, { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' });
  seed(app);
  await closeDataDir(app);
  const again = await openDataDir(dir, { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' });
  db = sqliteClient(again.db); // read through one handle for the whole file (WAL: it sees the commands' writes)
}, 60_000);
afterAll(async () => {
  db?.close();
  await rm(tmp, { recursive: true, force: true });
});

test('list shows usernames, roles, status and last login, and no name', async () => {
  const r = await ctl('list');
  expect(r.code).toBe(0);
  expect(r.stdout).toMatch(/ada\s+admin\s+active\s+2026-/);
  expect(r.stdout).toMatch(/bea\s+member\s+active\s+never/);
  for (const name of Object.values(NAMES)) expect(r.stdout + r.stderr).not.toContain(name);
}, 90_000);

test('disable ends sessions and keeps the data; the last administrator is refused; enable undoes it', async () => {
  const off = await ctl('disable', 'Bea');
  expect(off).toMatchObject({ code: 0, stdout: expect.stringContaining('1 sessions') });
  expect(row('bea')?.status).toBe('disabled');
  expect(count('sessions', 'user_id = ?', '00000000-0000-7000-8000-00000000000b')).toBe(0);
  expect(
    count(
      'audit_events',
      `action = 'account.disabled' AND user_id = ?`,
      '00000000-0000-7000-8000-00000000000b',
    ),
  ).toBe(1);
  expect((await ctl('disable', 'cy')).code).toBe(0); // Ada is still an administrator
  const last = await ctl('disable', 'ada');
  expect(last.code).toBe(2);
  expect(last.stderr).toContain('last active administrator');
  expect(row('ada')?.status).toBe('active');
  expect((await ctl('enable', 'bea')).code).toBe(0);
  expect((await ctl('enable', 'cy')).code).toBe(0);
  expect(row('bea')?.status).toBe('active');
  expect((await ctl('disable', 'nobody')).stderr).toContain('no account named nobody');
}, 90_000);

test('reset takes the passphrase from a file, ends sessions, and --make-admin is the way back in', async () => {
  const file = join(tmp, 'pass.txt');
  await writeFile(file, `${NEW_PASS}\r\n\nsecond line, ignored\n`); // the first line is the passphrase, whatever follows
  const short = join(tmp, 'short.txt');
  await writeFile(short, 'too short\n');
  expect((await ctl('reset', 'bea', '--passphrase-file', short)).code).toBe(2);
  expect(row('bea')?.hash).toBe('x'); // refused: nothing changed
  const r = await ctl('reset', 'bea', '--passphrase-file', file, '--make-admin');
  expect(r.code).toBe(0);
  expect(r.stdout).toContain('now an administrator');
  expect(r.stdout + r.stderr).not.toContain(NEW_PASS);
  const bea = row('bea');
  expect(bea?.role).toBe('admin');
  expect(await verify(bea?.hash ?? '', NEW_PASS)).toBe(true);
  expect(count('sessions', 'user_id = ?', '00000000-0000-7000-8000-00000000000b')).toBe(0);
  expect(
    count(
      'audit_events',
      `action = 'account.reset' AND user_id = ?`,
      '00000000-0000-7000-8000-00000000000b',
    ),
  ).toBe(1);
  // no argument form of the passphrase exists
  expect((await ctl('reset', 'bea', NEW_PASS)).code).toBe(2);
}, 90_000);

test('delete needs the username typed again, removes the account and leaves the others', async () => {
  const before = count('sessions', '1 = 1');
  expect((await ctl('delete', 'bea')).stderr).toContain('--confirm');
  expect((await ctl('delete', 'bea', '--confirm', 'ada')).code).toBe(2);
  expect(row('bea')).toBeDefined();
  const r = await ctl('delete', 'bea', '--confirm', 'BEA');
  expect(r).toMatchObject({ code: 0, stdout: expect.stringContaining('deleted bea') });
  expect(row('bea')).toBeUndefined();
  expect(count('settings', 'user_id = ?', '00000000-0000-7000-8000-00000000000b')).toBe(0);
  expect(row('ada')).toBeDefined();
  expect(count('sessions', '1 = 1')).toBe(before - 0); // bea's sessions were already ended by the reset
  // Ada and Cy are both administrators: Cy may go, then Ada is the last one
  expect((await ctl('delete', 'cy', '--confirm', 'cy')).code).toBe(0);
  const last = await ctl('delete', 'ada', '--confirm', 'ada');
  expect(last.code).toBe(2);
  expect(last.stderr).toContain('last active administrator');
}, 90_000);

// sqlite-only: raw SQLite handle (sqliteClient)
// seshatctl export/import mirror and backup on temp data dirs, run as a real process (tsx).
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { closeDataDir, openDataDir } from '@seshatlas/server/lib';
import { generateIdentity, identityToRecipient } from 'age-encryption';
import { afterAll, beforeAll, expect, test } from 'vitest';
// a SQLite-only test reads through the raw handle (not exported by the server package)
import { sqliteClient } from '../../../apps/server/src/db/sqlite.js';
// the marker a server leaves in its data folder on PostgreSQL (loads no driver): a rename of the file breaks these tests
import { MARKER_FILE, writeMarker } from '../../../apps/server/src/db/storage-guards.js';

const run = promisify(execFile);
const main = join(import.meta.dirname, 'main.ts');
const tsx = join(import.meta.dirname, '../../../node_modules/.bin/tsx');
let tmp = '';

/** Production mode without secrets: offline commands must not need them. */
const env = {
  ...process.env,
  SESHATLAS_ENV: 'production',
  SESHATLAS_SESSION_SECRET: '',
  SESHATLAS_DATA_DIR: '',
};
async function seshatctl(
  ...args: string[]
): Promise<{ code: number; stdout: string; stderr: string }> {
  return seshatctlWith({}, ...args);
}
async function seshatctlWith(
  extra: Record<string, string>,
  ...args: string[]
): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const r = await run(tsx, [main, ...args], { env: { ...env, ...extra } });
    return { code: 0, ...r };
  } catch (e) {
    const err = e as { code: number; stdout: string; stderr: string };
    return { code: err.code, stdout: err.stdout, stderr: err.stderr };
  }
}

async function files(root: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const d of await readdir(root, { recursive: true, withFileTypes: true }))
    if (d.isFile()) {
      const path = join(d.parentPath, d.name);
      const text = await readFile(path, 'utf8');
      out.set(
        path.slice(root.length + 1),
        d.name === 'index.yaml' ? text.replace(/^exported_at: .*$/m, '') : text,
      );
    }
  return out;
}

beforeAll(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'seshatctl-data-'));
});
afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

test('export mirror -> import mirror -> export mirror round-trips; backup writes an archive', async () => {
  const a = join(tmp, 'a');
  const b = join(tmp, 'b');
  expect(await seshatctl('export', 'mirror', join(tmp, 'm1'), '--data-dir', a)).toMatchObject({
    code: 2,
    stderr: expect.stringContaining('no database'),
  });
  await closeDataDir(
    await openDataDir(a, { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' }),
  );

  const exported = await seshatctl('export', 'mirror', join(tmp, 'm1'), '--data-dir', a);
  expect(exported).toMatchObject({ code: 0, stdout: expect.stringContaining('mirror written to') });
  expect(await readdir(a)).not.toContain('session-secret');
  const imported = await seshatctl('import', 'mirror', join(tmp, 'm1'), '--data-dir', b);
  expect(imported).toMatchObject({
    code: 0,
    stdout: expect.stringContaining('imported 0 readings'),
  });
  expect((await seshatctl('export', 'mirror', join(tmp, 'm2'), '--data-dir', b)).code).toBe(0);
  expect(await files(join(tmp, 'm2'))).toEqual(await files(join(tmp, 'm1')));

  expect(await seshatctl('export', 'mirror', a, '--data-dir', b)).toMatchObject({
    code: 2,
    stderr: expect.stringContaining('not a Seshatlas mirror'),
  });
  const backup = await seshatctl('backup', join(tmp, 'backups'), '--data-dir', b, '--no-gzip');
  expect(backup).toMatchObject({ code: 0, stdout: expect.stringContaining('.tar ') });
  expect(
    (await readdir(join(tmp, 'backups'))).some((n) => /^seshatlas-backup-.*\.tar$/.test(n)),
  ).toBe(true);
}, 120_000);

test('import mirror names the packs that the mirror leaves out (not shared) and installs nothing for them', async () => {
  const src = join(tmp, 'stub-src');
  const dest = join(tmp, 'stub-dest');
  const m = join(tmp, 'stub-mirror');
  await closeDataDir(
    await openDataDir(src, { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' }),
  );
  expect((await seshatctl('export', 'mirror', m, '--data-dir', src)).code).toBe(0);
  const plain = await seshatctl('import', 'mirror', m, '--data-dir', join(tmp, 'stub-plain'));
  expect(plain.stdout).not.toContain('not installed');

  // what a database holding a deck with `share_pack: false` writes: the entry says so and the folder holds the stub
  const folder = join(m, 'packs', 'decks', 'elder-futhark@1.0.0');
  await rm(folder, { recursive: true });
  await mkdir(folder);
  await writeFile(
    join(folder, 'NOT-SHARED.yaml'),
    'ref: elder-futhark@1.0.0\nkind: deck\nreason: share_pack\nlicense:\n  spdx: CC0-1.0\n',
  );
  const index = await readFile(join(m, 'index.yaml'), 'utf8');
  const marked = index.replace(
    /(\n {4}path: packs\/decks\/elder-futhark@1\.0\.0)\n/,
    '$1\n    shared: false\n',
  );
  expect(marked).not.toBe(index);
  await writeFile(join(m, 'index.yaml'), marked);

  const r = await seshatctl('import', 'mirror', m, '--data-dir', dest);
  expect(r.code, r.stderr).toBe(0);
  expect(r.stdout).toContain('not installed');
  expect(r.stdout).toContain('elder-futhark@1.0.0');
  expect(r.stdout).toContain('backup');
}, 120_000);

test('backup honours the age recipient; backup decrypt restores it, and refuses a wrong key', async () => {
  const data = join(tmp, 'enc-data');
  await closeDataDir(
    await openDataDir(data, { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' }),
  );
  const identity = await generateIdentity();
  const recipient = await identityToRecipient(identity);
  const dest = join(tmp, 'enc-backups');

  const made = await seshatctlWith(
    { SESHATLAS_BACKUP_AGE_RECIPIENT: recipient },
    'backup',
    dest,
    '--data-dir',
    data,
  );
  expect(made).toMatchObject({ code: 0, stdout: expect.stringContaining('encrypted with age') });
  const [name] = await readdir(dest);
  expect(name).toMatch(/^seshatlas-backup-.*\.tar\.gz\.age$/);
  const file = join(dest, name ?? '');
  expect((await readFile(file)).subarray(0, 21).toString('latin1')).toBe('age-encryption.org/v1');
  expect((await stat(file)).mode & 0o077).toBe(0);
  expect(made.stdout + made.stderr).not.toContain(identity);

  const idFile = join(tmp, 'identity.txt');
  await writeFile(idFile, `# public key: ${recipient}\n${identity}\n`, { mode: 0o600 });
  const plain = join(tmp, 'restored.tar.gz');
  const ok = await seshatctl('backup', 'decrypt', file, '--identity', idFile, '--out', plain);
  expect(ok).toMatchObject({ code: 0, stdout: expect.stringContaining('decrypted to') });
  expect((await readFile(plain)).subarray(0, 2).toString('hex')).toBe('1f8b'); // gzip again
  expect((await stat(plain)).mode & 0o077).toBe(0);

  const other = await generateIdentity();
  const otherFile = join(tmp, 'other.txt');
  await writeFile(otherFile, `${other}\n`);
  const bad = await seshatctl(
    'backup',
    'decrypt',
    file,
    '--identity',
    otherFile,
    '--out',
    join(tmp, 'no.tar.gz'),
  );
  expect(bad).toMatchObject({ code: 2, stderr: expect.stringContaining('different key') });
  expect(bad.stderr).not.toContain(other);
  expect(await readdir(tmp)).not.toContain('no.tar.gz');
  expect(
    (await seshatctl('backup', 'decrypt', file, '--identity', idFile, '--out', plain)).stderr,
  ).toContain('already exists');

  // a recipient that is not a public key stops the command before anything is written
  const wrong = await seshatctlWith(
    { SESHATLAS_BACKUP_AGE_RECIPIENT: identity },
    'backup',
    join(tmp, 'never'),
    '--data-dir',
    data,
  );
  expect(wrong).toMatchObject({
    code: 2,
    stderr: expect.stringContaining('SESHATLAS_BACKUP_AGE_RECIPIENT'),
  });
  expect(wrong.stderr).not.toContain(identity);
  expect(await readdir(tmp)).not.toContain('never');
}, 120_000);

test('mcp token acts for the only account, and with two accounts must be told whose with --user', async () => {
  const data = join(tmp, 'mcp-data');
  const app = await openDataDir(data, { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' });
  const add = sqliteClient(app.db).prepare(
    "INSERT INTO users (id, passphrase_hash, role, username, username_key, created_at, updated_at) VALUES (?, 'h', 'member', ?, ?, 'now', 'now')",
  );
  add.run('u-ada', 'ada', 'ada');
  await closeDataDir(app);

  const one = await seshatctl('mcp', 'token', '--data-dir', data);
  expect(one).toMatchObject({ code: 0, stdout: expect.stringMatching(/^slp_/) });

  const again = await openDataDir(data, { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' });
  sqliteClient(again.db)
    .prepare(
      "INSERT INTO users (id, passphrase_hash, role, username, username_key, created_at, updated_at) VALUES ('u-bea', 'h', 'member', 'bea', 'bea', 'now', 'now')",
    )
    .run();
  await closeDataDir(again);

  const two = await seshatctl('mcp', 'token', '--data-dir', data);
  expect(two.code).not.toBe(0);
  expect(two.stderr).toContain('--user');
  expect(two.stdout).toBe('');

  const named = await seshatctl('mcp', 'token', '--user', 'BEA', '--data-dir', data);
  expect(named).toMatchObject({ code: 0, stdout: expect.stringMatching(/^slp_/) });
  const check = await openDataDir(data, { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' });
  expect(
    sqliteClient(check.db)
      .prepare('SELECT DISTINCT user_id FROM oauth_clients ORDER BY user_id')
      .all(),
  ).toEqual([{ user_id: 'u-ada' }, { user_id: 'u-bea' }]);
  await closeDataDir(check);

  const unknown = await seshatctl('mcp', 'token', '--user', 'nobody', '--data-dir', data);
  expect(unknown.code).not.toBe(0);
  expect(unknown.stderr).toContain('no active account named nobody');
}, 120_000);

test('export mirror --user, users export and import mirror --as work on a data directory with several accounts', async () => {
  const src = join(tmp, 'multi-src');
  const dest = join(tmp, 'multi-dest');
  const opts = { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' } as const;
  const add = (app: Awaited<ReturnType<typeof openDataDir>>, id: string, name: string) =>
    sqliteClient(app.db)
      .prepare(
        "INSERT INTO users (id, passphrase_hash, role, username, username_key, created_at, updated_at) VALUES (?, 'h', 'member', ?, ?, '2026-10-31T00:00:00+08:00', '2026-10-31T00:00:00+08:00')",
      )
      .run(id, name, name);
  const a = await openDataDir(src, opts);
  add(a, '018f0000-0000-7000-8000-00000000a001', 'ada');
  add(a, '018f0000-0000-7000-8000-00000000b001', 'bea');
  await closeDataDir(a);
  const d = await openDataDir(dest, opts);
  add(d, '018f0000-0000-7000-8000-00000000c001', 'cyd');
  await closeDataDir(d);

  const unsaid = await seshatctl('export', 'mirror', join(tmp, 'multi-m'), '--data-dir', src);
  expect(unsaid.code).not.toBe(0);
  expect(unsaid.stderr).toContain('more than one account');
  const unknown = await seshatctl(
    'export',
    'mirror',
    join(tmp, 'x'),
    '--user',
    'nobody',
    '--data-dir',
    src,
  );
  expect(unknown.stderr).toContain('no account named nobody');
  const ok = await seshatctl(
    'export',
    'mirror',
    join(tmp, 'multi-m'),
    '--user',
    'ADA',
    '--data-dir',
    src,
  );
  expect(ok.code).toBe(0);
  expect(await readFile(join(tmp, 'multi-m', 'settings.yaml'), 'utf8')).toContain('00000000a001');
  expect(await readFile(join(tmp, 'multi-m', 'settings.yaml'), 'utf8')).not.toContain(
    '00000000b001',
  );

  const handover = await seshatctl(
    'users',
    'export',
    'bea',
    join(tmp, 'multi-bea'),
    '--data-dir',
    src,
  );
  expect(handover).toMatchObject({ code: 0, stdout: expect.stringContaining('written to') });
  expect(await readFile(join(tmp, 'multi-bea', 'settings.yaml'), 'utf8')).toContain('00000000b001');
  const again = await seshatctl(
    'users',
    'export',
    'bea',
    join(tmp, 'multi-bea'),
    '--data-dir',
    src,
  );
  expect(again.code).not.toBe(0);
  expect(again.stderr).toContain('already exists');

  // a database with accounts needs --as, and room for one more
  const plain = await seshatctl('import', 'mirror', join(tmp, 'multi-m'), '--data-dir', dest);
  expect(plain.stderr).toContain('not empty');
  const tight = await seshatctlWith(
    { SESHATLAS_MAX_USERS: '1' },
    'import',
    'mirror',
    join(tmp, 'multi-m'),
    '--as',
    'ada2',
    '--data-dir',
    dest,
  );
  expect(tight.stderr).toContain('SESHATLAS_MAX_USERS is 1');
  const done = await seshatctlWith(
    { SESHATLAS_MAX_USERS: '3' },
    'import',
    'mirror',
    join(tmp, 'multi-m'),
    '--as',
    'ADA2',
    '--data-dir',
    dest,
  );
  expect(done).toMatchObject({ code: 0, stdout: expect.stringContaining('no passphrase yet') });
  expect(done.stdout).toContain('reset link');
  const check = await openDataDir(dest, opts);
  expect(
    sqliteClient(check.db)
      .prepare('SELECT id, username, role, passphrase_hash FROM users ORDER BY username')
      .all(),
  ).toEqual([
    {
      id: '018f0000-0000-7000-8000-00000000a001',
      username: 'ada2',
      role: 'member',
      passphrase_hash: null,
    },
    {
      id: '018f0000-0000-7000-8000-00000000c001',
      username: 'cyd',
      role: 'member',
      passphrase_hash: 'h',
    },
  ]);
  await closeDataDir(check);
}, 180_000);

/** Every command that needs an existing deployment, with the arguments before `--data-dir`. */
const NEEDS_A_DEPLOYMENT: [string, ...string[]][] = [
  ['export', 'mirror', 'm'],
  ['users', 'export', 'ada', 'u'],
  ['users', 'list'],
  ['users', 'disable', 'ada'],
  ['users', 'enable', 'ada'],
  ['users', 'reset', 'ada'],
  ['users', 'delete', 'ada', '--confirm', 'ada'],
  ['backup'],
  ['mcp', 'token'],
];

test('a data folder with neither db.sqlite nor the PostgreSQL marker is refused before anything is opened or made', async () => {
  const empty = join(tmp, 'neither');
  await mkdir(empty);
  for (const [dir, what] of [
    [join(tmp, 'not-there'), 'a folder that does not exist'],
    [empty, 'a folder with nothing in it'],
  ] as const)
    for (const [first, ...rest] of NEEDS_A_DEPLOYMENT) {
      const args = [first, ...rest.map((a) => (a === 'm' || a === 'u' ? join(tmp, a) : a))];
      const r = await seshatctlWith({ SESHATLAS_DATABASE_URL: '' }, ...args, '--data-dir', dir);
      const said = `${what}: ${args.join(' ')}`;
      expect(r.code, said).toBe(2);
      expect(r.stderr, said).toContain(
        `no database in ${dir}: it has no db.sqlite, and no ${MARKER_FILE}`,
      );
    }
  expect(existsSync(join(tmp, 'not-there'))).toBe(false); // the check is first: not even the folder was made
  expect(await readdir(empty)).toEqual([]);
  expect(existsSync(join(tmp, 'm'))).toBe(false);
}, 180_000);

test('a data folder that holds only the PostgreSQL marker is a deployment: the server guard answers, and no db.sqlite is made', async () => {
  const marked = join(tmp, 'marked');
  await mkdir(marked);
  writeMarker(marked);
  for (const [first, ...rest] of NEEDS_A_DEPLOYMENT) {
    const args = [first, ...rest.map((a) => (a === 'm' || a === 'u' ? join(tmp, a) : a))];
    // no SESHATLAS_DATABASE_URL: the folder says PostgreSQL and the environment does not (guard b, ADR-0148)
    const r = await seshatctlWith({ SESHATLAS_DATABASE_URL: '' }, ...args, '--data-dir', marked);
    expect(r.code, args.join(' ')).toBe(2);
    expect(r.stderr, args.join(' ')).toContain('last used with PostgreSQL');
    expect(r.stderr, args.join(' ')).not.toContain('no database in');
  }
  expect(await readdir(marked)).not.toContain('db.sqlite');
  expect(await readFile(join(marked, MARKER_FILE), 'utf8')).toBe('postgres\n'); // and it was left as it was
}, 180_000);

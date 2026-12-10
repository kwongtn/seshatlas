// seshatctl backup and backup verify (ADR-0152, docs/handoffs/m11-backup.md), run as real processes (tsx) in a scrubbed
// environment: a SQLite data folder always, and a PostgreSQL deployment when SESHATLAS_TEST_DATABASE_URL names a server (scratch
// databases carry SESHATLAS_TEST_DB_PREFIX and are dropped). The exit code is the contract: 0 whole, 1 whole but nothing to
// check it against, 2 a problem or an error. The test process loads the server library only to make the SQLite data folder
// (as data.test.ts does); every PostgreSQL step is a seshatctl process or plain SQL.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { closeDataDir, openDataDir } from '@seshatlas/server/lib';
import { generateIdentity, identityToRecipient } from 'age-encryption';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { migratePg } from '../../../apps/server/src/db/migrate-pg.js';
import { writeMarker } from '../../../apps/server/src/db/storage-guards.js';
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
let tmp = '';

/** One seshatctl process the way an operator runs it: production mode, no secrets, only what `extra` adds. */
async function ctl(extra: Record<string, string>, ...args: string[]): Promise<Out> {
  const env = {
    PATH: process.env.PATH ?? '',
    HOME: process.env.HOME ?? '',
    SESHATLAS_ENV: 'production',
    ...extra,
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
/** The one archive in `dir`. */
async function only(dir: string): Promise<string> {
  const names = await readdir(dir);
  expect(names).toHaveLength(1);
  return join(dir, names[0] ?? '');
}
/** The member names of a plain .tar, as the system tar lists them. */
const members = async (archive: string) =>
  (await run('tar', ['-tf', archive])).stdout.split('\n').filter(Boolean);

beforeAll(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'seshatctl-backup-'));
});
afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

describe('a SQLite data folder', () => {
  test('a backup verifies; a changed byte, a missing manifest and a missing file each have their exit code', async () => {
    const data = join(tmp, 'data');
    await closeDataDir(
      await openDataDir(data, { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' }),
    );
    const made = await ctl({}, 'backup', join(tmp, 'backups'), '--data-dir', data, '--no-gzip');
    expect(made.code, made.stderr).toBe(0);
    const archive = await only(join(tmp, 'backups'));
    expect(await members(archive)).toEqual(
      expect.arrayContaining(['db.sqlite', 'backup-manifest.json']),
    );

    const ok = await ctl({}, 'backup', 'verify', archive);
    expect(ok.code, ok.stderr).toBe(0);
    expect(ok.stdout).toContain('SQLite snapshot');
    expect(ok.stdout).toContain('every member matches the manifest');
    expect(ok.stdout).toContain('verdict: ok');

    // restored into a scratch SQLite file, which is private, is kept, and is never overwritten
    const scratch = join(tmp, 'scratch.sqlite');
    const restored = await ctl({}, 'backup', 'verify', archive, '--restore-to', scratch);
    expect(restored.code, restored.stderr).toBe(0);
    expect(restored.stdout).toContain('restored into a scratch SQLite file');
    expect((await stat(scratch)).mode & 0o077).toBe(0);
    const again = await ctl({}, 'backup', 'verify', archive, '--restore-to', scratch);
    expect(again).toMatchObject({ code: 2, stderr: expect.stringContaining('already exists') });

    // one byte inside db.sqlite (the first member: its body starts at 512): the checksum names it
    const raw = await readFile(archive);
    raw[512 + 2000] = (raw[512 + 2000] as number) ^ 1;
    const damaged = join(tmp, 'damaged.tar');
    await writeFile(damaged, raw);
    const bad = await ctl({}, 'backup', 'verify', damaged);
    expect(bad.code).toBe(2);
    expect(bad.stdout).toContain('verdict: FAILED');
    expect(bad.stdout).toMatch(/"db\.sqlite": does not match its sha256/);

    // an archive from before manifests: read without error, but nothing to check it against
    const x = join(tmp, 'x');
    await mkdir(x);
    await run('tar', ['-xf', archive, '-C', x]);
    await rm(join(x, 'backup-manifest.json'));
    const legacy = join(tmp, 'legacy.tar');
    await run('tar', ['-cf', legacy, '-C', x, 'db.sqlite', 'packs'], {
      env: { ...process.env, COPYFILE_DISABLE: '1' },
    });
    const warned = await ctl({}, 'backup', 'verify', legacy);
    expect(warned.code, warned.stderr).toBe(1);
    expect(warned.stdout).toContain('warning: no backup-manifest.json');

    expect(await ctl({}, 'backup', 'verify', join(tmp, 'missing.tar'))).toMatchObject({
      code: 2,
      stderr: expect.stringContaining('does not exist'),
    });
  }, 300_000);

  test('an encrypted backup is verified with its identity, and not without it or with another', async () => {
    const data = join(tmp, 'enc-data');
    await closeDataDir(
      await openDataDir(data, { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' }),
    );
    const identity = await generateIdentity();
    const recipient = await identityToRecipient(identity);
    const made = await ctl(
      { SESHATLAS_BACKUP_AGE_RECIPIENT: recipient },
      'backup',
      join(tmp, 'enc-backups'),
      '--data-dir',
      data,
    );
    expect(made.code, made.stderr).toBe(0);
    const file = await only(join(tmp, 'enc-backups'));
    expect(file).toMatch(/\.tar\.gz\.age$/);

    const idFile = join(tmp, 'identity.txt');
    await writeFile(idFile, `# public key: ${recipient}\n${identity}\n`, { mode: 0o600 });
    const ok = await ctl({}, 'backup', 'verify', file, '--identity', idFile);
    expect(ok.code, ok.stderr).toBe(0);
    expect(ok.stdout).toContain('encrypted with age');
    expect(ok.stdout).toContain('verdict: ok');

    expect(await ctl({}, 'backup', 'verify', file)).toMatchObject({
      code: 2,
      stderr: expect.stringContaining('--identity'),
    });
    const other = await generateIdentity();
    const otherFile = join(tmp, 'other.txt');
    await writeFile(otherFile, `${other}\n`);
    const wrong = await ctl({}, 'backup', 'verify', file, '--identity', otherFile);
    expect(wrong).toMatchObject({ code: 2, stderr: expect.stringContaining('different key') });
    expect(wrong.stdout + wrong.stderr).not.toContain(other);
    expect(ok.stdout + ok.stderr).not.toContain(identity);
  }, 300_000);
});

describe.skipIf(!url)('a PostgreSQL deployment', () => {
  const cluster = new Cluster(url ?? 'postgres://x@localhost/postgres');
  const password = decodeURIComponent(new URL(url ?? 'postgres://x@localhost/').password);
  afterAll(async () => {
    await cluster.dropAll();
    // P7: a connection password reaches no output of any command, whether the backup worked or not
    if (password) for (const text of printed) expect(text).not.toContain(password);
  }, 120_000);

  test('backup writes the portable dump; verify reads it and restores it into SQLite and into an empty PostgreSQL database', async () => {
    const source = await cluster.create();
    await migratePg({ connectionString: cluster.urlOf(source) });
    const dir = join(tmp, 'pg-data');
    await mkdir(dir);
    writeMarker(dir); // what the server wrote at its first start: there is no db.sqlite
    for (const [n, name] of ['ada', 'bea', 'cy'].entries()) {
      const id = `018f0000-0000-7000-8000-0000000000a${n}`;
      await cluster.ask(
        source,
        `INSERT INTO users (id, passphrase_hash, role, status, username, username_key, last_login_ms, created_at, updated_at)
         VALUES ($1, 'x', 'member', 'active', $2, $2, NULL, '2026-10-31T10:00:00+08:00', '2026-10-31T10:00:00+08:00')`,
        [id, name],
      );
      await cluster.ask(
        source,
        `INSERT INTO sessions (token_hash, user_id, created_ms, last_seen_ms, expires_ms) VALUES ($1, $2, 1, 1, 9999999999999)`,
        [`hash-${name}`, id],
      );
    }
    const deployment = { SESHATLAS_DATABASE_URL: cluster.urlOf(source) };

    const made = await ctl(
      deployment,
      'backup',
      join(tmp, 'pg-backups'),
      '--data-dir',
      dir,
      '--no-gzip',
    );
    expect(made.code, made.stderr).toBe(0);
    expect(made.stdout).toContain('backup written to');
    const archive = await only(join(tmp, 'pg-backups'));
    const names = await members(archive);
    expect(names).toEqual(
      expect.arrayContaining(['dump/manifest.json', 'dump/users.ndjson', 'backup-manifest.json']),
    );
    expect(names).not.toContain('db.sqlite');
    expect(existsSync(join(dir, 'db.sqlite'))).toBe(false);

    const ok = await ctl({}, 'backup', 'verify', archive);
    expect(ok.code, ok.stderr).toBe(0);
    expect(ok.stdout).toContain('PostgreSQL dump');
    expect(ok.stdout).toContain('verdict: ok');

    const toSqlite = await ctl(
      {},
      'backup',
      'verify',
      archive,
      '--restore-to',
      join(tmp, 'from-pg.sqlite'),
    );
    expect(toSqlite.code, toSqlite.stderr).toBe(0);
    expect(existsSync(join(tmp, 'from-pg.sqlite'))).toBe(true);

    const scratch = await cluster.create(); // no table at all: verify migrates it, loads the dump, and checks the copy
    const toPg = await ctl({}, 'backup', 'verify', archive, '--restore-to', cluster.urlOf(scratch));
    expect(toPg.code, toPg.stderr).toBe(0);
    expect(toPg.stdout).toContain('restored into the scratch PostgreSQL database');
    const copied = (await cluster.ask(scratch, 'SELECT count(*)::int AS n FROM users'))[0]?.n;
    expect(copied).toBe(3);
    // the sessions travel too: the archive holds what the snapshot of a SQLite diary holds
    expect((await cluster.ask(scratch, 'SELECT count(*)::int AS n FROM sessions'))[0]?.n).toBe(3);

    // the same finished copy again: verified once more, nothing written
    const again = await ctl(
      {},
      'backup',
      'verify',
      archive,
      '--restore-to',
      cluster.urlOf(scratch),
    );
    expect(again.code, again.stderr).toBe(0);

    // the password need not be in the URL (and so not in the process list): PGPASSWORD is read as the driver reads it
    const bare = new URL(cluster.urlOf(scratch));
    bare.password = '';
    const viaEnv = await ctl(
      { PGPASSWORD: password },
      'backup',
      'verify',
      archive,
      '--restore-to',
      bare.toString(),
    );
    expect(viaEnv.code, viaEnv.stderr).toBe(0);

    // restoring by hand (docs/handoffs/m11-backup.md): extract, put the files in a data folder, import dump/ into an empty database
    const extracted = join(tmp, 'extracted');
    await mkdir(extracted);
    await run('tar', ['-xf', archive, '-C', extracted]);
    const restoredData = join(tmp, 'restored-data');
    await mkdir(restoredData);
    for (const folder of ['attachments', 'thumbs', 'packs'])
      if (existsSync(join(extracted, folder)))
        await cp(join(extracted, folder), join(restoredData, folder), { recursive: true });
    const target = await cluster.create();
    const imported = await ctl(
      { SESHATLAS_DATABASE_URL: cluster.urlOf(target) },
      'db',
      'import',
      join(extracted, 'dump'),
      '--data-dir',
      restoredData,
      '--keep-sessions',
    );
    expect(imported.code, imported.stderr + imported.stdout).toBe(0);
    expect((await cluster.ask(target, 'SELECT count(*)::int AS n FROM users'))[0]?.n).toBe(3);
    expect((await cluster.ask(target, 'SELECT count(*)::int AS n FROM sessions'))[0]?.n).toBe(3);

    // a database that holds somebody's data is refused, and stays as it was
    const used = await cluster.create();
    await migratePg({ connectionString: cluster.urlOf(used) });
    await cluster.ask(
      used,
      `INSERT INTO tombstones (id, record_type, record_id, purged_at) VALUES ('mine', 'x', 'x', '2026-12-10T00:00:00Z')`,
    );
    const refused = await ctl({}, 'backup', 'verify', archive, '--restore-to', cluster.urlOf(used));
    expect(refused.code).toBe(2);
    expect(refused.stdout).toMatch(/restore was refused \(NOT_EMPTY\)/);
    expect((await cluster.ask(used, 'SELECT count(*)::int AS n FROM users'))[0]?.n).toBe(0);

    // a wrong password is a refusal that does not print it
    const unlucky = await ctl(
      {},
      'backup',
      'verify',
      archive,
      '--restore-to',
      cluster.urlOf(scratch, 'not-the-password-0123456789'),
    );
    expect(unlucky.code).toBe(2);
    expect(unlucky.stdout + unlucky.stderr).not.toContain('not-the-password-0123456789');
  }, 600_000);
});

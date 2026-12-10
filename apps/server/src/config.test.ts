import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConfigError, loadConfig, storageSummary } from './config.js';
import { createLogger } from './log.js';

let dir = '';
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'seshatlas-config-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

const load = (extra: Record<string, string>) => loadConfig({ SESHATLAS_ENV: 'test', ...extra });

describe('SESHATLAS_FIELD_KEY (M9)', () => {
  it('is optional', () => {
    expect(load({}).fieldKey).toBeNull();
    expect(load({ SESHATLAS_FIELD_KEY: '' }).fieldKey).toBeNull();
  });

  it('reads 32 bytes of base64, from the variable or from a file', async () => {
    const key = Buffer.alloc(32, 7);
    expect(load({ SESHATLAS_FIELD_KEY: key.toString('base64') }).fieldKey?.equals(key)).toBe(true);
    const file = join(dir, 'field_key');
    await writeFile(file, `${key.toString('base64')}\n`, { mode: 0o600 });
    expect(load({ SESHATLAS_FIELD_KEY_FILE: file }).fieldKey?.equals(key)).toBe(true);
  });

  it('stops the boot on a malformed key with a plain message that does not echo it', () => {
    const bad = Buffer.alloc(24, 9).toString('base64');
    let error: unknown;
    try {
      load({ SESHATLAS_FIELD_KEY: bad });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ConfigError);
    const message = (error as ConfigError).message;
    expect(message).toContain('SESHATLAS_FIELD_KEY');
    expect(message).toContain('openssl rand -base64 32');
    expect(message).not.toContain(bad);
  });
});

describe('SESHATLAS_MAX_USERS (MU.1)', () => {
  it('defaults to 10 and treats empty as unset', () => {
    expect(load({}).maxUsers).toBe(10);
    expect(load({ SESHATLAS_MAX_USERS: '' }).maxUsers).toBe(10);
  });

  it('takes a whole number from 1 to 100', () => {
    expect(load({ SESHATLAS_MAX_USERS: '10' }).maxUsers).toBe(10);
    expect(load({ SESHATLAS_MAX_USERS: ' 100 ' }).maxUsers).toBe(100);
    expect(load({ SESHATLAS_MAX_USERS: '1' }).maxUsers).toBe(1);
  });

  it.each(['0', '101', '-1', '2.5', 'ten', '1e1', '0x10', '+3'])('stops the boot on %s', (v) => {
    let error: unknown;
    try {
      load({ SESHATLAS_MAX_USERS: v });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).message).toContain('SESHATLAS_MAX_USERS');
  });
});

describe('SESHATLAS_DATABASE_* (M11)', () => {
  // The marker as a person would type it, and as it sits in a URL.
  const MARKER = 'M4RKER-pass/word%';
  const ENCODED = encodeURIComponent(MARKER);
  const REMOTE = `postgres://app:${ENCODED}@db.example.com:6543/diary`;
  const refusal = (extra: Record<string, string>): ConfigError => {
    try {
      load(extra);
    } catch (e) {
      expect(e).toBeInstanceOf(ConfigError);
      return e as ConfigError;
    }
    throw new Error('expected a ConfigError');
  };
  const leaks = (e: unknown) =>
    [(e as Error).message, String(e), JSON.stringify(e), inspect(e)].filter((t) =>
      t.includes('M4RKER'),
    );

  it('is SQLite with nothing set, or an empty URL', () => {
    expect(load({}).database).toBeNull();
    expect(load({ SESHATLAS_DATABASE_URL: '' }).database).toBeNull();
    expect(storageSummary(load({}))).toEqual({ backend: 'sqlite' });
  });

  it('reads a URL into a login, decoding the user, password and database name', () => {
    expect(
      load({
        SESHATLAS_DATABASE_URL: `postgresql://a%40b:${ENCODED}@DB.Example.com:6543/my%20diary`,
      }).database,
    ).toEqual({
      host: 'db.example.com',
      port: 6543,
      database: 'my diary',
      user: 'a@b',
      password: MARKER,
      ssl: 'verify-full',
      caFile: null,
      poolMax: 4,
      migrate: null,
    });
    const bare = load({ SESHATLAS_DATABASE_URL: 'postgres://db.example.com/diary' }).database;
    expect(bare).toMatchObject({ port: 5432, user: undefined, password: undefined });
  });

  it('reads the URL, the password and the migration URL from files', async () => {
    const urlFile = join(dir, 'database_url');
    const passFile = join(dir, 'database_password');
    const migrateFile = join(dir, 'migrate_url');
    await writeFile(urlFile, 'postgres://app@db.example.com/diary\n', { mode: 0o600 });
    await writeFile(passFile, `${MARKER}\n`, { mode: 0o600 });
    await writeFile(migrateFile, `postgres://owner:${ENCODED}@db.example.com:5432/diary\n`, {
      mode: 0o600,
    });
    const d = load({
      SESHATLAS_DATABASE_URL_FILE: urlFile,
      SESHATLAS_DATABASE_PASSWORD_FILE: passFile,
      SESHATLAS_DATABASE_MIGRATE_URL_FILE: migrateFile,
    }).database;
    expect(d).toMatchObject({
      user: 'app',
      password: MARKER,
      migrate: { user: 'owner', password: MARKER },
    });
    expect(
      load({
        SESHATLAS_DATABASE_URL: 'postgres://app@db.example.com/diary',
        SESHATLAS_DATABASE_PASSWORD: MARKER,
      }).database?.password,
    ).toBe(MARKER);
  });

  it.each([
    ['postgres://localhost/d', 'localhost'],
    ['postgres://LocalHost/d', 'localhost'],
    ['postgres://127.0.0.1:5433/d', '127.0.0.1'],
    ['postgres://127.8.9.10/d', '127.8.9.10'],
    ['postgres://[::1]/d', '::1'],
    ['postgres://[0:0:0:0:0:0:0:1]/d', '::1'],
    ['postgres:///d?host=/var/run/postgresql', '/var/run/postgresql'],
    ['postgres://app@/d?host=/tmp', '/tmp'],
    ['postgres://app@localhost/d?host=/tmp', '/tmp'],
  ])('defaults TLS off for the loopback or socket %s', (url, host) => {
    expect(load({ SESHATLAS_DATABASE_URL: url }).database).toMatchObject({ host, ssl: 'off' });
  });

  it.each([
    ['postgres://db.example.com/d', 'db.example.com'],
    ['postgres://10.0.0.5/d', '10.0.0.5'],
    ['postgres://127.example.com/d', '127.example.com'],
    ['postgres://[2001:db8::1]:5432/d', '2001:db8::1'],
    ['postgres://postgres:5432/seshatlas', 'postgres'],
  ])('defaults TLS to verify-full for %s', (url, host) => {
    expect(load({ SESHATLAS_DATABASE_URL: url }).database).toMatchObject({
      host,
      ssl: 'verify-full',
    });
  });

  it('takes an explicit SSL setting: off, require or verify-full', () => {
    const remote = { SESHATLAS_DATABASE_URL: REMOTE };
    expect(load({ ...remote, SESHATLAS_DATABASE_SSL: 'off' }).database?.ssl).toBe('off');
    expect(load({ ...remote, SESHATLAS_DATABASE_SSL: 'require' }).database?.ssl).toBe('require');
    expect(load({ ...remote, SESHATLAS_DATABASE_SSL: ' verify-full ' }).database?.ssl).toBe(
      'verify-full',
    );
    const local = { SESHATLAS_DATABASE_URL: 'postgres://localhost/d' };
    expect(load({ ...local, SESHATLAS_DATABASE_SSL: 'verify-full' }).database?.ssl).toBe(
      'verify-full',
    );
    expect(load({ ...local, SESHATLAS_DATABASE_SSL: 'require' }).database?.ssl).toBe('require');
    expect(storageSummary(load({ ...remote, SESHATLAS_DATABASE_SSL: 'require' }))).toMatchObject({
      tls: 'require',
    });
  });

  // The names are the operator's contract (docs/POSTGRES.md): libpq's other words do not mean here what they mean there
  it.each(['disable', 'allow', 'prefer', 'verify-ca', 'no-verify', 'true', 'false', 'Verify-Full'])(
    'refuses %s as an SSL setting, naming the setting and the three it takes',
    (value) => {
      const e = refusal({ SESHATLAS_DATABASE_URL: REMOTE, SESHATLAS_DATABASE_SSL: value });
      expect(e.message).toContain('SESHATLAS_DATABASE_SSL: must be off, require or verify-full');
      expect(leaks(e)).toEqual([]);
    },
  );

  // Fail closed: nothing that merely leaves the setting out can mean "plain" for a server that is not this machine
  it.each(['', ' ', '\t'])(
    'treats an SSL setting of %j off-host as verify-full, never as off',
    (v) => {
      expect(
        load({ SESHATLAS_DATABASE_URL: REMOTE, SESHATLAS_DATABASE_SSL: v }).database?.ssl,
      ).toBe('verify-full');
    },
  );

  it('takes a CA bundle for verify-full, and refuses one it cannot use', async () => {
    const pem = join(dir, 'ca.pem');
    await writeFile(pem, '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n');
    expect(
      load({ SESHATLAS_DATABASE_URL: REMOTE, SESHATLAS_DATABASE_CA_FILE: pem }).database?.caFile,
    ).toBe(pem);
    const missing = join(dir, 'nope.pem');
    const e1 = refusal({ SESHATLAS_DATABASE_URL: REMOTE, SESHATLAS_DATABASE_CA_FILE: missing });
    expect(e1.message).toContain(`SESHATLAS_DATABASE_CA_FILE: cannot read ${missing} (ENOENT)`);
    const notPem = join(dir, 'not.pem');
    await writeFile(notPem, `${MARKER}\n`, { mode: 0o600 });
    const e2 = refusal({ SESHATLAS_DATABASE_URL: REMOTE, SESHATLAS_DATABASE_CA_FILE: notPem });
    expect(e2.message).toContain('holds no PEM certificate');
    expect(leaks(e2)).toEqual([]);
    const e3 = refusal({
      SESHATLAS_DATABASE_URL: REMOTE,
      SESHATLAS_DATABASE_SSL: 'off',
      SESHATLAS_DATABASE_CA_FILE: pem,
    });
    expect(e3.message).toContain('SESHATLAS_DATABASE_CA_FILE: is used only with');
    // `require` does not look at the certificate: a CA file beside it would be ignored, so it is refused (libpq reads it as verify-ca)
    const e4 = refusal({
      SESHATLAS_DATABASE_URL: REMOTE,
      SESHATLAS_DATABASE_SSL: 'require',
      SESHATLAS_DATABASE_CA_FILE: pem,
    });
    expect(e4.message).toContain(
      'SESHATLAS_DATABASE_CA_FILE: is used only with SESHATLAS_DATABASE_SSL=verify-full',
    );
    // loopback defaults to off, so a CA file there needs verify-full said out loud
    expect(
      refusal({ SESHATLAS_DATABASE_URL: 'postgres://localhost/d', SESHATLAS_DATABASE_CA_FILE: pem })
        .message,
    ).toContain('SESHATLAS_DATABASE_CA_FILE');
  });

  it('pools 4 connections unless told 1 to 100', () => {
    const url = { SESHATLAS_DATABASE_URL: REMOTE };
    expect(load(url).database?.poolMax).toBe(4);
    expect(load({ ...url, SESHATLAS_DATABASE_POOL_MAX: '1' }).database?.poolMax).toBe(1);
    expect(load({ ...url, SESHATLAS_DATABASE_POOL_MAX: ' 100 ' }).database?.poolMax).toBe(100);
    for (const v of ['0', '101', '2.5', 'four', '1e1'])
      expect(refusal({ ...url, SESHATLAS_DATABASE_POOL_MAX: v }).message).toContain(
        'SESHATLAS_DATABASE_POOL_MAX',
      );
  });

  it('takes a migration role on the same host, port and database only', () => {
    const d = load({
      SESHATLAS_DATABASE_URL: 'postgres://app@db.example.com/diary',
      SESHATLAS_DATABASE_MIGRATE_URL: `postgres://owner:${ENCODED}@DB.example.com:5432/diary`,
    }).database;
    expect(d?.migrate).toEqual({ user: 'owner', password: MARKER });
    expect(d?.password).toBeUndefined();
    for (const other of [
      `postgres://owner:${ENCODED}@db2.example.com/diary`,
      `postgres://owner:${ENCODED}@db.example.com:5433/diary`,
      `postgres://owner:${ENCODED}@db.example.com/other`,
    ]) {
      const e = refusal({
        SESHATLAS_DATABASE_URL: 'postgres://app@db.example.com/diary',
        SESHATLAS_DATABASE_MIGRATE_URL: other,
      });
      expect(e.message).toContain('SESHATLAS_DATABASE_MIGRATE_URL: must name the same host');
      expect(leaks(e)).toEqual([]);
    }
  });

  it.each([
    ['SESHATLAS_DATABASE_PASSWORD', MARKER],
    ['SESHATLAS_DATABASE_PASSWORD_FILE', '/run/secrets/database_password'],
    ['SESHATLAS_DATABASE_SSL', 'off'],
    ['SESHATLAS_DATABASE_CA_FILE', '/etc/ssl/ca.pem'],
    ['SESHATLAS_DATABASE_MIGRATE_URL', REMOTE],
    ['SESHATLAS_DATABASE_MIGRATE_URL_FILE', '/run/secrets/migrate_url'],
    ['SESHATLAS_DATABASE_POOL_MAX', '4'],
  ])('refuses %s without SESHATLAS_DATABASE_URL', (name, value) => {
    const e = refusal({ [name]: value });
    expect(e.message).toContain(`${name}: needs SESHATLAS_DATABASE_URL`);
    expect(leaks(e)).toEqual([]);
  });

  it.each([
    [`mysql://app:${ENCODED}@db.example.com/d`, 'must start with postgres://'],
    [`https://app:${ENCODED}@db.example.com/d`, 'must start with postgres://'],
    [`postgres://app:${ENCODED}@[bad/d`, 'not a valid URL'],
    [`postgres://app:${MARKER}#x@db.example.com/d`, 'not a valid URL'],
    [`postgres://app:${ENCODED}@db.example.com:99999/d`, 'not a valid URL'],
    [`postgres://app:${ENCODED}@db.example.com/d#x`, 'must not hold a #'],
    [`postgres://app:${ENCODED}@db.example.com/d?sslmode=disable`, 'SESHATLAS_DATABASE_SSL'],
    [`postgres://app:${ENCODED}@db.example.com/d?ssl=true`, 'SESHATLAS_DATABASE_SSL'],
    [`postgres://app:${ENCODED}@db.example.com/d?sslrootcert=/ca.pem`, 'SESHATLAS_DATABASE_SSL'],
    [`postgres://app:${ENCODED}@db.example.com/d?application_name=x`, 'only query parameter'],
    [`postgres://app:${ENCODED}@db.example.com/d?password=${ENCODED}`, 'only query parameter'],
    [`postgres://app:${ENCODED}@db.example.com/d?host=other`, 'unix socket directory'],
    [`postgres://app:${ENCODED}@/d`, 'needs a host'],
    ['postgres:///d', 'needs a host'],
    [`postgres://app:${ENCODED}@db.example.com:0/d`, 'port must be 1 to 65535'],
    [`postgres://app:${ENCODED}@db.example.com`, 'needs a database name'],
    [`postgres://app:${ENCODED}@db.example.com/`, 'needs a database name'],
    [`postgres://app:${ENCODED}@db.example.com/a/b`, 'needs a database name'],
    // a password that starts with digits and holds an unencoded "/": read as port 2024 and the database name "M4RK@host"
    ['postgres://app:2024/M4RKER@db.example.com', 'the database name holds an @'],
    ['postgres://app:M4RKER%zz@db.example.com/d', 'not valid percent-encoding'],
  ])('refuses %s, naming the variable and not the value', (url, why) => {
    const e = refusal({ SESHATLAS_DATABASE_URL: url });
    expect(e.message).toContain('SESHATLAS_DATABASE_URL: ');
    expect(e.message).toContain(why);
    expect(leaks(e)).toEqual([]);
    // the same rules apply to the migration URL
    const m = refusal({
      SESHATLAS_DATABASE_URL: 'postgres://db.example.com/d',
      SESHATLAS_DATABASE_MIGRATE_URL: url,
    });
    expect(m.message).toContain('SESHATLAS_DATABASE_MIGRATE_URL: ');
    expect(leaks(m)).toEqual([]);
  });

  it('still accepts a percent-encoded @ in the user, the password and the database name', () => {
    const c = load({
      SESHATLAS_DATABASE_URL: 'postgres://a%40b:p%40ss@db.example.com:6543/my%40diary',
    });
    expect(c.database).toMatchObject({ user: 'a@b', password: 'p@ss', database: 'my@diary' });
  });

  it('refuses a password given both in the URL and on its own', () => {
    const e = refusal({ SESHATLAS_DATABASE_URL: REMOTE, SESHATLAS_DATABASE_PASSWORD: MARKER });
    expect(e.message).toContain('SESHATLAS_DATABASE_PASSWORD: the URL holds a password too');
    expect(leaks(e)).toEqual([]);
  });

  it('refuses an unreadable URL file by its path, not its contents', () => {
    const e = refusal({ SESHATLAS_DATABASE_URL_FILE: join(dir, 'missing_url') });
    expect(e.message).toContain('SESHATLAS_DATABASE_URL_FILE: cannot read');
  });

  it('keeps the passwords out of the log when the whole config is logged', () => {
    const config = load({
      SESHATLAS_DATABASE_URL: REMOTE,
      SESHATLAS_DATABASE_MIGRATE_URL: `postgres://owner:${ENCODED}@db.example.com:6543/diary`,
    });
    const lines: string[] = [];
    const log = createLogger('info', { write: (m: string) => void lines.push(m) });
    log.info(config, 'flat');
    log.info({ config }, 'nested');
    log.info({ conn: { ...config.database } }, 'a connection config');
    expect(lines).toHaveLength(3);
    expect(lines.join('')).toContain('db.example.com');
    expect(lines.join('')).not.toContain('M4RKER');
  });

  it('summarises PostgreSQL for a status screen without the user or password', () => {
    const summary = storageSummary(load({ SESHATLAS_DATABASE_URL: REMOTE }));
    expect(summary).toEqual({
      backend: 'postgres',
      host: 'db.example.com',
      port: 6543,
      database: 'diary',
      tls: 'verify-full',
      poolMax: 4,
    });
    expect(JSON.stringify(summary)).not.toMatch(/M4RKER|app/);
  });
});

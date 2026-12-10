// TLS that fails closed (ADR-0153), without a server: how `SESHATLAS_DATABASE_SSL` becomes the options of `pg`, and how a refused
// handshake is worded and classified (a refused start, exit 78, naming the setting). The same refusals against a real PostgreSQL
// with TLS are in tls-roles.test.ts. Every case also checks what the person must never see: the password, the user, the
// connection string and the driver's own text.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { describe, expect, it, vi } from 'vitest';
import type { DatabaseConfig } from '../config.js';
import { createLogger } from '../log.js';
import { clientConfig, lockClientConfig, waitForPg } from './boot-pg.js';
import { StorageGuardError, StorageUnavailableError } from './storage-guards.js';

const PASSWORD = 'PW-MARKER-never-printed';
const USER = 'user-marker-app';
const URL_TEXT = `postgres://${USER}:${PASSWORD}@db.example:5432/seshatlas`;
const where = 'PostgreSQL at db.example:5432';
const quiet = createLogger('silent');

const login = (over: Partial<DatabaseConfig> = {}): DatabaseConfig => ({
  host: 'db.example',
  port: 5432,
  database: 'seshatlas',
  user: USER,
  password: PASSWORD,
  ssl: 'verify-full',
  caFile: null,
  poolMax: 4,
  migrate: { user: 'owner-marker', password: `${PASSWORD}-owner` },
  ...over,
});

/** What `pg` or Node raises: a plain Error with a code (a TLS or socket failure), or a DatabaseError with a SQLSTATE. */
const raised = (code: string | undefined, message: string): Error => {
  const e =
    code && /^[0-9A-Z]{5}$/.test(code)
      ? new pg.DatabaseError(message, 0, 'error')
      : new Error(message);
  return code ? Object.assign(e, { code }) : e;
};

const refused = (e: Error): Promise<unknown> =>
  waitForPg(() => Promise.reject(e), where, quiet, { windowMs: 1000, stepMs: 5 }).catch(
    (caught: unknown) => caught,
  );

describe('SESHATLAS_DATABASE_SSL becomes the options of pg', () => {
  it('off is plain, require is TLS without a certificate check, verify-full checks it', () => {
    expect(clientConfig(login({ ssl: 'off' })).ssl).toBe(false);
    expect(clientConfig(login({ ssl: 'require' })).ssl).toEqual({ rejectUnauthorized: false });
    expect(clientConfig(login({ ssl: 'verify-full' })).ssl).toEqual({ rejectUnauthorized: true });
  });

  it('gives verify-full the CA bundle it was told', () => {
    const dir = mkdtempSync(join(tmpdir(), 'seshatlas-tls-'));
    try {
      // the bundle is only read here, never parsed: a fixed string stands for it
      const file = join(dir, 'ca.pem');
      const ca = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n';
      writeFileSync(file, ca, { mode: 0o600 });
      expect(clientConfig(login({ caFile: file })).ssl).toEqual({ rejectUnauthorized: true, ca });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('is the same for the pool, the lock connection and the migration login', () => {
    for (const ssl of ['off', 'require', 'verify-full'] as const) {
      const d = login({ ssl });
      expect(lockClientConfig(d).ssl).toEqual(clientConfig(d).ssl);
      expect(clientConfig(d, 'migrate', 'seshatlas-migrate').ssl).toEqual(clientConfig(d).ssl);
      // the migration login is a different user and password, never a different transport
      expect(clientConfig(d, 'migrate').user).toBe('owner-marker');
    }
  });

  // pg reads PGSSLMODE and friends only when it is given no `ssl` option at all: it is always given one here
  it('cannot be weakened from the environment', () => {
    vi.stubEnv('PGSSLMODE', 'disable');
    vi.stubEnv('PGSSLROOTCERT', '/nonexistent');
    vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
    // what pg resolved from the options and the environment (`connectionParameters` is on the client, not in its types)
    const resolved = (ssl: 'off' | 'require' | 'verify-full') =>
      (
        new pg.Client(clientConfig(login({ ssl }))) as unknown as {
          connectionParameters: { ssl: unknown };
        }
      ).connectionParameters.ssl;
    try {
      for (const ssl of ['require', 'verify-full'] as const)
        expect(resolved(ssl)).toEqual({ rejectUnauthorized: ssl === 'verify-full' });
      expect(resolved('off')).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('a refused TLS handshake is a refused start (exit 78) that names the setting', () => {
  it.each([
    ['DEPTH_ZERO_SELF_SIGNED_CERT', 'self signed certificate'],
    ['SELF_SIGNED_CERT_IN_CHAIN', 'self-signed certificate in certificate chain'],
    ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'unable to verify the first certificate'],
    ['UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'unable to get local issuer certificate'],
    ['CERT_HAS_EXPIRED', 'certificate has expired'],
    ['ERR_TLS_CERT_ALTNAME_INVALID', `Hostname/IP does not match certificate's altnames`],
    ['ERR_SSL_WRONG_VERSION_NUMBER', 'wrong version number'],
    // what Node says of a chain OpenSSL refuses without a name of its own: a signature or key that is too weak
    ['UNSPECIFIED', 'CA signature digest algorithm too weak'],
    [undefined, 'The server does not support SSL connections'],
    [undefined, 'There was an error establishing an SSL connection'],
  ])('%s (%s)', async (code, text) => {
    // pg's own words for a server with no TLS are matched whole, so they are given as they are; any other text carries the secrets
    const message = code ? `${text} ${PASSWORD} ${URL_TEXT}` : text;
    const attempt = vi.fn(() => Promise.reject(raised(code, message)));
    const error = await waitForPg(attempt, where, quiet, { windowMs: 1000, stepMs: 5 }).catch(
      (e: unknown) => e,
    );
    expect(attempt).toHaveBeenCalledTimes(1); // waiting cannot mend it
    expect(error).toBeInstanceOf(StorageGuardError); // main.ts exits 78 for it
    const said = (error as Error).message;
    expect(said).toContain('SESHATLAS_DATABASE_SSL');
    expect(said).toContain('SESHATLAS_DATABASE_CA_FILE');
    expect(said).toContain(where);
    if (code) expect(said).toContain(`(${code})`);
    // the driver's text can quote a name or a value: only the code and the fixed hint are printed
    for (const secret of [PASSWORD, USER, URL_TEXT, ...(code ? [text] : [])])
      expect(said).not.toContain(secret);
  });

  it('is not TLS, so not this refusal: a login, a missing database, an outage', async () => {
    const wrongLogin = await refused(raised('28P01', `password for ${USER} failed ${PASSWORD}`));
    expect(wrongLogin).toBeInstanceOf(StorageUnavailableError);
    expect((wrongLogin as Error).message).toContain('check the user and the password');
    expect((wrongLogin as Error).message).not.toContain('SESHATLAS_DATABASE_SSL');
    const noDatabase = await refused(raised('3D000', `database "${PASSWORD}" does not exist`));
    expect(noDatabase).toBeInstanceOf(StorageUnavailableError);
    expect((noDatabase as Error).message).not.toContain(PASSWORD);
    // an Error that merely has "SSL" or "CERT" in its text is not a TLS refusal: only a code or pg's own words are
    const bug = raised(undefined, 'TypeError about SSL and a CERT in a variable name');
    await expect(refused(bug)).resolves.toBe(bug);
  });

  // `off` against a server that takes TLS only, which is what pg_hba.conf's `hostssl` lines do: the server says 28000
  it('words a server that accepts no plain connection from here (28000), naming the setting and pg_hba.conf', async () => {
    const e = await refused(
      raised(
        '28000',
        `no pg_hba.conf entry for host "10.0.0.5", user "${USER}", database "x", no encryption`,
      ),
    );
    expect(e).toBeInstanceOf(StorageUnavailableError); // storage that cannot be used: exit 1
    const message = (e as Error).message;
    expect(message).toContain('(28000)');
    expect(message).toContain('SESHATLAS_DATABASE_SSL');
    expect(message).toContain('pg_hba.conf');
    expect(message).not.toContain('10.0.0.5');
    expect(message).not.toContain(USER);
  });
});

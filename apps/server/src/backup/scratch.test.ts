// The login of a PostgreSQL `--restore-to` scratch (review R4 S3, ADR-0153 decision 2): the URL is read the way every other
// connection reads its settings, so a host that is not this machine is reached with TLS unless SESHATLAS_DATABASE_SSL says
// otherwise. No database is needed: the login is what is under test; the connection itself is in verify.test.ts.
import { describe, expect, it } from 'vitest';
import type { DatabaseConfig } from '../config.js';
import { clientConfig } from '../db/boot-pg.js';
import { parseScratch } from './scratch.js';

const REMOTE = 'postgres://scratch@db.example.test:5432/probe';

const login = async (url: string, env: Record<string, string> = {}): Promise<DatabaseConfig> => {
  const target = await parseScratch(url, env);
  if (target.kind !== 'pg') throw new Error('not a PostgreSQL scratch');
  return target.config;
};

describe('the login of a PostgreSQL scratch', () => {
  it('a host that is not this machine is verified when nothing is set, and the setting is honoured', async () => {
    const plain = await login(REMOTE);
    expect(plain.ssl).toBe('verify-full');
    expect(clientConfig(plain).ssl).toMatchObject({ rejectUnauthorized: true });

    const require = await login(REMOTE, { SESHATLAS_DATABASE_SSL: 'require' });
    expect(clientConfig(require).ssl).toMatchObject({ rejectUnauthorized: false });
    const off = await login(REMOTE, { SESHATLAS_DATABASE_SSL: 'off' });
    expect(clientConfig(off).ssl).toBe(false);
  });

  it('this machine needs no TLS by default: the loopback addresses', async () => {
    for (const url of [
      'postgres://scratch@127.0.0.1:5432/probe',
      'postgres://scratch@localhost:5432/probe',
    ])
      expect(clientConfig(await login(url)).ssl, url).toBe(false);
  });

  it("the CA file is the same setting; the password is the URL's or PGPASSWORD's, never the live deployment's", async () => {
    await expect(
      parseScratch(REMOTE, { SESHATLAS_DATABASE_CA_FILE: '/nonexistent/ca.pem' }),
    ).rejects.toThrow(/SESHATLAS_DATABASE_CA_FILE/);
    // the live deployment's password is in the environment (as in a deployment's shell): a scratch URL with its own still parses...
    const live = {
      SESHATLAS_DATABASE_PASSWORD: 'the-live-password',
      SESHATLAS_DATABASE_PASSWORD_FILE: '/nonexistent',
    };
    const own = await login('postgres://scratch:its-own@db.example.test:5432/probe', live);
    expect(clientConfig(own).password).toBe('its-own');
    // ...and one with none is not given the live one (pg then reads PGPASSWORD itself)
    expect(clientConfig(await login(REMOTE, live)).password).toBeUndefined();
  });

  it('TLS is not set in the URL: sslmode is refused, naming the setting and not echoing the URL', async () => {
    const err = await parseScratch(
      'postgres://scratch:hunter2-xyz@db.example.test/probe?sslmode=disable',
      {},
    ).then(
      () => new Error('it was accepted'),
      (e: unknown) => e as Error,
    );
    expect(err.message).toMatch(/--restore-to: .*SESHATLAS_DATABASE_SSL/);
    expect(err.message).not.toContain('hunter2-xyz');
  });

  it("the live deployment's own settings do not leak in: its URL is replaced, its migration login ignored", async () => {
    const d = await login(REMOTE, {
      SESHATLAS_DATABASE_URL: 'postgres://live@live.example.test:5432/diary',
      SESHATLAS_DATABASE_MIGRATE_URL: 'postgres://owner@live.example.test:5432/diary',
      SESHATLAS_DATABASE_MIGRATE_URL_FILE: '/nonexistent',
    });
    expect(d).toMatchObject({ host: 'db.example.test', database: 'probe', migrate: null });
  });
});

// The logger (plan S11, ADR-0148): the server's own secrets are redacted wherever a config or context is logged, and
// the `err` serializer lets nothing a driver error carries (statement, bound values, DETAIL, WHERE, cause) reach a line.
import { DrizzleQueryError } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';
import { DbError } from './db/exec.js';
import { createLogger, errSerializer } from './log.js';

const MARK = 'M4RK-7f3a-never-in-a-log';

/** What `pg` throws for a server error: this class name, and the server's own fields on the instance (db/error-log.test.ts has the real one). */
class DatabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'error';
  }
}

function capture() {
  const lines: string[] = [];
  const log = createLogger('info', { write: (m: string) => void lines.push(m) });
  return { log, lines, text: () => lines.join('') };
}

describe('redaction of the server secrets', () => {
  const secrets = {
    SESHATLAS_SESSION_SECRET: `session-${MARK}-0123456789abcdef`,
    SESHATLAS_SETUP_TOKEN: `setup-${MARK}`,
    SESHATLAS_DEV_PASSPHRASE: `dev-${MARK}`,
    SESHATLAS_FIELD_KEY: Buffer.alloc(32, 7).toString('base64'),
  };
  const config = loadConfig({
    SESHATLAS_ENV: 'development',
    SESHATLAS_DATA_DIR: '/tmp/seshatlas-log-test',
    SESHATLAS_DATABASE_URL: `postgres://app:db-${MARK}@db.example.com:6543/diary`,
    SESHATLAS_DATABASE_MIGRATE_URL: `postgres://owner:migrate-${MARK}@db.example.com:6543/diary`,
    ...secrets,
  });
  /** What `createContext` holds besides the config: the HMAC key of the CSRF and feed tokens, and the one-time setup code. */
  const context = {
    config,
    secret: Buffer.from(`hmac-${MARK}-0123456789abcdef`),
    setupCode: `abcd-${MARK}`,
    log: 'x',
  };

  it('knows the secrets it is about to hide', () => {
    expect(config.sessionSecret?.toString()).toBe(secrets.SESHATLAS_SESSION_SECRET);
    expect(config.setupToken).toBe(secrets.SESHATLAS_SETUP_TOKEN);
    expect(config.devPassphrase).toBe(secrets.SESHATLAS_DEV_PASSPHRASE);
    expect(config.fieldKey).toHaveLength(32);
  });

  it('shows none of them when the config is logged whole, as a field or inside a context', () => {
    const { log, lines, text } = capture();
    log.info(config, 'flat');
    log.info({ config }, 'nested');
    log.info({ app: { config, log: 'x' } }, 'in a context');
    expect(lines).toHaveLength(3);
    expect(text()).not.toContain(MARK);
    expect(text()).not.toContain(secrets.SESHATLAS_FIELD_KEY);
    expect(text()).not.toMatch(/"type":"Buffer"/);
    expect(text()).toContain('db.example.com'); // the rest of the config still shows
    const flat = JSON.parse(lines[0] as string);
    for (const name of ['sessionSecret', 'setupToken', 'devPassphrase', 'fieldKey'])
      expect(flat[name]).toBe('[redacted]');
    expect(JSON.parse(lines[1] as string).config.sessionSecret).toBe('[redacted]');
    expect(JSON.parse(lines[2] as string).app.config.fieldKey).toBe('[redacted]');
  });

  it('knows the passwords of both PostgreSQL logins it is about to hide', () => {
    expect(config.database?.password).toBe(`db-${MARK}`);
    expect(config.database?.migrate?.password).toBe(`migrate-${MARK}`);
  });

  // The migration login sits one level below the runtime login (`database.migrate.password`), so a config two levels
  // down puts it behind five wildcards: each placement below is one a careless `log.info` can make.
  it.each([
    ['the config at the top', (c: object) => c],
    ['the config as a field', (c: object) => ({ config: c })],
    ['the config two levels down', (c: object) => ({ app: { config: c } })],
  ])('shows no password of either login, nor any secret, with %s', (_where, place) => {
    const { log, text } = capture();
    log.info(place(config), 'config');
    expect(text()).not.toContain(MARK);
    expect(text()).not.toContain(secrets.SESHATLAS_FIELD_KEY);
    expect(text()).not.toMatch(/"type":"Buffer"/);
    expect(text()).toContain('db.example.com'); // the rest of the config still shows
  });

  it.each([
    ['at the top', (c: object) => c],
    ['one level down', (c: object) => ({ app: c })],
  ])(
    'shows nothing of a whole context logged %s: its HMAC key, setup code and config secrets',
    (_where, place) => {
      const { log, text } = capture();
      log.info(place(context), 'context');
      expect(text()).not.toContain(MARK);
      expect(text()).not.toContain(secrets.SESHATLAS_FIELD_KEY);
      expect(text()).not.toMatch(/"type":"Buffer"/); // the key is a Buffer: written out it would be its bytes
      expect(text()).toContain('db.example.com');
    },
  );
});

describe('the err serializer', () => {
  /** The shapes a leak can take: the statement text, the bound values and the server's own DETAIL, WHERE and cause. */
  const driverErrors = () => {
    const server = Object.assign(new DatabaseError(`value ${MARK} is bad`), {
      severity: 'ERROR',
      code: '23505',
      detail: `Key (username_key)=(${MARK}) already exists.`,
      where: `PL/pgSQL ${MARK}`,
      schema: 'public',
      table: 'users',
      constraint: 'users_username_key',
      routine: 'ExecConstraints',
    });
    const drizzle = new DrizzleQueryError(
      `insert into "users" ("username_key") values ($1)`,
      [MARK],
      server,
    );
    const sqlite = Object.assign(new Error(`UNIQUE constraint failed: users.id ${MARK}`), {
      name: 'SqliteError',
      code: 'SQLITE_CONSTRAINT_UNIQUE',
    });
    return { server, drizzle, sqlite };
  };

  it('reduces an error straight from a driver to its code and the names of what it touched', () => {
    const { server, drizzle, sqlite } = driverErrors();
    const { log, lines, text } = capture();
    log.error({ err: server }, 'pg');
    log.error({ err: drizzle }, 'drizzle');
    log.error({ err: sqlite }, 'sqlite');
    log.error({ error: server }, 'another key');
    expect(lines).toHaveLength(4);
    expect(text()).not.toContain(MARK);
    expect(text()).not.toMatch(/"(?:query|params|detail|where|cause|stack)"/);
    const pgLine = JSON.parse(lines[0] as string).err;
    expect(pgLine).toMatchObject({
      type: 'DatabaseError',
      code: '23505',
      table: 'users',
      constraint: 'users_username_key',
    });
    expect(JSON.parse(lines[2] as string).err).toMatchObject({ code: 'SQLITE_CONSTRAINT_UNIQUE' });
  });

  it('keeps what a DbError says: its kind, code and names, its message and its stack', () => {
    const e = new DbError({
      kind: 'unique',
      code: '23505',
      backend: 'pg',
      message: 'duplicate key value violates unique constraint "users_username_key"',
      table: 'users',
      columns: ['username_key'],
      constraint: 'users_username_key',
    });
    const { log, lines } = capture();
    log.warn({ err: e }, 'db');
    expect(JSON.parse(lines[0] as string).err).toMatchObject({
      type: 'DbError',
      message: e.message,
      kind: 'unique',
      code: '23505',
      backend: 'pg',
      table: 'users',
      columns: ['username_key'],
      constraint: 'users_username_key',
      stack: expect.stringContaining('DbError'),
    });
  });

  it('serializes the cause of an ordinary error through itself, so a driver error inside it stays reduced', () => {
    const { drizzle } = driverErrors();
    const wrapped = new Error('the import failed', { cause: drizzle });
    const out = errSerializer(wrapped) as { message: string; cause: Record<string, unknown> };
    expect(out.message).toBe('the import failed');
    expect(out.cause).toMatchObject({
      type: 'DrizzleQueryError',
      message: 'database driver error 23505',
      code: '23505',
      table: 'users',
      constraint: 'users_username_key',
    });
    expect(JSON.stringify(out)).not.toContain(MARK);
  });

  it('logs only the type of a thrown value that is not an error, whatever it holds', () => {
    const { log, lines, text } = capture();
    const carried = {
      detail: `Key (username_key)=(${MARK})`,
      query: `select ${MARK}`,
      code: '23505',
    };
    log.error({ err: carried }, 'an object');
    log.error({ err: `text ${MARK}` }, 'a string');
    log.error({ err: null }, 'null');
    log.error({ err: [MARK] }, 'an array');
    expect(lines).toHaveLength(4);
    expect(text()).not.toContain(MARK);
    expect(lines.map((l) => JSON.parse(l).err)).toEqual([
      { type: 'object' },
      { type: 'string' },
      { type: 'null' },
      { type: 'object' },
    ]);
    expect(errSerializer(undefined)).toEqual({ type: 'undefined' });
    expect(errSerializer(42)).toEqual({ type: 'number' });
  });

  it('keeps the type of a SyntaxError and nothing else: V8 quotes the text that failed to parse', () => {
    const syntax = (() => {
      try {
        JSON.parse(`{"a": ${MARK}}`);
      } catch (e) {
        return e as Error;
      }
      throw new Error('expected a SyntaxError');
    })();
    // the premise: the engine quotes the text (cut short) in the message, and the stack starts with the message
    expect(syntax.message).toContain(MARK.slice(0, 6));
    expect(syntax.stack).toContain(MARK.slice(0, 6));
    const wrapped = new Error('a settings row is damaged', { cause: syntax });
    const { log, lines, text } = capture();
    log.error({ err: syntax }, 'direct');
    log.error({ err: wrapped }, 'as a cause');
    log.error({ error: new SyntaxError(`Invalid regular expression: /${MARK}/`) }, 'another key');
    expect(lines).toHaveLength(3);
    expect(text()).not.toContain(MARK.slice(0, 6));
    expect(JSON.parse(lines[0] as string).err).toEqual({ type: 'SyntaxError' });
    expect(JSON.parse(lines[1] as string).err).toMatchObject({
      message: 'a settings row is damaged',
      cause: { type: 'SyntaxError' },
    });
    expect(JSON.parse(lines[2] as string).error).toEqual({ type: 'SyntaxError' });
  });

  it('keeps an ordinary error with its message and stack', () => {
    const e = Object.assign(new Error('disk full'), { code: 'ENOSPC' });
    expect(errSerializer(e)).toMatchObject({
      type: 'Error',
      message: 'disk full',
      code: 'ENOSPC',
      stack: expect.stringContaining('disk full'),
    });
  });
});

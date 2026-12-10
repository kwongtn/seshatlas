// Nothing a person wrote reaches a log line, an error or a Problem on PostgreSQL (ADR-0154). Here the errors are the ones a real
// server raises: its message, DETAIL, HINT and CONTEXT quote the values of the statement ("Key (secret)=(...) already exists",
// "Failing row contains (...)", `invalid input syntax for type integer: "..."`, a trigger's RAISE of NEW). Each case runs the same
// statement twice: on a bare `pg` client, to prove that the server's own error carries the marker (so a leak would show), and
// through the facade, whose error and the lines a logger writes for it must not. Gated on SESHATLAS_TEST_DATABASE_URL; the
// scratch database is dropped at the end. The HTTP side (a crafted driver error injected under a running app) is leak-http.test.ts.
import { inspect } from 'node:util';
import { DrizzleQueryError, eq, type SQL, sql } from 'drizzle-orm';
import type { Context } from 'hono';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppContext } from '../context.js';
import { toProblem } from '../http/dispatch.js';
import { createLogger } from '../log.js';
import { prefixFromEnv } from '../test/pg-scratch.js';
import { type Db, DbError, isDbError } from './exec.js';
import { migratePg } from './migrate-pg.js';
import { mapPgError, openPgDb } from './pg.js';
import * as t from './schema.pg.js';
import type * as lite from './schema.sqlite.js';

const url = process.env.SESHATLAS_TEST_DATABASE_URL;

/** A name, a question, a passphrase and a token, all at once: the same text in every column of every statement below. */
const MARK = 'LEAK-7c3e91-sentinel';

/** Everything an error can show: every own property (the hidden ones too), its causes, its stack and what `inspect` prints. */
function printed(error: unknown): string {
  const seen = new Set<unknown>();
  const parts: string[] = [];
  const walk = (v: unknown): void => {
    if (v === null || (typeof v !== 'object' && typeof v !== 'function')) {
      parts.push(String(v));
      return;
    }
    if (seen.has(v)) return;
    seen.add(v);
    for (const key of [...Object.getOwnPropertyNames(v), ...Object.getOwnPropertySymbols(v)])
      walk((v as Record<string | symbol, unknown>)[key]);
  };
  walk(error);
  return `${parts.join('\n')}\n${inspect(error, { depth: 10, showHidden: true })}\n${JSON.stringify(error)}\n${String(error)}`;
}

/** The statement as Drizzle binds it: every `$n` becomes a parameter that holds `values[n - 1]`. */
function bind(text: string, values: unknown[]): SQL {
  const parts = text.split(/\$(\d+)/); // text, parameter number, text, ...
  return sql.join(
    parts.map((part, i) => (i % 2 === 0 ? sql.raw(part) : sql`${values[Number(part) - 1]}`)),
    sql``,
  );
}

/** The lines a logger writes (as text), whichever key the error is logged under. */
function logged(error: unknown): string {
  const lines: string[] = [];
  const log = createLogger('debug', { write: (m: string) => void lines.push(m) });
  log.error({ err: error }, 'one');
  log.warn({ error }, 'two');
  log.info({ err: error, method: 'POST' }, 'three');
  return lines.join('');
}

/** `toProblem` of the dispatch boundary, with the two things it asks of the app and the context. */
async function problemOf(
  error: unknown,
): Promise<{ status: number; retryAfter: string | null; text: string; logs: string }> {
  const lines: string[] = [];
  const log = createLogger('debug', { write: (m: string) => void lines.push(m) });
  const app = { log, clock: () => 0 } as unknown as AppContext;
  const c = { req: { method: 'POST', url: 'http://localhost/api/readings' } } as unknown as Context;
  const res = toProblem(app, c, error);
  return {
    status: res.status,
    retryAfter: res.headers.get('retry-after'),
    text: await res.text(),
    logs: lines.join(''),
  };
}

describe.skipIf(!url)('what PostgreSQL says, and what the facade keeps of it', () => {
  const name = `${prefixFromEnv()}${process.pid}_${Date.now().toString(36)}_leak`;
  const scratch = new URL(url ?? 'postgres://x@localhost/postgres');
  scratch.pathname = `/${name}`;
  let admin: pg.Client;
  let bare: pg.Client;
  let holder: pg.Client;
  let db: Db;

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query(`CREATE DATABASE "${name}" TEMPLATE template0`);
    await migratePg({ connectionString: scratch.toString() });
    db = await openPgDb({ connectionString: scratch.toString(), max: 2 });
    bare = new pg.Client({ connectionString: scratch.toString() });
    holder = new pg.Client({ connectionString: scratch.toString() });
    await bare.connect();
    await holder.connect();
    // tables and a trigger of this test's own: constraints of every kind, and a function that quotes the row it refuses
    for (const text of [
      `CREATE TABLE probe (id text PRIMARY KEY, secret text NOT NULL, note text,
         CONSTRAINT probe_secret_key UNIQUE (secret), CONSTRAINT probe_note_check CHECK (note IS NULL OR note <> secret))`,
      `CREATE TABLE probe_child (id text PRIMARY KEY, parent text REFERENCES probe (id))`,
      `CREATE TABLE probe_guarded (id text PRIMARY KEY, secret text)`,
      `CREATE FUNCTION probe_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN
           RAISE EXCEPTION 'refused %', NEW.secret USING DETAIL = 'the row is ' || NEW::text, HINT = 'try ' || NEW.secret;
         END $$`,
      `CREATE TRIGGER probe_guarded_refuse BEFORE INSERT ON probe_guarded FOR EACH ROW EXECUTE FUNCTION probe_refuse()`,
    ])
      await bare.query(text);
  }, 120_000);
  afterAll(async () => {
    await db?.close().catch(() => {});
    await bare?.end().catch(() => {});
    await holder?.end().catch(() => {});
    await admin?.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin?.end();
  });

  /** The server's own error for a statement, on a client that no facade stands in front of. */
  async function serverSays(text: string, values: unknown[]): Promise<pg.DatabaseError> {
    const thrown = await bare.query(text, values).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(thrown, `${text} should fail`).toBeInstanceOf(pg.DatabaseError);
    return thrown as pg.DatabaseError;
  }
  const holds = (e: pg.DatabaseError) => printed(e).includes(MARK);

  interface Case {
    why: string;
    code: string;
    kind: DbError['kind'];
    /** The statement with its parameters; the facade runs it the way the app does, `serverSays` runs it bare. */
    text: string;
    values: unknown[];
    before?: string[];
  }
  const cases: Case[] = [
    {
      why: 'a duplicate key quotes the key in DETAIL',
      code: '23505',
      kind: 'unique',
      text: 'INSERT INTO probe (id, secret) VALUES ($1, $2)',
      values: ['dup', MARK],
      before: [`INSERT INTO probe (id, secret) VALUES ('first', '${MARK}')`],
    },
    {
      why: 'a NOT NULL violation quotes the whole row in DETAIL',
      code: '23502',
      kind: 'not_null',
      text: 'INSERT INTO probe (id, secret) VALUES ($1, NULL)',
      values: [MARK],
    },
    {
      why: 'a CHECK violation quotes the whole row in DETAIL',
      code: '23514',
      kind: 'check',
      text: 'INSERT INTO probe (id, secret, note) VALUES ($1, $1, $1)',
      values: [MARK],
    },
    {
      why: 'a missing parent quotes the key in DETAIL',
      code: '23503',
      kind: 'foreign_key',
      text: 'INSERT INTO probe_child (id, parent) VALUES ($1, $1)',
      values: [MARK],
    },
    {
      why: 'a bad cast quotes the text in the message itself',
      code: '22P02',
      kind: 'other',
      text: 'SELECT ($1::text)::integer',
      values: [MARK],
    },
    {
      why: 'a trigger that raises quotes the row in message, DETAIL, HINT and CONTEXT',
      code: 'P0001',
      kind: 'other',
      text: 'INSERT INTO probe_guarded (id, secret) VALUES ($1, $1)',
      values: [MARK],
    },
  ];

  it.each(cases)('$code: $why', async (c) => {
    for (const before of c.before ?? []) await bare.query(before);
    // premise: the server's own error does carry the marker, so a test of what the facade keeps can tell
    const direct = await serverSays(c.text, c.values);
    expect(direct.code).toBe(c.code);
    expect(holds(direct), `the server's ${c.code} should quote the marker`).toBe(true);

    // the facade: the same statement, bound the way the app binds it
    const thrown = await db.rawRows(bind(c.text, c.values)).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(thrown).toBeInstanceOf(DbError);
    expect(thrown).toMatchObject({ kind: c.kind, code: c.code, backend: 'pg' });
    expect(printed(thrown)).not.toContain(MARK);
    expect(logged(thrown)).not.toContain(MARK);

    // the serializers alone: the server's error, and Drizzle's wrapper of it that holds the statement and its parameters
    expect(logged(direct)).not.toContain(MARK);
    expect(logged(new DrizzleQueryError(c.text, c.values, direct))).not.toContain(MARK);
    expect(printed(mapPgError(new DrizzleQueryError(c.text, c.values, direct)))).not.toContain(
      MARK,
    );

    // the dispatch boundary: a constraint that no handler caught is INTERNAL with nothing of the error in it
    const answer = await problemOf(thrown);
    expect(answer.status).toBe(500);
    expect(JSON.parse(answer.text)).toMatchObject({ code: 'INTERNAL' });
    expect(answer.text + answer.logs).not.toContain(MARK);
    expect(answer.logs).toContain('unhandled');
  });

  it('55P03: a row that another session holds answers 503, busy, retry in 1 s, and nothing of the statement is in it', async () => {
    const id = `${MARK}-row`;
    await bare.query('INSERT INTO probe (id, secret) VALUES ($1, $1)', [id]);
    await holder.query('BEGIN');
    await holder.query('SELECT 1 FROM probe WHERE id = $1 FOR UPDATE', [id]);
    try {
      const thrown = await db
        .rawRows(sql`SELECT 1 FROM probe WHERE id = ${id} FOR UPDATE NOWAIT`)
        .then(
          () => undefined,
          (e: unknown) => e,
        );
      expect(thrown).toMatchObject({ kind: 'busy', code: '55P03' });
      expect(printed(thrown)).not.toContain(MARK);
      const answer = await problemOf(thrown);
      expect(answer.status).toBe(503);
      expect(answer.retryAfter).toBe('1');
      expect(JSON.parse(answer.text)).toMatchObject({
        code: 'SERVICE_UNAVAILABLE',
        errors: [{ code: 'STORAGE_UNAVAILABLE' }],
      });
      expect(answer.text + answer.logs + logged(thrown)).not.toContain(MARK);
    } finally {
      await holder.query('ROLLBACK');
    }
  });

  it('a stored JSON text that will not parse is a SyntaxError that quotes none of it', async () => {
    const text = `${MARK} is not json`;
    const start = MARK.slice(0, 8); // V8 quotes the first ten characters of the text
    expect(() => JSON.parse(text)).toThrow(start); // premise
    await bare.query(
      `INSERT INTO users (id, created_at, updated_at, username_key) VALUES ('u-json', 'a', 'b', 'u-json')`,
    );
    await bare.query('INSERT INTO settings (user_id, data, updated_at) VALUES ($1, $2, $3)', [
      'u-json',
      text,
      'now',
    ]);
    const tables = t as unknown as typeof lite;
    const thrown = await db
      .row(db.select().from(tables.settings).where(eq(tables.settings.user_id, 'u-json')))
      .then(
        () => undefined,
        (e: unknown) => e,
      );
    expect(thrown).toBeInstanceOf(SyntaxError);
    expect(isDbError(thrown)).toBe(false);
    expect(printed(thrown)).not.toContain(start);
    expect(logged(thrown)).not.toContain(start);
    const answer = await problemOf(thrown);
    expect(answer.status).toBe(500);
    expect(answer.text + answer.logs).not.toContain(start);
  });
});

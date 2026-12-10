// pino logger. Never log bodies, cookies, tokens or passphrases (docs/IMPLEMENTATION.md §6); request
// lines carry method, path (no query: the ICS token travels there), status and duration only.
import { pino } from 'pino';

export type Logger = pino.Logger;

/**
 * The server's own secrets: the fields of `Config`, and the two the context holds beside it (`secret`, the HMAC key of the CSRF
 * and feed tokens, a Buffer; `setupCode`, the one-time setup code). A logged config or context shows none of them, at the top
 * or up to two levels down. They must be named paths, not left to the wildcards: the redactor copies what a wildcard crosses
 * (`Object.create(prototype)`), and a Buffer or a URL copied that way makes it throw.
 */
const CONFIG_SECRETS = [
  'sessionSecret',
  'setupToken',
  'devPassphrase',
  'fieldKey',
  'secret',
  'setupCode',
];

export const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.passphrase',
  '*.token',
  '*.csrf_token',
  '*.cookie',
  '*.contact',
  // MU (ADR-0116, T17): invitation and reset tokens, and the names of people; a log line carries the account id only
  '*.invite',
  '*.reset_token',
  '*.username',
  '*.display_name',
  '*.current',
  '*.body',
  'body',
  // M11: the PostgreSQL passwords (`Config.database`, its `migrate` role, a pg connection config), logged whole or as a
  // field; a wildcard matches one level only, hence four: `app.config.database.migrate.password` is a config two levels down
  'password',
  '*.password',
  '*.*.password',
  '*.*.*.password',
  '*.*.*.*.password',
  ...CONFIG_SECRETS.flatMap((name) => [name, `*.${name}`, `*.*.${name}`]),
];

/** A SQLSTATE, a driver code, a table, column or constraint name: never a value a person wrote. */
const IDENTIFIER = /^[\w$.-]{1,80}$/;
const identifier = (v: unknown): string | undefined =>
  typeof v === 'string' && IDENTIFIER.test(v) ? v : undefined;

/** Properties only a database driver puts on an error: the statement, its bound values, the server's DETAIL and WHERE. */
const DRIVER_ONLY = ['query', 'params', 'detail', 'where', 'internalQuery', 'severity', 'routine'];
const DRIVER_NAMES = /^(DrizzleQueryError|DrizzleError|SqliteError|DatabaseError)$/;

type Err = Error & Record<string, unknown>;
const compact = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
/** The first identifier-shaped `key` on the error or down its `cause` chain (Drizzle wraps the driver's error). */
const named = (e: unknown, key: string, hops = 0): string | undefined =>
  e instanceof Error && hops < 4
    ? (identifier((e as Err)[key]) ?? named(e.cause, key, hops + 1))
    : undefined;

/**
 * The `err` serializer (plan S11, ADR-0148). A `DbError` is safe by construction (its message names identifiers, never a
 * value) and keeps its message and stack. An error from a driver (Drizzle, `pg`, better-sqlite3) is reduced to its code and
 * the names of the table, column and constraint, wherever they sit in its `cause` chain: its message, stack and `cause`
 * hold the statement and the bound values, so none of them is written. A SyntaxError keeps its type only: V8 quotes the
 * text that failed to parse (a stored settings row, a regular expression) in its message and stack. A thrown value that is
 * not an Error logs its type only: it can be anything, such as a driver's error object carried as a plain value. Any other
 * error keeps message and stack, and its `cause` goes through this same function.
 */
export const errSerializer = (err: unknown): unknown => serialize(err, 0);

function serialize(err: unknown, depth: number): unknown {
  if (!(err instanceof Error)) return { type: err === null ? 'null' : typeof err };
  if (err instanceof SyntaxError) return { type: 'SyntaxError' };
  const e = err as Err;
  if (e.name === 'DbError')
    return compact({
      type: e.name,
      message: e.message,
      stack: e.stack,
      kind: identifier(e.kind),
      backend: identifier(e.backend),
      code: identifier(e.code),
      table: identifier(e.table),
      constraint: identifier(e.constraint),
      columns: Array.isArray(e.columns) ? e.columns.map(identifier).filter(Boolean) : undefined,
    });
  const kind = e.constructor?.name ?? e.name; // `pg` names its errors 'error'; the class says more
  if (DRIVER_NAMES.test(kind) || DRIVER_NAMES.test(e.name) || DRIVER_ONLY.some((k) => k in e)) {
    const code = named(e, 'code');
    return compact({
      type: kind,
      message: `database driver error${code ? ` ${code}` : ''}`,
      code,
      table: named(e, 'table'),
      column: named(e, 'column'),
      constraint: named(e, 'constraint'),
    });
  }
  return compact({
    type: e.name,
    message: e.message,
    stack: e.stack,
    code: identifier(e.code),
    cause: e.cause !== undefined && depth < 3 ? serialize(e.cause, depth + 1) : undefined,
  });
}

export function createLogger(level: string, destination?: pino.DestinationStream): Logger {
  return pino(
    {
      level,
      base: null,
      redact: { paths: REDACT_PATHS, censor: '[redacted]' },
      serializers: { err: errSerializer, error: errSerializer },
    },
    destination,
  );
}

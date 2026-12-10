// Environment configuration (SPEC §14.8). Parsed once at boot; production fails closed when a
// secret is missing or a value is malformed. Secrets may come from `<NAME>_FILE` (mounted files).
// Every variable is documented in the Environment table of apps/server/README.md (deployment notes: docs/DEPLOY.md).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  COMPUTE_ENV,
  type ComputeOperator,
  DEFAULT_COMPUTE_OPERATOR,
  DEFAULT_LOCALE_CHAIN,
  isValidTimeZone,
  Locale,
  parseProviderList,
  UiLocale,
} from '@seshatlas/core';
import { z } from 'zod';
import { parseFieldKey } from './auth/field-crypto.js';
import { parseRecipients } from './backup/age.js';
import { type McpConfig, parseMcpConfig } from './oauth/config.js';

export type Env = 'production' | 'development' | 'test';

export interface Config {
  env: Env;
  dataDir: string;
  host: string;
  port: number;
  /** External origin (`https://journal.example`); drives Secure cookies, CSRF origin and HSTS. */
  publicUrl: URL | null;
  /** Extra origins accepted by the CSRF check (dev servers that proxy `/api`). */
  allowedOrigins: string[];
  /** Trust `X-Forwarded-For` / `X-Forwarded-Proto` from a reverse proxy (Caddy). */
  trustProxy: boolean;
  /** HMAC key for CSRF tokens; null = generate and persist one under the data dir (non-production). */
  sessionSecret: Buffer | null;
  defaultTz: string;
  localeChain: string[];
  uiLocale: UiLocale;
  logLevel: string;
  /** Built web app (adapter-static output); null = API only. */
  webDir: string | null;
  /** Local development only: create the user with this passphrase at boot when none exists. */
  devPassphrase: string | null;
  /** Operator-chosen first-run setup code (ADR-0014); null = generate one at boot. */
  setupToken: string | null;
  /** `SESHATLAS_MAX_USERS` (1 to 100, default 10): how many accounts the instance may hold. Invitations enforce it (MU.2). */
  maxUsers: number;
  /** Context providers computed at save time (`SESHATLAS_PROVIDERS`, default `lunar,moon`). */
  providers: string[];
  /** MCP server and OAuth authorization server (M4). */
  mcp: McpConfig;
  /** Public `age` keys backups are encrypted to (`SESHATLAS_BACKUP_AGE_RECIPIENT[_FILE]`); empty = plain. */
  backupAgeRecipients: string[];
  /** Where the source of this running version is offered (`SESHATLAS_SOURCE_URL`, https; AGPL section 13); null = unset. */
  sourceUrl: string | null;
  /** Server-side compute for the Reverse engineer (`SESHATLAS_COMPUTE_SERVER_*`, MRE contract section 8). */
  compute: ComputeOperator;
  /**
   * The 32-byte key that encrypts a client's contact (`SESHATLAS_FIELD_KEY[_FILE]`, base64; M9, ADR-0115); null = not set.
   * Without it a contact cannot be written (409 FIELD_KEY_REQUIRED) and a stored one shows as locked. Never logged.
   */
  fieldKey: Buffer | null;
  /** PostgreSQL instead of the SQLite file (`SESHATLAS_DATABASE_*`, M11); null = SQLite in the data dir, as before. */
  database: DatabaseConfig | null;
}

/** One PostgreSQL login, in the form `pg` takes it. `host` is a host name, an IP address or a unix socket directory (`/...`). */
export interface DatabaseLogin {
  host: string;
  port: number;
  database: string;
  user: string | undefined;
  password: string | undefined;
}

/** The passwords never reach an error message, and the logger redacts them (`*.password` in log.ts). */
export interface DatabaseConfig extends DatabaseLogin {
  /**
   * `verify-full`: TLS, certificate chain and host name checked (the default for any host that is not this machine);
   * `require`: TLS, but the server is not authenticated (protects against eavesdropping, not against an impersonator);
   * `off`: plain TCP (the default only for loopback and unix sockets). A TLS mode never falls back to plain: a server that
   * offers no TLS is refused.
   */
  ssl: 'off' | 'require' | 'verify-full';
  /** PEM bundle verify-full trusts (`SESHATLAS_DATABASE_CA_FILE`); null = the system's roots. Never with `require` or `off`. */
  caFile: string | null;
  poolMax: number;
  /** A separate migration role (`SESHATLAS_DATABASE_MIGRATE_URL`) on the same host, port and database; null = the login above migrates. */
  migrate: { user: string | undefined; password: string | undefined } | null;
}

/** What a status screen and the boot log may show about storage: no user, no password. */
export type StorageSummary =
  | { backend: 'sqlite' }
  | {
      backend: 'postgres';
      host: string;
      port: number;
      database: string;
      tls: DatabaseConfig['ssl'];
      poolMax: number;
    };

export function storageSummary({ database: d }: Pick<Config, 'database'>): StorageSummary {
  if (!d) return { backend: 'sqlite' };
  return {
    backend: 'postgres',
    host: d.host,
    port: d.port,
    database: d.database,
    tls: d.ssl,
    poolMax: d.poolMax,
  };
}

export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

type Source = Readonly<Record<string, string | undefined>>;

function secret(env: Source, name: string): string | undefined {
  const file = env[`${name}_FILE`];
  if (file) {
    try {
      return readFileSync(file, 'utf8').trim();
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? 'unreadable';
      // In the Docker image the server runs as uid 1000 (`node`): a 0600 file owned by another user fails here.
      const hint =
        code === 'EACCES' ? ' The server runs as uid 1000 in the image: chown 1000 the file.' : '';
      throw new ConfigError(
        `Invalid configuration:\n  ${name}_FILE: cannot read ${file} (${code}).${hint}`,
      );
    }
  }
  const value = env[name];
  return value === undefined || value === '' ? undefined : value;
}

const Port = z.coerce.number().int().min(0).max(65_535);
// Parsed, not pattern-matched: `https:/user:pw@host` and `https:\\user:pw@host` are credentials to a browser (M6.1 review N5).
// The stored value is the canonical form, so quotes and spaces arrive percent-encoded where the About page links it.
const SourceUrl = z
  .url({ protocol: /^https$/, error: 'must be an https URL' })
  .max(2048, 'is too long (at most 2048 characters)')
  .refine((s) => {
    try {
      const u = new URL(s);
      return u.username === '' && u.password === '';
    } catch {
      return true; // not a URL: the `url()` check above reports it
    }
  }, 'must not contain a user or password')
  .transform((s) => new URL(s).href);
const Flag = z
  .string()
  .transform((v) => v.trim().toLowerCase())
  .pipe(z.enum(['true', 'false', '1', '0']))
  .transform((v) => v === 'true' || v === '1');
const level = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
/** A whole number written in digits only (`1e1`, `0x10` and `2.5` are refused, not rounded). */
const count = (min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,6}$/, 'must be a whole number')
    .transform(Number)
    .pipe(z.number().min(min, `must be at least ${min}`).max(max, `must be at most ${max}`));
const Level = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);

/** Each needs `SESHATLAS_DATABASE_URL`: alone it would be ignored while the app quietly stays on SQLite. */
const DATABASE_SETTINGS = [
  'SESHATLAS_DATABASE_PASSWORD',
  'SESHATLAS_DATABASE_PASSWORD_FILE',
  'SESHATLAS_DATABASE_SSL',
  'SESHATLAS_DATABASE_CA_FILE',
  'SESHATLAS_DATABASE_MIGRATE_URL',
  'SESHATLAS_DATABASE_MIGRATE_URL_FILE',
  'SESHATLAS_DATABASE_POOL_MAX',
];
const isLoopback = (host: string) =>
  host === 'localhost' || host === '::1' || /^127(\.\d{1,3}){3}$/.test(host);

/**
 * A `postgres://` URL read into a login. Every refusal names the variable, never the value: `URL.parse` because
 * `new URL()` throws with the whole input (password included) in `error.input`.
 */
function pgLogin(name: string, raw: string, problems: string[]): DatabaseLogin | undefined {
  const bad = (why: string): undefined => {
    problems.push(`${name}: ${why}`);
    return undefined;
  };
  // libpq's socket form `postgres://user@/db?host=/run/postgresql` has an empty host, which URL refuses: parse it with a
  // stand-in host, as pg-connection-string does; the stand-in is never used.
  const parsed = URL.parse(raw);
  const u = parsed ?? URL.parse(raw.replace('@/', '@socket/'));
  if (!u)
    return bad(
      'not a valid URL (percent-encode special characters in the user and password, or use SESHATLAS_DATABASE_PASSWORD)',
    );
  if (u.protocol !== 'postgres:' && u.protocol !== 'postgresql:')
    return bad('must start with postgres:// or postgresql://');
  if (u.hash) return bad('must not hold a # (write it as %23 in a password)');
  const params = [...u.searchParams.keys()];
  if (params.some((k) => /^ssl/i.test(k)))
    return bad('TLS is set with SESHATLAS_DATABASE_SSL, not in the URL (remove sslmode and ssl*)');
  if (params.some((k) => k !== 'host'))
    return bad('the only query parameter accepted is host (a unix socket directory)');
  const socket = u.searchParams.get('host');
  if (socket !== null && !socket.startsWith('/'))
    return bad('the host query parameter must be a unix socket directory (an absolute path)');
  const host = socket ?? (parsed ? u.hostname.replace(/^\[(.*)\]$/, '$1').toLowerCase() : '');
  if (!host) return bad('needs a host (or a unix socket directory in ?host=)');
  const port = u.port ? Number(u.port) : 5432;
  if (port === 0) return bad('the port must be 1 to 65535');
  if (!/^\/[^/]+$/.test(u.pathname)) return bad('needs a database name (postgres://host/name)');
  // A "/" in a password that is not percent-encoded ends the authority early, and the rest of the password, up to the "@",
  // is read as the database name (and a digit-first one as the port). A name with a literal "@" is that, not a name.
  if (u.pathname.includes('@'))
    return bad(
      'the database name holds an @: a / or @ in the user or the password must be percent-encoded (%2F, %40)',
    );
  try {
    return {
      host,
      port,
      database: decodeURIComponent(u.pathname.slice(1)),
      user: decodeURIComponent(u.username) || undefined,
      password: decodeURIComponent(u.password) || undefined,
    };
  } catch {
    return bad('the user, password or database name is not valid percent-encoding');
  }
}

export function loadConfig(env: Source = process.env): Config {
  const mode = (env.SESHATLAS_ENV ?? env.NODE_ENV ?? 'production') as string;
  const kind: Env = mode === 'development' || mode === 'test' ? mode : 'production';
  const problems: string[] = [];
  const check = <T>(name: string, schema: z.ZodType<T>, value: unknown, fallback: T): T => {
    if (value === undefined || value === '') return fallback;
    const r = schema.safeParse(value);
    if (!r.success) problems.push(`${name}: ${r.error.issues[0]?.message ?? 'invalid'}`);
    return r.success ? r.data : fallback;
  };

  const dataDir = resolve(env.SESHATLAS_DATA_DIR ?? (kind === 'production' ? '/data' : '.data'));
  const port = check('SESHATLAS_PORT', Port, env.SESHATLAS_PORT ?? env.PORT, 8787);
  let publicUrl: URL | null = null;
  if (env.SESHATLAS_PUBLIC_URL) {
    try {
      publicUrl = new URL(env.SESHATLAS_PUBLIC_URL);
      if (publicUrl.protocol !== 'https:' && publicUrl.protocol !== 'http:')
        problems.push('SESHATLAS_PUBLIC_URL: must be http(s)');
    } catch {
      problems.push('SESHATLAS_PUBLIC_URL: not a URL');
    }
  }
  const allowedOrigins = (env.SESHATLAS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const o of allowedOrigins) {
    try {
      if (new URL(o).origin !== o)
        problems.push(`SESHATLAS_ALLOWED_ORIGINS: ${o} is not an origin`);
    } catch {
      problems.push(`SESHATLAS_ALLOWED_ORIGINS: ${o} is not an origin`);
    }
  }

  const rawSecret = secret(env, 'SESHATLAS_SESSION_SECRET');
  let sessionSecret: Buffer | null = null;
  if (rawSecret !== undefined) {
    if (Buffer.byteLength(rawSecret) < 32)
      problems.push('SESHATLAS_SESSION_SECRET: use at least 32 characters');
    else if (/^REPLACE-WITH/i.test(rawSecret.trim()))
      // The Kubernetes example Secret passes the length check; applied unchanged it would be a public key (M6.1 review N7).
      problems.push(
        'SESHATLAS_SESSION_SECRET: this is still the placeholder from the example; generate a real one',
      );
    else sessionSecret = Buffer.from(rawSecret);
  } else if (kind === 'production') {
    problems.push('SESHATLAS_SESSION_SECRET (or SESHATLAS_SESSION_SECRET_FILE) is required');
  }

  const defaultTz = env.SESHATLAS_DEFAULT_TZ ?? 'Asia/Kuala_Lumpur';
  if (!isValidTimeZone(defaultTz)) problems.push(`SESHATLAS_DEFAULT_TZ: unknown zone ${defaultTz}`);
  const localeChain = env.SESHATLAS_LOCALE_CHAIN
    ? env.SESHATLAS_LOCALE_CHAIN.split(',').map((s) => s.trim())
    : [...DEFAULT_LOCALE_CHAIN];
  for (const l of localeChain)
    if (!Locale.safeParse(l).success) problems.push(`SESHATLAS_LOCALE_CHAIN: bad locale ${l}`);
  const uiLocale = check('SESHATLAS_UI_LOCALE', UiLocale, env.SESHATLAS_UI_LOCALE, 'en');
  const logLevel = check('SESHATLAS_LOG_LEVEL', Level, env.SESHATLAS_LOG_LEVEL, 'info');

  const setupToken = secret(env, 'SESHATLAS_SETUP_TOKEN') ?? null;
  if (setupToken !== null && setupToken.length < 16)
    problems.push('SESHATLAS_SETUP_TOKEN: use at least 16 characters');

  const maxUsers = check('SESHATLAS_MAX_USERS', count(1, 100), env.SESHATLAS_MAX_USERS?.trim(), 10);

  const devPassphrase = env.SESHATLAS_DEV_PASSPHRASE || null;
  if (devPassphrase && kind === 'production')
    problems.push('SESHATLAS_DEV_PASSPHRASE is for local development only');

  let providers: string[] = [];
  try {
    providers = parseProviderList(env.SESHATLAS_PROVIDERS);
  } catch (e) {
    problems.push(`SESHATLAS_PROVIDERS: ${(e as Error).message}`);
  }

  let backupAgeRecipients: string[] = [];
  try {
    backupAgeRecipients = parseRecipients(secret(env, 'SESHATLAS_BACKUP_AGE_RECIPIENT'));
  } catch (e) {
    problems.push(`SESHATLAS_BACKUP_AGE_RECIPIENT: ${(e as Error).message}`);
  }

  const sourceUrl =
    check('SESHATLAS_SOURCE_URL', SourceUrl, env.SESHATLAS_SOURCE_URL?.trim(), '') || null;

  const rawFieldKey = secret(env, 'SESHATLAS_FIELD_KEY');
  let fieldKey: Buffer | null = null;
  try {
    fieldKey = parseFieldKey(rawFieldKey);
  } catch (e) {
    problems.push(`SESHATLAS_FIELD_KEY: ${(e as Error).message}`);
  }

  const mcp = parseMcpConfig(env, problems);

  let database: DatabaseConfig | null = null;
  const dbUrl = secret(env, 'SESHATLAS_DATABASE_URL');
  if (dbUrl === undefined) {
    for (const name of DATABASE_SETTINGS)
      if (env[name]) problems.push(`${name}: needs SESHATLAS_DATABASE_URL`);
  } else {
    const main = pgLogin('SESHATLAS_DATABASE_URL', dbUrl, problems);
    const password = secret(env, 'SESHATLAS_DATABASE_PASSWORD');
    if (password !== undefined && main?.password !== undefined)
      problems.push(
        'SESHATLAS_DATABASE_PASSWORD: the URL holds a password too; give it in one place',
      );
    const migrateUrl = secret(env, 'SESHATLAS_DATABASE_MIGRATE_URL');
    const migrate =
      migrateUrl === undefined
        ? undefined
        : pgLogin('SESHATLAS_DATABASE_MIGRATE_URL', migrateUrl, problems);
    // A different target would migrate some other database while the server opens this one.
    if (
      main &&
      migrate &&
      (migrate.host !== main.host ||
        migrate.port !== main.port ||
        migrate.database !== main.database)
    )
      problems.push(
        'SESHATLAS_DATABASE_MIGRATE_URL: must name the same host, port and database as SESHATLAS_DATABASE_URL',
      );
    const local = main !== undefined && (main.host.startsWith('/') || isLoopback(main.host));
    // A server that is not this machine is verified unless the operator says otherwise (plan 6.2): leaving the setting out
    // can never mean "unencrypted". A host that offers no TLS, or a certificate that does not verify, stops the boot.
    const ssl = check(
      'SESHATLAS_DATABASE_SSL',
      z.enum(['off', 'require', 'verify-full'], { error: 'must be off, require or verify-full' }),
      env.SESHATLAS_DATABASE_SSL?.trim(),
      local ? 'off' : 'verify-full',
    );
    const caFile = env.SESHATLAS_DATABASE_CA_FILE?.trim() || null;
    // `require` does not look at the certificate, so a CA file beside it would be ignored: say so instead (libpq reads it as verify-ca)
    if (caFile !== null && ssl !== 'verify-full')
      problems.push(
        'SESHATLAS_DATABASE_CA_FILE: is used only with SESHATLAS_DATABASE_SSL=verify-full',
      );
    else if (caFile !== null) {
      try {
        if (!readFileSync(caFile, 'utf8').includes('-----BEGIN CERTIFICATE-----'))
          problems.push(`SESHATLAS_DATABASE_CA_FILE: ${caFile} holds no PEM certificate`);
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code ?? 'unreadable';
        problems.push(`SESHATLAS_DATABASE_CA_FILE: cannot read ${caFile} (${code})`);
      }
    }
    const poolMax = check(
      'SESHATLAS_DATABASE_POOL_MAX',
      count(1, 100),
      env.SESHATLAS_DATABASE_POOL_MAX?.trim(),
      4,
    );
    if (main)
      database = {
        ...main,
        password: main.password ?? password,
        ssl,
        caFile,
        poolMax,
        migrate: migrate ? { user: migrate.user, password: migrate.password } : null,
      };
  }

  const d = DEFAULT_COMPUTE_OPERATOR;
  const compute: ComputeOperator = {
    enabled: check(COMPUTE_ENV.enabled, Flag, env[COMPUTE_ENV.enabled], d.enabled),
    max_job_seconds: check(
      COMPUTE_ENV.max_job_seconds,
      level(1, 3600),
      env[COMPUTE_ENV.max_job_seconds],
      d.max_job_seconds,
    ),
    max_concurrent: check(
      COMPUTE_ENV.max_concurrent,
      level(1, 16),
      env[COMPUTE_ENV.max_concurrent],
      d.max_concurrent,
    ),
    per_user: {
      concurrent: check(
        COMPUTE_ENV.per_user_concurrent,
        level(1, 8),
        env[COMPUTE_ENV.per_user_concurrent],
        d.per_user.concurrent,
      ),
      jobs_per_day: check(
        COMPUTE_ENV.jobs_per_day,
        level(1, 100_000),
        env[COMPUTE_ENV.jobs_per_day],
        d.per_user.jobs_per_day,
      ),
    },
  };

  if (problems.length) throw new ConfigError(`Invalid configuration:\n  ${problems.join('\n  ')}`);
  return {
    env: kind,
    dataDir,
    host: env.SESHATLAS_HOST ?? (kind === 'production' ? '0.0.0.0' : '127.0.0.1'),
    port,
    publicUrl,
    allowedOrigins,
    trustProxy: env.SESHATLAS_TRUST_PROXY === 'true',
    sessionSecret,
    defaultTz,
    localeChain,
    uiLocale,
    logLevel,
    webDir: env.SESHATLAS_WEB_DIR ? resolve(env.SESHATLAS_WEB_DIR) : null,
    devPassphrase,
    setupToken,
    maxUsers,
    providers,
    mcp,
    backupAgeRecipients,
    sourceUrl,
    compute,
    fieldKey,
    database,
  };
}

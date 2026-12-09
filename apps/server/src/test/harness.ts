// Integration test harness: a real context on a temp data dir, Hono's app.request, a cookie jar and
// the CSRF token, so tests exercise exactly what a browser does.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CSRF_HEADER, newId, type SessionInfo } from '@seshatlas/core';
import type { Hono } from 'hono';
import { expect, inject } from 'vitest';
import { createApp } from '../app.js';
import { bootAccounts, freeUsername, hasPassphrase, slugUsername } from '../auth/accounts.js';
import { sha256Hex } from '../auth/crypto.js';
import { hashPassphrase } from '../auth/passphrase.js';
import { cookieNames, SESSION_ABSOLUTE_MS } from '../auth/session.js';
import { prepareSetup } from '../auth/setup.js';
import { type Config, loadConfig } from '../config.js';
import { type AppContext, createContext } from '../context.js';
import { backend } from '../db/backend.js';
import { sessions, settings, users } from '../db/schema.js';
import { createLogger, errSerializer, type Logger } from '../log.js';
import { installBuiltins } from '../packs/builtin.js';
import { defaultSettings } from '../settings/store.js';
import { serverNow } from '../time.js';
import { openScratch, type Scratch } from './pg-scratch.js';

export const PASSPHRASE = 'correct horse battery staple';
export const ORIGIN = 'http://localhost';
export const T0 = Date.parse('2026-10-31T09:48:00Z');

export interface Sent {
  json?: unknown;
  form?: FormData;
  body?: BodyInit;
  headers?: Record<string, string>;
  /** Skip the CSRF header (security tests). */
  noCsrf?: boolean;
}

export class TestClient {
  readonly cookies = new Map<string, string>();
  csrf: string | undefined;
  /** Set on the clients `addUser()` returns; the first user's client does not know its id. */
  userId: string | undefined;

  constructor(readonly app: Hono) {}

  async request(method: string, path: string, sent: Sent = {}): Promise<Response> {
    const headers = new Headers({ origin: ORIGIN, ...sent.headers });
    if (this.cookies.size)
      headers.set('cookie', [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '));
    if (this.csrf && !sent.noCsrf && method !== 'GET') headers.set(CSRF_HEADER, this.csrf);
    let body: BodyInit | undefined = sent.body;
    if (sent.json !== undefined) {
      headers.set('content-type', 'application/json');
      body = JSON.stringify(sent.json);
    } else if (sent.form) body = sent.form;
    logged.length = 0;
    const res = await this.app.request(path, { method, headers, ...(body ? { body } : {}) });
    if (res.status >= 500 && logged.length) causes.set(res, logged.join('; '));
    for (const line of res.headers.getSetCookie()) {
      const [pair = '', ...attrs] = line.split(';');
      const eq = pair.indexOf('=');
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      const expired = attrs.some(
        (a) => /max-age=0\b/i.test(a.trim()) || /expires=thu, 01 jan 1970/i.test(a.trim()),
      );
      if (expired || value === '') this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    if (res.headers.get('content-type')?.startsWith('application/json')) {
      const clone = res.clone();
      const data = (await clone.json()) as Partial<SessionInfo>;
      if (
        data &&
        typeof data === 'object' &&
        'csrf_token' in data &&
        typeof data.csrf_token === 'string'
      )
        this.csrf = data.csrf_token;
    }
    return res;
  }

  get = (path: string, sent?: Sent) => this.request('GET', path, sent);
  post = (path: string, json?: unknown, sent: Sent = {}) =>
    this.request('POST', path, json === undefined ? sent : { ...sent, json });
  put = (path: string, json: unknown, sent: Sent = {}) =>
    this.request('PUT', path, { ...sent, json });
  patch = (path: string, json: unknown, sent: Sent = {}) =>
    this.request('PATCH', path, { ...sent, json });
  delete = (path: string, sent?: Sent) => this.request('DELETE', path, sent);

  /** JSON body of a successful response; fails the test with the problem otherwise. */
  async ok<T = unknown>(res: Promise<Response> | Response, status?: number): Promise<T> {
    const r = await res;
    const text = await r.text();
    if (!r.ok || (status !== undefined && r.status !== status))
      throw new Error(
        `HTTP ${r.status}: ${text}${causes.has(r) ? ` [server log: ${causes.get(r)}]` : ''}`,
      );
    return JSON.parse(text) as T;
  }

  async setup(name = 'Ada'): Promise<SessionInfo> {
    await this.get('/api/session');
    return this.ok(
      this.post('/api/setup', {
        name,
        passphrase: PASSPHRASE,
        tz: 'Asia/Kuala_Lumpur',
        ui_locale: 'en',
      }),
      201,
    );
  }

  /** `username` is needed once two accounts can log in; with one account it may be left out (as the web does). */
  async login(passphrase = PASSPHRASE, username?: string): Promise<Response> {
    await this.get('/api/session');
    return this.post(
      '/api/login',
      username === undefined ? { passphrase } : { username, passphrase },
    );
  }
}

export interface TestServer {
  ctx: AppContext;
  app: Hono;
  client: TestClient;
  dir: string;
  /** Moves the clock. */
  advance(ms: number): void;
  newClient(): TestClient;
  /**
   * Inserts another account directly (users, settings and sessions rows, as `createUser` and `startSession` write
   * them) and returns a client that is logged in as that account. It does not go through `POST /api/login`; log in
   * with `client.login(passphrase, username)`. The first user, an admin, still comes from `POST /api/setup`.
   */
  addUser(o?: AddUserOptions): Promise<TestClient & { readonly userId: string }>;
  /** Another session row for an account (its cookie value is returned): where the account is logged in a second time. */
  addSession(userId: string): Promise<string>;
  close(): Promise<void>;
}

export interface AddUserOptions {
  /** The display name (`settings.name`); default `User <n>`. */
  name?: string;
  /** The login name; default the slug of the display name (`bea` for "Bea"), made unique. */
  username?: string;
  /** Default `member`: the first account is the admin. */
  role?: 'admin' | 'member';
  /** Default `active`. */
  status?: 'active' | 'disabled';
  /** Default `PASSPHRASE`. */
  passphrase?: string;
  tz?: string;
}

/** What the servers logged as errors since a TestClient last sent a request, and what was logged behind each 5xx answer. */
const logged: string[] = [];
const causes = new WeakMap<Response, string>();
const tapped = new WeakSet<object>();

/** Where an error was thrown: the first server frame that is not the database layer. */
const SERVER_FRAME = /\/apps\/server\/src\/(?!db\/(?:facade|mutex|pg|exec)\.ts)([^:)]+:\d+)/;

/**
 * Keeps the errors a server logs, for `TestClient.ok`: a 500 INTERNAL says nothing, the SQLSTATE, the message and the line
 * of the server code say what failed. The error goes through the server's own serializer (log.ts), which leaves out every
 * value, so only identifiers reach a test report. Works for a logger a test passes in as well.
 */
function tapErrors(log: Logger): void {
  if (tapped.has(log)) return;
  tapped.add(log);
  const error = log.error.bind(log) as (...args: unknown[]) => void;
  log.error = ((first?: unknown, ...rest: unknown[]) => {
    const { err, path } = (typeof first === 'object' && first ? first : {}) as {
      err?: unknown;
      path?: string;
    };
    const e = errSerializer(err) as { code?: string; message?: string; stack?: string } | undefined;
    const message = e?.message ?? [first, ...rest].find((x) => typeof x === 'string');
    const frame = SERVER_FRAME.exec(e?.stack ?? '')?.[1];
    logged.push(
      [
        e?.code,
        String(message ?? '')
          .split('\n')[0]
          ?.slice(0, 160),
        frame && `at ${frame}`,
        path && `on ${path}`,
      ]
        .filter(Boolean)
        .join(' '),
    );
    error(first, ...rest);
  }) as Logger['error'];
}

/** Silent, unless SESHATLAS_TEST_LOG_LEVEL=error (or another level) asks to see the lines; each then names its test. */
function testLogger(): Logger {
  const level = process.env.SESHATLAS_TEST_LOG_LEVEL;
  if (!level) return createLogger('silent');
  const { testPath, currentTestName } = expect.getState();
  return createLogger(level).child({ file: testPath, test: currentTestName });
}

/**
 * A real server on a scratch database: a temp file database on SQLite, or, in the `server-pg` project
 * (`corepack pnpm test:pg`, where db/backend.ts loaded the PostgreSQL tables), a copy of the run's migrated template
 * database that `close()` drops.
 */
export async function testServer(
  env: Record<string, string> = {},
  o: { log?: Logger } = {},
): Promise<TestServer> {
  const run = backend === 'pg' ? inject('pgRun') : undefined;
  if (backend === 'pg' && !run)
    throw new Error(
      'this process loaded the PostgreSQL tables but the server-pg global setup did not run: use `corepack pnpm test:pg`',
    );
  const dir = await mkdtemp(join(tmpdir(), 'seshatlas-test-'));
  let now = T0;
  let scratch: Scratch | undefined;
  let built: AppContext | undefined;
  const release = async () => {
    await built?.db.close();
    await scratch?.drop();
    await rm(dir, { recursive: true, force: true });
  };
  try {
    if (run) scratch = await openScratch(run);
    const config: Config = loadConfig({
      SESHATLAS_ENV: 'test',
      SESHATLAS_DATA_DIR: dir,
      SESHATLAS_LOG_LEVEL: 'silent',
      SESHATLAS_DEFAULT_TZ: 'Asia/Kuala_Lumpur',
      // MCP is off by default (ADR-0029); most suites exercise it, so the harness is the operator who turns it
      // on. A test of the switch itself passes `SESHATLAS_MCP_ENABLED: ''` (unset) or a value.
      SESHATLAS_MCP_ENABLED: 'true',
      ...(scratch ? { SESHATLAS_DATABASE_URL: scratch.url } : {}),
      ...env,
    });
    built = await createContext(config, {
      clock: () => now,
      argon: { memoryCost: 1024, timeCost: 1, parallelism: 1 },
      log: o.log ?? testLogger(),
      ...(scratch ? { db: scratch.db } : {}),
    });
    tapErrors(built.log);
    await installBuiltins(built);
    await bootAccounts(built);
    await prepareSetup(built);
  } catch (e) {
    // a half-built server on PostgreSQL would leave its database (10 MB) on the shared container
    await release().catch(() => {});
    throw e;
  }
  const ctx: AppContext = built;
  const app = createApp(ctx);
  let added = 0;
  let sessionCount = 0;
  const insertSession = async (userId: string, n: number) => {
    // A fixed literal, not a random token (the randomness guard scans tests): the cookie only has to be unguessable
    // to the other test client, and the row stores its SHA-256 as `startSession` does.
    const token = sha256Hex(`test-session:${dir}:${n}`);
    const at = ctx.clock();
    await ctx.db.exec(
      ctx.db.insert(sessions).values({
        token_hash: sha256Hex(token),
        user_id: userId,
        created_ms: at,
        last_seen_ms: at,
        expires_ms: at + SESSION_ABSOLUTE_MS,
        user_agent: 'seshatlas-test',
        ip_coarse: null,
      }),
    );
    return token;
  };
  return {
    ctx,
    app,
    client: new TestClient(app),
    dir,
    advance: (ms) => {
      now += ms;
    },
    newClient: () => new TestClient(app),
    addUser: async (o = {}) => {
      // Setup claims an account that has no passphrase, so a row inserted before `setup()` would be taken over by it.
      if (!(await hasPassphrase(ctx.db)))
        throw new Error('addUser() needs the first account: call client.setup() first');
      added += 1;
      const tz = o.tz ?? 'Asia/Kuala_Lumpur';
      const name = o.name ?? `User ${added + 1}`;
      const hash = await hashPassphrase(o.passphrase ?? PASSPHRASE, ctx.argon);
      const userId = newId();
      const now = await serverNow(ctx, tz);
      const defaultDeck = ctx.packs.resolve('deck', 'rws-1909') ? 'rws-1909' : null;
      await ctx.db.tx(async (tx) => {
        const username = o.username ?? (await freeUsername(tx, slugUsername(name)));
        await tx.exec(
          tx.insert(users).values({
            id: userId,
            passphrase_hash: hash,
            role: o.role ?? 'member',
            status: o.status ?? 'active',
            username,
            username_key: username,
            created_at: now,
            updated_at: now,
          }),
        );
        await tx.exec(
          tx.insert(settings).values({
            user_id: userId,
            data: defaultSettings(ctx.config, { name, tz }, defaultDeck),
            ics_feed_id: null,
            updated_at: now,
          }),
        );
      });
      const token = await insertSession(userId, added);
      const client = new TestClient(app) as TestClient & { userId: string };
      client.userId = userId;
      client.cookies.set(cookieNames(false).session, token);
      await client.get('/api/session'); // picks up the CSRF token of this session
      return client;
    },
    addSession: async (userId) => await insertSession(userId, ++sessionCount + 1000),
    close: release,
  };
}

/** A complete three-card reading body (RWS, past/present/future). */
export function threeCard(overrides: Record<string, unknown> = {}) {
  return {
    kind: 'reading',
    method: 'tarot',
    occurred_at: '2026-10-31T17:48:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    question: 'Should I launch the beta before the migration is done?',
    context_notes: 'Team is tired. 团队很累。',
    deck_ref: 'rws-1909@1.0.0',
    spread_ref: 'three-card@1.0.0',
    tags: ['work', 'Lighthouse'],
    placements: [
      { role: 'position', position_key: 'p1', card_ref: 'rws-1909/pentacles-08', sequence: 1 },
      {
        role: 'position',
        position_key: 'p2',
        card_ref: 'rws-1909/swords-02',
        rotation_deg: 180,
        sequence: 2,
      },
      { role: 'position', position_key: 'p3', card_ref: 'rws-1909/major-18', sequence: 3 },
    ],
    ...overrides,
  };
}

// Integration test harness: a real context on a temp data dir, Hono's app.request, a cookie jar and
// the CSRF token, so tests exercise exactly what a browser does.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CSRF_HEADER, type SessionInfo } from '@seshatlas/core';
import type { Hono } from 'hono';
import { createApp } from '../app.js';
import { prepareSetup } from '../auth/setup.js';
import { type Config, loadConfig } from '../config.js';
import { type AppContext, createContext } from '../context.js';
import { createLogger, type Logger } from '../log.js';
import { installBuiltins } from '../packs/builtin.js';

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
    const res = await this.app.request(path, { method, headers, ...(body ? { body } : {}) });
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
      throw new Error(`HTTP ${r.status}: ${text}`);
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

  async login(passphrase = PASSPHRASE): Promise<Response> {
    await this.get('/api/session');
    return this.post('/api/login', { passphrase });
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
  close(): Promise<void>;
}

export async function testServer(
  env: Record<string, string> = {},
  o: { log?: Logger } = {},
): Promise<TestServer> {
  const dir = await mkdtemp(join(tmpdir(), 'seshatlas-test-'));
  let now = T0;
  const config: Config = loadConfig({
    SESHATLAS_ENV: 'test',
    SESHATLAS_DATA_DIR: dir,
    SESHATLAS_LOG_LEVEL: 'silent',
    SESHATLAS_DEFAULT_TZ: 'Asia/Kuala_Lumpur',
    // MCP is off by default (ADR-0029); most suites exercise it, so the harness is the operator who turns it
    // on. A test of the switch itself passes `SESHATLAS_MCP_ENABLED: ''` (unset) or a value.
    SESHATLAS_MCP_ENABLED: 'true',
    ...env,
  });
  const ctx = createContext(config, {
    clock: () => now,
    argon: { memoryCost: 1024, timeCost: 1, parallelism: 1 },
    log: o.log ?? createLogger('silent'),
  });
  await installBuiltins(ctx);
  prepareSetup(ctx);
  const app = createApp(ctx);
  return {
    ctx,
    app,
    client: new TestClient(app),
    dir,
    advance: (ms) => {
      now += ms;
    },
    newClient: () => new TestClient(app),
    close: async () => {
      ctx.db.$client.close();
      await rm(dir, { recursive: true, force: true });
    },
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

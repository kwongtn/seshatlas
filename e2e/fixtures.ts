// Test fixtures: every test gets its own server and data directory (fresh install, nothing shared),
// a `diary` API helper that acts as the logged-in person through the same browser context, and a
// guard that fails the test on any console error, uncaught exception or CSP violation.
import { type APIRequestContext, test as base, expect, type Page } from '@playwright/test';
import { oauthEnv } from './harness/m4.js';
import { removeDir, SETUP_CODE, type Server, startServer } from './harness/server.js';

export { expect, SETUP_CODE };

/** Throwaway credentials for a throwaway install. */
export const NAME = 'Ada Tester';
export const PASSPHRASE = 'lantern copper river morning';
export const TZ = 'Asia/Kuala_Lumpur';

/**
 * Console errors the suite tolerates, each with the finding that explains it. Anything else fails.
 * The app itself tolerates nothing: no inline style reaches the page under either engine (E2E-001, the
 * route announcer's style attribute, is fixed in the server's CSP; E2E-017 was never the app, see
 * `playwrightScreenshotNoise`).
 */
const KNOWN_CONSOLE: { re: RegExp; finding: string; browser?: string }[] = [
  // WebKit reports a same-origin fetch cancelled by the next navigation as an uncaught error.
  {
    re: /^\/127\.0\.0\.1:\d+\/api\/\S* due to access control checks\.$/,
    finding: '-',
    browser: 'webkit',
  },
];

/**
 * E2E-017 (WebKit): when a test fails, Playwright takes its failure screenshot by injecting a stylesheet
 * (it hides the caret) and WebKit applies the page's CSP to it: two "Refused to apply a stylesheet"
 * errors, no hash, no securitypolicyviolation event. Chromium is not affected. The app is clean (the
 * whole WebKit project passes without any tolerance), so these two are only left out of a test that has
 * already failed for its own reason; a passing test still fails on any blocked stylesheet.
 */
const playwrightScreenshotNoise =
  /^console\.error: Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline'/;

type Json = Record<string, unknown> | unknown[];

export interface ReadingDetail {
  reading: { id: string; revision: number; question: string | null } & Record<string, unknown>;
  placements: ({
    id: string;
    card_ref: string;
    orientation_key: string;
    rotation_deg: number;
  } & Record<string, unknown>)[];
  attachments: { id: string }[];
  interpretations: ({ id: string } & Record<string, unknown>)[];
  predictions: ({ id: string; status: string } & Record<string, unknown>)[];
  followups: Record<string, unknown>[];
  revision_count: number;
}

/** The person's API, through the page's own cookies (what the app does, minus the clicking). */
export class Diary {
  csrf = '';
  constructor(
    readonly request: APIRequestContext,
    readonly origin: string,
  ) {}

  private headers(extra: Record<string, string> = {}) {
    return { origin: this.origin, 'x-csrf-token': this.csrf, ...extra };
  }

  async session(): Promise<{ state: string; csrf_token: string } & Record<string, unknown>> {
    const r = await this.request.get('/api/session');
    const s = await r.json();
    this.csrf = s.csrf_token;
    return s;
  }

  async setup(options: { name?: string; passphrase?: string; ui_locale?: string } = {}) {
    await this.session();
    const s = await this.send('POST', '/api/setup', {
      name: options.name ?? NAME,
      passphrase: options.passphrase ?? PASSPHRASE,
      tz: TZ,
      ui_locale: options.ui_locale ?? 'en',
      setup_code: SETUP_CODE,
    });
    this.csrf = (s as { csrf_token: string }).csrf_token;
    return s;
  }

  async login(passphrase = PASSPHRASE) {
    await this.session();
    const s = await this.send('POST', '/api/login', { passphrase });
    this.csrf = (s as { csrf_token: string }).csrf_token;
  }

  /** JSON request that must succeed; the error body is in the failure message otherwise. */
  async send<T = Record<string, unknown>>(method: string, path: string, body?: Json): Promise<T> {
    const r = await this.raw(method, path, body);
    const text = await r.text();
    expect(r.ok(), `${method} ${path} -> ${r.status()}: ${text}`).toBe(true);
    return (text ? JSON.parse(text) : undefined) as T;
  }

  raw(method: string, path: string, body?: Json, headers: Record<string, string> = {}) {
    return this.request.fetch(path, {
      method,
      headers: this.headers(headers),
      ...(body === undefined ? {} : { data: body }),
    });
  }

  /** `POST /api/readings`; the answer is a ReadingDetail. */
  createReading(body: Record<string, unknown>) {
    return this.send<ReadingDetail>('POST', '/api/readings', body);
  }

  /** The owner's MCP switch (off by default, decision 11): `PUT /api/mcp/enabled`. */
  enableMcp(enabled = true) {
    return this.send('PUT', '/api/mcp/enabled', { enabled });
  }

  /** Changes some settings: `PUT /api/settings` takes the whole editable document. */
  async updateSettings(patch: Record<string, unknown>) {
    const current = await this.get<Record<string, unknown>>('/api/settings');
    for (const readOnly of ['updated_at', 'ics_feed_url', 'providers']) delete current[readOnly];
    return this.send('PUT', '/api/settings', { ...current, ...patch });
  }

  get<T = Record<string, unknown>>(path: string) {
    return this.send<T>('GET', path);
  }

  /** `POST /api/packs/import` with a zip; returns the raw response (a conflict is a 409). */
  importPack(buffer: Buffer, onConflict?: 'replace' | 'rename') {
    return this.request.post('/api/packs/import', {
      headers: this.headers(),
      multipart: {
        file: { name: 'pack.zip', mimeType: 'application/zip', buffer },
        ...(onConflict ? { on_conflict: onConflict } : {}),
      },
    });
  }

  async upload(readingId: string, file: { name: string; mimeType: string; buffer: Buffer }) {
    const r = await this.request.post(`/api/readings/${readingId}/attachments`, {
      headers: this.headers(),
      multipart: { file },
    });
    expect(r.ok(), `upload -> ${r.status()}: ${await r.text()}`).toBe(true);
    return (await r.json()) as { id: string } & Record<string, unknown>;
  }
}

interface Fixtures {
  /** Start the server so that remote OAuth works (its own loopback address is its public URL). */
  oauth: boolean;
  /** Extra environment for the server (an operator setting such as `SESHATLAS_PROVIDERS`). */
  serverEnv: Record<string, string>;
  server: Server;
  /** Logged-in person (setup done through the API). Use `freshServer` tests for the setup UI. */
  diary: Diary;
  /** Console errors a test expects (e.g. going offline), as one pattern. */
  allowConsole: RegExp | null;
  consoleGuard: undefined;
}

export const test = base.extend<Fixtures>({
  oauth: [false, { option: true }],
  serverEnv: [{}, { option: true }],
  server: async ({ oauth, serverEnv }, use, testInfo) => {
    const server = await startServer({ env: { ...(oauth ? await oauthEnv() : {}), ...serverEnv } });
    await use(server);
    await server.stop();
    const failed = testInfo.status !== testInfo.expectedStatus;
    if (failed) {
      await testInfo.attach('server.log', {
        body: server.logs.join('\n'),
        contentType: 'text/plain',
      });
      await testInfo.attach('data-dir', { body: server.dataDir, contentType: 'text/plain' });
      // E2E_PG=1: the database is kept like the data dir (its name only, never the URL, which holds a password).
      if (server.database)
        await testInfo.attach('database', { body: server.database, contentType: 'text/plain' });
    } else {
      await removeDir(server.dataDir);
    }
  },
  baseURL: async ({ server }, use) => use(server.url),
  diary: async ({ page, server, oauth }, use) => {
    const diary = new Diary(page.context().request, server.url);
    await diary.setup();
    // MCP is off until the owner switches it on (decision 11, ADR-0029): tests that connect an app are the
    // owner who did. The switch, not the operator's env var, so the real route is what is exercised.
    if (oauth) await diary.enableMcp();
    await use(diary);
  },
  allowConsole: [null, { option: true }],
  consoleGuard: [
    async ({ page, allowConsole, browserName }, use, testInfo) => {
      const problems: string[] = [];
      const tolerated = (text: string) =>
        KNOWN_CONSOLE.some((k) => (k.browser ?? browserName) === browserName && k.re.test(text)) ||
        !!allowConsole?.test(text);
      const refusals: Promise<string>[] = [];
      page.on('response', (r) => {
        if (r.status() >= 400 && r.url().includes('/api/'))
          refusals.push(
            r.text().then(
              (body) => `${r.status()} ${r.request().method()} ${r.url()}\n${body}`,
              () => `${r.status()} ${r.request().method()} ${r.url()}`,
            ),
          );
      });
      page.on('console', (m) => {
        if (m.type() !== 'error') return;
        const text = m.text();
        const where = m.location().url;
        if (tolerated(text)) return;
        // An API refusal (wrong passphrase, validation) is logged by the browser as a failed load.
        if (/status of 4\d\d/.test(text) && /\/api\//.test(where)) return;
        problems.push(`console.error: ${text} (at ${where})`);
      });
      page.on('pageerror', (e) => {
        if (!tolerated(e.message)) problems.push(`uncaught: ${e.message}`);
      });
      await use(undefined);
      if ((testInfo.status !== testInfo.expectedStatus || problems.length) && refusals.length)
        await testInfo.attach('api-refusals.txt', {
          body: (await Promise.all(refusals)).join('\n\n'),
          contentType: 'text/plain',
        });
      const failedAlready = testInfo.status !== testInfo.expectedStatus;
      const reported =
        failedAlready && browserName === 'webkit'
          ? problems.filter((p) => !playwrightScreenshotNoise.test(p))
          : problems;
      expect(reported, 'no console errors, uncaught exceptions or CSP violations').toEqual([]);
    },
    { auto: true },
  ],
});

/** The app has finished booting into the logged-in shell. */
export async function openApp(page: Page, path = '/') {
  await page.goto(path);
  // The shell's navigation (any UI language); the setup and login screens have none.
  await expect(page.getByRole('navigation').first()).toBeAttached();
}

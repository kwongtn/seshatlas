// Security as seen from a browser (IMPLEMENTATION §6): cross-site writes are refused, cookies carry
// the right flags, and every kind of response sends the security headers. CSP violations on any screen
// fail every test through the console guard in fixtures.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Diary, expect, openApp, PASSPHRASE, test } from '../fixtures.js';
import { horseshoeBody, readingBody } from '../harness/data.js';
import { E2E_ASSETS } from '../harness/paths.js';
import { removeDir, startServer } from '../harness/server.js';

const ATTACKER = 'http://attacker.test';

test.describe('a page on another site', () => {
  // The browser shows the refused API answer as a page (its sandbox CSP blocks scripts there) and
  // reports the blocked cross-site fetch: both are the expected outcome here.
  test.use({
    allowConsole:
      /Blocked script execution in '[^']*\/api\/readings'|from origin 'http:\/\/attacker\.test' has been blocked by CORS policy|net::ERR_FAILED|attacker\.test is not allowed by Access-Control-Allow-Origin|due to access control checks|Refused to apply a stylesheet/,
  });

  test('a form on another site cannot write to the diary, even while the person is logged in', async ({
    page,
    diary,
    server,
  }) => {
    // The attacker's page, served by the test, auto-submits a form to the diary.
    await page.route(`${ATTACKER}/form`, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<form method="post" action="${server.url}/api/readings" enctype="text/plain">
        <input name='{"kind":"reading","method":"tarot","x":"' value='"}'></form>
        <script>document.forms[0].submit()</script>`,
      }),
    );
    await page.route(`${ATTACKER}/script`, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>attacker</title>' }),
    );
    const refused = page.waitForResponse((r) => r.url() === `${server.url}/api/readings`);
    await page.goto(`${ATTACKER}/form`);
    const response = await refused;
    // SameSite=Lax keeps the cookie off a cross-site POST, so the server sees no session at all.
    expect([401, 403]).toContain(response.status());

    // A script on that page cannot read or write either.
    await page.goto(`${ATTACKER}/script`);
    const outcome = await page.evaluate(async (url) => {
      try {
        const r = await fetch(`${url}/api/readings`, { credentials: 'include' });
        return `read ${r.status}`;
      } catch {
        return 'blocked';
      }
    }, server.url);
    expect(outcome, 'no CORS: the response is not readable cross-site').toBe('blocked');

    const list = await diary.get<{ items: unknown[] }>('/api/readings');
    expect(list.items).toEqual([]);
  });
});

test('writes need the CSRF token and a same-origin Origin', async ({ diary }) => {
  const body = readingBody();
  const noToken = await diary.request.post('/api/readings', {
    headers: { origin: diary.origin },
    data: body,
  });
  expect(noToken.status()).toBe(403);
  const foreign = await diary.raw('POST', '/api/readings', body, { origin: ATTACKER });
  expect(foreign.status()).toBe(403);
  const crossSite = await diary.raw('POST', '/api/readings', body, {
    'sec-fetch-site': 'cross-site',
  });
  expect(crossSite.status()).toBe(403);
  expect((await diary.raw('POST', '/api/readings', body)).status()).toBe(201);
});

test('session cookies are HttpOnly and SameSite=Lax; over https they are Secure and __Host-', async ({
  page,
  diary,
  playwright,
}) => {
  void diary;
  await openApp(page);
  const cookies = await page.context().cookies();
  const session = cookies.find((c) => c.name === 'seshatlas');
  expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/', secure: false });
  expect(await page.evaluate(() => document.cookie), 'scripts cannot see the session').toBe('');

  const https = await startServer({ env: { SESHATLAS_PUBLIC_URL: 'https://diary.example' } });
  const api = await playwright.request.newContext({ baseURL: https.url });
  try {
    const r = await api.get('/api/session');
    const setCookie = r.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie');
    expect(setCookie.length).toBeGreaterThan(0);
    for (const { value } of setCookie) {
      expect(value).toMatch(/^__Host-seshatlas/);
      expect(value).toMatch(/;\s*Secure/i);
      expect(value).toMatch(/;\s*HttpOnly/i);
      expect(value).toMatch(/;\s*SameSite=Lax/i);
      expect(value).toMatch(/;\s*Path=\//i);
      expect(value).not.toMatch(/;\s*Domain=/i);
    }
    expect(r.headers()['strict-transport-security']).toMatch(/max-age=\d+/);
  } finally {
    await api.dispose();
    await https.stop();
    await removeDir(https.dataDir);
  }
});

test('the page, its assets, images and API errors all carry the security headers', async ({
  page,
  diary,
}) => {
  const checks: [string, Awaited<ReturnType<Diary['raw']>>][] = [];
  const get = async (path: string) => checks.push([path, await diary.raw('GET', path)]);
  await get('/');
  await get('/readings/00000000-0000-7000-8000-000000000000');
  const html = await (await diary.raw('GET', '/')).text();
  const asset = /src="(\/_app\/immutable\/[^"]+\.js)"|href="(\/_app\/immutable\/[^"]+\.js)"/.exec(
    html,
  );
  await get((asset?.[1] ?? asset?.[2]) as string);
  await get('/service-worker.js');
  await get(`/api/decks/${encodeURIComponent('rws-1909@1.0.0')}/cards/major-18/image`);
  await get('/api/readings/not-an-id');
  await get('/api/nothing-here');

  for (const [path, r] of checks) {
    const h = r.headers();
    expect.soft(h['x-content-type-options'], `${path} nosniff`).toBe('nosniff');
    expect.soft(h['referrer-policy'], `${path} referrer`).toBe('no-referrer');
    expect.soft(h['content-security-policy'], `${path} CSP`).toMatch(/frame-ancestors 'none'/);
    expect.soft(h['cross-origin-resource-policy'], `${path} CORP`).toBe('same-origin');
    expect.soft(h['access-control-allow-origin'], `${path} no CORS`).toBeUndefined();
  }
  const [, index] = checks[0] as [string, Awaited<ReturnType<Diary['raw']>>];
  const csp = index.headers()['content-security-policy'] as string;
  expect(csp).toMatch(/default-src 'self'/);
  expect(csp).not.toMatch(/unsafe-inline|unsafe-eval/);
  expect(index.headers()['cache-control']).toMatch(/no-cache|no-store/);

  const apiError = checks.find(([p]) => p === '/api/readings/not-an-id')?.[1];
  expect(apiError?.status()).toBe(422);
  expect(apiError?.headers()['content-type']).toMatch(/application\/problem\+json/);
  expect(apiError?.headers()['cache-control']).toMatch(/no-store/);
  expect((await checks.find(([p]) => p === '/api/nothing-here')?.[1].json())?.code).toBe(
    'NOT_FOUND',
  );

  // And the person still logs in normally with all of this in place.
  await diary.raw('POST', '/api/logout');
  await page.goto('/');
  await page.getByLabel('Passphrase').fill(PASSPHRASE);
  await page.getByRole('button', { name: 'Open diary' }).click();
  await expect(page.getByRole('navigation').first()).toBeAttached();
});

test('login is throttled after repeated wrong passphrases', async ({ diary, server }) => {
  await diary.raw('POST', '/api/logout');
  const other = new Diary(diary.request, server.url);
  await other.session();
  const statuses: number[] = [];
  for (let i = 0; i < 6; i++)
    statuses.push(
      (await other.raw('POST', '/api/login', { passphrase: `wrong guess ${i} words` })).status(),
    );
  expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
  expect(statuses).toContain(429);
});

test.describe('photos and the browser cache (S7, E2E-005)', () => {
  // No service worker: the page's own requests then show what the browser's HTTP cache does.
  // The probe below reports a cache miss as a failed load: that is the expected outcome.
  test.use({ serviceWorkers: 'block', allowConsole: /net::ERR_CACHE_MISS|resource unavailable/ });

  test('a photo is revalidated on every use and leaves the HTTP cache on logout', async ({
    page,
    diary,
    browserName,
  }) => {
    const { reading } = await diary.createReading(horseshoeBody());
    const photo = await diary.upload(reading.id, {
      name: 'spread.jpg',
      mimeType: 'image/jpeg',
      buffer: readFileSync(join(E2E_ASSETS, 'photo-with-gps.jpg')),
    });
    const thumb = `/api/attachments/${photo.id}/thumb`;
    await openApp(page, `/readings/${reading.id}`);
    await expect(page.getByRole('button', { name: 'Open photo 1' }).locator('img')).toBeVisible();

    const headers = (await diary.raw('GET', thumb)).headers();
    expect(headers['cache-control']).toBe('private, no-cache');
    expect(headers.etag).toMatch(/^"[0-9a-f]{64}-thumb"$/);
    const conditional = await diary.raw('GET', thumb, undefined, {
      'if-none-match': headers.etag as string,
    });
    expect(conditional.status(), 'the session is enough for a cheap 304').toBe(304);

    // `only-if-cached` reads the HTTP cache and never the network.
    const cached = () =>
      page.evaluate(
        (url) =>
          fetch(url, { cache: 'only-if-cached', mode: 'same-origin' }).then(
            (r) => r.status === 200,
            () => false,
          ),
        thumb,
      );
    // The cache probe is Chromium's: WebKit does not answer `only-if-cached` for revalidated entries.
    if (browserName === 'chromium')
      expect(await cached(), 'the browser kept the thumbnail it showed').toBe(true);

    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    // Clear-Site-Data is honoured by Chromium (Safari ignores it; revalidation still needs a session).
    if (browserName === 'chromium')
      expect(await cached(), 'logout cleared the HTTP cache').toBe(false);
    const after = await page.evaluate((url) => fetch(url).then((r) => r.status), thumb);
    expect(after, 'and the server refuses without a session').toBe(401);
    const stranger = await page.evaluate(
      (url) => fetch(url, { headers: { 'if-none-match': '*' } }).then((r) => r.status),
      thumb,
    );
    expect(stranger, 'a conditional request is no way around that').toBe(401);
  });
});

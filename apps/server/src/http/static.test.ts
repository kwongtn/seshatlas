import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../config.js';
import { type TestServer, testServer } from '../test/harness.js';
import { inlineHashes, styleAttrHashes } from './static.js';

const BOOT = 'window.__boot = 1;';
const ANNOUNCER = 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=';
const meta = (csp: string) =>
  `<!doctype html><meta http-equiv="content-security-policy" content="${csp}"><script type="module">${BOOT}</script>`;
let s: TestServer;

beforeAll(async () => {
  const root = await mkdtemp(join(tmpdir(), 'seshatlas-web-'));
  const web = join(root, 'web');
  await mkdir(join(web, '_app/immutable'), { recursive: true });
  await writeFile(join(root, 'secret.txt'), 'TOP SECRET OUTSIDE THE WEB DIR');
  await writeFile(
    join(web, 'index.html'),
    `<!doctype html><script type="module">${BOOT}</script><script src="/_app/immutable/a.js"></script>`,
  );
  await writeFile(
    join(web, 'announcer.html'),
    meta(`default-src 'self'; style-src 'self'; style-src-attr 'unsafe-hashes' '${ANNOUNCER}'`),
  );
  await writeFile(
    join(web, 'hostile.html'),
    meta(
      `style-src-attr 'unsafe-inline' * data: 'sha256-short' '${ANNOUNCER}' 'sha256-${'A'.repeat(43)}=' https://evil.test; script-src 'unsafe-eval'`,
    ),
  );
  await writeFile(join(web, '_app/immutable/a.js'), 'export {};');
  await writeFile(join(web, 'manifest.webmanifest'), '{}');
  await writeFile(join(web, 'sw.js'), 'self;');
  s = await testServer({ SESHATLAS_WEB_DIR: web });
}, 60_000);
afterAll(() => s.close());

describe('web build', () => {
  it('serves the shell with a CSP that allows exactly its inline bootstrap', async () => {
    const res = await s.app.request('/');
    expect(res.status).toBe(200);
    const csp = res.headers.get('content-security-policy') ?? '';
    const hash = createHash('sha256').update(BOOT).digest('base64');
    expect(csp).toContain(`script-src 'self' 'sha256-${hash}'`);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain('unsafe-inline');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(inlineHashes('<script src="x.js"></script><style>a{}</style>').scripts).toEqual([]);
  });

  it('caches fingerprinted assets forever and everything else not at all', async () => {
    const asset = await s.app.request('/_app/immutable/a.js');
    expect(asset.headers.get('cache-control')).toContain('immutable');
    expect(asset.headers.get('content-type')).toContain('text/javascript');
    expect((await s.app.request('/sw.js')).headers.get('cache-control')).toBe('no-cache');
  });

  it('lets a worker script fetch same-origin, and nothing else', async () => {
    // A worker runs under its own script's CSP; `default-src 'none'; sandbox` broke offline reading.
    const csp = (await s.app.request('/sw.js')).headers.get('content-security-policy') ?? '';
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/sandbox|unsafe-inline|unsafe-eval|\*/);
    const icon = await s.app.request('/manifest.webmanifest');
    expect(icon.headers.get('content-security-policy')).toContain("default-src 'none'");
  });

  it('falls back to the shell for app routes, 404s for missing files and traversal', async () => {
    const route = await s.app.request('/readings/0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e');
    expect(route.status).toBe(200);
    expect(await route.text()).toContain('__boot');
    expect((await s.app.request('/missing.js')).status).toBe(404);
    for (const p of [
      '/..%2f..%2fsession-secret',
      '/%2e%2e/%2e%2e/db.sqlite',
      '/_app/%00',
      '/%ZZ',
    ]) {
      const res = await s.app.request(p);
      expect([200, 404], p).toContain(res.status);
      if (res.status === 200) expect(await res.text(), p).toContain('__boot');
    }
    expect((await s.app.request('/', { method: 'POST' })).status).toBe(405);
    expect((await s.app.request('/', { method: 'HEAD' })).status).toBe(200);
  });
});

describe('inline style attributes (E2E-001)', () => {
  it('repeats the hashes the web build allows for style attributes, and nothing else', async () => {
    const csp = (await s.app.request('/announcer')).headers.get('content-security-policy') ?? '';
    expect(csp).toContain(`style-src-attr 'unsafe-hashes' '${ANNOUNCER}'`);
    expect(csp).toContain("style-src 'self';"); // <style> elements and sheets are unchanged
    expect(csp).toContain("script-src 'self' 'sha256-");
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|\*/);
    // a shell without such a directive gets none
    const plain = (await s.app.request('/')).headers.get('content-security-policy') ?? '';
    expect(plain).not.toContain('style-src-attr');
  });

  it('copies only well-formed sha256 tokens from the meta tag', async () => {
    const csp = (await s.app.request('/hostile')).headers.get('content-security-policy') ?? '';
    expect(csp).toContain(
      `style-src-attr 'unsafe-hashes' '${ANNOUNCER}' 'sha256-${'A'.repeat(43)}='`,
    );
    const attr = csp.split('; ').find((d) => d.startsWith('style-src-attr')) ?? '';
    expect(attr).not.toMatch(/unsafe-inline|\*|evil|data:|sha256-short/);
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|\*|evil/);
    expect(csp).toContain("script-src 'self' 'sha256-");
    expect(styleAttrHashes('<p>no meta</p>')).toEqual([]);
    expect(styleAttrHashes(meta("style-src 'self'"))).toEqual([]);
    expect(styleAttrHashes(meta(`style-src-attribute '${ANNOUNCER}'`))).toEqual([]);
  });
});

describe('app routes and missing files', () => {
  const SHELL = ['__boot'];

  it('opens pack pages whose last segment holds a version (E2E-002)', async () => {
    for (const p of [
      '/library/decks/rws-1909%401.0.0',
      '/library/spreads/horseshoe-7@1.0.0',
      '/library/decks/RWS-1909%401.0.0-rc.1',
      '/rws-1909@1.0.0',
      '/x.0',
      '/v1.2.3',
      '/foo.',
      '/foo..',
      '/a//b.c',
      '//library//decks//x%401.0.0',
      '/.hidden',
      '/_app',
      '/_app/',
      '/_app/immutable',
    ]) {
      const res = await s.app.request(p);
      expect(res.status, p).toBe(200);
      expect(res.headers.get('content-type'), p).toContain('text/html');
      expect(await res.text(), p).toContain(SHELL[0]);
    }
  });

  it('404s a missing file of a served type, whatever the case or encoding', async () => {
    for (const p of [
      '/missing.js',
      '/MISSING.JS',
      '/nope.Css',
      '/nope.map',
      '/pic.PNG',
      '/pic%2ejpg',
      '/_app/immutable/gone.js',
      '/library/icon.svg',
      '/a%40b.woff2',
      '/manifest.webmanifest.json',
    ]) {
      expect((await s.app.request(p)).status, p).toBe(404);
    }
    // an unknown extension is a route, not a file
    expect((await s.app.request('/data.sqlite')).status).toBe(200);
  });

  it('never leaves the web dir or lists a directory', async () => {
    for (const p of [
      '/..%2fsecret.txt',
      '/%2e%2e/secret.txt',
      '/%2e%2e%2fsecret.txt',
      '/..%252fsecret.txt',
      '/a/..%2f..%2fsecret.txt',
      '/....//secret.txt',
      '/%5c..%5csecret.txt',
      '/secret.txt%00.js',
      '/_app/immutable/',
    ]) {
      const res = await s.app.request(p);
      expect([200, 404], p).toContain(res.status);
      const body = await res.text();
      expect(body, p).not.toContain('TOP SECRET');
      if (res.status === 200) expect(body, p).toContain('__boot');
    }
  });

  it('keeps /api 404s as problem+json, never the shell', async () => {
    for (const p of ['/api/nope', '/api/library/decks/rws-1909%401.0.0', '/api/x.js', '/api/']) {
      const res = await s.app.request(p);
      expect(res.status, p).toBe(404);
      expect(res.headers.get('content-type'), p).toContain('application/problem+json');
      expect(res.headers.get('content-security-policy'), p).toContain("default-src 'none'");
    }
  });
});

describe('configuration', () => {
  const prod = { SESHATLAS_ENV: 'production', SESHATLAS_DATA_DIR: '/tmp/x' };
  it('fails closed in production', () => {
    expect(() => loadConfig(prod)).toThrow(ConfigError);
    expect(() => loadConfig({ ...prod, SESHATLAS_SESSION_SECRET: 'short' })).toThrow(
      /32 characters/,
    );
    expect(() =>
      loadConfig({
        ...prod,
        SESHATLAS_SESSION_SECRET: 'x'.repeat(40),
        SESHATLAS_DEV_PASSPHRASE: 'dev pass 1234',
      }),
    ).toThrow(/development only/);
    expect(loadConfig({ ...prod, SESHATLAS_SESSION_SECRET: 'x'.repeat(40) }).env).toBe(
      'production',
    );
    expect(() => loadConfig({})).toThrow(ConfigError); // unset env means production
  });

  it('names an unreadable secret file instead of crashing with a stack trace', () => {
    for (const file of ['/nonexistent/session_secret', tmpdir()])
      expect(() => loadConfig({ ...prod, SESHATLAS_SESSION_SECRET_FILE: file })).toThrow(
        new RegExp(
          `SESHATLAS_SESSION_SECRET_FILE: cannot read ${file.replace(/\//g, '\\/')} \\((ENOENT|EISDIR)\\)`,
        ),
      );
    expect(() => loadConfig({ ...prod, SESHATLAS_SETUP_TOKEN_FILE: '/nonexistent' })).toThrow(
      ConfigError,
    );
  });

  it('validates values', () => {
    const dev = { SESHATLAS_ENV: 'development' };
    expect(() => loadConfig({ ...dev, SESHATLAS_DEFAULT_TZ: 'Mars/Olympus' })).toThrow(
      /unknown zone/,
    );
    expect(() => loadConfig({ ...dev, SESHATLAS_ALLOWED_ORIGINS: 'http://a/b' })).toThrow(
      /not an origin/,
    );
    expect(() => loadConfig({ ...dev, SESHATLAS_PORT: 'eighty' })).toThrow(/SESHATLAS_PORT/);
    expect(loadConfig({ ...dev, SESHATLAS_LOCALE_CHAIN: 'en, ms' }).localeChain).toEqual([
      'en',
      'ms',
    ]);
  });
});

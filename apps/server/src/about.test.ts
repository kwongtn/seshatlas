// AGPL section 13 surfaces: the licence text, the source link from SESHATLAS_SOURCE_URL, the build copy.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';
import { testServer } from './test/harness.js';

const env = (extra: Record<string, string> = {}) => ({ SESHATLAS_ENV: 'test', ...extra });

describe('SESHATLAS_SOURCE_URL', () => {
  it('is unset by default and accepts an https URL', () => {
    expect(loadConfig(env()).sourceUrl).toBeNull();
    expect(loadConfig(env({ SESHATLAS_SOURCE_URL: '' })).sourceUrl).toBeNull();
    expect(
      loadConfig(env({ SESHATLAS_SOURCE_URL: ' https://git.example.org/me/seshatlas ' })).sourceUrl,
    ).toBe('https://git.example.org/me/seshatlas');
  });

  it.each([
    'http://git.example.org/x',
    'ftp://git.example.org/x',
    'not a url',
    'https://user:pw@git.example.org/x',
  ])('refuses %s at boot', (value) => {
    expect(() => loadConfig(env({ SESHATLAS_SOURCE_URL: value }))).toThrow(/SESHATLAS_SOURCE_URL/);
  });
});

describe('licence and about endpoints', () => {
  it('serves the unaltered AGPL-3.0 text as plain text at /LICENSE', async () => {
    const t = await testServer();
    const res = await t.app.request('/LICENSE');
    await t.close();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^text\/plain/);
    const body = await res.text();
    expect(body).toBe(readFileSync(new URL('../../../LICENSE', import.meta.url), 'utf8'));
    expect(body).toContain('GNU AFFERO GENERAL PUBLIC LICENSE');
    expect(body).toContain('Version 3, 19 November 2007');
    expect(body).toContain(
      '13. Remote Network Interaction; Use with the GNU General Public License.',
    );
  });

  it('GET /api/about is public and reports the licence, the source link and the build', async () => {
    const t = await testServer({ SESHATLAS_SOURCE_URL: 'https://git.example.org/me/seshatlas' });
    const res = await t.app.request('/api/about');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      license: 'AGPL-3.0-or-later',
      license_path: '/LICENSE',
      source_url: 'https://git.example.org/me/seshatlas',
      version: expect.any(String),
    });
    await t.close();
    const bare = await testServer();
    const none = await (await bare.app.request('/api/about')).json();
    expect(none.source_url).toBeNull();
    await bare.close();
  });
});

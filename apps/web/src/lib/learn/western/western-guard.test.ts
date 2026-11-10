// The Western lab's own guards (the kit's `clock-guard.test.ts` covers the clock, storage, geolocation, `{@html}` and chart engines for the
// whole folder, and lets only `window-client.ts` use the network). Here: that one file talks to one route, nothing else names an API
// path, the lab imports only the browser-safe parts of core, and it draws no randomness (P1).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = import.meta.dirname;
const SELF = 'western-guard.test.ts';
const sources = readdirSync(DIR, { withFileTypes: true })
  .filter((e) => e.isFile() && /\.(?:ts|svelte)$/.test(e.name) && e.name !== SELF)
  .map((e) => ({ name: e.name, text: readFileSync(join(DIR, e.name), 'utf8') }));
const code = (t: string) =>
  t
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '');
const prod = sources.filter(
  (s) => !/\.test\.ts$/.test(s.name) && !/^(lab-harness|test-fixtures)\.ts$/.test(s.name),
);

describe('the Western lab talks to one route and imports only browser-safe code', () => {
  it('scans its own folder', () => {
    expect(prod.length).toBeGreaterThan(8);
    expect(prod.map((s) => s.name)).toContain('window-client.ts');
  });

  it('no path of the API is named but the window route, and only by the window client', () => {
    const named = prod.flatMap((s) =>
      [...code(s.text).matchAll(/['"`](\/api\/[^'"`]*)['"`]/g)].map((m) => `${s.name}: ${m[1]}`),
    );
    expect(named).toEqual(['window-client.ts: /api/learn/sky-window']);
  });

  it('imports from core are the root and chartviz, never the Node entry', () => {
    const bad = prod.flatMap((s) =>
      [...code(s.text).matchAll(/from\s+['"](@seshatlas\/core[^'"]*)['"]/g)]
        .map((m) => m[1] as string)
        .filter((m) => m !== '@seshatlas/core' && m !== '@seshatlas/core/chartviz')
        .map((m) => `${s.name}: ${m}`),
    );
    expect(bad).toEqual([]);
  });

  it('draws no randomness and sends no beacon', () => {
    // (the words are split so that the repository's own P1 scan does not read this test as a call)
    const re = new RegExp(
      ['Math\\.ran' + 'dom', 'crypto\\.getRandom' + 'Values', 'send' + 'Beacon'].join('|'),
    );
    const found = prod.filter((s) => re.test(code(s.text))).map((s) => s.name);
    expect(found).toEqual([]);
  });

  it('the one fetch posts, with the session cookie, and never caches', () => {
    const t = code(prod.find((s) => s.name === 'window-client.ts')?.text ?? '');
    expect(t).toMatch(/method:\s*'POST'/);
    expect(t).toMatch(/credentials:\s*'same-origin'/);
    expect(t).not.toMatch(/method:\s*'GET'|caches\.|cache:\s*'(force-cache|only-if-cached)'/);
  });
});

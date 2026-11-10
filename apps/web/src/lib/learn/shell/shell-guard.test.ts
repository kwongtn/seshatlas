// The shell's own guards (plan 8): what it reads is read once, with one GET, into memory, and what it never does is checked by reading
// its sources (a tripwire, like the kit's `clock-guard.test.ts`, which covers the clock, storage, geolocation, `{@html}` and chart engines
// for the whole folder). The shell makes no LLM, export, composer, MCP or entity-write request, never writes the address, and does not
// reach into the labs.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = import.meta.dirname;
const SELF = 'shell-guard.test.ts';
const code = (t: string) =>
  t
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '');
const sources = readdirSync(DIR, { withFileTypes: true })
  .filter((e) => e.isFile() && /\.(?:ts|svelte)$/.test(e.name) && e.name !== SELF)
  .filter((e) => !/\.test\.ts$/.test(e.name))
  .map((e) => ({ name: e.name, text: code(readFileSync(join(DIR, e.name), 'utf8')) }));

describe('the shell reads a stored birth and nothing else', () => {
  it('scans the shell (so the guard cannot pass by finding nothing)', () => {
    expect(sources.map((s) => s.name)).toEqual(
      expect.arrayContaining([
        'LabSwitcher.svelte',
        'LearnShell.svelte',
        'PersonControls.svelte',
        'person.svelte.ts',
        'person.ts',
      ]),
    );
  });

  it('the only API route it names is the GET of one entity, and no route at all is a write', () => {
    const routes = sources.flatMap((s) =>
      [...s.text.matchAll(/['"`](GET|POST|PUT|PATCH|DELETE) \/api\/[^'"`]*['"`]/g)].map(
        (m) => `${s.name}: ${m[0]}`,
      ),
    );
    expect(routes).toEqual([`person.svelte.ts: 'GET /api/entities/:id'`]);
    for (const s of sources) {
      expect(s.text, s.name).not.toMatch(
        /\/api\/learn|\/api\/llm|\/api\/mcp|\/mcp|\/export|\/bundle|composer/i,
      );
      expect(s.text, `${s.name}: no write verb`).not.toMatch(
        /method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]/,
      );
    }
  });

  it('keeps nothing: no Cache Storage, no service worker, no storage of any kind', () => {
    for (const s of sources)
      expect(s.text, s.name).not.toMatch(
        /\bcaches\b|serviceWorker|localStorage|sessionStorage|indexedDB|document\.cookie|\bstorage\.js|\bsettings\.svelte/,
      );
  });

  it('never writes the address: the person is not in the URL, the fragment or the history', () => {
    for (const s of sources)
      expect(s.text, s.name).not.toMatch(
        /replaceState|pushState|history\.|location\.(?:hash|href|search|assign|replace)|\bgoto\b|encodeScene|createFragmentWriter/,
      );
  });

  it('is not part of a lab, and a lab is not part of it', () => {
    for (const s of sources)
      expect(s.text, s.name).not.toMatch(/from\s+['"]\.\.\/(?:western|ziwei|bazi)\//);
    // the labs name the shell only for its types (the birth shapes), never for its store
    for (const lab of ['western', 'ziwei', 'bazi']) {
      const dir = join(DIR, '..', lab);
      for (const e of readdirSync(dir).filter((f) => /\.(?:ts|svelte)$/.test(f))) {
        if (/\.test\.ts$/.test(e)) continue;
        expect(code(readFileSync(join(dir, e), 'utf8')), `${lab}/${e}`).not.toMatch(
          /person\.svelte|PersonControls|learnPerson/,
        );
      }
    }
  });
});

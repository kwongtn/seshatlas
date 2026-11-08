// @vitest-environment node
// The app terms of Beginner mode (ADR-0080): a scan of the sources, so that a typo in a term id cannot ship a dead (i), a
// term nobody placed is a decision written down here, and no text drifts into interpretation (P2).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSafeYaml } from '@seshatlas/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { catalogs } from '../i18n/catalogs.js';
import { loadArea } from '../i18n/index.svelte.js';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const GUIDES = fileURLToPath(new URL('../../../../../packages/packs/guides/', import.meta.url));

function sources(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) sources(path, found);
    else if (/\.(svelte|ts)$/.test(entry.name) && !/\.test\.ts$/.test(entry.name)) found.push(path);
  }
  return found;
}

/** Every `app:<id>` written as a string in the application sources (the catalogs and tests are not placements). */
function placed(): Map<string, string[]> {
  const used = new Map<string, string[]>();
  for (const file of sources(SRC)) {
    // The catalogs hold the texts; the design gallery (development only) shows an unknown term on purpose.
    if (file.includes(join('lib', 'i18n')) || file.includes(join('lib', 'design'))) continue;
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/['"`]app:([a-z][a-z0-9-]*)['"`]/g)) {
      const id = m[1] as string;
      used.set(id, [...(used.get(id) ?? []), file.slice(SRC.length)]);
    }
  }
  return used;
}

/** Terms that exist for the glossary page (M8.1) and are not placed on a screen on purpose, each with the reason. */
const UNPLACED: Record<string, string> = {};

const en = () => catalogs.en as Record<string, string>;
const zh = () => catalogs['zh-CN'] as Record<string, string>;
const catalogIds = () =>
  Object.keys(en())
    .map((k) => /^help\.app\.([a-z][a-z0-9-]*)\.term$/.exec(k)?.[1])
    .filter((id): id is string => !!id);

beforeAll(() => loadArea('help'));

describe('the app terms', () => {
  it('has a term, a short text and Chinese text for every id a screen uses', () => {
    const used = placed();
    expect(used.size, 'the scan finds placements').toBeGreaterThan(0);
    for (const [id, files] of used) {
      for (const part of ['term', 'short']) {
        const key = `help.app.${id}.${part}`;
        expect(en()[key], `${key} (used in ${files[0]})`).toBeTruthy();
        expect(zh()[key], `${key} in zh-CN`).toBeTruthy();
      }
    }
  });

  it('places every term, or says why it is not placed', () => {
    const used = placed();
    const orphans = catalogIds().filter((id) => !used.has(id) && !(id in UNPLACED));
    expect(orphans, 'terms in the catalog that no screen uses').toEqual([]);
    for (const id of Object.keys(UNPLACED))
      expect(catalogIds(), `${id} is listed as unplaced but not in the catalog`).toContain(id);
    for (const id of Object.keys(UNPLACED))
      expect(used.has(id), `${id} is placed, so it is not unplaced`).toBe(false);
  });

  it('keeps every text within its limits, in English and in Chinese', () => {
    for (const id of catalogIds()) {
      for (const [name, catalog] of [
        ['en', en()],
        ['zh-CN', zh()],
      ] as const) {
        const base = `help.app.${id}`;
        expect(catalog[`${base}.term`]?.length, `${name} ${id} term`).toBeGreaterThan(0);
        expect(catalog[`${base}.short`]?.length ?? 0, `${name} ${id} short`).toBeGreaterThan(0);
        expect(
          catalog[`${base}.short`]?.length ?? 0,
          `${name} ${id} short <= 200`,
        ).toBeLessThanOrEqual(200);
        expect(
          catalog[`${base}.body`]?.length ?? 0,
          `${name} ${id} body <= 1200`,
        ).toBeLessThanOrEqual(1200);
        if (`${base}.body` in en())
          expect(catalog[`${base}.body`], `${name} ${id} has a body like English`).toBeTruthy();
      }
    }
  });

  it('explains the app, never a card, a chart or a person (P2)', () => {
    // No reading of anything in the app's voice, and nothing chosen for the person (P1).
    const forbidden =
      /\b(will|should|lucky|unlucky|favou?rable|destiny|fate|your future|predicts?|predicted|signals?|indicates?|good|bad|strong|weak|random(ly)?|tip of the day|suggest(s|ed)?)\b/i;
    for (const id of catalogIds()) {
      const text = ['term', 'short', 'body']
        .map((p) => en()[`help.app.${id}.${p}`] ?? '')
        .join(' ');
      expect(text, id).not.toMatch(forbidden);
    }
  });
});

// The tradition terms of M8.3b (ADR-0084): `<Hint term="tarot:arcana">` and the closed tables of `tradition.ts` name a term of a BUILT-IN guide.
// The ids are read from the guides' YAML here, so a placed id that no guide holds (a typo, a term renamed in a guide) is a failing test and not a
// dead (i) on a screen. The chart guides (ziwei, bazi, western) are placed by the chart pictures' own hook, not by a source string.
const TRADITION = ['tarot', 'lenormand', 'runes', 'playing-cards', 'iching', 'spreads'];

/** Every `<namespace>:<slug>` of a tradition written as a string in the application sources. */
function placedTradition(): Map<string, string[]> {
  const used = new Map<string, string[]>();
  const word = new RegExp(`['"\`](?:${TRADITION.join('|')}):[a-z][a-z0-9-]*['"\`]`, 'g');
  for (const file of sources(SRC)) {
    if (file.includes(join('lib', 'i18n')) || file.includes(join('lib', 'design'))) continue;
    if (file.startsWith(join(SRC, 'test'))) continue; // fixtures of the tests are not screens
    for (const m of readFileSync(file, 'utf8').matchAll(word)) {
      const id = m[0].slice(1, -1);
      used.set(id, [...(used.get(id) ?? []), file.slice(SRC.length)]);
    }
  }
  return used;
}

interface GuideTerm {
  term?: unknown;
  short?: unknown;
}
/** `terms/<locale>.yaml` of every built-in guide, merged: id to the term as written. */
function builtinTerms(locale: string): Map<string, GuideTerm> {
  const out = new Map<string, GuideTerm>();
  for (const dir of readdirSync(GUIDES, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const file = join(GUIDES, dir.name, 'terms', `${locale}.yaml`);
    const parsed = parseSafeYaml(readFileSync(file, 'utf8'), file);
    if (!parsed.ok) throw new Error(`${file} does not parse`);
    const terms = (parsed.value as { terms?: Record<string, GuideTerm> }).terms ?? {};
    for (const [id, term] of Object.entries(terms)) out.set(id, term);
  }
  return out;
}

describe('the tradition terms placed on screens', () => {
  it('finds the placements (so that an empty scan cannot pass)', () => {
    expect(placedTradition().size).toBeGreaterThanOrEqual(20);
  });

  it('names only terms a built-in guide holds, with English and Chinese text (no dead (i))', () => {
    const used = placedTradition();
    for (const locale of ['en', 'zh-CN']) {
      const held = builtinTerms(locale);
      for (const [id, files] of used) {
        const term = held.get(id);
        expect(
          term,
          `${id} (placed in ${files[0]}) is not in a built-in guide in ${locale}`,
        ).toBeTruthy();
        expect(String(term?.term ?? '').length, `${id} ${locale} term`).toBeGreaterThan(0);
        expect(String(term?.short ?? '').length, `${id} ${locale} short`).toBeGreaterThan(0);
      }
    }
  });
});

import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import {
  ACCEPT,
  checkTarget,
  dockerIgnored,
  envHint,
  GLYPHS,
  isPng,
  main,
  parseArgs,
  renderManifest,
  SETS,
  // @ts-expect-error plain .mjs without types
} from './glyph-set-mayankin.mjs';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('mayankin plugin generator: the mapping', () => {
  it('maps exactly the 20 glyph keys of the pack, in position order', () => {
    const pack = parse(read('../packages/packs/methods/mesoamerican-default/day-signs.yaml'));
    expect(GLYPHS.map((g: { key: string }) => g.key)).toEqual(
      pack.tables.default.maya.map((s: { glyph: string }) => s.glyph),
    );
    expect(GLYPHS).toHaveLength(20);
  });

  it('gives 20 distinct safe file names and 20 distinct mayankin.com URLs per sprite set', () => {
    expect(new Set(GLYPHS.map((g: { file: string }) => g.file)).size).toBe(20);
    for (const g of GLYPHS) expect(g.file).toMatch(/^[a-z0-9][a-z0-9._-]{0,63}$/);
    for (const k of ['A', 'B'] as const) {
      const urls = GLYPHS.map((g: unknown) => SETS[k].url(g));
      expect(new Set(urls).size).toBe(20);
      for (const u of urls) expect(u).toMatch(/^https:\/\/mayankin\.com\/wp-content\/.+\.png$/);
    }
    expect(SETS.B.url(GLYPHS[0])).toMatch(/\/01-mayankin-.*-red-dragon-glyph\.png$/);
    expect(SETS.B.url(GLYPHS[19])).toMatch(/\/20-mayankin-.*-yellow-sun-glyph\.png$/);
  });
});

describe('mayankin plugin generator: the manifest', () => {
  it('is a valid glyph-set manifest within the documented caps', () => {
    const m = parse(renderManifest());
    expect(m.id).toBe('mayankin');
    expect(m.id).toMatch(/^[a-z][a-z0-9-]{0,39}$/);
    expect(m.name.length).toBeLessThanOrEqual(120);
    expect(m.licence.length).toBeLessThanOrEqual(200);
    expect(m.licence).toContain('All rights reserved');
    expect(m.attribution.length).toBeLessThanOrEqual(500);
    expect(m.source.length).toBeLessThanOrEqual(300);
    expect([m.adapter, m.kind, m.monochrome]).toEqual(['mesoamerican', 'tzolkin-day-signs', false]);
    expect(Object.keys(m.glyphs)).toEqual(GLYPHS.map((g: { key: string }) => g.key));
    for (const f of Object.values(m.glyphs)) expect(f).toMatch(/^[a-z0-9][a-z0-9._-]{0,63}\.png$/);
  });
});

describe('mayankin plugin generator: arguments', () => {
  it('defaults to a dry run on sprite set B', () => {
    expect(parseArgs([])).toMatchObject({
      out: null,
      set: 'B',
      writeManifest: false,
      fetch: false,
    });
  });
  it('refuses --fetch without the accept flag, the accept flag alone, unknown flags and bad values', () => {
    expect(() => parseArgs(['--fetch'])).toThrow(/needs --i-accept/);
    expect(() => parseArgs([ACCEPT])).toThrow(/only goes with --fetch/);
    expect(() => parseArgs(['--fetch', '--i-accept-the-site-terms'])).toThrow(/unknown argument/);
    expect(() => parseArgs(['--set', 'C'])).toThrow(/A or B/);
    expect(() => parseArgs(['--out'])).toThrow(/needs a value/);
    expect(() => parseArgs(['--bogus'])).toThrow(/unknown argument/);
  });
  it('takes the accept flag together with --fetch', () => {
    expect(parseArgs(['--fetch', ACCEPT, '--set', 'A'])).toMatchObject({
      fetch: true,
      accept: true,
      set: 'A',
    });
  });
});

describe('mayankin plugin generator: guards', () => {
  it('detects CI and Docker hints', () => {
    expect(envHint({})).toBeNull();
    expect(envHint({ CI: 'false' })).toBeNull();
    expect(envHint({ CI: 'true' })).toBe('CI');
    expect(envHint({ DOCKER: '1' })).toBe('DOCKER');
    expect(envHint({}, true)).toBe('/.dockerenv');
  });
  it('knows a PNG by its magic bytes', () => {
    expect(isPng(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe(true);
    expect(isPng(Buffer.from('<html>not a png</html>'))).toBe(false);
  });
  it('matches dockerignore patterns the way a build does (parents, **, negation)', () => {
    expect(dockerIgnored('**/glyph-sets/mayankin/', 'a/b/glyph-sets/mayankin/x.png')).toBe(true);
    expect(dockerIgnored('/glyph-sets/', 'glyph-sets/mayankin/x.png')).toBe(true);
    expect(dockerIgnored('/glyph-sets/', 'apps/glyph-sets/mayankin/x.png')).toBe(false);
    expect(dockerIgnored('.data\n!.data/keep', '.data/keep')).toBe(false);
    expect(dockerIgnored('# c\n\n*.sqlite', 'db.sqlite')).toBe(true);
  });
  it('the real ignore files exclude the default target; git ignores the patterns', () => {
    const probe = '.data/glyph-sets/mayankin/imix.png';
    expect(dockerIgnored(read('../.dockerignore'), probe)).toBe(true);
    expect(dockerIgnored(read('../deploy/Dockerfile.dockerignore'), probe)).toBe(true);
    for (const p of ['glyph-sets/mayankin/imix.png', 'apps/x/glyph-sets/mayankin/imix.png']) {
      expect(dockerIgnored(read('../.dockerignore'), p)).toBe(true);
    }
    const gi = read('../.gitignore');
    expect(gi).toContain('\n/glyph-sets/\n');
    expect(gi).toContain('\n**/glyph-sets/mayankin/\n');
    // the Dockerfile's own inputs must not match the new patterns
    expect(
      dockerIgnored(
        read('../.dockerignore'),
        'apps/web/static/glyphs/mesoamerican-daysign/set.yaml',
      ),
    ).toBe(false);
  });
  it('accepts a folder outside the repository and refuses an in-repo folder git does not ignore', () => {
    expect(checkTarget(join(mkdtempSync(join(tmpdir(), 'glyph-')), 'mayankin')).ok).toBe(true);
    expect(checkTarget(join(tmpdir(), 'not-mayankin')).ok).toBe(false);
    const r = checkTarget(new URL('./glyph-tmp-unignored/mayankin', import.meta.url).pathname);
    expect(r.ok).toBe(false);
  });
});

describe('mayankin plugin generator: main never fetches by accident', () => {
  afterEach(() => vi.restoreAllMocks());
  it('--fetch in a CI environment refuses before any request or write', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = join(mkdtempSync(join(tmpdir(), 'glyph-')), 'mayankin');
    expect(await main(['--fetch', ACCEPT, '--out', out], { CI: 'true' })).toBe(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(existsSync(out)).toBe(false);
    vi.unstubAllGlobals();
  });
  it('a dry run writes nothing and a bad flag exits 2', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = join(mkdtempSync(join(tmpdir(), 'glyph-')), 'mayankin');
    expect(await main(['--out', out], {})).toBe(0);
    expect(existsSync(out)).toBe(false);
    expect(await main(['--fetch'], {})).toBe(2);
  });
});

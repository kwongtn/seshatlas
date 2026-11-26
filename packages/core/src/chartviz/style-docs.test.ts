// The worked example in docs/CHART-STYLE-PACKS.md is real: it is the fixture pack, it loads like an installed pack, and the
// parameters and labels the guide names are the ones the validator knows.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePack } from '../packs/pack.js';
import type { LoadedMethod } from '../packs/types.js';
import { GLYPH_KEYS } from './glyphs.js';
import { LABEL_KEYS, LAYOUT_SPEC, parseChartStyle } from './style.js';
import { WESTERN_LAYERS } from './western-layers.js';

const REPO = join(import.meta.dirname, '../../../..');
const doc = readFileSync(join(REPO, 'docs/CHART-STYLE-PACKS.md'), 'utf8');
const fixture = join(REPO, 'fixtures/packs/valid/chart-style-example');

const examples = (): Map<string, string> => {
  const files = new Map<string, string>();
  for (const m of doc.matchAll(/```yaml\n# example-pack: chart-style \/ (\S+)\n([\s\S]*?)```/g))
    files.set(m[1] ?? '', m[2] ?? '');
  return files;
};

describe('docs/CHART-STYLE-PACKS.md', () => {
  it('has every example block, and each is the fixture pack file for file', () => {
    const files = examples();
    expect([...files.keys()].sort()).toEqual([
      'glyphs.yaml',
      'labels.yaml',
      'layout.yaml',
      'method.yaml',
      'palette.yaml',
    ]);
    for (const [name, text] of files)
      expect(text, name).toBe(readFileSync(join(fixture, name), 'utf8'));
  });

  it('loads like an installed pack, with no finding, and every part is there', () => {
    const r = parsePack(examples());
    expect(r.ok && r.warnings).toEqual([]);
    const method = r.ok ? r.packs.find((p): p is LoadedMethod => p.kind === 'method') : undefined;
    expect(method?.manifest.adapter).toBe('chart-style');
    const { parts, problems } = parseChartStyle(method?.data ?? {});
    expect(problems).toEqual([]);
    expect(Object.keys(parts).sort()).toEqual(['glyphs', 'labels', 'layout', 'palette']);
  });

  it('names every layout parameter the validator knows, and no other', () => {
    const named = new Set(
      [...doc.matchAll(/^\| `([^|]+)` \|/gm)].flatMap((m) =>
        (m[1] ?? '')
          .split('`, `')
          .flatMap((k) =>
            k.includes('<kind>')
              ? ['conjunction', 'sextile', 'square', 'trine', 'opposition', 'minor'].map((x) =>
                  k.replace('<kind>', x),
                )
              : k.includes('<layer>')
                ? WESTERN_LAYERS.map((x) => k.replace('<layer>', x))
                : [k],
          ),
      ),
    );
    // (The table of files has rows of the same shape.)
    expect([...named].filter((k) => !k.endsWith('.yaml')).sort()).toEqual(
      Object.keys(LAYOUT_SPEC).sort(),
    );
  });

  it('names the label and glyph keys it lists, and the contrast numbers of the validator', () => {
    for (const k of [
      'western.asc',
      'western.mc',
      'western.retrograde',
      'ziwei.soul_mark',
      'bazi.luck',
      'bazi.position.hour',
      'vedic.graha.rahu',
    ])
      expect(LABEL_KEYS).toContain(k);
    expect(doc).toContain('`vedic.graha.rahu`');
    for (const k of ['sign.aries', 'body.vesta', 'aspect.quincunx', 'mark.retrograde'])
      expect(GLYPH_KEYS).toContain(k);
    expect(doc).toContain('**4.5:1**');
    expect(doc).toContain('**3:1**');
    expect(doc).toContain('at most **128 glyphs**');
    expect(doc).toContain('**20 locales**');
  });
});

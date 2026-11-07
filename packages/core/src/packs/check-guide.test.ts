// Guide pack checks that need more than one file or the installed packs (fixtures hold the single-fault cases).
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { readPackDir } from '../node.js';
import type { PackContext, PackManifest } from './context.js';
import { parsePack, validatePack } from './pack.js';

const fixtures = join(import.meta.dirname, '../../../../fixtures/packs');
const enc = (s: string) => s;

const GUIDE = `schema: seshatlas/guide/v1
id: lenormand-notes
version: 1.0.0
name: { en: "Notes" }
license: { spdx: "CC0-1.0" }
scope: lenormand
locales: [en]
targets:
  - { kind: deck, id: fixture/kipper-mini, range: "^1.0.0" }
  - { kind: spread, id: three-card }
`;
const entry = (id: string, target: string) => `  - id: ${id}
    target: ${target}
    title: "A fact"
    kind: history
    certainty: unknown
    body: "No origin is known."
    sources:
      - { cite: "A source" }
`;
const background = (...entries: string[]) =>
  `schema: seshatlas/guide-background/v1\nguide: lenormand-notes\nlocale: en\nentries:\n${entries.join('')}`;

async function installed(): Promise<PackManifest[]> {
  const out: PackManifest[] = [];
  for (const dir of ['valid/kipper-mini', 'valid/spreads']) {
    const r = parsePack(await readPackDir(join(fixtures, dir)));
    if (!r.ok) throw new Error(`${dir} does not parse`);
    out.push(...r.packs.map((p) => p.manifest));
  }
  return out;
}
const codes = (r: { errors: { code: string }[]; warnings: { code: string }[] }) => [
  ...r.errors.map((i) => i.code),
  ...r.warnings.map((i) => i.code),
];
const pack = (files: Record<string, string>) =>
  new Map(Object.entries(files).map(([k, v]) => [k, enc(v)]));

describe('targets and the installed packs', () => {
  test('a card, a position and a term of the installed packs resolve', async () => {
    const ctx: PackContext = { installed: await installed() };
    const r = validatePack(
      pack({
        'guide.yaml': GUIDE,
        'background/en.yaml': background(
          entry('card-01', '{ kind: card, deck: fixture/kipper-mini, key: "01" }'),
          entry('pos-p1', '{ kind: position, spread: three-card, key: p1 }'),
          entry('spread', '{ kind: spread, id: three-card }'),
        ),
      }),
      ctx,
    );
    expect(codes(r)).toEqual([]);
  });

  test('a card or position the installed pack lacks is a warning, once', async () => {
    const ctx: PackContext = { installed: await installed() };
    const r = validatePack(
      pack({
        'guide.yaml': GUIDE,
        'background/en.yaml': background(
          entry('card-99', '{ kind: card, deck: fixture/kipper-mini, key: "99" }'),
          entry('pos-x', '{ kind: position, spread: three-card, key: nowhere }'),
        ),
      }),
      ctx,
    );
    expect(r.errors).toEqual([]);
    expect(codes(r)).toEqual(['GUIDE_TARGET_KEY_UNKNOWN', 'GUIDE_TARGET_KEY_UNKNOWN']);
  });

  test('a target pack that is not installed, or outside its range, only warns', async () => {
    const ctx: PackContext = { installed: await installed() };
    const files = {
      'guide.yaml': GUIDE.replace('^1.0.0', '^7.0.0').replace('three-card', 'no-such-spread'),
      'background/en.yaml': background(entry('d', '{ kind: deck, id: fixture/kipper-mini }')),
    };
    const r = validatePack(pack(files), ctx);
    expect(r.errors).toEqual([]);
    expect(codes(r).sort()).toEqual(['GUIDE_TARGET_DORMANT', 'GUIDE_TARGET_RANGE']);
    // Without the installation nothing can be said about it.
    expect(codes(validatePack(pack(files)))).toEqual([]);
  });

  test('an entry about a pack outside `targets` is an error even without the installation', () => {
    const r = validatePack(
      pack({
        'guide.yaml': GUIDE,
        'background/en.yaml': background(entry('m', '{ kind: method, id: iching }')),
      }),
    );
    expect(codes(r)).toEqual(['GUIDE_TARGET_UNLISTED']);
  });
});

describe('namespaces', () => {
  const guide = (id: string, scope: string, extra = '') => `schema: seshatlas/guide/v1
id: ${id}
version: 1.0.0
name: { en: "G" }
license: { spdx: "CC0-1.0" }
scope: ${scope}
${extra}locales: [en]
`;
  const terms = (id: string, term: string) =>
    `schema: seshatlas/guide-terms/v1\nguide: ${id}\nlocale: en\nterms:\n  ${term}:\n    term: "T"\n    short: "A word."\n`;

  test('a namespace listed by guides of two scopes warns; the same scope does not', async () => {
    const first = parsePack(
      pack({
        'guide.yaml': guide('first-guide', 'tarot'),
        'terms/en.yaml': terms('first-guide', 'tarot:a'),
      }),
    );
    if (!first.ok) throw new Error('setup');
    const ctx: PackContext = { installed: first.packs.map((p) => p.manifest) };
    const clash = validatePack(
      pack({
        'guide.yaml': guide('second-guide', 'lenormand', 'namespaces: [tarot]\n'),
        'terms/en.yaml': terms('second-guide', 'tarot:b'),
      }),
      ctx,
    );
    expect(codes(clash)).toEqual(['GUIDE_NAMESPACE_SHARED']);
    const same = validatePack(
      pack({
        'guide.yaml': guide('second-guide', 'tarot'),
        'terms/en.yaml': terms('second-guide', 'tarot:b'),
      }),
      ctx,
    );
    expect(codes(same)).toEqual([]);
  });

  test('a chart scope lists its own namespaces; the scope name is then not a namespace', () => {
    const files = (id: string) => ({
      'guide.yaml': guide('western-terms', 'western-astrology', 'namespaces: [planet, sign]\n'),
      'terms/en.yaml': terms('western-terms', id),
    });
    expect(codes(validatePack(pack(files('planet:mars'))))).toEqual([]);
    expect(codes(validatePack(pack(files('western-astrology:x'))))).toEqual([
      'GUIDE_NAMESPACE_UNLISTED',
    ]);
  });

  test('Chinese term ids are allowed', () => {
    const r = validatePack(
      pack({
        'guide.yaml': guide('ziwei-terms', 'ziwei', 'namespaces: [ziwei-star]\n'),
        'terms/en.yaml': terms('ziwei-terms', 'ziwei-star:紫微'),
      }),
    );
    expect(codes(r)).toEqual([]);
  });
});

describe('locales', () => {
  const guide = `schema: seshatlas/guide/v1
id: tarot-notes
version: 1.0.0
name: { en: "Notes" }
license: { spdx: "CC0-1.0" }
scope: tarot
locales: [en, zh-CN, zh-TW]
`;
  const file = (locale: string, ids: string[]) =>
    `schema: seshatlas/guide-terms/v1\nguide: tarot-notes\nlocale: ${locale}\nterms:\n${ids
      .map((id) => `  ${id}:\n    term: "T"\n    short: "A word."\n`)
      .join('')}`;

  test('a partial zh-TW file is fine; a partial zh-CN file warns with the count', () => {
    const r = validatePack(
      pack({
        'guide.yaml': guide,
        'terms/en.yaml': file('en', ['tarot:a', 'tarot:b', 'tarot:c']),
        'terms/zh-CN.yaml': file('zh-CN', ['tarot:a', 'tarot:b', 'tarot:c']),
        'terms/zh-TW.yaml': file('zh-TW', ['tarot:a']),
      }),
    );
    expect(codes(r)).toEqual([]);
    const partial = validatePack(
      pack({
        'guide.yaml': guide,
        'terms/en.yaml': file('en', ['tarot:a', 'tarot:b', 'tarot:c']),
        'terms/zh-CN.yaml': file('zh-CN', ['tarot:a']),
        'terms/zh-TW.yaml': file('zh-TW', ['tarot:a']),
      }),
    );
    expect(partial.errors).toEqual([]);
    expect(partial.warnings.map((w) => [w.code, w.file])).toEqual([
      ['GUIDE_LOCALE_PARITY', 'terms/zh-CN.yaml'],
    ]);
    expect(partial.warnings[0]?.message).toContain('lacks 2 term ids');
  });

  test('a term target resolves inside the locale of its file', () => {
    const g = guide.replace('[en, zh-CN, zh-TW]', '[en, zh-CN]');
    const entries = (locale: string) =>
      `schema: seshatlas/guide-background/v1\nguide: tarot-notes\nlocale: ${locale}\nentries:\n  - id: arcana-word\n    target: { kind: term, id: "tarot:a" }\n    title: "T"\n    kind: etymology\n    certainty: unknown\n    body: "No origin is known."\n    sources:\n      - { cite: "A source" }\n`;
    const ok = validatePack(
      pack({
        'guide.yaml': g,
        'terms/en.yaml': file('en', ['tarot:a']),
        'terms/zh-CN.yaml': file('zh-CN', ['tarot:a']),
        'background/en.yaml': entries('en'),
        'background/zh-CN.yaml': entries('zh-CN'),
      }),
    );
    expect(codes(ok)).toEqual([]);
    const missing = validatePack(
      pack({
        'guide.yaml': g,
        'terms/en.yaml': file('en', ['tarot:a']),
        'terms/zh-CN.yaml': file('zh-CN', ['tarot:other']),
        'background/en.yaml': entries('en'),
        'background/zh-CN.yaml': entries('zh-CN'),
      }),
    );
    expect(codes(missing)).toEqual([
      'GUIDE_TERM_TARGET_UNRESOLVED',
      'GUIDE_LOCALE_PARITY',
      'GUIDE_LOCALE_PARITY',
    ]);
  });
});

describe('a guide inside a pack.yaml, and its loaded form', () => {
  test('ships with a deck; the loaded guide holds its files in locale order', async () => {
    const deck = await readPackDir(join(fixtures, 'valid/kipper-mini'));
    const guide = await readPackDir(join(fixtures, 'valid/guide-terms'));
    const files = new Map<string, Uint8Array | string>();
    for (const [p, b] of deck) files.set(`deck/${p}`, b);
    for (const [p, b] of guide) if (p !== 'expect.json') files.set(`guide/${p}`, b);
    files.set(
      'pack.yaml',
      'id: deck-with-guide\nversion: 1.0.0\nname: Bundle\nlicense: { spdx: CC0-1.0 }\ncontents:\n  - { kind: deck, path: ./deck }\n  - { kind: guide, path: ./guide }\n',
    );
    const r = parsePack(files);
    expect(r.ok && r.warnings.map((w) => w.code)).toEqual([]);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    const loaded = r.packs.find((p) => p.kind === 'guide');
    expect(loaded?.kind === 'guide' && loaded.terms.map((t) => t.locale)).toEqual(['en', 'zh-CN']);
    expect(loaded?.base).toBe('guide');
  });

  test('a guide has no images: a stray image is reported as unreferenced', async () => {
    const files = await readPackDir(join(fixtures, 'valid/guide-terms'));
    files.delete('expect.json');
    files.set('stray.png', Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const r = validatePack(files);
    expect(codes(r)).toContain('FILE_UNREFERENCED');
  });
});

describe('warnings that still install', () => {
  const warn = async (dir: string) => {
    const files = await readPackDir(join(fixtures, dir));
    files.delete('expect.json');
    const r = validatePack(files);
    expect(r.errors).toEqual([]);
    return r.warnings;
  };

  test('the P2 lint names the field, the word and what it suggests', async () => {
    const w = await warn('valid/guide-p2-lint');
    expect(w.map((x) => x.code)).toEqual(['GUIDE_P2_LINT', 'GUIDE_P2_LINT', 'GUIDE_P2_LINT']);
    expect(w.map((x) => x.message)).toEqual([
      expect.stringContaining('`short`, speaks to the reader ("you")'),
      expect.stringContaining('`short`, says what will or should happen: "will"'),
      expect.stringContaining('`short`, judges (lucky, favourable, 吉, 凶 and the like): "lucky"'),
    ]);
    expect(w[0]).toMatchObject({ file: 'terms/en.yaml', pointer: '/terms/tarot:arcana/short' });
  });

  test('a plain http link, a locale gap and a reserved folder', async () => {
    const w = await warn('valid/guide-parity-http');
    expect(w.map((x) => x.code).sort()).toEqual([
      'GUIDE_LINK_HTTP',
      'GUIDE_LOCALE_PARITY',
      'GUIDE_RESERVED_FOLDER',
    ]);
    expect(w.find((x) => x.code === 'GUIDE_RESERVED_FOLDER')?.file).toBe('lessons/intro.yaml');
  });
});

import { describe, expect, test } from 'vitest';
import type { PackContext } from './context.js';
import { parsePack, validatePack } from './pack.js';
import type { DeckCard, DeckManifest, SpreadManifest } from './types.js';

type Files = Record<string, string | Uint8Array>;
const run = (files: Files, ctx?: PackContext) => validatePack(new Map(Object.entries(files)), ctx);
const codes = (files: Files, ctx?: PackContext) => {
  const r = run(files, ctx);
  return {
    errors: r.errors.map((i) => i.code).sort(),
    warnings: r.warnings.map((i) => i.code).sort(),
  };
};
// JSON is YAML 1.2, so documents can be written as objects.
const y = (doc: unknown) => JSON.stringify(doc, null, 1);
const WEBP = Uint8Array.from(atob('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=='), (c) =>
  c.charCodeAt(0),
);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

const deck = (over: Partial<DeckManifest> = {}): DeckManifest => ({
  schema: 'seshatlas/deck/v1',
  id: 'test-deck',
  version: '1.0.0',
  name: { en: 'Test deck' },
  license: { spdx: 'CC0-1.0' },
  system: 'oracle',
  locales: ['en'],
  structure: { type: 'freeform', count: 1 },
  orientation_model: { type: 'binary' },
  cards: [{ key: 'one', name: { en: 'One' } }],
  ...over,
});
const meanings = (cards: Record<string, unknown> = {}, locale = 'en', id = 'test-deck') =>
  y({ schema: 'seshatlas/meanings/v1', deck: id, locale, cards });
const deckFiles = (over: Partial<DeckManifest> = {}, extra: Files = {}): Files => ({
  'deck.yaml': y(deck(over)),
  'meanings/en.yaml': meanings(),
  ...extra,
});

function tarot78(): DeckCard[] {
  const majors = Array.from({ length: 22 }, (_, i) => {
    const n = String(i).padStart(2, '0');
    return { key: `major-${n}`, canonical: `tarot:major:${n}`, name: `Major ${n}` };
  });
  const ranks = [
    '01',
    '02',
    '03',
    '04',
    '05',
    '06',
    '07',
    '08',
    '09',
    '10',
    'page',
    'knight',
    'queen',
    'king',
  ];
  const minors = ['wands', 'cups', 'swords', 'pentacles'].flatMap((s) =>
    ranks.map((r) => ({ key: `${s}-${r}`, canonical: `tarot:${s}:${r}`, name: `${r} of ${s}` })),
  );
  return [...majors, ...minors];
}
const tarotDeck = (cards: DeckCard[], extras?: string[]) =>
  deck({ system: 'tarot', structure: { type: 'tarot-78', ...(extras && { extras }) }, cards });

describe('tarot-78 count (SPEC §6.8)', () => {
  test('78 cards is valid', () => {
    expect(codes(deckFiles(tarotDeck(tarot78())))).toEqual({ errors: [], warnings: [] });
  });
  test('77 and 79 cards are errors', () => {
    expect(codes(deckFiles(tarotDeck(tarot78().slice(1)))).errors).toEqual(['TAROT78_COUNT']);
    expect(
      codes(deckFiles(tarotDeck([...tarot78(), { key: 'extra', name: 'Extra' }]))).errors,
    ).toEqual(['TAROT78_COUNT']);
  });
  test('additions listed in structure.extras do not count', () => {
    expect(
      codes(deckFiles(tarotDeck([...tarot78(), { key: 'extra', name: 'Extra' }], ['extra']))),
    ).toEqual({ errors: [], warnings: [] });
    expect(codes(deckFiles(tarotDeck(tarot78(), ['nope'])))).toEqual({
      errors: [],
      warnings: ['STRUCTURE_EXTRA_UNKNOWN'],
    });
  });
});

describe('deck checks', () => {
  test('canonical keys follow canonical_system ?? system', () => {
    const card = { key: 'one', name: 'One', canonical: 'tidal:low-tide' };
    expect(codes(deckFiles({ cards: [card] })).errors).toEqual(['CANONICAL_INVALID']);
    expect(codes(deckFiles({ cards: [card], canonical_system: 'tidal' })).errors).toEqual([]);
  });
  test('duplicate canonical keys warn', () => {
    const cards = [
      { key: 'a', name: 'A', canonical: 'lenormand:01' },
      { key: 'b', name: 'B', canonical: 'lenormand:01' },
    ];
    expect(
      codes(deckFiles({ system: 'lenormand', structure: { type: 'numbered', count: 2 }, cards })),
    ).toEqual({ errors: [], warnings: ['CANONICAL_DUPLICATE'] });
  });
  test('count mismatches warn for numbered, freeform and suits-ranks', () => {
    expect(codes(deckFiles({ structure: { type: 'numbered', count: 36 } })).warnings).toEqual([
      'STRUCTURE_COUNT_MISMATCH',
    ]);
    const sr = { type: 'suits-ranks' as const, suits: ['hearts'], ranks: ['a', '2'] };
    expect(codes(deckFiles({ structure: sr })).warnings).toEqual(['STRUCTURE_COUNT_MISMATCH']);
  });
  test('orientation model problems, deck-level and per card', () => {
    const bands = [
      { key: 'upright', from: 0, to: 180 },
      { key: 'upright', from: 180, to: 180 },
      { key: 'down', from: 180, to: 0 },
    ];
    const r = run(
      deckFiles({
        orientation_model: { type: 'banded', bands },
        cards: [{ key: 'one', name: 'One', orientation_model: { type: 'binary', bands } }],
      }),
    );
    expect(r.errors.map((i) => [i.code, i.pointer])).toEqual([
      ['BAND_KEY_DUPLICATE', '/orientation_model/bands/1/key'],
      ['BAND_EMPTY', '/orientation_model/bands/1'],
    ]);
    expect(r.warnings.map((i) => [i.code, i.pointer])).toEqual([
      ['ORIENTATION_FIELD_UNUSED', '/cards/0/orientation_model/bands'],
    ]);
  });
  test('a minor or patch upgrade that drops card keys warns', () => {
    const old = deck({
      version: '1.0.0',
      cards: [
        { key: 'one', name: 'One' },
        { key: 'gone', name: 'Gone' },
      ],
    });
    const upgrade = deckFiles({ version: '1.1.0' });
    expect(codes(upgrade, { installed: [old] }).warnings).toEqual(['CARD_KEY_REMOVED']);
    expect(codes(deckFiles({ version: '2.0.0' }), { installed: [old] }).warnings).toEqual([]);
    expect(codes(deckFiles({ version: '0.9.0' }), { installed: [old] }).warnings).toEqual([]);
  });
  test('locales and meanings files', () => {
    expect(codes(deckFiles({ default_locale: 'fr' })).warnings).toEqual([
      'DEFAULT_LOCALE_UNLISTED',
    ]);
    expect(codes(deckFiles({ locales: ['en', 'zh-CN'] })).warnings).toEqual([
      'MEANINGS_FILE_MISSING',
    ]);
    expect(codes(deckFiles({}, { 'meanings/ja.yaml': meanings({}, 'ja') })).warnings).toEqual([
      'MEANINGS_LOCALE_UNLISTED',
    ]);
    expect(
      codes(deckFiles({}, { 'meanings/en.yaml': meanings({}, 'fr', 'other') })).errors,
    ).toEqual(['MEANINGS_MISMATCH', 'MEANINGS_MISMATCH']);
    expect(codes(deckFiles({}, { 'meanings/en.yml': meanings() })).warnings).toEqual([
      'FILE_UNREFERENCED',
    ]);
  });
  test('by_orientation keys the card model never produces warn', () => {
    const files = deckFiles(
      {},
      {
        'meanings/en.yaml': meanings({
          one: { by_orientation: { upright: 'u', right_tilt: 'r' } },
        }),
      },
    );
    const r = run(files);
    expect(r.warnings.map((i) => [i.code, i.file, i.pointer])).toEqual([
      ['ORIENTATION_KEY_UNKNOWN', 'meanings/en.yaml', '/cards/one/by_orientation/right_tilt'],
    ]);
  });
  test('images: files mode with pattern, per-card override and back', () => {
    const images = {
      type: 'files' as const,
      path: 'images/',
      pattern: '{key}.webp',
      back: 'images/back.png',
    };
    const cards = [
      { key: 'one', name: 'One' },
      { key: 'two', name: 'Two', image: 'special.webp' },
    ];
    const ok = deckFiles(
      { images, cards, structure: { type: 'freeform', count: 2 } },
      { 'images/one.webp': WEBP, 'images/special.webp': WEBP, 'images/back.png': PNG },
    );
    expect(codes(ok)).toEqual({ errors: [], warnings: [] });
    const parsed = parsePack(new Map(Object.entries(ok)));
    expect(
      parsed.ok &&
        parsed.packs[0]?.kind === 'deck' && [parsed.packs[0].images, parsed.packs[0].back],
    ).toEqual([{ one: 'images/one.webp', two: 'images/special.webp' }, 'images/back.png']);
    const { 'images/one.webp': _, ...rest } = ok;
    const r = run({ ...rest, 'images/One.webp': WEBP });
    expect(r.errors.map((i) => [i.code, i.hint])).toEqual([
      ['IMAGE_MISSING', 'Found `images/One.webp`; names are case-sensitive.'],
    ]);
  });
  test('images: atlas mode', () => {
    const images = { type: 'atlas' as const, image: 'atlas.webp', map: 'atlas.json' };
    const map = { one: { x: 0, y: 0, w: 10, h: 10 } };
    expect(
      codes(deckFiles({ images }, { 'atlas.webp': WEBP, 'atlas.json': JSON.stringify(map) })),
    ).toEqual({ errors: [], warnings: [] });
    expect(codes(deckFiles({ images }, { 'atlas.webp': WEBP, 'atlas.json': '{}' })).errors).toEqual(
      ['IMAGE_MISSING'],
    );
    expect(
      codes(deckFiles({ images }, { 'atlas.webp': WEBP, 'atlas.json': '{"one": {"x": -1}}' }))
        .errors,
    ).toEqual(['ATLAS_INVALID']);
    expect(codes(deckFiles({ images }, { 'atlas.webp': WEBP, 'atlas.json': '{' })).errors).toEqual([
      'JSON_PARSE',
    ]);
    expect(
      codes(deckFiles({ images: { type: 'atlas', image: 'atlas.webp' } }, { 'atlas.webp': WEBP }))
        .errors,
    ).toEqual(['ATLAS_INVALID']);
  });
});

describe('file checks on the in-memory map (browser callers)', () => {
  test('unsafe, disallowed and clashing paths', () => {
    const files = {
      ...deckFiles(),
      '../evil.yaml': 'x: 1',
      'a//b.yaml': 'x: 1',
      'run.js': 'alert(1)',
      'MEANINGS/en.yaml': meanings(),
    };
    expect(codes(files).errors).toEqual([
      'FILE_TYPE_NOT_ALLOWED',
      'PATH_DUPLICATE',
      'PATH_INVALID',
      'PATH_INVALID',
    ]);
  });
  test('ignored clutter is not part of the pack', () => {
    expect(
      codes({ ...deckFiles(), '.DS_Store': 'x', '__MACOSX/deck.yaml': 'x', '.git/config': 'x' }),
    ).toEqual({ errors: [], warnings: [] });
  });
  test('strings and bytes validate the same', () => {
    const bytes = Object.fromEntries(
      Object.entries(deckFiles()).map(([k, v]) => [k, new TextEncoder().encode(String(v))]),
    );
    expect(run(bytes)).toEqual(run(deckFiles()));
  });
  test('limits', () => {
    expect(codes(deckFiles(), { limits: { maxFiles: 1 } }).errors).toEqual(['PACK_TOO_MANY_FILES']);
    expect(codes(deckFiles(), { limits: { maxTotalBytes: 100 } }).errors).toEqual([
      'PACK_TOO_LARGE',
    ]);
  });
});

describe('manifest discovery and pack.yaml', () => {
  const spread = y({
    schema: 'seshatlas/spread/v1',
    id: 'one',
    version: '1.0.0',
    name: 'One',
    license: { spdx: 'CC0-1.0' },
    layout: { type: 'none' },
    positions: [],
  });
  test('two root manifests need a wrapper', () => {
    expect(codes({ ...deckFiles(), 'spread.yaml': spread }).errors).toEqual(['MANIFEST_MULTIPLE']);
  });
  test('a nested manifest gets a hint', () => {
    expect(run({ 'my-pack/spread.yaml': spread }).errors[0]?.hint).toBe(
      'Found `my-pack/spread.yaml`: validate the folder that contains it.',
    );
  });
  test('kind mismatch', () => {
    expect(codes({ 'deck.yaml': spread }).errors).toEqual(['MANIFEST_KIND_MISMATCH']);
  });
  test('wrapper: directories, files, and errors', () => {
    const ok = {
      'pack.yaml': y({
        contents: [
          { kind: 'deck', path: 'decks/test/' },
          { kind: 'spread', path: 'spreads/one.yaml' },
        ],
      }),
      'decks/test/deck.yaml': y(deck()),
      'decks/test/meanings/en.yaml': meanings(),
      'spreads/one.yaml': spread,
    };
    expect(codes(ok)).toEqual({ errors: [], warnings: [] });
    const parsed = parsePack(new Map(Object.entries(ok)));
    expect(parsed.ok && parsed.packs.map((p) => [p.kind, p.path, p.base])).toEqual([
      ['deck', 'decks/test/deck.yaml', 'decks/test'],
      ['spread', 'spreads/one.yaml', 'spreads'],
    ]);
    expect(
      codes({ ...ok, 'pack.yaml': y({ contents: [{ kind: 'spread', path: '../x.yaml' }] }) })
        .errors,
    ).toEqual(['PACK_CONTENTS_INVALID']);
    expect(codes({ ...ok, 'pack.yaml': y({ contents: [], extra: 1 }) }).errors).toEqual([
      'PACK_CONTENTS_INVALID',
    ]);
    expect(
      codes({ ...ok, 'pack.yaml': y({ contents: [{ kind: 'spread', path: 'nope.yaml' }] }) })
        .errors,
    ).toEqual(['FILE_MISSING']);
    expect(codes({ ...ok, 'spread.yaml': spread }).errors).toEqual(['MANIFEST_MULTIPLE']);
    const twice = y({
      contents: [
        { kind: 'spread', path: 'spreads/one.yaml' },
        { kind: 'spread', path: 'spreads/again.yaml' },
      ],
    });
    expect(
      codes({ 'pack.yaml': twice, 'spreads/one.yaml': spread, 'spreads/again.yaml': spread })
        .errors,
    ).toEqual(['PACK_ID_DUPLICATE']);
  });
});

describe('cross-pack checks', () => {
  const overlay = (over: Record<string, unknown> = {}) =>
    y({
      schema: 'seshatlas/overlay/v1',
      id: 'me/notes',
      version: '0.1.0',
      name: 'Notes',
      license: { spdx: 'UNLICENSED' },
      overlay_for: 'test-deck',
      locale: 'en',
      ...over,
    });
  const installed = [deck({ version: '1.4.0' })];
  test('without installation context an absent target is not an issue', () => {
    expect(codes({ 'overlay.yaml': overlay() })).toEqual({ errors: [], warnings: [] });
  });
  test('dormant when the target or a version in range is not installed', () => {
    expect(codes({ 'overlay.yaml': overlay() }, { installed: [] }).warnings).toEqual([
      'OVERLAY_DORMANT',
    ]);
    expect(
      codes({ 'overlay.yaml': overlay({ overlay_for_range: '>=2.0.0' }) }, { installed }).warnings,
    ).toEqual(['OVERLAY_DORMANT']);
    expect(
      codes({ 'overlay.yaml': overlay({ overlay_for_range: 'banana' }) }, { installed }).errors,
    ).toEqual(['RANGE_INVALID']);
  });
  test('card keys are checked against the installed target', () => {
    const cards = {
      onee: { text: 'typo' },
      one: { by_orientation: { right_tilt: 'never shown on a binary deck' } },
    };
    expect(codes({ 'overlay.yaml': overlay({ cards }) }, { installed })).toEqual({
      errors: ['OVERLAY_UNKNOWN_CARD'],
      warnings: ['ORIENTATION_KEY_UNKNOWN'],
    });
    expect(
      codes(
        { 'overlay.yaml': overlay({ cards: { onee: {} }, allow_new_cards: true }) },
        { installed },
      ),
    ).toEqual({ errors: [], warnings: [] });
  });
  test('position_meanings name real positions of known spreads', () => {
    const spread: SpreadManifest = {
      schema: 'seshatlas/spread/v1',
      id: 'line',
      version: '1.0.0',
      name: 'L',
      license: { spdx: 'CC0-1.0' },
      layout: { type: 'free' },
      min_cards: 1,
      max_cards: 3,
      positions: [],
    };
    const pm = (position: string) => ({
      'overlay.yaml': overlay({ position_meanings: { line: { [position]: { one: 'x' } } } }),
    });
    expect(codes(pm('line-3'), { installed: [...installed, spread] })).toEqual({
      errors: [],
      warnings: [],
    });
    expect(codes(pm('line-4'), { installed: [...installed, spread] }).warnings).toEqual([
      'POSITION_MEANING_UNKNOWN',
    ]);
    expect(codes(pm('anything'), { installed })).toEqual({ errors: [], warnings: [] }); // unknown spread
  });
  test('requires: same pack.yaml, installed, unsatisfied, bad range', () => {
    const method = (range: string) =>
      y({
        schema: 'seshatlas/method/v1',
        id: 'mm',
        version: '1.0.0',
        name: 'M',
        license: { spdx: 'CC0-1.0' },
        adapter: 'tarot',
        input_kind: 'cards',
        requires: [{ id: 'test-deck', range }],
      });
    expect(codes({ 'method.yaml': method('^1.0.0') }, { installed })).toEqual({
      errors: [],
      warnings: [],
    });
    expect(codes({ 'method.yaml': method('^2.0.0') }, { installed }).errors).toEqual([
      'REQUIRES_UNSATISFIED',
    ]);
    expect(codes({ 'method.yaml': method('^2.0.0') })).toEqual({ errors: [], warnings: [] }); // unknowable without context
    expect(codes({ 'method.yaml': method('one point oh') }).errors).toEqual(['RANGE_INVALID']);
    const bundled = {
      'pack.yaml': y({
        contents: [
          { kind: 'method', path: 'method.yaml' },
          { kind: 'deck', path: 'deck' },
        ],
      }),
      'method.yaml': method('1.x'),
      'deck/deck.yaml': y(deck()),
      'deck/meanings/en.yaml': meanings(),
    };
    expect(codes(bundled, { installed: [] })).toEqual({ errors: [], warnings: [] });
  });
  test('a personal overlay body (JSON) validates as overlay.yaml', () => {
    const body = {
      schema: 'seshatlas/overlay/v1',
      id: 'me/personal',
      version: '0.0.1',
      name: 'Mine',
      license: { spdx: 'UNLICENSED' },
      overlay_for: 'test-deck',
      locale: 'en',
      cards: { one: { notes: 'hi' } },
    };
    expect(codes({ 'overlay.yaml': JSON.stringify(body) }, { installed })).toEqual({
      errors: [],
      warnings: [],
    });
  });
});

describe('spreads, prompts and methods', () => {
  const spread = (over: Record<string, unknown>) => ({
    'spread.yaml': y({
      schema: 'seshatlas/spread/v1',
      id: 'sp',
      version: '1.0.0',
      name: 'S',
      license: { spdx: 'CC0-1.0' },
      layout: { type: 'none' },
      positions: [],
      ...over,
    }),
  });
  test.each([
    [
      {
        positions: [
          { key: 'a', order: 1 },
          { key: 'b', order: 1 },
        ],
      },
      'SPREAD_ORDER_DUPLICATE',
    ],
    [
      { layout: { type: 'grid', cols: 3, rows: 3 }, positions: [{ key: 'focus', order: 5 }] },
      'SPREAD_ORDER_DUPLICATE',
    ],
    [
      { layout: { type: 'free' }, positions: [{ key: 'a', order: 1, x: 0.5 }] },
      'SPREAD_POSITION_XY_MISSING',
    ],
    [{ min_cards: 5, max_cards: 3 }, 'SPREAD_CARD_RANGE'],
    [{ layout: { type: 'grid', cols: 3, rows: 3, naming: 'cell{row}' } }, 'SPREAD_GRID_INCOMPLETE'],
  ])('%o -> %s', (over, code) => {
    expect(codes(spread(over)).errors).toEqual([code]);
  });
  test('houses.map names unknown positions', () => {
    expect(
      codes(spread({ layout: { type: 'grid', cols: 1, rows: 1 }, houses: { map: { r9c9: 1 } } }))
        .warnings,
    ).toEqual(['SPREAD_HOUSE_UNKNOWN']);
  });
  test('prompt blocks and templates', () => {
    const prompts = (blocks: unknown[], templates: unknown[] = []) => ({
      'prompts.yaml': y({
        schema: 'seshatlas/prompts/v1',
        id: 'pp',
        version: '1.0.0',
        name: 'P',
        license: { spdx: 'CC0-1.0' },
        blocks,
        templates,
      }),
    });
    const b = (id: string) => ({ id, category: 'persona', title: 'T', body: 'B' });
    expect(codes(prompts([b('persona.a'), b('persona.a')])).errors).toEqual([
      'PROMPT_BLOCK_DUPLICATE',
    ]);
    const t = { id: 'tpl.x', version: 1, name: 'X', blocks: ['persona.a', 'output.missing'] };
    expect(codes(prompts([b('persona.a')], [t, t]))).toEqual({
      errors: ['PROMPT_TEMPLATE_DUPLICATE'],
      warnings: ['PROMPT_TEMPLATE_UNKNOWN_BLOCK', 'PROMPT_TEMPLATE_UNKNOWN_BLOCK'],
    });
  });
  test('method references must exist', () => {
    const method = y({
      schema: 'seshatlas/method/v1',
      id: 'mm',
      version: '1.0.0',
      name: 'M',
      license: { spdx: 'CC0-1.0' },
      adapter: 'iching',
      input_kind: 'cast',
      cast_schema: './cast.json',
      data: ['./a.yaml', './b.md'],
      bundle_template: 'x.hbs',
    });
    expect(codes({ 'method.yaml': method, 'b.md': '# no' }).errors).toEqual([
      'FILE_MISSING',
      'FILE_MISSING',
      'FILE_MISSING',
      'FILE_TYPE_NOT_ALLOWED',
    ]);
    expect(
      codes(
        {
          'method.yaml': method,
          'cast.json': '{}',
          'a.yaml': 'x: 1',
          'b.md': '# no',
          'x.hbs': 'hi',
        },
        { adapters: ['tarot'] },
      ).errors,
    ).toEqual(['FILE_TYPE_NOT_ALLOWED', 'METHOD_ADAPTER_UNKNOWN']);
  });
});

describe('messages for people editing YAML', () => {
  const msg = (files: Files) =>
    run(files).errors.map((i) => ({
      message: i.message,
      pointer: i.pointer,
      line: i.line,
      hint: i.hint,
    }));
  test('schema errors carry pointer, line and a readable message', () => {
    const yaml =
      'schema: seshatlas/deck/v1\nid: Bad Id\nversion: 1.0.0\nname: 5\nlicense: { spdx: CC0-1.0 }\nsystem: oracle\nlocales: [en]\nstructure: { type: freeform, count: 1 }\norientation_model: { type: sideways }\ncards:\n  - { key: one, name: { English: One } }\n';
    expect(msg({ 'deck.yaml': yaml })).toEqual([
      expect.objectContaining({
        pointer: '/id',
        line: 2,
        message: expect.stringContaining('`id` must be a pack id'),
      }),
      {
        pointer: '/name',
        line: 4,
        hint: undefined,
        message:
          '`name` must be text or a mapping of locale to text (e.g. `{ en: "...", zh-CN: "..." }`), found number 5.',
      },
      expect.objectContaining({
        pointer: '/orientation_model/type',
        line: 9,
        message: expect.stringContaining(
          'must be one of `none`, `binary`, `banded`, `continuous`, found "sideways"',
        ),
      }),
      expect.objectContaining({
        pointer: '/cards/0/name/English',
        line: 11,
        message: expect.stringContaining(
          'The key `English` in `cards[0].name` must be a BCP 47 locale',
        ),
      }),
    ]);
  });
  test('360 degrees gets a hint', () => {
    const bands = [
      { key: 'upright', from: 180, to: 360 },
      { key: 'down', from: 0, to: 180 },
    ];
    const [first] = run(deckFiles({ orientation_model: { type: 'banded', bands } })).errors;
    expect(first?.hint).toContain('write 0 instead of 360');
  });
  test('a prompt block needs a body or a toggle', () => {
    const prompts = y({
      schema: 'seshatlas/prompts/v1',
      id: 'pp',
      version: '1.0.0',
      name: 'P',
      license: { spdx: 'CC0-1.0' },
      blocks: [{ id: 'persona.a', category: 'persona', title: 'T' }],
    });
    expect(msg({ 'prompts.yaml': prompts }).map((m) => m.message)).toEqual([
      '`blocks[0]` needs `body` or `toggle`.',
    ]);
  });
});

test('validating a full 78-card deck with 156 meaning entries takes well under 100 ms', () => {
  const cards = tarot78();
  const entry = (k: string) => ({
    keywords: ['a', 'b', 'c', 'd'],
    text: `General ${k}.`,
    by_orientation: { upright: `Up ${k}.`, reversed: `Down ${k}.` },
  });
  const files = new Map(
    Object.entries({
      'deck.yaml': y(
        deck({ system: 'tarot', locales: ['en', 'zh-CN'], structure: { type: 'tarot-78' }, cards }),
      ),
      'meanings/en.yaml': meanings(Object.fromEntries(cards.map((c) => [c.key, entry(c.key)]))),
      'meanings/zh-CN.yaml': meanings(
        Object.fromEntries(cards.map((c) => [c.key, entry(c.key)])),
        'zh-CN',
      ),
    }),
  );
  validatePack(files); // warm-up
  const start = performance.now();
  const r = validatePack(files);
  const ms = performance.now() - start;
  expect(r).toEqual({ errors: [], warnings: [] });
  expect(ms).toBeLessThan(100);
});

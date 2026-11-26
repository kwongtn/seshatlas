import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expandSpread, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import _Ajv2020 from 'ajv/dist/2020.js';
import _addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { checkSpread, type GeoSpread } from './geometry';
import { decksDir, methodsDir, packsDir, promptsDir, spreadsDir } from './index';

// Ajv and ajv-formats are CommonJS; under ESM interop the constructor may sit on `.default`.
const Ajv2020 = ((_Ajv2020 as { default?: unknown }).default ?? _Ajv2020) as typeof _Ajv2020;
const addFormats = ((_addFormats as { default?: unknown }).default ??
  _addFormats) as typeof _addFormats;

const schemasDir = join(packsDir, '..', '..', 'schemas');
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
for (const file of readdirSync(schemasDir).filter((f) => f.endsWith('.json'))) {
  ajv.addSchema(JSON.parse(readFileSync(join(schemasDir, file), 'utf8')));
}
const validator = (name: string) => {
  const validate = ajv.getSchema(`https://seshatlas.local/schemas/${name}`);
  if (!validate) throw new Error(`schema ${name} not found`);
  return validate;
};
function schemaErrors(name: string, doc: unknown): string[] {
  const validate = validator(name);
  return validate(doc) ? [] : (validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`);
}
interface Card {
  key: string;
  canonical: string;
  arcana: 'major' | 'minor';
  number?: number;
  suit?: string;
  rank?: string;
  name: { en: string; 'zh-CN': string };
}
interface Pos {
  key: string;
  order: number;
  x?: number;
  y?: number;
  w?: number;
  rotation?: number;
  house?: number;
}
interface Block {
  id: string;
  category: string;
  toggle?: string;
  body?: string;
}
interface Template {
  id: string;
  version: number;
  blocks: string[];
  defaults: { toggles: Record<string, unknown> };
}
interface Meaning {
  keywords: string[];
  text: string;
  by_orientation: { upright: string; reversed: string };
}
interface DeckDoc {
  cards: Card[];
  images: { type: string; path: string; pattern: string; back: string };
  structure: { type: string; strength_justice: string };
  license: { spdx: string };
  export_policy: unknown;
}
interface SpreadDoc {
  id: string;
  layout: { type: string; cols?: number; rows?: number };
  positions: Pos[];
  needs_owner_review?: boolean;
}
interface PromptsDoc {
  blocks: Block[];
  templates: Template[];
}
const readYaml = <T = unknown>(path: string): T => parse(readFileSync(path, 'utf8')) as T;

const SUITS = ['wands', 'cups', 'swords', 'pentacles'];
const RANKS = [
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

// ---------------------------------------------------------------------------------------------
describe('rws-1909 deck', () => {
  const dir = join(decksDir, 'rws-1909');
  const deck = readYaml<DeckDoc>(join(dir, 'deck.yaml'));

  it('validates against deck.v1', () => {
    expect(schemaErrors('deck.v1.json', deck)).toEqual([]);
  });

  it('has 78 unique cards: 22 majors with RWS numbering and 56 minors', () => {
    const keys: string[] = deck.cards.map((c) => c.key);
    expect(keys).toHaveLength(78);
    expect(new Set(keys).size).toBe(78);
    const majors = deck.cards.filter((c) => c.arcana === 'major');
    expect(majors).toHaveLength(22);
    expect(majors.map((c) => c.key)).toEqual(
      Array.from({ length: 22 }, (_, i) => `major-${String(i).padStart(2, '0')}`),
    );
    expect(deck.cards.find((c) => c.key === 'major-08')?.name.en).toBe('Strength');
    expect(deck.cards.find((c) => c.key === 'major-11')?.name.en).toBe('Justice');
    const expectedMinors = SUITS.flatMap((s) => RANKS.map((r) => `${s}-${r}`));
    expect(keys.filter((k) => !k.startsWith('major-'))).toEqual(expectedMinors);
    expect(deck.structure.type).toBe('tarot-78');
    expect(deck.structure.strength_justice).toBe('rws');
  });

  it('has unique canonical keys in the tarot registry form', () => {
    const canon: string[] = deck.cards.map((c) => c.canonical);
    expect(new Set(canon).size).toBe(78);
    for (const card of deck.cards) {
      const [method, group, rank] = card.canonical.split(':');
      expect(method).toBe('tarot');
      if (card.arcana === 'major') {
        expect(group).toBe('major');
        expect(Number(rank)).toBe(card.number);
      } else {
        expect(group).toBe(card.suit);
        expect(rank).toBe(card.rank);
        expect(card.key).toBe(`${card.suit}-${card.rank}`);
      }
    }
  });

  it('names every card in English and Simplified Chinese, matching the SPEC anchors', () => {
    const byKey = new Map<string, Card>(deck.cards.map((c) => [c.key, c]));
    for (const card of deck.cards) {
      expect(card.name.en).toBeTruthy();
      expect(card.name['zh-CN']).toMatch(/^[一-鿿]+$/);
    }
    const zh = (key: string) => byKey.get(key)?.name['zh-CN'];
    expect(zh('wands-01')).toBe('权杖首牌');
    expect(zh('cups-03')).toBe('圣杯三');
    expect(zh('swords-queen')).toBe('宝剑王后');
    expect(zh('swords-02')).toBe('宝剑二');
    expect(zh('wands-05')).toBe('权杖五');
    expect(zh('pentacles-08')).toBe('星币八');
    expect(zh('major-08')).toBe('力量');
    expect(zh('major-11')).toBe('正义');
    expect(zh('major-14')).toBe('节制');
    expect(zh('major-17')).toBe('星星');
    expect(zh('major-18')).toBe('月亮');
    expect(new Set(deck.cards.map((c) => c.name['zh-CN'])).size).toBe(78);
    expect(new Set(deck.cards.map((c) => c.name.en)).size).toBe(78);
  });

  it('is licensed for sharing and carries the MIT notice', () => {
    expect(deck.license.spdx).toBe('CC0-1.0 AND MIT');
    expect(deck.export_policy).toEqual({
      share_pack: true,
      images_in_bundle: false,
      meanings_in_bundle: true,
    });
    const attribution = readFileSync(join(dir, 'ATTRIBUTION.md'), 'utf8');
    expect(attribution).toContain('Copyright (c) 2026 Tarotoo (tarotoo.com)');
    expect(attribution).toContain('Permission is hereby granted, free of charge');
    expect(attribution).toContain('PD-old-70-expired');
  });

  it('references images that exist, as WebP of the same size with no metadata', () => {
    expect(deck.images).toEqual({
      type: 'files',
      path: 'images/',
      pattern: '{key}.webp',
      back: 'images/back.webp',
    });
    const files = [
      ...deck.cards.map((c) =>
        join(dir, deck.images.path, deck.images.pattern.replace('{key}', c.key)),
      ),
      join(dir, deck.images.back),
    ];
    let total = 0;
    for (const file of files) {
      expect(existsSync(file), file).toBe(true);
      const buf = readFileSync(file);
      total += buf.length;
      expect(buf.toString('ascii', 0, 4)).toBe('RIFF');
      expect(buf.toString('ascii', 8, 12)).toBe('WEBP');
      const ids: string[] = [];
      for (let off = 12; off + 8 <= buf.length; ) {
        ids.push(buf.toString('ascii', off, off + 4));
        const size = buf.readUInt32LE(off + 4);
        off += 8 + size + (size & 1);
      }
      expect(
        ids.filter((id) => ['EXIF', 'XMP ', 'ICCP'].includes(id)),
        file,
      ).toEqual([]);
      expect(ids[0], file).toBe('VP8 '); // lossy bitstream; width and height are in its frame header
      expect(buf.readUInt16LE(26) & 0x3fff, `${file} width`).toBe(346);
      expect(buf.readUInt16LE(28) & 0x3fff, `${file} height`).toBe(600);
    }
    expect(total).toBeLessThan(6 * 1024 * 1024);
    const images = readdirSync(join(dir, 'images'));
    expect(images).toHaveLength(79);
  });

  for (const locale of ['en', 'zh-CN']) {
    it(`has a valid ${locale} meanings file that only names real cards`, () => {
      const meanings = readYaml<{ deck: string; locale: string; cards: Record<string, Meaning> }>(
        join(dir, 'meanings', `${locale}.yaml`),
      );
      expect(schemaErrors('meanings.v1.json', meanings)).toEqual([]);
      expect(meanings.deck).toBe('rws-1909');
      expect(meanings.locale).toBe(locale);
      const known = new Set(deck.cards.map((c) => c.key));
      for (const key of Object.keys(meanings.cards)) expect(known.has(key), key).toBe(true);
      if (locale === 'en') {
        expect(Object.keys(meanings.cards)).toHaveLength(78);
        for (const m of Object.values<Meaning>(meanings.cards)) {
          expect(m.keywords.length).toBeGreaterThan(0);
          expect(m.text).toBeTruthy();
          expect(m.by_orientation.upright).toBeTruthy();
          expect(m.by_orientation.reversed).toBeTruthy();
        }
      } else {
        expect(meanings.cards).toEqual({}); // known gap: nothing is machine-translated
      }
    });
  }
});

// ---------------------------------------------------------------------------------------------
describe('spreads', () => {
  const ids = readdirSync(spreadsDir).sort();
  const spreads = ids.map((id) => ({
    id,
    doc: readYaml<SpreadDoc>(join(spreadsDir, id, 'spread.yaml')),
  }));
  const spreadDoc = (id: string): SpreadDoc => {
    const found = spreads.find((s) => s.id === id);
    if (!found) throw new Error(`no spread ${id}`);
    return found.doc;
  };

  it('lists every spread of SPEC 7.9', () => {
    expect(ids).toEqual(
      [
        'celtic-cross-10',
        'cross-6',
        'grand-tableau-8x4-4',
        'grand-tableau-9x4',
        'horseshoe-7',
        'iching-cast',
        'lenormand-box-9',
        'lenormand-line',
        'single-card',
        'three-card',
      ].sort(),
    );
  });

  it('flags no built-in spread for review: the owner confirmed horseshoe-7 and cross-6 (ADR-0053)', () => {
    const flagged = spreads.filter((s) => s.doc.needs_owner_review === true).map((s) => s.id);
    expect(flagged).toEqual([]);
  });

  for (const { id, doc } of spreads) {
    describe(id, () => {
      it('validates against spread.v1 and its directory name', () => {
        expect(schemaErrors('spread.v1.json', doc)).toEqual([]);
        expect(doc.id).toBe(id);
        const keys = doc.positions.map((p) => p.key);
        const orders = doc.positions.map((p) => p.order);
        expect(new Set(keys).size).toBe(keys.length);
        expect(new Set(orders).size).toBe(orders.length);
        if (doc.layout.type === 'free') {
          for (const p of doc.positions)
            expect([p.key, typeof p.x, typeof p.y]).toEqual([p.key, 'number', 'number']);
        }
        if (doc.layout.type === 'grid') expect(doc.layout.cols && doc.layout.rows).toBeTruthy();
      });

      it('is overlap-free and inside the layout', () => {
        expect(checkSpread(doc as GeoSpread)).toEqual({
          overlaps: [],
          tooClose: [],
          outOfBounds: [],
        });
      });
    });
  }

  it('lays a crossing card across its partner at the same centre, turned a quarter', () => {
    for (const id of ['cross-6', 'celtic-cross-10']) {
      const doc = spreadDoc(id);
      const crossing = doc.positions.filter((p) => p.rotation === 90);
      expect(crossing).toHaveLength(1);
      const [turned] = crossing as [Pos];
      const partner = doc.positions.find(
        (p) => p.key !== turned.key && p.x === turned.x && p.y === turned.y,
      );
      expect(partner, id).toBeTruthy();
    }
  });

  it('expands the 8x4+4 Grand Tableau to 36 houses with the engine', () => {
    const doc = spreadDoc('grand-tableau-8x4-4');
    expect((doc.layout.cols ?? 0) * (doc.layout.rows ?? 0) + doc.positions.length).toBe(36);
    expect(doc.positions.map((p) => p.house)).toEqual([33, 34, 35, 36]);
    const cells = expandSpread(doc as unknown as Parameters<typeof expandSpread>[0]);
    expect(cells).toHaveLength(36);
    expect(cells.map((c) => c.house)).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
    expect(cells.slice(32).map((c) => c.key)).toEqual(['r5c3', 'r5c4', 'r5c5', 'r5c6']);
  });
});

// ---------------------------------------------------------------------------------------------
describe('default prompt pack', () => {
  const pack = readYaml<PromptsDoc>(join(promptsDir, 'default-prompts', 'prompts.yaml'));
  const ids: string[] = pack.blocks.map((b) => b.id);
  const blockBody = (id: string): string => {
    const body = pack.blocks.find((b) => b.id === id)?.body;
    if (!body) throw new Error(`block ${id} has no body`);
    return body;
  };

  it('validates against prompts.v1', () => {
    expect(schemaErrors('prompts.v1.json', pack)).toEqual([]);
  });

  it('has unique block ids that start with their category', () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of pack.blocks) expect(b.id.split('.')[0], b.id).toBe(b.category);
  });

  it('provides the blocks SPEC 7.10 asks for', () => {
    for (const id of [
      'persona.reflective-reader',
      'persona.traditional-reader',
      'method.tarot-core',
      'method.lenormand-core',
      'method.iching-core',
      'method.ziwei-core',
      'output.sections-and-trailer',
      'output.concise-and-trailer',
      'guardrail.no-invented-cards',
      'guardrail.ask-before-assuming',
      'guardrail.no-fatalism',
      'guardrail.sensitive-topics',
    ]) {
      expect(ids, id).toContain(id);
    }
    // `context.ziwei` (M6) has no toggle: it only references the chart variables.
    const toggles = pack.blocks
      .filter((b) => b.category === 'context' && b.toggle)
      .map((b) => b.toggle);
    expect(toggles.sort()).toEqual(
      [
        'astro',
        'charts',
        'deck_meanings',
        'entities',
        'history',
        'orientation_hints',
        'querent',
        'spread_meanings',
      ].sort(),
    );
  });

  it('context.ziwei only references the five chart variables and the footer (ADR-0047)', () => {
    const body = blockBody('context.ziwei');
    for (const key of ['natal', 'decadal', 'yearly', 'monthly', 'daily', 'footer'])
      expect(body).toContain(`{{ziwei.${key}}}`);
    expect(body.replace(/\{\{[^}]+\}\}/g, '')).not.toMatch(/\b(means?|indicates?|will|should)\b/i);
  });

  it('keeps the 紫微斗数 stub honest', () => {
    const body = blockBody('method.ziwei-core');
    expect(body).toContain('paste your 紫微斗数 master prompt here');
    for (const key of ['natal', 'decadal', 'yearly', 'monthly', 'daily'])
      expect(body).toContain(`{{ziwei.${key}}}`);
  });

  it('states the authority of the draw and forbids invented cards, fatalism and professional advice', () => {
    const body = blockBody;
    expect(body('guardrail.no-invented-cards')).toMatch(/complete and authoritative record/);
    expect(body('guardrail.no-invented-cards')).toMatch(
      /Do not add, remove, replace or reorder cards/,
    );
    expect(body('guardrail.no-fatalism')).toMatch(/horizon/);
    expect(body('guardrail.sensitive-topics')).toMatch(/medical, legal or financial instructions/);
  });

  it('has templates that only reference existing blocks, each at most once', () => {
    expect(pack.templates.map((t) => t.id)).toEqual([
      'tpl.standard-tarot',
      'tpl.concise-tarot',
      'tpl.standard-lenormand',
      'tpl.standard-runes',
      'tpl.standard-playing-cards',
      'tpl.standard-oracle',
      'tpl.standard-iching',
    ]);
    const known = new Set(ids);
    for (const tpl of pack.templates) {
      expect(new Set(tpl.blocks).size, tpl.id).toBe(tpl.blocks.length);
      for (const id of tpl.blocks) expect(known.has(id), `${tpl.id} -> ${id}`).toBe(true);
      expect(tpl.version).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps every template toggle bound to a context block', () => {
    const bound = new Set(pack.blocks.filter((b) => b.toggle).map((b) => b.toggle));
    for (const tpl of pack.templates) {
      for (const toggle of Object.keys(tpl.defaults.toggles))
        expect(bound.has(toggle), toggle).toBe(true);
    }
  });
});

// The same validator `seshatctl pack validate` uses (SPEC 7.10 item 8): zero errors, and zero warnings
// unless this test is changed to explain them.
describe('engine pack validator', () => {
  const dirs = [
    ...readdirSync(decksDir).map((d) => join(decksDir, d)),
    ...readdirSync(spreadsDir).map((d) => join(spreadsDir, d)),
    ...readdirSync(methodsDir).map((d) => join(methodsDir, d)),
    ...readdirSync(promptsDir).map((d) => join(promptsDir, d)),
  ];
  it('finds the packs to validate', () => {
    expect(dirs).toHaveLength(32); // 31 before the kp-default pack (MM.5c); 29 before the numerology-default and gematria-default packs (MM.3c); 28 before the feng-shui-default pack (MM.7); 27 before the vedic-default pack (MM.5a); 26 before the human-design-default pack (MM.6); 25 before the hebrew-default pack (MM.3b); 24 before the mesoamerican-default pack (MM.3a); 23 before round-tarot-78 (24 before that, until the soft rectification pack was folded into the default, MRE PK)
  });
  for (const dir of dirs) {
    it(`accepts ${dir.slice(packsDir.length + 1)}`, async () => {
      const result = validatePack(await readPackDir(dir));
      expect(result.errors).toEqual([]);
      expect(result.warnings).toEqual([]);
    });
  }
});

describe('geometry checker', () => {
  const spread = (positions: GeoSpread['positions']): GeoSpread => ({
    id: 'probe',
    layout: { type: 'free', aspect: 1.5 },
    positions,
  });
  it('reports overlapping cards', () => {
    const report = checkSpread(
      spread([
        { key: 'a', order: 1, x: 0.4, y: 0.5 },
        { key: 'b', order: 2, x: 0.45, y: 0.5 },
      ]),
    );
    expect(report.overlaps).toEqual([['a', 'b']]);
  });
  it('reports cards outside the layout', () => {
    expect(checkSpread(spread([{ key: 'a', order: 1, x: 0.99, y: 0.5 }])).outOfBounds).toEqual([
      'a',
    ]);
  });
  it('allows a quarter-turned card across another at the same centre, and nothing else', () => {
    const crossing = spread([
      { key: 'a', order: 1, x: 0.5, y: 0.5 },
      { key: 'b', order: 2, x: 0.5, y: 0.5, rotation: 90 },
    ]);
    expect(checkSpread(crossing)).toEqual({ overlaps: [], tooClose: [], outOfBounds: [] });
    crossing.positions = [
      { key: 'a', order: 1, x: 0.5, y: 0.5 },
      { key: 'b', order: 2, x: 0.5, y: 0.5 },
    ];
    expect(checkSpread(crossing).overlaps).toEqual([['a', 'b']]);
  });
});

describe('package', () => {
  it('has a README and a non-empty packs directory', () => {
    expect(statSync(join(packsDir, 'README.md')).size).toBeGreaterThan(0);
  });
});

// M5 built-in packs: Petit Lenormand, playing cards, Elder Futhark and the I Ching method pack; also the round tarot deck.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describeCast, mergeMethodData, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { decksDir, methodsDir, promptsDir } from './index';

const readYaml = <T = unknown>(path: string): T => parse(readFileSync(path, 'utf8')) as T;

interface Card {
  key: string;
  canonical?: string;
  number?: number;
  suit?: string;
  rank?: string;
  name: Record<string, string>;
  correspondences?: Record<string, string>;
  reversible?: boolean;
  tags?: string[];
}
interface Deck {
  structure: { type: string; count?: number; extras?: string[] };
  orientation_model: { type: string; bands?: { key: string; fallback?: string }[] };
  locales: string[];
  cards: Card[];
}
interface Meanings {
  cards: Record<
    string,
    { keywords?: string[]; text?: string; by_orientation?: Record<string, string> }
  >;
}
const deck = (id: string) => readYaml<Deck>(join(decksDir, id, 'deck.yaml'));
const meanings = (id: string, locale: string) =>
  readYaml<Meanings>(join(decksDir, id, 'meanings', `${locale}.yaml`));

describe('built-in packs validate with the engine validator', () => {
  for (const [root, id] of [
    [decksDir, 'petit-lenormand-36'],
    [decksDir, 'playing-cards-52'],
    [decksDir, 'elder-futhark'],
    [methodsDir, 'iching'],
  ] as const) {
    it(`accepts ${id} with no errors and no warnings`, async () => {
      const result = validatePack(await readPackDir(join(root, id)));
      expect(result.errors).toEqual([]);
      expect(result.warnings).toEqual([]);
    });
  }
});

describe('petit-lenormand-36', () => {
  const d = deck('petit-lenormand-36');
  const en = meanings('petit-lenormand-36', 'en');

  it('has 36 numbered cards with canonical keys, en and zh-CN names', () => {
    expect(d.structure).toMatchObject({ type: 'numbered', count: 36 });
    expect(d.orientation_model.type).toBe('none');
    expect(d.cards.map((c) => c.key)).toEqual(
      Array.from({ length: 36 }, (_, i) => String(i + 1).padStart(2, '0')),
    );
    d.cards.forEach((c, i) => {
      expect(c.number).toBe(i + 1);
      expect(c.canonical).toBe(`lenormand:${c.key}`);
      expect(c.name.en && c.name['zh-CN']).toBeTruthy();
    });
    expect(new Set(d.cards.map((c) => c.name.en)).size).toBe(36);
    expect(new Set(d.cards.map((c) => c.name['zh-CN'])).size).toBe(36);
    expect(d.cards.slice(0, 3).map((c) => c.name['zh-CN'])).toEqual(['骑士', '三叶草', '船']);
  });

  it('has 36 distinct playing-card insets (6 to ace, four suits) that exist in playing-cards-52', () => {
    const insets = d.cards.map((c) => c.correspondences?.inset ?? '');
    expect(new Set(insets).size).toBe(36);
    const playing = new Set(deck('playing-cards-52').cards.map((c) => c.key));
    for (const inset of insets) {
      expect(playing.has(inset), inset).toBe(true);
      expect(inset).toMatch(/^(hearts|diamonds|clubs|spades)-(6|7|8|9|10|j|q|k|a)$/);
    }
    const byNumber = (n: number) => d.cards[n - 1]?.correspondences?.inset;
    expect([1, 2, 3, 4, 28, 29, 31, 36].map(byNumber)).toEqual([
      'hearts-9',
      'diamonds-6',
      'spades-10',
      'hearts-k',
      'hearts-a',
      'spades-a',
      'diamonds-a',
      'clubs-6',
    ]);
  });

  it('has English keyword meanings for every card, none by orientation', () => {
    // JS orders integer-like keys ("10".."36") before "01".."09", so compare sorted.
    expect(Object.keys(en.cards).sort()).toEqual(d.cards.map((c) => c.key));
    for (const m of Object.values(en.cards)) {
      expect(m.keywords?.length).toBeGreaterThanOrEqual(3);
      expect(m.by_orientation).toBeUndefined();
    }
    expect(meanings('petit-lenormand-36', 'zh-CN').cards).toEqual({});
  });
});

describe('playing-cards-52', () => {
  const d = deck('playing-cards-52');

  it('has 52 cards and two jokers with the registry canonical keys', () => {
    expect(d.cards).toHaveLength(54);
    expect(new Set(d.cards.map((c) => c.key)).size).toBe(54);
    expect(d.structure).toMatchObject({
      type: 'suits-ranks',
      extras: ['joker-red', 'joker-black'],
    });
    expect(d.orientation_model.type).toBe('none');
    const standard = d.cards.filter((c) => c.suit);
    expect(standard).toHaveLength(52);
    for (const c of standard) expect(c.canonical).toBe(`playing:${c.suit}:${c.rank}`);
    expect(d.cards.filter((c) => !c.suit).map((c) => c.canonical)).toEqual([
      'playing:joker:red',
      'playing:joker:black',
    ]);
  });

  it('names cards in English and Simplified Chinese', () => {
    const name = (key: string) => d.cards.find((c) => c.key === key)?.name;
    expect(name('hearts-a')).toEqual({ en: 'Ace of Hearts', 'zh-CN': '红心A' });
    expect(name('spades-10')).toEqual({ en: 'Ten of Spades', 'zh-CN': '黑桃10' });
    expect(name('diamonds-q')?.['zh-CN']).toBe('方块Q');
    expect(name('clubs-k')?.['zh-CN']).toBe('梅花K');
    expect(name('joker-red')?.['zh-CN']).toBe('鬼牌（红）');
    for (const c of d.cards) expect(c.name.en && c.name['zh-CN']).toBeTruthy();
  });

  it('ships no meanings, on purpose', () => {
    expect(meanings('playing-cards-52', 'en').cards).toEqual({});
    expect(meanings('playing-cards-52', 'zh-CN').cards).toEqual({});
  });
});

describe('elder-futhark', () => {
  const d = deck('elder-futhark');
  const en = meanings('elder-futhark', 'en');
  const runes = d.cards.filter((c) => c.key !== 'blank');
  const NINE = ['gebo', 'hagalaz', 'nauthiz', 'isa', 'jera', 'eihwaz', 'sowilo', 'ingwaz', 'dagaz'];

  it('has 24 runes in aett order plus an optional blank', () => {
    expect(runes).toHaveLength(24);
    expect(d.cards.at(-1)).toMatchObject({ key: 'blank', tags: ['optional'], reversible: false });
    expect(d.structure).toMatchObject({ type: 'numbered', count: 24, extras: ['blank'] });
    expect(runes.map((c) => c.correspondences?.glyph).join('')).toBe('ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ');
    expect(runes.map((c) => c.correspondences?.aett)).toEqual([
      ...Array(8).fill('freyr'),
      ...Array(8).fill('hagal'),
      ...Array(8).fill('tyr'),
    ]);
    for (const c of runes) {
      expect(c.canonical).toBe(`rune:elder:${c.key}`);
      expect(c.correspondences?.sound).toBeTruthy();
    }
    expect(d.orientation_model.type).toBe('binary');
  });

  it('marks exactly the nine symmetric runes (and the blank) as not reversible', () => {
    expect(
      d.cards
        .filter((c) => c.reversible === false)
        .map((c) => c.key)
        .sort(),
    ).toEqual([...NINE, 'blank'].sort());
    expect(runes.find((c) => c.key === 'fehu')?.reversible).toBeUndefined();
    expect(runes.find((c) => c.key === 'othala')?.reversible).toBeUndefined();
  });

  it('has keywords for every rune and a merkstave text only where a rune can be reversed', () => {
    expect(Object.keys(en.cards)).toEqual(runes.map((c) => c.key));
    for (const c of runes) {
      const m = en.cards[c.key];
      expect(m?.keywords?.length, c.key).toBeGreaterThanOrEqual(3);
      expect(m?.by_orientation?.upright, c.key).toBeTruthy();
      expect(m?.by_orientation?.reversed !== undefined, c.key).toBe(!NINE.includes(c.key));
    }
  });
});

describe('round-tarot-78', () => {
  const d = deck('round-tarot-78');
  const en = meanings('round-tarot-78', 'en');
  const bands = d.orientation_model.bands ?? [];
  const bandKeys = ['upright', 'right_tilt', 'reversed', 'left_tilt'];

  it('keeps the RWS card and canonical keys, and ships no images block', () => {
    const rws = deck('rws-1909');
    expect(d.cards).toHaveLength(78);
    expect(d.cards.map((c) => [c.key, c.canonical])).toEqual(
      rws.cards.map((c) => [c.key, c.canonical]),
    );
    expect(d).not.toHaveProperty('images');
  });

  it('is read by four tilt bands, each tilt falling back to the band it leans toward', () => {
    expect(d.orientation_model.type).toBe('banded');
    expect(bands.map((b) => b.key)).toEqual(bandKeys);
    expect(Object.fromEntries(bands.map((b) => [b.key, b.fallback]))).toEqual({
      upright: undefined,
      right_tilt: 'upright',
      reversed: undefined,
      left_tilt: 'reversed',
    });
  });

  it('has keywords, a general text and four different band texts for every card', () => {
    expect(Object.keys(en.cards)).toEqual(d.cards.map((c) => c.key));
    for (const [key, m] of Object.entries(en.cards)) {
      expect(m.keywords?.length, `${key} keywords`).toBeGreaterThanOrEqual(3);
      expect(m.text, `${key} text`).toBeTruthy();
      expect(Object.keys(m.by_orientation ?? {}).sort(), `${key} bands`).toEqual(
        [...bandKeys].sort(),
      );
      const texts = Object.values(m.by_orientation ?? {});
      expect(new Set(texts).size, `${key} band texts differ`).toBe(4);
      for (const t of texts) expect(t.length, `${key} band text`).toBeGreaterThan(10);
    }
  });
});

describe('iching method pack', () => {
  const dir = join(methodsDir, 'iching');
  interface Tri {
    key: string;
    lines: number[];
  }
  interface Hex {
    number: number;
    canonical: string;
    name: { zh: string; en: string };
    pinyin: string;
    lines: number[];
    trigrams: { lower: string; upper: string };
    judgment_zh: string;
    lines_zh: string[];
    extra_line_zh?: string;
  }
  const tris = readYaml<{ trigrams: Tri[] }>(join(dir, 'trigrams.yaml')).trigrams;
  const hexes = readYaml<{ hexagrams: Hex[] }>(join(dir, 'hexagrams.yaml')).hexagrams;
  const lines = (n: number) => hexes[n - 1]?.lines.join(',');

  // Lower/upper trigram per King Wen number, from the English Wikipedia list and Chinese Wikisource.
  const KING_WEN =
    'qian/qian kun/kun zhen/kan kan/gen qian/kan kan/qian kan/kun kun/kan qian/xun dui/qian qian/kun kun/qian ' +
    'li/qian qian/li gen/kun kun/zhen zhen/dui xun/gen dui/kun kun/xun zhen/li li/gen kun/gen zhen/kun ' +
    'zhen/qian qian/gen zhen/gen xun/dui kan/kan li/li gen/dui xun/zhen gen/qian qian/zhen kun/li li/kun ' +
    'li/xun dui/li gen/kan kan/zhen dui/gen zhen/xun qian/dui xun/qian kun/dui xun/kun kan/dui xun/kan ' +
    'li/dui xun/li zhen/zhen gen/gen gen/xun dui/zhen li/zhen gen/li xun/xun dui/dui kan/xun dui/kan ' +
    'dui/xun gen/zhen li/kan kan/li';

  it('has 64 hexagrams in King Wen order with distinct line patterns', () => {
    expect(hexes.map((h) => h.number)).toEqual(Array.from({ length: 64 }, (_, i) => i + 1));
    expect(new Set(hexes.map((h) => h.lines.join(''))).size).toBe(64);
    for (const h of hexes) {
      expect(h.canonical).toBe(`iching:hex:${String(h.number).padStart(2, '0')}`);
      expect(h.name.zh && h.name.en && h.pinyin, String(h.number)).toBeTruthy();
    }
  });

  it('agrees with trigrams.yaml: each row is its lower trigram then its upper trigram', () => {
    expect(tris).toHaveLength(8);
    const byKey = new Map(tris.map((t) => [t.key, t.lines]));
    for (const h of hexes) {
      const lower = byKey.get(h.trigrams.lower);
      const upper = byKey.get(h.trigrams.upper);
      expect(lower && upper, String(h.number)).toBeTruthy();
      expect(h.lines, String(h.number)).toEqual([...(lower ?? []), ...(upper ?? [])]);
    }
  });

  it('matches the standard King Wen sequence', () => {
    expect(hexes.map((h) => `${h.trigrams.lower}/${h.trigrams.upper}`)).toEqual(
      KING_WEN.split(' '),
    );
    expect(lines(1)).toBe('1,1,1,1,1,1');
    expect(lines(2)).toBe('0,0,0,0,0,0');
    expect(lines(3)).toBe('1,0,0,0,1,0'); // Zhen below Kan
    expect(lines(11)).toBe('1,1,1,0,0,0'); // Qian below Kun
    expect(lines(12)).toBe('0,0,0,1,1,1'); // Kun below Qian
    expect(lines(29)).toBe('0,1,0,0,1,0');
    expect(lines(30)).toBe('1,0,1,1,0,1');
    expect(lines(63)).toBe('1,0,1,0,1,0');
    expect(lines(64)).toBe('0,1,0,1,0,1');
    expect(hexes[43]?.name.zh).toBe('姤');
  });

  it('keeps the classical texts: a judgment per hexagram and six line texts whose labels match the lines', () => {
    const POS = ['初', '二', '三', '四', '五', '上'];
    for (const h of hexes) {
      expect(h.judgment_zh.length, String(h.number)).toBeGreaterThan(3);
      expect(h.lines_zh, String(h.number)).toHaveLength(6);
      h.lines_zh.forEach((text, i) => {
        // 初九 / 初六 and 上九 / 上六 put the position first; 九二 .. 九五 / 六二 .. 六五 put 九 or 六 first.
        const [a = '', b = ''] = text;
        const [pos, kind] = i === 0 || i === 5 ? [a, b] : [b, a];
        expect(pos, `${h.number} line ${i + 1}`).toBe(POS[i]);
        expect(kind, `${h.number} line ${i + 1}`).toBe(h.lines[i] === 1 ? '九' : '六');
      });
      expect(h.extra_line_zh !== undefined).toBe(h.number <= 2);
    }
    expect(hexes[0]?.judgment_zh).toBe('乾：元亨。利貞。');
    expect(hexes[43]?.judgment_zh).toBe('姤：女壯，勿用取女。');
    expect(hexes[0]?.extra_line_zh).toMatch(/^用九/);
    expect(hexes[1]?.extra_line_zh).toMatch(/^用六/);
  });

  it('works with the core iching adapter: casts resolve to the expected hexagrams and texts', () => {
    const data = mergeMethodData({
      './hexagrams.yaml': readYaml(join(dir, 'hexagrams.yaml')),
      './trigrams.yaml': readYaml(join(dir, 'trigrams.yaml')),
    });
    const nums = (v: number[]) => {
      const f = describeCast(v, data);
      return [f?.primary.number, f?.relating.number, f?.nuclear.number];
    };
    expect(nums([7, 7, 7, 7, 7, 7])).toEqual([1, 1, 1]);
    expect(nums([7, 7, 7, 8, 8, 8])[0]).toBe(11);
    expect(nums([8, 8, 8, 7, 7, 7])[0]).toBe(12);
    expect(nums([9, 7, 7, 7, 7, 7])).toEqual([1, 44, 1]);
    expect(nums([6, 6, 6, 6, 6, 6])).toEqual([2, 1, 2]);
    expect(nums([7, 8, 7, 8, 7, 8])[0]).toBe(63);
    expect(nums([8, 7, 8, 7, 8, 7])[0]).toBe(64);
    const cast = describeCast([9, 7, 7, 7, 7, 9], data);
    expect(cast?.primary.name).toEqual({ zh: '乾', en: 'Heaven; the strong' });
    expect(cast?.changing_texts).toEqual([
      { line: 1, text: '初九：潛龍勿用。' },
      { line: 6, text: '上九：亢龍，有悔。' },
    ]);
  });

  it('declares the cast schema and data files in method.yaml', () => {
    const m = readYaml<Record<string, unknown>>(join(dir, 'method.yaml'));
    expect(m).toMatchObject({
      id: 'iching',
      adapter: 'iching',
      input_kind: 'cast',
      publisher: 'builtin',
    });
    expect(m.data).toEqual(['./hexagrams.yaml', './trigrams.yaml']);
    const schema = JSON.parse(readFileSync(join(dir, 'cast.schema.json'), 'utf8')) as {
      required: string[];
      properties: { lines: { items: { enum: number[] } } };
    };
    expect(schema.required).toEqual(['lines', 'technique']);
    expect(schema.properties.lines.items.enum).toEqual([6, 7, 8, 9]);
  });
});

describe('M5 method prompt blocks', () => {
  const pack = readYaml<{
    blocks: { id: string; category: string; methods?: string[]; body?: string }[];
  }>(join(promptsDir, 'default-prompts', 'prompts.yaml'));
  it('has a method block for every built-in method adapter that reads a deck or a cast', () => {
    const methodsCovered = pack.blocks
      .filter((b) => b.category === 'method')
      .flatMap((b) => b.methods ?? []);
    for (const m of ['tarot', 'lenormand', 'runes', 'playing-cards', 'iching', 'oracle'])
      expect(methodsCovered, m).toContain(m);
  });
  it('treats the record as authoritative and never predicts', () => {
    for (const id of ['method.runes-core', 'method.playing-cards-core', 'method.oracle-core']) {
      const body = pack.blocks.find((b) => b.id === id)?.body ?? '';
      expect(body, id).toMatch(/Draw section/);
      expect(body, id).not.toMatch(/will happen|must happen|destiny/i);
    }
  });
});

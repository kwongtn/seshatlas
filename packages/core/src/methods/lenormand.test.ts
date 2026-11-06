import { describe, expect, it } from 'vitest';
import { adapterSpread } from './common.js';
import { isAdjacent, layoutCells } from './grid.js';
import type { LenormandFacts } from './lenormand.js';
import { lenormand, lenormandFacts, renderLenormandFacts } from './lenormand.js';
import { deriveFacts, renderBundleSection, validateReading } from './registry.js';
import {
  gridSpread,
  lenormandDeck,
  lenormandRef,
  makeCtx,
  makeDeck,
  makeReading,
  placement,
} from './test-data.js';

const key = (i: number, cols: number) => `r${Math.floor(i / cols) + 1}c${(i % cols) + 1}`;
/** Cards 1..9 laid row by row in a 3x3 box. */
const box = (extra: ReturnType<typeof placement>[] = []) =>
  makeReading('lenormand', [
    ...Array.from({ length: 9 }, (_, i) => placement(lenormandRef(i + 1), key(i, 3), i + 1)),
    ...extra,
  ]);
const ctx = makeCtx([lenormandDeck], { spread: gridSpread(3, 3) });
const sig = (n: number) => ({
  role: 'significator' as const,
  card_ref: lenormandRef(n),
  sequence: 20,
});
const facts = (r = box()) => deriveFacts(r, ctx) as LenormandFacts;

describe('lenormand facts: the 3x3 worked example', () => {
  // r1c1 Rider(1)  r1c2 Clover(2)  r1c3 Ship(3)
  // r2c1 House(4)  r2c2 Tree(5)    r2c3 Clouds(6)
  // r3c1 Snake(7)  r3c2 Coffin(8)  r3c3 Bouquet(9)
  it('counts the pairs a 3x3 grid has', () => {
    const f = facts();
    expect(f.grid).toEqual({ rows: 3, cols: 3 });
    expect(f.adjacent).toHaveLength(12);
    expect(f.diagonal).toHaveLength(8);
    expect(f.knight).toHaveLength(8);
    expect(f.mirror?.pairs).toEqual([
      ['r1c1', 'r3c3'],
      ['r1c2', 'r3c2'],
      ['r1c3', 'r3c1'],
      ['r2c1', 'r2c3'],
    ]);
  });

  it('lists the upper or left card first', () => {
    const f = facts();
    expect(f.adjacent).toContainEqual(['r1c1', 'r1c2']);
    expect(f.adjacent).toContainEqual(['r1c1', 'r2c1']);
    expect(f.knight).toContainEqual(['r1c1', 'r2c3']);
    expect(f.diagonal).toContainEqual(['r1c3', 'r2c2']);
  });

  it('without a designated significator says so and picks none', () => {
    const f = facts();
    expect(f.significator).toBeNull();
    expect(f.distances).toEqual([]);
    expect(f.mirror?.centre).toEqual({ row: 2, col: 2, source: 'grid_centre' });
    expect(f.mirror?.centre_position).toBe('r2c2');
    expect(renderLenormandFacts(f)).toContain('- Significator: none designated.');
  });

  it('measures every card from a designated significator (Chebyshev and Manhattan)', () => {
    const f = facts(box([sig(3)])); // Ship at r1c3
    expect(f.significator).toMatchObject({ card_ref: lenormandRef(3), position: 'r1c3' });
    expect(f.distances).toContainEqual({ position: 'r3c1', chebyshev: 2, manhattan: 4 });
    expect(f.distances).toContainEqual({ position: 'r2c2', chebyshev: 1, manhattan: 2 });
    expect(f.distances).toContainEqual({ position: 'r1c2', chebyshev: 1, manhattan: 1 });
    expect(f.distances).toHaveLength(8);
    expect(f.mirror?.centre).toEqual({ row: 1, col: 3, source: 'significator' });
    // around r1c3 only cards on the same row, column or diagonal can mirror, and the row above is outside
    expect(f.mirror?.pairs).toEqual([]);
  });

  it('mirrors around the middle card when it is the significator', () => {
    const f = facts(box([sig(5)]));
    expect(f.mirror?.centre.source).toBe('significator');
    expect(f.mirror?.pairs).toHaveLength(4);
    expect(renderLenormandFacts(f)).toContain(
      'Distance from the significator (Chebyshev / Manhattan)',
    );
  });

  it('a significator that is not in the layout has no position and no distances', () => {
    const f = facts(
      makeReading('lenormand', [
        placement(lenormandRef(1), 'r1c1', 1),
        placement(lenormandRef(2), 'r1c2', 2),
        sig(7),
      ]),
    );
    expect(f.significator).toMatchObject({ card_ref: lenormandRef(7), position: null });
    expect(f.distances).toEqual([]);
    expect(renderLenormandFacts(f)).toContain('- Significator: Snake (not in the layout).');
  });

  it('the lowest-sequence significator wins when several are marked', () => {
    const f = facts(box([sig(2), { ...sig(8), sequence: 30 }]));
    expect(f.significator?.card_ref).toBe(lenormandRef(2));
  });

  it('takes houses from the spread: card n in house n when laid in order', () => {
    const f = facts();
    expect(f.houses).toHaveLength(9);
    expect(f.houses[3]).toEqual({
      position: 'r2c1',
      house: 4,
      card_ref: lenormandRef(4),
      number: 4,
    });
    expect(f.own_house).toHaveLength(9);
    const swapped = facts(
      makeReading('lenormand', [
        placement(lenormandRef(2), 'r1c1', 1),
        placement(lenormandRef(1), 'r1c2', 2),
      ]),
    );
    expect(swapped.own_house).toEqual([]);
    expect(swapped.houses.map((h) => h.house)).toEqual([1, 2]);
  });
});

describe('lenormand facts: other layouts', () => {
  it('reads a line of cards (every position at one height) as a single row', () => {
    const line = adapterSpread(
      {
        schema: 'seshatlas/spread/v1',
        id: 'lenormand-line',
        version: '1.0.0',
        name: 'line',
        license: { spdx: 'CC0-1.0' },
        layout: { type: 'free', aspect: 4 },
        min_cards: 3,
        max_cards: 9,
        positions: [],
      } as never,
      { cardCount: 3 },
    );
    const r = makeReading(
      'lenormand',
      [1, 2, 3].map((n) => placement(lenormandRef(n), `line-${n}`, n)),
    );
    const f = facts(r) as LenormandFacts;
    const lf = lenormand.deriveFacts(
      r,
      makeCtx([lenormandDeck], { spread: line }),
    ) as LenormandFacts;
    expect(lf.grid).toEqual({ rows: 1, cols: 3 });
    expect(lf.adjacent).toEqual([
      ['line-1', 'line-2'],
      ['line-2', 'line-3'],
    ]);
    expect(lf.mirror?.pairs).toEqual([['line-1', 'line-3']]);
    expect(f).toBeDefined();
  });

  it('computes no adjacency for a spread without cells, but still reports houses it has', () => {
    const f = lenormandFacts({
      placements: [],
      spread: [{ key: 'a', order: 1 }],
      cast: null,
      method: null,
    });
    expect(f.grid).toBeNull();
    expect(f.mirror).toBeNull();
    expect(renderLenormandFacts(f)).toContain('no grid');
  });

  it('a 9x4 Grand Tableau: 59 neighbours, and only the significator’s are listed', () => {
    const deck = makeDeck(
      'gt36',
      'lenormand',
      Array.from({ length: 36 }, (_, i) => ({
        key: String(i + 1).padStart(2, '0'),
        number: i + 1,
        name: { en: `Card ${i + 1}` },
      })),
    );
    const placements = Array.from({ length: 36 }, (_, i) =>
      placement(`gt36/${String(i + 1).padStart(2, '0')}`, key(i, 9), i + 1),
    );
    const c = makeCtx([deck], { spread: gridSpread(9, 4) });
    const r = makeReading('lenormand', [
      ...placements,
      { role: 'significator', card_ref: 'gt36/28', sequence: 40 },
    ]);
    const f = lenormand.deriveFacts(r, c) as LenormandFacts;
    expect(f.grid).toEqual({ rows: 4, cols: 9 });
    expect(f.adjacent).toHaveLength(8 * 4 + 9 * 3);
    expect(f.houses).toHaveLength(36);
    expect(f.distances).toHaveLength(35);
    // card 28 is at r4c1 (index 27): the bottom-left corner
    expect(f.significator?.position).toBe('r4c1');
    const text = renderLenormandFacts(f);
    expect(text).toContain(
      '- Side by side (left – right): 32 in all; with the significator: Card 28 [r4c1] – Card 29 [r4c2].',
    );
    expect(text).toContain(
      '- Above and below: 27 in all; with the significator: Card 19 [r3c1] above Card 28 [r4c1].',
    );
    expect(text).not.toContain('Card 1 [r1c1] – Card 2 [r1c2]');
  });

  it('a Grand Tableau with the short bottom row keeps its houses (explicit rows past the grid)', () => {
    const spread = adapterSpread({
      schema: 'seshatlas/spread/v1',
      id: 'gt-8x4-4',
      version: '1.0.0',
      name: 'gt',
      license: { spdx: 'CC0-1.0' },
      layout: { type: 'grid', cols: 8, rows: 4, naming: 'r{row}c{col}' },
      houses: { source: 'card_numbers' },
      positions: [{ key: 'r5c3', order: 33, house: 33 }],
    } as never);
    expect(spread.positions.find((p) => p.key === 'r5c3')).toMatchObject({
      row: 5,
      col: 3,
      house: 33,
    });
    expect(layoutCells(spread.positions).get('r5c3')).toEqual({ row: 5, col: 3 });
  });
});

describe('lenormand properties', () => {
  const f = facts(box([sig(1)]));
  const cell = (k: string) => {
    const c = layoutCells(gridSpread(3, 3).positions).get(k);
    if (!c) throw new Error(k);
    return c;
  };

  it('adjacency is symmetric', () => {
    for (const a of ['r1c1', 'r2c2', 'r3c3', 'r1c3'])
      for (const b of ['r1c2', 'r2c2', 'r3c1', 'r3c3'])
        expect(isAdjacent(cell(a), cell(b))).toBe(isAdjacent(cell(b), cell(a)));
    const pairs = new Set(f.adjacent.map((p) => p.join('|')));
    for (const [a, b] of f.adjacent) expect(isAdjacent(cell(a), cell(b))).toBe(true);
    expect(pairs.size).toBe(f.adjacent.length);
  });

  it('mirrored pairs reflect through the centre, both ways round', () => {
    const g = facts();
    const reflect = (k: string) => {
      const c = cell(k);
      return `r${4 - c.row}c${4 - c.col}`;
    };
    for (const [a, b] of g.mirror?.pairs ?? []) {
      expect(reflect(a)).toBe(b);
      expect(reflect(b)).toBe(a);
    }
  });

  it('is deterministic', () => {
    expect(JSON.stringify(facts(box([sig(4)])))).toBe(JSON.stringify(facts(box([sig(4)]))));
  });
});

describe('lenormand rendering and validation', () => {
  it('golden en: a 3x3 box with the significator in the middle', () => {
    const r = box([sig(5)]);
    expect(
      renderBundleSection(r, deriveFacts(r, ctx), { locale_chain: ['en'] }),
    ).toMatchInlineSnapshot(`
      "- Layout: 3×3 grid; 9 cards.
      - Significator: Tree [r2c2].
      - Side by side (left – right): Rider [r1c1] – Clover [r1c2]; Clover [r1c2] – Ship [r1c3]; House [r2c1] – Tree [r2c2]; Tree [r2c2] – Clouds [r2c3]; Snake [r3c1] – Coffin [r3c2]; Coffin [r3c2] – Bouquet [r3c3].
      - Above and below: Rider [r1c1] above House [r2c1]; Clover [r1c2] above Tree [r2c2]; Ship [r1c3] above Clouds [r2c3]; House [r2c1] above Snake [r3c1]; Tree [r2c2] above Coffin [r3c2]; Clouds [r2c3] above Bouquet [r3c3].
      - Diagonal neighbours: Rider [r1c1] – Tree [r2c2]; Clover [r1c2] – House [r2c1]; Clover [r1c2] – Clouds [r2c3]; Ship [r1c3] – Tree [r2c2]; House [r2c1] – Coffin [r3c2]; Tree [r2c2] – Snake [r3c1]; Tree [r2c2] – Bouquet [r3c3]; Clouds [r2c3] – Coffin [r3c2].
      - Knight's move (L-shape): Rider [r1c1] – Clouds [r2c3]; Rider [r1c1] – Coffin [r3c2]; Clover [r1c2] – Snake [r3c1]; Clover [r1c2] – Bouquet [r3c3]; Ship [r1c3] – House [r2c1]; Ship [r1c3] – Coffin [r3c2]; House [r2c1] – Bouquet [r3c3]; Clouds [r2c3] – Snake [r3c1].
      - Mirrored around the significator Tree [r2c2]: Rider [r1c1] ↔ Bouquet [r3c3]; Clover [r1c2] ↔ Coffin [r3c2]; Ship [r1c3] ↔ Snake [r3c1]; House [r2c1] ↔ Clouds [r2c3].
      - Houses (house: card): 1: Rider [r1c1]; 2: Clover [r1c2]; 3: Ship [r1c3]; 4: House [r2c1]; 5: Tree [r2c2]; 6: Clouds [r2c3]; 7: Snake [r3c1]; 8: Coffin [r3c2]; 9: Bouquet [r3c3].
      - Cards in the house of their own number: Rider [r1c1]; Clover [r1c2]; Ship [r1c3]; House [r2c1]; Tree [r2c2]; Clouds [r2c3]; Snake [r3c1]; Coffin [r3c2]; Bouquet [r3c3].
      - Distance from the significator (Chebyshev / Manhattan): Rider [r1c1] 1/2; Clover [r1c2] 1/1; Ship [r1c3] 1/2; House [r2c1] 1/1; Clouds [r2c3] 1/1; Snake [r3c1] 1/2; Coffin [r3c2] 1/1; Bouquet [r3c3] 1/2.

      Derived from the recorded draw; facts only, no interpretation."
    `);
  });

  it('golden zh-CN: names in the reader’s language, English in brackets', () => {
    const r = box([sig(5)]);
    expect(
      renderBundleSection(r, deriveFacts(r, ctx), { locale_chain: ['zh-CN', 'zh', 'en'] }),
    ).toMatchInlineSnapshot(`
      "- Layout: 3×3 grid; 9 cards.
      - Significator: 树 (Tree) [r2c2].
      - Side by side (left – right): 骑士 (Rider) [r1c1] – 三叶草 (Clover) [r1c2]; 三叶草 (Clover) [r1c2] – 船 (Ship) [r1c3]; 房屋 (House) [r2c1] – 树 (Tree) [r2c2]; 树 (Tree) [r2c2] – 云 (Clouds) [r2c3]; 蛇 (Snake) [r3c1] – 棺材 (Coffin) [r3c2]; 棺材 (Coffin) [r3c2] – 花束 (Bouquet) [r3c3].
      - Above and below: 骑士 (Rider) [r1c1] above 房屋 (House) [r2c1]; 三叶草 (Clover) [r1c2] above 树 (Tree) [r2c2]; 船 (Ship) [r1c3] above 云 (Clouds) [r2c3]; 房屋 (House) [r2c1] above 蛇 (Snake) [r3c1]; 树 (Tree) [r2c2] above 棺材 (Coffin) [r3c2]; 云 (Clouds) [r2c3] above 花束 (Bouquet) [r3c3].
      - Diagonal neighbours: 骑士 (Rider) [r1c1] – 树 (Tree) [r2c2]; 三叶草 (Clover) [r1c2] – 房屋 (House) [r2c1]; 三叶草 (Clover) [r1c2] – 云 (Clouds) [r2c3]; 船 (Ship) [r1c3] – 树 (Tree) [r2c2]; 房屋 (House) [r2c1] – 棺材 (Coffin) [r3c2]; 树 (Tree) [r2c2] – 蛇 (Snake) [r3c1]; 树 (Tree) [r2c2] – 花束 (Bouquet) [r3c3]; 云 (Clouds) [r2c3] – 棺材 (Coffin) [r3c2].
      - Knight's move (L-shape): 骑士 (Rider) [r1c1] – 云 (Clouds) [r2c3]; 骑士 (Rider) [r1c1] – 棺材 (Coffin) [r3c2]; 三叶草 (Clover) [r1c2] – 蛇 (Snake) [r3c1]; 三叶草 (Clover) [r1c2] – 花束 (Bouquet) [r3c3]; 船 (Ship) [r1c3] – 房屋 (House) [r2c1]; 船 (Ship) [r1c3] – 棺材 (Coffin) [r3c2]; 房屋 (House) [r2c1] – 花束 (Bouquet) [r3c3]; 云 (Clouds) [r2c3] – 蛇 (Snake) [r3c1].
      - Mirrored around the significator 树 (Tree) [r2c2]: 骑士 (Rider) [r1c1] ↔ 花束 (Bouquet) [r3c3]; 三叶草 (Clover) [r1c2] ↔ 棺材 (Coffin) [r3c2]; 船 (Ship) [r1c3] ↔ 蛇 (Snake) [r3c1]; 房屋 (House) [r2c1] ↔ 云 (Clouds) [r2c3].
      - Houses (house: card): 1: 骑士 (Rider) [r1c1]; 2: 三叶草 (Clover) [r1c2]; 3: 船 (Ship) [r1c3]; 4: 房屋 (House) [r2c1]; 5: 树 (Tree) [r2c2]; 6: 云 (Clouds) [r2c3]; 7: 蛇 (Snake) [r3c1]; 8: 棺材 (Coffin) [r3c2]; 9: 花束 (Bouquet) [r3c3].
      - Cards in the house of their own number: 骑士 (Rider) [r1c1]; 三叶草 (Clover) [r1c2]; 船 (Ship) [r1c3]; 房屋 (House) [r2c1]; 树 (Tree) [r2c2]; 云 (Clouds) [r2c3]; 蛇 (Snake) [r3c1]; 棺材 (Coffin) [r3c2]; 花束 (Bouquet) [r3c3].
      - Distance from the significator (Chebyshev / Manhattan): 骑士 (Rider) [r1c1] 1/2; 三叶草 (Clover) [r1c2] 1/1; 船 (Ship) [r1c3] 1/2; 房屋 (House) [r2c1] 1/1; 云 (Clouds) [r2c3] 1/1; 蛇 (Snake) [r3c1] 1/2; 棺材 (Coffin) [r3c2] 1/1; 花束 (Bouquet) [r3c3] 1/2.

      Derived from the recorded draw; facts only, no interpretation."
    `);
  });

  it('validates positions against the spread and lets a significator mark a laid card', () => {
    expect(validateReading(box([sig(5)]), ctx)).toEqual({ ok: true, issues: [] });
    const noExtras = makeCtx([lenormandDeck], {
      spread: gridSpread(3, 3, { allow_extra_cards: false }),
    });
    expect(validateReading(box([sig(5)]), noExtras).ok).toBe(true);
    const joker = { role: 'extra' as const, card_ref: lenormandRef(1), sequence: 21 };
    const bad = validateReading(box([joker]), noExtras);
    expect(bad.ok).toBe(false);
    expect(bad.issues.map((i) => i.code)).toContain('EXTRA_NOT_ALLOWED');
  });
});

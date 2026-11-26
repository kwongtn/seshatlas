// The pure parts of the North and South Indian pictures (MM.5f): the keys, the text of a box (its row of the table twin), where an
// arrow key leads, and the equality of the picture's grahas per box with the table's rows by sign. The probe chart of the 5a status
// 7.4 (computed, not a published value): the Sun, Venus and Rahu in Makara, Mercury and Saturn in Dhanu, the Ascendant in Mesha.
import { vedicBoxesOf } from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import { type MessageKey, type Params, tIn } from '../i18n/index.svelte.js';
import type { Direction } from './figure.js';
import { vedicPayloadFixture } from './test-fixtures.js';
import {
  boxKey,
  boxKeys,
  northBox,
  northShape,
  northStep,
  regionsOf,
  regionText,
  southStep,
  vedicNavigate,
} from './vedic-figure.js';

const en = (key: MessageKey, params?: Params) => tIn('en', key, params);
const NAME: Record<string, string> = {
  sun: 'Sun',
  moon: 'Moon',
  mars: 'Mars',
  mercury: 'Mercury',
  jupiter: 'Jupiter',
  venus: 'Venus',
  saturn: 'Saturn',
  rahu: 'Rahu',
  ketu: 'Ketu',
};
const graha = (id: string) => NAME[id] ?? id;
const payload = vedicPayloadFixture();
const boxes = vedicBoxesOf(payload);

describe('the keys and the reading order', () => {
  it('are twelve per layout, in the order the boxes are read: houses 1 to 12 (North), the signs from Aries (South)', () => {
    expect(boxKeys('north')[0]).toBe('vedic.north.box.1');
    expect(boxKeys('south')[11]).toBe('vedic.south.box.12');
    expect(boxKeys('north')).toHaveLength(12);
    expect(new Set([...boxKeys('north'), ...boxKeys('south')]).size).toBe(24);
    expect(boxKey('south', 5)).toBe('vedic.south.box.5');
  });
});

describe('the boxes are signs, put by the rashi of each graha', () => {
  it('South has the signs in their own order; North turns them so that house 1 is the Ascendant sign', () => {
    const south = regionsOf(boxes.south as never, 'south') ?? [];
    expect(south.map((r) => r.sign)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(south.filter((r) => r.ascendant).map((r) => r.sign)).toEqual([1]);
    // An Ascendant in sign 4 (Karka): house h holds sign ((4 + h - 2) mod 12) + 1.
    const karka = {
      boxes: (boxes.north?.boxes ?? []).map((b) => {
        const { ascendant: _drop, ...rest } = b;
        return b.sign === 4 ? { ...rest, ascendant: true as const } : rest;
      }),
    };
    const north = regionsOf(karka, 'north') ?? [];
    expect(north.map((r) => r.sign)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]);
    expect(north[0]?.ascendant).toBe(true);
    // The Sun (Makara, sign 10) stands in house 7 of that chart.
    expect(north.find((r) => r.grahas.some((g) => g.body === 'sun'))?.id).toBe(7);
  });

  it('North without the Ascendant has no boxes: it is not drawn (nothing invents an Ascendant)', () => {
    const none = vedicBoxesOf({
      ...payload,
      lagna: { status: 'unavailable', reason: 'location_required' },
    });
    expect(none.north).toBeNull();
    expect(none.south).not.toBeNull();
    expect(regionsOf(none.south as never, 'north')).toBeNull();
    const south = regionsOf(none.south as never, 'south') ?? [];
    expect(south.some((r) => r.ascendant)).toBe(false);
    expect(south.find((r) => r.sign === 10)?.grahas.map((g) => g.body)).toEqual([
      'sun',
      'venus',
      'rahu',
    ]);
  });

  it('the grahas of each box equal the rows of the table by rashi, whatever house the payload gives them', () => {
    // The table lists each graha with its rashi: group its rows by rashi and compare with the picture's boxes (the table twin).
    const rashiIds = Object.keys(payload.labels?.rashi ?? {});
    const byRashi = new Map<string, string[]>();
    for (const g of payload.grahas) byRashi.set(g.rashi, [...(byRashi.get(g.rashi) ?? []), g.body]);
    for (const layout of ['north', 'south'] as const) {
      const regions =
        regionsOf((layout === 'north' ? boxes.north : boxes.south) as never, layout) ?? [];
      expect(regions).toHaveLength(12);
      for (const r of regions) {
        const rashi = rashiIds[r.sign - 1] as string;
        expect(
          r.grahas.map((g) => g.body),
          `${layout} box ${r.id} (${rashi})`,
        ).toEqual(byRashi.get(rashi) ?? []);
        for (const g of r.grahas)
          expect(g.retrograde).toBe(payload.grahas.find((x) => x.body === g.body)?.retrograde);
      }
      // Every graha of the table is in exactly one box.
      expect(regions.flatMap((r) => r.grahas.map((g) => g.body)).sort()).toEqual(
        payload.grahas.map((g) => g.body).sort(),
      );
    }
  });

  it('a box is by sign even when the payload house says otherwise (the equal houses)', () => {
    const skewed = {
      ...payload,
      options: { ...payload.options, house_system: 'equal' as const },
      grahas: payload.grahas.map((g) => ({
        ...g,
        house: g.house === null ? null : ((g.house + 4) % 12) + 1,
      })),
    };
    const b = vedicBoxesOf(skewed);
    expect(b.north?.equalHouses).toBe(true);
    const regions = regionsOf(b.north as never, 'north') ?? [];
    expect(regions.find((r) => r.grahas.some((g) => g.body === 'sun'))?.sign).toBe(10);
  });
});

describe('the text of a box (its row of the table twin)', () => {
  it('names the house, the sign, the rashi and the grahas, with the Ascendant first and the retrograde ones marked', () => {
    const north = regionsOf(boxes.north as never, 'north') ?? [];
    expect(regionText(north[0] as never, 'north', en, graha)).toBe(
      'House 1, sign 1, Mesha: Ascendant',
    );
    expect(regionText(north[9] as never, 'north', en, graha)).toBe(
      'House 10, sign 10, Makara: Sun, Venus (retrograde), Rahu',
    );
    expect(regionText(north[1] as never, 'north', en, graha)).toBe(
      'House 2, sign 2, Vrishabha: no grahas',
    );
    const south = regionsOf(boxes.south as never, 'south') ?? [];
    expect(regionText(south[8] as never, 'south', en, graha)).toBe(
      'Sign 9, Dhanu: Mercury (retrograde), Saturn',
    );
  });

  it('says it in Chinese too, with no 会 and no sentence about what anything means', () => {
    const zh = (key: MessageKey, params?: Params) => tIn('zh-CN', key, params);
    const north = regionsOf(boxes.north as never, 'north') ?? [];
    const text = regionText(north[9] as never, 'north', zh, (id) => NAME[id] ?? id);
    expect(text).toBe('第 10 宫，星座 10（Makara）：Sun, Venus (逆行), Rahu');
    expect(text).not.toContain('会');
  });
});

describe('where an arrow key leads', () => {
  const ARROWS: Direction[] = ['Left', 'Right', 'Up', 'Down'];
  it('North goes to the neighbour the diamond has in that direction, and stays where there is none', () => {
    // House 1 is the top kite: Left to the triangle of house 2, Right to house 12 (the top-right triangle), Up nowhere.
    expect(northStep(1, 'Left')).toBe(2);
    expect(northStep(1, 'Right')).toBe(12);
    expect(northStep(1, 'Up')).toBe(1);
    // Down from the top kite: the left and the right kites are equally near (a tie goes to the lower house).
    expect(northStep(1, 'Down')).toBe(4);
    expect(northStep(4, 'Down')).toBe(5);
    expect(northStep(4, 'Right')).toBe(1);
    expect(northStep(4, 'Left')).toBe(4);
    expect(northStep(7, 'Up')).toBe(4);
    expect(northStep(10, 'Up')).toBe(11);
    // A corner triangle goes to the box it touches.
    expect(northStep(2, 'Down')).toBe(3);
    expect(northStep(12, 'Left')).toBe(1);
  });

  it('every house of the diamond can be reached by the arrows from house 1, and every arrow leads to a house', () => {
    const seen = new Set<number>([1]);
    const todo = [1];
    while (todo.length) {
      const h = todo.pop() as number;
      for (const d of ARROWS) {
        const to = northStep(h, d);
        expect(to).toBeGreaterThanOrEqual(1);
        expect(to).toBeLessThanOrEqual(12);
        if (!seen.has(to)) {
          seen.add(to);
          todo.push(to);
        }
      }
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('South goes by the grid: Aries is the second box of the top row, the signs run clockwise, the middle is crossed', () => {
    expect(southStep(1, 'Left')).toBe(12); // Pisces, the top-left corner
    expect(southStep(1, 'Right')).toBe(2); // Taurus
    expect(southStep(1, 'Up')).toBe(1);
    expect(southStep(1, 'Down')).toBe(8); // across the empty middle to Scorpio (column 1, row 3)
    expect(southStep(3, 'Down')).toBe(4); // Gemini (top right) to Cancer
    expect(southStep(6, 'Up')).toBe(5);
    expect(southStep(12, 'Down')).toBe(11);
    expect(southStep(11, 'Right')).toBe(4); // Aquarius across the middle to Cancer
    expect(southStep(4, 'Left')).toBe(11);
    expect(southStep(9, 'Left')).toBe(9);
  });

  it('every sign of the square can be reached by the arrows from Aries', () => {
    const seen = new Set<number>([1]);
    const todo = [1];
    while (todo.length) {
      const s = todo.pop() as number;
      for (const d of ARROWS) {
        const to = southStep(s, d);
        if (!seen.has(to)) {
          seen.add(to);
          todo.push(to);
        }
      }
    }
    expect(seen.size).toBe(12);
  });

  it('Home is the first box (house 1, Aries), End the last, and a key that is not a box stays', () => {
    for (const layout of ['north', 'south'] as const) {
      const go = vedicNavigate(layout);
      expect(go(boxKey(layout, 7), 'Home')).toBe(boxKey(layout, 1));
      expect(go(boxKey(layout, 3), 'End')).toBe(boxKey(layout, 12));
      expect(go('vedic.north.body.sun', 'Left')).toBe('vedic.north.body.sun');
    }
    expect(vedicNavigate('south')('vedic.south.box.1', 'Right')).toBe('vedic.south.box.2');
    expect(vedicNavigate('north')('vedic.north.box.1', 'Left')).toBe('vedic.north.box.2');
  });
});

describe('the hit area of a North house', () => {
  it('is the box of its triangle or kite, and a path that closes on itself', () => {
    expect(northBox(1)).toEqual({ x: 170, y: 20, w: 300, h: 300 });
    expect(northBox(2)).toEqual({ x: 20, y: 20, w: 300, h: 150 });
    expect(northShape(2)).toBe('M20 20L320 20L170 170Z');
    for (let h = 1; h <= 12; h++) expect(northShape(h).endsWith('Z')).toBe(true);
  });
});

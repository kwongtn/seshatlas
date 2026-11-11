import { TimeWindow } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import {
  clockText,
  controlTally,
  hasCounts,
  rankWindows,
  type Support,
  windowClock,
} from './soft.js';

const variant = { civil: 'tz', school: 'common', gender: 'female', place: null } as const;

/** A window with a count; `control` is a list of [held, tried] for shifts -120, -100, ... in that order. */
function win(
  start: number,
  held: number,
  tried: number,
  control: [number, number][] = [],
  stable: boolean | null = null,
) {
  return TimeWindow.parse({
    id: `${start}-${start + 3_600_000}`,
    start,
    end: start + 3_600_000,
    variants: [variant],
    local: [
      {
        civil: 'tz',
        place: null,
        from: '1990-05-01T08:00:00',
        to: '1990-05-01T09:00:00',
        offset_s: 28_800,
      },
    ],
    supported_by: [],
    support: {
      held,
      tried,
      control: control.map(([h, t], i) => ({ shift_min: -120 + i * 20, held: h, tried: t })),
      holdout_stable: stable,
    },
  });
}

function sup(w: TimeWindow): Support {
  if (!w.support) throw new Error('window has no support');
  return w.support;
}

describe('rankWindows', () => {
  it('puts the best share of held out of tried first, whatever the counts add up to', () => {
    // 1/2 beats 3/8 although 3 > 1: the share compares, not the count.
    const out = rankWindows([win(3, 3, 8), win(1, 1, 2), win(2, 4, 4)]);
    expect(out.map((w) => w.start)).toEqual([2, 1, 3]);
  });

  it('puts a window with nothing tried last, and breaks a tie by start', () => {
    const out = rankWindows([win(9, 0, 0), win(5, 1, 2), win(4, 2, 4), win(7, 0, 3)]);
    expect(out.map((w) => w.start)).toEqual([4, 5, 7, 9]);
  });

  it('leaves out a window that has no count and does not change its input', () => {
    const plain = TimeWindow.parse({ ...win(1, 1, 1), support: undefined });
    const input = [win(5, 0, 1), plain, win(4, 1, 1)];
    const before = input.map((w) => w.id);
    expect(rankWindows(input).map((w) => w.start)).toEqual([4, 5]);
    expect(input.map((w) => w.id)).toEqual(before);
    expect(hasCounts([plain])).toBe(false);
    expect(hasCounts(input)).toBe(true);
  });

  it('is the same in any input order', () => {
    const ws = [win(1, 1, 3), win(2, 2, 3), win(3, 2, 3), win(4, 0, 0), win(5, 1, 3)];
    const a = rankWindows(ws).map((w) => w.id);
    const b = rankWindows([...ws].reverse()).map((w) => w.id);
    expect(b).toEqual(a);
  });
});

describe('controlTally', () => {
  it('counts the shifted copies that held at least as often as the window itself', () => {
    // Own share 2/4. Copies: 0/4 (below), 2/4 (equal), 3/4 (above), 1/2 (equal), 0/0 (nothing tried: not counted).
    const w = win(1, 2, 4, [
      [0, 4],
      [2, 4],
      [3, 4],
      [1, 2],
      [0, 0],
    ]);
    expect(controlTally(sup(w))).toEqual({ asOften: 3, counted: 4 });
  });

  it('is null when the window tried nothing, or no copy could be counted', () => {
    expect(controlTally(sup(win(1, 0, 0, [[1, 2]])))).toBeNull();
    expect(controlTally(sup(win(1, 1, 2, [[0, 0]])))).toBeNull();
    expect(controlTally(sup(win(1, 1, 2)))).toBeNull();
  });

  it('counts a capped copy (tried 0) as not counted, not as a copy that held less', () => {
    const w = win(1, 1, 1, [
      [0, 0],
      [0, 0],
      [1, 1],
    ]);
    expect(controlTally(sup(w))).toEqual({ asOften: 1, counted: 1 });
  });
});

describe('window text', () => {
  it('shows the first clock as the engine gave it and counts the others', () => {
    const w = win(1, 1, 1);
    expect(windowClock(w)).toEqual({
      from: '1990-05-01 08:00:00',
      to: '1990-05-01 09:00:00',
      more: 0,
    });
    const two = TimeWindow.parse({ ...w, local: [...w.local, { ...w.local[0], civil: 'lmt' }] });
    expect(windowClock(two).more).toBe(1);
  });

  it('falls back to the UTC instants when a window has no local clock', () => {
    const w = TimeWindow.parse({ ...win(0, 1, 1), local: [] });
    expect(windowClock(w)).toEqual({
      from: '1970-01-01T00:00:00.000Z',
      to: '1970-01-01T01:00:00.000Z',
      more: 0,
    });
  });

  it('only swaps the T for a space', () => {
    expect(clockText('1982-01-01T05:10')).toBe('1982-01-01 05:10');
  });
});

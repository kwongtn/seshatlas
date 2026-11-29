// The pure parts of the two Feng Shui pictures (MM.D): which plates a chart holds, the plate drawn, the marks with the text of their row,
// the notes under a picture. No DOM: the scenes are core's own, built from the probe charts (computed, not published values).
import {
  buildFengShuiMansionsScene,
  buildFengShuiPlateScene,
  type FengShuiPlateInput,
  fengShuiMansionsOf,
  fengShuiPlateOf,
  fengShuiWords,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import {
  effectivePlate,
  FENG_SHUI_VIEW_ORIENTATIONS,
  mansionsMarks,
  notesOf,
  plateMarks,
  platesOf,
} from './feng-shui-figure.js';
import { fengShuiPayloadFixture, fengShuiPropertyPayloadFixture } from './test-fixtures.js';

const S = fengShuiWords('en').scene;
const plateOf = (p = fengShuiPayloadFixture()) => fengShuiPlateOf(p, 'en') as FengShuiPlateInput;

describe('the plates a chart holds', () => {
  it('are the flying stars, the annual plate and, for a typed date, the monthly plate, in that order', () => {
    expect(platesOf(plateOf())).toEqual(['natal', 'annual', 'monthly']);
  });
  it('are the flying stars alone for a property with no typed year, and none for a chart with neither', () => {
    expect(platesOf(plateOf(fengShuiPropertyPayloadFixture()))).toEqual(['natal']);
    expect(platesOf(null)).toEqual([]);
    const none = fengShuiPropertyPayloadFixture();
    none.flying_stars = { status: 'unavailable', reason: 'facing_missing' };
    expect(platesOf(fengShuiPlateOf(none, 'en'))).toEqual([]);
  });
  it('are drawn as asked when the chart holds them, else the first it holds (never a plate it lacks)', () => {
    expect(effectivePlate('annual', ['natal', 'annual', 'monthly'])).toBe('annual');
    expect(effectivePlate('monthly', ['natal'])).toBe('natal');
    expect(effectivePlate('natal', ['annual'])).toBe('annual');
    expect(effectivePlate('natal', [])).toBeNull();
  });
});

describe('the marks', () => {
  const compass = (orientation: 'south_up' | 'north_up') =>
    buildFengShuiMansionsScene(fengShuiMansionsOf(fengShuiPayloadFixture(), 'en') as never, {
      strings: S,
      orientation,
    });
  it('of the compass are the eight sectors in the payload order, with the text of their table row, and a hit shape that follows the orientation', () => {
    const south = compass('south_up');
    const north = compass('north_up');
    expect(south && north).toBeTruthy();
    const a = mansionsMarks(south as never, 'south_up');
    const b = mansionsMarks(north as never, 'north_up');
    expect(a.map((m) => m.key)).toEqual(
      ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((d) => `fengshui.mansions.sector.${d}`),
    );
    expect(a[0]?.label).toBe('N, Wu Gui (五鬼)');
    expect(b.map((m) => m.label)).toEqual(a.map((m) => m.label));
    // Only places move: the same sector is somewhere else.
    expect(a[0]?.box).not.toEqual(b[0]?.box);
    expect(a[0]?.shape).toMatchObject({ kind: 'path' });
    expect(a.every((m) => m.box && m.box.w > 0 && m.box.h > 0)).toBe(true);
  });
  it('of the plate are the nine cells in the order of the pack, with the text of their table row; the annual plate has one star in a cell', () => {
    const input = plateOf();
    const natal = buildFengShuiPlateScene(input, { strings: S });
    const annual = buildFengShuiPlateScene(input, { strings: S, plate: 'annual' });
    expect(plateMarks(natal as never, input).map((m) => m.label)).toEqual([
      'SE, base 8, mountain 4, water 5',
      'S, base 4, mountain 9, water 9',
      'SW, base 6, mountain 2, water 7',
      'E, base 7, mountain 3, water 6',
      'centre, base 9, mountain 5, water 4',
      'W, base 2, mountain 7, water 2',
      'NE, base 3, mountain 8, water 1',
      'N, base 5, mountain 1, water 8',
      'NW, base 1, mountain 6, water 3',
    ]);
    expect(plateMarks(annual as never, input)[0]?.label).toBe('SE, star 9');
  });
});

describe('the notes under a picture', () => {
  it('are the lines of the background layer, one entry for each note (a wrapped note is joined)', () => {
    const input = plateOf();
    const scene = buildFengShuiPlateScene(input, { strings: S });
    const notes = notesOf(scene as never);
    expect(notes).toContain('South at the top');
    expect(notes).toContain(S.corners);
    expect(notes).toContain('Period 9');
    expect(notes.some((n) => n.startsWith('Mountain plate: '))).toBe(true);
    const north = notesOf(
      buildFengShuiPlateScene(input, { strings: S, orientation: 'north_up' }) as never,
    );
    expect(north).toContain('North at the top');
  });
  it('are none for a scene without a background layer', () => {
    expect(notesOf({ layers: [] })).toEqual([]);
  });
});

describe('the choices', () => {
  it('are the two orientations the export route takes', () => {
    expect([...FENG_SHUI_VIEW_ORIENTATIONS]).toEqual(['south_up', 'north_up']);
  });
});

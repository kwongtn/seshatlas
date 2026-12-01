// The address of the print view (ADR-0072) and its closed words: the kind, for the Vedic picture the layout (MM.5f) and for the Feng Shui
// pictures the orientation and the plate (MM.D).
import { describe, expect, it } from 'vitest';
import {
  kindOf,
  PRINT_KIND,
  printHref,
  validLayout,
  validOrientation,
  validPlate,
} from './print.js';

describe('the print address', () => {
  it('names the Vedic tab, and its layout only for it', () => {
    expect(PRINT_KIND.vedic).toBe('vedic');
    expect(kindOf('vedic')).toBe('vedic');
    expect(printHref('abc', 'vedic', '2026-11-05')).toMatch(/\?kind=vedic&as_of=2026-11-05$/);
    expect(printHref('abc', 'vedic', '2026-11-05', 'south')).toMatch(
      /\?kind=vedic&as_of=2026-11-05&layout=south$/,
    );
    expect(printHref('abc', 'vedic', undefined, 'north')).toMatch(/\?kind=vedic&layout=north$/);
    // The other pictures have no Vedic layout word, and a table-only chart has no print view.
    expect(printHref('abc', 'western-astrology', '2026-11-05', 'south')).toMatch(
      /\?kind=western&as_of=2026-11-05$/,
    );
    // KP gained its first picture in MM.D wave 3, so it has a print view now (approved flip: it was null); the Vedic layout word is not its own.
    expect(printHref('abc', 'kp', undefined, 'south')).toMatch(/\/print\?kind=kp$/);
    // Human Design gained its picture in MM.D wave 4 (approved flip: it was null); the Vedic layout word is not its own.
    expect(printHref('abc', 'human-design', undefined, 'south')).toMatch(
      /\/print\?kind=human-design$/,
    );
  });

  it('reads the layout word from a closed list: any other word is North and is never kept', () => {
    expect(validLayout('south')).toBe('south');
    expect(validLayout('north')).toBe('north');
    expect(validLayout('dasha')).toBe('dasha');
    expect(validLayout('nakshatra')).toBe('nakshatra');
    expect(validLayout('ashtakavarga')).toBe('ashtakavarga');
    // The words of the Western grid and the Mesoamerican cycles (MM.D wave 3).
    expect(validLayout('counts')).toBe('counts');
    expect(validLayout('cycles')).toBe('cycles');
    for (const bad of [null, '', 'east', 'SOUTH', 'south ', '<b>x</b>', '__proto__', 'constructor'])
      expect(validLayout(bad), String(bad)).toBe('north');
  });
});

describe('the print address of the Mesoamerican and Feng Shui tabs (MM.D)', () => {
  it('names the two tabs, from the kinds registry', () => {
    expect(PRINT_KIND.mesoamerican).toBe('mesoamerican');
    expect(PRINT_KIND.fengshui).toBe('feng-shui');
    expect(kindOf('mesoamerican')).toBe('mesoamerican');
    expect(kindOf('feng-shui')).toBe('fengshui');
    expect(printHref('abc', 'mesoamerican', '2026-11-05')).toMatch(
      /\?kind=mesoamerican&as_of=2026-11-05$/,
    );
    expect(printHref('abc', 'feng-shui', '2026-11-05')).toMatch(
      /\?kind=fengshui&as_of=2026-11-05$/,
    );
  });

  it('adds the orientation and the plate for Feng Shui only, never a layout, and nothing for another tab', () => {
    expect(
      printHref('abc', 'feng-shui', '2026-11-05', 'south', {
        orientation: 'north_up',
        plate: 'annual',
      }),
    ).toMatch(/\?kind=fengshui&as_of=2026-11-05&orientation=north_up&plate=annual$/);
    expect(printHref('abc', 'feng-shui', undefined, undefined, { plate: 'monthly' })).toMatch(
      /\?kind=fengshui&plate=monthly$/,
    );
    for (const tab of ['mesoamerican', 'vedic', 'western-astrology'] as const)
      expect(
        printHref('abc', tab, '2026-11-05', undefined, {
          orientation: 'north_up',
          plate: 'annual',
        }),
        tab,
      ).not.toMatch(/orientation|plate/);
  });

  it('reads the orientation and the plate from closed lists: any other word is the default and is never kept', () => {
    expect(validOrientation('north_up')).toBe('north_up');
    expect(validOrientation('south_up')).toBe('south_up');
    expect(validPlate('annual')).toBe('annual');
    expect(validPlate('monthly')).toBe('monthly');
    expect(validPlate('natal')).toBe('natal');
    for (const bad of [
      null,
      '',
      'east',
      'NORTH_UP',
      'north_up ',
      '<b>x</b>',
      '__proto__',
      'constructor',
    ]) {
      expect(validOrientation(bad), String(bad)).toBe('south_up');
      expect(validPlate(bad), String(bad)).toBe('natal');
    }
  });
});

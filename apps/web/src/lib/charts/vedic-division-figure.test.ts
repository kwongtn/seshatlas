// The pure parts of the division of the two Vedic squares (MM.D V-3): the closed words of the option, the divisions a payload holds, the print
// address, the options the Save dialog sends and the refusal the route may answer. The screen is `VedicChart.division.svelte.test.ts`.
import { AppError, type VedicPayload } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { exportGates, reasonOf } from './export.js';
import { exportOptions, type PictureState } from './picture-state.svelte.js';
import { printHref } from './print.js';
import { divisionLabel, heldDivisions, VEDIC_DIVISIONS, validDivision } from './vedic-figure.js';

const payload = (vargas: unknown, names: Record<string, string> = { '9': 'Navamsa' }) =>
  ({ vargas, labels: { vargas: names } }) as unknown as Pick<VedicPayload, 'vargas' | 'labels'>;
const rows = (...vargas: number[]) => ({
  status: 'ok',
  set: 'x',
  rules: 'y',
  lagna: { status: 'ok' },
  rows: vargas.map((varga) => ({ varga, lagna: 'mesha', grahas: {} })),
});

describe('the words of the option', () => {
  it('are the sixteen divisions of the pack, d1 first, and no other', () => {
    expect(VEDIC_DIVISIONS).toHaveLength(16);
    expect(VEDIC_DIVISIONS[0]).toBe('d1');
    for (const d of ['d5', 'd6', 'd8', 'd11']) expect(VEDIC_DIVISIONS).not.toContain(d);
  });

  it('are read from a closed list: any other word is the birth chart and is never kept', () => {
    expect(validDivision('d9')).toBe('d9');
    expect(validDivision('d60')).toBe('d60');
    for (const bad of [null, undefined, '', 'D9', 'd5', 'd61', '9', 'navamsa', '<b>', '__proto__'])
      expect(validDivision(bad as string | null), String(bad)).toBe('d1');
  });

  it('are labelled with their number and their name, or the number alone', () => {
    expect(divisionLabel('d9', 'Navamsa')).toBe('D9, Navamsa');
    expect(divisionLabel('d9', undefined)).toBe('D9');
    expect(divisionLabel('d1', 'Rashi')).toBe('D1, Rashi');
  });
});

describe('the divisions a payload holds', () => {
  it('are those of the block, in the order of the list, with their names; none while the block is off or has no table', () => {
    expect(heldDivisions(payload(rows(9, 1, 4)))).toEqual([
      { value: 'd1', name: undefined },
      { value: 'd4', name: undefined },
      { value: 'd9', name: 'Navamsa' },
    ]);
    expect(heldDivisions(payload(undefined))).toEqual([]);
    expect(heldDivisions(payload({ status: 'unavailable', reason: 'not_in_pack' }))).toEqual([]);
    // A number the list does not have (a held-back division) is not offered.
    expect(heldDivisions(payload(rows(5, 6, 8, 11)))).toEqual([]);
  });
});

describe('the print address', () => {
  it('names the division of the squares only, and leaves d1 out', () => {
    expect(printHref('abc', 'vedic', '2026-11-05', 'north', undefined, 'd9')).toMatch(
      /\?kind=vedic&as_of=2026-11-05&layout=north&division=d9$/,
    );
    expect(printHref('abc', 'vedic', '2026-11-05', 'south', undefined, 'd60')).toMatch(
      /&layout=south&division=d60$/,
    );
    expect(printHref('abc', 'vedic', '2026-11-05', 'north', undefined, 'd1')).toMatch(
      /&layout=north$/,
    );
    expect(printHref('abc', 'vedic', '2026-11-05', 'north')).toMatch(/&layout=north$/);
    for (const layout of ['dasha', 'nakshatra'] as const)
      expect(printHref('abc', 'vedic', '2026-11-05', layout, undefined, 'd9')).toMatch(
        new RegExp(`&layout=${layout}$`),
      );
    expect(printHref('abc', 'western-astrology', '2026-11-05', 'north', undefined, 'd9')).toMatch(
      /\?kind=western&as_of=2026-11-05$/,
    );
  });
});

describe('the options the Save dialog sends', () => {
  const state = (division?: 'd1' | 'd9'): PictureState => ({
    western: null,
    ziwei: null,
    bazi: null,
    vedic: { density: 'full', layout: 'north', ...(division ? { division } : {}) },
    mesoamerican: null,
    numerology: null,
    hebrew: null,
    fengshui: null,
  });

  it('carry the division with the two squares, never with the other pictures, and nothing for d1 or none', () => {
    for (const kind of ['vedic-north', 'vedic-south'] as const) {
      expect(exportOptions(kind, state('d9'))).toEqual({ density: 'full', division: 'd9' });
      expect(exportOptions(kind, state('d1'))).toEqual({ density: 'full' });
      expect(exportOptions(kind, state())).toEqual({ density: 'full' });
    }
    for (const kind of ['vedic-dasha', 'vedic-nakshatra'] as const)
      expect(exportOptions(kind, state('d9'))).toEqual({ density: 'full' });
    expect(exportOptions('western', state('d9'))).toEqual({});
  });
});

describe('the refusal for a division the chart does not hold', () => {
  it('is a plain sentence of its own, a refusal with no fix to follow', () => {
    const gates = exportGates({ redaction_min: 'none' }, {
      redaction_defaults: { clipboard: 'none', file: 'none' },
      redaction_options: { keep_birth_data: false, keep_locations: false, coarsen_dates: null },
    } as never);
    const r = reasonOf(
      new AppError('VALIDATION_FAILED', {
        detail: 'x',
        errors: [
          { code: 'CHART_DIVISION_NOT_HELD', detail: 'x', pointer: '/body/options/division' },
        ],
      }),
      gates,
      'Ada',
    );
    expect(r).toMatchObject({ key: 'charts.export.refused.division', fixes: [], refusal: true });
  });
});

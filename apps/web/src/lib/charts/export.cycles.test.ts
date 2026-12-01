// What the Mesoamerican and Feng Shui pictures add to the export dialog's logic (MM.D, wave 1): the kinds of each tab (from the registry), the
// options each file takes from what the page shows (the detail; which end is at the top; the plate), and the plain sentence of a refusal of
// a switched-off system for each tab. `export.test.ts` keeps the rest.
import { AppError, ChartExportBody } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import {
  EXPORT_KINDS,
  exportGates,
  firstKind,
  hasPicture,
  KIND_LABEL,
  reasonOf,
} from './export.js';
import { exportOptions, type PictureState } from './picture-state.svelte.js';

const NONE: PictureState = {
  western: null,
  ziwei: null,
  bazi: null,
  vedic: null,
  mesoamerican: null,
  numerology: null,
  hebrew: null,
  fengshui: null,
};
const gates = exportGates({ redaction_min: 'none' }, null);
const off = new AppError('VALIDATION_FAILED', {
  detail: 'x',
  errors: [{ code: 'CHART_SYSTEM_OFF', detail: 'x' }],
});

describe('the tabs that have a picture since MM.D', () => {
  it('Mesoamerican has the birth day, Feng Shui the compass and the plate, in that order, each with its name', () => {
    // MM.D wave 3 gained the cycles picture and the ring of the 24 mountains, each by addition after the ones of wave 1 (approved flips).
    expect(EXPORT_KINDS.mesoamerican).toEqual(['mesoamerican-birth', 'mesoamerican-cycles']);
    expect(EXPORT_KINDS['feng-shui']).toEqual([
      'fengshui-mansions',
      'fengshui-plate',
      'fengshui-facing',
    ]);
    expect(hasPicture('mesoamerican')).toBe(true);
    expect(hasPicture('feng-shui')).toBe(true);
    expect(firstKind('feng-shui')).toBe('fengshui-mansions');
    expect(KIND_LABEL['mesoamerican-birth']).toBe('charts.export.kind.mesoamerican-birth');
    expect(KIND_LABEL['fengshui-plate']).toBe('charts.export.kind.fengshui-plate');
  });
  it('and the other tabs of tables only have none yet (Hebrew and Numerology gained theirs in wave 2, KP in wave 3, Human Design in wave 4: approved flips, mm-diagrams-status 4.4)', () => {
    for (const tab of ['gematria'] as const) expect(hasPicture(tab), tab).toBe(false);
    expect(hasPicture('kp')).toBe(true);
    expect(hasPicture('human-design')).toBe(true);
  });
});

describe('the options a picture publishes', () => {
  const state: PictureState = {
    ...NONE,
    mesoamerican: { density: 'full' },
    fengshui: {
      density: 'glyphs',
      orientation: 'north_up',
      plate: 'monthly',
      kind: 'fengshui-plate',
    },
  };
  it('are the detail for the birth day, the detail and the end at the top for the compass, and the plate drawn as well for the plate', () => {
    expect(exportOptions('mesoamerican-birth', state)).toEqual({ density: 'full' });
    expect(exportOptions('fengshui-mansions', state)).toEqual({
      density: 'glyphs',
      orientation: 'north_up',
    });
    expect(exportOptions('fengshui-plate', state)).toEqual({
      density: 'glyphs',
      orientation: 'north_up',
      plate: 'monthly',
    });
  });
  it('are the server defaults (nothing) when no picture has published, and only those of the picture asked for', () => {
    for (const kind of ['mesoamerican-birth', 'fengshui-mansions', 'fengshui-plate'] as const) {
      expect(exportOptions(kind, undefined), kind).toEqual({});
      expect(exportOptions(kind, NONE), kind).toEqual({});
    }
    expect(exportOptions('western', state)).toEqual({});
    expect(exportOptions('vedic-north', state)).toEqual({});
  });
  it('make a request the route takes: the option keys are the ones the kind lists', () => {
    for (const kind of ['mesoamerican-birth', 'fengshui-mansions', 'fengshui-plate'] as const) {
      const body = {
        chart: kind,
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        options: exportOptions(kind, state),
      };
      expect(ChartExportBody.safeParse(body).success, kind).toBe(true);
    }
    // A key the kind does not list is refused: the compass takes no plate, the birth day takes no orientation.
    expect(
      ChartExportBody.safeParse({ chart: 'fengshui-mansions', options: { plate: 'natal' } })
        .success,
    ).toBe(false);
    expect(
      ChartExportBody.safeParse({
        chart: 'mesoamerican-birth',
        options: { orientation: 'south_up' },
      }).success,
    ).toBe(false);
  });
});

describe('the refusal of a switched-off system', () => {
  it('names the system of the tab that asked, and the Vedic sentence stays the default', () => {
    expect(reasonOf(off, gates, 'x', 'minimal', 'mesoamerican-birth')).toMatchObject({
      key: 'charts.mm.pic.off',
      refusal: true,
      fixes: [],
    });
    for (const kind of ['fengshui-mansions', 'fengshui-plate'] as const)
      expect(reasonOf(off, gates, 'x', 'minimal', kind).key, kind).toBe('charts.fs.pic.off');
    expect(reasonOf(off, gates, 'x', 'minimal', 'vedic-north').key).toBe(
      'charts.export.refused.off',
    );
    expect(reasonOf(off, gates, 'x').key).toBe('charts.export.refused.off');
  });
  it('leaves the other refusals as they are for the new kinds: the chart gate and a chart that cannot be had', () => {
    const calc = new AppError('VALIDATION_FAILED', {
      detail: 'x',
      errors: [{ code: 'CHART_NOT_COMPUTABLE', detail: 'x' }],
    });
    expect(reasonOf(calc, gates, 'x', 'minimal', 'fengshui-plate').key).toBe(
      'charts.export.err.calc',
    );
    const gate = new AppError('CONSENT_REQUIRED', {
      detail: 'x',
      errors: [{ code: 'CHARTS_WITHHELD', detail: 'x' }],
    });
    expect(reasonOf(gate, gates, 'Ada', 'minimal', 'mesoamerican-birth')).toMatchObject({
      key: 'charts.export.refused.birth',
      refusal: true,
    });
  });
});

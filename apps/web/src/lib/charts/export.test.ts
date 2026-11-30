// The picture dialog's explanations without the screen (ADR-0073): which choices the gates forbid (the same core functions the
// server uses), the plain reason for each problem the route answers, and the options a picture publishes.
import { AppError, type Settings } from '@seshatlas/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settings } from '../../test/fixtures.js';
import {
  DEFAULT_FILE_CHOICE,
  EXPORT_KINDS,
  exportGates,
  fileFields,
  KIND_LABEL,
  readFileChoice,
  reasonOf,
  writeFileChoice,
} from './export.js';
import { exportOptions, type PictureState } from './picture-state.svelte.js';
import { kindOf, PRINT_KIND } from './print.js';

const profile = (
  file: Settings['redaction_defaults']['file'],
  options: Partial<Settings['redaction_options']> = {},
) =>
  settings({
    redaction_defaults: { clipboard: 'none', file },
    redaction_options: {
      keep_birth_data: false,
      keep_locations: false,
      coarsen_dates: null,
      ...options,
    },
  });
const floor = (redaction_min: 'none' | 'pseudonymize' | 'strip') => ({ redaction_min });

describe('exportGates (the same rules as the server)', () => {
  it('lets everything out under none', () => {
    expect(exportGates(floor('none'), profile('none'))).toEqual({
      profile: 'none',
      charts: true,
      why: null,
      place: true,
    });
  });
  it('a pseudonymised file keeps charts home until the birth data is kept, and the place until places are kept', () => {
    expect(exportGates(floor('none'), profile('pseudonymize'))).toMatchObject({
      charts: false,
      why: 'birth',
      place: false,
    });
    expect(
      exportGates(floor('none'), profile('pseudonymize', { keep_birth_data: true })),
    ).toMatchObject({ charts: true, place: false });
    expect(
      exportGates(
        floor('none'),
        profile('pseudonymize', { keep_birth_data: true, keep_locations: true }),
      ),
    ).toMatchObject({ charts: true, place: true });
  });
  it("a person's own floor makes it stricter, and strip never lets a chart out", () => {
    expect(exportGates(floor('pseudonymize'), profile('none'))).toMatchObject({
      profile: 'pseudonymize',
      charts: false,
    });
    expect(
      exportGates(floor('none'), profile('strip', { keep_birth_data: true, keep_locations: true })),
    ).toMatchObject({ profile: 'strip', charts: false, why: 'strip' });
  });
  it('month-only dates keep charts home even where the birth data is kept', () => {
    expect(
      exportGates(
        floor('none'),
        profile('pseudonymize', { keep_birth_data: true, coarsen_dates: 'month' }),
      ),
    ).toMatchObject({ charts: false, why: 'coarse' });
  });
  it('claims nothing while the settings are not loaded', () => {
    expect(exportGates(floor('strip'), null)).toMatchObject({ charts: true, place: true });
  });
});

describe('reasonOf', () => {
  const gates = exportGates(floor('none'), profile('pseudonymize'));
  const problem = (code: ConstructorParameters<typeof AppError>[0], finding?: string) =>
    new AppError(code, {
      detail: 'English detail',
      ...(finding ? { errors: [{ code: finding, detail: 'd' }] } : {}),
    });
  it.each([
    [
      'CONSENT_REQUIRED',
      'HEADER_WITHHELD',
      'charts.export.refused.header',
      ['privacy', 'defaults'],
    ],
    [
      'CONSENT_REQUIRED',
      'CHARTS_WITHHELD',
      'charts.export.refused.birth',
      ['exports', 'privacy', 'defaults'],
    ],
    ['CONSENT_REQUIRED', 'CONSENT_REQUIRED', 'charts.export.refused.consent', ['consent']],
    ['VALIDATION_FAILED', 'EXPORT_TOO_MANY_NODES', 'charts.export.err.tooBig', []],
    ['VALIDATION_FAILED', 'EXPORT_TOO_LARGE', 'charts.export.err.tooBig', []],
    ['SERVICE_UNAVAILABLE', 'EXPORT_TIMEOUT', 'charts.export.err.slow', []],
    ['VALIDATION_FAILED', 'EXPORT_SCENE_REFUSED', 'charts.export.err.scene', []],
    ['VALIDATION_FAILED', 'CHART_NOT_COMPUTABLE', 'charts.export.err.calc', []],
    // The North Indian chart without the Ascendant (MM.5f): the place fix link, and the settings that may keep the place home.
    [
      'VALIDATION_FAILED',
      'CHART_NEEDS_PLACE',
      'charts.export.refused.place',
      ['place', 'privacy', 'defaults'],
    ],
    ['VALIDATION_FAILED', 'CHART_SYSTEM_OFF', 'charts.export.refused.off', []],
    ['NETWORK_ERROR', undefined, 'charts.export.err.network', []],
    ['INTERNAL', undefined, 'charts.export.err.other', []],
  ] as const)('%s %s', (code, finding, key, fixes) => {
    const r = reasonOf(problem(code, finding), gates, 'Ada');
    expect(r.key).toBe(key);
    expect(r.fixes).toEqual(fixes);
  });
  it('knows why a chart stays home and names the person only for the words', () => {
    expect(reasonOf(problem('CONSENT_REQUIRED', 'CHARTS_WITHHELD'), gates, 'Ada').params).toEqual({
      why: 'birth',
      name: 'Ada',
    });
  });
  it('anything that is not an AppError is the generic failure, never its message', () => {
    expect(reasonOf(new Error('secret'), gates, 'Ada')).toMatchObject({
      key: 'charts.export.err.other',
      refusal: false,
    });
  });
  it('a character that cannot be drawn names its cause by where the route points, and is a refusal with no link', () => {
    const missing = (pointer: string) =>
      new AppError('VALIDATION_FAILED', {
        detail: 'English detail',
        errors: [{ code: 'OUTLINE_MISSING_GLYPH', detail: 'd', pointer }],
      });
    const at = (pointer: string, header?: 'minimal' | 'label' | 'full') =>
      reasonOf(missing(pointer), gates, 'Ada', header);
    expect(at('/body/header', 'label')).toEqual({
      key: 'charts.export.refused.glyph',
      params: { cause: 'label' },
      fixes: [],
      refusal: true,
      glyph: 'label',
    });
    expect(at('/body/header', 'full').glyph).toBe('both');
    expect(at('/body/text_mode', 'label').glyph).toBe('pack');
    expect(at('/body/text_mode', 'full').params).toEqual({ cause: 'pack' });
  });
});

describe('the file choices', () => {
  afterEach(() => vi.restoreAllMocks());

  it('send the server nothing for the default, and only what each file type takes', () => {
    expect(fileFields(DEFAULT_FILE_CHOICE)).toEqual({ format: 'svg' });
    expect(fileFields({ ...DEFAULT_FILE_CHOICE, size: 4096, background: 'transparent' })).toEqual({
      format: 'svg',
    });
    expect(fileFields({ ...DEFAULT_FILE_CHOICE, editable: true })).toEqual({
      format: 'svg',
      text_mode: 'live',
    });
    // A PNG refuses live text, so an editable choice left over from SVG is not sent with it.
    expect(
      fileFields({ format: 'png', editable: true, size: 4096, background: 'transparent' }),
    ).toEqual({ format: 'png', png_size: 4096, background: 'transparent' });
  });

  it('are remembered on this device, and each field falls back on its own when it is junk', () => {
    expect(readFileChoice()).toEqual(DEFAULT_FILE_CHOICE);
    writeFileChoice({ format: 'png', editable: true, size: 1200, background: 'transparent' });
    expect(readFileChoice()).toEqual({
      format: 'png',
      editable: true,
      size: 1200,
      background: 'transparent',
    });
    localStorage.setItem(
      'seshatlas.charts.export.file',
      JSON.stringify({ format: 'gif', editable: 'yes', size: 999, background: 'red' }),
    );
    expect(readFileChoice()).toEqual(DEFAULT_FILE_CHOICE);
    localStorage.setItem('seshatlas.charts.export.file', '{not json');
    expect(readFileChoice()).toEqual(DEFAULT_FILE_CHOICE);
    localStorage.clear();
  });

  it('are the defaults when storage is blocked, and saving does not throw', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readFileChoice()).toEqual(DEFAULT_FILE_CHOICE);
    expect(() => writeFileChoice(DEFAULT_FILE_CHOICE)).not.toThrow();
  });
});

describe('what each tab can make, and the options a picture publishes', () => {
  it('八字 and Feng Shui have two pictures and Vedic four; the other drawn charts one', () => {
    expect(EXPORT_KINDS).toEqual({
      'western-astrology': ['western'],
      ziwei: ['ziwei'],
      bazi: ['bazi-pillars', 'bazi-sky'],
      mesoamerican: ['mesoamerican-birth'], // the birth-day picture (MM.D)
      hebrew: ['hebrew-year'], // the months of the year and the Omer count (MM.D, wave 2)
      'human-design': [], // tables only
      // the square layouts (MM.5f), then the dasha bars and the nakshatra ring (MM.D, wave 2)
      vedic: ['vedic-north', 'vedic-south', 'vedic-dasha', 'vedic-nakshatra'],
      'feng-shui': ['fengshui-mansions', 'fengshui-plate'], // the compass and the plate (MM.D)
      numerology: ['numerology-pinnacles'], // the pinnacles and the challenges (MM.D, wave 2)
      gematria: [], // tables only
      kp: [], // tables only
    });
  });
  const state: PictureState = {
    western: { density: 'glyphs', layers: { signs: true, houses: false } },
    ziwei: { period: 'decadal', layout: 'vertical', gods: true, flyFrom: 3 },
    bazi: { order: 'rtl' },
    vedic: { density: 'full', layout: 'south' },
    mesoamerican: null,
    numerology: null,
    hebrew: null,
    fengshui: null,
  };
  it('are the live choices, and only those of the picture asked for', () => {
    expect(exportOptions('western', state)).toEqual({
      density: 'glyphs',
      layers: { signs: true, houses: false },
    });
    expect(exportOptions('ziwei', state)).toEqual({
      period: 'decadal',
      layout: 'vertical',
      gods: true,
      fly_from: 3,
    });
    expect(exportOptions('bazi-pillars', state)).toEqual({ order: 'rtl' });
    expect(exportOptions('bazi-sky', state)).toEqual({});
    // The layout is the kind of the file, not an option: only the detail is sent.
    expect(exportOptions('vedic-north', state)).toEqual({ density: 'full' });
    expect(exportOptions('vedic-south', state)).toEqual({ density: 'full' });
  });
  it('are the defaults (nothing) when no picture has published, and no 飞化 when nothing is pinned', () => {
    expect(exportOptions('western', undefined)).toEqual({});
    expect(
      exportOptions('ziwei', {
        western: null,
        bazi: null,
        vedic: null,
        mesoamerican: null,
        numerology: null,
        hebrew: null,
        fengshui: null,
        ziwei: { period: 'natal', layout: 'horizontal', gods: false },
      }),
    ).toEqual({ period: 'natal', layout: 'horizontal', gods: false });
    expect(
      exportOptions('western', {
        western: null,
        ziwei: null,
        bazi: null,
        vedic: null,
        mesoamerican: null,
        numerology: null,
        hebrew: null,
        fengshui: null,
      }),
    ).toEqual({});
    expect(
      exportOptions('vedic-north', {
        western: null,
        ziwei: null,
        bazi: null,
        vedic: null,
        mesoamerican: null,
        numerology: null,
        hebrew: null,
        fengshui: null,
      }),
    ).toEqual({});
  });
});

// The guard of the kinds registry on the web (MM.D Wave 0, ADR-0132): the lists that are now derived from `kinds.ts`, pinned
// VERBATIM as they were when they were written by hand (the `EXPORT_KINDS` object is pinned above). Written and run green against
// the old lists first; never edit an expected value here to make a build green (contract 2.3).
describe('the six old kinds on the web: label keys, print words and print addresses', () => {
  it('each of the six kinds has its catalog key, in this order', () => {
    expect(KIND_LABEL).toMatchObject({
      western: 'charts.export.kind.western',
      ziwei: 'charts.export.kind.ziwei',
      'bazi-pillars': 'charts.export.kind.bazi-pillars',
      'bazi-sky': 'charts.export.kind.bazi-sky',
      'vedic-north': 'charts.export.kind.vedic-north',
      'vedic-south': 'charts.export.kind.vedic-south',
    });
    expect(Object.keys(KIND_LABEL).slice(0, 6)).toEqual([
      'western',
      'ziwei',
      'bazi-pillars',
      'bazi-sky',
      'vedic-north',
      'vedic-south',
    ]);
  });

  it('the print address word of each tab with a picture, and none for the others', () => {
    expect(PRINT_KIND).toMatchObject({
      western: 'western-astrology',
      ziwei: 'ziwei',
      bazi: 'bazi',
      vedic: 'vedic',
    });
    expect(Object.keys(PRINT_KIND).slice(0, 4)).toEqual(['western', 'ziwei', 'bazi', 'vedic']);
    const word = (p: Parameters<typeof kindOf>[0]) => kindOf(p);
    expect(word('western-astrology')).toBe('western');
    expect(word('ziwei')).toBe('ziwei');
    expect(word('bazi')).toBe('bazi');
    expect(word('vedic')).toBe('vedic');
    // Tabs that had no picture when the registry was made and get none in Wave 1; a slice that gives one a picture changes its
    // line, as the `EXPORT_KINDS` object above (approved flips, mm-diagrams-status 4.4). Mesoamerican, Feng Shui (Wave 1), Hebrew and
    // Numerology (Wave 2) are left out: they have pictures.
    for (const none of ['human-design', 'kp', 'gematria'] as const)
      expect(word(none), none).toBeNull();
    // Hebrew and Numerology gained pictures in wave 2 (approved flips): their print words are their own names.
    expect(word('hebrew')).toBe('hebrew');
    expect(word('numerology')).toBe('numerology');
  });
});

describe('the four kinds of MM.D wave 2 on the web: label keys, in the order of the registry', () => {
  it('each has its catalog key and a place after the five of wave 1', () => {
    expect(KIND_LABEL).toMatchObject({
      'vedic-dasha': 'charts.export.kind.vedic-dasha',
      'numerology-pinnacles': 'charts.export.kind.numerology-pinnacles',
      'vedic-nakshatra': 'charts.export.kind.vedic-nakshatra',
      'hebrew-year': 'charts.export.kind.hebrew-year',
    });
    expect(Object.keys(KIND_LABEL).slice(6, 9)).toEqual([
      'mesoamerican-birth',
      'fengshui-mansions',
      'fengshui-plate',
    ]);
    expect(Object.keys(KIND_LABEL).slice(9)).toEqual([
      'vedic-dasha',
      'numerology-pinnacles',
      'vedic-nakshatra',
      'hebrew-year',
    ]);
  });
});

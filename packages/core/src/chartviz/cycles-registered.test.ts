// The three pictures of the calendar and cycle diagrams (MM.D core phase 2): the registry rows, the export strings and the header words of
// each language, the term registry, and the style family `cycles` (its setting, its preview query, its refusal of replaceable words).
// The builders, the adapters and the goldens are tested in their own files; the guard of the six old kinds is `kinds.test.ts`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CHART_EXPORT_OPTION_KEYS,
  ChartExportBody,
  ChartExportOptions,
  ChartStylePreviewQuery,
} from '../api/views/context.js';
import { Settings } from '../domain/settings.js';
import { exportStrings } from './export-strings.js';
import {
  FENG_SHUI_HEADER_ZH_TW,
  FENG_SHUI_STRINGS_EN,
  FENG_SHUI_STRINGS_ZH_CN,
  FENG_SHUI_STRINGS_ZH_TW,
} from './feng-shui-strings.js';
import { BUILTIN_KINDS, KIND_ROWS, kindRow } from './kinds.js';
import {
  MESOAMERICAN_BIRTH_STRINGS_EN,
  MESOAMERICAN_BIRTH_STRINGS_ZH_CN,
  MESOAMERICAN_BIRTH_STRINGS_ZH_TW,
  MESOAMERICAN_HEADER_EN,
} from './mesoamerican-birth-strings.js';
import { LABEL_KEYS } from './style.js';
import {
  CHART_TERM_KINDS,
  CHART_TERMS,
  FENG_SHUI_MANSIONS_TERM_NAMES,
  FENG_SHUI_PLATE_TERM_NAMES,
  MESOAMERICAN_BIRTH_TERMS,
} from './terms.js';

const NEW = ['mesoamerican-birth', 'fengshui-mansions', 'fengshui-plate'] as const;
/** The kinds of wave 2 that follow them in the registry (their rows are tested in `kinds-wave2.test.ts`). */
const WAVE_2 = ['vedic-dasha', 'numerology-pinnacles', 'vedic-nakshatra', 'hebrew-year'] as const;
const LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const;
const root = join(import.meta.dirname, '../../../..');

describe('the three registry rows', () => {
  it('follow the six old kinds, in this order, and are in the family cycles with the options, files and print words of the brief', () => {
    // The first thirteen: the wave 3 kinds follow them (their rows are tested in `kinds-wave3.test.ts`).
    expect(BUILTIN_KINDS.slice(6, 13)).toEqual([...NEW, ...WAVE_2]);
    expect(
      NEW.map((id) => {
        const r = kindRow(id);
        return [
          r.id,
          r.family,
          [...r.providers],
          [...r.options],
          r.filePrefix,
          r.printWord,
          r.tab,
          'termKind' in r && r.termKind,
          r.labelKey,
        ];
      }),
    ).toEqual([
      [
        'mesoamerican-birth',
        'cycles',
        ['mesoamerican'],
        ['density'],
        'mesoamerican-birth',
        'mesoamerican',
        'mesoamerican',
        true,
        'charts.export.kind.mesoamerican-birth',
      ],
      [
        'fengshui-mansions',
        'cycles',
        ['feng-shui'],
        ['density', 'orientation'],
        'fengshui-mansions',
        'fengshui',
        'feng-shui',
        true,
        'charts.export.kind.fengshui-mansions',
      ],
      [
        'fengshui-plate',
        'cycles',
        ['feng-shui'],
        ['density', 'orientation', 'plate'],
        'fengshui-plate',
        'fengshui',
        'feng-shui',
        true,
        'charts.export.kind.fengshui-plate',
      ],
    ]);
  });

  it('are the only rows of the family cycles, and the four old families keep their kinds', () => {
    expect(KIND_ROWS.filter((r) => r.family === 'cycles').map((r) => r.id)).toEqual([
      ...NEW,
      'numerology-pinnacles',
      'hebrew-year',
      // wave 3 (`kinds-wave3.test.ts`)
      'fengshui-facing',
      'mesoamerican-cycles',
      // wave 4 (`kinds-wave4.test.ts`)
      'human-design-centres',
    ]);
    expect(KIND_ROWS.filter((r) => r.family === 'vedic').map((r) => r.id)).toEqual([
      'vedic-north',
      'vedic-south',
      'vedic-dasha',
      'vedic-nakshatra',
      // wave 3 (`kinds-wave3.test.ts`)
      'vedic-ashtakavarga',
      'kp-sublords',
    ]);
  });
});

describe('the export request for the new kinds', () => {
  const body = (chart: string, options: object = {}) =>
    ChartExportBody.safeParse({
      chart,
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: '2026-06-15',
      options,
    });

  it('names the three kinds, and takes each option only on the kinds whose row lists it', () => {
    for (const k of NEW) expect(body(k).success, k).toBe(true);
    expect(CHART_EXPORT_OPTION_KEYS['mesoamerican-birth']).toEqual(['density']);
    expect(body('fengshui-mansions', { orientation: 'north_up', density: 'full' }).success).toBe(
      true,
    );
    expect(body('fengshui-plate', { orientation: 'south_up', plate: 'annual' }).success).toBe(true);
    for (const [kind, option] of [
      ['mesoamerican-birth', { orientation: 'north_up' }],
      ['mesoamerican-birth', { plate: 'natal' }],
      ['fengshui-mansions', { plate: 'natal' }],
      ['western', { orientation: 'south_up' }],
      ['vedic-north', { plate: 'monthly' }],
    ] as const)
      expect(body(kind, option).success, `${kind} ${JSON.stringify(option)}`).toBe(false);
  });

  it('knows the two words of the orientation and the three of the plate, and refuses any other', () => {
    for (const v of ['south_up', 'north_up'])
      expect(ChartExportOptions.safeParse({ orientation: v }).success, v).toBe(true);
    for (const v of ['natal', 'annual', 'monthly'])
      expect(ChartExportOptions.safeParse({ plate: v }).success, v).toBe(true);
    for (const o of [
      { orientation: 'up' },
      { orientation: 'South' },
      { plate: 'base' },
      { plate: 'Natal' },
    ])
      expect(ChartExportOptions.safeParse(o).success, JSON.stringify(o)).toBe(false);
  });
});

describe('the export strings', () => {
  it('hold the picture words of each language: the same tables as the builders, Traditional Chinese by the converter', () => {
    expect(exportStrings('en').mesoamerican).toBe(MESOAMERICAN_BIRTH_STRINGS_EN);
    expect(exportStrings('zh-CN').mesoamerican).toBe(MESOAMERICAN_BIRTH_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').mesoamerican).toEqual(MESOAMERICAN_BIRTH_STRINGS_ZH_TW);
    expect(exportStrings('en').fengshui).toBe(FENG_SHUI_STRINGS_EN);
    expect(exportStrings('zh-CN').fengshui).toBe(FENG_SHUI_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').fengshui).toEqual(FENG_SHUI_STRINGS_ZH_TW);
  });

  it('name each new kind in the header, in every language', () => {
    for (const l of LANGUAGES) {
      const h = exportStrings(l).header;
      for (const k of NEW) expect(h.kinds[k], `${l} ${k}`).toBeTruthy();
    }
    expect(exportStrings('en').header.kinds).toMatchObject({
      'mesoamerican-birth': 'Mesoamerican birth day',
      'fengshui-mansions': 'Feng Shui, Eight Mansions by direction',
      'fengshui-plate': 'Feng Shui, Flying Stars plate',
    });
    expect(exportStrings('zh-TW').header.kinds['fengshui-mansions']).toBe(
      FENG_SHUI_HEADER_ZH_TW.kinds['fengshui-mansions'],
    );
  });

  it('give the Dreamspell label as a header line of its own, the owner’s words, and no approximate-time sentence for the Mesoamerican picture', () => {
    expect(exportStrings('en').header.dreamspell).toBe(
      'Dreamspell count (modern, 1990), not the traditional count',
    );
    expect(MESOAMERICAN_HEADER_EN.dreamspell).toBe(MESOAMERICAN_BIRTH_STRINGS_EN.dreamLabel);
    for (const l of LANGUAGES) expect(exportStrings(l).header.dreamspell, l).toBeTruthy();
    // The birth time is not read (the civil date only), so no header string speaks of it for this kind; the Feng Shui one says the year read.
    for (const l of LANGUAGES) {
      const h = exportStrings(l).header;
      expect(h.approxFengShui, l).toBeTruthy();
      expect(h.approxFengShui, l).not.toMatch(/double hour|时辰|時辰/i);
    }
  });

  it('give the words of the two Feng Shui options in every language', () => {
    for (const l of LANGUAGES) {
      const h = exportStrings(l).header;
      expect(Object.keys(h.orientations).sort(), l).toEqual(['north_up', 'south_up']);
      expect(Object.keys(h.plates).sort(), l).toEqual(['annual', 'monthly', 'natal']);
      expect(h.orientation && h.plate, l).toBeTruthy();
    }
    expect(exportStrings('en').header.orientations.south_up).toBe('South at the top');
    expect(exportStrings('zh-CN').header.orientations.north_up).toBe('北在上');
  });

  it('keep the header names of the six old kinds as they were', () => {
    expect(exportStrings('en').header.kinds).toMatchObject({
      western: 'Western natal chart',
      'vedic-south': 'Vedic chart, South Indian layout',
    });
  });
});

describe('the term registry', () => {
  it('holds 19, 5 and 13 ids for the three kinds, all of them the lists the builders export', () => {
    expect(CHART_TERM_KINDS.slice(6, 13)).toEqual([...NEW, ...WAVE_2]);
    expect(CHART_TERMS['mesoamerican-birth'].map((t) => t.id)).toEqual(
      MESOAMERICAN_BIRTH_TERMS.map((n) => `meso:${n}`),
    );
    expect(CHART_TERMS['fengshui-mansions'].map((t) => t.id)).toEqual(
      FENG_SHUI_MANSIONS_TERM_NAMES.map((n) => `fengshui:${n}`),
    );
    expect(CHART_TERMS['fengshui-plate'].map((t) => t.id)).toEqual(
      FENG_SHUI_PLATE_TERM_NAMES.map((n) => `fengshui:${n}`),
    );
  });

  it('name no single mansion, star, mountain or day sign (the eight mansion names share fengshui:eight-mansions)', () => {
    const ids = NEW.flatMap((k) => CHART_TERMS[k].map((t) => t.id));
    expect(
      ids.filter((id) => /sheng-qi|tian-yi|wu-gui|fu-wei|huo-hai|ajaw|imix/i.test(id)),
    ).toEqual([]);
    expect(ids).toContain('fengshui:eight-mansions');
  });
});

describe('the style family cycles', () => {
  it('is a setting a person can choose (the pack id of a chart style), next to the four old families', () => {
    const styles = Settings.shape.chart_styles;
    expect(styles.safeParse({ cycles: 'chart-style-print' }).success).toBe(true);
    expect(styles.safeParse({ western: 'a-b', cycles: 'c-d' }).success).toBe(true);
    expect(styles.safeParse({ calendars: 'chart-style-print' }).success).toBe(false);
    expect(styles.safeParse({ cycles: 'Not A Pack' }).success).toBe(false);
  });

  it('is a preview family, and any other word is refused', () => {
    const q = (family: string) =>
      ChartStylePreviewQuery.safeParse({ family, style: 'chart-style-default', theme: 'light' });
    for (const f of ['western', 'ziwei', 'bazi', 'vedic', 'cycles'])
      expect(q(f).success, f).toBe(true);
    expect(q('calendar').success).toBe(false);
  });

  it('has no replaceable words at first: no label key of the family, so a pack that names one is refused', () => {
    expect(LABEL_KEYS.filter((k) => k.startsWith('cycles.'))).toEqual([]);
    expect(LABEL_KEYS).toContain('vedic.asc');
  });

  it('is described in the style pack guide, with the neutral-tone rule', () => {
    const doc = readFileSync(join(root, 'docs/CHART-STYLE-PACKS.md'), 'utf8');
    expect(doc).toContain('Calendar and cycle diagrams');
    expect(doc).toContain('`cycles`');
    expect(doc).toContain('neutral tones only');
    expect(doc).toContain('the five families');
  });
});

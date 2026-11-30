// The four pictures of MM.D wave 2 (`vedic-dasha`, `numerology-pinnacles`, `vedic-nakshatra`, `hebrew-year`), core wiring: the registry rows (and with them the export
// request, the stored record, the options, the style family, the provider each needs), the export strings and the header words of each
// language, the term registry, and the outlined character set. The builders and their goldens are tested in `vedic-dasha.test.ts` and
// `numerology-pinnacles.test.ts`; the six old kinds are pinned by `kinds.test.ts` and the cycle diagrams of wave 1 by
// `cycles-registered.test.ts`. Nothing here changes an expected value of those: the new kinds only follow.
import { describe, expect, it } from 'vitest';
import {
  CHART_EXPORT_OPTION_KEYS,
  CHART_PROVIDER_IDS,
  ChartExportBody,
  ChartExportOptions,
} from '../api/views/context.js';
import { ChartRef } from '../domain/export.js';
import { exportStrings } from './export-strings.js';
import { HEBREW_YEAR_TERMS } from './hebrew-year.js';
import {
  HEBREW_YEAR_STRINGS_EN,
  HEBREW_YEAR_STRINGS_ZH_CN,
  HEBREW_YEAR_STRINGS_ZH_TW,
} from './hebrew-year-strings.js';
import * as barrel from './index.js';
import { BUILTIN_KINDS, KIND_ROWS, kindRow } from './kinds.js';
import { NUMEROLOGY_PINNACLES_TERMS as NUMEROLOGY_TERMS_OF_BUILDER } from './numerology-pinnacles.js';
import {
  NUMEROLOGY_PINNACLES_STRINGS_EN,
  NUMEROLOGY_PINNACLES_STRINGS_ZH_CN,
  NUMEROLOGY_PINNACLES_STRINGS_ZH_TW,
} from './numerology-pinnacles-strings.js';
import { type OutlineVariant, outlineMissing } from './outlines/index.js';
import {
  CHART_TERM_KINDS,
  CHART_TERM_NAMESPACES,
  CHART_TERMS,
  chartTermFallback,
  HEBREW_YEAR_TERM_NAMES,
  isChartTerm,
  NUMEROLOGY_PINNACLES_TERMS,
  termNamespace,
} from './terms.js';
import { VEDIC_DASHA_LORD_TERMS, VEDIC_DASHA_TERMS } from './vedic-dasha.js';
import {
  VEDIC_DASHA_HEADER_EN,
  VEDIC_DASHA_HEADER_ZH_CN,
  VEDIC_DASHA_HEADER_ZH_TW,
  VEDIC_DASHA_STRINGS_EN,
  VEDIC_DASHA_STRINGS_ZH_CN,
  VEDIC_DASHA_STRINGS_ZH_TW,
} from './vedic-dasha-strings.js';
import { VEDIC_NAKSHATRA_GRAHA_TERMS, VEDIC_NAKSHATRA_TERMS } from './vedic-nakshatra.js';
import {
  VEDIC_NAKSHATRA_HEADER_EN,
  VEDIC_NAKSHATRA_HEADER_ZH_CN,
  VEDIC_NAKSHATRA_HEADER_ZH_TW,
  VEDIC_NAKSHATRA_STRINGS_EN,
  VEDIC_NAKSHATRA_STRINGS_ZH_CN,
  VEDIC_NAKSHATRA_STRINGS_ZH_TW,
} from './vedic-nakshatra-strings.js';

const NEW = ['vedic-dasha', 'numerology-pinnacles'] as const;
/** The two kinds that follow them (the second pair of wave 2): tested at the end of this file. */
const MORE = ['vedic-nakshatra', 'hebrew-year'] as const;
const LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const;
const flat = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];

describe('the two registry rows', () => {
  it('follow the nine kinds that came before, in this order, with the family, the provider, the options, the file and the print word of the brief', () => {
    expect(BUILTIN_KINDS.slice(9, 11)).toEqual([...NEW]);
    expect(
      NEW.map((id) => {
        const r = kindRow(id);
        return [
          r.id,
          r.source,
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
        'vedic-dasha',
        'builtin',
        'vedic',
        ['vedic'],
        ['density'],
        'vedic-dasha',
        'vedic',
        'vedic',
        true,
        'charts.export.kind.vedic-dasha',
      ],
      [
        'numerology-pinnacles',
        'builtin',
        'cycles',
        ['numerology'],
        ['density'],
        'numerology-pinnacles',
        'numerology',
        'numerology',
        true,
        'charts.export.kind.numerology-pinnacles',
      ],
    ]);
  });

  it('name a provider and a tab that exist, and a file name and a label key of their own', () => {
    for (const id of NEW) {
      const r = kindRow(id);
      for (const p of r.providers) expect(CHART_PROVIDER_IDS, id).toContain(p);
      expect(CHART_PROVIDER_IDS, id).toContain(r.tab);
    }
    const rows = KIND_ROWS.map((r) => r.id);
    expect(new Set(rows).size).toBe(rows.length);
    for (const field of ['filePrefix', 'labelKey'] as const)
      expect(new Set(KIND_ROWS.map((r) => r[field])).size, field).toBe(KIND_ROWS.length);
  });

  it('are served by one provider each: the server reads `vedic` for the dasha and `numerology` for the pinnacles, and no other payload', () => {
    expect([...kindRow('vedic-dasha').providers]).toEqual(['vedic']);
    expect([...kindRow('numerology-pinnacles').providers]).toEqual(['numerology']);
  });
});

describe('the export request and the stored record', () => {
  const body = (chart: string, options: object = {}) =>
    ChartExportBody.safeParse({
      chart,
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: '2026-06-15',
      options,
    });

  it('name both kinds, and take only the density: an option of another picture is refused', () => {
    for (const k of NEW) {
      expect(body(k).success, k).toBe(true);
      expect(body(k, { density: 'full' }).success, k).toBe(true);
      expect([...CHART_EXPORT_OPTION_KEYS[k]], k).toEqual(['density']);
      for (const option of [
        { orientation: 'north_up' },
        { plate: 'natal' },
        { order: 'rtl' },
        { period: 'natal' },
        { layers: { signs: true } },
      ])
        expect(body(k, option).success, `${k} ${JSON.stringify(option)}`).toBe(false);
    }
    expect(ChartExportOptions.safeParse({ density: 'glyphs' }).success).toBe(true);
  });

  it('keep a stored record naming either kind, and still refuse a word that is no kind', () => {
    const rec = (over: object) =>
      ChartRef.safeParse({
        kind: 'entity_chart',
        providers: ['vedic'],
        as_of: '2026-06-15',
        language: 'en',
        ...over,
      });
    for (const view of NEW) expect(rec({ view, format: 'svg' }).success, view).toBe(true);
    for (const view of ['vedic-dasha-nope', 'numerology', 'dasha'])
      expect(rec({ view }).success, view).toBe(false);
  });
});

describe('the export strings', () => {
  it('hold the picture words of each language: the same tables as the builders, Traditional Chinese by the converter', () => {
    expect(exportStrings('en').vedicDasha).toBe(VEDIC_DASHA_STRINGS_EN);
    expect(exportStrings('zh-CN').vedicDasha).toBe(VEDIC_DASHA_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').vedicDasha).toEqual(VEDIC_DASHA_STRINGS_ZH_TW);
    expect(exportStrings('en').numerologyPinnacles).toBe(NUMEROLOGY_PINNACLES_STRINGS_EN);
    expect(exportStrings('zh-CN').numerologyPinnacles).toBe(NUMEROLOGY_PINNACLES_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').numerologyPinnacles).toEqual(NUMEROLOGY_PINNACLES_STRINGS_ZH_TW);
  });

  it('name each kind in the header, in every language, as the picture titles itself', () => {
    const titles = {
      en: [VEDIC_DASHA_STRINGS_EN.title, NUMEROLOGY_PINNACLES_STRINGS_EN.title],
      'zh-CN': [VEDIC_DASHA_STRINGS_ZH_CN.title, NUMEROLOGY_PINNACLES_STRINGS_ZH_CN.title],
      'zh-TW': [VEDIC_DASHA_STRINGS_ZH_TW.title, NUMEROLOGY_PINNACLES_STRINGS_ZH_TW.title],
    } as const;
    for (const l of LANGUAGES) {
      const h = exportStrings(l).header;
      expect([h.kinds['vedic-dasha'], h.kinds['numerology-pinnacles']], l).toEqual(titles[l]);
    }
    expect(exportStrings('en').header.kinds).toMatchObject({
      'vedic-dasha': 'Vedic dasha periods',
      'numerology-pinnacles': 'Numerology pinnacles and challenges',
    });
  });

  it('give the dasha its own approximate-time sentence, in every language, and the numerology picture none (it reads the date only)', () => {
    expect(exportStrings('en').header.approxDasha).toBe(VEDIC_DASHA_HEADER_EN.approxDasha);
    expect(exportStrings('zh-CN').header.approxDasha).toBe(VEDIC_DASHA_HEADER_ZH_CN.approxDasha);
    expect(exportStrings('zh-TW').header.approxDasha).toBe(VEDIC_DASHA_HEADER_ZH_TW.approxDasha);
    for (const l of LANGUAGES) {
      const h = exportStrings(l).header;
      expect(h.approxDasha, l).toBeTruthy();
      expect(h.approxDasha, l).not.toBe(h.approxVedic);
      expect(h.approxDasha, l).not.toMatch(/double hour|Ascendant|时辰|時辰|上升|上昇/i);
    }
  });

  it('draw every character of both pictures inside the outlined set, in each language (the header names and the sentence included)', () => {
    for (const l of LANGUAGES) {
      const S = exportStrings(l);
      const variant: OutlineVariant = l === 'zh-TW' ? 'tc' : 'sc';
      const words = [
        ...flat(S.vedicDasha),
        ...flat(S.numerologyPinnacles),
        S.header.kinds['vedic-dasha'],
        S.header.kinds['numerology-pinnacles'],
        S.header.approxDasha,
      ];
      expect(
        words.flatMap((w) => outlineMissing(w, variant)),
        l,
      ).toEqual([]);
    }
  });

  it('keep the header names of the nine earlier kinds as they were', () => {
    expect(exportStrings('en').header.kinds).toMatchObject({
      western: 'Western natal chart',
      'vedic-south': 'Vedic chart, South Indian layout',
      'fengshui-plate': 'Feng Shui, Flying Stars plate',
    });
  });
});

describe('the term registry', () => {
  it('follows the nine kinds with the two new ones, each with the ids its builder carries', () => {
    expect(CHART_TERM_KINDS.slice(9, 11)).toEqual([...NEW]);
    expect(CHART_TERMS['vedic-dasha'].map((t) => t.id).sort()).toEqual(
      [...VEDIC_DASHA_TERMS, ...VEDIC_DASHA_LORD_TERMS].sort(),
    );
    expect(CHART_TERMS['numerology-pinnacles'].map((t) => t.id)).toEqual(
      NUMEROLOGY_PINNACLES_TERMS.map((n) => `numerology:${n}`),
    );
    // The builder re-exports the list of terms.ts: one list, not two.
    expect(NUMEROLOGY_TERMS_OF_BUILDER).toBe(NUMEROLOGY_PINNACLES_TERMS);
  });

  it('add the namespaces `vedic` and `numerology` (each needs one built-in guide) and reuse `planet` and `point` for the lords', () => {
    expect(CHART_TERM_NAMESPACES).toContain('vedic');
    expect(CHART_TERM_NAMESPACES).toContain('numerology');
    const ns = (k: (typeof NEW)[number]) => [
      ...new Set(CHART_TERMS[k].map((t) => termNamespace(t.id))),
    ];
    expect(ns('vedic-dasha')).toEqual(['vedic', 'planet', 'point']);
    expect(ns('numerology-pinnacles')).toEqual(['numerology']);
    for (const id of VEDIC_DASHA_LORD_TERMS) expect(isChartTerm(id), id).toBe(true);
  });

  it('say where each id sits, in a scene node key the builder draws, and name no single number, lord, period or date', () => {
    for (const k of NEW)
      for (const t of CHART_TERMS[k]) {
        expect(t.names.length, t.id).toBeGreaterThan(0);
        expect(t.node, t.id).toMatch(/`(vedic|numerology)\./);
      }
    const ids = NEW.flatMap((k) => CHART_TERMS[k].map((t) => t.id));
    expect(ids.filter((id) => /vimshottari|yogini|\d/.test(id))).toEqual([]);
    expect(ids).toContain('numerology:master-number-set');
    expect(ids.filter((id) => /^numerology:(bridge|karmic)/.test(id))).toEqual([]);
  });

  it('give the new ids no group term of their own (the lords keep the Western one, the words have none)', () => {
    for (const id of NEW.flatMap((k) =>
      CHART_TERMS[k].filter((t) => /^(vedic|numerology):/.test(t.id)).map((t) => t.id),
    ))
      expect(chartTermFallback(id), id).toBeUndefined();
    expect(chartTermFallback('planet:mars')).toBe('western-astrology:planet');
  });
});

describe('the barrel', () => {
  it('exports what the server and the web read for the two pictures', () => {
    for (const name of [
      'buildVedicDashaScene',
      'vedicDashaOf',
      'vedicDashaRows',
      'vedicDashaMarks',
      'vedicDashaNavigate',
      'vedicDashaWords',
      'vedicDashaHeaderWords',
      'VEDIC_DASHA_TERMS',
      'VEDIC_DASHA_LORD_TERMS',
      'VEDIC_DASHA_MARKS',
      'VEDIC_DASHA_STRINGS_EN',
      'buildNumerologyPinnaclesScene',
      'numerologyPinnaclesOf',
      'numerologyPinnaclesRows',
      'numerologyPinnaclesMarks',
      'numerologyPinnaclesNavigate',
      'numerologyPinnaclesWords',
      'NUMEROLOGY_PINNACLES_MARKS',
      'NUMEROLOGY_PINNACLES_STATE_MARK',
      'NUMEROLOGY_PINNACLES_TERMS',
      'NUMEROLOGY_PINNACLES_STRINGS_EN',
    ])
      expect(barrel, name).toHaveProperty(name);
  });
});

// ---- the second pair: `vedic-nakshatra` and `hebrew-year` ----------------------------------------------------------------------------------

describe('the rows of the nakshatra ring and of the Hebrew year', () => {
  it('follow the four kinds before them, with the family, the provider, the options, the file and the print word of the brief', () => {
    expect(BUILTIN_KINDS.slice(11, 13)).toEqual([...MORE]);
    expect(
      MORE.map((id) => {
        const r = kindRow(id);
        return [
          r.id,
          r.source,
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
        'vedic-nakshatra',
        'builtin',
        'vedic',
        ['vedic'],
        ['density'],
        'vedic-nakshatra',
        'vedic',
        'vedic',
        true,
        'charts.export.kind.vedic-nakshatra',
      ],
      [
        'hebrew-year',
        'builtin',
        'cycles',
        ['hebrew'],
        ['density'],
        'hebrew-year',
        'hebrew',
        'hebrew',
        true,
        'charts.export.kind.hebrew-year',
      ],
    ]);
    for (const id of MORE) {
      const r = kindRow(id);
      for (const p of r.providers) expect(CHART_PROVIDER_IDS, id).toContain(p);
      expect(CHART_PROVIDER_IDS, id).toContain(r.tab);
    }
  });

  it('are in the export request with the density only, and a stored record may name either', () => {
    const body = (chart: string, options: object = {}) =>
      ChartExportBody.safeParse({
        chart,
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: '2026-06-15',
        options,
      });
    for (const k of MORE) {
      expect(body(k, { density: 'full' }).success, k).toBe(true);
      expect([...CHART_EXPORT_OPTION_KEYS[k]], k).toEqual(['density']);
      for (const option of [{ orientation: 'north_up' }, { plate: 'natal' }, { order: 'rtl' }])
        expect(body(k, option).success, `${k} ${JSON.stringify(option)}`).toBe(false);
      expect(
        ChartRef.safeParse({
          kind: 'entity_chart',
          providers: [kindRow(k).tab],
          as_of: '2026-06-15',
          language: 'en',
          view: k,
          format: 'svg',
        }).success,
        k,
      ).toBe(true);
    }
  });
});

describe('the export strings of the nakshatra ring and of the Hebrew year', () => {
  it('hold the same tables as the builders in each language, Traditional Chinese by the converter', () => {
    expect(exportStrings('en').vedicNakshatra).toBe(VEDIC_NAKSHATRA_STRINGS_EN);
    expect(exportStrings('zh-CN').vedicNakshatra).toBe(VEDIC_NAKSHATRA_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').vedicNakshatra).toEqual(VEDIC_NAKSHATRA_STRINGS_ZH_TW);
    expect(exportStrings('en').hebrewYear).toBe(HEBREW_YEAR_STRINGS_EN);
    expect(exportStrings('zh-CN').hebrewYear).toBe(HEBREW_YEAR_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').hebrewYear).toEqual(HEBREW_YEAR_STRINGS_ZH_TW);
  });

  it('name each kind in the header as the picture titles itself, and give the nakshatra its own approximate-time sentence', () => {
    for (const [l, titles, approx] of [
      [
        'en',
        [VEDIC_NAKSHATRA_STRINGS_EN.title, HEBREW_YEAR_STRINGS_EN.title],
        VEDIC_NAKSHATRA_HEADER_EN.approxNakshatra,
      ],
      [
        'zh-CN',
        [VEDIC_NAKSHATRA_STRINGS_ZH_CN.title, HEBREW_YEAR_STRINGS_ZH_CN.title],
        VEDIC_NAKSHATRA_HEADER_ZH_CN.approxNakshatra,
      ],
      [
        'zh-TW',
        [VEDIC_NAKSHATRA_STRINGS_ZH_TW.title, HEBREW_YEAR_STRINGS_ZH_TW.title],
        VEDIC_NAKSHATRA_HEADER_ZH_TW.approxNakshatra,
      ],
    ] as const) {
      const h = exportStrings(l).header;
      expect([h.kinds['vedic-nakshatra'], h.kinds['hebrew-year']], l).toEqual(titles);
      expect(h.approxNakshatra, l).toBe(approx);
    }
    expect(exportStrings('en').header.kinds).toMatchObject({
      'hebrew-year': 'Hebrew year and Omer count',
    });
  });

  it('say the Hebrew approximate time only about the date that turns at sunset, never the double hour or the Ascendant', () => {
    for (const l of LANGUAGES) {
      const h = exportStrings(l).header;
      expect(h.approxHebrew, l).toBeTruthy();
      expect(h.approxHebrew, l).toMatch(/sunset|日落|日落/);
      expect(h.approxHebrew, l).not.toMatch(/double hour|Ascendant|时辰|時辰|上升/i);
      expect(h.approxNakshatra, l).not.toMatch(/double hour|Ascendant|时辰|時辰|上升/i);
    }
  });

  it('draw every character of both pictures and of the header sentences inside the outlined set, in each language', () => {
    for (const l of LANGUAGES) {
      const S = exportStrings(l);
      const variant: OutlineVariant = l === 'zh-TW' ? 'tc' : 'sc';
      const words = [
        ...flat(S.vedicNakshatra),
        ...flat(S.hebrewYear),
        S.header.kinds['vedic-nakshatra'],
        S.header.kinds['hebrew-year'],
        S.header.approxNakshatra,
        S.header.approxHebrew,
      ];
      expect(
        words.flatMap((w) => outlineMissing(w, variant)),
        l,
      ).toEqual([]);
    }
  });
});

describe('the terms of the nakshatra ring and of the Hebrew year', () => {
  it('follow the four kinds before them and hold the ids the builders carry (the nine grahas as the Western ids, the `vedic` words, the four `hebrew` words)', () => {
    expect(CHART_TERM_KINDS.slice(11, 13)).toEqual([...MORE]);
    expect(CHART_TERMS['vedic-nakshatra'].map((t) => t.id).sort()).toEqual(
      [...VEDIC_NAKSHATRA_TERMS, ...VEDIC_NAKSHATRA_GRAHA_TERMS].sort(),
    );
    expect(CHART_TERMS['hebrew-year'].map((t) => t.id)).toEqual(
      HEBREW_YEAR_TERM_NAMES.map((n) => `hebrew:${n}`),
    );
    expect([...HEBREW_YEAR_TERMS]).toEqual(HEBREW_YEAR_TERM_NAMES.map((n) => `hebrew:${n}`));
    expect(CHART_TERM_NAMESPACES).toContain('hebrew');
  });

  it('keep `vedic` one namespace for three kinds, name no single nakshatra, pada, month or day, and give no id a group term', () => {
    const vedic = ['vedic-dasha', 'vedic-nakshatra'].flatMap((k) =>
      CHART_TERMS[k as 'vedic-dasha' | 'vedic-nakshatra'].filter((t) => /^vedic:/.test(t.id)),
    );
    expect(new Set(vedic.map((t) => t.id))).toEqual(
      new Set([...VEDIC_DASHA_TERMS, ...VEDIC_NAKSHATRA_TERMS]),
    );
    const ids = MORE.flatMap((k) => CHART_TERMS[k].map((t) => t.id));
    expect(ids.filter((id) => /ashvini|bharani|nisan|tishrei|adar|\d/.test(id))).toEqual([]);
    expect(ids.filter((id) => /^hebrew:she-be/.test(id))).toEqual([]);
    for (const id of ids.filter((i) => /^(vedic|hebrew):/.test(i)))
      expect(chartTermFallback(id), id).toBeUndefined();
    for (const k of MORE)
      for (const t of CHART_TERMS[k]) expect(t.node, t.id).toMatch(/`(vedic|hebrew)\./);
  });
});

describe('the barrel, second pair', () => {
  it('exports what the server and the web read', () => {
    for (const name of [
      'buildVedicNakshatraScene',
      'vedicNakshatraOf',
      'vedicNakshatraRows',
      'VEDIC_NAKSHATRA_MARKS',
      'VEDIC_NAKSHATRA_TERMS',
      'VEDIC_NAKSHATRA_GRAHA_TERMS',
      'vedicNakshatraWords',
      'vedicNakshatraHeaderWords',
      'buildHebrewYearScene',
      'hebrewYearOf',
      'hebrewYearRows',
      'HEBREW_YEAR_MARKS',
      'HEBREW_YEAR_TERMS',
      'HEBREW_YEAR_TERM_NAMES',
      'hebrewYearWords',
    ])
      expect(barrel, name).toHaveProperty(name);
  });
});

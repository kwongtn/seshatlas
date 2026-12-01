// The four pictures of MM.D wave 3 (`vedic-ashtakavarga`, `western-counts`, `kp-sublords`, `fengshui-facing`), core wiring: the registry rows
// (and with them the export request, the stored record, the options, the style family, the provider each needs), the export strings and
// the header words of each language, the term registry, and the outlined character set. The builders and their goldens are tested in
// `vedic-ashtakavarga.test.ts`, `western-counts.test.ts`, `kp-sublords.test.ts` and `feng-shui-facing.test.ts`; the earlier kinds are pinned
// by `kinds.test.ts`, `cycles-registered.test.ts` and `kinds-wave2.test.ts`. Nothing here changes an expected value of those: the new
// kinds only follow.
import { describe, expect, it } from 'vitest';
import {
  CHART_EXPORT_OPTION_KEYS,
  CHART_PROVIDER_IDS,
  ChartExportBody,
  ChartExportOptions,
} from '../api/views/context.js';
import { ChartRef } from '../domain/export.js';
import { exportStrings } from './export-strings.js';
import { FENG_SHUI_FACING_TERMS } from './feng-shui-facing.js';
import {
  FENG_SHUI_FACING_STRINGS_EN,
  FENG_SHUI_FACING_STRINGS_ZH_CN,
  FENG_SHUI_FACING_STRINGS_ZH_TW,
} from './feng-shui-facing-strings.js';
import * as barrel from './index.js';
import { BUILTIN_KINDS, KIND_ROWS, kindRow } from './kinds.js';
import { KP_SUBLORDS_PLANET_TERMS, KP_SUBLORDS_TERMS } from './kp-sublords.js';
import {
  KP_SUBLORDS_HEADER_EN,
  KP_SUBLORDS_HEADER_ZH_CN,
  KP_SUBLORDS_HEADER_ZH_TW,
  KP_SUBLORDS_STRINGS_EN,
  KP_SUBLORDS_STRINGS_ZH_CN,
  KP_SUBLORDS_STRINGS_ZH_TW,
} from './kp-sublords-strings.js';
import { MESOAMERICAN_CYCLES_TERMS } from './mesoamerican-cycles.js';
import {
  MESOAMERICAN_CYCLES_STRINGS_EN,
  MESOAMERICAN_CYCLES_STRINGS_ZH_CN,
  MESOAMERICAN_CYCLES_STRINGS_ZH_TW,
} from './mesoamerican-cycles-strings.js';
import { type OutlineVariant, outlineMissing } from './outlines/index.js';
import {
  CHART_TERM_KINDS,
  CHART_TERM_NAMESPACES,
  CHART_TERMS,
  chartTermFallback,
  isChartTerm,
  termNamespace,
} from './terms.js';
import {
  VEDIC_ASHTAKAVARGA_OTHER_TERMS,
  VEDIC_ASHTAKAVARGA_TABLES,
  VEDIC_ASHTAKAVARGA_TERMS,
} from './vedic-ashtakavarga.js';
import {
  VEDIC_ASHTAKAVARGA_HEADER_EN,
  VEDIC_ASHTAKAVARGA_HEADER_ZH_CN,
  VEDIC_ASHTAKAVARGA_HEADER_ZH_TW,
  VEDIC_ASHTAKAVARGA_STRINGS_EN,
  VEDIC_ASHTAKAVARGA_STRINGS_ZH_CN,
  VEDIC_ASHTAKAVARGA_STRINGS_ZH_TW,
} from './vedic-ashtakavarga-strings.js';
import { WESTERN_COUNTS_OTHER_TERMS, WESTERN_COUNTS_TERMS } from './western-counts-picture.js';
import {
  WESTERN_COUNTS_HEADER_EN,
  WESTERN_COUNTS_HEADER_ZH_CN,
  WESTERN_COUNTS_HEADER_ZH_TW,
  WESTERN_COUNTS_STRINGS_EN,
  WESTERN_COUNTS_STRINGS_ZH_CN,
  WESTERN_COUNTS_STRINGS_ZH_TW,
} from './western-counts-strings.js';

const NEW = ['vedic-ashtakavarga', 'western-counts', 'kp-sublords', 'fengshui-facing'] as const;
/** How many kinds come before them: the six old ones, the three of wave 1 and the four of wave 2. */
const BEFORE = 13;
const LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const;
const flat = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];

describe('the four registry rows', () => {
  it('follow the thirteen kinds that came before, in this order, with the family, the provider, the options, the file and the print word of the brief', () => {
    expect(BUILTIN_KINDS.slice(BEFORE, BEFORE + NEW.length)).toEqual([...NEW]);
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
        'vedic-ashtakavarga',
        'builtin',
        'vedic',
        ['vedic'],
        ['density', 'table'],
        'vedic-ashtakavarga',
        'vedic',
        'vedic',
        true,
        'charts.export.kind.vedic-ashtakavarga',
      ],
      [
        'western-counts',
        'builtin',
        'western',
        ['western-astrology'],
        ['density'],
        'western-counts',
        'western',
        'western-astrology',
        true,
        'charts.export.kind.western-counts',
      ],
      [
        'kp-sublords',
        'builtin',
        'vedic',
        ['kp'],
        ['density'],
        'kp-sublords',
        'kp',
        'kp',
        true,
        'charts.export.kind.kp-sublords',
      ],
      [
        'fengshui-facing',
        'builtin',
        'cycles',
        ['feng-shui'],
        ['density', 'orientation'],
        'fengshui-facing',
        'fengshui',
        'feng-shui',
        true,
        'charts.export.kind.fengshui-facing',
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

  it('are the only kinds that add to their families: the Vedic extras and the KP picture to `vedic`, the counts to `western`, the facing to `cycles`', () => {
    expect(KIND_ROWS.filter((r) => r.family === 'western').map((r) => r.id)).toEqual([
      'western',
      'western-counts',
    ]);
    expect(
      KIND_ROWS.filter((r) => r.family === 'vedic' && NEW.some((n) => n === r.id)).map((r) => r.id),
    ).toEqual(['vedic-ashtakavarga', 'kp-sublords']);
    expect(
      KIND_ROWS.filter((r) => r.family === 'cycles' && NEW.some((n) => n === r.id)).map(
        (r) => r.id,
      ),
    ).toEqual(['fengshui-facing']);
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

  it('take the options of the rows and refuse an option of another picture', () => {
    expect([...CHART_EXPORT_OPTION_KEYS['vedic-ashtakavarga']]).toEqual(['density', 'table']);
    expect([...CHART_EXPORT_OPTION_KEYS['western-counts']]).toEqual(['density']);
    expect([...CHART_EXPORT_OPTION_KEYS['kp-sublords']]).toEqual(['density']);
    expect([...CHART_EXPORT_OPTION_KEYS['fengshui-facing']]).toEqual(['density', 'orientation']);
    for (const k of NEW) {
      expect(body(k).success, k).toBe(true);
      expect(body(k, { density: 'full' }).success, k).toBe(true);
    }
    const others: Record<(typeof NEW)[number], object[]> = {
      'vedic-ashtakavarga': [{ orientation: 'north_up' }, { division: 'd9' }, { plate: 'natal' }],
      'western-counts': [
        { table: 'sav' },
        { layers: { signs: true } },
        { orientation: 'north_up' },
      ],
      'kp-sublords': [{ table: 'sav' }, { division: 'd9' }, { orientation: 'north_up' }],
      'fengshui-facing': [{ table: 'sav' }, { plate: 'natal' }, { division: 'd9' }],
    };
    for (const k of NEW)
      for (const option of others[k])
        expect(body(k, option).success, `${k} ${JSON.stringify(option)}`).toBe(false);
    // the option `table` is the Ashtakavarga's alone: the other kinds (and the squares, which have `division`) refuse it
    for (const k of BUILTIN_KINDS.filter((k) => k !== 'vedic-ashtakavarga'))
      expect(body(k, { table: 'sav' }).success, k).toBe(false);
  });

  it('take every table of the Ashtakavarga and refuse a word that is none', () => {
    expect([...VEDIC_ASHTAKAVARGA_TABLES]).toEqual([
      'sun',
      'moon',
      'mars',
      'mercury',
      'jupiter',
      'venus',
      'saturn',
      'lagna',
      'sav',
    ]);
    for (const table of VEDIC_ASHTAKAVARGA_TABLES)
      expect(body('vedic-ashtakavarga', { table }).success, table).toBe(true);
    for (const table of ['rahu', 'SAV', 'total', '', 'd9'])
      expect(body('vedic-ashtakavarga', { table }).success, table).toBe(false);
    expect(ChartExportOptions.safeParse({ table: 'sav' }).success).toBe(true);
    expect(ChartExportOptions.safeParse({ table: 'sav', density: 'glyphs' }).success).toBe(true);
  });

  it('take the two Feng Shui options exactly as the compass declares them, and the picture is not a plate (no `plate`)', () => {
    for (const orientation of ['south_up', 'north_up'])
      expect(body('fengshui-facing', { orientation }).success, orientation).toBe(true);
    for (const orientation of ['up', 'east_up', 'South'])
      expect(body('fengshui-facing', { orientation }).success, orientation).toBe(false);
    expect([...CHART_EXPORT_OPTION_KEYS['fengshui-mansions']]).toEqual(['density', 'orientation']);
  });

  it('keep a stored record naming any of the four kinds, and still refuse a word that is no kind', () => {
    const rec = (over: object) =>
      ChartRef.safeParse({
        kind: 'entity_chart',
        providers: ['vedic'],
        as_of: '2026-06-15',
        language: 'en',
        ...over,
      });
    for (const view of NEW) expect(rec({ view, format: 'svg' }).success, view).toBe(true);
    for (const view of ['kp', 'ashtakavarga', 'western-count', 'fengshui-facing-nope'])
      expect(rec({ view }).success, view).toBe(false);
  });
});

describe('the export strings', () => {
  it('hold the picture words of each language: the same tables as the builders, Traditional Chinese by the converter', () => {
    expect(exportStrings('en').vedicAshtakavarga).toBe(VEDIC_ASHTAKAVARGA_STRINGS_EN);
    expect(exportStrings('zh-CN').vedicAshtakavarga).toBe(VEDIC_ASHTAKAVARGA_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').vedicAshtakavarga).toEqual(VEDIC_ASHTAKAVARGA_STRINGS_ZH_TW);
    expect(exportStrings('en').westernCounts).toBe(WESTERN_COUNTS_STRINGS_EN);
    expect(exportStrings('zh-CN').westernCounts).toBe(WESTERN_COUNTS_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').westernCounts).toEqual(WESTERN_COUNTS_STRINGS_ZH_TW);
    expect(exportStrings('en').kpSublords).toBe(KP_SUBLORDS_STRINGS_EN);
    expect(exportStrings('zh-CN').kpSublords).toBe(KP_SUBLORDS_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').kpSublords).toEqual(KP_SUBLORDS_STRINGS_ZH_TW);
    expect(exportStrings('en').fengShuiFacing).toBe(FENG_SHUI_FACING_STRINGS_EN);
    expect(exportStrings('zh-CN').fengShuiFacing).toBe(FENG_SHUI_FACING_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').fengShuiFacing).toEqual(FENG_SHUI_FACING_STRINGS_ZH_TW);
  });

  it('name each kind in the header, in every language, as the picture titles itself (the builders own the header words of three of them)', () => {
    const titles = {
      en: [
        VEDIC_ASHTAKAVARGA_STRINGS_EN.title,
        WESTERN_COUNTS_STRINGS_EN.title,
        KP_SUBLORDS_STRINGS_EN.title,
        FENG_SHUI_FACING_STRINGS_EN.title,
      ],
      'zh-CN': [
        VEDIC_ASHTAKAVARGA_STRINGS_ZH_CN.title,
        WESTERN_COUNTS_STRINGS_ZH_CN.title,
        KP_SUBLORDS_STRINGS_ZH_CN.title,
        FENG_SHUI_FACING_STRINGS_ZH_CN.title,
      ],
      'zh-TW': [
        VEDIC_ASHTAKAVARGA_STRINGS_ZH_TW.title,
        WESTERN_COUNTS_STRINGS_ZH_TW.title,
        KP_SUBLORDS_STRINGS_ZH_TW.title,
        FENG_SHUI_FACING_STRINGS_ZH_TW.title,
      ],
    } as const;
    for (const l of LANGUAGES) {
      const h = exportStrings(l).header;
      expect(
        NEW.map((k) => h.kinds[k]),
        l,
      ).toEqual(titles[l]);
    }
    const headers = {
      en: [VEDIC_ASHTAKAVARGA_HEADER_EN, WESTERN_COUNTS_HEADER_EN, KP_SUBLORDS_HEADER_EN],
      'zh-CN': [
        VEDIC_ASHTAKAVARGA_HEADER_ZH_CN,
        WESTERN_COUNTS_HEADER_ZH_CN,
        KP_SUBLORDS_HEADER_ZH_CN,
      ],
      'zh-TW': [
        VEDIC_ASHTAKAVARGA_HEADER_ZH_TW,
        WESTERN_COUNTS_HEADER_ZH_TW,
        KP_SUBLORDS_HEADER_ZH_TW,
      ],
    } as const;
    for (const l of LANGUAGES) {
      const h = exportStrings(l).header;
      const [a, w, k] = headers[l];
      expect(h.kinds['vedic-ashtakavarga'], l).toBe(a.kinds['vedic-ashtakavarga']);
      expect(h.kinds['western-counts'], l).toBe(w.kinds['western-counts']);
      expect(h.kinds['kp-sublords'], l).toBe(k.kinds['kp-sublords']);
    }
    expect(exportStrings('en').header.kinds).toMatchObject({
      'vedic-ashtakavarga': 'Vedic Ashtakavarga points',
      'western-counts': 'Elements and modalities of the natal bodies',
      'fengshui-facing': 'Feng Shui, twenty-four mountains and the facing',
    });
  });

  it('give the KP picture its own approximate-time sentence, in every language (the other three use the existing ones or none)', () => {
    expect(exportStrings('en').header.approxKp).toBe(KP_SUBLORDS_HEADER_EN.approxKp);
    expect(exportStrings('zh-CN').header.approxKp).toBe(KP_SUBLORDS_HEADER_ZH_CN.approxKp);
    expect(exportStrings('zh-TW').header.approxKp).toBe(KP_SUBLORDS_HEADER_ZH_TW.approxKp);
    for (const l of LANGUAGES) {
      const h = exportStrings(l).header;
      expect(h.approxKp, l).toBeTruthy();
      expect(h.approxKp, l).not.toBe(h.approxVedic);
      expect(h.approxKp, l).not.toBe(h.approx);
      expect(h.approxKp, l).not.toMatch(/double hour|时辰|時辰/i);
    }
    // the shared Vedic sentence (it names the Ascendant and the houses) still covers the Ashtakavarga: no sentence of its own
    for (const l of LANGUAGES) expect(exportStrings(l).header.approxVedic, l).toBeTruthy();
  });

  it('draw every character of the four pictures and of the header words inside the outlined set, in each language', () => {
    for (const l of LANGUAGES) {
      const S = exportStrings(l);
      const variant: OutlineVariant = l === 'zh-TW' ? 'tc' : 'sc';
      const words = [
        ...flat(S.vedicAshtakavarga),
        ...flat(S.westernCounts),
        ...flat(S.kpSublords),
        ...flat(S.fengShuiFacing),
        ...NEW.map((k) => S.header.kinds[k]),
        S.header.approxKp,
      ];
      expect(
        words.flatMap((w) => outlineMissing(w, variant)),
        l,
      ).toEqual([]);
    }
  });

  it('keep the header names of the thirteen earlier kinds as they were', () => {
    expect(exportStrings('en').header.kinds).toMatchObject({
      western: 'Western natal chart',
      'vedic-south': 'Vedic chart, South Indian layout',
      'fengshui-plate': 'Feng Shui, Flying Stars plate',
      'vedic-dasha': 'Vedic dasha periods',
      'hebrew-year': 'Hebrew year and Omer count',
    });
  });
});

describe('the term registry', () => {
  it('follows the thirteen kinds with the four new ones, each with the ids its builder carries', () => {
    expect(CHART_TERM_KINDS.slice(BEFORE, BEFORE + NEW.length)).toEqual([...NEW]);
    expect(CHART_TERMS['vedic-ashtakavarga'].map((t) => t.id).sort()).toEqual(
      [...VEDIC_ASHTAKAVARGA_TERMS, ...VEDIC_ASHTAKAVARGA_OTHER_TERMS].sort(),
    );
    expect(CHART_TERMS['western-counts'].map((t) => t.id)).toEqual([
      ...WESTERN_COUNTS_TERMS,
      ...WESTERN_COUNTS_OTHER_TERMS,
    ]);
    expect(CHART_TERMS['kp-sublords'].map((t) => t.id).sort()).toEqual(
      [...KP_SUBLORDS_TERMS, ...KP_SUBLORDS_PLANET_TERMS].sort(),
    );
    expect(CHART_TERMS['fengshui-facing'].map((t) => t.id)).toEqual([...FENG_SHUI_FACING_TERMS]);
  });

  it('add the namespaces `kp`, `element` and `modality` (each needs one built-in guide) and reuse the namespaces that exist for the rest', () => {
    for (const ns of ['kp', 'element', 'modality']) expect(CHART_TERM_NAMESPACES).toContain(ns);
    const ns = (k: (typeof NEW)[number]) => [
      ...new Set(CHART_TERMS[k].map((t) => termNamespace(t.id))),
    ];
    expect(ns('vedic-ashtakavarga')).toEqual(['vedic', 'planet', 'angle']);
    expect(ns('western-counts')).toEqual(['element', 'modality', 'sign']);
    expect(ns('kp-sublords')).toEqual(['kp', 'planet', 'point']);
    expect(ns('fengshui-facing')).toEqual(['fengshui']);
    // `fengshui:mountain` is the one id the namespace gains: `facing`, `sitting` and `direction` were the plate's and the compass's
    expect(isChartTerm('fengshui:mountain')).toBe(true);
    for (const id of ['vedic:bindu', 'vedic:sarva', 'kp:sub-lord', 'kp:star-lord', 'kp:cusp'])
      expect(isChartTerm(id), id).toBe(true);
    for (const id of ['element:fire', 'element:water', 'modality:cardinal', 'modality:mutable'])
      expect(isChartTerm(id), id).toBe(true);
  });

  it('say where each id sits, in a scene node key the builder draws, and name no single count, part, sign table or mountain', () => {
    const prefix = {
      'vedic-ashtakavarga': /`vedic\.ashtakavarga\./,
      'western-counts': /`western\.counts\./,
      'kp-sublords': /`kp\.sublords\./,
      'fengshui-facing': /`fengshui\.facing\./,
    } as const;
    for (const k of NEW)
      for (const t of CHART_TERMS[k]) {
        expect(t.names.length, t.id).toBeGreaterThan(0);
        expect(t.node, t.id).toMatch(prefix[k]);
      }
    const own = NEW.flatMap((k) =>
      CHART_TERMS[k].filter((t) => /^(vedic|kp|element|modality|fengshui):/.test(t.id)),
    ).map((t) => t.id);
    expect(own.filter((id) => /\d|zi\b|chou|ashvini|bharani/.test(id))).toEqual([]);
    // the two ids of the KP guide that no mark carries (columns of the table twin) are not in the closed list
    expect(own).not.toContain('kp:sign-lord');
    expect(own).not.toContain('kp:sub-sub-lord');
  });

  it('give the new ids no group term of their own (the planets keep the Western one, the words have none)', () => {
    for (const id of NEW.flatMap((k) =>
      CHART_TERMS[k].filter((t) => /^(vedic|kp|element|modality|fengshui):/.test(t.id)),
    ).map((t) => t.id))
      expect(chartTermFallback(id), id).toBeUndefined();
    expect(chartTermFallback('planet:mars')).toBe('western-astrology:planet');
  });
});

describe('the barrel', () => {
  it('exports what the server and the web read for the four pictures', () => {
    for (const name of [
      'buildVedicAshtakavargaScene',
      'buildVedicAshtakavargaInputScene',
      'vedicAshtakavargaOf',
      'vedicAshtakavargaRows',
      'vedicAshtakavargaWords',
      'vedicAshtakavargaHeaderWords',
      'VEDIC_ASHTAKAVARGA_MARKS',
      'VEDIC_ASHTAKAVARGA_TABLES',
      'VEDIC_ASHTAKAVARGA_REASONS',
      'VEDIC_ASHTAKAVARGA_DEFAULT_TABLE',
      'VEDIC_ASHTAKAVARGA_TERMS',
      'VEDIC_ASHTAKAVARGA_OTHER_TERMS',
      'VEDIC_ASHTAKAVARGA_STRINGS_EN',
      'buildWesternCountsScene',
      'buildWesternCountsInputScene',
      'westernCountsOf',
      'westernCountsRows',
      'westernCountsWords',
      'westernCountsHeaderWords',
      'WESTERN_COUNTS_MARKS',
      'WESTERN_COUNTS_REASONS',
      'WESTERN_COUNTS_TERMS',
      'WESTERN_COUNTS_OTHER_TERMS',
      'WESTERN_COUNTS_SIGN',
      'WESTERN_COUNTS_STRINGS_EN',
      'buildKpSublordsScene',
      'buildKpSublordsInputScene',
      'kpSublordsOf',
      'kpSublordsRows',
      'kpSublordsPartsOf',
      'kpSublordsPartOf',
      'kpSublordsAt',
      'kpSublordsRowTop',
      'kpSublordsWords',
      'kpSublordsHeaderWords',
      'KP_SUBLORDS_MARKS',
      'KP_SUBLORDS_TERMS',
      'KP_SUBLORDS_PLANET_TERMS',
      'KP_SUBLORDS_STRINGS_EN',
      'buildFengShuiFacingScene',
      'buildFengShuiFacingInputScene',
      'fengShuiFacingOf',
      'fengShuiFacingRows',
      'fengShuiFacingWords',
      'FENG_SHUI_FACING_MARKS',
      'FENG_SHUI_FACING_RING',
      'FENG_SHUI_FACING_TERMS',
      'FENG_SHUI_FACING_STRINGS_EN',
      'fengShuiMountainNumber',
      'fengShuiMountainSpan',
      'fengShuiMountainPath',
      'fengShuiMountainKey',
      'fengShuiMountainKeys',
    ])
      expect(barrel, name).toHaveProperty(name);
  });
});

// ---- the fifth kind: `mesoamerican-cycles` ----------------------------------------------------------------------------------------------

describe('the Mesoamerican cycles kind', () => {
  const body = (chart: string, options: object = {}) =>
    ChartExportBody.safeParse({
      chart,
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: '2026-06-15',
      options,
    });

  it('follows the four kinds before it, in the family cycles, on the Mesoamerican provider and tab, with the density only', () => {
    // wave 4 follows (`kinds-wave4.test.ts`): the slice gains `human-design-centres` by addition
    expect(BUILTIN_KINDS.slice(BEFORE + NEW.length)).toEqual([
      'mesoamerican-cycles',
      'human-design-centres',
    ]);
    const r = kindRow('mesoamerican-cycles');
    expect([
      r.source,
      r.family,
      [...r.providers],
      [...r.options],
      r.filePrefix,
      r.printWord,
      r.tab,
      'termKind' in r && r.termKind,
      r.labelKey,
    ]).toEqual([
      'builtin',
      'cycles',
      ['mesoamerican'],
      ['density'],
      'mesoamerican-cycles',
      'mesoamerican',
      'mesoamerican',
      true,
      'charts.export.kind.mesoamerican-cycles',
    ]);
    expect(CHART_PROVIDER_IDS).toContain('mesoamerican');
    expect(body('mesoamerican-cycles', { density: 'full' }).success).toBe(true);
    for (const option of [
      { orientation: 'north_up' },
      { plate: 'natal' },
      { table: 'sav' },
      { division: 'd9' },
    ])
      expect(body('mesoamerican-cycles', option).success, JSON.stringify(option)).toBe(false);
    expect(
      ChartRef.safeParse({
        kind: 'entity_chart',
        providers: ['mesoamerican'],
        as_of: '2026-06-15',
        language: 'en',
        view: 'mesoamerican-cycles',
        format: 'svg',
      }).success,
    ).toBe(true);
  });

  it('holds the picture words of each language, names the kind in the header, and has no approximate-time sentence of its own (the civil date only)', () => {
    expect(exportStrings('en').mesoamericanCycles).toBe(MESOAMERICAN_CYCLES_STRINGS_EN);
    expect(exportStrings('zh-CN').mesoamericanCycles).toBe(MESOAMERICAN_CYCLES_STRINGS_ZH_CN);
    // The export converter also applies the older global fix 週期 to 周期 (`FIXES` of export-strings.ts); the builder's own table keeps 週期.
    expect(exportStrings('zh-TW').mesoamericanCycles).toEqual(
      JSON.parse(JSON.stringify(MESOAMERICAN_CYCLES_STRINGS_ZH_TW).replaceAll('週期', '周期')),
    );
    expect(LANGUAGES.map((l) => exportStrings(l).header.kinds['mesoamerican-cycles'])).toEqual([
      MESOAMERICAN_CYCLES_STRINGS_EN.title,
      MESOAMERICAN_CYCLES_STRINGS_ZH_CN.title,
      MESOAMERICAN_CYCLES_STRINGS_ZH_TW.title.replaceAll('週期', '周期'),
    ]);
    for (const l of LANGUAGES) {
      const S = exportStrings(l);
      const variant: OutlineVariant = l === 'zh-TW' ? 'tc' : 'sc';
      expect(
        [...flat(S.mesoamericanCycles), S.header.kinds['mesoamerican-cycles']].flatMap((w) =>
          outlineMissing(w, variant),
        ),
        l,
      ).toEqual([]);
    }
  });

  it('follows the other kinds in the term registry with the five `meso` ids the builder carries, none of them new', () => {
    expect(CHART_TERM_KINDS.slice(BEFORE + NEW.length)).toEqual([
      'mesoamerican-cycles',
      'human-design-centres',
    ]);
    expect(CHART_TERMS['mesoamerican-cycles'].map((t) => t.id)).toEqual([
      ...MESOAMERICAN_CYCLES_TERMS,
    ]);
    const birth = new Set(CHART_TERMS['mesoamerican-birth'].map((t) => t.id));
    for (const t of CHART_TERMS['mesoamerican-cycles']) {
      expect(birth.has(t.id), t.id).toBe(true);
      expect(t.node, t.id).toMatch(/`meso\.cycles\./);
      expect(chartTermFallback(t.id), t.id).toBeUndefined();
    }
  });

  it('is in the barrel', () => {
    for (const name of [
      'buildMesoamericanCyclesScene',
      'buildMesoamericanCyclesInputScene',
      'mesoamericanCyclesOf',
      'mesoamericanCyclesRows',
      'mesoamericanCyclesWords',
      'MESOAMERICAN_CYCLES_MARKS',
      'MESOAMERICAN_CYCLES_TERMS',
      'MESOAMERICAN_CYCLES_STRINGS_EN',
    ])
      expect(barrel, name).toHaveProperty(name);
  });
});

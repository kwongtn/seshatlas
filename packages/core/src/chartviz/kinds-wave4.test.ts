// The picture of MM.D wave 4 (`human-design-centres`), core wiring: the registry row (and with it the export request, the stored record, the
// options, the style family, the provider it needs), the export strings and the header words of each language, the term registry and the
// barrel. The builder, its goldens and the redaction trap are tested in `human-design-centres.test.ts`; the geometry and its pin to the standard
// pack in `human-design-geometry.test.ts`; the earlier kinds are pinned by `kinds.test.ts`, `cycles-registered.test.ts`, `kinds-wave2.test.ts`
// and `kinds-wave3.test.ts`. Nothing here changes an expected value of those: the new kind only follows.
import { describe, expect, it } from 'vitest';
import {
  CHART_EXPORT_KINDS,
  CHART_EXPORT_OPTION_KEYS,
  CHART_PROVIDER_IDS,
  ChartExportBody,
  ChartExportOptions,
} from '../api/views/context.js';
import { ChartRef } from '../domain/export.js';
import { exportStrings } from './export-strings.js';
import {
  HUMAN_DESIGN_CENTRES_HEADER_EN,
  HUMAN_DESIGN_CENTRES_HEADER_ZH_CN,
  HUMAN_DESIGN_CENTRES_HEADER_ZH_TW,
  HUMAN_DESIGN_CENTRES_STRINGS_EN,
  HUMAN_DESIGN_CENTRES_STRINGS_ZH_CN,
  HUMAN_DESIGN_CENTRES_STRINGS_ZH_TW,
} from './human-design-centres-strings.js';
import * as barrel from './index.js';
import { BUILTIN_KINDS, KIND_ROWS, kindRow } from './kinds.js';
import {
  CHART_TERM_KINDS,
  CHART_TERM_NAMESPACES,
  CHART_TERMS,
  chartTermFallback,
  isChartTerm,
  termNamespace,
} from './terms.js';

const ID = 'human-design-centres';
/** How many kinds come before it: the six old ones, three of wave 1, four of wave 2 and five of wave 3. */
const BEFORE = 18;
const LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const;

describe('the registry row', () => {
  it('follows the eighteen kinds that came before, as the last row, with the family, the provider, the option, the file and the print word of the brief', () => {
    expect(BUILTIN_KINDS.slice(BEFORE)).toEqual([ID]);
    const r = kindRow(ID);
    expect([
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
    ]).toEqual([
      ID,
      'builtin',
      'cycles',
      ['human-design'],
      ['density'],
      'human-design-centres',
      'human-design',
      'human-design',
      true,
      'charts.export.kind.human-design-centres',
    ]);
  });

  it('names a provider and a tab that exist, and a file name and a label key of its own', () => {
    const r = kindRow(ID);
    for (const p of r.providers) expect(CHART_PROVIDER_IDS).toContain(p);
    expect(CHART_PROVIDER_IDS).toContain(r.tab);
    for (const field of ['filePrefix', 'labelKey'] as const)
      expect(new Set(KIND_ROWS.map((x) => x[field])).size, field).toBe(KIND_ROWS.length);
  });

  it('is the only kind of the Human Design tab and of the provider `human-design`', () => {
    expect(KIND_ROWS.filter((r) => r.tab === 'human-design').map((r) => r.id)).toEqual([ID]);
    expect(
      KIND_ROWS.filter((r) => r.providers.includes('human-design' as never)).map((r) => r.id),
    ).toEqual([ID]);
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

  it('is a kind of the request, with the density only: any other option is refused, and the option keys are the row', () => {
    expect(CHART_EXPORT_KINDS).toContain(ID);
    expect([...CHART_EXPORT_OPTION_KEYS[ID]]).toEqual(['density']);
    expect(body(ID).success).toBe(true);
    for (const density of ['glyphs', 'labelled', 'full'])
      expect(body(ID, { density }).success, density).toBe(true);
    for (const option of [
      { table: 'sav' },
      { orientation: 'north_up' },
      { plate: 'natal' },
      { division: 'd9' },
      { layers: { signs: true } },
      { period: 'natal' },
      { density: 'dense' },
    ])
      expect(body(ID, option).success, JSON.stringify(option)).toBe(false);
    // the other kinds do not take what it does not take, and none takes a thing of it
    expect(ChartExportOptions.safeParse({ density: 'full' }).success).toBe(true);
  });

  it('is a view the record may hold, and a provider id is still not a kind', () => {
    const rec = (over: object) =>
      ChartRef.safeParse({
        kind: 'entity_chart',
        providers: ['human-design'],
        as_of: '2026-06-15',
        language: 'en',
        ...over,
      });
    expect(rec({ view: ID, format: 'svg' }).success).toBe(true);
    expect(rec({}).success).toBe(true);
    expect(rec({ view: 'human-design' }).success).toBe(false);
    expect(body('human-design').success).toBe(false);
  });
});

describe('the export strings', () => {
  it('give the kind its title in every language, the scene words and the approximate-time sentence, and no other kind loses one', () => {
    const want = {
      en: [HUMAN_DESIGN_CENTRES_STRINGS_EN, HUMAN_DESIGN_CENTRES_HEADER_EN],
      'zh-CN': [HUMAN_DESIGN_CENTRES_STRINGS_ZH_CN, HUMAN_DESIGN_CENTRES_HEADER_ZH_CN],
      'zh-TW': [HUMAN_DESIGN_CENTRES_STRINGS_ZH_TW, HUMAN_DESIGN_CENTRES_HEADER_ZH_TW],
    } as const;
    for (const l of LANGUAGES) {
      const S = exportStrings(l);
      expect(S.header.kinds[ID], l).toBe(want[l][0].title);
      expect(S.header.approxHumanDesign, l).toBe(want[l][1].approxHumanDesign);
      expect(Object.keys(S.header.kinds), l).toEqual([...BUILTIN_KINDS]);
    }
    expect(exportStrings('en').humanDesignCentres).toBe(HUMAN_DESIGN_CENTRES_STRINGS_EN);
    expect(exportStrings('zh-CN').humanDesignCentres).toBe(HUMAN_DESIGN_CENTRES_STRINGS_ZH_CN);
    expect(exportStrings('zh-TW').humanDesignCentres).toEqual(HUMAN_DESIGN_CENTRES_STRINGS_ZH_TW);
    expect(exportStrings('en').header.kinds[ID]).toBe('Human Design centres and channels');
  });

  it('says of an approximate birth time what it moves, and not the double hour of the other kinds', () => {
    expect(HUMAN_DESIGN_CENTRES_HEADER_EN.approxHumanDesign).toBe(
      'Birth time approximate: the defined centres and channels may be wrong.',
    );
    for (const l of LANGUAGES) {
      expect(exportStrings(l).header.approxHumanDesign, l).not.toBe(exportStrings(l).header.approx);
      expect(exportStrings(l).header.approxHumanDesign, l).not.toMatch(/double hour|时辰|時辰/);
    }
  });
});

describe('the term registry', () => {
  it('follows the other kinds with four ids of the namespace `human-design`, none of them an id of another kind', () => {
    expect(CHART_TERM_KINDS.slice(BEFORE)).toEqual([ID]);
    expect(CHART_TERMS[ID].map((t) => t.id)).toEqual([
      'human-design:centre',
      'human-design:channel',
      'human-design:gate',
      'human-design:defined',
    ]);
    const other = new Set(
      CHART_TERM_KINDS.filter((k) => k !== ID).flatMap((k) => CHART_TERMS[k].map((t) => t.id)),
    );
    for (const t of CHART_TERMS[ID]) {
      expect(other.has(t.id), t.id).toBe(false);
      expect(isChartTerm(t.id), t.id).toBe(true);
      expect(termNamespace(t.id)).toBe('human-design');
      expect(t.node, t.id).toMatch(/`hd\./);
      expect(chartTermFallback(t.id), t.id).toBeUndefined();
    }
    expect(CHART_TERM_NAMESPACES).toContain('human-design');
  });
});

describe('the barrel', () => {
  it('exports the builder, the adapter, the rows, the words and the geometry', () => {
    for (const name of [
      'buildHumanDesignCentresScene',
      'buildHumanDesignCentresInputScene',
      'humanDesignCentresOf',
      'humanDesignCentresRows',
      'humanDesignCentresWords',
      'humanDesignCentresHeaderWords',
      'HUMAN_DESIGN_CENTRES_MARKS',
      'HUMAN_DESIGN_CENTRES_TERMS',
      'HUMAN_DESIGN_CENTRES_STRINGS_EN',
      'HD_STANDARD_PACK',
      'HD_STANDARD_HASH',
      'HD_CHANNEL_CENTRES',
      'HD_FRAME',
      'hdCentrePoint',
      'hdChannelLine',
    ])
      expect(barrel, name).toHaveProperty(name);
  });
});

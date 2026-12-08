// GET /api/chart-styles/preview (ADR-0075): a made-up sample chart of one picture family drawn in an installed style, as an SVG
// for an <img> in Settings > Charts > Appearance. It reads no entity and no birth data of the owner: the sample is a fixed,
// fictional birth below, and the picture is made by the same scene builders and serialiser as an export, so what the person
// sees is what a file would look like. The text is live (the browser has fonts); nothing is stored and no record is written.
import {
  AppError,
  type BaziPayload,
  chartLanguageChoice,
  chartLanguageFor,
  getProvider,
  type MesoamericanPayload,
  type ProviderInput,
  type VedicPayload,
  type WesternPayload,
  type ZiweiPayload,
} from '@seshatlas/core';
import { exportStrings, KIND_ROWS, sceneToSvg } from '@seshatlas/core/chartviz';
import type { Handlers } from '../http/handlers.js';
import { notFound, uid } from '../http/util.js';
import { settingsDoc } from '../settings/store.js';
import { resolveRow, styleRow } from './chart-style.js';
import { chartScene, type ExportParts } from './charts-export-scene.js';

/** A fictional person (no name, no real record): only a date, a place on the map and a gender to make the charts. */
const SAMPLE: ProviderInput = {
  occurred_at: '2026-11-05T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  birth: {
    datetime: '1990-03-15T08:30:00+08:00',
    tz: 'Asia/Shanghai',
    time_known: 'exact',
    calendar: 'solar',
    location: { lat: 31.2, lon: 121.5 },
  },
  gender: 'female',
};
const AS_OF = '2026-11-05';

/**
 * The Vedic sample is a fixed literal, not a computed chart: the provider needs a chart data pack (`run('vedic', {})` fails without
 * one) and this route reads no pack and no ephemeris. Only what the square pictures read is there (the signs by name, the grahas by
 * `rashi`, the Ascendant, the house system); the Ascendant is in Karka so that the signs of the North chart are visibly rotated.
 */
const RASHI = [
  'mesha',
  'vrishabha',
  'mithuna',
  'karka',
  'simha',
  'kanya',
  'tula',
  'vrischika',
  'dhanu',
  'makara',
  'kumbha',
  'meena',
];
const VEDIC_SAMPLE = {
  grahas: [
    ['sun', 'makara', 11.2, false],
    ['moon', 'vrishabha', 4.7, false],
    ['mars', 'simha', 23.5, false],
    ['mercury', 'makara', 2.1, false],
    ['jupiter', 'karka', 17.9, false],
    ['venus', 'dhanu', 8.4, false],
    ['saturn', 'kumbha', 26.3, true],
    ['rahu', 'meena', 12.8, true],
    ['ketu', 'kanya', 12.8, true],
  ].map(([body, rashi, degree, retrograde]) => ({ body, rashi, degree, retrograde, house: null })),
  lagna: { status: 'ok', rashi: 'karka', degree: 6.4 },
  options: { house_system: 'whole-sign' },
  labels: { rashi: Object.fromEntries(RASHI.map((k) => [k, k[0]?.toUpperCase() + k.slice(1)])) },
} as unknown as VedicPayload;

/**
 * The Mesoamerican sample is a fixed literal too (the provider needs its chart data pack, which this route does not read): the birth
 * picture of the made-up date above, 15 March 1990. Only what the picture reads is there: the counts, the names of the signs it uses
 * and the Dreamspell block with its names. Computed by the repository's own formula, not a published value.
 */
const MESOAMERICAN_SAMPLE = {
  long_count: { baktun: 12, katun: 18, tun: 16, winal: 16, kin: 3 },
  tzolkin: { number: 7, sign: 'akbal' },
  haab: { day: 1, month: 'kumku' },
  calendar_round: {
    tzolkin: { number: 7, sign: 'akbal' },
    haab: { day: 1, month: 'kumku' },
  },
  thirteen_day_group: { index: 13, first_sign: 'kaban', day: 7 },
  lord_of_night: { g: 8 },
  year_bearer: { offset: 0, number: 4, sign: 'ik' },
  aztec: {
    number: 7,
    sign: 'calli',
    group: { index: 13, first_sign: 'ollin' },
    alignment: 'caso',
  },
  options: { correlation: 584283, aztec_alignment: 'caso', show_kiche: false },
  labels: {
    maya: { akbal: { name: "Ak'bal" }, kaban: { name: 'Kaban' }, ik: { name: "Ik'" } },
    nahuatl: { calli: { name: 'Calli' }, ollin: { name: 'Ollin' } },
    haab: { kumku: { name: "Kumk'u" } },
    lords: { g8: { name: 'G8' } },
    dreamspell: {
      seals: {
        'yellow-warrior': { name: 'Yellow Warrior' },
        'yellow-sun': { name: 'Yellow Sun' },
        'blue-night': { name: 'Blue Night' },
        'white-world-bridger': { name: 'White World-Bridger' },
        'red-serpent': { name: 'Red Serpent' },
      },
      tones: { '6': { name: 'Rhythmic' }, '8': { name: 'Galactic' } },
    },
  },
  dreamspell: {
    count: 'dreamspell',
    kin: 216,
    seal: 'yellow-warrior',
    tone: 8,
    positions: {
      guide: { kin: 60, seal: 'yellow-sun', tone: 8 },
      analog: { kin: 203, seal: 'blue-night', tone: 8 },
      antipode: { kin: 86, seal: 'white-world-bridger', tone: 8 },
      occult: { kin: 45, seal: 'red-serpent', tone: 6 },
    },
    conventions: {
      row: 'default',
      guide: 'tone-table',
      analog: 'seal-sum-19',
      antipode: 'seal-plus-10',
      occult: 'kin-sum-261',
      names: null,
      draft: true,
    },
  },
} as unknown as MesoamericanPayload;

const samples = new Map<string, Promise<ExportParts>>();
function sampleParts(language: 'zh-CN' | 'zh-TW' | 'en'): Promise<ExportParts> {
  let hit = samples.get(language);
  if (!hit) {
    const run = async (id: string, opts: object) => {
      const p = getProvider(id);
      if (!p) throw new AppError('INTERNAL');
      return (await p.compute(SAMPLE, opts)) as unknown;
    };
    hit = (async (): Promise<ExportParts> => ({
      western: (await run('western-astrology', {})) as WesternPayload,
      ziwei: (await run('ziwei', {
        language: language === 'en' ? 'zh-CN' : language,
      })) as ZiweiPayload,
      bazi: (await run('bazi', {})) as BaziPayload,
      vedic: VEDIC_SAMPLE,
      mesoamerican: MESOAMERICAN_SAMPLE,
    }))();
    hit.catch(() => samples.delete(language));
    samples.set(language, hit);
  }
  return hit;
}

export const chartStyleHandlers = {
  'GET /api/chart-styles/preview': async ({ query }, req) => {
    const { app } = req;
    const row = styleRow(app, query.style);
    if (!row) throw notFound('Chart style');
    const s = await settingsDoc(app, uid(req));
    const language = query.language ?? chartLanguageFor(chartLanguageChoice(s.charts), s.ui_locale);
    const style = resolveRow(row, language);
    if (!style)
      throw new AppError('VALIDATION_FAILED', {
        errors: [{ code: 'CHART_STYLE_INVALID', detail: 'This style cannot be read.' }],
      });
    // The family's sample picture is its first kind in the registry: 八字 shows the pillars, Vedic the North chart (it shows the
    // kites, the triangles and the Ascendant), the calendar and cycle diagrams the Mesoamerican birth picture.
    const kind = KIND_ROWS.find((r) => r.family === query.family)?.id;
    if (!kind) throw new AppError('INTERNAL');
    const scene = chartScene(
      { kind, language, options: {}, as_of: AS_OF, style },
      await sampleParts(language),
      exportStrings(language),
    );
    if (!scene) throw new AppError('INTERNAL');
    const svg = sceneToSvg(scene, {
      mode: 'file',
      theme: query.theme,
      textMode: 'live',
      ...(style.palette ? { palette: style.palette } : {}),
    });
    return new Response(svg, {
      headers: {
        'content-type': 'image/svg+xml; charset=utf-8',
        'cache-control': 'private, no-cache',
        'x-content-type-options': 'nosniff',
        // No CSP of its own: the API one (default-src 'none', sandbox, frame-ancestors) is added to every response (O4).
      },
    });
  },
} satisfies Partial<Handlers>;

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
  type ProviderInput,
  type WesternPayload,
  type ZiweiPayload,
} from '@seshatlas/core';
import { exportStrings, sceneToSvg } from '@seshatlas/core/chartviz';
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
    const s = settingsDoc(app, uid(req));
    const language = query.language ?? chartLanguageFor(chartLanguageChoice(s.charts), s.ui_locale);
    const style = resolveRow(row, language);
    if (!style)
      throw new AppError('VALIDATION_FAILED', {
        errors: [{ code: 'CHART_STYLE_INVALID', detail: 'This style cannot be read.' }],
      });
    const kind = query.family === 'bazi' ? 'bazi-pillars' : query.family;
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
        // No CSP of its own: the API one (default-src 'none', sandbox, frame-ancestors) is added to every response (O5).
      },
    });
  },
} satisfies Partial<Handlers>;

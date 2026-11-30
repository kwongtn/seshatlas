// Test fixtures of the cycles family (MM.D): a real core payload of the Mesoamerican chart (the built-in pack, computed here, not a
// published value; the Long Count 13.0.0.0.0 of 2012-12-21 is the SMITHSONIAN NMAI fixture of SPEC 12.9) as the server sends it. The Feng
// Shui payloads are the static fixtures of `test-fixtures.ts`.
import { join } from 'node:path';
import {
  type HebrewPayload,
  hebrewProvider,
  type MesoamericanPayload,
  mesoamericanProvider,
  type ProviderOptions,
  parsePack,
  type VedicPayload,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { ASOF, ok, vedicPayloadFixture } from './test-fixtures.js';

const PACK = join(
  import.meta.dirname,
  '../../../../../packages/packs/methods/mesoamerican-default',
);

let loaded: { chartData: ProviderOptions['chart_data']; chartPack: string } | undefined;
async function pack() {
  if (loaded) return loaded;
  const parsed = parsePack(await readPackDir(PACK));
  if (!parsed.ok) throw new Error('the built-in Mesoamerican pack did not load');
  const m = parsed.packs.find((p) => p.kind === 'method');
  if (m?.kind !== 'method') throw new Error('no method pack');
  loaded = { chartData: m.data, chartPack: `${m.manifest.id}@${m.manifest.version}` };
  return loaded;
}

/** The stored payload (JSON) of a birth on `day`, as the server sends it. */
export async function mesoamericanPayloadOf(
  day: string,
  opts: ProviderOptions = {},
): Promise<MesoamericanPayload> {
  const { chartData, chartPack } = await pack();
  const p = await mesoamericanProvider.compute(
    {
      occurred_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      birth: {
        datetime: `${day}T12:00:00+08:00`,
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'date_only',
        calendar: 'solar',
      },
    },
    { chart_data: chartData, chart_pack: chartPack, ...opts },
  );
  return JSON.parse(JSON.stringify(p));
}

/** The chart entry the server sends for that payload. */
export function mesoamericanEntryOf(payload: MesoamericanPayload) {
  return {
    ...ok('mesoamerican'),
    provider_version: '1',
    input_hash: 'hash',
    payload,
    rendered_text: Object.fromEntries(
      (['zh-CN', 'zh-TW', 'en'] as const).map((l) => [l, mesoamericanProvider.render(payload, l)]),
    ),
  };
}

// ---- Wave 2 (MM.D): the Hebrew year, and the Vedic payload that holds all 27 nakshatra names ----

const HEBREW_PACK = join(
  import.meta.dirname,
  '../../../../../packages/packs/methods/hebrew-default',
);
let hebrew: { chartData: ProviderOptions['chart_data']; chartPack: string } | undefined;
async function hebrewPack() {
  if (hebrew) return hebrew;
  const parsed = parsePack(await readPackDir(HEBREW_PACK));
  if (!parsed.ok) throw new Error('the built-in Hebrew pack did not load');
  const m = parsed.packs.find((p) => p.kind === 'method');
  if (m?.kind !== 'method') throw new Error('no method pack');
  hebrew = { chartData: m.data, chartPack: `${m.manifest.id}@${m.manifest.version}` };
  return hebrew;
}

/**
 * The stored payload (JSON) of a Hebrew chart of a birth at noon on `day` (Kuala Lumpur, no place unless `place`), as the server sends it:
 * computed here with the built-in pack, not a published value. 2026-11-18 is 8 Kislev 5787 (a leap year, no count), 2026-04-14 is 27 Nisan
 * 5786 (a common year, day 12 of the Omer count). With `opts.withhold_place` and the sunset rule the date and the count are the typed state.
 */
export async function hebrewPayloadOf(
  day: string,
  opts: ProviderOptions = {},
  place?: { lat: number; lon: number },
): Promise<HebrewPayload> {
  const { chartData, chartPack } = await hebrewPack();
  const p = await hebrewProvider.compute(
    {
      occurred_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      birth: {
        datetime: `${day}T12:00:00+08:00`,
        tz: 'Asia/Kuala_Lumpur',
        time_known: place ? 'exact' : 'date_only',
        calendar: 'solar',
        ...(place ? { location: place } : {}),
      },
    },
    { chart_data: chartData, chart_pack: chartPack, ...opts },
  );
  return JSON.parse(JSON.stringify(p));
}

/** The chart entry the server sends for that payload. */
export function hebrewEntryOf(payload: HebrewPayload) {
  return {
    ...ok('hebrew'),
    provider_version: '1',
    input_hash: 'hash',
    payload,
    rendered_text: Object.fromEntries(
      (['zh-CN', 'zh-TW', 'en'] as const).map((l) => [l, hebrewProvider.render(payload, l)]),
    ),
  };
}

/** The 27 nakshatras in the order of the circle from 0 degrees (the pack's `nakshatras.yaml`). */
export const NAKSHATRAS = [
  'ashvini',
  'bharani',
  'krittika',
  'rohini',
  'mrigashira',
  'ardra',
  'punarvasu',
  'pushya',
  'ashlesha',
  'magha',
  'purva-phalguni',
  'uttara-phalguni',
  'hasta',
  'chitra',
  'svati',
  'vishakha',
  'anuradha',
  'jyeshtha',
  'mula',
  'purva-ashadha',
  'uttara-ashadha',
  'shravana',
  'dhanishta',
  'shatabhisha',
  'purva-bhadrapada',
  'uttara-bhadrapada',
  'revati',
] as const;

/**
 * The Vedic probe payload as the provider writes it since round R-5a2: `labels.nakshatra` holds all 27 names in the order of the circle
 * (the fixture of `test-fixtures.ts` is the payload as stored before the round, with the eight names its grahas use, which is the
 * typed state of the ring).
 */
export function vedicRingPayload(): VedicPayload {
  const p = vedicPayloadFixture();
  const name = (k: string) =>
    k
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  return {
    ...p,
    labels: {
      ...p.labels,
      nakshatra: Object.fromEntries(NAKSHATRAS.map((k) => [k, name(k)])),
    },
  };
}

// The "sky at birth" ring of the 八字 picture (ADR-0063, ADR-0067): the lookups and the geometry, pure, no DOM. It moved here
// from apps/web/src/lib/charts/bazi-sky.ts, which now re-exports it, so the screen, the export and the tests share one set of numbers.
// The ring follows the Chinese south-up layout: 午 (夏至, ecliptic longitude 90°) at the top, 子 (冬至, 270°) at the
// bottom, 卯 (春分, 0°) at the left, 酉 (秋分, 180°) at the right, longitude growing clockwise. The twelve month
// branches are 30° sectors of the Sun's TROPICAL longitude that open at the 节 (寅 at 立春, 315°); the 24 节气 sit
// every 15° from 立春. Nothing here interprets anything: it places numbers the calculation already made.
import type { WesternPayload } from '../providers/western.js';
import { norm360 } from './geometry.js';

/** The month branches from 寅; branch `k` covers `315 + 30k` to `345 + 30k` degrees (子 is 255–285, 丑 285–315). */
export const MONTH_BRANCHES = [
  '寅',
  '卯',
  '辰',
  '巳',
  '午',
  '未',
  '申',
  '酉',
  '戌',
  '亥',
  '子',
  '丑',
] as const;

/** The 24 节气 (Simplified, as the calculation writes them) from 立春; term `k` is at `315 + 15k` degrees. Even `k` are the 节 that open a month. */
export const SOLAR_TERMS = [
  '立春',
  '雨水',
  '惊蛰',
  '春分',
  '清明',
  '谷雨',
  '立夏',
  '小满',
  '芒种',
  '夏至',
  '小暑',
  '大暑',
  '立秋',
  '处暑',
  '白露',
  '秋分',
  '寒露',
  '霜降',
  '立冬',
  '小雪',
  '大雪',
  '冬至',
  '小寒',
  '大寒',
] as const;

/** Radii of the ring, outside in: the 节气 ring, the branch ring, the body ticks and the start of the body labels. */
export const SKY_R = { out: 198, term: 166, branch: 124, tick: 119, label: 115, hub: 52 } as const;

/** The Sun, the Moon and the five planets whose Chinese names carry the elements 水金火木土, in the table's order. */
export const SKY_BODIES = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'] as const;

const round2 = (x: number) => Math.round(x * 100) / 100;

/** The longitude where 节气 `k` falls. */
export const termLongitude = (k: number): number => norm360(315 + 15 * k);

/** The longitude where month sector `k` opens. */
export const sectorStart = (k: number): number => norm360(315 + 30 * k);

/**
 * The maths angle (degrees, 0 = 3 o'clock, counter-clockwise: what `polar()` of geometry.ts takes) of a longitude in the
 * south-up layout: 90° up, 180° right, 270° down, 0° left, so the longitude runs clockwise on screen.
 */
export const skyAngle = (lon: number): number => norm360(180 - lon);

/** Where a longitude falls: its month sector and the 节气 at or before it (with the one after). `k` indexes the two tables above. */
export function locate(lon: number) {
  const u = norm360(lon - 315);
  const sector = Math.floor(u / 30) % 12;
  const term = Math.floor(u / 15) % 24;
  return {
    sector,
    branch: MONTH_BRANCHES[sector] as string,
    term,
    termName: SOLAR_TERMS[term] as string,
    nextTermName: SOLAR_TERMS[(term + 1) % 24] as string,
  };
}

/** A longitude on the tropical ecliptic: a sidereal one gets the ayanamsa added (null: it cannot be told). Rounded to 0.01 like the payload. */
export function tropical(
  lon: number,
  zodiac: 'tropical' | 'sidereal',
  ayanamsa: number | null,
): number | null {
  if (zodiac === 'tropical') return round2(norm360(lon));
  return ayanamsa === null ? null : round2(norm360(lon + ayanamsa));
}

export type SkyBody = { body: string; lon: number };
/** `reason`: why there is no sky. `western`: no western chart; `natal`: it holds no natal Sun; `ayanamsa`: sidereal numbers and no ayanamsa to bring them to the tropical ecliptic. */
export type Sky =
  | { ok: true; bodies: SkyBody[] }
  | { ok: false; reason: 'western' | 'natal' | 'ayanamsa' };

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** The seven bodies at birth, on the tropical ecliptic, from the western chart's payload (the payload is read as untrusted: a body without a finite longitude is left out). */
export function skyOf(western: WesternPayload | null | undefined): Sky {
  if (!western) return { ok: false, reason: 'western' };
  const natal = western.natal;
  if (natal?.status !== 'ok') return { ok: false, reason: 'natal' };
  const zodiac = western.options.zodiac === 'sidereal' ? 'sidereal' : 'tropical';
  const shift = western.options.ayanamsa_degrees?.natal;
  const ayanamsa = finite(shift) ? shift : null;
  if (zodiac === 'sidereal' && ayanamsa === null) return { ok: false, reason: 'ayanamsa' };
  const bodies: SkyBody[] = [];
  for (const id of SKY_BODIES) {
    const p = natal.bodies.find((b) => b.body === id);
    const lon = p && finite(p.longitude) ? tropical(p.longitude, zodiac, ayanamsa) : null;
    if (lon !== null) bodies.push({ body: id, lon });
  }
  return bodies.some((b) => b.body === 'sun')
    ? { ok: true, bodies }
    : { ok: false, reason: 'natal' };
}

export type SkyRow = SkyBody & ReturnType<typeof locate>;
/**
 * The rows of the table "positions in the sky at birth" (body, longitude, month branch, 节气): the one list the web table, the
 * picture and its description are all drawn from. Null when there is no sky (`skyOf` says why).
 */
export function baziSkyRows(western: WesternPayload | null | undefined): SkyRow[] | null {
  const sky = skyOf(western);
  return sky.ok ? sky.bodies.map((b) => ({ ...b, ...locate(b.lon) })) : null;
}

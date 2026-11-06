// The words the Western scene needs and core has no catalog for (ADR-0064, ADR-0066). The first six are required (the
// wheel of M7.0); the rest are optional and fall back to `WESTERN_STRINGS_EN`, so a caller that passes only the old
// set still builds. A template has `{name}` holes; the caller translates the whole sentence, so word order is theirs.
import type { HouseSystem } from '../providers/ephemeris.js';
import type { ZodiacSign } from '../providers/moon.js';

export type WesternStrings = {
  /** The picture's title; the redacted label, when there is one, follows it. */
  title: string;
  /** The first words of the description; the positions follow. */
  desc: string;
  asc: string;
  mc: string;
  /** The name of the retrograde mark (Rx). */
  retrograde: string;
  /** What the sign ring shows for each sign (a short name). */
  signs: Readonly<Record<ZodiacSign, string>>;
  /** The description when the layer model is used: `{houses}`, `{zodiac}`, `{bodies}`, `{aspects}`. */
  facts?: string;
  /** `{system}` is a name from `systems`. */
  housesWith?: string;
  housesNone?: string;
  systems?: Readonly<Record<HouseSystem, string>>;
  zodiac?: Readonly<Record<'tropical' | 'sidereal', string>>;
  /** The visible line when the birth place is not part of the picture (withheld, or never given). */
  noPlace?: string;
  /** The visible caption of the transit ring: `{date}`. */
  transitCaption?: string;
  /** Added to the description with the transit ring: `{date}`, `{count}`. */
  transitDesc?: string;
  gridTitle?: string;
  /** `{bodies}`, `{aspects}`. */
  gridDesc?: string;
  /** A grid cell's tooltip: `{a}`, `{aspect}`, `{b}`, `{orb}`. */
  aspectLine?: string;
};

export const WESTERN_STRINGS_EN: Required<WesternStrings> = {
  title: 'Natal chart wheel',
  desc: 'Natal chart wheel: the signs, the houses and the planets at their positions, with aspect lines.',
  asc: 'Asc',
  mc: 'MC',
  retrograde: 'Rx',
  signs: {
    aries: 'Ari',
    taurus: 'Tau',
    gemini: 'Gem',
    cancer: 'Can',
    leo: 'Leo',
    virgo: 'Vir',
    libra: 'Lib',
    scorpio: 'Sco',
    sagittarius: 'Sag',
    capricorn: 'Cap',
    aquarius: 'Aqu',
    pisces: 'Pis',
  },
  facts:
    'Western natal wheel, {houses}, {zodiac}, {bodies} bodies, {aspects} aspects; the tables below hold every number.',
  housesWith: '{system} houses',
  housesNone: 'no houses',
  systems: {
    placidus: 'Placidus',
    koch: 'Koch',
    'whole-sign': 'whole sign',
    equal: 'equal',
    porphyry: 'Porphyry',
    regiomontanus: 'Regiomontanus',
    campanus: 'Campanus',
    topocentric: 'topocentric',
  },
  zodiac: { tropical: 'tropical', sidereal: 'sidereal' },
  noPlace: 'The birth place is not part of this picture.',
  transitCaption: 'Transit {date}',
  transitDesc:
    'The outer ring shows the transiting bodies as of {date}, with {count} aspects to the natal chart.',
  gridTitle: 'Aspect grid',
  gridDesc:
    'Aspect grid: {bodies} bodies, {aspects} aspects; the aspects table holds every number.',
  aspectLine: '{a} {aspect} {b}, orb {orb}°',
};

/** The caller's strings over the English ones: a missing (or undefined) optional string takes the English text. */
export function resolveStrings(s: WesternStrings): Required<WesternStrings> {
  const out: Record<string, unknown> = { ...WESTERN_STRINGS_EN };
  for (const [k, v] of Object.entries(s)) if (v !== undefined) out[k] = v;
  return out as Required<WesternStrings>;
}

/** `{name}` holes filled from `vars`; an unknown hole stays as written. */
export const fill = (tpl: string, vars: Readonly<Record<string, string | number>>): string =>
  tpl.replace(/\{(\w+)\}/g, (hole, k: string) => (k in vars ? String(vars[k]) : hole));

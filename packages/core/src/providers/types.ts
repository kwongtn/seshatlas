// Context provider contract (SPEC §12.1). Providers are deterministic calculations attached to a
// reading at save time; they never interpret. Time is always an input, never the clock.
import type { TIMING_BODIES, TIMING_TECHNIQUES } from '../api/views/context.js';
import type { JsonObject, Location } from '../domain/common.js';
import type { EntityBirth, EntityType } from '../domain/entity.js';
import { toTraditional } from '../i18n/hant.js';
import type { Ayanamsa, HouseSystem } from './ephemeris.js';

export type ProviderRequirement =
  | 'datetime'
  | 'location'
  | 'birth'
  | 'gender'
  | 'property'
  | 'spelling';

/** What a reading gives a provider: the instant as the human wrote it, and the reading's own zone. */
export interface ProviderInput {
  /** RFC 3339 with offset. */
  occurred_at: string;
  /** IANA zone of the reading (never the browser's). */
  tz: string;
  location?: Location | null | undefined;
  /** Chart providers (`ziwei`, `bazi`, `western-astrology` natal): the entity's stored birth data. */
  birth?: EntityBirth | null | undefined;
  /** Chart providers: the entity's gender. */
  gender?: 'female' | 'male' | 'other' | null | undefined;
  /** feng-shui: the entity's type (`property` or another), which says which input is missing when no block can be computed (MM.7). */
  entity_type?: EntityType | undefined;
  /** feng-shui: the entity's `property` facts (MM.7.1); numbers only, never a name. */
  property?:
    | { facing_degrees?: number | undefined; period?: number | undefined }
    | null
    | undefined;
  /** numerology, gematria (MM.3c): the spelling the person typed on the entity (`spellings`), never the entity's `name`. */
  spelling?: { latin?: string | undefined; hebrew?: string | undefined } | null | undefined;
}

export type ChartLanguage = 'zh-CN' | 'zh-TW' | 'en';
export type AspectName = 'conjunction' | 'opposition' | 'trine' | 'square' | 'sextile';

/** Settings that change provider output. Each provider reads only its own keys. */
export interface ProviderOptions {
  /** lunar: 23:00–23:59 takes the next day's day 干支 (SPEC §12.2). Default false. */
  late_zi_next_day?: boolean | undefined;
  /** Chart providers: the instant the periods and transits are read at, instead of `occurred_at`. */
  as_of?: string | undefined;
  /** `gender: other` has no 阴阳 direction for 大限/大运; read it as this (default: not computable). */
  gender_other_as?: 'female' | 'male' | undefined;
  /** ziwei (SPEC §12.5; defaults and meaning in ADR-0046). */
  fix_leap?: boolean | undefined;
  algorithm?: 'default' | 'zhongzhou' | undefined;
  true_solar_time?: boolean | undefined;
  /** ziwei: language of the star and palace names in the payload. */
  language?: ChartLanguage | undefined;
  year_divide?: 'normal' | 'exact' | undefined;
  horoscope_divide?: 'normal' | 'exact' | undefined;
  age_divide?: 'normal' | 'birthday' | undefined;
  /** western-astrology: orb in degrees per aspect id, merged over the orb preset (0-30). Ignored by a moiety preset. */
  orbs?: Partial<Record<string, number>> | undefined;
  /** western-astrology (ADR-0051). Defaults: placidus, tropical, lahiri (sidereal only), true node, no Lilith, no extra bodies. */
  house_system?: HouseSystem | undefined;
  zodiac?: 'tropical' | 'sidereal' | undefined;
  ayanamsa?: Ayanamsa | undefined;
  /** western-astrology, human-design, vedic and kp (SPEC §12.12, §12.13, §12.17): the true node (default) or the mean node. */
  node?: 'true' | 'mean' | undefined;
  lilith?: 'none' | 'mean' | 'true' | undefined;
  /** Body ids from the pack's bodies.yaml that are hidden by default (chiron, ceres, pallas, juno, vesta). */
  extra_bodies?: readonly string[] | undefined;
  /** Orb preset id from the pack's orbs.yaml (default: the preset marked default). */
  orb_preset?: string | undefined;
  /** Also look for the aspects marked minor (quincunx, semi-sextile, ...). Default false. */
  minor_aspects?: boolean | undefined;
  /** Leave out the houses, angles and house numbers: they give the birth place away (M6.1 review N1). Egress only; recorded in the cache key. */
  withhold_place?: boolean | undefined;
  /** western-astrology extra natal blocks (SPEC §12.4, MM.4b): each is off unless the person sets it, and a key not set is not passed. `lot_set` and `sect_rule` are ids of the pack's `lots.yaml` and count only while `lots` is on. */
  lots?: boolean | undefined;
  lot_set?: string | undefined;
  sect_rule?: string | undefined;
  patterns?: boolean | undefined;
  parallels?: boolean | undefined;
  /** The fixed-star block (MM.4b): off unless true. `star_set` is the id of a set of the pack's `fixed-stars.yaml` (`royal`, the default, or `behenian`) and counts only while `fixed_stars` is on. */
  fixed_stars?: boolean | undefined;
  star_set?: string | undefined;
  /** The data files of the active method pack (`LoadedMethod.data`: aspects, orbs, bodies); missing = the built-in data. */
  chart_data?: Readonly<Record<string, unknown>> | undefined;
  /** ziwei, bazi, mesoamerican, hebrew, human-design, vedic, kp (ADR-0052): `id@version` of the method pack whose files are in `chart_data`; recorded in the payload and the cache key. */
  chart_pack?: string | undefined;
  /** ziwei, bazi, mesoamerican, hebrew, human-design, vedic, kp: a school id of the chart-data pack (default: the pack's `default`). A value passed in these options beats the school's. */
  school?: string | undefined;
  /** bazi: 起运 by 3 days = 1 year (to the 时辰, default) or to the minute. */
  yun_method?: 'three_days' | 'minute' | undefined;
  /** bazi: 年柱/月柱 change at the exact 节 moment (default) or from the 0:00 of the 节 day. */
  jie_boundary?: 'exact' | 'day' | undefined;
  /** bazi: shift the clock of the 日柱 and 时柱 to 真太阳时 (needs the birth longitude). Not `true_solar_time`, which the server also sends to 八字 as part of the 紫微 settings. */
  bazi_true_solar_time?: boolean | undefined;
  /** bazi: also list 纳音 and 十二长生 (raw facts from the library or the pack's tables). */
  show_nayin?: boolean | undefined;
  show_twelve_stages?: boolean | undefined;
  /** mesoamerican (SPEC §12.9): the `jdn` of a correlation row of the pack (a value that is no row is `OPTION_INVALID`); default: the school's. */
  correlation?: number | undefined;
  /** mesoamerican: a row id of the pack's `aztec_alignments`; default: the school's. */
  aztec_alignment?: string | undefined;
  /** mesoamerican: show the K'iche' name of a day sign beside the Maya name. Default false. */
  show_kiche?: boolean | undefined;
  /** hebrew (SPEC §12.10): the Hebrew day turns at civil `midnight` (default) or at `sunset` at the birth place. `withhold_place` (above) also applies: with `sunset` the date and the omer are then left out. */
  day_begins?: 'midnight' | 'sunset' | 'sunrise' | undefined;
  /** vedic (SPEC §12.13): `day_begins` is `sunrise` (default) or `midnight` and decides the weekday only; `dasha_system` is the id of a dasha table of the pack (default: the school's), `dasha_levels` 1 to 5 (default 3) and `year_length` the id of a year-length row of the pack (default: the row marked default). `ayanamsa`, `node` and `house_system` (`whole-sign` or `equal`) are those above. */
  dasha_system?: string | undefined;
  dasha_levels?: number | undefined;
  year_length?: string | undefined;
  /** vedic blocks (SPEC §12.13, MM.5b and MM.5d): each is off unless true, and a key the person has not set is not passed. `varga_set` and `varga_rules` are ids of the pack's `vargas.yaml`, `ashtakavarga_table` of its `ashtakavarga.yaml` and `rule_set` of its `rules.yaml`; each counts only while its block is on. */
  vargas?: boolean | undefined;
  varga_set?: string | undefined;
  varga_rules?: string | undefined;
  ashtakavarga?: boolean | undefined;
  ashtakavarga_table?: string | undefined;
  rule_held?: boolean | undefined;
  rule_set?: string | undefined;
  /** kp (SPEC §12.17): the sub-sub lord (the fourth lord) of each point; `true` (default) or `false`, which leaves it null. `node` (above) and `school` are those above; the ayanamsa and the house system are fixed. */
  sub_sub?: boolean | undefined;
  /** hebrew: `none` (default) or the pack's convention `quinaries`: one of the 72 names for the Sun's longitude at the birth instant. */
  angel_dating?: 'none' | 'quinaries' | undefined;
  /** feng-shui (SPEC §12.14): the Kua year turns at the instant of `lichun` (default) or at the `lunar_new_year`; the school's convention gives way to a value set here. `target` (below) is the year or date of the annual stars. */
  year_boundary?: 'lichun' | 'lunar_new_year' | undefined;
  /** numerology (SPEC §12.15): the id of a set of master numbers of the pack (`three`, `two`, `none`), Y a `consonant` (default) or a `vowel`, and the life path from the `reduce-parts` (default) or from all the digits (`sum-digits`); a value set here beats the school's. */
  master_numbers?: string | undefined;
  y_rule?: 'consonant' | 'vowel' | undefined;
  life_path_method?: 'reduce-parts' | 'sum-digits' | undefined;
  /** western-timing (SPEC §12.11, an on-demand view) and feng-shui (the annual stars): the technique, the target the person typed (a year `YYYY` or a date `YYYY-MM-DD`; no default), the body of a planetary return and the number of a listed crossing (`pass`, 1-based). */
  technique?: (typeof TIMING_TECHNIQUES)[number] | undefined;
  target?: string | undefined;
  body?: (typeof TIMING_BODIES)[number] | undefined;
  pass?: number | undefined;
  /** western-timing: a place other than the birth place, decimal degrees. */
  place?: { lat: number; lon: number } | undefined;
  /** western-timing: the solar arc (`true`, default, or `naibod`), the id of a year-length row of the pack (default `tropical`) and the id of a rulership set of the pack (default `traditional`). */
  solar_arc?: 'true' | 'naibod' | undefined;
  progression_year_length?: string | undefined;
  profection_rulers?: string | undefined;
}

// Method syntax (not property functions) keeps `render`/`compute` bivariant, so providers with
// specific payloads fit one registry type.
export interface ContextProvider<Payload extends JsonObject = JsonObject> {
  id: string;
  /** Bumped whenever output changes; stored on every snapshot. */
  version: string;
  appliesTo: readonly ('reading' | 'entity')[];
  requires: readonly ProviderRequirement[];
  compute(input: ProviderInput, opts: ProviderOptions): Promise<Payload>;
  /** Deterministic Markdown ending with the `providerFooter` line. */
  render(payload: Payload, locale: string): string;
  /** Includes id and version, so a version bump never reuses an old cache entry. */
  cacheKey(input: ProviderInput, opts: ProviderOptions): string;
}

/** SPEC §12.1: the last line of every rendered block. */
export function providerFooter(p: { id: string; version: string }): string {
  return `Computed by ${p.id} v${p.version}. This is a calculation, not an interpretation.`;
}

/** Chinese for any `zh*` locale, English otherwise. */
export const isChinese = (locale: string) => /^zh\b/i.test(locale);

/** The Chinese text as written (Simplified), or in Traditional characters for zh-TW, zh-HK, zh-MO and zh-Hant (ADR-0044). */
export const forLocale = (locale: string, zh: string) =>
  /^zh-(tw|hk|mo|hant)(-|$)/i.test(locale) ? toTraditional(zh) : zh;

/** Traditional Chinese for `zh-TW`, `zh-HK`, `zh-Hant`; other `zh*` locales are simplified. */
export const isTraditional = (locale: string) => /^zh[-_](TW|HK|MO|Hant)\b/i.test(locale);

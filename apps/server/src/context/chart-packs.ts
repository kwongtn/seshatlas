// Which chart-data method pack serves ziwei, bazi and western-astrology (ADR-0045 selection, ADR-0054). The person's
// choice is `method_packs.active[adapter]` (human only: the settings route checks the id, MCP has no write path, an
// imported pack never changes it). A choice that is gone falls back to the built-in with a typed reason, never
// silently. Pure reads of the registry; the providers parse the files themselves (cached by object identity).
import { isDeepStrictEqual } from 'node:util';
import {
  activeMethodPack,
  BUILTIN_GLYPH_SET_ID,
  type ChartPackStatus,
  type ChartSettingGroup,
  type ChartSettingsInput,
  DEFAULT_WESTERN_DATA,
  enabledChartIds,
  GLYPH_SET_NONE,
  getEphemerisBackend,
  type LoadedMethod,
  type WesternData,
} from '@seshatlas/core';
import type { AppContext } from '../context.js';
import { glyphSetValid } from '../glyphs/sets.js';
import {
  CHART_ADAPTERS,
  type ChartAdapter,
  chartPackData,
  vedicBlockTable,
  westernLotTable,
  westernStarTable,
  westernTimingTable,
} from '../packs/chart-choices.js';
import { type Installed, refOf } from '../packs/registry.js';
import { methodChoices } from '../readings/method-context.js';
import type { ChartId } from './charts.js';

type Active = Readonly<Record<string, string>> | undefined;

export interface ChartPack {
  adapter: ChartAdapter;
  /** The pack in use; null = none installed, the providers use the data built into the code (same numbers). */
  row: Installed<LoadedMethod> | null;
  /** `id@version` of `row`. */
  ref: string | null;
  /** The pack's files, the same object every call (the providers cache their parse by identity). */
  data: LoadedMethod['data'] | null;
  /** What the person chose (a pack id), if anything. */
  wanted: string | null;
  fallback: ChartPackStatus['fallback'];
}

export function chartPack(app: AppContext, active: Active, adapter: ChartAdapter): ChartPack {
  const choices = methodChoices(app);
  const wanted = active?.[adapter] ?? null;
  const hit = activeMethodPack(choices, adapter, active);
  const fallback: ChartPack['fallback'] =
    wanted && hit?.id !== wanted
      ? {
          reason: choices.some((c) => c.adapter === adapter && c.id === wanted)
            ? 'disabled'
            : 'not_installed',
          wanted,
        }
      : null;
  const row = hit?.row ?? null;
  return {
    adapter,
    row,
    ref: row ? refOf(row) : null,
    data: row?.loaded.data ?? null,
    wanted,
    fallback,
  };
}

/** `chart_data` and `chart_pack` for a provider's options (nothing = the built-in data). */
export const packOptions = (p: ChartPack) =>
  p.row && p.data ? { chart_data: p.data, chart_pack: p.ref ?? undefined } : {};

/** The western data in use: the pack's, or the code's built-in data when no pack is installed; null = unparseable. */
const westernIn = (p: ChartPack): WesternData | null => {
  if (!p.row) return DEFAULT_WESTERN_DATA;
  const d = chartPackData('western-astrology', p.row.loaded);
  return d.adapter === 'western-astrology' ? d.data : null;
};

const choiceStatus = (p: ChartPack, wanted: string | null): ChartPackStatus['choice'] => {
  const d = p.row ? chartPackData(p.adapter, p.row.loaded) : null;
  const western = p.adapter === 'western-astrology';
  let ids: string[] = [];
  let dflt: string | null = null;
  if (western) {
    const w = westernIn(p);
    ids = w?.presets.map((x) => x.id) ?? [];
    dflt = (w?.presets.find((x) => x.default) ?? w?.presets[0])?.id ?? null;
  } else if (d && d.adapter !== 'western-astrology') {
    ids = d.data?.schools.map((x) => x.id) ?? [];
    dflt = d.data?.default_school ?? null;
  }
  const known = wanted !== null && ids.includes(wanted);
  return {
    kind: western ? 'preset' : 'school',
    wanted,
    in_use: wanted === null ? dflt : known ? wanted : null,
    status: wanted === null || known ? 'ok' : 'unknown',
  };
};

/**
 * The pack and the school or preset in use for each chart adapter that is on (`GET /api/settings/charts`, `GET .../charts`).
 * A system whose switch is off has no row: its options are not shown while it is off, and nothing of it is sent.
 */
export function chartPackStatuses(
  app: AppContext,
  charts: ChartSettingsInput | undefined,
  active: Active,
): ChartPackStatus[] {
  const wantedChoice: Record<ChartId, string | null> = {
    ziwei: charts?.ziwei?.school ?? null,
    bazi: charts?.bazi?.school ?? null,
    'western-astrology': charts?.western?.orb_preset ?? null,
    mesoamerican: charts?.mesoamerican?.school ?? null,
    hebrew: charts?.hebrew?.school ?? null,
    'human-design': charts?.human_design?.school ?? null,
    vedic: charts?.vedic?.school ?? null,
    'feng-shui': charts?.feng_shui?.school ?? null,
    numerology: charts?.numerology?.school ?? null,
    gematria: charts?.gematria?.school ?? null,
    kp: charts?.kp?.school ?? null,
  };
  return enabledChartIds(charts).map((adapter) => {
    const p = chartPack(app, active, adapter);
    return {
      adapter,
      wanted: p.wanted,
      in_use: p.ref,
      fallback: p.fallback,
      choice: choiceStatus(p, wantedChoice[adapter]),
    };
  });
}

export interface ChoiceProblem {
  code: string;
  detail: string;
  pointer: string;
}

const NAME: Record<ChartId, string> = {
  ziwei: '紫微斗数 (ziwei)',
  bazi: '八字 (bazi)',
  'western-astrology': 'western',
  mesoamerican: 'Mesoamerican calendars (mesoamerican)',
  hebrew: 'Hebrew date (hebrew)',
  'human-design': 'Human Design (human-design)',
  vedic: 'Vedic (vedic)',
  'feng-shui': 'Feng Shui (feng-shui)',
  numerology: 'Numerology (numerology)',
  gematria: 'Gematria (gematria)',
  kp: 'KP (kp)',
};

/** Which chart ids have a `school` (western has orb presets instead). A new id is a type error until it says so. */
const TAKES_SCHOOL: Record<ChartId, boolean> = {
  ziwei: true,
  bazi: true,
  'western-astrology': false,
  mesoamerican: true,
  hebrew: true,
  'human-design': true,
  vedic: true,
  'feng-shui': true,
  numerology: true,
  gematria: true,
  kp: true,
};
const SCHOOL_ADAPTERS = CHART_ADAPTERS.filter(
  (
    a,
  ): a is
    | 'ziwei'
    | 'bazi'
    | 'mesoamerican'
    | 'hebrew'
    | 'human-design'
    | 'vedic'
    | 'feng-shui'
    | 'numerology'
    | 'gematria'
    | 'kp' => TAKES_SCHOOL[a],
);
/** The `charts.<group>` of each adapter that takes a school: the id `human-design` is the group `human_design` (the prompt prefix too). */
const GROUP = {
  ziwei: 'ziwei',
  bazi: 'bazi',
  mesoamerican: 'mesoamerican',
  hebrew: 'hebrew',
  'human-design': 'human_design',
  vedic: 'vedic',
  'feng-shui': 'feng_shui',
  numerology: 'numerology',
  gematria: 'gematria',
  kp: 'kp',
} as const satisfies Record<(typeof SCHOOL_ADAPTERS)[number], ChartSettingGroup>;

/**
 * What the active pack of each adapter does not declare. Only the keys in `given` are checked, so a stale value that
 * the person did not touch never blocks an unrelated save. Messages are fixed sentences: nothing the client sent is
 * echoed. `base` is the JSON pointer of the charts group in the request body.
 */
export function chartChoiceProblems(
  app: AppContext,
  given: ChartSettingsInput,
  active: Active,
  base: string,
): ChoiceProblem[] {
  const out: ChoiceProblem[] = [];
  const add = (code: string, pointer: string, detail: string) =>
    out.push({ code, pointer: `${base}${pointer}`, detail });
  for (const adapter of SCHOOL_ADAPTERS) {
    const school = given[GROUP[adapter]]?.school;
    if (!school) continue;
    const p = chartPack(app, active, adapter);
    const d = p.row ? chartPackData(adapter, p.row.loaded) : null;
    if (!d || d.adapter === 'western-astrology' || !d.data?.schools.some((s) => s.id === school))
      add(
        'CHART_SCHOOL_UNKNOWN',
        `/${GROUP[adapter]}/school`,
        `The ${NAME[adapter]} pack in use has no school with that id.`,
      );
  }
  const m = given.mesoamerican;
  if (m) {
    // The correlation is the day number of a row of the pack; an alignment is a row id. A null clears a key: nothing to check.
    const row = chartPack(app, active, 'mesoamerican').row;
    const d = row ? chartPackData('mesoamerican', row.loaded) : null;
    const data = d?.adapter === 'mesoamerican' ? d.data : null;
    if (
      m.correlation != null &&
      !Object.values(data?.correlations ?? {}).some((r) => r.jdn === m.correlation)
    )
      add(
        'OPTION_INVALID',
        '/mesoamerican/correlation',
        'The Mesoamerican pack in use has no correlation row with that day number.',
      );
    if (
      m.aztec_alignment != null &&
      !(data && Object.hasOwn(data.aztec_alignments, m.aztec_alignment))
    )
      add(
        'OPTION_INVALID',
        '/mesoamerican/aztec_alignment',
        'The Mesoamerican pack in use has no Aztec alignment with that id.',
      );
    // The glyph set of the day signs: `none` and the built-in id always stand; any other id must be a set in the data directory
    // that passes every check now.
    const g = m.glyph_set;
    if (
      g &&
      g !== GLYPH_SET_NONE &&
      g !== BUILTIN_GLYPH_SET_ID &&
      !glyphSetValid(app.paths.glyphSets, g)
    )
      add('GLYPH_SET_UNKNOWN', '/mesoamerican/glyph_set', 'No glyph set with that id.');
  }
  const v = given.vedic;
  if (v && (v.dasha_system != null || v.year_length != null)) {
    // The dasha table and the year-length row are ids of the pack in use. A null clears a key: nothing to check. The sentences are fixed.
    const row = chartPack(app, active, 'vedic').row;
    const d = row ? chartPackData('vedic', row.loaded) : null;
    const data = d?.adapter === 'vedic' ? d.data : null;
    if (v.dasha_system != null && !(data && Object.hasOwn(data.dasha, v.dasha_system)))
      add(
        'OPTION_INVALID',
        '/vedic/dasha_system',
        'The Vedic pack in use has no dasha table with that id.',
      );
    if (v.year_length != null && !data?.year_lengths.some((x) => x.id === v.year_length))
      add(
        'OPTION_INVALID',
        '/vedic/year_length',
        'The Vedic pack in use has no year length with that id.',
      );
  }
  // The block ids are rows of the optional files of the Vedic pack in use (`vargas.yaml`, `ashtakavarga.yaml`, `rules.yaml`, MM.5b and MM.5d);
  // a null clears a key: nothing to check. The sentences are fixed and echo nothing the client sent. The two 5b ids earn the ADR-0121 codes,
  // the two 5d ids `OPTION_INVALID` (SPEC §12.13).
  if (v && (v.varga_set || v.varga_rules || v.ashtakavarga_table || v.rule_set)) {
    const b = vedicBlockTable(chartPack(app, active, 'vedic').row?.loaded ?? null);
    if (v.varga_set && !b.vargas?.sets.some((x) => x.id === v.varga_set))
      add(
        'CHART_VARGA_SET_UNKNOWN',
        '/vedic/varga_set',
        'The Vedic pack in use has no divisional-chart set with that id.',
      );
    if (v.varga_rules && !b.vargas?.tables.some((x) => x.id === v.varga_rules))
      add(
        'CHART_VARGA_RULES_UNKNOWN',
        '/vedic/varga_rules',
        'The Vedic pack in use has no divisional-chart rule table with that id.',
      );
    if (v.ashtakavarga_table && !b.ashtakavarga?.tables.some((x) => x.id === v.ashtakavarga_table))
      add(
        'OPTION_INVALID',
        '/vedic/ashtakavarga_table',
        'The Vedic pack in use has no Ashtakavarga table with that id.',
      );
    if (v.rule_set && !b.rules?.sets.some((x) => x.id === v.rule_set))
      add(
        'OPTION_INVALID',
        '/vedic/rule_set',
        'The Vedic pack in use has no rule set with that id.',
      );
  }
  const w = given.western;
  if (w) {
    const known = westernIn(chartPack(app, active, 'western-astrology'));
    if (w.orb_preset && !known?.presets.some((x) => x.id === w.orb_preset))
      add(
        'CHART_PRESET_UNKNOWN',
        '/western/orb_preset',
        'The western pack in use has no orb preset with that id.',
      );
    if (
      w.extra_bodies?.length &&
      !w.extra_bodies.every((id) => known?.bodies.some((b) => b.id === id && b.group !== 'angle'))
    )
      add(
        'CHART_BODY_UNKNOWN',
        '/western/extra_bodies',
        'The western pack in use lists no such body.',
      );
    // The lot set and the sect rule are rows of the pack's `lots.yaml`; a null clears a key: nothing to check.
    const lots =
      w.lot_set || w.sect_rule
        ? westernLotTable(chartPack(app, active, 'western-astrology').row?.loaded ?? null)
        : null;
    if (w.lot_set && !lots?.lot_sets.some((x) => x.id === w.lot_set))
      add(
        'CHART_LOT_SET_UNKNOWN',
        '/western/lot_set',
        'The western pack in use has no lot set with that id.',
      );
    if (w.sect_rule && !lots?.sect.rules.some((x) => x.id === w.sect_rule))
      add(
        'CHART_SECT_UNKNOWN',
        '/western/sect_rule',
        'The western pack in use has no sect rule with that id.',
      );
    // The star set is a row of the pack's `fixed-stars.yaml`; a null clears the key: nothing to check.
    if (
      w.star_set &&
      !westernStarTable(
        chartPack(app, active, 'western-astrology').row?.loaded ?? null,
      )?.star_sets.some((x) => x.id === w.star_set)
    )
      add(
        'CHART_STAR_SET_UNKNOWN',
        '/western/star_set',
        'The western pack in use has no star set with that id.',
      );
    const orbIds = Object.entries(w.orbs ?? {})
      .filter(([, v]) => v !== null)
      .map(([k]) => k);
    if (orbIds.length && !orbIds.every((id) => known?.aspects.some((a) => a.id === id)))
      add('CHART_ASPECT_UNKNOWN', '/western/orbs', 'The western pack in use lists no such aspect.');
    // A sidereal zodiac needs Swiss Ephemeris: refuse it here instead of leaving every chart unable to compute.
    if (w.zodiac === 'sidereal' && getEphemerisBackend().id !== 'swisseph')
      add(
        'EPHEMERIS_UNAVAILABLE',
        '/western/zodiac',
        'The sidereal zodiac needs the Swiss Ephemeris, which is not loaded on this server.',
      );
  }
  // The timing options are rows of the western pack in use (`year-lengths.yaml`, `rulerships.yaml`; the built-in rows with no pack).
  const t = given.western_timing;
  if (t?.progression_year_length || t?.profection_rulers) {
    const table = westernTimingTable(
      chartPack(app, active, 'western-astrology').row?.loaded ?? null,
    );
    if (
      t.progression_year_length &&
      !table?.year_lengths.some((x) => x.id === t.progression_year_length)
    )
      add(
        'CHART_YEAR_LENGTH_UNKNOWN',
        '/western_timing/progression_year_length',
        'The western pack in use has no year length with that id.',
      );
    if (t.profection_rulers && !table?.rulerships.some((x) => x.id === t.profection_rulers))
      add(
        'CHART_RULERSHIP_UNKNOWN',
        '/western_timing/profection_rulers',
        'The western pack in use has no rulership set with that id.',
      );
  }
  return out;
}

/**
 * The part of `after` that a save changes and that a pack must vouch for: a school, preset, extra bodies, orb overrides,
 * lot set, sect rule, star set, year length, rulership set or the sidereal zodiac whose value differs from `before`, or any of them when the pack of that adapter changed.
 * A glyph set counts only when it differs (no pack vouches for it, the data directory does).
 */
export function changedChoices(
  before: ChartSettingsInput | undefined,
  after: ChartSettingsInput | undefined,
  wasActive: Active,
  nowActive: Active,
): ChartSettingsInput {
  const moved = (a: ChartAdapter) => wasActive?.[a] !== nowActive?.[a];
  const differs = (x: unknown, y: unknown) => !isDeepStrictEqual(x ?? null, y ?? null);
  const out: ChartSettingsInput = {};
  for (const a of SCHOOL_ADAPTERS) {
    const key = GROUP[a];
    const school = after?.[key]?.school;
    if (school && (moved(a) || differs(before?.[key]?.school, school))) out[key] = { school };
  }
  const m = after?.mesoamerican;
  if (m)
    for (const k of ['correlation', 'aztec_alignment'] as const)
      if (m[k] != null && (moved('mesoamerican') || differs(before?.mesoamerican?.[k], m[k])))
        out.mesoamerican = { ...out.mesoamerican, [k]: m[k] };
  const ve = after?.vedic;
  if (ve)
    for (const k of [
      'dasha_system',
      'year_length',
      'varga_set',
      'varga_rules',
      'ashtakavarga_table',
      'rule_set',
    ] as const)
      if (ve[k] != null && (moved('vedic') || differs(before?.vedic?.[k], ve[k])))
        out.vedic = { ...out.vedic, [k]: ve[k] };
  // a glyph set that is gone from the folder must not block a save that does not touch it
  const g = m?.glyph_set;
  if (g && differs(before?.mesoamerican?.glyph_set, g))
    out.mesoamerican = { ...out.mesoamerican, glyph_set: g };
  const w = after?.western;
  if (w) {
    const pack = moved('western-astrology');
    const pick = <K extends keyof NonNullable<typeof w>>(k: K, always = pack) =>
      always || differs(before?.western?.[k], w[k]) ? { [k]: w[k] } : {};
    out.western = {
      ...pick('orb_preset'),
      ...pick('extra_bodies'),
      ...pick('orbs'),
      ...pick('lot_set'),
      ...pick('sect_rule'),
      ...pick('star_set'),
      ...pick('zodiac', false),
    };
  }
  // the timing rows are vouched for by the western pack too: a changed id, or any set id when that pack changed
  const tm = after?.western_timing;
  if (tm) {
    const pack = moved('western-astrology');
    for (const k of ['progression_year_length', 'profection_rulers'] as const)
      if (tm[k] != null && (pack || differs(before?.western_timing?.[k], tm[k])))
        out.western_timing = { ...out.western_timing, [k]: tm[k] };
  }
  return out;
}

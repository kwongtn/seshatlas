// Entity charts (M6, SPEC §12.4-12.6, ADR-0047): 紫微斗数, 八字 and the natal part of western astrology for an
// entity's birth data, read as of a date. These are calculations; a chart that cannot be computed from what the
// entity holds is a typed state (never a guess, never an error). Payloads hold the birth date and time: they are
// sensitive, never logged, and leave the system only where the redaction rules allow (SPEC §10.5).

import { isDeepStrictEqual } from 'node:util';
import type { TemplateObject } from '@seshatlas/core';
import {
  baziVariables,
  CHART_PROVIDER_IDS,
  ChartError,
  type ChartErrorCode,
  type ChartNote,
  type ChartReason,
  type ChartSettings,
  type ChartState,
  type ContextSnapshot,
  type ContextSnapshotDraft,
  chartApplicability,
  computeSnapshot,
  type EntityBirth,
  type EntityProperty,
  type EntityType,
  enabledChartIds,
  FENG_SHUI_VARIABLE_KEYS,
  fengShuiVariables,
  GEMATRIA_VARIABLE_KEYS,
  gematriaVariables,
  getProvider,
  type HousesState,
  HUMAN_DESIGN_VARIABLE_KEYS,
  hebrewVariables,
  humanDesignVariables,
  inputHash,
  KP_VARIABLE_KEYS,
  kpVariables,
  mesoamericanVariables,
  NUMEROLOGY_VARIABLE_KEYS,
  newId,
  numerologyVariables,
  type ProviderInput,
  type ProviderOptions,
  providerFooter,
  renderFengShuiBody,
  renderGematriaBody,
  renderHebrewBody,
  renderHumanDesignBody,
  renderKpBody,
  renderMesoamericanBody,
  renderNumerologyBody,
  renderVedicBody,
  resolveChartSettings,
  type Spellings,
  VEDIC_BLOCK_VARIABLES,
  VEDIC_VARIABLE_KEYS,
  vedicVariables,
  westernVariables,
  ziweiVariables,
  zonedTimestamp,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { entities } from '../db/schema.js';
import { settingsDoc } from '../settings/store.js';
import { serverNow } from '../time.js';
import { type ChartSource, chartOptionsFor } from './chart-options.js';
import { type ChartPack, chartPack } from './chart-packs.js';

export type { ChartSource } from './chart-options.js';

import { freshSnapshots, storedSnapshots, writeSnapshots } from './snapshots.js';

export type ChartId = (typeof CHART_PROVIDER_IDS)[number];
/** Every chart id there is. A reader of the charts asks `onIds` instead: a system whose switch is off is not read (SPEC §5.13). */
export const CHART_IDS: readonly ChartId[] = CHART_PROVIDER_IDS;
/** The chart ids that are on for this person: the built-in three and every system whose `charts.<group>.enabled` is true. */
export const onIds = (s: Pick<ChartSource, 'charts'>): ChartId[] => enabledChartIds(s.charts);

/** The renderings stored with a chart snapshot: the two UI locales and Traditional (ADR-0044). */
const LOCALES = ['zh-CN', 'zh-TW', 'en'] as const;

export const chartSource = async (app: AppContext, userId: string | null): Promise<ChartSource> =>
  await settingsDoc(app, userId);

export const chartSettings = async (
  app: AppContext,
  userId: string | null,
): Promise<ChartSettings> => resolveChartSettings((await settingsDoc(app, userId)).charts);

/**
 * What a chart reads of an entity. `type` and `property` are required keys (the entity row carries both): a subject built by hand
 * without them would make a property with nothing typed read `GENDER_REQUIRED` and drop the facing from the Feng Shui chart (MM.7).
 * `spellings` is required for the same reason (MM.3c): a subject without it would read as an entity with no spelling and drop its
 * numerology and gematria. It is the one place a chart reads a name from, and never the entity's `name` (SPEC 10.5).
 */
export interface ChartSubject {
  birth: EntityBirth | null;
  gender: 'female' | 'male' | 'other' | null;
  type: EntityType;
  property: EntityProperty | null;
  spellings: Spellings | null;
}

/** The instant a date is read at: noon in `tz`, so the 流时 and the transits do not depend on a guessed hour. */
export const noonOf = (date: string, tz: string) => zonedTimestamp(`${date}T12:00:00`, tz);

/** Today's date in the owner's zone. */
export const todayOf = async (app: AppContext, tz: string) =>
  (await serverNow(app, tz)).slice(0, 10);

/** Every error code has a reason: a code added to `ChartErrorCode` without a row here fails the type check. */
export const REASON: Record<ChartErrorCode, ChartReason> = {
  BIRTH_REQUIRED: 'birth_missing',
  BIRTH_TIME_UNKNOWN: 'birth_time_unknown',
  GENDER_REQUIRED: 'gender_missing',
  GENDER_UNSUPPORTED: 'gender_unsupported',
  LONGITUDE_REQUIRED: 'longitude_missing',
  DATE_OUT_OF_RANGE: 'date_out_of_range',
  ORB_INVALID: 'orb_invalid',
  SCHOOL_UNKNOWN: 'school_unknown',
  OPTION_INVALID: 'option_invalid',
  EPHEMERIS_UNAVAILABLE: 'ephemeris_unavailable',
  CHART_DATA_INVALID: 'chart_data_invalid',
  SUNSET_UNAVAILABLE: 'sunset_unavailable',
  TARGET_REQUIRED: 'target_required',
  RETURN_NOT_FOUND: 'return_not_found',
  FACING_REQUIRED: 'facing_missing',
  PERIOD_REQUIRED: 'period_missing',
  SPELLING_REQUIRED: 'spelling_missing',
  SPELLING_UNSUPPORTED: 'spelling_unsupported',
};

type WesternPayloadFacts = {
  natal?: {
    status?: string;
    houses?: {
      status: string;
      system?: string;
      used?: string;
      fallback?: 'polar_latitude' | null;
      reason?: string;
    };
    unavailable?: { id: string; reason: string }[];
  };
  ephemeris?: { degraded?: { reason: string } | null };
};

const HOUSE_REASONS = new Set([
  'ephemeris_not_loaded',
  'unsupported',
  'needs_data_files',
  'out_of_range',
]);

/** The typed houses state and notes of a computed western chart, read from its payload (nothing guessed). */
function westernFacts(
  payload: unknown,
  birth: EntityBirth | null,
): { houses: HousesState | null; notes: ChartNote[] } {
  const p = payload as WesternPayloadFacts;
  const notes: ChartNote[] = [];
  if (p.ephemeris?.degraded)
    notes.push({ code: 'ephemeris_degraded', reason: p.ephemeris.degraded.reason });
  const h = p.natal?.houses;
  let houses: HousesState | null = null;
  if (h?.status === 'ok') {
    houses = {
      status: 'ok',
      system: h.system ?? '',
      used: h.used ?? '',
      fallback: h.fallback ?? null,
    };
    if (h.fallback === 'polar_latitude')
      notes.push({
        code: 'polar_latitude_fallback',
        requested: h.system ?? '',
        used: h.used ?? '',
      });
  } else if (h) {
    const r = h.reason ?? 'error';
    houses = {
      status: 'unavailable',
      reason:
        r === 'location_required'
          ? birth?.location?.lat === undefined
            ? 'latitude_missing'
            : 'longitude_missing'
          : HOUSE_REASONS.has(r)
            ? (r as 'unsupported')
            : 'error',
    };
  }
  const byReason = new Map<string, string[]>();
  for (const u of p.natal?.unavailable ?? [])
    byReason.set(u.reason, [...(byReason.get(u.reason) ?? []), u.id]);
  for (const [reason, ids] of byReason) notes.push({ code: 'bodies_unavailable', ids, reason });
  return { houses, notes };
}

const okState = (
  id: ChartId,
  birth: EntityBirth | null,
  payload?: unknown,
  pack?: ChartPack,
): ChartState => {
  const w = id === 'western-astrology' && payload ? westernFacts(payload, birth) : null;
  const notes = [
    ...(w?.notes ?? []),
    ...(pack?.fallback
      ? [
          {
            code: 'pack_fallback' as const,
            reason: pack.fallback.reason,
            wanted: pack.fallback.wanted,
            in_use: pack.ref,
          },
        ]
      : []),
  ];
  return {
    provider_id: id,
    status: 'ok',
    code: null,
    reason: null,
    message: null,
    approximate_time: birth?.time_known === 'approximate',
    ...(w ? { houses: w.houses } : {}),
    ...(notes.length ? { notes } : {}),
  };
};

const refusedState = (id: ChartId, code: ChartErrorCode, message: string): ChartState => ({
  provider_id: id,
  status: 'not_computable',
  code,
  reason: REASON[code],
  message,
  approximate_time: false,
});

/** The first reason the chart cannot be computed, without computing (null: it can be tried). */
function applicable(id: ChartId, e: ChartSubject, opts: ProviderOptions): ChartState | null {
  const check = chartApplicability(id, inputOf(e), opts);
  return check.ok ? null : refusedState(id, check.code, check.message);
}

export interface ChartEntry {
  state: ChartState;
  /** Null when not computable. A computed one has an id (stored ones keep theirs). */
  snapshot: ContextSnapshot | null;
  /** Computed now, not found among the stored or cached ones. */
  fresh: boolean;
}

// Computed charts by cache key, so reading one date twice (GET, bundle, MCP) computes once. Bounded; the payloads
// are as sensitive as the stored ones and live only in this process.
const CACHE_MAX = 64;
const cache = new Map<string, ContextSnapshotDraft>();
// Bumped by every clear: a chart that was being computed when its entity was purged must not land in the cache.
let epoch = 0;
const remember = (key: string, draft: ContextSnapshotDraft) => {
  cache.delete(key);
  cache.set(key, draft);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
};
const recall = (key: string) => {
  const d = cache.get(key);
  if (d) remember(key, d);
  return d;
};

export interface ChartAt {
  /** RFC 3339: the instant the periods and transits are read at. */
  at: string;
  /** IANA zone of that instant. */
  tz: string;
}

export interface ChartRun {
  stored?: readonly ContextSnapshot[] | undefined;
  /** Recompute everything (the "recompute" button). */
  force?: boolean | undefined;
  /** Names language of the 紫微 chart (`auto`): the bundle's, else the interface's. */
  language?: string | undefined;
  /**
   * An export that must not carry the birth place: the western chart is computed without houses and angles (N1), and
   * the Hebrew date without the sunset date and the Omer day (only with `day_begins: sunset`; SPEC §12.10).
   */
  withholdPlace?: boolean | undefined;
}

/**
 * The charts that depend on the birth place and so take `withhold_place` (hebrew only acts on it for `sunset`, SPEC §12.10; vedic
 * withholds the Ascendant, the houses, the weekday under `sunrise` and the whole day division, SPEC §12.13). The bundle also drops the
 * stored snapshot of each of these where the place may not leave. KP withholds the twelve cusps (SPEC §12.17); the nine bodies' lords read no place.
 */
export const PLACE_GATED: readonly ChartId[] = ['western-astrology', 'hebrew', 'vedic', 'kp'];

/**
 * The entity facts a chart reads (the Feng Shui type and property, the typed spellings of numerology and gematria included), as a
 * provider input without an instant. The spelling is the entity's `spellings` and nothing else: no provider is ever given `name`.
 */
const inputOf = (e: ChartSubject) => ({
  birth: e.birth,
  gender: e.gender,
  entity_type: e.type,
  property: e.property,
  spelling: e.spellings,
});

const inputFor = (e: ChartSubject, when: ChartAt): ProviderInput => ({
  occurred_at: when.at,
  tz: when.tz,
  ...inputOf(e),
});

/** The cache key of every chart (sync, no computation): the ETag of `GET /api/entities/:id/charts`. */
export function chartKeys(
  app: AppContext,
  s: ChartSource,
  e: ChartSubject,
  when: ChartAt,
  language?: string,
) {
  return onIds(s).map((id) => {
    const opts = chartOptionsFor(app, id, s, language);
    const refused = applicable(id, e, opts);
    const p = getProvider(id);
    return refused
      ? `${id}:${refused.code}`
      : `${id}:${p ? `${p.version}:${inputHash(p, inputFor(e, when), opts)}` : ''}`;
  });
}

/**
 * The charts that are on (the built-in three, and every system switched on) of `e` as of `when`: each is kept from
 * `run.stored`, else from the cache, else computed. A chart the entity cannot have is a typed state, never an error.
 * A system that is off has no entry at all, and a stored snapshot of it is not looked at.
 */
export async function chartsAsOf(
  app: AppContext,
  s: ChartSource,
  e: ChartSubject,
  when: ChartAt,
  run: ChartRun = {},
): Promise<ChartEntry[]> {
  const startedAt = epoch; // before the first await: a clear during it must be seen (C7)
  const input = inputFor(e, when);
  const now = await serverNow(app, s.tz);
  const out: ChartEntry[] = [];
  for (const id of onIds(s)) {
    const opts: ProviderOptions = {
      ...chartOptionsFor(app, id, s, run.language),
      ...(run.withholdPlace && PLACE_GATED.includes(id) && { withhold_place: true }),
    };
    const pack = chartPack(app, s.method_packs?.active, id);
    const refused = applicable(id, e, opts);
    const p = getProvider(id);
    if (refused || !p) {
      out.push({
        state: refused ?? refusedState(id, 'BIRTH_REQUIRED', 'No such provider.'),
        snapshot: null,
        fresh: false,
      });
      continue;
    }
    const hash = inputHash(p, input, opts);
    const keep = run.force
      ? undefined
      : run.stored?.find(
          (x) => x.provider_id === id && x.provider_version === p.version && x.input_hash === hash,
        );
    if (keep) {
      out.push({ state: okState(id, e.birth, keep.payload, pack), snapshot: keep, fresh: false });
      continue;
    }
    const key = `${id}|${p.version}|${hash}`;
    const cached = run.force ? undefined : recall(key);
    try {
      const draft = cached ?? (await computeSnapshot(p, input, opts, { now, locales: LOCALES }));
      if (epoch === startedAt) remember(key, draft);
      out.push({
        state: okState(id, e.birth, draft.payload, pack),
        snapshot: { id: newId(), ...draft },
        fresh: !cached,
      });
    } catch (err) {
      // A ChartError is the entity's data (longitude missing for true solar time, a date the library cannot
      // chart); anything else is a bug and surfaces.
      if (!(err instanceof ChartError)) throw err;
      out.push({ state: refusedState(id, err.code, err.message), snapshot: null, fresh: false });
    }
  }
  return out;
}

/** Test hook: how many computed charts the process holds. */
export const chartCacheSize = () => cache.size;

/** Forget the cached charts (a purge, an edit of the birth data). */
export const clearChartCache = () => {
  cache.clear();
  epoch++;
};

const CLASSIC = (app: AppContext) =>
  app.config.providers.filter((id) => !(CHART_IDS as readonly string[]).includes(id));

/**
 * The stored snapshots of an entity: `lunar`/`moon` of the birth instant (while the time is known), then the
 * charts as of today. A carried or stored snapshot is kept while current (same provider version and input hash).
 */
export async function entitySnapshots(
  app: AppContext,
  s: ChartSource,
  e: ChartSubject,
  stored: readonly ContextSnapshot[],
  force = false,
): Promise<{ snapshots: ContextSnapshot[]; states: ChartState[]; changed: boolean }> {
  const b = e.birth;
  const input =
    b && (b.time_known === 'exact' || b.time_known === 'approximate')
      ? { occurred_at: b.datetime, tz: b.tz, location: b.location ?? null }
      : null;
  const classicIds = CLASSIC(app);
  const classic = await freshSnapshots(
    app,
    input,
    { late_zi_next_day: s.late_zi_next_day },
    stored.filter((x) => classicIds.includes(x.provider_id)),
    force,
    classicIds,
    await serverNow(app, s.tz),
  );
  const when = { at: noonOf(await todayOf(app, s.tz), s.tz), tz: s.tz };
  const charts = await chartsAsOf(app, s, e, when, { stored, force });
  const snapshots = [
    ...classic.snapshots,
    ...charts.flatMap((c) => (c.snapshot ? [c.snapshot] : [])),
  ];
  const had = new Set(stored.map((x) => x.id));
  return {
    snapshots,
    states: charts.map((c) => c.state),
    changed: snapshots.length !== stored.length || snapshots.some((x) => !had.has(x.id)),
  };
}

/**
 * `entitySnapshots` for snapshots that arrive in a file. The hash of a carried snapshot covers its inputs, not its
 * words, so a file could put any text in a "calculation". Everything is recomputed (tens of milliseconds a person); a
 * carried snapshot is kept, with its id and time, only when it equals the recomputation.
 */
export async function verifiedEntitySnapshots(
  app: AppContext,
  s: ChartSource,
  e: ChartSubject,
  carried: readonly ContextSnapshot[],
) {
  const fresh = await entitySnapshots(app, s, e, carried, true);
  const same = (a: ContextSnapshot, b: ContextSnapshot) =>
    a.provider_id === b.provider_id &&
    a.provider_version === b.provider_version &&
    isDeepStrictEqual(
      [a.input_hash, a.as_of, a.location, a.payload, a.rendered_text],
      [b.input_hash, b.as_of, b.location, b.payload, b.rendered_text],
    );
  return {
    ...fresh,
    snapshots: fresh.snapshots.map((f) => carried.find((x) => same(x, f)) ?? f),
  };
}

const ENTITY_IDS = (app: AppContext, s: ChartSource) => [...CLASSIC(app), ...onIds(s)];

/**
 * The current snapshots of an entity, recomputing (and storing) stale or missing ones. A snapshot of a system that is
 * off is not read here; it stays in its row until the next write replaces the entity's snapshots.
 */
export async function ensureEntitySnapshots(
  app: AppContext,
  userId: string | null,
  row: { id: string } & ChartSubject,
  force = false,
) {
  const owner = { type: 'entity', id: row.id } as const;
  const src = await chartSource(app, userId);
  const stored = await storedSnapshots(app, app.db, owner, ENTITY_IDS(app, src));
  const fresh = await entitySnapshots(app, src, row, stored, force);
  // The computation awaited: an entity purged meanwhile must not get its birth data written back as snapshots, and two
  // requests that computed together must not interleave their DELETE and INSERT (unique index): one transaction.
  if (fresh.changed)
    await app.db.tx(async (tx) => {
      // scope: by id: purge-race check of the entity the caller just computed charts for
      const alive = await tx.row(
        tx.select({ id: entities.id }).from(entities).where(eq(entities.id, row.id)),
      );
      if (alive) await writeSnapshots(tx, owner, fresh.snapshots);
    });
  return fresh;
}

// ---- prompt variables ({{ziwei.*}}, {{bazi.*}}, {{western.*}}, {{mesoamerican.*}}, {{hebrew.*}}, {{human_design.*}}, {{vedic.*}}, {{feng_shui.*}}, {{numerology.*}}, {{gematria.*}}, {{kp.*}}) ----

/** The variables that exist only while their block is on (SPEC §12.4 western, §12.13 vedic): off, each is a missing variable with its own reason. */
const BLOCK_VARIABLES = {
  western: ['lots', 'patterns', 'parallels', 'fixed_stars'],
  vedic: VEDIC_BLOCK_VARIABLES,
} as const;

/** Every chart variable the restricted engine knows, by prompt group (ADR-0047). */
export const CHART_VARIABLES = {
  ziwei: ['natal', 'decadal', 'yearly', 'monthly', 'daily', 'footer'],
  bazi: ['pillars', 'dayMaster', 'elements', 'luck', 'yearly', 'footer'],
  western: ['natal', 'transits', ...BLOCK_VARIABLES.western, 'footer'],
  mesoamerican: [
    'long_count',
    'tzolkin',
    'haab',
    'calendar_round',
    'thirteen_day_group',
    'lord_of_night',
    'year_bearer',
    'aztec',
    'dreamspell',
    'footer',
  ],
  hebrew: ['date', 'omer', 'angel', 'footer'],
  // The prompt prefix is `human_design` (underscores are accepted: `template.ts` SEGMENT); the keys are the payload's.
  human_design: [...HUMAN_DESIGN_VARIABLE_KEYS, 'footer'],
  vedic: [...VEDIC_VARIABLE_KEYS, ...BLOCK_VARIABLES.vedic, 'footer'],
  // The prompt prefix is `feng_shui`; the keys are the payload's blocks (`kua`, `flying_stars`, `annual`).
  feng_shui: [...FENG_SHUI_VARIABLE_KEYS, 'footer'],
  // The keys are the payload's numbers (numbers only: no spelling and no value of a letter is a variable).
  numerology: [...NUMEROLOGY_VARIABLE_KEYS, 'footer'],
  gematria: [...GEMATRIA_VARIABLE_KEYS, 'footer'],
  kp: [...KP_VARIABLE_KEYS, 'footer'],
} as const;

type VariableGroup = keyof typeof CHART_VARIABLES;

/** The prompt group (`{{ziwei.*}}`) of each chart id. A new id has no row until it is added here (a type error). */
export const VARIABLE_GROUP: Record<ChartId, VariableGroup> = {
  ziwei: 'ziwei',
  bazi: 'bazi',
  'western-astrology': 'western',
  mesoamerican: 'mesoamerican',
  hebrew: 'hebrew',
  'human-design': 'human_design',
  vedic: 'vedic',
  'feng-shui': 'feng_shui',
  numerology: 'numerology',
  gematria: 'gematria',
  kp: 'kp',
};

/** A variable that carries chart data (the footers are fixed text and carry none). */
export const isChartVariable = (name: string) =>
  new RegExp(`^(${Object.keys(CHART_VARIABLES).join('|')})\\.`).test(name) &&
  !name.endsWith('.footer');

/** The headings of a variable are bold text: `noHeadings` would escape them inside a block. */
const flat = (md: string) => md.replace(/^#{1,6} (.*)$/gm, '**$1**');

const flatten = (o: Record<string, string>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, flat(v)]));

const VARIABLES: Record<VariableGroup, (p: never, locale: string) => object> = {
  ziwei: ziweiVariables,
  bazi: baziVariables,
  western: westernVariables,
  mesoamerican: mesoamericanVariables,
  hebrew: hebrewVariables,
  human_design: humanDesignVariables,
  vedic: vedicVariables,
  feng_shui: fengShuiVariables,
  numerology: numerologyVariables,
  gematria: gematriaVariables,
  kp: kpVariables,
};

/**
 * The template variables of one entity's charts as of `when`, in `locale`, plus the typed reason of every
 * variable left out. A provider that cannot be computed contributes no values (the engine writes
 * `⟨missing: name⟩`) and no footer. `withheld` (a redaction profile that hides birth data) supplies nothing at all.
 * A system that is off has no group and no reason: its variables are plain unknown names.
 */
export async function chartVariables(
  app: AppContext,
  s: ChartSource,
  e: ChartSubject | null,
  when: ChartAt,
  locale: string,
  withheld = false,
  withholdPlace = false,
): Promise<{ values: TemplateObject; reasons: Record<string, string>; entries: ChartEntry[] }> {
  const values: Record<string, Record<string, string>> = {};
  const reasons: Record<string, string> = {};
  const entries =
    withheld || !e ? [] : await chartsAsOf(app, s, e, when, { language: locale, withholdPlace });
  for (const id of onIds(s)) {
    const group = VARIABLE_GROUP[id];
    const entry = entries.find((x) => x.state.provider_id === id);
    const payload = entry?.snapshot?.payload;
    const provider = getProvider(id);
    if (!payload || !provider) {
      for (const k of CHART_VARIABLES[group])
        if (k !== 'footer')
          reasons[`${group}.${k}`] =
            entry?.state.reason ?? (withheld ? 'redaction_profile' : 'no_querent_entity');
      values[group] = { footer: '' };
      continue;
    }
    const vars = {
      ...flatten(VARIABLES[group](payload as never, locale) as Record<string, string>),
      footer: providerFooter(provider),
    };
    values[group] = vars;
    const blocks: readonly string[] =
      group === 'western' || group === 'vedic' ? BLOCK_VARIABLES[group] : [];
    for (const k of blocks) if (!(k in vars)) reasons[`${group}.${k}`] = 'block_off';
  }
  return { values, reasons, entries };
}

export type ChartPeriod = 'decadal' | 'yearly' | 'monthly' | 'daily';

/**
 * One chart as text for a tool call: the natal part, plus the periods asked for (八字 has 大运 and 流年, western
 * adds the transits). The fixed footer ends it; nothing here is written by the app beyond the tables.
 */
export function chartText(
  id: ChartId,
  payload: unknown,
  locale: string,
  periods: readonly ChartPeriod[],
): string {
  const parts: string[] = [];
  switch (id) {
    case 'ziwei': {
      const v = ziweiVariables(payload as never, locale);
      parts.push(v.natal, ...periods.map((p) => v[p]));
      break;
    }
    case 'bazi': {
      const v = baziVariables(payload as never, locale);
      parts.push(v.pillars, v.dayMaster, v.elements);
      if (periods.includes('decadal')) parts.push(v.luck);
      if (periods.includes('yearly')) parts.push(v.yearly);
      break;
    }
    case 'western-astrology': {
      // The extra blocks that are on come after the natal part, each with the frame note a variable carries.
      const v = westernVariables(payload as never, locale);
      parts.push(
        v.natal,
        ...[v.lots, v.patterns, v.parallels, v.fixed_stars].filter((x) => x !== undefined),
      );
      if (periods.length) parts.push(v.transits);
      break;
    }
    case 'mesoamerican':
      // The whole calendar of the day (no period): the same body as the provider's render, then the footer below.
      parts.push(renderMesoamericanBody(payload as never, locale));
      break;
    case 'hebrew':
      // The three sections and the pack line (the same body as the provider's render); a part the place gate left out says so.
      parts.push(renderHebrewBody(payload as never, locale));
      break;
    case 'human-design':
      // Both tables, the derived items and the pack line (the same body as the provider's render); no place is read.
      parts.push(renderHumanDesignBody(payload as never, locale));
      break;
    case 'vedic':
      // The five sections (a part the place gate left out says so), the same body as the provider's render; the footer follows below.
      parts.push(renderVedicBody(payload as never, locale));
      break;
    case 'feng-shui':
      // The blocks that were computed (an unavailable one says why), the same body as the provider's render; the footer follows below.
      parts.push(renderFengShuiBody(payload as never, locale));
      break;
    case 'numerology':
      // The numbers and the compound each was reduced from (an unavailable part says why); no spelling is in the payload or here.
      parts.push(renderNumerologyBody(payload as never, locale));
      break;
    case 'gematria':
      // One table of cipher names and numbers, the same body as the provider's render; the footer follows below.
      parts.push(renderGematriaBody(payload as never, locale));
      break;
    case 'kp':
      // Both tables (a cusp table the place gate left out says so), the same body as the provider's render; the footer follows below.
      parts.push(renderKpBody(payload as never, locale));
      break;
    default: {
      const never: never = id;
      throw new RangeError(`No chart text for ${String(never)}`);
    }
  }
  const provider = getProvider(id);
  return [...parts, ...(provider ? [providerFooter(provider)] : [])].join('\n\n');
}

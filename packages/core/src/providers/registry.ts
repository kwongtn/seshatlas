// The built-in providers, the registry and the `SESHATLAS_PROVIDERS` parser (SPEC §12.1, §14.8).
import { epochMs } from '../time.js';
import {
  type BaziPayload,
  baziDataKey,
  baziFacts,
  baziOptionsOf,
  resolveBaziOptions,
} from './bazi.js';
import { renderBaziBody } from './bazi-render.js';
import { birthKey, chartKeyHead } from './chart.js';
import { FENG_SHUI, type FengShuiPayload, fengShuiFacts, fengShuiKeyParts } from './feng-shui.js';
import { renderFengShuiBody } from './feng-shui-render.js';
import { GEMATRIA, type GematriaPayload, gematriaFacts, gematriaKeyParts } from './gematria.js';
import { renderGematriaBody } from './gematria-render.js';
import { type HebrewPayload, hebrewFacts, hebrewKeyParts, renderHebrewBody } from './hebrew.js';
import {
  HUMAN_DESIGN,
  type HumanDesignPayload,
  humanDesignFacts,
  humanDesignKeyParts,
} from './human-design.js';
import { renderHumanDesignBody } from './human-design-render.js';
import { KP, type KpPayload, kpFacts, kpKeyParts } from './kp.js';
import { renderKpBody } from './kp-render.js';
import { type LunarPayload, lunarFacts } from './lunar.js';
import { renderLunarBody } from './lunar-render.js';
import {
  type MesoamericanPayload,
  mesoamericanDataKey,
  mesoamericanFacts,
  renderMesoamericanBody,
} from './mesoamerican.js';
import { type MoonPayload, moonFacts } from './moon.js';
import { renderMoonBody } from './moon-render.js';
import {
  NUMEROLOGY,
  type NumerologyPayload,
  numerologyFacts,
  numerologyKeyParts,
} from './numerology.js';
import { renderNumerologyBody } from './numerology-render.js';
import { type ContextProvider, type ProviderInput, providerFooter } from './types.js';
import { VEDIC, type VedicPayload, vedicFacts, vedicKeyParts } from './vedic.js';
import { renderVedicBody } from './vedic-render.js';
import { type WesternPayload, westernCacheKey, westernFacts } from './western.js';
import { renderWesternBody } from './western-render.js';
import {
  WESTERN_TIMING,
  type WesternTimingPayload,
  westernTimingCacheKey,
  westernTimingFacts,
} from './western-timing.js';
import { renderWesternTimingBody } from './western-timing-render.js';
import {
  resolveZiweiOptions,
  ZIWEI_PAYLOAD_SHAPE,
  type ZiweiPayload,
  ziweiDataKey,
  ziweiFacts,
} from './ziwei.js';
import { renderZiweiBody } from './ziwei-render.js';

const instantKey = (p: ContextProvider, input: ProviderInput, extra: object = {}) =>
  JSON.stringify([p.id, p.version, epochMs(input.occurred_at), input.tz, extra]);

export const lunarProvider: ContextProvider<LunarPayload> = {
  id: 'lunar',
  version: '1.0',
  appliesTo: ['reading'],
  requires: ['datetime'],
  compute: async (input, opts) => lunarFacts(input, opts),
  render: (payload, locale) =>
    `${renderLunarBody(payload, locale)}\n${providerFooter(lunarProvider)}`,
  cacheKey: (input, opts) =>
    instantKey(lunarProvider, input, { late_zi_next_day: opts.late_zi_next_day ?? false }),
};

export const moonProvider: ContextProvider<MoonPayload> = {
  id: 'moon',
  version: '1.0',
  appliesTo: ['reading'],
  requires: ['datetime'],
  compute: async (input) => moonFacts(input),
  render: (payload, locale) =>
    `${renderMoonBody(payload, locale)}\n${providerFooter(moonProvider)}`,
  cacheKey: (input) => instantKey(moonProvider, input),
};

/** SPEC §12.5. `as_of` is `opts.as_of` or `occurred_at`; the entity gives `birth` and `gender`. */
export const ziweiProvider: ContextProvider<ZiweiPayload> = {
  id: 'ziwei',
  version: '1',
  appliesTo: ['entity'],
  requires: ['birth', 'gender'],
  compute: (input, opts) => ziweiFacts(input, opts),
  render: (payload, locale) =>
    `${renderZiweiBody(payload, locale)}\n\n${providerFooter(ziweiProvider)}`,
  cacheKey: (input, opts) => {
    const o = resolveZiweiOptions(opts);
    const pack = ziweiDataKey(opts);
    return JSON.stringify([
      ...chartKeyHead(ziweiProvider, input, opts),
      birthKey(input.birth),
      input.gender ?? null,
      o,
      o.true_solar_time ? (input.birth?.location?.lon ?? null) : null,
      ...(pack ? [pack] : []),
      // The payload shape (ADR-0065): stored snapshots of an older shape get another input hash, so they recompute.
      { payload_shape: ZIWEI_PAYLOAD_SHAPE },
    ]);
  },
};

/** SPEC §12.6. */
export const baziProvider: ContextProvider<BaziPayload> = {
  id: 'bazi',
  version: '1',
  appliesTo: ['entity'],
  requires: ['birth', 'gender'],
  compute: async (input, opts) => baziFacts(input, opts),
  render: (payload, locale) =>
    `${renderBaziBody(payload, locale)}\n\n${providerFooter(baziProvider)}`,
  cacheKey: (input, opts) =>
    JSON.stringify([
      ...chartKeyHead(baziProvider, input, opts),
      birthKey(input.birth),
      input.gender ?? null,
      {
        ...baziOptionsOf(resolveBaziOptions(opts)),
        gender_other_as: opts.gender_other_as ?? null,
      },
      ...(resolveBaziOptions(opts).true_solar_time ? [input.birth?.location?.lon ?? null] : []),
      ...(baziDataKey(opts) ? [baziDataKey(opts)] : []),
    ]),
};

/** SPEC §12.4: the transit snapshot of a reading; with `birth` also the natal chart and the aspects between. */
export const westernAstrologyProvider: ContextProvider<WesternPayload> = {
  id: 'western-astrology',
  version: '1',
  appliesTo: ['reading', 'entity'],
  requires: ['datetime'],
  compute: async (input, opts) => westernFacts(input, opts),
  render: (payload, locale) =>
    `${renderWesternBody(payload, locale)}\n\n${providerFooter(westernAstrologyProvider)}`,
  cacheKey: (input, opts) =>
    westernCacheKey(
      [...chartKeyHead(westernAstrologyProvider, input, opts), birthKey(input.birth)],
      input,
      opts,
    ),
};

/**
 * SPEC §12.11: one timing technique of a natal entity for a typed target, as a Western chart. An on-demand view: it is NOT a chart id
 * (`CHART_PROVIDER_IDS`), is never stored, in a bundle, a prompt variable, a copy, an export, an MCP tool, the mirror or a backup, and
 * `SESHATLAS_PROVIDERS` refuses it (it applies to an entity only).
 */
export const westernTimingProvider: ContextProvider<WesternTimingPayload> = {
  ...WESTERN_TIMING,
  appliesTo: ['entity'],
  requires: ['birth'],
  compute: async (input, opts) => westernTimingFacts(input, opts),
  render: (payload, locale) =>
    `${renderWesternTimingBody(payload, locale)}\n\n${providerFooter(westernTimingProvider)}`,
  cacheKey: (input, opts) => westernTimingCacheKey(input, opts),
};

/** SPEC §12.9: the calendar facts of the birth date only (any `time_known`, no gender, no place). */
export const mesoamericanProvider: ContextProvider<MesoamericanPayload> = {
  id: 'mesoamerican',
  version: '1',
  appliesTo: ['entity'],
  requires: ['birth'],
  compute: async (input, opts) => mesoamericanFacts(input, opts),
  render: (payload, locale) =>
    `${renderMesoamericanBody(payload, locale)}\n\n${providerFooter(mesoamericanProvider)}`,
  cacheKey: (input, opts) =>
    JSON.stringify([
      ...chartKeyHead(mesoamericanProvider, input, opts),
      birthKey(input.birth),
      {
        correlation: opts.correlation ?? null,
        aztec_alignment: opts.aztec_alignment ?? null,
        show_kiche: opts.show_kiche ?? false,
      },
      mesoamericanDataKey(opts),
    ]),
};

/** SPEC §12.10: the Hebrew date of the birth (the civil date for any `time_known`; the time and the place only for `sunset`). */
export const hebrewProvider: ContextProvider<HebrewPayload> = {
  id: 'hebrew',
  version: '1',
  appliesTo: ['entity'],
  requires: ['birth'],
  compute: async (input, opts) => hebrewFacts(input, opts),
  render: (payload, locale) =>
    `${renderHebrewBody(payload, locale)}\n\n${providerFooter(hebrewProvider)}`,
  cacheKey: (input, opts) =>
    JSON.stringify([
      ...chartKeyHead(hebrewProvider, input, opts),
      birthKey(input.birth),
      ...hebrewKeyParts(input, opts),
    ]),
};

/** SPEC §12.12: the facts of the birth and of the design moment, as ids and numbers (the time of day is needed; no gender, no place). */
export const humanDesignProvider: ContextProvider<HumanDesignPayload> = {
  ...HUMAN_DESIGN,
  appliesTo: ['entity'],
  requires: ['birth'],
  compute: async (input, opts) => humanDesignFacts(input, opts),
  render: (payload, locale) =>
    `${renderHumanDesignBody(payload, locale)}\n\n${providerFooter(humanDesignProvider)}`,
  cacheKey: (input, opts) =>
    JSON.stringify([
      ...chartKeyHead(humanDesignProvider, input, opts),
      birthKey(input.birth),
      ...humanDesignKeyParts(opts),
    ]),
};

/** SPEC §12.13: the sidereal facts of the birth (the time of day is needed, no gender; the place is optional and gated). */
export const vedicProvider: ContextProvider<VedicPayload> = {
  ...VEDIC,
  appliesTo: ['entity'],
  requires: ['birth'],
  compute: async (input, opts) => vedicFacts(input, opts),
  render: (payload, locale) =>
    `${renderVedicBody(payload, locale)}\n\n${providerFooter(vedicProvider)}`,
  cacheKey: (input, opts) =>
    JSON.stringify([
      ...chartKeyHead(vedicProvider, input, opts),
      birthKey(input.birth),
      ...vedicKeyParts(input, opts),
    ]),
};

/** SPEC §12.14: the Kua number of a birth and the Flying Stars of a property (a birth date and a gender, a facing, a typed target; each block alone is enough). */
export const fengShuiProvider: ContextProvider<FengShuiPayload> = {
  ...FENG_SHUI,
  appliesTo: ['entity'],
  requires: ['birth', 'gender', 'property'],
  compute: async (input, opts) => fengShuiFacts(input, opts),
  render: (payload, locale) =>
    `${renderFengShuiBody(payload, locale)}\n\n${providerFooter(fengShuiProvider)}`,
  cacheKey: (input, opts) =>
    JSON.stringify([
      ...chartKeyHead(fengShuiProvider, input, opts),
      birthKey(input.birth),
      input.gender ?? null,
      ...fengShuiKeyParts(input, opts),
    ]),
};

/**
 * SPEC §12.15: the numbers of the numerology tradition, from the civil date of the birth (any `time_known`, no gender, no place) and the
 * Latin spelling typed on the entry. The key holds the birth and a HASH of the spelling, never its text; the personal cycles are not here.
 */
export const numerologyProvider: ContextProvider<NumerologyPayload> = {
  ...NUMEROLOGY,
  appliesTo: ['entity'],
  requires: ['birth', 'spelling'],
  compute: async (input, opts) => numerologyFacts(input, opts),
  render: (payload, locale) =>
    `${renderNumerologyBody(payload, locale)}\n\n${providerFooter(numerologyProvider)}`,
  cacheKey: (input, opts) =>
    JSON.stringify([
      ...chartKeyHead(numerologyProvider, input, opts),
      birthKey(input.birth),
      ...numerologyKeyParts(input, opts),
    ]),
};

/** SPEC §12.16: the values of the Hebrew spelling typed on the entry in the ciphers of the pack (no birth, gender or place is read). */
export const gematriaProvider: ContextProvider<GematriaPayload> = {
  ...GEMATRIA,
  appliesTo: ['entity'],
  requires: ['spelling'],
  compute: async (input, opts) => gematriaFacts(input, opts),
  render: (payload, locale) =>
    `${renderGematriaBody(payload, locale)}\n\n${providerFooter(gematriaProvider)}`,
  cacheKey: (input, opts) =>
    JSON.stringify([
      ...chartKeyHead(gematriaProvider, input, opts),
      ...gematriaKeyParts(input, opts),
    ]),
};

/** SPEC §12.17: the lords of the nine bodies and, with a place, of the twelve cusps in the KP table of 249 parts (the time of day is needed, no gender; the place is optional and gated). */
export const kpProvider: ContextProvider<KpPayload> = {
  ...KP,
  appliesTo: ['entity'],
  requires: ['birth'],
  compute: async (input, opts) => kpFacts(input, opts),
  render: (payload, locale) => `${renderKpBody(payload, locale)}\n\n${providerFooter(kpProvider)}`,
  cacheKey: (input, opts) =>
    JSON.stringify([
      ...chartKeyHead(kpProvider, input, opts),
      birthKey(input.birth),
      ...kpKeyParts(input, opts),
    ]),
};

const PROVIDERS: Readonly<Record<string, ContextProvider>> = {
  lunar: lunarProvider,
  moon: moonProvider,
  'western-astrology': westernAstrologyProvider,
  ziwei: ziweiProvider,
  bazi: baziProvider,
  mesoamerican: mesoamericanProvider,
  hebrew: hebrewProvider,
  'human-design': humanDesignProvider,
  vedic: vedicProvider,
  'feng-shui': fengShuiProvider,
  numerology: numerologyProvider,
  gematria: gematriaProvider,
  kp: kpProvider,
  'western-timing': westernTimingProvider,
};

export const CONTEXT_PROVIDER_IDS = Object.keys(PROVIDERS);
/** The ids `SESHATLAS_PROVIDERS` accepts: the providers that apply to a reading. */
export const READING_PROVIDER_IDS = CONTEXT_PROVIDER_IDS.filter((id) =>
  PROVIDERS[id]?.appliesTo.includes('reading'),
);
/** `SESHATLAS_PROVIDERS` default. */
export const DEFAULT_CONTEXT_PROVIDERS: readonly string[] = ['lunar', 'moon'];

export function getProvider(id: string): ContextProvider | undefined {
  return Object.hasOwn(PROVIDERS, id) ? PROVIDERS[id] : undefined;
}

/**
 * `SESHATLAS_PROVIDERS` (`lunar,moon`): comma-separated, trimmed, case-insensitive, de-duplicated,
 * order kept. Unset means the default; an empty value means none. Throws RangeError naming unknown
 * ids, so a typo fails at startup instead of silently dropping a provider.
 */
export function parseProviderList(value: string | undefined): string[] {
  if (value === undefined) return [...DEFAULT_CONTEXT_PROVIDERS];
  const ids = [
    ...new Set(
      value
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  // Entity-only providers (ziwei, bazi) need a person's birth data: they run on demand, not per reading.
  const unknown = ids.filter((id) => !getProvider(id)?.appliesTo.includes('reading'));
  if (unknown.length)
    throw new RangeError(
      `Unknown context provider(s): ${unknown.join(', ')} (known: ${READING_PROVIDER_IDS.join(', ')})`,
    );
  return ids;
}

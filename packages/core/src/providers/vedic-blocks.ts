// The blocks of the Vedic payload (SPEC §12.13, MM.5b and MM.5d): divisional charts (`vargas`), the Ashtakavarga tables (`ashtakavarga`) and
// the rule-held lines (`rule_held`). Each is a key of the payload that is there only while its option is on (`true`; a key the person has not
// set is not passed), is `{ status: 'ok', ... }` or `{ status: 'unavailable', reason }`, and never fails the chart with a code of its own
// besides the two the options can earn: `OPTION_INVALID` (an id the active pack's file lacks) and `CHART_DATA_INVALID` (a bad file). The
// pack files are optional and outside the pack hash of the seven (`chart-data-vedic.ts`), so a chart with the blocks off is byte-identical to
// what it was before they existed; a file is read only while its block is on, and its option, ids and file hash enter the cache key then.
// Names and numbers only (P2). The arithmetic is `vedic-vargas.ts` and `vedic-ashtakavarga.ts`.
import { ChartError } from './chart.js';
import type { VedicGraha } from './chart-data-vedic.js';
import type { ProviderOptions } from './types.js';
import {
  AV_IDS,
  type AvId,
  ashtakavarga,
  asOfSubjects,
  type RuleHeld,
  type RuleHeldInput,
  ruleHeld,
} from './vedic-ashtakavarga.js';
import {
  parseVedicBlocks,
  VEDIC_BLOCK_FILES,
  type VedicBlockFile,
  type VedicBlocks,
} from './vedic-blocks-data.js';
import { NINE_GRAHAS, vargaChart } from './vedic-vargas.js';

/** Why a block (or its Ascendant column) is not there; `not_in_pack` and `ephemeris_not_loaded` are new to the Vedic payload. */
export type VedicBlockMissing = 'location_required' | 'place_withheld';

export type VedicVargas =
  | { status: 'unavailable'; reason: 'not_in_pack' }
  | {
      status: 'ok';
      set: string;
      rules: string;
      lagna: { status: 'ok' } | { status: 'unavailable'; reason: VedicBlockMissing };
      rows: { varga: number; lagna: string | null; grahas: Record<VedicGraha, string> }[];
    };
export type VedicAshtakavarga =
  | { status: 'unavailable'; reason: VedicBlockMissing | 'not_in_pack' }
  | {
      status: 'ok';
      table: string;
      hash: string;
      contributors: AvId[];
      /** The counts of the seven grahas, twelve each, Mesha first. */
      bav: { target: AvId; points: number[] }[];
      /** The Ascendant's counts, beside the seven and not added to them. */
      lagna: { points: number[] };
      /** The twelve sums of the seven. */
      sav: number[];
    };
export type VedicRuleHeld =
  | { status: 'unavailable'; reason: 'not_in_pack' }
  | ({ status: 'ok'; set: string; hash: string } & Omit<RuleHeld, 'set'>);

/** The options a block adds to `options`, as resolved (only while the block is on; an id is null when the pack has no file). */
export type VedicBlockOptions = {
  vargas?: true;
  varga_set?: string | null;
  varga_rules?: string | null;
  ashtakavarga?: true;
  ashtakavarga_table?: string | null;
  rule_held?: true;
  rule_set?: string | null;
};
export type VedicBlockLabels = {
  /** The Latin name of each division of the set, by number. */
  vargas?: Record<string, string>;
  /** The short citation of each rule searched, by rule id (the line of the render prints it). */
  rule_held?: Record<string, string>;
};

/** Which blocks the options turn on: only `true` does. */
export const blocksOn = (opts: ProviderOptions) => ({
  vargas: opts.vargas === true,
  ashtakavarga: opts.ashtakavarga === true,
  rule_held: opts.rule_held === true,
});
export const anyBlockOn = (opts: ProviderOptions) => Object.values(blocksOn(opts)).some(Boolean);

const FILE_OF = { vargas: 'vargas', ashtakavarga: 'ashtakavarga', rule_held: 'rules' } as const;
const parsed = new WeakMap<object, Map<string, ReturnType<typeof parseVedicBlocks>>>();

/**
 * The files of the blocks that are on, from the pack's data (parsed once per object and set of files); a block that is off has no file read.
 * A file the pack lacks is null in the result. A file that is not valid is `CHART_DATA_INVALID`.
 */
export function readBlocks(
  files: Readonly<Record<string, unknown>> | undefined,
  opts: ProviderOptions,
): VedicBlocks {
  const on = blocksOn(opts);
  const which = (Object.keys(on) as (keyof typeof on)[])
    .filter((k) => on[k])
    .map((k) => FILE_OF[k]) satisfies VedicBlockFile[];
  const none: VedicBlocks = { vargas: null, ashtakavarga: null, rules: null };
  if (!files || which.length === 0) return none;
  const byKey = parsed.get(files) ?? new Map<string, ReturnType<typeof parseVedicBlocks>>();
  parsed.set(files, byKey);
  const k = VEDIC_BLOCK_FILES.filter((f) => which.includes(f)).join();
  const r = byKey.get(k) ?? parseVedicBlocks(files, which);
  byKey.set(k, r);
  if (r.problems.length > 0)
    throw new ChartError('CHART_DATA_INVALID', 'The Vedic chart-data pack is not valid.');
  return r.data;
}

/** What the cache key adds while a block is on: the option, the ids as resolved (the raw ones when the pack cannot say) and the hash of the file. Never throws. */
export function blockKeyParts(
  files: Readonly<Record<string, unknown>> | undefined,
  opts: ProviderOptions,
): unknown[] {
  const on = blocksOn(opts);
  if (!anyBlockOn(opts)) return [];
  let b: VedicBlocks | null = null;
  try {
    b = readBlocks(files, opts);
  } catch {
    b = null; // compute() reports the typed error
  }
  return [
    {
      blocks: {
        ...(on.vargas && {
          vargas: {
            set: opts.varga_set ?? b?.vargas?.default_set ?? null,
            rules: opts.varga_rules ?? b?.vargas?.default_table ?? null,
            hash: b?.vargas?.hash ?? null,
          },
        }),
        ...(on.ashtakavarga && {
          ashtakavarga: {
            table: opts.ashtakavarga_table ?? b?.ashtakavarga?.default ?? null,
            hash: b?.ashtakavarga?.hash ?? null,
          },
        }),
        ...(on.rule_held && {
          rule_held: {
            set: opts.rule_set ?? b?.rules?.default_set ?? null,
            hash: b?.rules?.hash ?? null,
          },
        }),
      },
    },
  ];
}

export interface BlockInput {
  opts: ProviderOptions;
  blocks: VedicBlocks;
  /** The unrounded sidereal longitude of each graha and the rashi index (0 = Mesha) of the same. */
  longitude: Readonly<Record<VedicGraha, number>>;
  rashi: Readonly<Record<VedicGraha, number>>;
  /** The Ascendant (longitude and rashi index), or why there is none. */
  lagna: { longitude: number; rashi: number } | { reason: VedicBlockMissing };
  /** The pack's rashi keys, Mesha first. */
  rashiKeys: readonly string[];
  /** The rashi index of each of these grahas at the as-of instant and the instant (a `T` form), or why it cannot be computed. */
  asOf: (subjects: VedicGraha[]) => RuleHeldInput['asOf'];
}
export interface BlockOutput {
  vargas?: VedicVargas;
  ashtakavarga?: VedicAshtakavarga;
  rule_held?: VedicRuleHeld;
  options: VedicBlockOptions;
  labels: VedicBlockLabels;
}

const bad = (what: string) =>
  new ChartError('OPTION_INVALID', `${what} is not one of the values the pack holds.`);

/** The blocks that are on, in the order of the payload. Throws `OPTION_INVALID` for an id the pack's file lacks; a file the pack lacks is `not_in_pack`. */
export function vedicBlocks(i: BlockInput): BlockOutput {
  const on = blocksOn(i.opts);
  const out: BlockOutput = { options: {}, labels: {} };
  const place = 'reason' in i.lagna ? i.lagna.reason : null;

  if (on.vargas) {
    const data = i.blocks.vargas;
    if (!data) {
      out.vargas = { status: 'unavailable', reason: 'not_in_pack' };
      out.options = { ...out.options, vargas: true, varga_set: null, varga_rules: null };
    } else {
      const c = vargaChart(
        data,
        { set: i.opts.varga_set, rules: i.opts.varga_rules },
        i.longitude,
        'longitude' in i.lagna ? i.lagna.longitude : null,
      );
      if (!c.ok)
        throw c.reason === 'set_unknown'
          ? bad('varga_set')
          : c.reason === 'rules_unknown'
            ? bad('varga_rules')
            : new ChartError('CHART_DATA_INVALID', 'The Vedic chart-data pack is not valid.');
      const key = (n: number) => i.rashiKeys[n] as string;
      out.vargas = {
        status: 'ok',
        set: c.set,
        rules: c.rules,
        lagna: place === null ? { status: 'ok' } : { status: 'unavailable', reason: place },
        rows: c.rows.map((r) => ({
          varga: r.varga,
          lagna: r.lagna === null ? null : key(r.lagna),
          grahas: Object.fromEntries(NINE_GRAHAS.map((g) => [g, key(r.grahas[g])])) as Record<
            VedicGraha,
            string
          >,
        })),
      };
      out.options = { ...out.options, vargas: true, varga_set: c.set, varga_rules: c.rules };
      out.labels = { ...out.labels, vargas: c.labels };
    }
  }

  if (on.ashtakavarga) {
    const data = i.blocks.ashtakavarga;
    if (!data) {
      out.ashtakavarga = { status: 'unavailable', reason: 'not_in_pack' };
      out.options = { ...out.options, ashtakavarga: true, ashtakavarga_table: null };
    } else {
      const table = data.tables.find((t) => t.id === (i.opts.ashtakavarga_table ?? data.default));
      if (!table) throw bad('ashtakavarga_table');
      out.options = { ...out.options, ashtakavarga: true, ashtakavarga_table: table.id };
      if (place !== null) out.ashtakavarga = { status: 'unavailable', reason: place };
      else if ('rashi' in i.lagna) {
        const r = ashtakavarga(table, [
          ...AV_IDS.slice(0, 7).map((g) => i.rashi[g as VedicGraha]),
          i.lagna.rashi,
        ] as number[]);
        out.ashtakavarga = {
          status: 'ok',
          table: table.id,
          hash: data.hash,
          contributors: [...AV_IDS],
          bav: AV_IDS.slice(0, 7).map((target, t) => ({
            target,
            points: r.points[t] as number[],
          })),
          lagna: { points: r.points[7] as number[] },
          sav: r.sav,
        };
      }
    }
  }

  if (on.rule_held) {
    const data = i.blocks.rules;
    if (!data) {
      out.rule_held = { status: 'unavailable', reason: 'not_in_pack' };
      out.options = { ...out.options, rule_held: true, rule_set: null };
    } else {
      const asOf = i.asOf(asOfSubjects(data, i.opts.rule_set));
      const r = ruleHeld(data, i.opts.rule_set, {
        rashis: i.rashi,
        lagna: 'rashi' in i.lagna ? { rashi: i.lagna.rashi } : { reason: i.lagna.reason },
        ...(asOf && { asOf }),
      });
      if (!r.ok) throw bad('rule_set');
      const { ok: _ok, set, ...rest } = r;
      out.rule_held = { status: 'ok', set, hash: data.hash, ...rest };
      out.options = { ...out.options, rule_held: true, rule_set: set };
      out.labels = {
        ...out.labels,
        rule_held: Object.fromEntries(
          rest.searched.flatMap((id) => {
            const rule = data.rules.find((x) => x.id === id);
            return rule ? [[id, rule.cite]] : [];
          }),
        ),
      };
    }
  }
  return out;
}

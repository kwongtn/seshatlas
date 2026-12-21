// The context core's method adapters need (ADR-0037, ADR-0039): the reading's pinned decks, its
// spread and the method pack's data tables, taken from the installed packs. Core does no I/O.
import {
  type AdapterContext,
  AppError,
  activeMethodPack,
  adapterSpread,
  castLinesValid,
  deriveFacts,
  describeCast,
  type HexagramRef,
  type LoadedMethod,
  type MethodData,
  type MethodPackChoice,
  mergeMethodData,
  type ReadingLike,
  type ReadingMethodPack,
  resolveMethodPack,
  validateReading,
} from '@seshatlas/core';
import { personalNames, withPersonalMethodNames } from '../annotations/names.js';
import type { AppContext } from '../context.js';
import type { Installed } from '../packs/registry.js';
import { refOf } from '../packs/registry.js';
import { lineCardCount, methodSummary } from '../packs/views.js';
import { localeChain, settingsDoc } from '../settings/store.js';

const merged = new WeakMap<object, MethodData>();

/** The pack's data files as one object (`mergeMethodData`), computed once per loaded pack. */
export function mergedDataOf(row: Installed<LoadedMethod>): MethodData {
  const known = merged.get(row.loaded);
  if (known) return known;
  const data = mergeMethodData(row.loaded.data);
  merged.set(row.loaded, data);
  return data;
}

type MethodRow = Installed<LoadedMethod>;
type Choice = MethodPackChoice & { row: MethodRow };

/** Installed method packs in registry order (id ascending, newest version first). */
export const methodChoices = (app: AppContext): Choice[] =>
  app.packs.ofKind('method').map((row) => ({
    id: row.pack_id,
    version: row.version,
    adapter: row.loaded.manifest.adapter,
    enabled: row.enabled,
    row,
  }));

/** The person's choice per adapter (`method_packs.active`); empty without a user (write checks). */
export const activeMethodPacks = async (app: AppContext, userId: string | null) =>
  userId ? ((await settingsDoc(app, userId)).method_packs?.active ?? {}) : {};

/**
 * THE resolution of ADR-0045, used by facts, bundles, search text, the reading view and the write checks:
 * which method pack serves `method` for a reading that recorded `recorded` (`id@version`, or null). See
 * core `resolveMethodPack`. The settings are read only when the recorded pack is gone.
 */
export async function pickMethodPack(
  app: AppContext,
  userId: string | null,
  method: string,
  recorded?: string | null,
) {
  const choices = methodChoices(app);
  let r = resolveMethodPack(choices, method, { recorded });
  if (r.substituted)
    r = resolveMethodPack(choices, method, {
      recorded,
      active: await activeMethodPacks(app, userId),
    });
  return { row: r.pack?.row, recorded: r.recorded, substituted: r.substituted };
}

/** Data tables for a reading's method (iching today); null if none. */
export async function methodDataFor(
  app: AppContext,
  userId: string | null,
  method: string,
  recorded?: string | null,
): Promise<MethodData | null> {
  const { row } = await pickMethodPack(app, userId, method, recorded);
  if (!row) return null;
  // The person's own hexagram and trigram wording goes on top, so facts, bundles and search read the same names.
  return userId
    ? withPersonalMethodNames(
        mergedDataOf(row),
        row.pack_id,
        await personalNames(app, userId),
        await localeChain(app, userId),
      )
    : mergedDataOf(row);
}

/** The pack ref a new reading of `method` is saved with: the person's active pack; null if none serves it. */
export async function activeMethodRef(
  app: AppContext,
  userId: string,
  method: string,
): Promise<string | null> {
  const p = activeMethodPack(methodChoices(app), method, await activeMethodPacks(app, userId));
  return p ? refOf(p.row) : null;
}

/**
 * The `method_pack` to store with a draft. Given and different from the stored one: it must be an installed pack
 * of this method (the form showed its names). Unchanged: kept even if no longer installed. Not given: kept from
 * the stored reading of the same method, else the active pack.
 */
export async function methodPackToStore(
  app: AppContext,
  userId: string,
  draft: { method: string; method_pack: string | null },
  current?: { method: string; method_pack?: string | null | undefined },
): Promise<string | null> {
  const same = current?.method === draft.method;
  if (draft.method_pack) {
    if (same && draft.method_pack === current?.method_pack) return draft.method_pack;
    const row = app.packs.byRef(draft.method_pack);
    if (row?.kind !== 'method' || (row as MethodRow).loaded.manifest.adapter !== draft.method)
      throw new AppError('READING_INVALID', {
        errors: [
          {
            code: 'METHOD_PACK_UNKNOWN',
            detail: 'No installed method pack with that reference serves this method',
            pointer: '/body/method_pack',
          },
        ],
      });
    return draft.method_pack;
  }
  return same ? (current?.method_pack ?? null) : await activeMethodRef(app, userId, draft.method);
}

/** How the reading view says which pack it used (and whether it stands in for the recorded one). */
export async function readingMethodPack(
  app: AppContext,
  userId: string | null,
  r: Pick<ReadingLike, 'method'> & { method_pack?: string | null | undefined },
  chain: readonly string[],
): Promise<ReadingMethodPack | null> {
  const p = await pickMethodPack(app, userId, r.method, r.method_pack);
  if (!p.row && !p.recorded) return null;
  return {
    recorded: p.recorded,
    shown: p.row ? refOf(p.row) : null,
    shown_name: p.row ? methodSummary(p.row, chain).name : null,
    substituted: p.substituted,
  };
}

type ReadingForContext = ReadingLike & {
  deck_ref: string | null;
  spread_ref: string | null;
  method_pack?: string | null | undefined;
};

/** Adapter context of a stored reading or a draft; packs that are not installed are simply absent. */
export async function adapterContext(
  app: AppContext,
  r: ReadingForContext,
  userId: string | null = null,
): Promise<AdapterContext> {
  const decks: Record<string, AdapterContext['decks'][string]> = {};
  for (const ref of new Set([r.deck_ref, ...r.placements.map((p) => p.deck_override)])) {
    const d = ref ? app.packs.resolve('deck', ref) : undefined;
    if (d) decks[d.pack_id] = d.loaded.manifest;
  }
  const s = r.spread_ref ? app.packs.resolve('spread', r.spread_ref) : undefined;
  return {
    decks,
    spread: s
      ? adapterSpread(s.loaded.manifest, lineCardCount(s.loaded.manifest, r.placements))
      : null,
    method: await methodDataFor(app, userId, r.method, r.method_pack),
  };
}

/** The reading view's adapter output: facts as in the bundle sidecar (`{ adapter, ...facts }`) and warnings. */
export async function readingMethodView(
  app: AppContext,
  r: ReadingForContext,
  userId: string | null,
) {
  const ctx = await adapterContext(app, r, userId);
  const facts = deriveFacts(r, ctx);
  return {
    facts:
      facts && typeof facts === 'object' && !Array.isArray(facts)
        ? { adapter: r.method, ...facts }
        : null,
    warnings: validateReading(r, ctx)
      .issues.filter((i) => i.severity === 'warning')
      .map((i) => ({ ...i, severity: 'warning' as const })),
  };
}

const nameWords = (n: HexagramRef['name']) =>
  n === null ? [] : typeof n === 'string' ? [n] : Object.values(n);

/**
 * Search text of an I Ching cast (primary, nuclear and relating hexagram numbers and names, changing lines), for the
 * `cards` FTS column: "hexagram 11" and "泰" find it. Pack text and numbers only; never the cast note.
 */
export async function castSearchText(
  app: AppContext,
  userId: string | null,
  r: Pick<ReadingLike, 'method' | 'cast'> & { method_pack?: string | null | undefined },
): Promise<string> {
  const cast = r.cast;
  if (r.method !== 'iching' || !cast || !castLinesValid(cast.lines)) return '';
  const f = describeCast(cast.lines, await methodDataFor(app, userId, 'iching', r.method_pack));
  if (!f) return '';
  const hex = (h: HexagramRef, label: string) =>
    `${label} ${h.number ?? ''} 第${h.number ?? ''}卦 ${nameWords(h.name).join(' ')}`;
  return [
    hex(f.primary, 'Hexagram'),
    hex(f.nuclear, 'nuclear hexagram'),
    ...(f.changing.length
      ? [`changing line ${f.changing.join(' ')}`, hex(f.relating, 'relating hexagram')]
      : []),
  ].join('\n');
}

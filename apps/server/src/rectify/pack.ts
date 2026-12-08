// The question pack the Reverse engineer reads (brief E6, contracts 6.1 and 6.3): which installed `rectification` method pack is in use,
// the pack built from its data files, its content hash, and `GET /api/rectify/pack`. Packs install and are validated by the generic pack
// path (ADR-0105); this file only reads them. The engine never sees a pack's ref, only the built `QuestionPack`.
import { buildQuestionPack, type LoadedMethod, type QuestionPack } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { type Installed, refOf } from '../packs/registry.js';
import { activeMethodPacks } from '../readings/method-context.js';

type Row = Installed<LoadedMethod>;

/** The id of the built-in pack (P2): the default while the person has chosen nothing else. */
const BUILTIN_ID = 'rectification-default';

/**
 * Built-in packs that no longer ship (ADR-0114: `rectification-soft` was folded into the default). A data folder from before may still hold
 * the row; it is never offered, never active, and a case that recorded one is stale (see `isRetiredRef`).
 */
const RETIRED_IDS: readonly string[] = ['rectification-soft'];

/** True for the id of a retired built-in pack. */
export const isRetiredPackId = (id: string): boolean => RETIRED_IDS.includes(id);

/** True when a case's recorded pack ref names a retired built-in: the case is stale and moves to the active pack on its next write. */
export const isRetiredRef = (ref: string): boolean =>
  isRetiredPackId(ref.slice(0, ref.lastIndexOf('@')));

// Keyed on the loaded pack, which is a new object after every install (`PackRegistry.reload`), so an updated pack is rebuilt and a stale one never served.
const built = new WeakMap<object, QuestionPack | null>();

/** Installed `rectification` packs in registry order (id ascending, newest version first). */
const rectificationRows = (app: AppContext): Row[] =>
  app.packs
    .ofKind('method')
    .filter((r) => r.loaded.manifest.adapter === 'rectification' && !isRetiredPackId(r.pack_id));

/**
 * The pack new cases use: the person's choice (`method_packs.active.rectification`) if installed and enabled, else the built-in
 * `rectification-default`, else the first enabled pack (ADR-0045). A saved choice that is gone or retired (`rectification-soft`) falls back the same way.
 */
export /*@m11*/async function activePackRow(app: AppContext, userId: string): Promise<Row | undefined> {
  const rows = rectificationRows(app).filter((r) => r.enabled);
  const chosen = (await activeMethodPacks(app, userId)).rectification;
  return (
    rows.find((r) => r.pack_id === chosen) ?? rows.find((r) => r.pack_id === BUILTIN_ID) ?? rows[0]
  );
}

function packOf(row: Row): QuestionPack | null {
  const known = built.get(row.loaded);
  if (known !== undefined) return known;
  const { name } = row.loaded.manifest;
  const pack = buildQuestionPack(refOf(row), row.loaded.data, {
    name: typeof name === 'string' ? { en: name } : name,
  });
  built.set(row.loaded, pack);
  return pack;
}

/** The built question pack for a pack ref (enabled or not: a case keeps the pack it was made with), or null when none can be built. */
export function loadQuestionPack(app: AppContext, ref: string): QuestionPack | null {
  const row = rectificationRows(app).find((r) => refOf(r) === ref);
  return row ? packOf(row) : null;
}

/** The content hash of the installed pack with this ref, or null when it is not installed. */
export function currentPackHash(app: AppContext, ref: string): string | null {
  return loadQuestionPack(app, ref)?.hash ?? null;
}

export const rectifyPackHandlers = {
  // An unknown `ref` (a case's pack that was removed) answers `pack: null` with the list, so the web can offer another bank.
  'GET /api/rectify/pack': /*@m11*/async ({ query }, req) => {
    const active = await activePackRow(req.app, uid(req));
    const ref = query.ref ?? (active ? refOf(active) : undefined);
    return {
      pack: ref ? loadQuestionPack(req.app, ref) : null,
      installed: rectificationRows(req.app)
        .filter((r) => r.enabled)
        .map((r) => ({ ref: refOf(r), active: r === active })),
    };
  },
} satisfies Partial<Handlers>;

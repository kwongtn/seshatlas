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

// Keyed on the loaded pack, which is a new object after every install (`PackRegistry.reload`), so an updated pack is rebuilt and a stale one never served.
const built = new WeakMap<object, QuestionPack | null>();

/** Installed `rectification` packs in registry order (id ascending, newest version first). */
const rectificationRows = (app: AppContext): Row[] =>
  app.packs.ofKind('method').filter((r) => r.loaded.manifest.adapter === 'rectification');

/**
 * The pack new cases use: the person's choice (`method_packs.active.rectification`) if installed and enabled, else the built-in
 * `rectification-default`, else the first enabled pack (ADR-0045; core's `BUILTIN_PACK_ID` has no entry for this adapter, so the rule is spelled here).
 */
export function activePackRow(app: AppContext, userId: string): Row | undefined {
  const rows = rectificationRows(app).filter((r) => r.enabled);
  const chosen = activeMethodPacks(app, userId).rectification;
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
  'GET /api/rectify/pack': ({ query }, req) => {
    const active = activePackRow(req.app, uid(req));
    const ref = query.ref ?? (active ? refOf(active) : undefined);
    return {
      pack: ref ? loadQuestionPack(req.app, ref) : null,
      installed: rectificationRows(req.app)
        .filter((r) => r.enabled)
        .map((r) => ({ ref: refOf(r), active: r === active })),
    };
  },
} satisfies Partial<Handlers>;

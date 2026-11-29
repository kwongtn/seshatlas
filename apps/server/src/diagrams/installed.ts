// The installed diagram packs (CP-3, ADR-0134): the method packs with `adapter: chart-diagram`, compiled once per loaded object. Instance-wide
// (a pack belongs to the data directory, not to a user), so nothing here takes a user id. The export route, the list routes and the import
// review all ask here, so one pack is always judged the same way: enabled, the newest version of its id, and clean under the loader.
import { readFileSync } from 'node:fs';
import {
  type DiagramPackSummary,
  getProvider,
  type LoadedMethod,
  normalizePackPath,
} from '@seshatlas/core';
import {
  type DiagramPack,
  diagramPackSummary,
  type PackKindId,
  parseChartDiagram,
  parsePackKind,
} from '@seshatlas/core/chartviz';
import { outlineMissing } from '@seshatlas/core/chartviz/outlines';
import type { AppContext } from '../context.js';
import { safeJoin } from '../fs.js';
import type { Installed, PackRow } from '../packs/registry.js';

export interface InstalledDiagram {
  /** The method pack's id. */
  id: string;
  version: string;
  /** `sha256:...`, `packChecksum` of the installed files (the form of `ChartRef.pack.hash`). */
  hash: string;
  row: Installed<LoadedMethod>;
  pack: DiagramPack;
  summary: DiagramPackSummary;
  /** The text of the pack's `data:` files, keyed as the manifest writes them (`./diagram.yaml`, `./art.yaml`, `./samples/x.json`). */
  files: Record<string, string>;
}

export type DiagramLookup =
  | { ok: true; found: InstalledDiagram; name: string }
  | { ok: false; reason: 'not_installed' | 'disabled' | 'invalid' | 'incompatible' };

/**
 * The characters that neither outlined variant (SC, TC) can draw: a credit line must print the same in a zh-CN, en or zh-TW file, so a
 * pack's attribution is checked against both. The server hands this to the loader and to the import review.
 */
export function diagramOutlineMissing(): (text: string) => string[] {
  return (text) => [...new Set([...outlineMissing(text, 'sc'), ...outlineMissing(text, 'tc')])];
}

/** The version of a provider's payload in this build (`requires.provider_version` of a pack must equal it); undefined for an unknown id. */
export const providerVersionOf = (provider: string): string | undefined =>
  getProvider(provider)?.version;

const isDiagramRow = (r: PackRow): r is Installed<LoadedMethod> =>
  r.kind === 'method' && (r as Installed<LoadedMethod>).loaded.manifest.adapter === 'chart-diagram';

type Compiled = { pack: DiagramPack; files: Record<string, string> };
const compiledOf = new WeakMap<object, Compiled | null>();

/** The pack's own files as text, from its install directory. Null when one cannot be read (the pack then counts as invalid). */
function readFiles(app: AppContext, row: Installed<LoadedMethod>): Record<string, string> | null {
  const files: Record<string, string> = {};
  try {
    for (const ref of Object.keys(row.loaded.data)) {
      const rel = normalizePackPath(ref);
      if (!rel) return null;
      files[ref] = readFileSync(safeJoin(app.paths.data, row.dir, rel), 'utf8');
    }
  } catch {
    return null;
  }
  return files;
}

/** Parsed once per loaded object (the registry makes a new one after every install). Null: it does not parse clean, or its files are gone. */
function compile(app: AppContext, row: Installed<LoadedMethod>): Compiled | null {
  const known = compiledOf.get(row.loaded);
  if (known !== undefined) return known;
  const r = parseChartDiagram(row.loaded.data, {
    packId: row.pack_id,
    outlineMissing: diagramOutlineMissing(),
  });
  const files = r.pack ? readFiles(app, row) : null;
  const out = r.pack && files ? { pack: r.pack, files } : null;
  compiledOf.set(row.loaded, out);
  return out;
}

/** True when an enabled guide pack names this method pack among its `targets` (the (i) buttons of the pack's `term` ids then have text). */
export function diagramHasGuide(app: AppContext, packId: string): boolean {
  return app.packs
    .ofKind('guide')
    .some(
      (g) =>
        g.enabled && g.loaded.manifest.targets?.some((t) => t.kind === 'method' && t.id === packId),
    );
}

function installedOf(app: AppContext, row: Installed<LoadedMethod>): InstalledDiagram | null {
  const c = compile(app, row);
  if (!c) return null;
  return {
    id: row.pack_id,
    version: row.version,
    hash: row.checksum,
    row,
    pack: c.pack,
    files: c.files,
    summary: diagramPackSummary(c.pack, {
      id: row.pack_id,
      version: row.version,
      installedAt: row.installed_at,
      enabled: row.enabled,
      hasGuide: diagramHasGuide(app, row.pack_id),
    }),
  };
}

/** Every enabled diagram pack, the newest version of each id, that parses clean. The order of the registry (id ascending). */
export function installedDiagrams(app: AppContext): InstalledDiagram[] {
  return app.packs
    .all()
    .filter(
      (r): r is Installed<LoadedMethod> => isDiagramRow(r) && r.enabled && app.packs.isLatest(r),
    )
    .flatMap((r) => installedOf(app, r) ?? []);
}

/** One installed, enabled, valid diagram pack by id (the newest version) or `id@version`; undefined for anything else. */
export function installedDiagram(app: AppContext, idOrRef: string): InstalledDiagram | undefined {
  const row = app.packs.resolve('method', idOrRef);
  return row?.enabled && isDiagramRow(row) ? (installedOf(app, row) ?? undefined) : undefined;
}

/**
 * The pack that draws a pack kind, or the one reason it cannot (never another picture): `not_installed` (no diagram pack of that id, or it
 * does not draw that kind), `disabled` (installed, every version off), `invalid` (the newest enabled version no longer parses clean) and
 * `incompatible` (it was written for another version of its provider's payload than the one the build has, or the build lacks the provider).
 */
export function resolveDiagramKind(
  app: AppContext,
  kind: PackKindId,
  providerVersionOf: (provider: string) => string | undefined,
): DiagramLookup {
  const parts = parsePackKind(kind);
  const rows = app.packs.all().filter((r): r is Installed<LoadedMethod> => isDiagramRow(r));
  const own = parts ? rows.filter((r) => r.pack_id === parts.packId) : [];
  if (!parts || own.length === 0) return { ok: false, reason: 'not_installed' };
  const row = own.find((r) => r.enabled);
  if (!row) return { ok: false, reason: 'disabled' };
  const found = installedOf(app, row);
  if (!found) return { ok: false, reason: 'invalid' };
  if (found.pack.kind !== parts.name) return { ok: false, reason: 'not_installed' };
  if (providerVersionOf(found.pack.provider) !== found.pack.providerVersion)
    return { ok: false, reason: 'incompatible' };
  return { ok: true, found, name: parts.name };
}

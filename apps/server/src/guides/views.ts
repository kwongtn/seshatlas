// Guide responses (SPEC §6.10, ADR-0079) built from installed guide packs. Guide text is reference content;
// nothing here is reachable from a bundle, an export or MCP (a test keeps it so).
import {
  activeGuide,
  defaultGuide,
  type GuideInput,
  type GuideSummary,
  guideReviewCounts,
  type LoadedGuide,
  resolveI18nDisplay,
} from '@seshatlas/core';
import type { Installed } from '../packs/registry.js';
import { refOf } from '../packs/registry.js';
import { i18nObject } from '../packs/views.js';
import type { ServerGuide } from './registry.js';

const ownLocale = (g: LoadedGuide) => g.manifest.locales[0] ?? 'en';

export const guideName = (row: Installed<LoadedGuide>, chain: readonly string[]) =>
  resolveI18nDisplay(row.loaded.manifest.name, chain, ownLocale(row.loaded)) ?? row.pack_id;

export function guideSummary(
  g: ServerGuide,
  scopeGuides: readonly ServerGuide[],
  chosen: string | undefined,
  chain: readonly string[],
): GuideSummary {
  const { row } = g;
  const m = row.loaded.manifest;
  const dl = ownLocale(row.loaded);
  const union = (lists: Iterable<string>[]) => new Set(lists.flatMap((l) => [...l])).size;
  return {
    ref: refOf(row),
    id: row.pack_id,
    version: row.version,
    name: guideName(row, chain),
    name_i18n: i18nObject(m.name, dl),
    description: resolveI18nDisplay(m.description, chain, dl) ?? null,
    source: row.source,
    builtin: g.builtin,
    enabled: row.enabled,
    latest: true,
    license_spdx: m.license.spdx,
    scope: m.scope,
    namespaces: m.namespaces ?? [m.scope],
    locales: m.locales,
    targets: (m.targets ?? []).map((t) => ({
      kind: t.kind,
      id: t.id,
      ...(t.range !== undefined ? { range: t.range } : {}),
    })),
    has: {
      terms: row.loaded.terms.map((f) => f.locale),
      background: row.loaded.background.map((f) => f.locale),
    },
    counts: {
      terms: union(row.loaded.terms.map((f) => Object.keys(f.terms))),
      entries: union(row.loaded.background.map((f) => f.entries.map((e) => e.id))),
    },
    review: guideReviewCounts(row.loaded),
    active: activeGuide(scopeGuides, chosen)?.id === g.id,
    default: defaultGuide(scopeGuides)?.id === g.id,
  };
}

/** A guide as the merge reads it. */
export function guideInput(g: ServerGuide, chain: readonly string[]): GuideInput {
  return {
    id: g.id,
    version: g.row.version,
    name: guideName(g.row, chain),
    builtin: g.builtin,
    locales: g.row.loaded.manifest.locales,
    terms: g.row.loaded.terms,
    background: g.row.loaded.background,
  };
}

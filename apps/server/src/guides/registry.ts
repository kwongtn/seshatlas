// Guide packs as the server sees them (SPEC §6.10, ADR-0079): the newest enabled version of each installed guide,
// grouped by scope, and the person's choice per scope. The choosing itself is core's (`activeGuide`, `answeringGuides`).
import { answeringGuides, type GuideChoice, type LoadedGuide, sortScopes } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import type { Installed } from '../packs/registry.js';
import { settingsDoc } from '../settings/store.js';

export interface ServerGuide extends GuideChoice {
  row: Installed<LoadedGuide>;
  scope: string;
}

const toServerGuide = (row: Installed<LoadedGuide>): ServerGuide => ({
  id: row.pack_id,
  builtin: row.source === 'builtin',
  enabled: row.enabled,
  row,
  scope: row.loaded.manifest.scope,
});

/** The newest enabled version of every installed guide, in registry order (id ascending). */
export function currentGuides(app: AppContext): ServerGuide[] {
  return app.packs
    .ofKind('guide')
    .filter((r) => r.enabled && app.packs.isLatest(r))
    .map(toServerGuide);
}

export function guidesOfScope(app: AppContext, scope: string): ServerGuide[] {
  return currentGuides(app).filter((g) => g.scope === scope);
}

/** The person's `guide_packs.active`, as stored. */
export async function chosenGuides(
  app: AppContext,
  userId: string | null,
): Promise<Record<string, string>> {
  return (await settingsDoc(app, userId)).guide_packs?.active ?? {};
}

/** The guides that answer for a scope, in order: the active guide, then the built-in guide. */
export async function answering(
  app: AppContext,
  userId: string | null,
  scope: string,
): Promise<ServerGuide[]> {
  return answeringGuides(guidesOfScope(app, scope), (await chosenGuides(app, userId))[scope]);
}

/** Every scope with at least one enabled guide, built-in scopes first. */
export function guideScopes(app: AppContext): string[] {
  return sortScopes(currentGuides(app).map((g) => g.scope));
}

// How the scopes an app can hold are grouped and worded for the person (ADR-0022, SPEC 11.1). Which scopes
// exist, and how risky each is, come from the server (`ScopeInfo`); this file only knows how to word them.
import type { GrantableScope, ScopeInfo, ScopeRisk } from '@seshatlas/core';

export type ScopeGroup = 'read' | 'people' | 'write';

export const GROUP_OF: Record<GrantableScope, ScopeGroup> = {
  'packs:read': 'read',
  'readings:read': 'read',
  'context:read': 'read',
  'stats:read': 'read',
  'entities:read': 'people',
  'entities:read_sensitive': 'people',
  'interpretations:write': 'write',
};

const ORDER: ScopeGroup[] = ['read', 'people', 'write'];

/** A scope as the pickers receive it: the id, and its risk when the server said. */
export type ScopeLike = Pick<ScopeInfo, 'scope'> & { risk?: ScopeRisk | undefined };

/** The select key used in the catalogs (ICU names cannot hold a colon). */
export const scopeKey = (scope: string) => scope.replace(':', '_');

/** The scopes in the order of the groups, grouped; empty groups are left out. */
export function groupScopes<T extends { scope: GrantableScope }>(
  items: readonly T[],
): { group: ScopeGroup; items: T[] }[] {
  return ORDER.map((group) => ({
    group,
    items: items.filter((i) => GROUP_OF[i.scope] === group),
  })).filter((g) => g.items.length > 0);
}

/** True for the scopes that reach private details or write (marked in the lists). */
export const isPrivate = (scope: GrantableScope) => scope === 'entities:read_sensitive';
export const isWrite = (scope: GrantableScope) => scope === 'interpretations:write';

const RANK: Record<ScopeRisk, number> = { low: 0, medium: 1, high: 2 };

/** A scope without a stated risk is treated as medium, never as harmless. */
export const riskOf = (s: ScopeLike): ScopeRisk => s.risk ?? 'medium';

/** Low and medium first, the high-risk ones last (the catalogue order is kept inside each). */
export const byRisk = <T extends ScopeLike>(items: readonly T[]): T[] =>
  [...items].sort((a, b) => RANK[riskOf(a)] - RANK[riskOf(b)]);

/** The highest risk among scopes (low for none). */
export const highestRisk = (items: readonly ScopeLike[]): ScopeRisk =>
  items.reduce<ScopeRisk>((m, s) => (RANK[riskOf(s)] > RANK[m] ? riskOf(s) : m), 'low');

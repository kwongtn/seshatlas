// Scope text for the consent screen and scope parsing (SPEC §11.2). The labels are generated here from
// the fixed table, never from anything a client sent.
import {
  GRANTABLE_SCOPES,
  type GrantableScope,
  type McpScope,
  type ScopeInfo,
  type ScopeRisk,
} from '@seshatlas/core';

const RISK: Record<GrantableScope, ScopeRisk> = {
  'packs:read': 'low',
  'context:read': 'low',
  'readings:read': 'medium',
  'entities:read': 'medium',
  'stats:read': 'medium',
  'entities:read_sensitive': 'high',
  'interpretations:write': 'high',
};

const TABLE: Record<GrantableScope, Omit<ScopeInfo, 'scope' | 'risk' | 'description_key'>> = {
  'packs:read': {
    label: 'Read your decks, spreads and the meanings you use for each card',
    sensitive: false,
    write: false,
  },
  'readings:read': {
    label:
      'Read your readings, the interpretations you accepted, your follow-ups and open predictions, and build context bundles',
    sensitive: false,
    write: false,
  },
  'entities:read': {
    label: 'Read the people, places and projects you recorded (names, aliases, short summaries)',
    sensitive: false,
    write: false,
  },
  'entities:read_sensitive': {
    label: 'Also read their birth data, stories and gender',
    sensitive: true,
    write: false,
  },
  'context:read': {
    label: 'Look up moon phase and lunar-calendar facts for a date',
    sensitive: false,
    write: false,
  },
  'stats:read': { label: 'Read your statistics', sensitive: false, write: false },
  'interpretations:write': {
    label:
      'Propose interpretations. They wait in your pending queue and count for nothing until you accept them',
    sensitive: false,
    write: true,
  },
};

export const SCOPE_INFOS: readonly ScopeInfo[] = GRANTABLE_SCOPES.map((scope) => ({
  scope,
  ...TABLE[scope],
  risk: RISK[scope],
  description_key: `permission.${scope.replace(':', '.')}`,
}));

export const riskOf = (scope: GrantableScope): ScopeRisk => RISK[scope];
const ORDER: Record<ScopeRisk, number> = { low: 0, medium: 1, high: 2 };
/** The highest risk among scopes (low for an empty list). */
export const highestRisk = (scopes: readonly GrantableScope[]): ScopeRisk =>
  scopes.reduce<ScopeRisk>((m, s) => (ORDER[RISK[s]] > ORDER[m] ? RISK[s] : m), 'low');

const GRANTABLE = new Set<string>(GRANTABLE_SCOPES);
export const isGrantable = (s: string): s is GrantableScope => GRANTABLE.has(s);

export function scopeInfos(scopes: readonly string[]): ScopeInfo[] {
  return SCOPE_INFOS.filter((i) => scopes.includes(i.scope));
}

/** RFC 6749 section 3.3: a space-delimited list. `unknown` lists tokens this server cannot grant. */
export function parseScopeParam(raw: string | undefined | null): {
  scopes: GrantableScope[];
  unknown: string[];
} {
  const tokens = [...new Set((raw ?? '').split(' ').filter(Boolean))];
  const scopes = tokens.filter(isGrantable);
  return { scopes, unknown: tokens.filter((t) => !isGrantable(t)) };
}

/** Scope strings stored in JSON columns, narrowed to what this server knows. */
export const knownScopes = (stored: readonly string[]): GrantableScope[] =>
  stored.filter(isGrantable);

/** A token's scopes are capped by what the client may still hold. */
export const intersect = (a: readonly string[], b: readonly string[]): McpScope[] =>
  knownScopes(a).filter((s) => b.includes(s));

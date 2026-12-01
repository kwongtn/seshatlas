// Which guide answers for a scope (SPEC §6.10, "One active guide per scope" and "Which guide answers"). The same
// shape as the method pack choice (ADR-0045): the person's `guide_packs.active[scope]`, else the built-in guide
// of the scope, else the first enabled one. Pure: the server and the tests ask it, nothing else decides.

/** The scopes the app's own guides use (SPEC §6.10); any other lowercase id is a custom scope. */
export const BUILTIN_GUIDE_SCOPES: readonly string[] = [
  'app',
  'tarot',
  'lenormand',
  'runes',
  'playing-cards',
  'iching',
  'ziwei',
  'bazi',
  'western-astrology',
  'mesoamerican',
  'feng-shui',
  'vedic',
  'numerology',
  'hebrew',
  'kp',
  'human-design',
  'spreads',
];

/** Built-in scopes in their order, then custom scopes alphabetically. */
export function sortScopes(scopes: Iterable<string>): string[] {
  const rank = (s: string) => {
    const i = BUILTIN_GUIDE_SCOPES.indexOf(s);
    return i < 0 ? BUILTIN_GUIDE_SCOPES.length : i;
  };
  return [...new Set(scopes)].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
}

/** What the choice needs to know about an installed guide; `guides` come in registry order (id ascending). */
export interface GuideChoice {
  id: string;
  builtin: boolean;
  enabled: boolean;
}

/** The built-in guide of a scope if there is one, else the first enabled guide. */
export function defaultGuide<T extends GuideChoice>(scopeGuides: readonly T[]): T | undefined {
  const on = scopeGuides.filter((g) => g.enabled);
  return on.find((g) => g.builtin) ?? on[0];
}

/** The guide the person chose for the scope if it is installed and enabled, else the default. */
export function activeGuide<T extends GuideChoice>(
  scopeGuides: readonly T[],
  chosen?: string | null,
): T | undefined {
  return (
    (chosen ? scopeGuides.find((g) => g.enabled && g.id === chosen) : undefined) ??
    defaultGuide(scopeGuides)
  );
}

/**
 * The guides that may answer, in order: the active guide, then the built-in guide of the scope when it is
 * another one. A term or entry target is looked up in each in turn; the first that has it supplies it.
 */
export function answeringGuides<T extends GuideChoice>(
  scopeGuides: readonly T[],
  chosen?: string | null,
): T[] {
  const first = activeGuide(scopeGuides, chosen);
  const builtin = scopeGuides.find((g) => g.enabled && g.builtin);
  return first ? (builtin && builtin !== first ? [first, builtin] : [first]) : [];
}

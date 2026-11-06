// The person's own wording laid over pack names (ADR-0043). Precedence is pack < overlay < personal annotation: a
// personal name for a locale replaces the pack's name for that locale and nothing else, so the locale chain keeps
// choosing the language exactly as before. Pure; the server builds the index from the user's annotation rows.
import { sameLocale } from '../i18n/i18n.js';
import type { I18N } from '../packs/types.js';

export type NameKind = 'card' | 'deck' | 'spread' | 'position' | 'hexagram' | 'trigram' | 'method';

export interface NameEntry {
  kind: NameKind;
  pack_id: string;
  ref: string;
  /** null = every language: it counts for the first language of the chain unless a language-specific name matches. */
  locale: string | null;
  name: string;
}

/**
 * A name is one line: a newline in it would start a heading or a list in the text sent to a model (a hostile mirror
 * file can carry one). Line breaks and other control characters become one space; bidi overrides and embeddings
 * (which reorder what a person reads) go. ZWNJ, ZWJ and the direction marks stay, other scripts need them.
 */
export const oneLineName = (s: string) =>
  s
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();

const keyOf = (kind: string, packId: string, ref: string) => `${kind}\u0000${packId}\u0000${ref}`;

export class PersonalNames {
  private readonly byTarget = new Map<string, NameEntry[]>();

  constructor(entries: Iterable<NameEntry> = []) {
    for (const raw of entries) {
      const e = { ...raw, name: oneLineName(raw.name) };
      if (!e.name) continue;
      const k = keyOf(e.kind, e.pack_id, e.ref);
      this.byTarget.set(k, [...(this.byTarget.get(k) ?? []), e]);
    }
  }

  /**
   * `value` with the personal names for this target laid over it; `value` itself (same object) when there are none.
   * A plain string is the text of `fallbackLocale` (the pack's default language).
   */
  apply(
    kind: NameKind,
    packId: string,
    ref: string,
    value: I18N | undefined,
    chain: readonly string[],
    fallbackLocale?: string,
  ): I18N | undefined {
    const list = this.byTarget.get(keyOf(kind, packId, ref));
    if (!list) return value;
    const out: Record<string, string> =
      typeof value === 'string' ? { [fallbackLocale ?? 'en']: value } : { ...value };
    for (const e of list) if (e.locale !== null) out[e.locale] = e.name;
    const any = list.find((e) => e.locale === null);
    const first = chain[0] ?? fallbackLocale ?? 'en';
    if (any && !list.some((e) => e.locale !== null && sameLocale(e.locale, first)))
      out[first] = any.name;
    return out;
  }

  get empty(): boolean {
    return this.byTarget.size === 0;
  }

  /** Every personal name there is (the bundle redacts these strings as text the person typed). */
  values(): Set<string> {
    return new Set([...this.byTarget.values()].flat().map((e) => e.name));
  }

  /** Every personal name of one pack as stable text, for cache validators. */
  signature(packId: string): string {
    return [...this.byTarget.values()]
      .flat()
      .filter((e) => e.pack_id === packId)
      .map((e) => `${e.kind}|${e.ref}|${e.locale ?? ''}|${e.name}`)
      .sort()
      .join('\n');
  }

  /** Every personal name of one target, in every language (for search). */
  all(kind: NameKind, packId: string, ref: string): string[] {
    return (this.byTarget.get(keyOf(kind, packId, ref)) ?? []).map((e) => e.name);
  }
}

export const NO_NAMES = new PersonalNames();

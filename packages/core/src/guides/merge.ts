// The scope-merged view of guide text (SPEC §6.10, "Which guide answers"): for one scope and a locale chain, each
// term id and each entry target is answered by the first guide that has it (the active guide, then the built-in),
// in the best locale of that guide. A Simplified text is converted for a reader of zh-TW (ADR-0044); a zh-TW file
// wins when the guide has one. Pure: the server calls it and hands the web one answer, the web never merges.
import { needsTraditional, rankLocales, toDisplayText } from '../i18n/i18n.js';
import type {
  GuideBackgroundFile,
  GuideEntry,
  GuideReview,
  GuideSource,
  GuideTerm,
  GuideTermsFile,
} from '../packs/types.js';

/** One guide as the merge reads it (the server builds it from an installed guide pack). */
export interface GuideInput {
  id: string;
  version: string;
  name: string;
  builtin: boolean;
  /** Locales in the manifest's order; the first is the guide's own language. */
  locales: readonly string[];
  terms: readonly GuideTermsFile[];
  background: readonly GuideBackgroundFile[];
}

/** Which guide supplied a text, and in which language (named in the interface: "From the guide: ..."). */
export interface GuideFrom {
  guide: string;
  version: string;
  name: string;
  builtin: boolean;
  /** The locale of the file the text was read from. */
  locale: string;
  /** True when a Simplified text was converted for a Traditional reader. */
  converted?: true;
}

export interface MergedTerm {
  term: string;
  short: string;
  body?: string;
  aliases: string[];
  see: string[];
  sources: GuideSource[];
  review?: GuideReview;
  from: GuideFrom;
}

export interface MergedEntry {
  id: string;
  target: GuideEntry['target'];
  title: string;
  kind: GuideEntry['kind'];
  certainty: GuideEntry['certainty'];
  body: string;
  sources: GuideSource[];
  review?: GuideReview;
  from: GuideFrom;
}

export interface MergedScope {
  terms: Record<string, MergedTerm>;
  background: MergedEntry[];
}

/** The stable key of an entry target: `deck:<id>`, `card:<deck>/<key>`, `position:<spread>/<key>`, ... */
export function targetKey(t: GuideEntry['target']): string {
  switch (t.kind) {
    case 'card':
      return `card:${t.deck}/${t.key}`;
    case 'position':
      return `position:${t.spread}/${t.key}`;
    default:
      return `${t.kind}:${t.id}`;
  }
}

const rankedFiles = <F extends { locale: string }>(
  files: readonly F[],
  chain: readonly string[],
  own: string | undefined,
): F[] =>
  rankLocales(
    files.map((f) => f.locale),
    chain,
    own,
  ).flatMap((l) => files.filter((f) => f.locale === l));

export function mergeGuides(guides: readonly GuideInput[], chain: readonly string[]): MergedScope {
  const terms: Record<string, MergedTerm> = {};
  const background: MergedEntry[] = [];
  const claimed = new Set<string>();
  for (const g of guides) {
    const from = (locale: string): GuideFrom => ({
      guide: g.id,
      version: g.version,
      name: g.name,
      builtin: g.builtin,
      locale,
      ...(needsTraditional(locale, chain) ? { converted: true as const } : {}),
    });
    const show = (text: string, locale: string) => toDisplayText(text, locale, chain);
    const own = g.locales[0];

    for (const file of rankedFiles(g.terms, chain, own)) {
      for (const [id, t] of Object.entries(file.terms)) {
        if (Object.hasOwn(terms, id)) continue;
        terms[id] = mergedTerm(t, from(file.locale), show);
      }
    }

    // Entries: best locale per entry id inside the guide, then one guide per target.
    const seen = new Set<string>();
    const byTarget = new Map<string, MergedEntry[]>();
    for (const file of rankedFiles(g.background, chain, own)) {
      for (const e of file.entries) {
        if (seen.has(e.id)) continue;
        seen.add(e.id);
        const key = targetKey(e.target);
        const list = byTarget.get(key) ?? [];
        list.push({
          id: e.id,
          target: e.target,
          title: show(e.title, file.locale),
          kind: e.kind,
          certainty: e.certainty,
          body: show(e.body, file.locale),
          sources: e.sources,
          ...(e.review ? { review: e.review } : {}),
          from: from(file.locale),
        });
        byTarget.set(key, list);
      }
    }
    for (const [key, list] of byTarget) {
      if (claimed.has(key)) continue;
      claimed.add(key);
      background.push(...list);
    }
  }
  return { terms, background };
}

function mergedTerm(
  t: GuideTerm,
  from: GuideFrom,
  show: (text: string, locale: string) => string,
): MergedTerm {
  const l = from.locale;
  return {
    term: show(t.term, l),
    short: show(t.short, l),
    ...(t.body !== undefined ? { body: show(t.body, l) } : {}),
    aliases: (t.aliases ?? []).map((a) => show(a, l)),
    see: t.see ?? [],
    sources: t.sources ?? [],
    ...(t.review ? { review: t.review } : {}),
    from,
  };
}

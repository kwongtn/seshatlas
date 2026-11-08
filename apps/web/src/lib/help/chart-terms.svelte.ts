// Chart pictures in Beginner mode (ADR-0083): which of the terms a scene carries a guide can explain. The scene is the source (its
// distinct `term`s, `sceneTerms` in core), never the DOM. With the mode off, or in the print view (`on` false), nothing is requested:
// no guide list, no scope view, no catalog area. With it on, the guide of each term's namespace is asked for through the same
// store as an (i) (`guides.ensure`: the list once, one view per scope), and only terms that RESOLVE are returned, so a picture
// whose guide is not installed shows no (i), no legend and no dead end. A term no guide defines falls back to its GROUP term (ADR-0085,
// `chartTermFallback`): the lookup is made here, never in a scene, and the entry carries the group's own text.
import { chartTermFallback, type Scene, sceneTerms, termNamespace } from '@seshatlas/core/chartviz';
import { i18n } from '../i18n/index.svelte.js';
import { beginner } from './beginner.svelte.js';
import { guides } from './guides.svelte.js';
import { type ResolvedTerm, resolveTerm } from './resolve.js';

export type ExplainedTerm = ResolvedTerm & {
  /** The id whose text this is: the term the picture carries, or its group term when no guide defines the term itself (ADR-0085). */
  id: string;
  /** The term the picture carries. Equal to `id` unless the text is its group's. */
  carried: string;
};

/** Call while a component is initialised. `on` is read reactively. */
export function chartTerms(scene: () => Scene, on: () => boolean) {
  const used = $derived(on() ? sceneTerms(scene()) : []);
  $effect(() => {
    if (!on() || !beginner.on || used.length === 0) return;
    beginner.ensure().catch(() => {});
    void guides.stamp; // a choice or an import in Settings: ask again
    // The scope follows the namespace, so one term of each namespace is enough to load the guide that serves it. A term a guide
    // does not define is asked for under its group's namespace too: the group may live in another guide.
    const asked = new Set<string>();
    for (const id of used.flatMap((u) => [u, chartTermFallback(u)])) {
      if (id === undefined) continue;
      const ns = termNamespace(id);
      if (asked.has(ns)) continue;
      asked.add(ns);
      guides.ensure(id, i18n.locale).catch(() => {});
    }
  });
  /** Each used term with the text that explains it: its own, else its group's (ADR-0085); a term with neither is absent. */
  const byTerm = $derived.by((): Map<string, ExplainedTerm> => {
    const out = new Map<string, ExplainedTerm>();
    if (!on() || !beginner.on || !beginner.ready) return out;
    for (const carried of used) {
      const own = resolveTerm(carried, i18n.locale);
      if (own) {
        out.set(carried, { id: carried, carried, ...own });
        continue;
      }
      const group = chartTermFallback(carried);
      const found = group === undefined ? undefined : resolveTerm(group, i18n.locale);
      if (group !== undefined && found) out.set(carried, { id: group, carried, ...found });
    }
    return out;
  });
  /** One entry per resolved term, in the order of the picture: a group term used by many marks is listed once, with the first. */
  const explained = $derived.by((): ExplainedTerm[] => {
    const seen = new Set<string>();
    return [...byTerm.values()].filter((e) => !seen.has(e.id) && seen.add(e.id));
  });
  return {
    /** Every distinct term of the scene, in the order of the picture. */
    get used(): string[] {
      return used;
    },
    /** The texts the picture can show, each once (the legend). */
    get explained(): ExplainedTerm[] {
      return explained;
    },
    /** The text for one term the scene carries (the (i) of a mark), or undefined when neither it nor its group has one. */
    of(term: string): ExplainedTerm | undefined {
      return byTerm.get(term);
    },
  };
}

// Chart pictures in Beginner mode (ADR-0083): which of the terms a scene carries a guide can explain. The scene is the source (its
// distinct `term`s, `sceneTerms` in core), never the DOM. With the mode off, or in the print view (`on` false), nothing is requested:
// no guide list, no scope view, no catalog area. With it on, the guide of each term's namespace is asked for through the same
// store as an (i) (`guides.ensure`: the list once, one view per scope), and only terms that RESOLVE are returned, so a picture
// whose guide is not installed shows no (i), no legend and no dead end.
import { type Scene, sceneTerms, termNamespace } from '@seshatlas/core/chartviz';
import { i18n } from '../i18n/index.svelte.js';
import { beginner } from './beginner.svelte.js';
import { guides } from './guides.svelte.js';
import { type ResolvedTerm, resolveTerm } from './resolve.js';

export type ExplainedTerm = ResolvedTerm & { id: string };

/** Call while a component is initialised. `on` is read reactively. */
export function chartTerms(scene: () => Scene, on: () => boolean) {
  const used = $derived(on() ? sceneTerms(scene()) : []);
  $effect(() => {
    if (!on() || !beginner.on || used.length === 0) return;
    beginner.ensure().catch(() => {});
    void guides.stamp; // a choice or an import in Settings: ask again
    // The scope follows the namespace, so one term of each namespace is enough to load the guide that serves it.
    const asked = new Set<string>();
    for (const id of used) {
      const ns = termNamespace(id);
      if (asked.has(ns)) continue;
      asked.add(ns);
      guides.ensure(id, i18n.locale).catch(() => {});
    }
  });
  const explained = $derived.by((): ExplainedTerm[] => {
    if (!on() || !beginner.on || !beginner.ready) return [];
    return used.flatMap((id) => {
      const found = resolveTerm(id, i18n.locale);
      return found ? [{ id, ...found }] : [];
    });
  });
  return {
    /** Every distinct term of the scene, in the order of the picture. */
    get used(): string[] {
      return used;
    },
    /** The ones a guide explains now, in the same order. */
    get explained(): ExplainedTerm[] {
      return explained;
    },
  };
}

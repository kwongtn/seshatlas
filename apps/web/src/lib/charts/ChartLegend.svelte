<script lang="ts">
  // "What do these symbols mean?" (ADR-0083, plan m8-beginner-mode.md 3.3 rule 5): in a dense chart the (i) becomes ONE legend. A button
  // opens a disclosure whose content is real text (not a tooltip): the terms this chart uses that a guide explains, grouped by kind, each
  // with its `short` text and a deep link to the Glossary. It is built from the scene's own terms (chartTerms), never from the DOM, and
  // it only shows terms that resolve: nothing to open means nothing is drawn. It never says what a symbol means for a person (P2): the
  // guide text defines the word, and the footer says so.
  import { CHART_TERM_NAMESPACES, termNamespace } from '@seshatlas/core/chartviz';
  import Button from '../components/Button.svelte';
  import type { ExplainedTerm } from '../help/chart-terms.svelte.js';
  import { type MessageKey, t } from '../i18n/index.svelte.js';

  let { items }: { items: readonly ExplainedTerm[] } = $props();
  const uid = $props.id();
  let open = $state(false);

  // The kinds in the order of the closed list (the chart's own order inside a kind); a namespace the list does not know goes last. A group
  // term (ADR-0085) sits under the kind of the first mark that uses it ("Heavenly stems" holds the entry for 天干), once however many marks do.
  const groups = $derived.by(() => {
    const order = [
      ...new Set([...CHART_TERM_NAMESPACES, ...items.map((i) => termNamespace(i.carried))]),
    ];
    return order
      .map((ns) => {
        const key = `help.chart.group.${ns}` as MessageKey;
        const name = t(key);
        return {
          ns,
          label: name === key ? ns : name,
          items: items.filter((i) => termNamespace(i.carried) === ns),
        };
      })
      .filter((g) => g.items.length > 0);
  });
  const from = $derived([...new Set(items.map((i) => i.from))]);
</script>

{#if items.length}
  <div class="legend" data-chart-legend>
    <Button
      size="sm"
      variant="secondary"
      aria-expanded={open}
      aria-controls="{uid}-panel"
      onclick={() => (open = !open)}>{t('help.chart.legend')}</Button
    >
    <div class="panel" id="{uid}-panel" hidden={!open}>
      {#each groups as g (g.ns)}
        <div role="group" aria-labelledby="{uid}-{g.ns}">
          <p class="group" id="{uid}-{g.ns}">{g.label}</p>
          <dl>
            {#each g.items as it (it.id)}
              <dt>
                {#if it.glossary}<a href={it.glossary} lang={it.lang}>{it.term}</a>{:else}<span lang={it.lang}>{it.term}</span>{/if}
              </dt>
              <dd lang={it.lang}>{it.short}</dd>
            {/each}
          </dl>
        </div>
      {/each}
      <p class="foot">{from.map((f) => t('help.from', { from: f })).join(' ')} {t('help.footer.chart')}</p>
    </div>
  </div>
{/if}

<style>
  .legend {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-2);
    min-width: 0;
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    max-width: 44rem;
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    font-size: var(--fs-sm);
    line-height: var(--lh-body);
    overflow-wrap: anywhere;
  }
  .panel[hidden] {
    display: none;
  }
  .group {
    margin: 0 0 var(--sp-1);
    font-weight: var(--fw-semibold);
  }
  dl {
    display: grid;
    gap: var(--sp-1) var(--sp-3);
    grid-template-columns: minmax(6rem, max-content) 1fr;
    margin: 0;
  }
  dt {
    font-weight: var(--fw-medium);
  }
  dd {
    margin: 0;
  }
  dt a {
    display: inline-flex;
    align-items: center;
    min-height: 24px;
    color: var(--c-accent);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .foot {
    margin: 0;
    padding-top: var(--sp-2);
    border-top: 1px solid var(--c-line);
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
  }
  /* A phone has no room for two columns: the word, then its text under it. */
  @media (max-width: 39.999rem) {
    dl {
      grid-template-columns: 1fr;
    }
    dd {
      margin-bottom: var(--sp-2);
    }
  }
  @media (pointer: coarse) {
    dt a {
      min-height: 44px;
    }
  }
  @media print {
    .legend {
      display: none;
    }
  }
</style>

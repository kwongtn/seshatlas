<script lang="ts">
  // "Pictures from imported packs" (CP phase 3, ADR-0134 items 5 and 7): the ONE section the chart page adds under a provider's chart, for
  // the diagram-pack pictures the person chose in Settings (`chart_diagrams`) whose pack draws this provider. Installing a pack adds
  // nothing here; only a chosen kind does, and with none chosen the section is not in the page and nothing is asked of the server.
  // Each picture is a DiagramPackFigure, which reads its own pack. A chosen kind that no installed pack draws has no provider to be
  // shown under, so it is the Settings picker's to say (it lists what the person chose).
  import type { EntityConsentState, EntityView } from '@seshatlas/core';
  import DiagramPackFigure from './DiagramPackFigure.svelte';
  import { chosenKinds, diagramPacks } from './diagram-packs.svelte.js';
  import type { ChartProvider } from './language.js';
  import { chartLang, chartT } from './language.js';

  let {
    provider,
    payload,
    providerVersion,
    asOf,
    entity,
    consent,
    onsaved,
  }: {
    /** The tab this section stands under. */
    provider: ChartProvider;
    payload: unknown;
    providerVersion: string | null;
    asOf: string;
    entity: EntityView;
    consent: EntityConsentState;
    onsaved?: (() => void) | undefined;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  // No `$props.id()` here: this component is in every tab, and an id taken while nothing is shown would renumber the ids of the dialogs below it.

  const kinds = $derived(
    chosenKinds().filter((k) => diagramPacks.kindOf(k)?.summary.provider === provider),
  );
</script>

{#if kinds.length > 0}
  <section class="dps" lang={lang()} aria-label={t('charts.dp.title')}>
    <h3>{t('charts.dp.title')}</h3>
    <p class="meta">{t('charts.dp.lead')}</p>
    {#each kinds as kind (kind)}
      <DiagramPackFigure {kind} {payload} {providerVersion} {asOf} {entity} {consent} {onsaved} />
    {/each}
  </section>
{/if}

<style>
  .dps {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
    padding-top: var(--sp-4);
    border-top: 1px solid var(--c-line);
  }
  h3 {
    margin: 0;
    font-size: var(--fs-md);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>

<script lang="ts">
  // "From: Deck · Base meanings · en · Your notes" under one field of a resolved meaning.
  import type { ResolvedMeaningView } from '@seshatlas/core';
  import Badge from '../components/Badge.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { fieldLayers, layerLabel, type MeaningField } from './meaning.js';

  interface Props {
    meaning: ResolvedMeaningView;
    field: MeaningField;
  }
  let { meaning, field }: Props = $props();
  const layers = $derived(fieldLayers(meaning, field));
</script>

{#if layers.length}
  <p class="prov">
    <span class="meta">{t('browse.meaning.source')}</span>
    {#each layers as layer (`${layer.kind}:${layer.id}`)}
      {#if layer.kind === 'personal'}
        <Badge tone="accent" icon="edit">{layerLabel(layer)}</Badge>
      {:else}
        <Badge>{layerLabel(layer)}</Badge>
      {/if}
    {/each}
  </p>
{/if}

<style>
  .prov {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1);
    margin-top: var(--sp-1);
  }
</style>

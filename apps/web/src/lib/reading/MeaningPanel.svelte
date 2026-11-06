<script lang="ts">
  // A placed card's resolved meaning (SPEC §5.7) with where each field came from. Loaded when opened.
  import type { ResolvedMeaningView } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Provenance from '../browse/Provenance.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { t } from '../i18n/index.svelte.js';

  interface Props {
    deckRef: string;
    cardKey: string;
    orientation: string;
    spreadId?: string | null | undefined;
    positionKey?: string | null | undefined;
  }
  let { deckRef, cardKey, orientation, spreadId, positionKey }: Props = $props();

  let meaning = $state.raw<ResolvedMeaningView | null>(null);
  let error = $state<unknown>(null);
  let attempt = $state(0);

  $effect(() => {
    attempt;
    const ctrl = new AbortController();
    error = null;
    call('GET /api/decks/:ref/meanings/:card_key', {
      params: { ref: deckRef, card_key: cardKey },
      query: {
        orientation,
        ...(spreadId && positionKey ? { spread: spreadId, position: positionKey } : {}),
      },
      signal: ctrl.signal,
    }).then(
      (m) => {
        meaning = m;
      },
      (e) => {
        if (!ctrl.signal.aborted) error = e;
      },
    );
    return () => ctrl.abort();
  });
</script>

<div class="meaning">
  {#if error}
    <ErrorState {error} compact onretry={() => attempt++} />
  {:else if !meaning}
    <Skeleton lines={3} />
  {:else}
    {#if meaning.keywords.length}
      <div>
        <p class="kw">{meaning.keywords.join(' · ')}</p>
        <Provenance {meaning} field="keywords" />
      </div>
    {/if}
    {#if meaning.orientation_text}
      <div>
        <p>{meaning.orientation_text}</p>
        <Provenance {meaning} field="orientation_text" />
      </div>
    {/if}
    {#if meaning.position_text}
      <div>
        <p class="pos"><span class="meta">{t('detail.inThisPosition')}</span> {meaning.position_text}</p>
        <Provenance {meaning} field="position_text" />
      </div>
    {/if}
    {#if meaning.text}
      <div>
        <p class="general">{meaning.text}</p>
        <Provenance {meaning} field="text" />
      </div>
    {/if}
    {#each meaning.notes as note, i (i)}
      <p class="note">{note.text}</p>
    {/each}
    {#if !meaning.keywords.length && !meaning.text && !meaning.orientation_text}
      <p class="meta">{t('detail.noMeaning')}</p>
    {/if}
  {/if}
</div>

<style>
  .meaning {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    max-width: var(--measure);
    font-size: var(--fs-sm);
  }
  .kw {
    font-family: var(--font-serif);
    font-size: var(--fs-md);
  }
  .general {
    color: var(--c-ink-muted);
  }
  .note {
    padding-inline-start: var(--sp-3);
    border-inline-start: 2px solid var(--c-accent);
  }
</style>

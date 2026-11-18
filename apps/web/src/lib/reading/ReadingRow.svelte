<script lang="ts">
  // One reading in a list (Home, Timeline, Search, Card page): when, what was asked, which cards.
  import type { ReadingSummary } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import Badge from '../components/Badge.svelte';
  import Highlight from '../components/Highlight.svelte';
  import { formatWhen, loadArea, t } from '../i18n/index.svelte.js';

  interface Props {
    reading: ReadingSummary;
    /** Heading level of the question inside the list's own heading structure. */
    level?: 2 | 3 | 4;
  }
  let { reading, level = 3 }: Props = $props();

  const title = $derived(
    reading.question.trim() ||
      (reading.kind === 'daily_draw' ? t('reading.dailyTitle') : t('reading.noQuestion')),
  );
  const cards = $derived(
    reading.cards.filter((c) => c.role === 'position' || reading.cards.length <= 3),
  );
  // The Session badge's word lives in its own area; only a list that shows a session asks for it.
  $effect(() => {
    if (reading.kind === 'session') void loadArea('professionalSession').catch(() => {});
  });
</script>

<article class="row">
  <a class="link" href={resolve('/readings/[id]', { id: reading.id })}>
    <span class="when meta">
      <time datetime={reading.occurred_at}>{formatWhen(reading.occurred_at, reading.tz, { dateStyle: 'medium', timeStyle: 'short' })}</time>
      {#if reading.spread}<span aria-hidden="true">·</span> <span>{reading.spread.name}</span>{/if}
    </span>
    <svelte:element this={`h${level}`} class="q serif">{title}</svelte:element>
  </a>
  {#if reading.snippet && reading.snippet.field !== 'question'}
    <p class="snippet"><Highlight text={reading.snippet.text} ranges={reading.snippet.highlights} /></p>
  {/if}
  {#if cards.length}
    <ul class="cards" aria-label={t('reading.cards')}>
      {#each cards.slice(0, 10) as c (c.placement_id)}
        <li>
          <span class="card-name">{c.name}</span>{#if c.orientation_key !== 'upright' && c.orientation_label}<span class="orient">, {c.orientation_label}</span>{/if}
        </li>
      {/each}
      {#if cards.length > 10}<li class="more">{t('reading.moreCards', { count: cards.length - 10 })}</li>{/if}
    </ul>
  {/if}
  <div class="badges">
    {#if reading.kind === 'daily_draw'}<Badge icon="sun">{t('reading.kind.daily_draw')}</Badge>{/if}
    {#if reading.kind === 'session'}<Badge icon="users">{t('professionalSession.badge')}</Badge>{/if}
    {#if reading.method !== 'tarot'}<Badge>{t('wizard.method.name', { method: reading.method })}</Badge>{/if}
    {#if reading.status === 'incomplete'}<Badge tone="warning">{t('reading.incomplete')}</Badge>{/if}
    {#if reading.photo_count}<Badge icon="camera">{t('reading.photos', { count: reading.photo_count })}</Badge>{/if}
    {#if reading.interpretation_count}<Badge icon="chat">{t('reading.interpretations', { count: reading.interpretation_count })}</Badge>{/if}
    {#if reading.open_prediction_count}<Badge icon="loop" tone="accent">{t('reading.openPredictions', { count: reading.open_prediction_count })}</Badge>{/if}
    {#each reading.tags.slice(0, 4) as tag (tag)}<Badge icon="tag">{tag}</Badge>{/each}
  </div>
</article>

<style>
  .row {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4) 0;
    border-bottom: 1px solid var(--c-line);
  }
  .link {
    display: flex;
    flex-direction: column;
    gap: 2px;
    color: inherit;
    text-decoration: none;
  }
  /* The whole row is the link's target area; inner text stays selectable. */
  .link::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: var(--r-md);
  }
  .link:focus-visible {
    outline: none;
  }
  .link:focus-visible::after {
    outline: 2px solid var(--c-accent);
    outline-offset: 2px;
  }
  .row:hover .q {
    color: var(--c-accent-strong);
  }
  .q {
    margin: 0;
    font-size: var(--fs-md);
    line-height: var(--lh-snug);
    overflow-wrap: anywhere;
  }
  .when {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
  .snippet {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .cards {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--sp-1);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .cards li:not(:last-child)::after {
    content: ' ·';
  }
  .card-name {
    font-family: var(--font-serif);
    color: var(--c-ink);
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
  .badges:empty {
    display: none;
  }
</style>

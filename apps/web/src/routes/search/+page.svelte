<script lang="ts">
  // Search (SPEC §8.5): one field over readings, cards and tags. The query lives in `?q=` (written
  // 200 ms after typing stops, replacing the history entry); a newer query aborts the older request.

  import { untrack } from 'svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import { timelineHref } from '#lib/browse/filters.js';
  import { cardHref } from '#lib/browse/links.js';
  import Chip from '#lib/components/Chip.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import ReadingRow from '#lib/reading/ReadingRow.svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  const DEBOUNCE_MS = 200;
  const q = $derived((page.url.searchParams.get('q') ?? '').trim().slice(0, 200));
  let text = $state(untrack(() => q));
  let input = $state<HTMLInputElement>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    input?.focus();
  });

  // Back/forward (or a link) changed the query: show it in the field.
  $effect(() => {
    const next = q;
    untrack(() => {
      if (next !== text.trim()) text = next;
    });
  });

  $effect(() => () => clearTimeout(timer));

  function oninput() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const next = text.trim();
      if (next === q) return;
      void goto(next ? resolve(`/search?q=${encodeURIComponent(next)}`) : resolve('/search'), {
        replace: true,
        reset: false,
      });
    }, DEBOUNCE_MS);
  }

  const results = resource((signal) =>
    q ? call('GET /api/search', { query: { q, limit: 10 }, signal }) : Promise.resolve(null),
  );
  const data = $derived(q ? results.data : null);
  const empty = $derived(
    !!data && data.readings.items.length === 0 && data.cards.length === 0 && data.tags.length === 0,
  );
</script>

<Page title={t('browse.search.title')} width="normal">
  <form class="field" role="search" onsubmit={(e) => e.preventDefault()}>
    <TextInput
      bind:element={input}
      bind:value={text}
      {oninput}
      type="search"
      label={t('browse.search.label')}
      help="app:search-words"
      hint={t('browse.search.hint')}
      maxlength={200}
      autocomplete="off"
      enterkeyhint="search"
    />
  </form>

  <span class="visually-hidden" role="status">
    {#if data}{t('browse.search.summary', { readings: data.readings.items.length, cards: data.cards.length, tags: data.tags.length })}{/if}
  </span>

  {#if !q}
    <EmptyState title={t('browse.search.idle')} body={t('browse.search.idleBody')} icon="search" />
  {:else if results.error}
    <ErrorState error={results.error} onretry={results.retry} />
  {:else if !data}
    <Skeleton lines={5} />
  {:else if empty}
    <EmptyState title={t('browse.search.none', { q })} body={t('browse.search.noneBody')} icon="search" />
  {:else}
    <div class="results" aria-busy={results.loading}>
      {#if data.readings.items.length}
        <section aria-labelledby="sr-readings">
          <h2 id="sr-readings" class="section-h">{t('browse.search.readings')}</h2>
          {#each data.readings.items as reading (reading.id)}<ReadingRow {reading} level={3} />{/each}
          <p class="more">
            <a href={timelineHref({ q }, 'relevance')}>
              {t('browse.search.moreReadings')}<Icon name="chevron-right" size={16} />
            </a>
          </p>
        </section>
      {/if}
      {#if data.cards.length}
        <section aria-labelledby="sr-cards">
          <h2 id="sr-cards" class="section-h">{t('browse.search.cards')}</h2>
          <ul class="cards">
            {#each data.cards as hit (`${hit.deck.ref}/${hit.card_ref}`)}
              <li>
                <a class="card" href={cardHref(hit.canonical ?? hit.card_ref, { deck: hit.deck.ref })}>
                  {#if hit.thumb_url}
                    <img src={hit.thumb_url} alt="" width="40" height="69" loading="lazy" />
                  {:else}
                    <span class="thumb" aria-hidden="true"><Icon name="card" size={20} /></span>
                  {/if}
                  <span class="card-text">
                    <span class="serif name">{hit.name}</span>
                    <span class="meta">{hit.deck.name}</span>
                  </span>
                </a>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      {#if data.tags.length}
        <section aria-labelledby="sr-tags">
          <h2 id="sr-tags" class="section-h">{t('browse.search.tags')}</h2>
          <ul class="cluster plain">
            {#each data.tags as tag (tag.name)}
              <li><Chip href={timelineHref({ tags: [tag.name] })} icon="tag" label={t('browse.search.tagCount', { tag: tag.name, count: tag.count })} /></li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>
  {/if}
</Page>

<style>
  .field {
    margin-bottom: var(--sp-5);
  }
  .results {
    display: flex;
    flex-direction: column;
    gap: var(--sp-6);
  }
  .results[aria-busy='true'] {
    opacity: 0.7;
  }
  .section-h {
    font-size: var(--fs-lg);
    margin-bottom: var(--sp-1);
  }
  .more {
    margin-top: var(--sp-3);
  }
  .more a {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    min-height: var(--tap);
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: var(--sp-2);
    margin: var(--sp-2) 0 0;
    padding: 0;
    list-style: none;
  }
  .card {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: var(--tap);
    padding: var(--sp-2);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    color: inherit;
    text-decoration: none;
  }
  .card:hover {
    border-color: var(--c-ink-muted);
  }
  .card img,
  .thumb {
    flex: none;
    width: 40px;
    height: 69px;
    border-radius: var(--r-sm);
    object-fit: cover;
  }
  .thumb {
    display: grid;
    place-items: center;
    background: var(--c-card-stock);
    color: var(--c-ink-muted);
  }
  .card-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    overflow-wrap: anywhere;
  }
  .plain {
    margin: var(--sp-2) 0 0;
    padding: 0;
    list-style: none;
  }
</style>

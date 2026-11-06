<script lang="ts">
  // Statistics (SPEC §5.14, §8.5): what was recorded, counted by the server for the filter in the URL
  // query. While a new filter loads, the previous results stay (dimmed) and a polite status says so.
  import type { DeckDetail } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Button from '#lib/components/Button.svelte';
  import Chip from '#lib/components/Chip.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import { entityNames } from '#lib/mentions/names.svelte.js';
  import { settings } from '#lib/settings.svelte.js';
  import { namesFrom } from '#lib/stats/format.js';
  import {
    isFiltered,
    readStatsQuery,
    type StatsParams,
    statsChips,
    statsHref,
  } from '#lib/stats/query.js';
  import StatsDashboard from '#lib/stats/StatsDashboard.svelte';
  import StatsFilters from '#lib/stats/StatsFilters.svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  void settings.load().catch(() => {});

  const tz = $derived(settings.current?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const query = $derived(readStatsQuery(new URLSearchParams(page.url.search)));
  const filtered = $derived(isFiltered(query));

  // The name of an "asked for" entity in the address, for its chip.
  $effect(() => {
    const id = query.querent;
    if (id && id !== 'self' && id !== 'anonymous') void entityNames.load([id]);
  });

  const stats = resource((signal) => call('GET /api/stats', { query, signal }));
  const decks = resource((signal) => call('GET /api/decks', { signal }));
  // May answer 503 until the server has tags; the filter then takes typed tags only.
  const tags = resource((signal) => call('GET /api/tags', { signal }));

  // Card, orientation and suit names of the decks in the result, each deck fetched once per visit.
  const detailCache = new Map<string, Promise<DeckDetail | null>>();
  const deckIds = $derived([
    ...new Set([
      ...(stats.data?.card_frequency.groups.flatMap((g) => g.deck_ids) ?? []),
      ...(stats.data?.orientation.map((o) => o.deck_id) ?? []),
    ]),
  ]);
  const details = resource(() =>
    Promise.all(
      deckIds.map((id) => {
        let p = detailCache.get(id);
        if (!p) {
          p = call('GET /api/decks/:ref', { params: { ref: id } }).catch(() => null);
          detailCache.set(id, p);
        }
        return p;
      }),
    ),
  );
  const names = $derived(namesFrom(decks.data ?? [], details.data ?? []));

  const chips = $derived(
    statsChips(query, {
      tz,
      deck: names.deck,
      card: names.card,
      entity: (id) => entityNames.get(id)?.name,
    }),
  );
  const updating = $derived(stats.loading && stats.data !== undefined);

  let panelOpen = $state(false);

  function show(next: StatsParams) {
    return goto(statsHref(next), { reset: false });
  }

  async function removeChip(next: StatsParams) {
    await show(next);
    await tick();
    document.getElementById('stats-filters')?.focus();
  }
</script>

<Page title={t('stats.title')} lead={t('stats.lead')} width="wide">
  {#snippet actions()}
    <Button id="stats-filters" icon="sliders" onclick={() => (panelOpen = true)}>
      {chips.length ? t('browse.filter.openCount', { count: chips.length }) : t('browse.filter.open')}
    </Button>
  {/snippet}

  {#if chips.length}
    <section class="band" aria-labelledby="active-h">
      <h2 id="active-h" class="band-h">{t('browse.filter.active')}</h2>
      <ul class="cluster plain">
        {#each chips as chip (chip.id)}
          <li><Chip label={chip.label} onremove={() => removeChip(chip.without)} /></li>
        {/each}
        <li><Button size="sm" variant="ghost" href={resolve('/stats')}>{t('browse.filter.clearAll')}</Button></li>
      </ul>
    </section>
  {/if}

  <p class="status" class:on={updating} role="status">{updating ? t('stats.updating') : ''}</p>

  {#if stats.data}
    {#if stats.error}<ErrorState error={stats.error} onretry={stats.retry} compact />{/if}
    <div class="results" class:dim={updating} aria-busy={updating}>
      {#if stats.data.readings === 0}
        <EmptyState
          title={t('stats.empty.title')}
          body={filtered ? t('stats.empty.bodyFiltered') : t('stats.empty.body')}
          icon="chart"
        >
          {#snippet actions()}
            {#if filtered}<Button href={resolve('/stats')}>{t('browse.filter.clearAll')}</Button>{/if}
            <Button variant="primary" icon="plus" href={resolve('/readings/new')}>{t('nav.new')}</Button>
          {/snippet}
        </EmptyState>
      {:else}
        <StatsDashboard result={stats.data} {names} providers={settings.current?.providers ?? []} />
      {/if}
    </div>
  {:else if stats.error}
    <ErrorState error={stats.error} onretry={stats.retry} />
  {:else}
    <div class="skeletons">
      <div class="surface sk"><Skeleton height="1.75rem" width="40%" /><Skeleton height="5rem" label={false} /></div>
      {#each [12, 8, 10] as h, i (i)}
        <div class="surface sk">
          <Skeleton height="1.75rem" width="50%" label={false} />
          <Skeleton lines={2} label={false} />
          <Skeleton height="{h}rem" label={false} />
        </div>
      {/each}
    </div>
  {/if}
</Page>

<StatsFilters
  bind:open={panelOpen}
  {query}
  {tz}
  decks={decks.data}
  tags={tags.data}
  tagsFailed={!!tags.error}
  onapply={(next) => show(next)}
/>

<style>
  .band {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
    margin-bottom: var(--sp-4);
  }
  .band-h {
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  .plain {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .status {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .status.on {
    margin-bottom: var(--sp-3);
    padding: var(--sp-2) var(--sp-3);
    border-inline-start: 3px solid var(--c-accent);
    background: var(--c-paper-raised);
    border-radius: var(--r-sm);
  }
  .results {
    transition: opacity var(--dur-2) var(--ease-out);
  }
  .dim {
    opacity: 0.7;
  }
  .skeletons {
    display: flex;
    flex-direction: column;
    gap: var(--sp-6);
  }
  .sk {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: var(--sp-5) var(--sp-4);
  }
</style>

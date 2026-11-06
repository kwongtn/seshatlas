<script lang="ts">
  // A paginated list of readings: the first page from the screen's loader, more pages on demand
  // ("Load more", `next_cursor`). Optionally grouped by month, each reading dated in its own zone.
  import { type ReadingSummary, wallClock } from '@seshatlas/core';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import ReadingRow from '../reading/ReadingRow.svelte';

  interface ReadingPage {
    items: ReadingSummary[];
    next_cursor: string | null;
  }
  interface Props {
    first: ReadingPage;
    more: (cursor: string) => Promise<ReadingPage>;
    group?: boolean;
    /** Heading level of each reading (months take the level above). */
    level?: 2 | 3 | 4;
  }
  let { first, more, group = false, level = 3 }: Props = $props();

  // A new first page (another filter) starts the list over.
  let extra = $derived.by<ReadingSummary[]>(() => {
    void first;
    return [];
  });
  let cursor = $derived(first.next_cursor);
  let busy = $state(false);
  let failure = $state<unknown>(null);
  let announce = $state('');

  const items = $derived([...first.items, ...extra]);
  const months = $derived.by(() => {
    const out: { key: string; label: string; items: ReadingSummary[] }[] = [];
    for (const r of items) {
      const key = wallClock(r.occurred_at, r.tz).slice(0, 7);
      const last = out.at(-1);
      if (last?.key === key) last.items.push(r);
      else
        out.push({
          key,
          label: formatWhen(r.occurred_at, r.tz, { year: 'numeric', month: 'long' }),
          items: [r],
        });
    }
    return out;
  });
  const monthLevel = $derived(Math.max(2, level - 1));

  async function loadMore() {
    if (!cursor || busy) return;
    const base = first;
    busy = true;
    failure = null;
    try {
      const p = await more(cursor);
      if (base !== first) return;
      extra = [...extra, ...p.items];
      cursor = p.next_cursor;
      announce = t('browse.list.loaded', { count: p.items.length });
    } catch (e) {
      failure = e;
    } finally {
      busy = false;
    }
  }
</script>

{#if group}
  {#each months as m (m.key)}
    <section class="month">
      <svelte:element this={`h${monthLevel}`} class="month-h">{m.label}</svelte:element>
      {#each m.items as reading (reading.id)}<ReadingRow {reading} {level} />{/each}
    </section>
  {/each}
{:else}
  {#each items as reading (reading.id)}<ReadingRow {reading} {level} />{/each}
{/if}

<div class="more">
  {#if failure}<ErrorState error={failure} onretry={loadMore} compact />{/if}
  {#if cursor}
    <Button onclick={loadMore} loading={busy} icon="chevron-down">{t('common.loadMore')}</Button>
  {:else if items.length > 5}
    <p class="meta">{t('browse.list.end')}</p>
  {/if}
  <span class="visually-hidden" role="status">{announce}</span>
</div>

<style>
  .month + .month {
    margin-top: var(--sp-5);
  }
  .month-h {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: var(--sp-2) 0;
    border-bottom: 1px solid var(--c-line-strong);
    background: var(--c-paper);
    font-size: var(--fs-md);
    color: var(--c-ink-muted);
    letter-spacing: 0.02em;
  }
  .more {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-5) 0;
  }
</style>

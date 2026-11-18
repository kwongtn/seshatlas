<script lang="ts">
  // The per-client audit timeline on a client's page (M9 W3, docs/handoffs/m9-contracts.md section 8): what has been exported, read by a
  // connected app, reported, consented to or downloaded, newest first, a page at a time. Each line is a FIXED phrase the app writes from the
  // server's `summary` key; no reading text, name or note ever comes through. Only a reading is linked: a report's own page needs its
  // reading's id, which the timeline does not carry.
  import type { ClientAuditItem } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { call } from '../../api/client.svelte.js';
  import Button from '../../components/Button.svelte';
  import ErrorState from '../../components/ErrorState.svelte';
  import Skeleton from '../../components/Skeleton.svelte';
  import { formatWhen, loadArea, t } from '../../i18n/index.svelte.js';
  import { auditActor, auditPhrase } from './audit-phrases.js';

  /** `id` is the client's entity id; `tz` the zone the times are written in (the page's own). */
  let { id, tz }: { id: string; tz: string } = $props();
  const PAGE = 20;

  void loadArea('professionalReport').catch(() => {});
  const uid = $props.id();
  let items = $state.raw<ClientAuditItem[]>([]);
  let next = $state<string | null>(null);
  let loaded = $state(false);
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let generation = 0;

  async function load(cursor: string | null) {
    const mine = generation;
    busy = true;
    failure = null;
    try {
      const res = await call('GET /api/entities/:id/audit', {
        params: { id },
        query: cursor ? { cursor, limit: PAGE } : { limit: PAGE },
      });
      if (mine !== generation) return;
      items = cursor ? [...items, ...res.items] : res.items;
      next = res.next_cursor;
      loaded = true;
    } catch (error) {
      if (mine === generation) failure = error;
    } finally {
      if (mine === generation) busy = false;
    }
  }

  // A different client starts again from the newest line.
  $effect(() => {
    id;
    untrack(() => {
      generation++;
      items = [];
      next = null;
      loaded = false;
      void load(null);
    });
  });
</script>

<section class="audit" aria-labelledby="{uid}-h">
  <h2 id="{uid}-h">{t('professionalReport.audit.title')}</h2>
  <p class="meta">{t('professionalReport.audit.lead')}</p>

  {#if failure && !loaded}
    <ErrorState compact error={failure} onretry={() => load(null)} />
  {:else if !loaded}
    <div aria-busy="true"><Skeleton lines={3} /></div>
  {:else if items.length === 0}
    <p>{t('professionalReport.audit.empty')}</p>
  {:else}
    <ol class="log">
      {#each items as it, n (`${it.at}-${n}`)}
        <li>
          <time datetime={it.at}>{formatWhen(it.at, tz)}</time>
          <span>{auditPhrase(it.summary)}</span>
          <span class="meta">{auditActor(it.actor)}</span>
          {#if it.ref?.type === 'reading'}
            <a href={resolve('/readings/[id]', { id: it.ref.id })}>{t('professionalReport.audit.openReading')}</a>
          {/if}
        </li>
      {/each}
    </ol>
    {#if failure}<ErrorState compact error={failure} onretry={() => load(next)} />{/if}
    {#if next}
      <div>
        <Button loading={busy} onclick={() => load(next)}>{t('professionalReport.audit.more')}</Button>
      </div>
    {/if}
  {/if}
  <span class="visually-hidden" role="status">{busy && loaded ? t('professionalReport.audit.loading') : ''}</span>
</section>

<style>
  .audit {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .log {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .log li {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1) var(--sp-3);
    align-items: baseline;
  }
  .log a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
</style>

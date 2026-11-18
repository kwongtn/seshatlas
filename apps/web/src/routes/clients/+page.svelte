<script lang="ts">
  // The person's clients (M9, SPEC §13): who they are, where each one's consent stands and whether the consent text
  // changed since they accepted it. With Professional off it only says where to turn it on. A client's page holds the rest.

  import type { EntitySummary } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ConsentBadge from '#lib/entities/ConsentBadge.svelte';
  import { professionalOn } from '#lib/entities/entity.js';
  import { t } from '#lib/i18n/index.svelte.js';
  import RetentionBanner from '#lib/professional/lifecycle/RetentionBanner.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import { resolve } from '$app/paths';

  void settings.load().catch(() => {});
  const known = $derived(settings.current !== null);
  const enabled = $derived(professionalOn());

  const list = resource((signal) =>
    call('GET /api/entities', { query: { is_client: true, deleted: 'exclude' }, signal }),
  );
  let extra = $derived.by<EntitySummary[]>(() => {
    void list.data;
    return [];
  });
  let cursor = $derived(list.data?.next_cursor ?? null);
  const items = $derived([...(list.data?.items ?? []), ...extra]);
  let more = $state(false);
  let moreError = $state.raw<unknown>(null);

  async function loadMore() {
    if (!cursor || more) return;
    const base = list.data;
    more = true;
    moreError = null;
    try {
      const next = await call('GET /api/entities', {
        query: { is_client: true, deleted: 'exclude', cursor },
      });
      if (base !== list.data) return;
      const seen = new Set(items.map((e) => e.id));
      extra = [...extra, ...next.items.filter((e) => !seen.has(e.id))];
      cursor = next.next_cursor;
    } catch (e) {
      moreError = e;
    } finally {
      more = false;
    }
  }

  // Whether the consent text changed since a client accepted it lives on the person's consent state, not in the list: ask
  // for it, a few at a time, only for clients who agreed (a refusal or no consent cites no text). A failed ask shows no note.
  let changed = $state.raw(new Map<string, { from: number; to: number }>());
  const asked = new Set<string>();
  $effect(() => {
    if (!enabled) return;
    const ids = items
      .filter((e) => e.consent_status === 'granted' && !asked.has(e.id))
      .map((e) => e.id);
    for (const id of ids) asked.add(id);
    if (ids.length) untrack(() => void check(ids));
  });
  async function check(ids: string[]) {
    const queue = [...ids];
    const worker = async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        try {
          const { consent } = await call('GET /api/entities/:id', {
            params: { id },
            query: { limit: 1 },
          });
          const from = consent.history[0]?.text_version;
          const to = consent.current_text_version;
          if (consent.text_changed && from && to) changed = new Map(changed).set(id, { from, to });
        } catch {
          // no note for this one
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, ids.length) }, worker));
  }
</script>

<Page title={t('professional.clients.title')} lead={t('professional.clients.lead')} width="normal">
  {#snippet actions()}
    {#if enabled}
      <Button variant="primary" icon="plus" href={resolve('/entities/new?client=1')}>{t('professional.clients.new')}</Button>
    {/if}
  {/snippet}

  {#if known && !enabled}
    <EmptyState icon="lock" title={t('professional.clients.offTitle')} body={t('professional.clients.offBody')}>
      {#snippet actions()}
        <Button href="{resolve('/settings')}#professional">{t('professional.clients.offLink')}</Button>
      {/snippet}
    </EmptyState>
  {:else if list.error && !list.data}
    <ErrorState error={list.error} onretry={list.retry} />
  {:else if !known || !list.data}
    <div class="stack" aria-busy="true"><Skeleton lines={3} /><Skeleton lines={3} /></div>
  {:else if items.length === 0}
    <EmptyState icon="users" title={t('professional.clients.emptyTitle')} body={t('professional.clients.emptyBody')}>
      {#snippet actions()}
        <Button variant="primary" icon="plus" href={resolve('/entities/new?client=1')}>{t('professional.clients.new')}</Button>
      {/snippet}
    </EmptyState>
  {:else}
    <RetentionBanner />
    <h2 id="h-clients" class="visually-hidden">{t('professional.clients.results')}</h2>
    <span class="visually-hidden" role="status">{t('professional.clients.count', { count: items.length })}</span>
    <ul class="rows" aria-labelledby="h-clients">
      {#each items as e (e.id)}
        {@const c = changed.get(e.id)}
        <li class="row">
          <div class="main">
            <h3 class="name serif"><a href={resolve('/entities/[id]', { id: e.id })}>{e.name}</a></h3>
            {#if c}<p class="meta">{t('professional.clients.textChangedMeta', c)}</p>{/if}
          </div>
          <div class="side">
            <ConsentBadge status={e.consent_status} />
            {#if c}<Badge tone="warning" icon="alert">{t('professional.clients.textChanged')}</Badge>{/if}
          </div>
        </li>
      {/each}
    </ul>
    {#if cursor}
      <div class="more"><Button loading={more} onclick={loadMore}>{t('common.loadMore')}</Button></div>
    {/if}
    {#if moreError}<ErrorState error={moreError} onretry={loadMore} compact />{/if}
  {/if}
</Page>

<style>
  .rows {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--sp-2) var(--sp-4);
    padding: var(--sp-4) 0;
    border-bottom: 1px solid var(--c-line);
  }
  .row:first-child {
    border-top: 1px solid var(--c-line);
  }
  .main {
    flex: 1 1 16rem;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  .name {
    font-size: var(--fs-md);
  }
  .name a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
    color: var(--c-ink);
    text-decoration-color: var(--c-line-strong);
    overflow-wrap: anywhere;
  }
  .side {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  .more {
    display: flex;
    justify-content: center;
    padding: var(--sp-5) 0;
  }
</style>

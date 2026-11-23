<script lang="ts">
  // People and things (SPEC §5.9, §9): search, type and client filters and the trash, all kept in the
  // URL (`q` is written 250 ms after typing stops, replacing the history entry). Every row says where
  // the entity stands on consent; `missing` and `refused` block every export for a model.
  import type { EntitySummary } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Button from '#lib/components/Button.svelte';
  import Chip from '#lib/components/Chip.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Segmented from '#lib/components/Segmented.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import ConsentBadge from '#lib/entities/ConsentBadge.svelte';
  import EntityTransferImportDialog from '#lib/entities/EntityTransferImportDialog.svelte';
  import {
    ENTITY_TYPES,
    type EntityKind,
    type ListFilter,
    listQuery,
    listSearch,
    professionalOn,
    readListQuery,
  } from '#lib/entities/entity.js';
  import { errorMessage } from '#lib/errors.js';
  import { formatWhen, t } from '#lib/i18n/index.svelte.js';
  import { settings } from '#lib/settings.svelte.js';
  import { toasts } from '#lib/toast.svelte.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  const DEBOUNCE_MS = 250;
  void settings.load().catch(() => {});
  const tz = $derived(settings.current?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const filter = $derived(readListQuery(page.url.searchParams));
  const filtered = $derived(!!filter.q || filter.types.length > 0 || filter.clients);

  const list = resource((signal) =>
    call('GET /api/entities', { query: listQuery(filter), signal }),
  );
  // A new first page (another filter) starts the list over.
  let extra = $derived.by<EntitySummary[]>(() => {
    void list.data;
    return [];
  });
  let restored = $derived.by<string[]>(() => {
    void list.data;
    return [];
  });
  let cursor = $derived(list.data?.next_cursor ?? null);
  const items = $derived(
    [...(list.data?.items ?? []), ...extra].filter((e) => !restored.includes(e.id)),
  );
  let more = $state(false);
  let moreError = $state.raw<unknown>(null);
  let restoring = $state<string | null>(null);
  let importOpen = $state(false);

  function show(next: ListFilter, replace = false) {
    const qs = listSearch(next);
    return goto(qs ? resolve(`/entities?${qs}`) : resolve('/entities'), { replace, reset: false });
  }

  let text = $state(untrack(() => filter.q));
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Back/forward (or a link) changed the query: show it in the field.
  $effect(() => {
    const next = filter.q;
    untrack(() => {
      if (next !== text.trim()) text = next;
    });
  });
  $effect(() => () => clearTimeout(timer));

  function oninput() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const q = text.trim().slice(0, 200);
      if (q !== filter.q) void show({ ...filter, q }, true);
    }, DEBOUNCE_MS);
  }

  const toggleType = (type: EntityKind) =>
    show({
      ...filter,
      types: filter.types.includes(type)
        ? filter.types.filter((x) => x !== type)
        : [...filter.types, type],
    });

  function clearFilters() {
    text = '';
    void show({ q: '', types: [], clients: false, trash: filter.trash });
  }

  async function loadMore() {
    if (!cursor || more) return;
    const base = list.data;
    more = true;
    moreError = null;
    try {
      const next = await call('GET /api/entities', { query: { ...listQuery(filter), cursor } });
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

  async function restore(e: EntitySummary) {
    restoring = e.id;
    try {
      await call('POST /api/entities/:id/restore', { params: { id: e.id } });
      restored = [...restored, e.id];
      toasts.show(t('entities.page.restored', { name: e.name }), { tone: 'success' });
      document.getElementById('h-results')?.focus();
    } catch (err) {
      toasts.show(errorMessage(err), { tone: 'error' });
    } finally {
      restoring = null;
    }
  }
</script>

<Page title={t('entities.title')} lead={t('entities.list.lead')} width="normal">
  {#snippet actions()}
    {#if professionalOn()}
      <Button icon="users" href={resolve('/clients')}>{t('professional.clients.title')}</Button>
    {/if}
    <Button icon="upload" onclick={() => (importOpen = true)}>{t('entities.transfer.import.open')}</Button>
    <Button variant="primary" icon="plus" href={resolve('/entities/new')}>{t('entities.new')}</Button>
  {/snippet}

  <div class="filters">
    <form role="search" onsubmit={(e) => e.preventDefault()}>
      <TextInput
        bind:value={text}
        {oninput}
        type="search"
        label={t('entities.list.search')}
        hint={t('entities.list.searchHint')}
        maxlength={200}
        autocomplete="off"
        enterkeyhint="search"
      />
    </form>
    <div class="cluster" role="group" aria-label={t('entities.list.typeFilter')}>
      {#each ENTITY_TYPES as type (type)}
        <Chip label={t('entities.typePlural', { type })} pressed={filter.types.includes(type)} onclick={() => toggleType(type)} />
      {/each}
      <Chip label={t('entities.list.clientsOnly')} icon="users" pressed={filter.clients} onclick={() => show({ ...filter, clients: !filter.clients })} />
    </div>
    <Segmented
      label={t('entities.list.view')}
      size="sm"
      options={[
        { value: 'live', label: t('entities.list.viewLive') },
        { value: 'trash', label: t('entities.list.viewTrash'), icon: 'trash' },
      ]}
      value={filter.trash ? 'trash' : 'live'}
      onchange={(v) => show({ ...filter, trash: v === 'trash' })}
    />
  </div>

  <h2 id="h-results" class="visually-hidden" tabindex="-1">
    {filter.trash ? t('entities.list.trashResults') : t('entities.list.results')}
  </h2>
  <span class="visually-hidden" role="status">
    {#if list.data && !list.loading}{t('entities.list.summary', { count: items.length })}{/if}
  </span>

  {#if list.error && !list.data}
    <ErrorState error={list.error} onretry={list.retry} />
  {:else if !list.data}
    <div class="stack" aria-busy="true"><Skeleton lines={3} /><Skeleton lines={3} /><Skeleton lines={3} /></div>
  {:else if items.length === 0}
    {#if filtered}
      <EmptyState icon="search" title={t('entities.list.noMatch')} body={t('entities.list.noMatchBody')}>
        {#snippet actions()}<Button onclick={clearFilters}>{t('entities.list.clear')}</Button>{/snippet}
      </EmptyState>
    {:else if filter.trash}
      <EmptyState icon="trash" title={t('entities.list.trashEmpty')} body={t('entities.list.trashEmptyBody')} />
    {:else}
      <EmptyState icon="users" title={t('entities.list.emptyTitle')} body={t('entities.list.emptyBody')}>
        {#snippet actions()}
          <Button variant="primary" icon="plus" href={resolve('/entities/new')}>{t('entities.new')}</Button>
        {/snippet}
      </EmptyState>
    {/if}
  {:else}
    <ul class="rows" aria-labelledby="h-results">
      {#each items as e (e.id)}
        <li class="row">
          <div class="main">
            <h3 class="name serif"><a href={resolve('/entities/[id]', { id: e.id })}>{e.name}</a></h3>
            <p class="meta">
              {t('entities.type', { type: e.type })}{#if e.relationship}{' '}<span aria-hidden="true">·</span> {e.relationship}{/if}
            </p>
            {#if e.aliases.length}
              <p class="aliases">{t('entities.page.aliases', { aliases: e.aliases.join(', ') })}</p>
            {/if}
          </div>
          <div class="side">
            <ConsentBadge status={e.consent_status} />
            <p class="meta">{t('entities.list.counts', { stories: e.story_count, readings: e.reading_count })}</p>
            {#if filter.trash}
              {#if e.deleted_at}<p class="meta">{t('entities.list.deletedAt', { when: formatWhen(e.deleted_at, tz) })}</p>{/if}
              <Button size="sm" icon="undo" loading={restoring === e.id} aria-label={t('entities.list.restoreNamed', { name: e.name })} onclick={() => restore(e)}>
                {t('common.restore')}
              </Button>
            {/if}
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

<EntityTransferImportDialog bind:open={importOpen} onimported={list.retry} />

<style>
  .filters {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    margin-bottom: var(--sp-5);
  }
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
    flex: 1 1 18rem;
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
  .aliases {
    font-family: var(--font-serif);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .side {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-1);
  }
  @media (min-width: 40rem) {
    .side {
      align-items: flex-end;
      text-align: end;
    }
  }
  .more {
    display: flex;
    justify-content: center;
    padding: var(--sp-5) 0;
  }
</style>

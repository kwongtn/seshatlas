<script lang="ts">
  // Reverse engineer, Start (MRE.3 U1): what the tool can and cannot do in one paragraph, a form for a new case, and the saved cases with
  // a trash view (`?deleted=only`, like People). Moving a case to the trash is reversible (Undo, Restore); only the trash view can delete for
  // good, through a dialog that asks for the case's short id (U1b).

  import type { CaseSummary } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Segmented from '#lib/components/Segmented.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import { errorMessage } from '#lib/errors.js';
  import { t } from '#lib/i18n/index.svelte.js';
  import { entityNames } from '#lib/mentions/names.svelte.js';
  import CaseRow from '#lib/rectify/start/CaseRow.svelte';
  import NewCaseForm from '#lib/rectify/start/NewCaseForm.svelte';
  import PurgeCaseDialog from '#lib/rectify/start/PurgeCaseDialog.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import { toasts, toastUndo } from '#lib/toast.svelte.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  void settings.load().catch(() => {});
  const tz = $derived(settings.current?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const trash = $derived(page.url.searchParams.get('deleted') === 'only');

  const list = resource((signal) =>
    call('GET /api/rectify/cases', { query: { deleted: trash ? 'only' : 'exclude' }, signal }),
  );
  // A new first page (the other view) starts the list over.
  let extra = $derived.by<CaseSummary[]>(() => {
    void list.data;
    return [];
  });
  // Cases moved between the live list and the trash on this page; they leave the view they were in.
  let moved = $derived.by<string[]>(() => {
    void list.data;
    return [];
  });
  let cursor = $derived(list.data?.next_cursor ?? null);
  const items = $derived(
    [...(list.data?.items ?? []), ...extra].filter((c) => !moved.includes(c.id)),
  );
  let more = $state(false);
  let moreError = $state.raw<unknown>(null);
  let working = $state<string | null>(null);
  let purging = $state.raw<CaseSummary | null>(null);

  // The names of the linked people, in one request for the whole page.
  $effect(() => {
    const ids = items.flatMap((c) => (c.entity_id ? [c.entity_id] : []));
    untrack(() => void entityNames.load(ids));
  });

  async function loadMore() {
    if (!cursor || more) return;
    const base = list.data;
    more = true;
    moreError = null;
    try {
      const next = await call('GET /api/rectify/cases', {
        query: { deleted: trash ? 'only' : 'exclude', cursor },
      });
      if (base !== list.data) return;
      const seen = new Set(items.map((c) => c.id));
      extra = [...extra, ...next.items.filter((c) => !seen.has(c.id))];
      cursor = next.next_cursor;
    } catch (e) {
      moreError = e;
    } finally {
      more = false;
    }
  }

  const putBack = (id: string) => call('POST /api/rectify/cases/:id/restore', { params: { id } });

  async function act(c: CaseSummary) {
    working = c.id;
    try {
      if (trash) {
        await putBack(c.id);
        moved = [...moved, c.id];
        toasts.show(t('rectify.start.row.restored'), { tone: 'success' });
      } else {
        await call('DELETE /api/rectify/cases/:id', { params: { id: c.id } });
        moved = [...moved, c.id];
        toastUndo(t('rectify.start.row.trashed'), async () => {
          await putBack(c.id);
          moved = moved.filter((id) => id !== c.id);
        });
      }
      document.getElementById('rectify-results')?.focus();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      working = null;
    }
  }
</script>

<Page title={t('nav.rectify')} width="normal">
  <div data-screen="start">
    <p class="intro">{t('rectify.start.intro')}</p>

    <NewCaseForm />

    <section aria-labelledby="rectify-saved">
      <h2 id="rectify-saved">{t('rectify.start.list.title')}</h2>
      <div class="view">
        <Segmented
          label={t('rectify.start.list.view')}
          size="sm"
          options={[
            { value: 'live', label: t('rectify.start.list.viewLive') },
            { value: 'trash', label: t('rectify.start.list.viewTrash'), icon: 'trash' },
          ]}
          value={trash ? 'trash' : 'live'}
          onchange={(v) =>
            goto(v === 'trash' ? resolve('/rectify?deleted=only') : resolve('/rectify'), {
              replace: false,
              reset: false,
            })}
        />
      </div>
      {#if trash}<p class="note">{t('rectify.start.list.trashNote')}</p>{/if}

      <h3 id="rectify-results" class="visually-hidden" tabindex="-1">
        {trash ? t('rectify.start.list.trashResults') : t('rectify.start.list.results')}
      </h3>
      <span class="visually-hidden" role="status">
        {#if list.data && !list.loading}{t('rectify.start.list.count', { count: items.length })}{/if}
      </span>

      {#if list.error && !list.data}
        <ErrorState error={list.error} onretry={list.retry} />
      {:else if !list.data}
        <div class="stack" aria-busy="true"><Skeleton lines={3} /><Skeleton lines={3} /></div>
      {:else if items.length === 0}
        {#if trash}
          <EmptyState icon="trash" title={t('rectify.start.list.trashEmpty')} body={t('rectify.start.list.trashEmptyBody')} />
        {:else}
          <EmptyState icon="history" title={t('rectify.start.list.emptyTitle')} body={t('rectify.start.list.emptyBody')} />
        {/if}
      {:else}
        <ul class="rows" aria-labelledby="rectify-results">
          {#each items as c (c.id)}
            <CaseRow
              item={c}
              {tz}
              {trash}
              person={c.entity_id ? entityNames.get(c.entity_id)?.name : undefined}
              busy={working === c.id}
              onaction={() => act(c)}
              onpurge={() => (purging = c)}
            />
          {/each}
        </ul>
        {#if cursor}
          <div class="more"><Button loading={more} onclick={loadMore}>{t('common.loadMore')}</Button></div>
        {/if}
        {#if moreError}<ErrorState error={moreError} onretry={loadMore} compact />{/if}
      {/if}
    </section>
  </div>
</Page>

{#if purging}
  <PurgeCaseDialog
    item={purging}
    ongone={() => {
      if (purging) moved = [...moved, purging.id];
    }}
    onrestored={list.retry}
    onclose={() => {
      purging = null;
      document.getElementById('rectify-results')?.focus();
    }}
  />
{/if}

<style>
  .intro {
    max-width: 65ch;
    margin: 0;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .view {
    display: flex;
  }
  .note {
    margin: 0;
    color: var(--c-ink-muted);
  }
  .rows {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .more {
    display: flex;
    justify-content: center;
    padding: var(--sp-5) 0;
  }
</style>

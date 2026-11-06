<script lang="ts">
  // Trashed readings: restore, or delete forever with a typed confirmation.
  import type { ReadingSummary } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { errorMessage } from '../errors.js';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import ReadingRow from '../reading/ReadingRow.svelte';
  import { toasts } from '../toast.svelte.js';
  import PurgeDialog from './PurgeDialog.svelte';
  import { focusNear } from './save.svelte.js';

  let items = $state.raw<ReadingSummary[]>([]);
  let cursor = $state<string | null>(null);
  let more = $state(false);
  let moreError = $state.raw<unknown>(null);
  let restoring = $state<string | null>(null);
  let rowError = $state.raw<{ id: string; error: unknown } | null>(null);
  let purging = $state.raw<ReadingSummary | null>(null);
  let purgeOpen = $state(false);
  let purgedIndex = -1;
  let list = $state<HTMLUListElement>();

  const first = resource(async (signal) => {
    const page = await call('GET /api/readings', { query: { deleted: 'only' }, signal });
    items = page.items;
    cursor = page.next_cursor;
    return page;
  });

  const titleOf = (r: ReadingSummary) =>
    r.question.trim() ||
    (r.kind === 'daily_draw' ? t('reading.dailyTitle') : t('reading.noQuestion'));

  async function loadMore() {
    if (!cursor) return;
    more = true;
    moreError = null;
    try {
      const page = await call('GET /api/readings', { query: { deleted: 'only', cursor } });
      const seen = new Set(items.map((r) => r.id));
      items = [...items, ...page.items.filter((r) => !seen.has(r.id))];
      cursor = page.next_cursor;
    } catch (e) {
      moreError = e;
    } finally {
      more = false;
    }
  }

  function drop(id: string): number {
    const index = items.findIndex((r) => r.id === id);
    items = items.filter((r) => r.id !== id);
    return index;
  }

  async function restore(r: ReadingSummary) {
    restoring = r.id;
    rowError = null;
    try {
      await call('POST /api/readings/:id/restore', { params: { id: r.id } });
      const index = drop(r.id);
      toasts.show(t('settings.trash.restored', { title: titleOf(r) }), { tone: 'success' });
      void focusNear(list, '[data-restore]', index, document.getElementById('trash-h'));
    } catch (e) {
      rowError = { id: r.id, error: e };
    } finally {
      restoring = null;
    }
  }
</script>

<section class="trash" aria-labelledby="trash-h">
  <h2 id="trash-h" class="visually-hidden" tabindex="-1">{t('settings.trash.listLabel')}</h2>
  {#if first.loading}
    <Skeleton lines={6} />
  {:else if first.error}
    <ErrorState error={first.error} onretry={first.retry} />
  {:else if items.length === 0}
    <EmptyState icon="trash" title={t('settings.trash.emptyTitle')} body={t('settings.trash.emptyBody')} />
  {:else}
    <ul class="list" bind:this={list}>
      {#each items as r (r.id)}
        {@const title = titleOf(r)}
        <li>
          <ReadingRow reading={r} level={3} />
          {#if r.deleted_at}
            <p class="meta">{t('settings.trash.deletedAt', { when: formatWhen(r.deleted_at, r.tz) })}</p>
          {/if}
          <div class="cluster acts">
            <Button
              size="sm"
              icon="undo"
              data-restore
              loading={restoring === r.id}
              aria-label={t('settings.trash.restoreNamed', { title })}
              onclick={() => restore(r)}
            >
              {t('common.restore')}
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon="trash"
              data-purge
              aria-label={t('settings.trash.purgeNamed', { title })}
              onclick={() => {
                purging = r;
                purgeOpen = true;
              }}
            >
              {t('settings.trash.purge')}
            </Button>
          </div>
          {#if rowError?.id === r.id}<p class="error" role="alert">{errorMessage(rowError.error)}</p>{/if}
        </li>
      {/each}
    </ul>
    {#if cursor}
      <div class="more">
        <Button loading={more} onclick={loadMore}>{t('common.loadMore')}</Button>
      </div>
    {/if}
    {#if moreError}<ErrorState error={moreError} onretry={loadMore} compact />{/if}
  {/if}
</section>

{#if purging}
  {#key purging.id}
    <PurgeDialog
      bind:open={purgeOpen}
      reading={purging}
      title={titleOf(purging)}
      ongone={(id) => (purgedIndex = drop(id))}
      onclose={() => {
        if (purgedIndex >= 0) void focusNear(list, '[data-purge]', purgedIndex, document.getElementById('trash-h'));
        purgedIndex = -1;
      }}
    />
  {/key}
{/if}

<style>
  .list {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    padding-bottom: var(--sp-3);
    border-bottom: 1px solid var(--c-line);
  }
  /* The row's own bottom rule is replaced by the item's, below the buttons. */
  li :global(.row) {
    border-bottom: 0;
    padding-bottom: var(--sp-2);
  }
  .acts {
    margin-top: var(--sp-2);
  }
  .more {
    display: flex;
    justify-content: center;
    padding: var(--sp-5) 0;
  }
  .error {
    margin-top: var(--sp-2);
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>

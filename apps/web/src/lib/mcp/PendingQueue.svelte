<script lang="ts">
  // The pending queue (SPEC 8.6): what connected apps proposed, oldest first, waiting for the person.
  // Nothing here is on the record until it is accepted; this screen says so and does the accepting.
  import type { PendingItem as Item } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { call, session } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Page from '../components/Page.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import Tabs from '../components/Tabs.svelte';
  import { errorCode, errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import { focusNear } from '../settings/save.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import { appNames } from './apps.svelte.js';
  import Callout from './Callout.svelte';
  import Confirm from './Confirm.svelte';
  import PendingItem from './PendingItem.svelte';
  import PermissionRequests from './PermissionRequests.svelte';
  import { authorName, pendingForReading, readingLabel } from './pending.js';
  import { nameOr, plainName } from './text.js';

  type TabId = 'proposals' | 'requests';
  interface Props {
    /** Only items of this app (`?client=`), supported by the route itself. */
    client?: string | null;
    /** Only items for this reading (`?reading=`), picked from the queue here. */
    reading?: string | null;
    /** Which list is open (`?tab=requests`). */
    tab?: TabId;
    /** The person chose the other list. */
    ontab?: (tab: TabId) => void;
  }
  let { client = null, reading = null, tab = 'proposals', ontab }: Props = $props();
  let current = $state<TabId>(untrack(() => tab));
  // A link from the badge or the banner changes the address while this page is open.
  $effect(() => {
    current = tab;
  });

  interface Queue {
    items: Item[];
    next: string | null;
  }
  const queue = resource<Queue>(async (signal) => {
    if (reading)
      return { items: await pendingForReading(reading, signal, client ?? undefined), next: null };
    const page = await call('GET /api/pending', {
      query: { limit: 30, ...(client ? { client_id: client } : {}) },
      signal,
    });
    return { items: page.items, next: page.next_cursor };
  });
  void appNames.load().catch(() => {});

  const items = $derived(queue.data?.items ?? []);
  const filtered = $derived(!!client || !!reading);
  const clientName = $derived.by(() => {
    const n = client ? appNames.get(client) : undefined;
    return nameOr(n, t('mcp.appName.unknown'));
  });

  let more = $state(false);
  let moreError = $state.raw<unknown>(null);
  let list = $state<HTMLElement>();
  let rejecting = $state.raw<Item | null>(null);
  let rejectOpen = $state(false);
  let rejectBusy = $state(false);
  // Accepting is confirmed first (decision 15): what will happen is said before it does.
  let accepting = $state.raw<{ item: Item; edited: string | undefined } | null>(null);
  let acceptOpen = $state(false);
  let acceptBusy = $state(false);
  let acceptError = $state.raw<unknown>(null);

  function drop(id: string) {
    const q = queue.data;
    if (q) queue.set({ ...q, items: q.items.filter((i) => i.id !== id) });
    void session.refreshPending();
  }

  async function settle(index: number) {
    await focusNear(list, 'article h2', index, document.getElementById('pending-h'));
  }

  async function loadMore() {
    const q = queue.data;
    if (!q?.next || more) return;
    more = true;
    moreError = null;
    try {
      const page = await call('GET /api/pending', {
        query: { limit: 30, cursor: q.next, ...(client ? { client_id: client } : {}) },
      });
      queue.set({ items: [...q.items, ...page.items], next: page.next_cursor });
    } catch (e) {
      moreError = e;
    } finally {
      more = false;
    }
  }

  function askToAccept(item: Item, edited?: string) {
    accepting = { item, edited };
    acceptError = null;
    acceptOpen = true;
  }

  async function accept() {
    const ask = accepting;
    if (!ask || acceptBusy) return;
    const { item, edited } = ask;
    acceptBusy = true;
    acceptError = null;
    const index = items.findIndex((i) => i.id === item.id);
    try {
      const done = await call('POST /api/interpretations/:id/accept', {
        params: { id: item.id },
        body: edited === undefined ? {} : { body_markdown: edited },
      });
      drop(item.id);
      acceptOpen = false;
      const readingId = item.reading.id;
      toasts.show(
        t('mcp.pending.accepted', {
          author: authorName(item.author),
          app: plainName(
            item.client
              ? nameOr(item.client.name, t('mcp.appName.unknown'))
              : t('mcp.pending.appGone'),
          ),
          count: done.predictions.length,
        }),
        {
          tone: 'success',
          timeout: 12_000,
          action: {
            label: t('mcp.pending.openAfter'),
            run: () => goto(resolve('/readings/[id]', { id: readingId })),
          },
        },
      );
      await tick();
      await settle(index);
    } catch (e) {
      if (errorCode(e) === 'INTERPRETATION_NOT_PENDING') {
        // Decided somewhere else (another tab): the card is stale, not wrong.
        drop(item.id);
        acceptOpen = false;
        toasts.show(t('mcp.pending.gone'));
        await tick();
        await settle(index);
      } else acceptError = e;
    } finally {
      acceptBusy = false;
    }
  }

  function chooseTab(id: TabId) {
    current = id;
    ontab?.(id);
  }

  async function reject() {
    const item = rejecting;
    if (!item || rejectBusy) return;
    rejectBusy = true;
    const index = items.findIndex((i) => i.id === item.id);
    try {
      await call('POST /api/interpretations/:id/reject', { params: { id: item.id } });
      toasts.show(t('mcp.pending.rejected'), { tone: 'success' });
    } catch (e) {
      if (errorCode(e) === 'INTERPRETATION_NOT_PENDING') toasts.show(t('mcp.pending.gone'));
      else {
        toasts.show(errorMessage(e), { tone: 'error' });
        rejectBusy = false;
        return;
      }
    }
    drop(item.id);
    rejectOpen = false;
    rejectBusy = false;
    await tick();
    await settle(index);
  }
</script>

{#snippet proposals()}
  <h2 id="pending-h" tabindex="-1" class="visually-hidden">{t('mcp.req.tab.proposals')}</h2>
  <p class="lead">{t('mcp.pending.proposalsLead')}</p>

  {#if filtered}
    <div class="filter">
      <Callout>
        <p>{client ? t('mcp.pending.filter.client', { name: clientName }) : t('mcp.pending.filter.reading')}</p>
      </Callout>
      <Button size="sm" href={resolve('/pending')}>{t('mcp.pending.showAll')}</Button>
    </div>
  {/if}

  {#if queue.loading && !queue.data}
    <Skeleton height="14rem" radius="var(--r-lg)" />
  {:else if queue.error && !queue.data}
    <ErrorState error={queue.error} onretry={queue.retry} title={t('mcp.pending.loadFailed')} />
  {:else if items.length === 0}
    <EmptyState
      icon="inbox"
      title={t('mcp.pending.empty.title')}
      body={filtered ? t('mcp.pending.empty.filtered') : t('mcp.pending.empty.body')}
    >
      {#snippet actions()}
        <Button href={resolve('/settings/apps')} icon="shield">{t('mcp.pending.openApps')}</Button>
      {/snippet}
    </EmptyState>
  {:else}
    <p class="meta count" role="status">{t('mcp.pending.count', { count: items.length })}</p>
    <ol bind:this={list} class="items">
      {#each items as item (item.id)}
        <li>
          <PendingItem
            {item}
            onaccept={askToAccept}
            onreject={(i) => {
              rejecting = i;
              rejectOpen = true;
            }}
          />
        </li>
      {/each}
    </ol>
    {#if moreError}<ErrorState error={moreError} compact />{/if}
    {#if queue.data?.next}
      <div class="cluster more">
        <Button loading={more} onclick={loadMore}>{t('mcp.pending.more')}</Button>
      </div>
    {/if}
  {/if}
{/snippet}

<Page title={t('mcp.pending.title')} lead={t('mcp.pending.lead')} help="app:pending">
  {#snippet actions()}
    {#if items.length > 0}
      <Button href={resolve('/settings/apps')} icon="shield">{t('mcp.pending.openApps')}</Button>
    {/if}
  {/snippet}

  {#if reading}
    {@render proposals()}
  {:else}
    <Tabs
      label={t('mcp.req.tabs')}
      tabs={[
        { id: 'proposals', label: t('mcp.req.tab.proposals'), ...(!client && session.pendingCount ? { count: session.pendingCount } : {}) },
        { id: 'requests', label: t('mcp.req.tab.requests'), ...(!client && session.requestCount ? { count: session.requestCount } : {}) },
      ]}
      selected={current}
      onchange={chooseTab}
    >
      {#snippet panel(id)}
        {#if id === 'proposals'}
          {@render proposals()}
        {:else}
          <PermissionRequests {client} />
        {/if}
      {/snippet}
    </Tabs>
  {/if}
</Page>

<Confirm
  bind:open={acceptOpen}
  title={t('mcp.pending.confirmTitle')}
  confirm={accepting?.edited === undefined ? t('mcp.pending.confirm.yes') : t('mcp.pending.confirm.yesEdited')}
  tone="primary"
  busy={acceptBusy}
  error={acceptError}
  onconfirm={accept}
>
  {#snippet body()}
    {#if accepting}
      {@const it = accepting.item}
      {@const app = plainName(it.client ? nameOr(it.client.name, t('mcp.appName.unknown')) : t('mcp.pending.appGone'))}
      <p>{t('mcp.pending.confirmLead')}</p>
      <ul class="effects">
        <li>
          {t(accepting.edited === undefined ? 'mcp.pending.confirm.adds' : 'mcp.pending.confirm.addsEdited', {
            reading: readingLabel(it.reading),
            author: authorName(it.author),
            app,
          })}
        </li>
        <li>
          {accepting.edited === undefined
            ? t('mcp.pending.confirm.predictions', { count: it.predictions.length })
            : t('mcp.pending.confirm.predictionsEdited', { count: it.predictions.length })}
        </li>
        <li>{t('mcp.pending.confirm.visible')}</li>
      </ul>
    {/if}
  {/snippet}
</Confirm>

<Confirm
  bind:open={rejectOpen}
  title={t('mcp.pending.rejectTitle')}
  confirm={t('mcp.pending.rejectConfirm')}
  busy={rejectBusy}
  onconfirm={reject}
>
  {#snippet body()}<p>{t('mcp.pending.rejectBody')}</p>{/snippet}
</Confirm>

<style>
  .filter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3);
    margin-bottom: var(--sp-4);
  }
  .filter > :global(.callout) {
    flex: 1 1 20rem;
  }
  .count {
    margin-bottom: var(--sp-3);
  }
  .lead {
    margin-bottom: var(--sp-3);
    max-width: var(--measure);
    color: var(--c-ink-muted);
  }
  .effects {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding-inline-start: var(--sp-4);
  }
  .items {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .more {
    justify-content: center;
    margin-top: var(--sp-4);
  }
</style>

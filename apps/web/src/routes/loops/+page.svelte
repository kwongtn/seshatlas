<script lang="ts">
  // Open loops (SPEC §8.7): check-ins of open predictions, overdue first, then due soon. Recording what
  // happened takes the item off the list. The calendar feed shows the same check-ins elsewhere.
  import { epochMs, type OpenLoopItem } from '@seshatlas/core';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import Titled from '#lib/components/Titled.svelte';
  import { errorMessage } from '#lib/errors.js';
  import { formatRelativeDays, formatWhen, t } from '#lib/i18n/index.svelte.js';
  import FollowUpDialog from '#lib/llm/FollowUpDialog.svelte';
  import { authorLabel } from '#lib/llm/labels.js';
  import { settings } from '#lib/settings.svelte.js';
  import { toasts } from '#lib/toast.svelte.js';
  import { resolve } from '$app/paths';

  const DAY = 86_400_000;
  const loops = resource((signal) =>
    call('GET /api/open-loops', { query: { limit: 100 }, signal }),
  );
  void settings.load().catch(() => {});

  const now = Date.now();
  let more = $state.raw<OpenLoopItem[]>([]);
  let cursor = $state<string | null | undefined>(undefined);
  let loadingMore = $state(false);
  let moreError = $state.raw<unknown>(undefined);
  let recorded = $state<string[]>([]);
  let current = $state.raw<OpenLoopItem | null>(null);
  let dialogOpen = $state(false);
  let feedInput = $state<HTMLInputElement>();

  const due = (i: OpenLoopItem) =>
    i.prediction.check_in_at ? epochMs(i.prediction.check_in_at) : Number.POSITIVE_INFINITY;
  const items = $derived(
    [...(loops.data?.items ?? []), ...more]
      .filter(
        (i, n, all) =>
          !recorded.includes(i.prediction.id) &&
          all.findIndex((x) => x.prediction.id === i.prediction.id) === n,
      )
      .sort((a, b) => due(a) - due(b)),
  );
  const overdue = $derived(items.filter((i) => due(i) < now));
  const soon = $derived(items.filter((i) => due(i) >= now));
  const next = $derived(cursor === undefined ? (loops.data?.next_cursor ?? null) : cursor);
  const feedUrl = $derived(settings.current?.ics_feed_url ?? null);

  async function loadMore() {
    if (!next) return;
    loadingMore = true;
    moreError = undefined;
    try {
      const pageOut = await call('GET /api/open-loops', { query: { limit: 100, cursor: next } });
      more = [...more, ...pageOut.items];
      cursor = pageOut.next_cursor;
    } catch (e) {
      moreError = e;
    } finally {
      loadingMore = false;
    }
  }

  async function copyFeed() {
    if (!feedUrl) return;
    try {
      await navigator.clipboard.writeText(feedUrl);
      toasts.show(t('common.copied'), { tone: 'success' });
    } catch {
      feedInput?.focus();
      feedInput?.select();
      toasts.show(t('llm.loops.copyByHand'));
    }
  }

  function retry() {
    more = [];
    cursor = undefined;
    loops.retry();
  }
</script>

{#snippet list(group: OpenLoopItem[], late: boolean)}
  <ul class="items">
    {#each group as item (item.prediction.id)}
      {@const at = item.prediction.check_in_at}
      <li class="item surface">
        <p class="text serif">{item.prediction.text}</p>
        <p class="facts">
          <span>{authorLabel(item.author)}</span>
          {#if at}
            <Badge tone={late ? 'warning' : 'accent'} icon="calendar">
              <time datetime={at}>{t('llm.loops.due', { when: formatRelativeDays((epochMs(at) - now) / DAY) })}</time>
            </Badge>
          {/if}
        </p>
        <p class="reading">
          <a href={resolve('/readings/[id]', { id: item.reading.id })}>{item.reading.question.trim() || t('reading.noQuestion')}</a>
          <span class="meta">· <time datetime={item.reading.occurred_at}>{formatWhen(item.reading.occurred_at, item.reading.tz, { dateStyle: 'medium' })}</time></span>
        </p>
        <Button
          size="sm"
          icon="check"
          onclick={() => {
            current = item;
            dialogOpen = true;
          }}
        >
          {t('llm.followup.record')}
        </Button>
      </li>
    {/each}
  </ul>
{/snippet}

<Page title={t('nav.loops')} lead={t('llm.loops.lead')} help="app:open-loop">
  {#if loops.error}
    <ErrorState error={loops.error} onretry={retry} />
  {:else if !loops.data}
    <Skeleton lines={5} />
  {:else if items.length === 0 && !next}
    <EmptyState icon="loop" title={t('llm.loops.empty')} body={t('llm.loops.emptyBody')} />
  {:else}
    {#if overdue.length}
      <section aria-labelledby="loops-overdue" class="group">
        <h2 id="loops-overdue">{t('llm.loops.overdue', { count: overdue.length })}</h2>
        {@render list(overdue, true)}
      </section>
    {/if}
    {#if soon.length}
      <section aria-labelledby="loops-soon" class="group">
        <h2 id="loops-soon">{t('llm.loops.soon', { count: soon.length })}</h2>
        {@render list(soon, false)}
      </section>
    {/if}
    {#if next}
      <Button loading={loadingMore} onclick={loadMore}>{t('common.loadMore')}</Button>
      {#if moreError}<p class="meta" role="alert">{errorMessage(moreError)}</p>{/if}
    {/if}
  {/if}

  <section aria-labelledby="loops-feed" class="feed stack">
    <Titled term="app:ics-feed">
      <h2 id="loops-feed">{t('llm.loops.feedTitle')}</h2>
    </Titled>
    {#if feedUrl}
      <TextInput label={t('llm.loops.feedUrl')} value={feedUrl} readonly bind:element={feedInput} onfocus={() => feedInput?.select()} />
      <div class="cluster">
        <Button icon="copy" onclick={copyFeed}>{t('common.copy')}</Button>
      </div>
      <p class="meta">{t('llm.loops.feedHow')}</p>
    {:else}
      <p>{t('llm.loops.feedOff')}</p>
      <div class="cluster"><Button icon="sliders" href={resolve('/settings')}>{t('llm.loops.feedSettings')}</Button></div>
    {/if}
  </section>
</Page>

{#if current}
  <FollowUpDialog
    bind:open={dialogOpen}
    readingId={current.reading.id}
    prediction={current.prediction}
    onsaved={() => current && (recorded = [...recorded, current.prediction.id])}
  />
{/if}

<style>
  .group {
    margin-bottom: var(--sp-6);
  }
  h2 {
    margin: 0 0 var(--sp-3);
    font-size: var(--fs-lg);
  }
  .items {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .item {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-2);
    padding: var(--sp-4);
  }
  .item p {
    margin: 0;
  }
  .text {
    font-size: var(--fs-md);
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    align-items: center;
    font-size: var(--fs-sm);
  }
  .reading a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
  .feed {
    margin-top: var(--sp-7);
    padding-top: var(--sp-5);
    border-top: 1px solid var(--c-line);
  }
</style>

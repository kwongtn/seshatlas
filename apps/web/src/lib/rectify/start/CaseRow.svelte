<script lang="ts">
  // One saved case in the Start list (MRE.3 U1): title, status, the cached summary with where it came from, and the stale mark.
  // The summary is a cache the engine wrote (CaseSummaryCache); the server decides `stale`, this only words it. Arithmetic only (P2).
  import type { CaseSummary } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import Badge from '../../components/Badge.svelte';
  import Button from '../../components/Button.svelte';
  import { formatNumber, formatWhen, t } from '../../i18n/index.svelte.js';

  interface Props {
    item: CaseSummary;
    tz: string;
    /** The linked person's name, once known. */
    person?: string | undefined;
    /** True in the trash view: Restore instead of Move to trash. */
    trash: boolean;
    busy?: boolean;
    onaction: () => void;
    /** In the trash view: opens the delete-for-good dialog. */
    onpurge?: () => void;
  }
  let { item, tz, person, trash, busy = false, onaction, onpurge }: Props = $props();

  const HOUR = 3_600_000;
  /** Rounds up, so a narrow window is never reported narrower than it is. */
  function width(ms: number): string {
    const minutes = Math.max(1, Math.ceil(ms / 60_000));
    if (minutes < 90) return t('rectify.start.width.minutes', { n: formatNumber(minutes) });
    if (ms < 48 * HOUR) {
      return t('rectify.start.width.hours', { n: formatNumber(Math.round((ms / HOUR) * 10) / 10) });
    }
    return t('rectify.start.width.days', { n: Math.round(ms / (24 * HOUR)) });
  }

  const cache = $derived(item.summary);
  const line = $derived.by(() => {
    if (!cache) return t('rectify.start.summary.none');
    const m = cache.measure;
    if (m.windows === 0) return t('rectify.start.summary.empty');
    const parts = {
      windows: t('rectify.start.summary.windows', { n: m.windows }),
      days: t('rectify.start.summary.days', { n: m.days }),
      hours: t('rectify.start.summary.hours', {
        hours: formatNumber(Math.round(m.hours_per_day * 10) / 10),
      }),
    };
    const narrowest = Math.min(...cache.best.map((w) => w.end - w.start));
    return cache.best.length
      ? t('rectify.start.summary.lineNarrow', {
          ...parts,
          narrowest: t('rectify.start.summary.narrowest', { width: width(narrowest) }),
        })
      : t('rectify.start.summary.line', parts);
  });
  const origin = $derived(
    cache
      ? t(
          cache.runner === 'server'
            ? 'rectify.start.summary.server'
            : 'rectify.start.summary.browser',
          { when: formatWhen(cache.computed_at, tz) },
        )
      : '',
  );
  const staleWhy = $derived(
    item.stale.flatMap((s) =>
      s === 'engine'
        ? [t('rectify.start.stale.engine')]
        : s === 'pack'
          ? [t('rectify.start.stale.pack')]
          : [],
    ),
  );
</script>

<li class="row">
  <div class="main">
    <h3 class="name serif">
      <a href={resolve('/rectify/[id]', { id: item.id })}>{item.title}</a>
    </h3>
    {#if item.status !== 'open' || staleWhy.length}
      <p class="badges">
        {#if item.status === 'adopted'}
          <Badge tone="success" icon="check">{t('rectify.start.status.adopted')}</Badge>
        {:else if item.status === 'archived'}
          <Badge>{t('rectify.start.status.archived')}</Badge>
        {/if}
        {#if staleWhy.length}<Badge tone="warning" icon="alert">{t('rectify.start.stale')}</Badge>{/if}
      </p>
    {/if}
    <p class="summary">
      {line}
      {#if cache && cache.conflicts > 0}{t('rectify.start.summary.conflicts', { n: cache.conflicts })}{/if}
    </p>
    {#if origin}<p class="meta">{origin}</p>{/if}
    {#each staleWhy as why (why)}<p class="meta">{why}</p>{/each}
  </div>
  <div class="side">
    {#if person}<p class="meta">{t('rectify.start.row.person', { name: person })}</p>{/if}
    <p class="meta">{t('rectify.start.row.answers', { n: item.answer_count })}</p>
    <p class="meta">
      {#if trash && item.deleted_at}
        {t('rectify.start.row.deleted', { when: formatWhen(item.deleted_at, tz) })}
      {:else}
        {t('rectify.start.row.updated', { when: formatWhen(item.updated_at, tz) })}
      {/if}
    </p>
    <Button
      size="sm"
      icon={trash ? 'undo' : 'trash'}
      loading={busy}
      aria-label={t(trash ? 'rectify.start.row.restoreNamed' : 'rectify.start.row.trashNamed', {
        title: item.title,
      })}
      onclick={onaction}
    >
      {trash ? t('common.restore') : t('rectify.start.row.trash')}
    </Button>
    {#if trash && onpurge}
      <Button
        size="sm"
        variant="danger"
        icon="trash"
        aria-label={t('rectify.start.row.purgeNamed', { title: item.title })}
        onclick={onpurge}
      >
        {t('rectify.start.row.purge')}
      </Button>
    {/if}
  </div>
</li>

<style>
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
  p {
    margin: 0;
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
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .summary {
    font-variant-numeric: tabular-nums;
  }
  .meta {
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
</style>

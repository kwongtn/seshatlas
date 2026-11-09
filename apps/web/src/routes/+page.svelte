<script lang="ts">
  // Home: today's card, a new reading, what is waiting, and the latest entries.
  import { toOffsetTimestamp, wallClock } from '@seshatlas/core';
  import { call, session } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import { formatWhen, t } from '#lib/i18n/index.svelte.js';
  import type { ReadingDraft } from '#lib/reading/draft.js';
  import ReadingRow from '#lib/reading/ReadingRow.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import RequestsNote from '#lib/shell/RequestsNote.svelte';
  import { readJson } from '#lib/storage.js';
  import { resolve } from '$app/paths';

  const tz = $derived(settings.current?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const now = Date.now();
  const nowTs = $derived(toOffsetTimestamp(now, tz));
  const hour = $derived(Number(nowTs.slice(11, 13)));
  const name = $derived(settings.current?.name ?? session.user?.name ?? '');
  const greeting = $derived(
    hour < 12
      ? 'home.greeting.morning'
      : hour < 18
        ? 'home.greeting.afternoon'
        : 'home.greeting.evening',
  );

  const recent = resource((signal) => call('GET /api/readings', { query: { limit: 6 }, signal }));
  const daily = resource((signal) =>
    call('GET /api/readings', { query: { kind: ['daily_draw'], limit: 1 }, signal }),
  );
  const loops = resource((signal) =>
    call('GET /api/open-loops', { query: { limit: 100 }, signal }),
  );

  const today = $derived.by(() => {
    const r = daily.data?.items[0];
    if (!r) return null;
    return wallClock(r.occurred_at, tz).slice(0, 10) === nowTs.slice(0, 10) ? r : null;
  });

  const draft = readJson<ReadingDraft>('draft:new:reading');
  const hasDraft = !!draft && (draft.placements?.length > 0 || !!draft.question?.trim());
</script>

<svelte:head><title>{t('nav.home')} · Seshatlas</title></svelte:head>

<div class="home">
  <header>
    <p class="eyebrow">{formatWhen(nowTs, tz, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    <h1>{name ? t(greeting, { name }) : t('app.name')}</h1>
  </header>

  <div class="ctas">
    {#if today}
      <a class="cta done" href={resolve('/readings/[id]', { id: today.id })}>
        <span class="cta-icon"><Icon name="check" size={22} /></span>
        <span class="cta-text">
          <span class="cta-title">{t('home.dailyDone')}</span>
          <span class="cta-hint serif">{today.cards.map((c) => (c.orientation_key === 'upright' ? c.name : `${c.name}, ${c.orientation_label ?? c.orientation_key}`)).join(' · ')}</span>
        </span>
      </a>
    {:else}
      <a class="cta" href={resolve('/readings/new?kind=daily_draw')}>
        <span class="cta-icon"><Icon name="sun" size={22} /></span>
        <span class="cta-text">
          <span class="cta-title">{t('home.daily')}</span>
          <span class="cta-hint">{t('home.dailyHint')}</span>
        </span>
        <Icon name="chevron-right" />
      </a>
    {/if}
    <a class="cta primary" href={resolve('/readings/new')}>
      <span class="cta-icon"><Icon name="plus" size={22} /></span>
      <span class="cta-text">
        <span class="cta-title">{t('home.new')}</span>
        <span class="cta-hint">{t('home.newHint')}</span>
      </span>
      <Icon name="chevron-right" />
    </a>
  </div>

  <RequestsNote />

  {#if hasDraft && draft}
    <p class="draft">
      <Icon name="edit" size={18} />
      <span>{t('home.draft', { when: new Intl.DateTimeFormat(undefined, { timeStyle: 'short', dateStyle: 'medium' }).format(draft.updated) })}</span>
      <Button size="sm" href={resolve('/readings/new')}>{t('home.draftResume')}</Button>
    </p>
  {/if}

  {#if loops.data && loops.data.items.length}
    <a class="loops" href={resolve('/loops')}>
      <Icon name="loop" />
      <span>
        <span class="loops-count">{t('home.loops', { count: loops.data.items.length })}</span>
        <span class="meta">{t('home.loopsHint')}</span>
      </span>
      <Icon name="chevron-right" />
    </a>
  {/if}

  <section aria-labelledby="h-recent">
    <div class="section-head">
      <h2 id="h-recent">{t('home.recent')}</h2>
      {#if recent.data?.items.length}<a href={resolve('/timeline')}>{t('home.seeAll')}</a>{/if}
    </div>
    {#if recent.error}
      <ErrorState error={recent.error} onretry={recent.retry} />
    {:else if !recent.data}
      <div class="stack"><Skeleton lines={2} /><Skeleton lines={2} /><Skeleton lines={2} /></div>
    {:else if !recent.data.items.length}
      <EmptyState title={t('home.empty.title')} body={t('home.empty.body')}>
        {#snippet actions()}
          <Button variant="primary" icon="plus" href={resolve('/readings/new')}>{t('home.new')}</Button>
        {/snippet}
      </EmptyState>
    {:else}
      <div class="list">
        {#each recent.data.items as r (r.id)}<ReadingRow reading={r} level={3} />{/each}
      </div>
    {/if}
  </section>
</div>

<style>
  .home {
    max-width: 72rem;
    margin: 0 auto;
    padding: var(--sp-5) var(--gutter) 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  @media (min-width: 64rem) {
    .home {
      padding: var(--sp-7) var(--sp-6) 0;
    }
  }
  .eyebrow {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
    margin-bottom: var(--sp-1);
  }
  h1 {
    font-size: var(--fs-xl);
  }
  @media (min-width: 40rem) {
    h1 {
      font-size: var(--fs-2xl);
    }
  }
  .ctas {
    display: grid;
    gap: var(--sp-3);
  }
  @media (min-width: 40rem) {
    .ctas {
      grid-template-columns: 1fr 1fr;
    }
  }
  .cta {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: 84px;
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
    box-shadow: var(--shadow-1);
    color: var(--c-ink);
    text-decoration: none;
    transition:
      box-shadow var(--dur-2) var(--ease-out),
      transform var(--dur-2) var(--ease-out);
  }
  .cta:hover {
    color: var(--c-ink);
    box-shadow: var(--shadow-2);
    transform: translateY(-1px);
  }
  .cta.primary {
    background: var(--c-accent);
    border-color: var(--c-accent);
    color: var(--c-on-accent);
  }
  .cta.primary:hover {
    color: var(--c-on-accent);
    background: var(--c-accent-strong);
  }
  .cta.done {
    background: var(--c-success-soft);
    border-color: transparent;
  }
  .cta-icon {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--c-paper-sunken);
    color: var(--c-ink);
  }
  .primary .cta-icon {
    background: color-mix(in srgb, var(--c-on-accent) 18%, transparent);
    color: var(--c-on-accent);
  }
  .done .cta-icon {
    background: var(--c-paper-raised);
    color: var(--c-success);
  }
  .cta-text {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .cta-title {
    font-family: var(--font-serif);
    font-size: var(--fs-md);
  }
  .cta-hint {
    font-size: var(--fs-sm);
    opacity: 0.85;
  }
  .draft,
  .loops {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .draft span {
    flex: 1;
    font-size: var(--fs-sm);
  }
  .loops {
    color: var(--c-ink);
    text-decoration: none;
  }
  .loops > span {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .loops-count {
    font-weight: var(--fw-medium);
  }
  .section-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: var(--sp-2);
  }
  h2 {
    font-size: var(--fs-lg);
  }
</style>

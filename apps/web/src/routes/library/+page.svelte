<script lang="ts">
  // Library: installed decks, spreads and methods. The tab is in the URL (`?tab=spreads`,
  // `?tab=methods`) so it survives a reload and the back button.
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import { deckHref, spreadHref } from '#lib/browse/links.js';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import Tabs from '#lib/components/Tabs.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  type Tab = 'decks' | 'spreads' | 'methods';
  const tab = $derived<Tab>(
    page.url.searchParams.get('tab') === 'spreads'
      ? 'spreads'
      : page.url.searchParams.get('tab') === 'methods'
        ? 'methods'
        : 'decks',
  );
  const decks = resource((signal) => call('GET /api/decks', { signal }));
  const spreads = resource((signal) => call('GET /api/spreads', { signal }));
  const methods = resource(async (signal) => (await call('GET /api/methods', { signal })).items);
  // Items flagged for review: a link and a count (a failed request just leaves the count out).
  const flagged = resource(
    async (signal) =>
      (await call('GET /api/annotations', { query: { review: 'needs_review' }, signal })).items
        .length,
  );

  function choose(id: Tab) {
    const to =
      id === 'spreads'
        ? resolve('/library?tab=spreads')
        : id === 'methods'
          ? resolve('/library?tab=methods')
          : resolve('/library');
    void goto(to, { replace: true, reset: false });
  }
</script>

<Page title={t('browse.library.title')} lead={t('browse.library.lead')} help={tab === 'methods' ? 'app:method' : 'app:pack'}>
  <p class="review-link">
    <a href={resolve('/library/review')}>{t('annotations.library.link')}</a>
    <span class="meta">{t('annotations.library.sentence')}{#if flagged.data !== undefined} {t('annotations.library.count', { count: flagged.data })}{/if}</span>
  </p>
  <p class="review-link">
    <a href={resolve('/library/glossary')}>{t('browse.library.glossary')}</a>
    <span class="meta">{t('browse.library.glossarySentence')}</span>
  </p>
  <Tabs
    label={t('browse.library.tabs')}
    tabs={[
      { id: 'decks', label: t('browse.library.decks'), ...(decks.data ? { count: decks.data.length } : {}) },
      { id: 'spreads', label: t('browse.library.spreads'), ...(spreads.data ? { count: spreads.data.length } : {}) },
      { id: 'methods', label: t('library.methods'), ...(methods.data ? { count: methods.data.length } : {}) },
    ]}
    selected={tab}
    onchange={choose}
  >
    {#snippet panel(id)}
      {#if id === 'methods'}
        {#if methods.error}
          <ErrorState error={methods.error} onretry={methods.retry} />
        {:else if !methods.data}
          <Skeleton lines={4} />
        {:else if methods.data.length === 0}
          <EmptyState title={t('library.none')} body={t('library.noneBody')} icon="library" />
        {:else}
          <ul class="items">
            {#each methods.data as m (m.ref)}
              <li class="item">
                <div class="text">
                  {#if m.adapter === 'iching'}
                    <a class="name serif" href={resolve('/library/methods/[id]', { id: encodeURIComponent(m.id) })}>{m.name}</a>
                    <p class="desc">{t('library.browse')}</p>
                  {:else}
                    <span class="name plain serif">{m.name}</span>
                  {/if}
                  <p class="badges">
                    <Badge>{t('library.version', { version: m.version })}</Badge>
                    <Badge>{t('library.adapter', { adapter: m.adapter })}</Badge>
                    <Badge>{t('library.inputKind', { kind: m.input_kind })}</Badge>
                    <Badge>{t('browse.source', { source: m.source })}</Badge>
                    {#if m.active && m.adapter !== 'rules'}<Badge tone="success" icon="check">{t('library.method.active')}</Badge>{/if}
                  </p>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      {:else if id === 'decks'}
        {#if decks.error}
          <ErrorState error={decks.error} onretry={decks.retry} />
        {:else if !decks.data}
          <Skeleton lines={4} />
        {:else if decks.data.length === 0}
          <EmptyState title={t('browse.library.noDecks')} body={t('browse.library.noDecksBody')} icon="library">
            {#snippet actions()}<Button href={resolve('/settings')}>{t('nav.settings')}</Button>{/snippet}
          </EmptyState>
        {:else}
          <ul class="items">
            {#each decks.data as d (d.ref)}
              <li class="item">
                {#if d.back_image_url}<img class="back" src={d.back_image_url} alt="" width="40" height="69" loading="lazy" />{/if}
                <div class="text">
                  <a class="name serif" href={deckHref(d.ref)}>{d.name}</a>
                  <p class="meta">{t('browse.library.deckMeta', { count: d.card_count, version: d.version, system: d.system })}</p>
                  {#if d.description}<p class="desc">{d.description}</p>{/if}
                  <p class="badges">
                    <Badge>{t('browse.orientationType', { type: d.orientation_type })}</Badge>
                    <Badge>{t('browse.source', { source: d.source })}</Badge>
                    {#if !d.latest}<Badge tone="warning">{t('browse.library.older')}</Badge>{/if}
                    {#if !d.enabled}<Badge tone="warning">{t('browse.library.disabled')}</Badge>{/if}
                    {#if d.private}<Badge icon="lock">{t('browse.library.private')}</Badge>{/if}
                  </p>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      {:else if spreads.error}
        <ErrorState error={spreads.error} onretry={spreads.retry} />
      {:else if !spreads.data}
        <Skeleton lines={4} />
      {:else if spreads.data.length === 0}
        <EmptyState title={t('browse.library.noSpreads')} body={t('browse.library.noSpreadsBody')} icon="grid" />
      {:else}
        <ul class="items">
          {#each spreads.data as s (s.ref)}
            <li class="item">
              <div class="text">
                <a class="name serif" href={spreadHref(s.ref)}>{s.name}</a>
                <p class="meta">{t('browse.library.spreadMeta', { count: s.position_count, version: s.version })}</p>
                {#if s.description}<p class="desc">{s.description}</p>{/if}
                <p class="badges">
                  {#each s.systems as sys (sys)}<Badge>{sys}</Badge>{/each}
                  {#if !s.latest}<Badge tone="warning">{t('browse.library.older')}</Badge>{/if}
                </p>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    {/snippet}
  </Tabs>
</Page>

<style>
  .review-link {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-3);
    margin-bottom: var(--sp-4);
  }
  .review-link a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
  .review-link .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .items {
    display: grid;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .item {
    position: relative;
    display: flex;
    gap: var(--sp-4);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
  }
  .item:hover {
    border-color: var(--c-line-strong);
  }
  .back {
    flex: none;
    width: 40px;
    height: 69px;
    border-radius: var(--r-sm);
    object-fit: cover;
    box-shadow: var(--shadow-1);
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    min-width: 0;
  }
  .name {
    font-size: var(--fs-md);
    color: var(--c-ink);
    text-decoration: none;
  }
  /* The whole card is the link's target area. */
  .name::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: var(--r-lg);
  }
  .name.plain::after {
    content: none;
  }
  .name:focus-visible {
    outline: none;
  }
  .name:focus-visible::after {
    outline: 2px solid var(--c-accent);
    outline-offset: 2px;
  }
  .desc {
    color: var(--c-ink-muted);
    max-width: var(--measure);
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
    margin-top: var(--sp-1);
  }
</style>

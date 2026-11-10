<script lang="ts">
  // The Glossary (ADR-0081, plan 3.4): the terms of every installed guide, grouped by scope, always reachable (a page is not an overlay,
  // so Beginner mode does not gate it). The words are the server's merged view of each scope: the chosen guide, then the built-in one.
  // Reference text shown as written with its guide named; no account data. A deep link `#tarot:arcana` scrolls to the entry and
  // focuses it. The filter works on what is already here.
  import { tick, untrack } from 'svelte';
  import { resource } from '#lib/api/resource.svelte.js';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import Disclosure from '#lib/components/Disclosure.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import { guides, textLang } from '#lib/help/guides.svelte.js';
  import HintMarkdown from '#lib/help/HintMarkdown.svelte';
  import { scopeName } from '#lib/help/scopes.js';
  import { i18n, t } from '#lib/i18n/index.svelte.js';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  let query = $state('');

  // Asked for on every visit (the browser answers a bodiless 304 when nothing changed) and again when the language changes.
  const load = resource(async () => {
    const locale = i18n.locale;
    guides.invalidate();
    await guides.loadList();
    await Promise.all((guides.list?.scopes ?? []).map((scope) => guides.loadScope(scope, locale)));
    return true;
  });

  const sections = $derived(
    (guides.list?.scopes ?? []).flatMap((scope) => {
      const terms = guides.view(scope, i18n.locale)?.terms ?? {};
      const entries = Object.entries(terms).map(([id, term]) => ({ id, ...term }));
      return entries.length ? [{ scope, entries }] : [];
    }),
  );
  const byId = $derived(new Map(sections.flatMap((s) => s.entries.map((e) => [e.id, e] as const))));
  const needle = $derived(query.trim().toLocaleLowerCase(i18n.locale));
  const shown = $derived(
    needle
      ? sections.flatMap((s) => {
          const entries = s.entries.filter((e) =>
            [e.term, ...e.aliases, e.short, e.body ?? '']
              .join('\n')
              .toLocaleLowerCase(i18n.locale)
              .includes(needle),
          );
          return entries.length ? [{ ...s, entries }] : [];
        })
      : sections,
  );
  const total = $derived(shown.reduce((n, s) => n + s.entries.length, 0));
  const ready = $derived(!load.loading && !load.error);

  /** Scrolls to and focuses the entry named by the address (`#tarot:arcana`); a filter that hides it is cleared first. */
  async function focusEntry(hash: string) {
    let id = hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      return; // not an id of ours
    }
    if (!byId.has(id)) return;
    if (query) {
      query = '';
      await tick();
    }
    const entry = document.getElementById(id);
    entry?.scrollIntoView({ block: 'start' });
    entry?.focus();
  }
  $effect(() => {
    const hash = page.url.hash;
    if (ready && hash) untrack(() => void focusEntry(hash));
  });

  const isWeb = (url: string) => url.startsWith('https://') || url.startsWith('http://');
</script>

<Page title={t('glossary.title')} lead={t('glossary.lead')}>
  {#snippet actions()}
    <Button href={resolve('/library')} variant="ghost" icon="chevron-left">{t('glossary.back')}</Button>
  {/snippet}

  {#if load.loading && !sections.length}
    <Skeleton lines={6} />
  {:else if load.error && !sections.length}
    <ErrorState error={load.error} onretry={load.retry} />
  {:else if !sections.length}
    <EmptyState icon="library" title={t('glossary.empty.title')} body={t('glossary.empty.body')}>
      {#snippet actions()}<Button href={resolve('/settings/packs')}>{t('glossary.empty.action')}</Button>{/snippet}
    </EmptyState>
  {:else}
    <div class="filter">
      <TextInput
        type="search"
        label={t('glossary.filter')}
        hint={t('glossary.filterHint')}
        autocomplete="off"
        bind:value={query}
      />
      <p class="count" role="status">{t('glossary.count', { count: total })}</p>
    </div>

    {#if total === 0}
      <EmptyState compact icon="search" title={t('glossary.noMatch.title', { query: query.trim() })} body={t('glossary.noMatch.body')}>
        {#snippet actions()}<Button onclick={() => (query = '')}>{t('glossary.clear')}</Button>{/snippet}
      </EmptyState>
    {/if}

    {#each shown as section (section.scope)}
      <section class="scope" aria-labelledby="scope-{section.scope}">
        <h2 id="scope-{section.scope}">{scopeName(section.scope)}</h2>
        {#each section.entries as e (e.id)}
          {@const lang = textLang(e.from, i18n.locale)}
          <article id={e.id} class="entry" tabindex="-1" aria-labelledby="{e.id}--term">
            <header>
              <h3 id="{e.id}--term" {lang}>{e.term}</h3>
              {#if e.review?.status === 'draft'}
                <span class="review">
                  <Badge tone="warning" icon="eye">{t('glossary.review.draft')}</Badge>
                </span>
              {:else if e.review?.status === 'reviewed'}
                <span class="review">
                  <Badge tone="success" icon="check">{t('glossary.review.reviewed', { name: e.review.checked_by ?? '' })}</Badge>
                </span>
              {/if}
            </header>
            {#if e.aliases.length}
              <p class="meta">{t('glossary.alsoCalled')} <span {lang}>{e.aliases.join(', ')}</span></p>
            {/if}
            <p class="short" {lang}>{e.short}</p>
            {#if e.body}<div class="body" {lang}><HintMarkdown source={e.body} /></div>{/if}
            {#if e.see.length}
              <p class="meta">
                {t('glossary.see')}
                {#each e.see as id, n (id)}{n ? ', ' : ''}{@const other = byId.get(id)}{#if other}<a href="#{id}" lang={textLang(other.from, i18n.locale)}>{other.term}</a>{:else}<span>{id}</span>{/if}{/each}
              </p>
            {/if}
            {#if e.sources.length}
              <div class="meta">
                <Disclosure id="{e.id}-sources" label={t('glossary.sources')}>
                  <ul aria-labelledby="{e.id}-sources">
                    {#each e.sources as src, n (n)}
                      <li>
                        {src.cite}
                        {#if src.url && isWeb(src.url)}
                          <a href={src.url} rel="noopener noreferrer" target="_blank">{src.url}</a>
                        {/if}
                      </li>
                    {/each}
                  </ul>
                </Disclosure>
              </div>
            {/if}
            <p class="foot">{t('glossary.from', { name: e.from.name })} {t('glossary.footer')}</p>
          </article>
        {/each}
      </section>
    {/each}
  {/if}
</Page>

<style>
  .filter {
    max-width: 28rem;
    margin-bottom: var(--sp-5);
  }
  .count {
    margin: var(--sp-2) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .scope + .scope {
    margin-top: var(--sp-6);
  }
  h2 {
    margin-bottom: var(--sp-3);
    font-size: var(--fs-lg);
  }
  .entry {
    padding: var(--sp-4) 0;
    border-top: 1px solid var(--c-line);
    scroll-margin-top: var(--sp-5);
  }
  .entry:focus-visible {
    outline-offset: 4px;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-2) var(--sp-3);
  }
  h3 {
    margin: 0;
    font-family: var(--font-serif);
    font-size: var(--fs-md);
  }
  .short {
    margin: var(--sp-2) 0 0;
  }
  .body {
    margin-top: var(--sp-2);
    font-size: var(--fs-sm);
  }
  .meta,
  .foot {
    margin: var(--sp-2) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .foot {
    font-size: var(--fs-xs);
  }
  .meta ul {
    display: block;
    margin: var(--sp-1) 0 0;
    padding-inline-start: var(--sp-5);
    list-style: disc;
  }
  .meta li {
    display: list-item;
    overflow-wrap: anywhere;
  }
  .review {
    display: flex;
    max-inline-size: 100%;
    margin-inline-start: auto;
  }
  /* The chip wraps inside a narrow row instead of pushing past the viewport. */
  .review :global(.badge) {
    white-space: normal;
    overflow-wrap: anywhere;
  }
</style>

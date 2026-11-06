<script lang="ts">
  // Items the person flagged "needs review": their own wording and notes, with a way to the item and a
  // one-click "approved". Notes and review notes are shown only here and in the annotation panel.
  import type { AnnotationView } from '@seshatlas/core';
  import { tick } from 'svelte';
  import ReviewBadge from '#lib/annotations/ReviewBadge.svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import { cardHref, deckHref, spreadHref } from '#lib/browse/links.js';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Select from '#lib/components/Select.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import { languageName } from '#lib/llm/labels.js';
  import { resolve } from '$app/paths';

  const list = resource((signal) =>
    call('GET /api/annotations', { query: { review: 'needs_review' }, signal }),
  );
  const items = $derived(list.data?.items ?? []);

  let pack = $state('');
  let lang = $state('');
  let busyId = $state<string | null>(null);
  let failure = $state<unknown>(null);
  let status = $state('');
  let summary = $state<HTMLElement>();
  let backLink = $state<HTMLElement>();

  const packs = $derived([...new Set(items.map((a) => a.pack_id))].sort());
  const langs = $derived([...new Set(items.flatMap((a) => (a.locale ? [a.locale] : [])))].sort());
  // An item for every language is relevant to each language.
  const shown = $derived(
    items.filter(
      (a) => (!pack || a.pack_id === pack) && (!lang || a.locale === null || a.locale === lang),
    ),
  );
  // A filter whose last item was approved goes back to "all".
  $effect(() => {
    if (pack && !packs.includes(pack)) pack = '';
    if (lang && !langs.includes(lang)) lang = '';
  });

  function href(a: AnnotationView): string | null {
    if (a.label === null) return null; // the pack is not installed
    if (a.kind === 'card') return cardHref(`${a.pack_id}/${a.ref}`);
    if (a.kind === 'deck') return deckHref(a.pack_id);
    if (a.kind === 'spread' || a.kind === 'position') return spreadHref(a.pack_id);
    return resolve('/library/methods/[id]', { id: encodeURIComponent(a.pack_id) });
  }
  const excerpt = (s: string) => (s.length > 160 ? `${s.slice(0, 160)}…` : s);

  async function approve(a: AnnotationView) {
    busyId = a.id;
    failure = null;
    status = '';
    try {
      await call('PUT /api/annotations', {
        body: {
          kind: a.kind,
          pack_id: a.pack_id,
          ref: a.ref,
          locale: a.locale,
          name: a.name,
          note: a.note,
          review: 'approved',
          review_note: a.review_note,
        },
      });
      list.set({ items: items.filter((x) => x.id !== a.id) });
      status = t('annotations.review.approvedStatus');
      // The row (and its button) is gone: keep the keyboard on the list.
      await tick();
      (summary ?? backLink)?.focus();
    } catch (e) {
      failure = e;
    } finally {
      busyId = null;
    }
  }
</script>

<Page title={t('annotations.review.title')} lead={t('annotations.review.lead')}>
  <p class="back"><a href={resolve('/library')} bind:this={backLink}>{t('annotations.review.back')}</a></p>
  <p class="status" role="status" aria-live="polite">{status}</p>
  {#if list.error}
    <ErrorState error={list.error} onretry={list.retry} />
  {:else if !list.data}
    <Skeleton lines={5} />
  {:else if items.length === 0}
    <EmptyState
      title={t('annotations.review.empty')}
      body={t('annotations.review.emptyBody')}
      icon="eye"
    />
  {:else}
    <div class="filters cluster">
      <Select
        label={t('annotations.review.pack')}
        bind:value={pack}
        options={[
          { value: '', label: t('annotations.review.allPacks') },
          ...packs.map((p) => ({ value: p, label: p })),
        ]}
      />
      <Select
        label={t('annotations.review.language')}
        bind:value={lang}
        options={[
          { value: '', label: t('annotations.allLanguages') },
          ...langs.map((l) => ({ value: l, label: languageName(l) })),
        ]}
      />
    </div>
    <p class="count" tabindex="-1" bind:this={summary}>{t('annotations.review.count', { count: shown.length })}</p>
    {#if failure}<ErrorState error={failure} compact />{/if}

    {#if shown.length === 0}
      <p class="none">{t('annotations.review.noMatch')}</p>
    {:else}
      <ul class="rows">
        {#each shown as a (a.id)}
          {@const to = href(a)}
          {@const title = a.label ?? a.ref}
          <li class="row">
            <div class="head">
              <Badge>{t('annotations.kind', { kind: a.kind })}</Badge>
              {#if to}
                <a class="name serif" href={to}>{title}</a>
              {:else}
                <span class="name serif">{t('annotations.review.notInstalled', { ref: `${a.pack_id}/${a.ref}` })}</span>
              {/if}
              <ReviewBadge />
              <Badge>{a.locale ? languageName(a.locale) : t('annotations.allLanguages')}</Badge>
            </div>
            {#if a.name}<p lang={a.locale ?? undefined}>{t('annotations.review.yourWording', { name: a.name })}</p>{/if}
            {#if a.review_note}<p>{t('annotations.review.reviewNote', { note: a.review_note })}</p>{/if}
            {#if a.note}<p class="note">{t('annotations.review.note', { note: excerpt(a.note) })}</p>{/if}
            <div>
              <Button
                size="sm"
                icon="check"
                loading={busyId === a.id}
                aria-label={t('annotations.review.approveFor', { label: title })}
                onclick={() => approve(a)}>{t('annotations.review.approve')}</Button
              >
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</Page>

<style>
  .back {
    margin-bottom: var(--sp-4);
  }
  .back a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
  .filters {
    align-items: flex-end;
    gap: var(--sp-4);
  }
  .count,
  .status {
    margin-top: var(--sp-1);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .count:focus {
    outline: none;
  }
  .none {
    margin-top: var(--sp-4);
    color: var(--c-ink-muted);
  }
  .rows {
    display: grid;
    gap: var(--sp-3);
    margin: var(--sp-3) 0 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  .name {
    font-size: var(--fs-md);
    overflow-wrap: anywhere;
  }
  .row p {
    max-width: var(--measure);
    overflow-wrap: anywhere;
  }
  .note {
    white-space: pre-line;
    color: var(--c-ink-muted);
  }
</style>

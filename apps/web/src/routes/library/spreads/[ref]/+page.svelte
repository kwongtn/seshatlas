<script lang="ts">
  // A spread: its layout and the meaning of each position.
  import AnnotationPanel from '#lib/annotations/AnnotationPanel.svelte';
  import { contentLocale, loadFlags, NO_FLAGS } from '#lib/annotations/flags.js';
  import ReviewBadge from '#lib/annotations/ReviewBadge.svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import { packId } from '#lib/browse/links.js';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import Background from '#lib/help/Background.svelte';
  import Hint from '#lib/help/Hint.svelte';
  import { SPREAD_TERMS } from '#lib/help/tradition.js';
  import { t } from '#lib/i18n/index.svelte.js';
  import ScrollRegion from '#lib/methods/ScrollRegion.svelte';
  import SpreadLayout from '#lib/reading/SpreadLayout.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  const ref = $derived(page.params.ref ?? '');
  const r = resource((signal) => call('GET /api/spreads/:ref', { params: { ref }, signal }));
  const s = $derived(r.data);
  void settings.load().catch(() => {});
  const spreadId = $derived(s ? packId(s.ref) : '');
  const flags = resource((signal) =>
    spreadId ? loadFlags(spreadId, signal) : Promise.resolve(NO_FLAGS),
  );
  const reload = () => {
    r.retry();
    flags.retry();
  };
</script>

{#snippet flaggedBadge()}<ReviewBadge />{/snippet}

<Page
  {...s && flags.data?.isFlagged('spread', '-') ? { actions: flaggedBadge } : {}}
  title={s?.name ?? t('browse.spread.title')}
  eyebrow={s ? t('browse.spread.eyebrow', { count: s.position_count, version: s.version }) : undefined}
  lead={s?.description ?? undefined}
  help={SPREAD_TERMS[spreadId]}
>
  <p class="back"><a href={resolve('/library?tab=spreads')}>{t('browse.library.back')}</a></p>
  {#if r.error}
    <ErrorState error={r.error} onretry={r.retry} />
  {:else if !s}
    <Skeleton height="16rem" />
  {:else}
    <div class="wording">
      <AnnotationPanel
        kind="spread"
        packId={spreadId}
        label={s.name}
        locales={[]}
        contentLocale={contentLocale()}
        onchange={reload}
      />
    </div>

    {#if s.instructions}<p class="instructions">{s.instructions}</p>{/if}

    {#if s.layout.type !== 'none' && s.positions.length}
      <div class="layout">
        <SpreadLayout spread={s} label={t('browse.spread.layout', { name: s.name })} />
      </div>
    {/if}

    <!-- Six columns do not fit a phone: the table scrolls inside its own labelled region, not the page (WCAG 1.4.10). -->
    <ScrollRegion label={t('browse.spread.positions')} hint={t('layout.scrollHint', { cols: 6 })}>
      <table>
        <caption>{t('browse.spread.positions')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('browse.spread.order')}</th>
            <th scope="col">{t('browse.spread.position')} <Hint term="spreads:position" /></th>
            <th scope="col">{t('browse.spread.meaning')}</th>
            <th scope="col">{t('browse.spread.optional')}</th>
            <th scope="col">{t('browse.spread.stack')} <Hint term="app:position-stack" /></th>
            <th scope="col">{t('annotations.col.own')}</th>
          </tr>
        </thead>
        <tbody>
          {#each s.positions as p (p.key)}
            <tr>
              <td>{p.order}</td>
              <th scope="row" class="serif">
                {p.label}
                {#if flags.data?.isFlagged('position', p.key)}<ReviewBadge />{/if}
              </th>
              <td>{p.meaning ?? '—'}</td>
              <td>{p.optional ? t('common.yes') : t('common.no')}</td>
              <td>{p.allow_stack ? t('common.yes') : t('common.no')}</td>
              <td>
                <AnnotationPanel
                  compact
                  kind="position"
                  packId={spreadId}
                  refKey={p.key}
                  label={p.label}
                  locales={[]}
                  contentLocale={contentLocale()}
                  onchange={reload}
                />
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>
    {#if s.positions.length === 0}
      <p class="meta">{t('browse.spread.noPositions')}</p>
    {/if}

    <!-- Background (ADR-0086): entries about the spread, and about each of its positions (named above the entry). -->
    <Background
      scope="spreads"
      target={[
        { kind: 'spread', id: spreadId },
        ...s.positions.map((p) => ({ kind: 'position' as const, spread: spreadId, key: p.key })),
      ]}
      positionName={(key) => s.positions.find((p) => p.key === key)?.label}
    />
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
  .instructions {
    max-width: var(--measure);
    margin-bottom: var(--sp-4);
    white-space: pre-line;
  }
  .wording {
    margin-bottom: var(--sp-4);
  }
  .layout {
    margin-bottom: var(--sp-6);
    padding: var(--sp-4);
    border-radius: var(--r-lg);
    background: var(--c-felt);
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  caption {
    text-align: start;
    font-family: var(--font-serif);
    font-size: var(--fs-lg);
    margin-bottom: var(--sp-2);
  }
  th,
  td {
    padding: var(--sp-2) var(--sp-3) var(--sp-2) 0;
    border-bottom: 1px solid var(--c-line);
    text-align: start;
    vertical-align: top;
  }
  thead th {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
    font-weight: var(--fw-medium);
  }
  tbody th {
    font-weight: var(--fw-regular);
  }
  td:first-child {
    color: var(--c-ink-muted);
    font-variant-numeric: tabular-nums;
  }
</style>

<script lang="ts">
  // Interpretations side by side (SPEC §8.6, §10.4): 2–3 columns, predictions highlighted, a rating
  // per interpretation that is the person's own judgement.
  import type { InterpretationView } from '@seshatlas/core';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import { errorMessage } from '#lib/errors.js';
  import { formatWhen, t } from '#lib/i18n/index.svelte.js';
  import AuthorLine from '#lib/llm/AuthorLine.svelte';
  import { authorLabel, horizonLabel } from '#lib/llm/labels.js';
  import Markdown from '#lib/llm/Markdown.svelte';
  import Rating from '#lib/llm/Rating.svelte';
  import { toasts } from '#lib/toast.svelte.js';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  const MAX = 3;
  const id = $derived(page.params.id ?? '');
  const detail = resource((signal) => call('GET /api/readings/:id', { params: { id }, signal }));
  const items = $derived(
    [...(detail.data?.interpretations ?? [])].sort((a, b) =>
      a.created_at.localeCompare(b.created_at),
    ),
  );

  let chosen = $state<string[] | null>(null);
  // Default: the latest ones.
  const selected = $derived(chosen ?? items.slice(-MAX).map((i) => i.id));
  const columns = $derived(items.filter((i) => selected.includes(i.id)));
  let busy = $state<Record<string, boolean>>({});

  function toggle(itemId: string, on: boolean) {
    chosen = on ? [...selected, itemId] : selected.filter((x) => x !== itemId);
  }

  async function rate(i: InterpretationView, rating: number | null) {
    busy[i.id] = true;
    try {
      const updated = await call('PATCH /api/interpretations/:id', {
        params: { id: i.id },
        body: { rating },
      });
      const d = detail.data;
      if (d)
        detail.set({
          ...d,
          interpretations: d.interpretations.map((x) => (x.id === updated.id ? updated : x)),
        });
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy[i.id] = false;
    }
  }
</script>

<Page title={t('llm.compare.title')} lead={t('llm.compare.lead')} width="wide">
  {#snippet actions()}
    <Button variant="ghost" icon="undo" href={resolve('/readings/[id]', { id })}>{t('llm.backToReading')}</Button>
  {/snippet}

  {#if detail.error}
    <ErrorState error={detail.error} onretry={detail.retry} />
  {:else if !detail.data}
    <Skeleton lines={6} />
  {:else if items.length < 2}
    <EmptyState icon="grid" title={t('llm.compare.empty')} body={t('llm.compare.emptyBody')}>
      {#snippet actions()}
        <Button size="sm" icon="chat" href={resolve('/readings/[id]/paste', { id })}>{t('llm.actions.paste')}</Button>
        <Button size="sm" icon="edit" href={resolve('/readings/[id]/write', { id })}>{t('llm.actions.write')}</Button>
      {/snippet}
    </EmptyState>
  {:else}
    {@const reading = detail.data.reading}
    <fieldset class="choose">
      <legend>{t('llm.compare.choose', { max: MAX })}</legend>
      {#each items as i (i.id)}
        {@const on = selected.includes(i.id)}
        <label class="pick" class:on>
          <input
            type="checkbox"
            checked={on}
            disabled={!on && selected.length >= MAX}
            onchange={(e) => toggle(i.id, e.currentTarget.checked)}
          />
          <span>{authorLabel(i.author)}</span>
          <span class="meta">{formatWhen(i.created_at, reading.tz, { dateStyle: 'medium' })}</span>
        </label>
      {/each}
    </fieldset>
    {#if columns.length < 2}<p class="meta" role="status">{t('llm.compare.chooseMore')}</p>{/if}

    <!-- A scrolling region must take focus so a keyboard can scroll it (WCAG 2.1.1). -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="cols" role="region" aria-label={t('llm.compare.columns')} tabindex="0" style:--n={String(columns.length)}>
      {#each columns as i (i.id)}
        {@const predictions = detail.data.predictions.filter((p) => p.interpretation_id === i.id && !p.deleted_at)}
        <article class="col surface">
          <AuthorLine interpretation={i} revision={reading.revision} tz={reading.tz} level={2} />
          {#if i.invented_cards.length}
            <p class="note warn">{t('llm.invented', { count: i.invented_cards.length, cards: i.invented_cards.join(', ') })}</p>
          {/if}
          <div class="body"><Markdown source={i.body_markdown} headingOffset={2} /></div>
          <div class="predictions">
            <h3>{t('llm.trailer.predictions', { count: predictions.length })}</h3>
            {#if predictions.length}
              <ul>
                {#each predictions as p (p.id)}
                  <li>
                    <mark>{p.text}</mark>
                    <span class="meta">{horizonLabel(p.horizon)} · {t('llm.predictionStatus', { status: p.status })}</span>
                  </li>
                {/each}
              </ul>
            {:else}
              <p class="meta">{t('llm.trailer.noPredictions')}</p>
            {/if}
          </div>
          <Rating value={i.rating} busy={!!busy[i.id]} onchange={(v) => rate(i, v)} />
        </article>
      {/each}
    </div>
  {/if}
</Page>

<style>
  .choose {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin: 0 0 var(--sp-4);
    padding: 0;
    border: 0;
  }
  .choose legend {
    padding: 0;
    margin-bottom: var(--sp-2);
    font-weight: var(--fw-medium);
    font-size: var(--fs-sm);
  }
  .pick {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    padding: 0 var(--sp-3);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-pill);
    cursor: pointer;
  }
  .pick.on {
    border-color: var(--c-accent);
    background: var(--c-accent-soft);
  }
  .pick input {
    accent-color: var(--c-accent);
  }
  .cols {
    display: flex;
    gap: var(--sp-4);
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    padding-bottom: var(--sp-2);
  }
  .col {
    flex: 0 0 85%;
    scroll-snap-align: start;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    min-width: 0;
  }
  @media (min-width: 56rem) {
    .cols {
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
      overflow-x: visible;
    }
  }
  .body {
    font-family: var(--font-serif);
    flex: 1;
  }
  .predictions h3 {
    margin: 0 0 var(--sp-2);
    font-size: var(--fs-base);
  }
  .predictions ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .predictions li {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  mark {
    padding: 0 0.15em;
    background: var(--c-accent-soft);
    color: var(--c-ink);
    border-radius: var(--r-sm);
    font-family: var(--font-serif);
  }
  .note {
    margin: 0;
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-sm);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
</style>

<script lang="ts">
  // Accepted interpretations of a reading, oldest first (embedded in the reading detail). Model text
  // is labelled with its provider/model and status; the person's own text says so.
  import type { InterpretationView, ReadingDetail } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import Icon from '../components/Icon.svelte';
  import { errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import { toasts, toastUndo } from '../toast.svelte.js';
  import AuthorLine from './AuthorLine.svelte';
  import Markdown from './Markdown.svelte';
  import Rating from './Rating.svelte';

  interface Props {
    detail: ReadingDetail;
    onreload: () => void;
  }
  let { detail, onreload }: Props = $props();

  const LONG = 1500;
  const uid = $props.id();
  const id = $derived(detail.reading.id);
  const items = $derived(
    [...detail.interpretations].sort(
      (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
    ),
  );
  let expanded = $state<Record<string, boolean>>({});
  let busy = $state<Record<string, boolean>>({});

  async function rate(i: InterpretationView, rating: number | null) {
    busy[i.id] = true;
    try {
      await call('PATCH /api/interpretations/:id', { params: { id: i.id }, body: { rating } });
      onreload();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy[i.id] = false;
    }
  }

  async function remove(i: InterpretationView) {
    busy[i.id] = true;
    try {
      await call('DELETE /api/interpretations/:id', { params: { id: i.id } });
      toastUndo(
        t('llm.interpretation.deleted'),
        async () => {
          await call('POST /api/interpretations/:id/restore', { params: { id: i.id } });
          onreload();
        },
        t('llm.interpretation.restored'),
      );
      onreload();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy[i.id] = false;
    }
  }
</script>

{#if items.length === 0}
  <EmptyState
    compact
    icon="chat"
    title={t('llm.interpretations.empty')}
    body={t('llm.interpretations.emptyBody')}
  >
    {#snippet actions()}
      <Button size="sm" icon="copy" href={resolve('/readings/[id]/export', { id })}>{t('llm.actions.export')}</Button>
      <Button size="sm" icon="chat" href={resolve('/readings/[id]/paste', { id })}>{t('llm.actions.paste')}</Button>
      <Button size="sm" icon="edit" href={resolve('/readings/[id]/write', { id })}>{t('llm.actions.write')}</Button>
    {/snippet}
  </EmptyState>
{:else}
  <ol class="list">
    {#each items as i (i.id)}
      {@const long = i.body_markdown.length > LONG}
      {@const open = !long || !!expanded[i.id]}
      <li class="item surface">
        <article>
          <AuthorLine interpretation={i} revision={detail.reading.revision} tz={detail.reading.tz} />

          {#if i.invented_cards.length}
            <p class="note warn" role="note">
              <Icon name="alert" size={16} />
              <span>{t('llm.invented', { count: i.invented_cards.length, cards: i.invented_cards.join(', ') })}</span>
            </p>
          {/if}
          {#if i.structured?.summary}
            <p class="summary"><span class="k">{t('llm.trailer.summary')}</span> {i.structured.summary}</p>
          {/if}

          <!-- Focus inside a collapsed body opens it, so a keyboard never lands on hidden text. -->
          <div
            id="ib-{uid}-{i.id}"
            class="body"
            class:collapsed={!open}
            onfocusin={() => (expanded[i.id] = true)}
          >
            <Markdown source={i.body_markdown} headingOffset={3} />
          </div>
          {#if long}
            <Button
              size="sm"
              variant="ghost"
              icon={open ? 'undo' : 'more'}
              aria-expanded={open}
              aria-controls="ib-{uid}-{i.id}"
              onclick={() => (expanded[i.id] = !open)}
            >
              {open ? t('common.less') : t('llm.interpretation.readAll')}
            </Button>
          {/if}

          {#if i.trailer_error}
            <p class="note" role="note"><Icon name="info" size={16} /><span>{t('llm.trailer.errorSaved')}</span></p>
          {/if}

          <div class="foot">
            <Rating value={i.rating} busy={!!busy[i.id]} onchange={(v) => rate(i, v)} />
            <span class="cluster">
              {#if i.channel === 'manual'}
                <Button
                  size="sm"
                  variant="ghost"
                  icon="edit"
                  href={`${resolve('/readings/[id]/write', { id })}?edit=${i.id}`}
                >
                  {t('common.edit')}
                </Button>
              {/if}
              <Button size="sm" variant="ghost" icon="trash" loading={!!busy[i.id]} onclick={() => remove(i)}>
                {t('common.delete')}
              </Button>
            </span>
          </div>
        </article>
      </li>
    {/each}
  </ol>
{/if}

<style>
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .item {
    padding: var(--sp-4);
  }
  article {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .body {
    font-family: var(--font-serif);
  }
  .body.collapsed {
    max-height: 16rem;
    overflow: hidden;
    mask-image: linear-gradient(to bottom, #000 70%, transparent);
  }
  .summary {
    margin: 0;
    color: var(--c-ink-muted);
  }
  .k {
    font-weight: var(--fw-medium);
    color: var(--c-ink);
  }
  .note {
    display: flex;
    gap: var(--sp-2);
    align-items: flex-start;
    margin: 0;
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-sm);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  .note.warn {
    background: var(--c-warning-soft);
  }
  .note :global(svg) {
    flex: none;
    margin-top: 0.15em;
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2);
    padding-top: var(--sp-2);
    border-top: 1px solid var(--c-line);
  }
</style>

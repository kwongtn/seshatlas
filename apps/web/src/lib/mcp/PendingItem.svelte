<script lang="ts">
  // One interpretation an app proposed, laid out so nothing in it can pass for the person's own record:
  // who wrote it and through which app, what to be careful about, the text exactly as received (as text,
  // never markup), and what accepting would create. Accepting, editing and rejecting are the person's.
  import type { PendingItem } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { resolve } from '$app/paths';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import Tabs from '../components/Tabs.svelte';
  import TextArea from '../components/TextArea.svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { authorLabel, checkInLabel, horizonLabel, languageName } from '../llm/labels.js';
  import Markdown from '../llm/Markdown.svelte';
  import Callout from './Callout.svelte';
  import { nameOr, plainName } from './text.js';

  interface Props {
    item: PendingItem;
    /** Asks the person to confirm (a dialog in the queue); nothing is accepted by this call. */
    onaccept: (item: PendingItem, editedBody?: string) => void;
    onreject: (item: PendingItem) => void;
  }
  let { item, onaccept, onreject }: Props = $props();

  const MAX = 200_000;
  const tz = $derived(item.reading.tz);
  const app = $derived(
    item.client ? nameOr(item.client.name, t('mcp.appName.unknown')) : t('mcp.pending.appGone'),
  );
  const title = $derived(
    item.reading.question.trim() ||
      t('mcp.pending.readingTitle', { when: formatWhen(item.reading.occurred_at, tz) }),
  );
  const model = $derived(item.author.name || (item.author.type === 'llm' ? item.author.model : ''));

  let editing = $state(false);
  let draft = $state('');
  let tab = $state<'edit' | 'preview'>('edit');
  let editButton = $state<HTMLButtonElement>();
  let box = $state<HTMLTextAreaElement>();

  const tooLong = $derived(draft.length > MAX);
  const empty = $derived(draft.trim().length === 0);
  const draftError = $derived(
    empty ? t('mcp.pending.editEmpty') : tooLong ? t('mcp.pending.editTooLong') : undefined,
  );

  async function startEdit() {
    draft = item.body_markdown;
    tab = 'edit';
    editing = true;
    await tick();
    box?.focus();
  }

  async function stopEdit() {
    editing = false;
    await tick();
    document.getElementById(`pi-${item.id}-edit`)?.focus();
  }

  const warnings = $derived(item.warnings);
</script>

<article class="surface item" aria-labelledby="pi-{item.id}-h">
  <header class="stack">
    <p class="line">
      <Badge tone="warning" icon="history">{t('mcp.pending.waiting')}</Badge>
      <span class="meta">
        {t('mcp.pending.from', { app })} ·
        <time datetime={item.received_at}>{t('mcp.pending.received', { when: formatWhen(item.received_at, tz) })}</time>
      </span>
    </p>
    <h2 id="pi-{item.id}-h" tabindex="-1" class:quiet={!item.reading.question.trim()}>{title}</h2>
    <p class="meta">
      {t('mcp.pending.for')}:
      <a href={resolve('/readings/[id]', { id: item.reading.id })}>{t('mcp.pending.openReading')}</a>
    </p>
  </header>

  <p class="byline">
    {t('mcp.pending.writtenBy', {
      author: authorLabel(item.author),
      app: plainName(app),
      language: languageName(item.language),
    })}
  </p>

  {#if warnings.length}
    <Callout tone="warning" title={t('mcp.pending.warnings')}>
      <ul>
        {#each warnings as w (w)}
          <li>
            {#if w === 'invented_card'}
              {t('llm.invented', { count: item.invented_cards.length, cards: item.invented_cards.map((c) => plainName(c, 80)).join(', ') })}
            {:else if w === 'stale_reading'}
              {t('mcp.pending.stale', { answered: item.reading_revision, current: item.reading.revision })}
            {:else if w === 'trailer_error'}
              {t('mcp.pending.trailerError')}
            {:else}
              {t('mcp.pending.noTrailer')}
            {/if}
          </li>
        {/each}
      </ul>
    </Callout>
  {/if}

  {#if editing}
    <section class="edit stack" aria-labelledby="pi-{item.id}-eh">
      <h3 id="pi-{item.id}-eh">{t('mcp.pending.editTitle')}</h3>
      <p class="meta">{t('mcp.pending.editHint', { author: model || t('llm.badge') })}</p>
      <Tabs
        label={t('mcp.pending.editTabs')}
        tabs={[
          { id: 'edit', label: t('mcp.pending.editTab') },
          { id: 'preview', label: t('mcp.pending.previewTab') },
        ]}
        bind:selected={tab}
      >
        {#snippet panel(id)}
          {#if id === 'edit'}
            <TextArea
              label={t('mcp.pending.editLabel')}
              hideLabel
              rows={14}
              error={draftError}
              bind:value={draft}
              bind:element={box}
            />
          {:else}
            <div class="preview"><Markdown source={draft} headingOffset={3} /></div>
          {/if}
        {/snippet}
      </Tabs>
      <p class="meta">{t('mcp.pending.editTrailer')}</p>
    </section>
  {:else}
    <section class="text" aria-labelledby="pi-{item.id}-bh">
      <h3 id="pi-{item.id}-bh">{t('mcp.pending.body')}</h3>
      <div class="body"><Markdown source={item.body_markdown} headingOffset={3} /></div>
    </section>
  {/if}

  <section class="predictions" aria-label={t('mcp.pending.predictions', { count: item.predictions.length })}>
    <p class="meta">{t('mcp.pending.predictions', { count: item.predictions.length })}</p>
    {#if item.predictions.length}
      <ul>
        {#each item.predictions as p, i (i)}
          <li>
            <span>{p.text}</span>
            <span class="meta">
              {horizonLabel(p.horizon)}{p.confidence !== null ? ` · ${t('mcp.pending.confidence', { value: Math.round(p.confidence * 100) })}` : ''} · {checkInLabel(p.check_in_at, tz)}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <footer class="stack">
    <div class="cluster">
      {#if editing}
        <Button variant="primary" icon="check" disabled={!!draftError} onclick={() => onaccept(item, draft)}>
          {t('mcp.pending.acceptEdited')}
        </Button>
        <Button onclick={stopEdit}>{t('mcp.pending.cancel')}</Button>
      {:else}
        <Button
          variant="primary"
          icon="check"
          aria-label="{t('mcp.pending.accept')}: {title}"
          onclick={() => onaccept(item)}
        >
          {t('mcp.pending.accept')}
        </Button>
        <Button icon="edit" id="pi-{item.id}-edit" aria-label="{t('mcp.pending.edit')}: {title}" onclick={startEdit}>
          {t('mcp.pending.edit')}
        </Button>
        <Button
          variant="danger"
          icon="close"
          aria-label="{t('mcp.pending.reject')}: {title}"
          onclick={() => onreject(item)}
        >
          {t('mcp.pending.reject')}
        </Button>
      {/if}
    </div>
    {#if !editing}<p class="meta">{t('mcp.pending.acceptHint')}</p>{/if}
  </footer>
</article>

<style>
  .item {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: var(--sp-5);
  }
  header {
    --stack-gap: var(--sp-2);
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
  }
  h2 {
    font-size: var(--fs-lg);
    overflow-wrap: anywhere;
  }
  h2:focus {
    outline: none;
  }
  h2.quiet {
    color: var(--c-ink-muted);
  }
  h3 {
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--c-ink-muted);
  }
  .byline {
    font-weight: var(--fw-medium);
    overflow-wrap: anywhere;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  /* The agent's words sit on sunken paper with a side rule: visibly quoted, not the diary's own voice. */
  .body,
  .preview {
    padding: var(--sp-4);
    border-radius: var(--r-md);
    border-inline-start: 3px solid var(--c-line-strong);
    background: var(--c-paper-sunken);
  }
  .predictions ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: var(--sp-2) 0 0;
    padding: 0;
    list-style: none;
  }
  .predictions li {
    display: flex;
    flex-direction: column;
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  ul {
    margin: 0;
    padding-inline-start: var(--sp-4);
  }
  footer {
    --stack-gap: var(--sp-2);
  }
</style>

<script lang="ts">
  // One answer on the Review screen (MRE.3 U6): the question, what the answer holds, its audit (what it did in the last search) and the
  // actions: edit, clear, skip, ignore, undo. Every action goes through the case store, which saves it and keeps five steps of history.

  import type { AnswerInput } from '@seshatlas/core';
  import { type AuditRow, effectiveLocaleChain, resolveI18n } from '@seshatlas/core';
  import Badge from '../../components/Badge.svelte';
  import Button from '../../components/Button.svelte';
  import { i18n, t } from '../../i18n/index.svelte.js';
  import type { CaseStore } from '../case/store.svelte.js';
  import AnswerEditor from './AnswerEditor.svelte';
  import {
    auditOf,
    describeValue,
    editKindOf,
    type Heard,
    questionIdOf,
    type Row,
    STATE_KEY,
  } from './review.js';

  interface Props {
    row: Row;
    store: CaseStore;
    /** The audit of the last search, or null before one finished. */
    audit: readonly AuditRow[] | null;
    editing: boolean;
    /** Today as YYYY-MM-DD (the caller reads the clock). */
    today: string;
    onedit: () => void;
    onclose: () => void;
    /** Tells the screen reader what just happened. */
    announce: (what: Heard, name: string) => void;
  }
  let { row, store, audit, editing, today, onedit, onclose, announce }: Props = $props();

  const uid = $props.id();
  let box = $state<HTMLElement>();

  const answer = $derived(store.answerOf(row.key));
  const ignored = $derived(store.isIgnored(row.key));
  const canUndo = $derived((store.case?.answers[row.key]?.history.length ?? 0) > 0);
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  const instance = $derived(row.key.includes('#') ? row.key.split('#')[1] : null);
  const title = $derived(
    (row.question ? resolveI18n(row.question.text, chain) : null) ?? questionIdOf(row.key),
  );
  // The name an assistive technology hears on every button of the row; a repeated question is told apart by its number.
  const name = $derived(instance ? `${title} #${instance}` : title);
  const canEdit = $derived(editKindOf(row.question, answer) !== null);
  const said = $derived(
    auditOf({ state: answer?.state ?? 'cleared', ignored, audit, key: row.key }),
  );

  const label = (action: 'edit' | 'answer' | 'clear' | 'skip' | 'ignore' | 'unignore' | 'undo') =>
    t('rectify.review.action.name', {
      action: t(`rectify.review.action.${action}`),
      question: name,
    });

  // After a button that may leave the row (Clear and Skip hide themselves), the focus goes to the Edit button, or to the row.
  function settle() {
    (box?.querySelector<HTMLElement>('[data-edit]') ?? box)?.focus();
  }
  function put(input: AnswerInput, what: Heard) {
    store.setAnswer(row.key, input);
    announce(what, name);
    settle();
  }
  function save(input: AnswerInput) {
    store.setAnswer(row.key, input);
    onclose();
    announce('saved', name);
    settle();
  }
</script>

<li class="row" data-answer={row.key} bind:this={box} tabindex="-1" aria-labelledby="t-{uid}">
  <div class="main">
    <h3 id="t-{uid}">
      {title}
      {#if instance}<span class="nth">#{instance}</span>{/if}
    </h3>
    {#if answer}
      <p class="value">
        {#if answer.state === 'answered' && answer.value}
          <span class:struck={ignored}>{describeValue(answer.value)}</span>
        {:else if answer.state !== 'answered'}
          <Badge>{t(STATE_KEY[answer.state])}</Badge>
        {/if}
        {#if ignored}<Badge tone="warning">{t('rectify.review.state.ignored')}</Badge>{/if}
      </p>
      {#if answer.state === 'answered' && (answer.precision || answer.confidence)}
        <p class="meta">
          {#if answer.precision}
            <span>{t('rectify.review.meta.precision', { p: t('rectify.review.prec', { p: answer.precision }) })}</span>
          {/if}
          {#if answer.confidence}
            <span>{t('rectify.review.meta.confidence', { c: t('rectify.review.conf', { c: answer.confidence }) })}</span>
          {/if}
        </p>
      {/if}
    {/if}

    <div class="actions">
      {#if canEdit}
        <Button
          size="sm"
          aria-label={label(answer?.state === 'answered' ? 'edit' : 'answer')}
          aria-expanded={editing}
          data-edit
          onclick={onedit}
        >
          {answer?.state === 'answered' ? t('rectify.review.action.edit') : t('rectify.review.action.answer')}
        </Button>
      {/if}
      {#if answer?.state !== 'cleared'}
        <Button size="sm" aria-label={label('clear')} onclick={() => put({ state: 'cleared' }, 'cleared')}>
          {t('rectify.review.action.clear')}
        </Button>
      {/if}
      {#if answer?.state !== 'skipped'}
        <Button size="sm" aria-label={label('skip')} onclick={() => put({ state: 'skipped' }, 'skipped')}>
          {t('rectify.review.action.skip')}
        </Button>
      {/if}
      <Button
        size="sm"
        aria-label={label(ignored ? 'unignore' : 'ignore')}
        onclick={() => {
          const on = !ignored;
          store.setIgnored(row.key, on);
          announce(on ? 'ignored' : 'unignored', name);
        }}
      >
        {ignored ? t('rectify.review.action.unignore') : t('rectify.review.action.ignore')}
      </Button>
      {#if canUndo}
        <Button
          size="sm"
          aria-label={label('undo')}
          onclick={() => {
            void store.undo(row.key);
            announce('undone', name);
            settle();
          }}
        >
          {t('rectify.review.action.undo')}
        </Button>
      {/if}
    </div>

    {#if editing}
      <AnswerEditor
        question={row.question}
        initial={answer}
        {today}
        onsave={save}
        oncancel={() => {
          onclose();
          settle();
        }}
      />
    {/if}
  </div>

  <div class="audit">
    <p class="label">{t('rectify.review.audit.title')}</p>
    <p>{t(said.key, said.params)}</p>
  </div>
</li>

<style>
  .row {
    display: grid;
    gap: var(--sp-3) var(--sp-5);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    list-style: none;
  }
  @media (min-width: 48rem) {
    .row {
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    }
  }
  .main,
  .audit {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  h3 {
    margin: 0;
    font-size: var(--fs-md, 1rem);
    overflow-wrap: anywhere;
  }
  .nth {
    color: var(--c-ink-muted);
    font-weight: var(--fw-regular, 400);
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .value {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  /* An ignored value stays readable; the line through it is only a second cue beside the "Ignored" label. */
  .struck {
    text-decoration: line-through;
    text-decoration-thickness: 1px;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1) var(--sp-4);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .audit {
    padding-inline-start: var(--sp-4);
    border-inline-start: 2px solid var(--c-line);
    color: var(--c-ink);
    font-size: var(--fs-sm);
  }
  @media (max-width: 47.99rem) {
    .audit {
      padding-inline-start: 0;
      padding-block-start: var(--sp-3);
      border-inline-start: 0;
      border-block-start: 1px solid var(--c-line);
    }
  }
  .label {
    color: var(--c-ink-muted);
    font-weight: var(--fw-semibold);
  }
</style>

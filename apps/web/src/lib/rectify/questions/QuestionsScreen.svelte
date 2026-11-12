<script lang="ts">
  // The Questions screen of a case (plan 6.6 and 8, MRE.3 U4). One question at a time, the one the engine ranks first by the gain in
  // feasible time, with why it is asked beside it. Every answer saves at once through the case store (autosave, a quiet "Saved" in the
  // frame); the search runs by itself when it is small (the run store) and the next question follows from its result. Everything is
  // optional. When the search has no result (it failed, or has not finished) the pack's own order stands in, so answers stay editable.
  import {
    type AnswerInput,
    effectiveLocaleChain,
    type Question,
    resolveI18n,
  } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import ErrorState from '../../components/ErrorState.svelte';
  import Page from '../../components/Page.svelte';
  import Skeleton from '../../components/Skeleton.svelte';
  import { i18n, t } from '../../i18n/index.svelte.js';
  import { type CaseStore, useCaseStore } from '../case/store.svelte.js';
  import { eventKindsOf } from '../events/events.js';
  import { type RunStore, useRunStore } from '../run/run.svelte.js';
  import Meter from '../shared/Meter.svelte';
  import LowInputNote from './LowInputNote.svelte';
  import QuestionCard from './QuestionCard.svelte';
  import {
    boundingOf,
    documentsOf,
    LEAVE_STATES,
    nextKey,
    suggestedOf,
    todayLocal,
  } from './questions.js';

  interface Props {
    /** The `[id]` layout provides both; a test passes its own. */
    store?: CaseStore;
    run?: Pick<RunStore, 'result' | 'pack' | 'resultCurrent' | 'status' | 'blockedBy'>;
    /** The day a "how old now" answer is said. */
    today?: string;
  }
  let { store = useCaseStore(), run = useRunStore(), today = todayLocal() }: Props = $props();

  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  const words = (q: Question) => resolveI18n(q.text, chain) ?? q.id;

  const view = $derived(store.case);
  const pack = $derived(run.pack);
  const result = $derived(run.result);
  const ctx = $derived(view ? { settings: view.settings, answers: view.answers } : null);

  // Keys the screen wrote in this visit may not be in the server copy yet; the store's `answerOf` has them.
  let wrote = $state.raw<string[]>([]);
  // Questions left in this visit (Skip and the like): a repeatable question stays open on the server until its last slot is used.
  let left = $state.raw<string[]>([]);
  let picked = $state<string | null>(null);
  // Focus follows the person's own actions only; the first card never takes focus on load.
  let moved = $state(false);
  let records = $state<HTMLElement>();

  const keys = $derived(new Set([...Object.keys(view?.answers ?? {}), ...wrote]));
  const stateOf = (key: string) => store.answerOf(key)?.state;
  const open = $derived(
    pack && ctx
      ? suggestedOf(pack, result, ctx).flatMap((s) => {
          const key = nextKey(s.question, keys, stateOf);
          return key && !left.includes(s.question.id) ? [{ ...s, key }] : [];
        })
      : [],
  );
  const documents = $derived(
    pack && ctx
      ? documentsOf(pack, result, ctx).flatMap((question) => {
          const key = nextKey(question, keys, stateOf);
          return key && !left.includes(question.id) ? [{ question, key }] : [];
        })
      : [],
  );
  const current = $derived.by(() => {
    const chosen = picked ? pack?.questions.find((q) => q.id === picked) : undefined;
    const key = chosen ? nextKey(chosen, keys, stateOf) : null;
    if (chosen && key)
      return {
        question: chosen,
        key,
        next: result?.next_questions.find((n) => n.question === chosen.id),
      };
    const first = open[0];
    return first ? { question: first.question, key: first.key, next: first.next } : null;
  });
  const others = $derived(open.filter((o) => o.question.id !== current?.question.id).slice(0, 4));
  const bounding = $derived(pack ? boundingOf(pack, result) : []);
  const stale = $derived(result !== null && (!run.resultCurrent || run.status === 'running'));

  function answer(key: string, input: AnswerInput) {
    store.setAnswer(key, input);
    wrote = [...wrote, key];
    picked = null;
    moved = true;
  }
  function leave(id: string, key: string, state: (typeof LEAVE_STATES)[number]) {
    store.setAnswer(key, { state });
    wrote = [...wrote, key];
    left = [...left, id];
    picked = null;
    moved = true;
  }
  function pick(q: Question) {
    picked = q.id;
    moved = true;
  }
  function toRecords() {
    records?.focus();
    records?.scrollIntoView?.({ block: 'start' });
  }
</script>

<Page title={t('rectify.q.title')} lead={t('rectify.q.lead')} width="narrow">
  <div class="screen" data-screen="questions">
    {#if store.loadError}
      <ErrorState error={store.loadError} title={t('rectify.q.loadFailed')} />
    {:else if !view || (!pack && run.blockedBy !== 'no_pack')}
      <Skeleton lines={6} />
    {:else if !pack}
      <p role="status">{t('rectify.q.noPack')}</p>
    {:else}
      <Meter before={result?.measure_before ?? null} after={result?.measure_after ?? null} />

      {#if result && result.low_input.state !== 'ok'}
        <LowInputNote
          low={result.low_input}
          {bounding}
          setupHref={resolve('/rectify/[id]/setup', { id: store.id })}
          onpick={pick}
        />
      {/if}

      {#if !result}
        <p class="meta">
          {run.status === 'preparing' || run.status === 'running'
            ? t('rectify.q.working')
            : t('rectify.q.engineless')}
        </p>
      {:else if stale}
        <p class="meta">{t('rectify.q.earlier')}</p>
      {/if}

      {#if current}
        <p class="meta">{t('rectify.q.count', { n: open.length })}</p>
        {#key current.key}
          <QuestionCard
            question={current.question}
            next={current.next}
            {today}
            focus={moved}
            onrecords={documents.length > 0 && current.question.category !== 'documents' ? toRecords : null}
            onanswer={(input) => answer(current.key, input)}
            onleave={(state) => leave(current.question.id, current.key, state)}
          />
        {/key}
      {:else}
        <p>{t('rectify.q.none')}</p>
      {/if}
      {#if result?.questions_trimmed}<p class="meta">{t('rectify.q.trimmed')}</p>{/if}

      {#if others.length > 0}
        <section class="part" aria-labelledby="others-h">
          <h2 id="others-h">{t('rectify.q.others')}</h2>
          <ul>
            {#each others as o (o.question.id)}
              <li><button type="button" class="link" onclick={() => pick(o.question)}>{words(o.question)}</button></li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if eventKindsOf(pack).length > 0}
        <p><a class="link" href={resolve('/rectify/[id]/events', { id: store.id })}>{t('rectify.ev.link')}</a></p>
      {/if}

      {#if documents.length > 0}
        <section class="part" aria-labelledby="records-h">
          <h2 id="records-h" tabindex="-1" bind:this={records}>{t('rectify.q.records.title')}</h2>
          <p class="meta">{t('rectify.q.records.lead')}</p>
          <ul>
            {#each documents as d (d.question.id)}
              <li><button type="button" class="link" onclick={() => pick(d.question)}>{words(d.question)}</button></li>
            {/each}
          </ul>
        </section>
      {/if}
    {/if}
  </div>
</Page>

<style>
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding-block-end: var(--sp-6);
  }
  .part {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  h2 {
    margin: 0;
    font-size: var(--fs-md, 1rem);
  }
  h2:focus-visible {
    outline: 2px solid var(--c-focus, var(--c-accent));
    outline-offset: 2px;
  }
  p,
  ul {
    margin: 0;
  }
  ul {
    padding-inline-start: 1.25rem;
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    min-block-size: var(--tap);
    color: var(--c-accent);
    font: inherit;
    text-align: start;
    text-decoration: underline;
    cursor: pointer;
  }
  a.link {
    display: inline-flex;
    align-items: center;
  }
</style>

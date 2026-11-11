<script lang="ts">
  // The Review screen of a case (plan 8, MRE.3 U6): every answer by group with edit, clear, skip, ignore and undo; the live diff of the
  // feasible time after the last change (shown by itself when the search is small, behind a button when it is not); and, beside each answer,
  // the audit: what it did in the last search, and which runner and parts ran. The audit is the explanation, not a score.
  import type { DeriveResult, Measure } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import Button from '../../components/Button.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import ErrorState from '../../components/ErrorState.svelte';
  import Page from '../../components/Page.svelte';
  import Skeleton from '../../components/Skeleton.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { type CaseStore, useCaseStore } from '../case/store.svelte.js';
  import { useRunStore } from '../run/run.svelte.js';
  import Meter from '../shared/Meter.svelte';
  import AnswerRow from './AnswerRow.svelte';
  import { groupAnswers, type Heard, type ReviewRun } from './review.js';

  interface Props {
    /** The `[id]` layout provides both stores; a test passes its own. */
    store?: CaseStore;
    run?: ReviewRun;
  }
  let { store = useCaseStore(), run = useRunStore() }: Props = $props();

  const uid = $props.id();
  // The day a new "age now" answer is dated: the local day of this device.
  const today = new Date().toLocaleDateString('en-CA');

  const keys = $derived(Object.keys(store.case?.answers ?? {}));
  const groups = $derived(groupAnswers(keys, run.pack));
  const audit = $derived(run.result?.audit ?? null);

  let editing = $state<string | null>(null);
  let heard = $state('');
  const announce = (what: Heard, question: string) => {
    heard = t('rectify.review.said', { what, question });
  };

  // The diff: the measure of the search before the last change and after it. It is made when a result for a different input arrives
  // while this screen is open; the first result seen has nothing to be compared with.
  let diff = $state.raw<{ before: Measure; after: Measure } | null>(null);
  let seen: DeriveResult | null = null;
  $effect(() => {
    const r = run.result;
    untrack(() => {
      if (!r) return;
      if (seen && r.input_hash !== seen.input_hash)
        diff = { before: seen.measure_after, after: r.measure_after };
      seen = r;
    });
  });
  const unchanged = $derived(
    diff !== null &&
      diff.before.total_ms === diff.after.total_ms &&
      diff.before.windows === diff.after.windows,
  );
  const searching = $derived(run.status === 'running' || run.status === 'preparing');
  const parts = $derived(
    (run.result?.capabilities_used ?? [])
      .map((c) => t('rectify.review.cap', { c }))
      .join(t('rectify.review.v.sep')),
  );
</script>

<Page title={t('rectify.review.title')} lead={t('rectify.review.lead')} width="wide">
  <div class="screen" data-screen="review">
    {#if store.loadError}
      <ErrorState error={store.loadError} title={t('rectify.review.loadFailed')} />
    {:else if !store.case}
      <Skeleton lines={6} />
    {:else if keys.length === 0}
      <EmptyState title={t('rectify.review.empty.title')} body={t('rectify.review.empty.body')} icon="history">
        {#snippet actions()}
          <Button href={resolve('/rectify/[id]/questions', { id: store.id })} variant="primary">
            {t('rectify.review.empty.go')}
          </Button>
        {/snippet}
      </EmptyState>
    {:else}
      <section class="part" aria-labelledby="diff-{uid}">
        <h2 id="diff-{uid}">{t('rectify.review.diff.title')}</h2>
        <div class="live" aria-live="polite">
          {#if run.resultCurrent && run.result}
            {#if diff}
              <Meter before={diff.before} after={diff.after} />
              {#if unchanged}<p>{t('rectify.review.diff.same')}</p>{/if}
            {:else}
              <h3 class="sub">{t('rectify.review.diff.standing')}</h3>
              <Meter before={run.result.measure_before} after={run.result.measure_after} />
            {/if}
          {:else}
            {#if searching}
              <p>{t('rectify.review.diff.updating')}</p>
            {:else if run.status === 'failed'}
              <p>{t('rectify.review.diff.failed')}</p>
            {:else if run.status === 'blocked'}
              <p>{t('rectify.review.diff.blocked')}</p>
            {:else if run.level === 'run'}
              <div class="ask">
                <Button onclick={() => void run.run()}>{t('rectify.review.diff.button')}</Button>
                <p class="meta">{t('rectify.review.diff.buttonHint')}</p>
              </div>
            {:else if run.level === 'confirm'}
              <p>{t('rectify.review.diff.confirm')}</p>
            {:else}
              <p>{t('rectify.review.diff.soon')}</p>
            {/if}
            {#if run.result}
              <h3 class="sub">{t('rectify.review.diff.previous')}</h3>
              <Meter before={run.result.measure_before} after={run.result.measure_after} />
            {:else}
              <p class="meta">{t('rectify.review.diff.none')}</p>
            {/if}
          {/if}
        </div>
      </section>

      {#if run.result}
        <section class="part" aria-labelledby="last-{uid}">
          <h2 id="last-{uid}">{t('rectify.review.last.title')}</h2>
          <p>
            {t('rectify.review.last.ran', { r: run.ranOn ?? '' })}
            {parts ? t('rectify.review.last.used', { list: parts }) : t('rectify.review.last.usedNone')}
          </p>
          {#if !run.resultCurrent}<p class="meta">{t('rectify.review.last.old')}</p>{/if}
        </section>
      {/if}

      {#each groups as g (g.id)}
        <section class="group" aria-labelledby="g-{uid}-{g.id}">
          <h2 id="g-{uid}-{g.id}">{t(`rectify.review.cat.${g.id}`)}</h2>
          {#if g.id === 'unknown'}<p class="meta">{t('rectify.review.cat.unknownNote')}</p>{/if}
          <ul>
            {#each g.rows as row (row.key)}
              <AnswerRow
                {row}
                {store}
                {audit}
                {today}
                editing={editing === row.key}
                onedit={() => (editing = editing === row.key ? null : row.key)}
                onclose={() => (editing = null)}
                {announce}
              />
            {/each}
          </ul>
        </section>
      {/each}
    {/if}
    <p class="visually-hidden" role="status">{heard}</p>
  </div>
</Page>

<style>
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    padding-block-end: var(--sp-6);
  }
  .part {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
  }
  h2 {
    margin: 0;
    font-size: var(--fs-lg, 1.125rem);
  }
  .sub {
    margin: 0;
    font-size: var(--fs-md, 1rem);
  }
  .live,
  .ask {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    align-items: flex-start;
  }
  p {
    margin: 0;
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>

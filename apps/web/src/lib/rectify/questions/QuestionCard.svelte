<script lang="ts">
  // One question (MRE.3 U4, plan 6.6 and 8): its words, why it is asked (always visible), the inputs, and the ways to answer or leave.
  // "Why" has two parts: the pack's own words, and, when the engine gave numbers, what the answer is expected to do to the feasible time.
  // Skip, I don't know and Prefer not to say are the same to the search; they are three buttons because the person's reason differs.
  import {
    type AnswerInput,
    type AnswerValueKind,
    effectiveLocaleChain,
    type Measure,
    type NextQuestion,
    type Question,
    resolveI18n,
  } from '@seshatlas/core';
  import { onMount, untrack } from 'svelte';
  import Button from '../../components/Button.svelte';
  import Disclosure from '../../components/Disclosure.svelte';
  import Segmented from '../../components/Segmented.svelte';
  import Select from '../../components/Select.svelte';
  import Hint from '../../help/Hint.svelte';
  import { formatNumber, i18n, t } from '../../i18n/index.svelte.js';
  import AnswerFields from './AnswerFields.svelte';
  import {
    CONFIDENCE_CHOICES,
    defaultsOf,
    type Fields,
    inputFrom,
    kindsOf,
    LEAVE_STATES,
    precisionsOf,
  } from './questions.js';

  interface Props {
    question: Question;
    /** The engine's numbers for this question, when it ranked it. */
    next?: NextQuestion | undefined;
    /** The day a "how old now" answer is said. */
    today: string;
    /** Move focus to the heading when the card appears (after the person's own action, never on first load). */
    focus: boolean;
    /** Another question or a record the person can reach from here; null hides the link. */
    onrecords: (() => void) | null;
    onanswer: (input: AnswerInput) => void;
    onleave: (state: (typeof LEAVE_STATES)[number]) => void;
  }
  let { question, next, today, focus, onrecords, onanswer, onleave }: Props = $props();

  const uid = $props.id();
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  const words = (o: Question['text'] | undefined) => (o ? resolveI18n(o, chain) : undefined);
  const kinds = $derived(kindsOf(question));
  // `date_between` takes three kinds; the person picks which one they know. Every other predicate takes one.
  // The parent keys the card on the question, so the first value is the right one.
  let kind = $state<AnswerValueKind>(untrack(() => kindsOf(question)[0] ?? 'text'));
  let fields = $state<Fields>(untrack(() => defaultsOf(question, kind)));
  let invalid = $state(false);
  let heading = $state<HTMLElement>();
  const precisions = $derived(precisionsOf(kind));

  onMount(() => {
    if (focus) heading?.focus();
  });

  function pickKind(k: AnswerValueKind) {
    kind = k;
    // Keep what was typed in the shared fields, but the rounding menu belongs to the kind.
    fields = { ...defaultsOf(question, k), confidence: fields.confidence ?? 'think_so' };
    invalid = false;
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    const input = inputFrom(kind, fields, today);
    invalid = !input;
    if (input) onanswer(input);
  }

  const measure = (m: Measure) =>
    t('rectify.q.measure', {
      windows: m.windows,
      days: m.days,
      hours: formatNumber(Math.round(m.hours_per_day * 10) / 10),
    });
  const why = $derived(words(question.why));
  const help = $derived(words(question.help));
  const precisionOptions = $derived(
    precisions.map((value) => ({ value, label: t('rectify.q.precision', { id: value }) })),
  );
  const confidenceOptions = CONFIDENCE_CHOICES.map((value) => ({
    value,
    label: t('rectify.q.confidence', { id: value }),
  }));
</script>

<section class="card" aria-labelledby="q-{uid}" data-question={question.id}>
  <p class="meta category">{t('rectify.q.category', { id: question.category })}</p>
  <h2 id="q-{uid}" tabindex="-1" bind:this={heading}>{words(question.text) ?? question.id}</h2>

  <div class="why" role="group" aria-labelledby="why-{uid}">
    <p id="why-{uid}" class="why-title">{t('rectify.q.why.title')}</p>
    {#if why}<p>{why}</p>{/if}
    {#if next}
      <p>
        {t('rectify.q.gain', { from: measure(next.from), to: measure(next.to_expected) })}
        <Hint term="app:rectify-feasible" />
      </p>
    {/if}
  </div>

  {#if help}
    <Disclosure id="help-{uid}" label={t('rectify.q.more')}>
      <p class="help">{help}</p>
    </Disclosure>
  {/if}

  <form onsubmit={submit} aria-labelledby="q-{uid}" novalidate>
    {#if kinds.length > 1}
      <Segmented
        label={t('rectify.q.kind')}
        options={kinds.map((value) => ({ value, label: t('rectify.q.kindName', { id: value }) }))}
        value={kind}
        onchange={pickKind}
      />
    {/if}
    {#key kind}
      <AnswerFields {kind} options={question.options} bind:fields />
    {/key}

    {#if precisionOptions.length > 0}
      <Select label={t('rectify.q.precisionLabel')} options={precisionOptions} bind:value={fields.precision} />
    {/if}
    {#if kind !== 'text'}
      <Segmented
        label={t('rectify.q.confidenceLabel')}
        options={confidenceOptions}
        value={CONFIDENCE_CHOICES.find((c) => c === fields.confidence) ?? 'think_so'}
        onchange={(c) => (fields.confidence = c)}
      />
      <p class="meta">{t('rectify.q.confidenceHint')}</p>
    {/if}

    {#if invalid}<p class="error" role="alert">{t('rectify.q.invalid')}</p>{/if}

    <div class="actions">
      <Button type="submit" variant="primary">{t('rectify.q.save')}</Button>
      {#each LEAVE_STATES as state (state)}
        <Button variant="ghost" onclick={() => onleave(state)}>{t(`rectify.q.leave.${state}`)}</Button>
      {/each}
    </div>
    <p class="meta">{t('rectify.q.leaveHint')}</p>
  </form>

  {#if onrecords}
    <p><button type="button" class="link" onclick={onrecords}>{t('rectify.q.haveRecord')}</button></p>
  {/if}
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  p {
    margin: 0;
  }
  h2 {
    margin: 0;
    font-size: var(--fs-lg, 1.125rem);
  }
  h2:focus-visible {
    outline: 2px solid var(--c-focus, var(--c-accent));
    outline-offset: 2px;
  }
  .why {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding: var(--sp-3);
    border-inline-start: 3px solid var(--c-line-strong, var(--c-line));
    background: var(--c-paper-sunken);
    border-radius: var(--r-sm, var(--r-md));
  }
  .why-title {
    font-weight: var(--fw-semibold);
  }
  form {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .error {
    color: var(--c-danger);
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    min-block-size: var(--tap);
    color: var(--c-accent);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
</style>

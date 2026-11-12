<script lang="ts">
  // The form of one dated event (MRE.6 B1): how exact the date is, the date to that length, how sure the person is, and an optional note.
  // Nothing here saves by itself; "Save entry" hands one answer to the screen, which writes it through the case store (autosave).
  // The words name the fields; none says what a date or an event means.
  import type { AnswerInput, EventCategory } from '@seshatlas/core';
  import { onMount, untrack } from 'svelte';
  import Button from '../../components/Button.svelte';
  import Segmented from '../../components/Segmented.svelte';
  import Select from '../../components/Select.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import MentionText from '../../mentions/MentionText.svelte';
  import { CONFIDENCE_CHOICES } from '../questions/questions.js';
  import { type Draft, inputOf, PRECISIONS } from './events.js';

  interface Props {
    category: EventCategory;
    legend: string;
    initial: Draft;
    onsave: (input: AnswerInput) => void;
    oncancel: () => void;
  }
  let { category, legend, initial, onsave, oncancel }: Props = $props();

  const uid = $props.id();
  let d = $state<Draft>(untrack(() => ({ ...initial })));
  let invalid = $state(false);
  let form = $state<HTMLFormElement>();

  // Opening the form is the person's own action, so the first field takes the focus.
  onMount(() => form?.querySelector<HTMLElement>('select, input')?.focus());

  const precisionOptions = PRECISIONS.map((value) => ({
    value,
    label: t('rectify.ev.precision', { id: value }),
  }));
  const confidenceOptions = CONFIDENCE_CHOICES.map((value) => ({
    value,
    label: t('rectify.ev.confidence', { id: value }),
  }));

  function submit(e: SubmitEvent) {
    e.preventDefault();
    const input = inputOf(category, d);
    invalid = !input;
    if (input) onsave(input);
  }
</script>

<form bind:this={form} onsubmit={submit} aria-labelledby="ev-{uid}" novalidate>
  <p id="ev-{uid}" class="legend">{legend}</p>
  <Select
    label={t('rectify.ev.field.precision')}
    hint={t('rectify.ev.precisionHint')}
    options={precisionOptions}
    bind:value={d.precision}
  />
  <div class="row">
    <TextInput label={t('rectify.ev.field.year')} inputmode="numeric" bind:value={d.year} />
    {#if d.precision !== 'year'}
      <TextInput
        label={t('rectify.ev.field.month')}
        inputmode="numeric"
        optional={d.precision === 'unsure'}
        bind:value={d.month}
      />
    {/if}
    {#if d.precision === 'day' || d.precision === 'unsure'}
      <TextInput
        label={t('rectify.ev.field.day')}
        inputmode="numeric"
        optional={d.precision === 'unsure'}
        bind:value={d.day}
      />
    {/if}
  </div>
  <Segmented
    label={t('rectify.ev.field.confidence')}
    options={confidenceOptions}
    bind:value={d.confidence}
  />
  <p class="meta">{t('rectify.ev.confidenceHint')}</p>
  <MentionText
    label={t('rectify.ev.field.note')}
    hint={t('rectify.ev.noteHint')}
    optional
    rows={2}
    maxlength={200}
    bind:value={d.note}
  />
  {#if invalid}<p class="error" role="alert">{t('rectify.ev.invalid')}</p>{/if}
  <div class="actions">
    <Button type="submit" variant="primary" size="sm">{t('rectify.ev.save')}</Button>
    <Button variant="ghost" size="sm" onclick={oncancel}>{t('rectify.ev.cancel')}</Button>
  </div>
</form>

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-3);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper);
  }
  p {
    margin: 0;
  }
  .legend {
    font-weight: var(--fw-semibold);
  }
  .row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr));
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
</style>

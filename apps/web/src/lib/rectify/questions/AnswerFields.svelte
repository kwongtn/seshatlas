<script lang="ts">
  // The inputs for one kind of answer value (MRE.3 U4). Everything is held as text in `fields`; `inputFrom` (questions.ts) turns it into
  // an answer and refuses what the contract refuses. Fixed lists (signs, animals, weekdays, the sixty pairs) are native selects, so
  // the keyboard and the screen reader get the platform's own behaviour. The words here name the field; none says what a value means.
  import { type AnswerValueKind, EVENT_CATEGORIES, RECTIFY_LIMITS } from '@seshatlas/core';
  import Select from '../../components/Select.svelte';
  import TextArea from '../../components/TextArea.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import { i18n, t } from '../../i18n/index.svelte.js';
  import { ANIMALS, BRANCHES, branchHours, type Fields, SIGNS, STEMS } from './questions.js';

  interface Props {
    kind: AnswerValueKind;
    /** The options of a `choice` question. */
    options?: readonly string[] | undefined;
    fields: Fields;
  }
  let { kind, options = [], fields = $bindable() }: Props = $props();

  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  const placeholder = $derived(t('rectify.q.choose'));
  const pairs = range(10).flatMap((s) =>
    range(12)
      .filter((b) => b % 2 === s % 2)
      .map((b) => ({ value: `${s}:${b}`, label: `${STEMS[s]}${BRANCHES[b]}` })),
  );
  const signs = $derived(
    SIGNS.map((id, i) => ({ value: String(i), label: t('rectify.q.sign', { id }) })),
  );
  const animals = $derived(
    ANIMALS.map((id, i) => ({
      value: String(i),
      label: `${BRANCHES[i]} ${t('rectify.q.animal', { id })}`,
    })),
  );
  // 2023-01-01 is a Sunday, so index 0 is Sunday, as the answer's weekday is.
  const weekdays = $derived(
    range(7).map((i) => ({
      value: String(i),
      label: new Intl.DateTimeFormat(i18n.locale, { weekday: 'long', timeZone: 'UTC' }).format(
        new Date(Date.UTC(2023, 0, 1 + i)),
      ),
    })),
  );
  const eventKinds = $derived(
    EVENT_CATEGORIES.map((id) => ({ value: id, label: t('rectify.q.eventKind', { id }) })),
  );
  const choices = $derived(
    options.map((id) => ({ value: id, label: t('rectify.q.option', { id }) })),
  );
  const ticked = $derived(new Set((fields.branches ?? '').split(',').filter(Boolean)));
  function tick(i: number, on: boolean) {
    const next = new Set(ticked);
    if (on) next.add(String(i));
    else next.delete(String(i));
    fields.branches = [...next].sort((a, b) => Number(a) - Number(b)).join(',');
  }
  const span = RECTIFY_LIMITS.span;
</script>

{#if kind === 'choice'}
  <Select label={t('rectify.q.field.choice')} {placeholder} options={choices} bind:value={fields.option} />
{:else if kind === 'ganzhi'}
  <Select label={t('rectify.q.field.ganzhi')} {placeholder} options={pairs} bind:value={fields.pair} />
{:else if kind === 'branches'}
  <fieldset class="group">
    <legend>{t('rectify.q.field.branches')}</legend>
    <div class="checks">
      {#each BRANCHES as branch, i (branch)}
        <label class="check">
          <input
            type="checkbox"
            checked={ticked.has(String(i))}
            onchange={(e) => tick(i, e.currentTarget.checked)}
          />
          <span>{branch} <span class="meta">{branchHours(i)}</span></span>
        </label>
      {/each}
    </div>
  </fieldset>
{:else if kind === 'branch'}
  <Select label={t('rectify.q.field.branch')} {placeholder} options={animals} bind:value={fields.branch} />
{:else if kind === 'sign'}
  <Select label={t('rectify.q.field.sign')} {placeholder} options={signs} bind:value={fields.sign} />
{:else if kind === 'weekday'}
  <Select label={t('rectify.q.field.weekday')} {placeholder} options={weekdays} bind:value={fields.weekday} />
{:else if kind === 'lunar_date'}
  <div class="row">
    <TextInput label={t('rectify.q.field.lunarYear')} optional inputmode="numeric" bind:value={fields.year} />
    <TextInput label={t('rectify.q.field.lunarMonth')} inputmode="numeric" bind:value={fields.month} />
    <TextInput label={t('rectify.q.field.lunarDay')} inputmode="numeric" bind:value={fields.day} />
  </div>
  <label class="check">
    <input
      type="checkbox"
      checked={fields.leap === 'on'}
      onchange={(e) => (fields.leap = e.currentTarget.checked ? 'on' : '')}
    />
    <span>{t('rectify.q.field.leap')}</span>
  </label>
{:else if kind === 'yun_age'}
  <div class="row">
    <TextInput label={t('rectify.q.field.years')} inputmode="numeric" bind:value={fields.years} />
    <TextInput label={t('rectify.q.field.months')} inputmode="numeric" bind:value={fields.months} />
    <TextInput label={t('rectify.q.field.days')} inputmode="numeric" bind:value={fields.days} />
  </div>
{:else if kind === 'clock'}
  <div class="row">
    <TextInput
      label={t('rectify.q.field.clockFrom')}
      type="time"
      help="app:rectify-civil-time"
      bind:value={fields.from}
    />
    <TextInput label={t('rectify.q.field.clockTo')} type="time" optional bind:value={fields.to} />
  </div>
{:else if kind === 'date_range'}
  <div class="row">
    <TextInput label={t('rectify.q.field.dateFrom')} type="date" min={span.from} max={span.to} bind:value={fields.from} />
    <TextInput label={t('rectify.q.field.dateTo')} type="date" min={span.from} max={span.to} bind:value={fields.to} />
  </div>
{:else if kind === 'year_range'}
  <div class="row">
    <TextInput label={t('rectify.q.field.yearFrom')} inputmode="numeric" bind:value={fields.from_year} />
    <TextInput label={t('rectify.q.field.yearTo')} inputmode="numeric" bind:value={fields.to_year} />
  </div>
{:else if kind === 'age_now'}
  <TextInput label={t('rectify.q.field.age')} inputmode="numeric" bind:value={fields.years} />
{:else if kind === 'event'}
  <Select label={t('rectify.q.field.eventKind')} {placeholder} options={eventKinds} bind:value={fields.category} />
  <div class="row">
    <TextInput label={t('rectify.q.field.eventYear')} inputmode="numeric" bind:value={fields.year} />
    <TextInput label={t('rectify.q.field.eventMonth')} optional inputmode="numeric" bind:value={fields.month} />
    <TextInput label={t('rectify.q.field.eventDay')} optional inputmode="numeric" bind:value={fields.day} />
  </div>
  <TextInput label={t('rectify.q.field.note')} optional maxlength={200} bind:value={fields.note} />
{:else if kind === 'text'}
  <TextArea
    label={t('rectify.q.field.text')}
    maxlength={RECTIFY_LIMITS.max_text_answer_chars}
    bind:value={fields.text}
  />
{/if}

<style>
  .group {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
    font-weight: var(--fw-medium);
  }
  .checks {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(11rem, 100%), 1fr));
    gap: var(--sp-1) var(--sp-3);
    margin-block-start: var(--sp-2);
  }
  .row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr));
    gap: var(--sp-3);
  }
  .check {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: var(--tap);
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
    flex: none;
  }
</style>

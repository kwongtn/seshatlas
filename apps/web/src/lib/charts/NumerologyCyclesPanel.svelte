<script lang="ts">
  // The personal year, month and day (SPEC §12.15): worked out on this page, by core's pure `numerologyCycles`, from the birth month and
  // day of the entity and a date the person types. There is no default date, no placeholder, no "today" button and no date picker (a
  // picker opens on today): the field starts empty and says only the shape. Nothing is saved, copied, exported, sent or kept in the URL,
  // the offline cache or the remembered tab, and the date is gone when the person leaves the entity. It is not part of the chart, so the
  // chart's copy and export never carry it. Names and numbers only: nothing here says what a personal year, month or day means (P2).
  import { civilDateOf, type EntityView, numerologyCycles, parseCycleDate } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import TextInput from '../components/TextInput.svelte';
  import { chartT } from './language.js';

  let { entity, masters }: { entity: EntityView; masters: readonly number[] } = $props();
  const t = chartT();
  const uid = $props.id();

  // Held here only. The person left this entity (or the panel closed): the date goes.
  let typed = $state('');
  let touched = $state(false);
  $effect(() => {
    void entity.id;
    untrack(() => {
      typed = '';
      touched = false;
    });
  });

  /** The civil date of the birth in its own zone (never the machine's or UTC's). */
  const birth = $derived(entity.birth ? civilDateOf(entity.birth) : null);
  const date = $derived(parseCycleDate(typed));
  const cycles = $derived(birth && date ? numerologyCycles(birth.m, birth.d, date, masters) : null);
  const text = $derived(typed.trim());
  // A half-typed date is not an error until the field is left or it has the length of a date.
  const invalid = $derived(text !== '' && date === null && (touched || text.length >= 10));
</script>

<section class="cycles" aria-labelledby="cy-{uid}" data-section="cycles">
  <h4 id="cy-{uid}">{t('charts.num.cycles.title')}</h4>
  <p class="note">{t('charts.num.cycles.note')}</p>
  <TextInput
    label={t('charts.num.cycles.label')}
    hint={t('charts.num.cycles.hint')}
    error={invalid ? t('charts.num.cycles.invalid') : undefined}
    autocomplete="off"
    spellcheck={false}
    bind:value={typed}
    onblur={() => (touched = true)}
  />
  <div aria-live="polite">
    {#if cycles}
      <table class="calc kv" data-table="cycles">
        <caption class="visually-hidden">{t('charts.num.cycles.title')}</caption>
        <tbody>
          <tr><th scope="row">{t('charts.num.cycles.year')}</th><td>{cycles.year}</td></tr>
          <tr><th scope="row">{t('charts.num.cycles.month')}</th><td>{cycles.month}</td></tr>
          <tr><th scope="row">{t('charts.num.cycles.day')}</th><td>{cycles.day}</td></tr>
        </tbody>
      </table>
    {/if}
  </div>
</section>

<style>
  .cycles {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  h4 {
    margin: 0;
    font-size: var(--fs-base);
  }
  table.kv th,
  table.kv td {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  table.kv th {
    min-width: 6rem;
  }
  td {
    font-variant-numeric: tabular-nums;
  }
  .note {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>

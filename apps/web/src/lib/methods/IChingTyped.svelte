<script lang="ts">
  // Type a cast instead of choosing each line (SPEC §7.7). The person already has the result of their cast in one of
  // three shapes and types it: six line values, two trigrams and a moving line (Meihua), or a hexagram number and its
  // changing lines. Core's `castFrom*` reads it into the six line values; nothing is suggested or filled in (P1), and
  // what is typed only sets the six lines, which the person still sees, checks and can change one by one.
  import {
    type CastLine,
    castFromHexagram,
    castFromTrigrams,
    castFromValues,
    type TypedCast,
    type TypedField,
  } from '@seshatlas/core';
  import Button from '../components/Button.svelte';
  import Disclosure from '../components/Disclosure.svelte';
  import Field from '../components/Field.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t, zhLang } from '../i18n/index.svelte.js';

  interface Props {
    disabled?: boolean;
    /** The six values read from what was typed, bottom line first. */
    onapply: (lines: CastLine[]) => void;
  }

  const uid = $props.id();
  let { disabled = false, onapply }: Props = $props();

  let values = $state('');
  let upper = $state('');
  let lower = $state('');
  let moving = $state('');
  let hexagram = $state('');
  let changing = $state('');
  let errors = $state<Partial<Record<TypedField, string>>>({});
  /** The inputs, so that a field that could not be read gets the focus and its error is read out with it. */
  const inputs = $state<Partial<Record<TypedField, HTMLInputElement | undefined>>>({});

  const ERROR = {
    values: 'iching.typed.error.values',
    upper: 'iching.typed.error.upper',
    lower: 'iching.typed.error.lower',
    moving: 'iching.typed.error.moving',
    hexagram: 'iching.typed.error.hexagram',
    changing: 'iching.typed.error.changing',
  } as const;

  function run(e: SubmitEvent, read: () => TypedCast) {
    e.preventDefault();
    const r = read();
    if (r.ok) {
      errors = {};
      onapply(r.lines);
    } else {
      errors = { [r.field]: t(ERROR[r.field]) };
      inputs[r.field]?.focus();
    }
  }

  const clear = () => (errors = {});

  /** Trigram numbers, 先天数: the order of the table is the number. */
  const TRIGRAMS = [
    ['☰', '乾'],
    ['☱', '兑'],
    ['☲', '离'],
    ['☳', '震'],
    ['☴', '巽'],
    ['☵', '坎'],
    ['☶', '艮'],
    ['☷', '坤'],
  ] as const;
</script>

<Disclosure id="typed-{uid}" label={t('iching.typed.label')}>
  <div class="typed" aria-labelledby="typed-{uid}" role="group">
    <p class="intro">{t('iching.typed.intro')}</p>

    <form onsubmit={(e) => run(e, () => castFromValues(values))}>
      <TextInput
        label={t('iching.typed.values.label')}
        hint={t('iching.typed.values.hint')}
        error={errors.values}
        bind:value={values}
        bind:element={inputs.values}
        oninput={clear}
        {disabled}
        autocomplete="off"
        inputmode="numeric"
      />
      <Button type="submit" {disabled}>{t('iching.typed.set')}</Button>
    </form>

    <form onsubmit={(e) => run(e, () => castFromTrigrams(upper, lower, moving))}>
      <Field as="legend" label={t('iching.typed.trigrams.label')} hint={t('iching.typed.trigrams.hint')}>
        {#snippet children()}
          <ul class="legend" aria-label={t('iching.typed.trigrams.numbers')}>
            {#each TRIGRAMS as [symbol, name], i (name)}
              <li><span class="n">{i + 1}</span> <span aria-hidden="true">{symbol}</span> <span lang={zhLang()}>{name}</span></li>
            {/each}
          </ul>
          <div class="row">
            <TextInput
              label={t('iching.typed.upper')}
              error={errors.upper}
              bind:value={upper}
              bind:element={inputs.upper}
              oninput={clear}
              {disabled}
              autocomplete="off"
            />
            <TextInput
              label={t('iching.typed.lower')}
              error={errors.lower}
              bind:value={lower}
              bind:element={inputs.lower}
              oninput={clear}
              {disabled}
              autocomplete="off"
            />
            <TextInput
              label={t('iching.typed.moving')}
              error={errors.moving}
              optional
              bind:value={moving}
              bind:element={inputs.moving}
              oninput={clear}
              {disabled}
              autocomplete="off"
              inputmode="numeric"
            />
          </div>
        {/snippet}
      </Field>
      <Button type="submit" {disabled}>{t('iching.typed.set')}</Button>
    </form>

    <form onsubmit={(e) => run(e, () => castFromHexagram(hexagram, changing))}>
      <Field as="legend" label={t('iching.typed.hexagram.label')}>
        {#snippet children()}
          <div class="row">
            <TextInput
              label={t('iching.typed.hexagram.number')}
              hint={t('iching.typed.hexagram.hint')}
              error={errors.hexagram}
              bind:value={hexagram}
              bind:element={inputs.hexagram}
              oninput={clear}
              {disabled}
              autocomplete="off"
              inputmode="numeric"
            />
            <TextInput
              label={t('iching.typed.changing')}
              hint={t('iching.typed.changing.hint')}
              error={errors.changing}
              optional
              bind:value={changing}
              bind:element={inputs.changing}
              oninput={clear}
              {disabled}
              autocomplete="off"
              inputmode="numeric"
            />
          </div>
        {/snippet}
      </Field>
      <Button type="submit" {disabled}>{t('iching.typed.set')}</Button>
    </form>
  </div>
</Disclosure>

<style>
  .typed {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    padding-block: var(--sp-3);
    min-width: 0;
  }
  .intro {
    margin: 0;
    color: var(--c-ink-muted);
  }
  form {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-3);
    min-width: 0;
  }
  form > :global(.field) {
    align-self: stretch;
  }
  .row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: var(--sp-3);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1) var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-sm);
  }
  .n {
    font-weight: var(--fw-semibold);
  }
</style>

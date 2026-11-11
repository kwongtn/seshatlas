<script lang="ts">
  // The clock rules to try (plan 3.4): the time-zone rule of the place on that date, local mean time, and up to two fixed offsets the
  // person types. Each ticked rule is a variant of the search; one always stays ticked. An offset that is not a whole number of minutes
  // from -840 to 840 is flagged and not saved.
  import type { CivilVariant } from '@seshatlas/core';
  import Button from '../../components/Button.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import {
    addOffset,
    CIVIL_MAX,
    canAddOffset,
    hasRule,
    manualOffsets,
    parseMinutes,
    removeRule,
    setOffset,
    toggleRule,
    utcLabel,
  } from './setup.js';

  interface Props {
    civil: readonly CivilVariant[];
    /** Local mean time needs a longitude. */
    hasPlace: boolean;
    onchange: (civil: CivilVariant[]) => void;
  }
  let { civil, hasPlace, onchange }: Props = $props();

  const uid = $props.id();
  let bad = $state<Record<string, boolean>>({});
  const only = $derived(civil.length === 1);
  const tzOn = $derived(hasRule(civil, 'tz_rule'));
  const lmtOn = $derived(hasRule(civil, 'lmt'));
  const offsets = $derived(manualOffsets(civil));

  function typed(id: string, text: string) {
    const minutes = parseMinutes(text);
    bad[id] = minutes === null;
    if (minutes !== null) onchange(setOffset(civil, id, minutes));
  }
</script>

<fieldset class="civil">
  <legend class="visually-hidden">{t('rectify.setup.civil.title')}</legend>
  <p class="meta">{t('rectify.setup.civil.lead')}</p>

  <label class="check">
    <input
      type="checkbox"
      checked={tzOn}
      disabled={(tzOn && only) || (!tzOn && civil.length >= CIVIL_MAX)}
      aria-describedby={only ? `last-${uid}` : undefined}
      onchange={(e) => onchange(toggleRule(civil, 'tz_rule', e.currentTarget.checked))}
    />
    <span>{t('rectify.setup.civil.tz')}</span>
  </label>

  <label class="check">
    <input
      type="checkbox"
      checked={lmtOn}
      disabled={(lmtOn && only) || (!lmtOn && civil.length >= CIVIL_MAX)}
      aria-describedby="lmt-{uid}{only ? ` last-${uid}` : ''}"
      onchange={(e) => onchange(toggleRule(civil, 'lmt', e.currentTarget.checked))}
    />
    <span>{t('rectify.setup.civil.lmt')}</span>
  </label>
  <p class="meta" id="lmt-{uid}">
    {#if lmtOn && !hasPlace}{t('rectify.setup.civil.lmtNeedsPlace')}{/if}
  </p>

  {#each offsets as v, i (v.id)}
    <div class="offset">
      <TextInput
        type="number"
        step={1}
        min={-840}
        max={840}
        label={t('rectify.setup.civil.minutes', { n: i + 1 })}
        hint={t('rectify.setup.civil.minutesHint', { utc: utcLabel(v.minutes) })}
        error={bad[v.id] ? t('rectify.setup.civil.errMinutes') : undefined}
        value={v.minutes}
        oninput={(e) => typed(v.id, e.currentTarget.value)}
      />
      <Button
        size="sm"
        variant="ghost"
        icon="trash"
        disabled={only}
        aria-label={t('rectify.setup.civil.removeOffset', { n: i + 1 })}
        onclick={() => onchange(removeRule(civil, v.id))}
      >
        {t('rectify.setup.civil.removeShort')}
      </Button>
    </div>
  {/each}

  <div>
    <Button size="sm" icon="plus" disabled={!canAddOffset(civil)} onclick={() => onchange(addOffset(civil))}>
      {t('rectify.setup.civil.addOffset')}
    </Button>
  </div>

  <p class="meta" id="last-{uid}">
    {#if only}{t('rectify.setup.civil.last')}{/if}
  </p>
</fieldset>

<style>
  .civil {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  p {
    margin: 0;
  }
  p:empty {
    display: none;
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
  .offset {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-3);
  }
</style>

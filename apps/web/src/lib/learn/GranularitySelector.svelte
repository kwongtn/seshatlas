<script lang="ts">
  // The step-size ladder (plan 5.3, 5.4): one radio group of the units a view can use, the "Show 流分 and 流秒" toggle with its
  // required plain note, and the plain reason for anything that is off. The plan comes from `planView`; this only draws it.
  import Switch from '../components/Switch.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { type Fact, fallbackUnit, type Unit, type ViewPlan } from './granularity.js';

  interface Props {
    plan: ViewPlan;
    value: Unit;
    /** The extension toggle: the 10-minute and 50-second slices. Off by default. */
    extension?: boolean;
    /** A Beginner mode term for an (i) after the extension toggle (the 紫微 stack passes one). */
    extensionHelp?: string;
    onchange?: (unit: Unit) => void;
    onextensionchange?: (on: boolean) => void;
  }

  const uid = $props.id();
  let {
    plan,
    value = $bindable(),
    extension = $bindable(false),
    extensionHelp,
    onchange,
    onextensionchange,
  }: Props = $props();

  const UNIT = {
    decade: 'learn.unit.decade',
    year: 'learn.unit.year',
    month: 'learn.unit.month',
    day: 'learn.unit.day',
    shichen: 'learn.unit.shichen',
    slice10m: 'learn.unit.slice10m',
    slice50s: 'learn.unit.slice50s',
  } as const;
  const FACT = {
    date: 'learn.fact.date',
    time: 'learn.fact.time',
    place: 'learn.fact.place',
    zone: 'learn.fact.zone',
    gender: 'learn.fact.gender',
    shichen: 'learn.fact.shichen',
  } as const satisfies Record<Fact, string>;

  const facts = $derived(plan.missing.map((f) => t(FACT[f])).join(', '));
  /** A unit that is off for its own reason; when the whole view is blocked one message says it, not one per unit. */
  const offUnits = $derived(plan.blocked ? [] : plan.units.filter((u) => !u.enabled));

  function choose(unit: Unit) {
    value = unit;
    onchange?.(unit);
  }
  function toggle(on: boolean) {
    onextensionchange?.(on);
    // Turning the finer layers off while one is selected falls back to 时辰.
    const next = fallbackUnit(value, on);
    if (next !== value) choose(next);
  }
</script>

<fieldset class="gran">
  <legend>{t('learn.gran.label')}</legend>
  {#if plan.units.length > 0}
    <div class="options">
      {#each plan.units as u (u.unit)}
        <label class:checked={u.unit === value} class:off={!u.enabled}>
          <input
            type="radio"
            name="gran-{uid}"
            value={u.unit}
            checked={u.unit === value}
            disabled={!u.enabled}
            onchange={() => choose(u.unit)}
          />
          <span>{t(UNIT[u.unit])}</span>
        </label>
      {/each}
    </div>
  {/if}
  {#if plan.blocked}
    <p class="reason" role="note">{t(plan.blocked.reasonKey, { facts })}</p>
  {/if}
  {#each offUnits as u (u.unit)}
    {#if u.reasonKey}
      <p class="reason">{t('learn.gran.unitOff', { unit: t(UNIT[u.unit]), reason: t(u.reasonKey, { facts }) })}</p>
    {/if}
  {/each}
  {#if plan.extensionToggle}
    <Switch
      label={t('learn.gran.extension')}
      bind:checked={extension}
      hint={t('learn.gran.extensionNote')}
      help={extensionHelp}
      helpSubject="chart"
      onchange={toggle}
    />
  {/if}
</fieldset>

<style>
  .gran {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .options {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
  label {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
    padding: 0 var(--sp-3);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    color: var(--c-ink);
    cursor: pointer;
    font-size: var(--fs-sm);
  }
  label:hover:not(.off) {
    border-color: var(--c-ink-muted);
  }
  /* The chosen unit differs by a thicker border and a bold label as well as a tint, so colour alone is not the cue. */
  label.checked {
    border-color: var(--c-accent);
    border-width: 2px;
    background: var(--c-accent-soft);
    font-weight: var(--fw-semibold);
  }
  label.off {
    cursor: not-allowed;
    border-style: dashed;
    color: var(--c-ink-muted);
  }
  input {
    position: absolute;
    opacity: 0;
    inset: 0;
    margin: 0;
    cursor: inherit;
  }
  label:has(input:focus-visible) {
    outline: 2px solid var(--c-accent);
    outline-offset: 2px;
  }
  .reason {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  @media (forced-colors: active) {
    label.checked {
      border-color: Highlight;
    }
    label.off {
      color: GrayText;
    }
  }
</style>

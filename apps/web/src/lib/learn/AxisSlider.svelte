<script lang="ts">
  // One axis of the learners' section (M8.5 plan 7): a native range input, a typed twin (number, date or time), minus and plus
  // buttons and an optional play button. Dragging is never required (WCAG 2.5.7): every way to move the value is a key, a
  // button or a typed value. Keys: Arrow = one unit, Page Up and Page Down = the next larger unit, Home and End = the range
  // ends. The handler replaces the browser's 10% jump. The value is a plain number; what it means (degrees, a day number,
  // minutes since midnight) and how it reads aloud come in through `format`, `parse` and `valueText`.

  import Button from '../components/Button.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { decimalsOf, parseNumber, roundTo } from './axis-format.js';

  interface Tick {
    value: number;
    label?: string;
  }
  interface Props {
    /** The visible name ("Latitude"). */
    name: string;
    value: number;
    min: number;
    max: number;
    /** One unit: what an Arrow key and the plus and minus buttons move. */
    step: number;
    /** The next larger unit: what Page Up and Page Down move. */
    pageStep: number;
    /** The unit in words ("degrees"), for the accessible name. */
    unit?: string;
    /** The steps in words ("1 degree", "1 day") for the button names and the key help; the number by default. */
    stepText?: string;
    pageText?: string;
    /** The kind of typed twin: text (a number), a native date or a native time field. */
    twin?: 'text' | 'date' | 'time';
    /** Seconds in a time twin (the value counts seconds, not minutes). */
    seconds?: boolean;
    /** The value as the twin shows it. For a date twin `YYYY-MM-DD`, for a time twin `HH:MM`. */
    format?: (value: number) => string;
    /** The twin's text as a value; undefined when it cannot be read. */
    parse?: (text: string) => number | undefined;
    /** The value in plain words for `aria-valuetext` ("14:35 on 2 March 1995, Asia/Kuala_Lumpur, UTC+8"). */
    valueText?: (value: number) => string;
    ticks?: readonly Tick[];
    playable?: boolean;
    playing?: boolean;
    /** The visible key help. Off when the lab states the keys once for a group and passes `describedby`. */
    help?: boolean;
    describedby?: string;
    disabled?: boolean;
    onchange?: (value: number) => void;
    /** The person took hold of this control by any means (key, drag, type, step, play): the scene goes manual. */
    ongrab?: () => void;
    onplaychange?: (playing: boolean) => void;
  }

  const uid = $props.id();
  let {
    name,
    value = $bindable(0),
    min,
    max,
    step,
    pageStep,
    unit,
    stepText,
    pageText,
    twin = 'text',
    seconds = false,
    format,
    parse,
    valueText,
    ticks,
    playable = false,
    playing = $bindable(false),
    help = true,
    describedby,
    disabled = false,
    onchange,
    ongrab,
    onplaychange,
  }: Props = $props();

  const decimals = $derived(decimalsOf(step));
  const show = (v: number) => (format ? format(v) : String(roundTo(v, Math.max(decimals, 0))));
  const read = (text: string) => (parse ? parse(text) : parseNumber(text));
  const clamp = (v: number) => Math.min(max, Math.max(min, v));

  const label = $derived(
    unit
      ? t('learn.slider.label', { name, unit, min: show(min), max: show(max) })
      : t('learn.slider.labelPlain', { name, min: show(min), max: show(max) }),
  );
  const stepWords = $derived(stepText ?? show(step));
  const pageWords = $derived(pageText ?? show(pageStep));
  const spoken = $derived(valueText ? valueText(value) : show(value));
  const helpId = $derived(`axis-${uid}-help`);
  const listId = $derived(`axis-${uid}-ticks`);
  const describedBy = $derived(
    [help ? helpId : undefined, describedby].filter(Boolean).join(' ') || undefined,
  );

  /** Apply a value from a key, a button or the slider itself: snapped to the unit's own step, kept inside the range. */
  function apply(next: number) {
    ongrab?.();
    const v = roundTo(clamp(next), Math.max(decimals, 0));
    if (v !== value) {
      value = v;
      onchange?.(v);
    }
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        apply(value + step);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        apply(value - step);
        break;
      case 'PageUp':
        apply(value + pageStep);
        break;
      case 'PageDown':
        apply(value - pageStep);
        break;
      case 'Home':
        apply(min);
        break;
      case 'End':
        apply(max);
        break;
      default:
        return;
    }
    // The browser would move the thumb as well, by its own jump.
    e.preventDefault();
  }

  // The twin: its text follows the value; typing is read on change or Enter and refused when it is not in the range.
  let text = $state('');
  let error = $state<string | undefined>();
  $effect(() => {
    text = show(value);
    error = undefined;
  });
  function commitText() {
    ongrab?.();
    const n = read(text);
    if (n === undefined || !Number.isFinite(n)) {
      error = t('learn.slider.errorRead', { min: show(min), max: show(max) });
      return;
    }
    if (n < min || n > max) {
      error = t('learn.slider.errorRange', { min: show(min), max: show(max) });
      return;
    }
    error = undefined;
    if (n !== value) {
      value = n;
      onchange?.(n);
    }
    text = show(n);
  }

  function togglePlay() {
    ongrab?.();
    if (!playing && value >= max) return;
    playing = !playing;
    onplaychange?.(playing);
  }
  // Play stops by itself at the end of the range.
  $effect(() => {
    if (playing && value >= max) {
      playing = false;
      onplaychange?.(false);
    }
  });

  const inputmode = $derived(twin !== 'text' ? undefined : min < 0 ? 'text' : 'decimal');
</script>

<div class="axis" class:disabled>
  <label class="name" for="axis-{uid}-range">{name}</label>
  <div class="row">
    <Button
      variant="secondary"
      aria-label={t('learn.slider.minus', { name, step: stepWords })}
      aria-disabled={disabled || value <= min ? 'true' : undefined}
      onclick={() => !disabled && apply(value - step)}
    >
      <span aria-hidden="true">&minus;</span>
    </Button>
    <input
      id="axis-{uid}-range"
      class="range"
      type="range"
      {min}
      {max}
      {step}
      {disabled}
      {value}
      list={ticks?.length ? listId : undefined}
      aria-label={label}
      aria-valuetext={spoken}
      aria-describedby={describedBy}
      oninput={(e) => apply(Number(e.currentTarget.value))}
      {onkeydown}
    />
    <Button
      variant="secondary"
      aria-label={t('learn.slider.plus', { name, step: stepWords })}
      aria-disabled={disabled || value >= max ? 'true' : undefined}
      onclick={() => !disabled && apply(value + step)}
    >
      <span aria-hidden="true">+</span>
    </Button>
  </div>
  {#if ticks?.length}
    <datalist id={listId}>
      {#each ticks as tick (tick.value)}
        <option value={tick.value} label={tick.label}></option>
      {/each}
    </datalist>
  {/if}
  <div class="twinrow">
    <div class="twin">
      <TextInput
        label={t('learn.slider.twin', { name })}
        hideLabel
        bind:value={text}
        type={twin}
        {inputmode}
        {disabled}
        step={twin === 'time' ? (seconds ? 1 : 60) : undefined}
        min={twin === 'text' ? undefined : show(min)}
        max={twin === 'text' ? undefined : show(max)}
        {error}
        onchange={commitText}
        onkeydown={(e: KeyboardEvent) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitText();
          }
        }}
      />
    </div>
    {#if playable}
      <Button
        variant="secondary"
        aria-disabled={disabled || (!playing && value >= max) ? 'true' : undefined}
        aria-label={playing ? t('learn.slider.pauseFor', { name }) : t('learn.slider.playFor', { name })}
        onclick={() => !disabled && togglePlay()}
      >
        {playing ? t('learn.slider.pause') : t('learn.slider.play')}
      </Button>
    {/if}
  </div>
  {#if help}
    <p class="help" id={helpId}>{t('learn.slider.help', { step: stepWords, page: pageWords })}</p>
  {/if}
</div>

<style>
  .axis {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  .name {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--sp-2);
  }
  .range {
    width: 100%;
    min-height: var(--tap);
    margin: 0;
    accent-color: var(--c-accent);
    cursor: pointer;
  }
  .range:disabled {
    cursor: not-allowed;
  }
  .twinrow {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--sp-2);
  }
  .twin {
    flex: 1 1 10rem;
    max-width: 16rem;
    font-variant-numeric: tabular-nums;
  }
  .help {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .disabled {
    opacity: 0.7;
  }
  /* The native range draws itself in forced colours; the twin and the buttons get system colours, and the thumb keeps its outline. */
  @media (forced-colors: active) {
    .range {
      accent-color: Highlight;
    }
  }
</style>

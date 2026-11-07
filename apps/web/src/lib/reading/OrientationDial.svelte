<script lang="ts">
  // How the card lay (SPEC §5.6, §8.2). binary: a flip toggle storing 0 or 180. banded: a dial with
  // the deck's band arcs and labels, optional snapping to band centres, a degree field. continuous:
  // dial and degree field. none: nothing (the record stores 0). The dial starts where the record is
  // (0 for a new card) and only the person moves it.
  import {
    bandCenter,
    deriveOrientation,
    effectiveLocaleChain,
    normalizeDegrees,
    type OrientationModel,
    resolveI18nDisplay,
    snapRotation,
  } from '@seshatlas/core';
  import Switch from '../components/Switch.svelte';
  import Hint from '../help/Hint.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';

  interface Props {
    model: OrientationModel;
    /** Degrees in [0, 360), clockwise from the deck's upright. */
    value: number;
    /** Resolved labels for orientation keys (DeckDetail.orientation_labels). */
    labels?: Record<string, string>;
    /** The card this is for, in the accessible name ("Orientation of The Moon"). */
    cardName?: string;
    snap?: boolean;
    compact?: boolean;
    onchange?: ((deg: number) => void) | undefined;
    /** Enter on the dial: the person is done with this card. */
    oncommit?: (() => void) | undefined;
    /** The focusable control (slider or toggle), for focus management by the wizard. */
    control?: HTMLElement | undefined;
  }

  const uid = $props.id();
  let {
    model,
    value = $bindable(0),
    labels = {},
    cardName,
    snap = $bindable(false),
    compact = false,
    onchange,
    oncommit,
    control = $bindable(),
  }: Props = $props();

  const C = 120;
  const R = 92;
  const STEP = 5;

  const currentKey = $derived.by(() => {
    try {
      return deriveOrientation(model, value).key;
    } catch {
      return undefined;
    }
  });
  // Band labels in the card language, else the interface language, then English (ADR-0020).
  const chain = $derived(
    effectiveLocaleChain({
      ui_locale: i18n.locale,
      card_language: settings.current?.card_language,
    }),
  );
  const labelFor = (key: string) =>
    labels[key] ??
    resolveI18nDisplay(model.bands?.find((b) => b.key === key)?.label, chain) ??
    (key === 'upright' ? t('dial.upright') : key === 'reversed' ? t('dial.reversed') : key);
  const valueText = $derived(
    model.type === 'continuous'
      ? t('dial.degrees', { deg: fmt(value) })
      : `${t('dial.degrees', { deg: fmt(value) })}, ${currentKey ? labelFor(currentKey) : ''}`,
  );
  const name = $derived(cardName ? t('dial.labelFor', { card: cardName }) : t('dial.label'));

  function fmt(deg: number): string {
    return Number.isInteger(deg) ? String(deg) : deg.toFixed(1);
  }

  function set(deg: number) {
    const next = normalizeDegrees(Math.round(deg * 10) / 10);
    if (next === value) return;
    value = next;
    onchange?.(next);
  }

  /** Band centres sorted by angle, for snapping steps. */
  const centres = $derived(
    (model.bands ?? [])
      .map((b) => bandCenter(model, b.key))
      .filter((c): c is number => c !== undefined)
      .sort((a, b) => a - b),
  );

  function snapTo(deg: number): number {
    if (model.type !== 'banded') return snapRotation(model, deg, 1);
    const key = deriveOrientation(model, normalizeDegrees(deg)).key;
    return bandCenter(model, key) ?? deg;
  }

  function stepBy(direction: 1 | -1, size: number) {
    if (snap && model.type === 'banded' && centres.length) {
      const here = normalizeDegrees(value);
      const next =
        direction > 0
          ? (centres.find((c) => c > here + 0.01) ?? centres[0])
          : ([...centres].reverse().find((c) => c < here - 0.01) ?? centres.at(-1));
      set(next ?? here);
    } else {
      set(value + direction * size);
    }
  }

  function onkeydown(e: KeyboardEvent) {
    const size = e.shiftKey ? 1 : STEP;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        stepBy(1, size);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        stepBy(-1, size);
        break;
      case 'PageUp':
        stepBy(1, 45);
        break;
      case 'PageDown':
        stepBy(-1, 45);
        break;
      case 'Home':
        set(0);
        break;
      case 'r':
      case 'R':
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        set(value + 180);
        break;
      case 'Enter':
        if (!oncommit) return;
        oncommit();
        break;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
  }

  // Pointer dragging: the angle from the dial centre, 0 at the top, clockwise.
  let svg = $state<SVGSVGElement>();
  let dragging = $state(false);
  function angleAt(e: PointerEvent): number {
    const box = (svg as SVGSVGElement).getBoundingClientRect();
    const x = e.clientX - (box.left + box.width / 2);
    const y = e.clientY - (box.top + box.height / 2);
    return normalizeDegrees((Math.atan2(x, -y) * 180) / Math.PI);
  }
  function pointerdown(e: PointerEvent) {
    if (e.button !== 0) return;
    dragging = true;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    control?.focus();
    set(snap ? snapTo(angleAt(e)) : Math.round(angleAt(e)));
    e.preventDefault();
  }
  function pointermove(e: PointerEvent) {
    if (!dragging) return;
    set(snap ? snapTo(angleAt(e)) : Math.round(angleAt(e)));
  }
  function pointerup() {
    dragging = false;
  }

  function point(deg: number, r: number): [number, number] {
    const a = (deg * Math.PI) / 180;
    return [C + r * Math.sin(a), C - r * Math.cos(a)];
  }
  function arc(from: number, to: number, r: number): string {
    const span = to > from ? to - from : 360 - from + to;
    const [x1, y1] = point(from, r);
    const [x2, y2] = point(from + span - 0.001, r);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }
  const bands = $derived(
    (model.bands ?? []).map((b, i) => {
      const mid = bandCenter(model, b.key) ?? b.from;
      const [lx, ly] = point(mid, R - 30);
      return {
        key: b.key,
        d: arc(b.from, b.to, R),
        lx,
        ly,
        alt: i % 2 === 1,
        label: labelFor(b.key),
      };
    }),
  );
  const ticks = Array.from({ length: 24 }, (_, i) => i * 15);
  const handle = $derived(point(value, R));

  let degreeInput = $state('');
  $effect(() => {
    degreeInput = fmt(value);
  });
  function fromField() {
    const n = Number.parseFloat(degreeInput.replace(',', '.'));
    if (Number.isFinite(n)) set(n);
    else degreeInput = fmt(value);
  }
</script>

{#if model.type === 'binary'}
  <span class="flipline">
    <button
      bind:this={control}
      type="button"
      class="flip"
      class:reversed={value === 180}
      aria-pressed={value === 180}
      aria-label={cardName ? t('dial.reversedFor', { card: cardName }) : t('dial.reversed')}
      onclick={() => set(value === 180 ? 0 : 180)}
      onkeydown={(e) => {
        if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          set(value === 180 ? 0 : 180);
        } else if (e.key === 'Enter' && oncommit && !e.repeat) {
          // Enter confirms the card as it is; Space toggles.
          e.preventDefault();
          oncommit();
        }
      }}
    >
      <svg class="mini" viewBox="0 0 20 28" aria-hidden="true">
        <rect x="1" y="1" width="18" height="26" rx="2.5" />
        <path d="M10 6v9M6.5 9.5 10 6l3.5 3.5" />
      </svg>
      <span>{labelFor('reversed')}</span>
    </button>
    <Hint term="app:orientation" />
  </span>
{:else if model.type === 'banded' || model.type === 'continuous'}
  <div class="dial" class:compact>
    <svg
      bind:this={svg}
      viewBox="0 0 240 240"
      class:dragging
      onpointerdown={pointerdown}
      onpointermove={pointermove}
      onpointerup={pointerup}
      onpointercancel={pointerup}
      aria-hidden="true"
    >
      <circle class="face" cx={C} cy={C} r={R + 16} />
      {#each bands as b (b.key)}
        <path class="band" class:alt={b.alt} class:on={b.key === currentKey} d={b.d} />
        {#if !compact}<text class="band-label" class:on={b.key === currentKey} x={b.lx} y={b.ly}>{b.label}</text>{/if}
      {/each}
      {#if model.type === 'continuous'}<circle class="band" cx={C} cy={C} r={R} fill="none" />{/if}
      {#each ticks as tick (tick)}
        {@const [x1, y1] = point(tick, R + 13)}
        {@const [x2, y2] = point(tick, R + (tick % 90 === 0 ? 5 : 9))}
        <line class="tick" x1={x1} y1={y1} x2={x2} y2={y2} />
      {/each}
      <g class="card" transform="rotate({value} {C} {C})">
        <rect x={C - 15} y={C - 26} width="30" height="52" rx="4" />
        <path d="M {C} {C - 18} v 10 M {C - 5} {C - 13} l 5 -5 5 5" />
      </g>
      <line class="needle" x1={C} y1={C} x2={handle[0]} y2={handle[1]} />
      <circle class="handle" cx={handle[0]} cy={handle[1]} r="10" />
    </svg>
    <!-- The slider is a sibling of the drawing so assistive tech gets a clean, labelled control. -->
    <div
      bind:this={control}
      class="slider"
      role="slider"
      tabindex="0"
      aria-label={name}
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={value}
      aria-valuetext={valueText}
      aria-describedby="dial-{uid}-help"
      {onkeydown}
    ></div>
    <div class="readout">
      <p class="current" aria-hidden="true">
        {#if currentKey && model.type === 'banded'}<span class="key">{labelFor(currentKey)}</span>{/if}
        <span class="deg">{fmt(value)}°</span>
      </p>
      <label class="degfield">
        <span class="visually-hidden">{t('dial.field')}</span>
        <input
          class="control"
          type="text"
          inputmode="decimal"
          bind:value={degreeInput}
          onchange={fromField}
          onkeydown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              fromField();
            }
          }}
          aria-label={t('dial.fieldFor', { card: cardName ?? '' })}
        />
        <span aria-hidden="true">°</span>
      </label>
      {#if model.type === 'banded'}
        <Switch label={t('dial.snap')} bind:checked={snap} help="app:orientation" />
      {/if}
    </div>
    <p class="visually-hidden" id="dial-{uid}-help">{t('dial.help')}</p>
  </div>
{/if}

<style>
  .flipline {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
  }
  .flip {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    padding: 0 var(--sp-3);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    color: var(--c-ink);
    cursor: pointer;
    font-size: var(--fs-sm);
  }
  .flip:hover {
    border-color: var(--c-ink-muted);
  }
  .flip[aria-pressed='true'] {
    border-color: var(--c-accent);
    background: var(--c-accent-soft);
  }
  .mini {
    width: 16px;
    height: 22px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: transform var(--dur-3) var(--ease-out);
  }
  .reversed .mini {
    transform: rotate(180deg);
  }

  .dial {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 15rem) auto;
    align-items: center;
    gap: var(--sp-4);
  }
  .compact {
    grid-template-columns: 9rem auto;
  }
  @media (max-width: 30rem) {
    .dial {
      grid-template-columns: 1fr;
      justify-items: center;
    }
  }
  svg {
    width: 100%;
    max-width: 15rem;
    touch-action: none;
    cursor: grab;
    user-select: none;
  }
  svg.dragging {
    cursor: grabbing;
  }
  .face {
    fill: var(--c-felt);
    stroke: var(--c-line);
  }
  .band {
    fill: none;
    stroke: var(--c-paper-sunken);
    stroke-width: 18;
  }
  .band.alt {
    stroke: color-mix(in srgb, var(--c-accent-soft) 70%, var(--c-paper-sunken));
  }
  .band.on {
    stroke: var(--c-accent-soft);
  }
  .band-label {
    fill: var(--c-ink-muted);
    font-size: 11px;
    font-family: var(--font-sans);
    text-anchor: middle;
    dominant-baseline: middle;
  }
  .band-label.on {
    fill: var(--c-ink);
    font-weight: var(--fw-semibold);
  }
  .tick {
    stroke: var(--c-line-strong);
    stroke-width: 1;
  }
  .card rect {
    fill: var(--c-card-stock);
    stroke: var(--c-ink-muted);
    stroke-width: 1.2;
  }
  .card path {
    fill: none;
    stroke: var(--c-ink-muted);
    stroke-width: 1.5;
    stroke-linecap: round;
  }
  .card {
    transition: transform var(--dur-1) linear;
  }
  .dragging .card {
    transition: none;
  }
  .needle {
    stroke: var(--c-accent);
    stroke-width: 1.5;
    opacity: 0.6;
  }
  .handle {
    fill: var(--c-accent);
    stroke: var(--c-paper-raised);
    stroke-width: 3;
  }
  .slider {
    position: absolute;
    inset: 0 auto auto 0;
    width: min(100%, 15rem);
    aspect-ratio: 1;
    border-radius: 50%;
    pointer-events: none;
  }
  .compact .slider {
    width: 9rem;
  }
  .slider:focus-visible {
    outline: 2px solid var(--c-accent);
    outline-offset: 2px;
  }
  @media (max-width: 30rem) {
    .slider {
      inset: 0 auto auto 50%;
      transform: translateX(-50%);
    }
  }
  .readout {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 10rem;
  }
  .current {
    display: flex;
    flex-direction: column;
    font-family: var(--font-serif);
  }
  .key {
    font-size: var(--fs-lg);
  }
  .deg {
    color: var(--c-ink-muted);
    font-variant-numeric: tabular-nums;
  }
  .degfield {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
  }
  .degfield input {
    width: 5.5rem;
    font-variant-numeric: tabular-nums;
  }
</style>

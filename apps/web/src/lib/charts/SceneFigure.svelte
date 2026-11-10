<script lang="ts">
  // The generic interactive chart picture (ADR-0068): a `<figure>` around SceneSvg with a visible caption, a "Skip to
  // table" link, ONE tab stop with a roving tabindex over the caller's marks, pin (Enter, Space or a click; Esc or a click on
  // the background clears), a tooltip on hover and focus, lit and dim marks through `links`, a polite live line,
  // layer toggles (real checkboxes, remembered on this device), 1x / 2x zoom inside a ScrollRegion, and print and
  // forced-colours styles. The caller supplies what only it knows: the scene, the marks with the text of their table
  // row, and `navigate` (where an arrow key leads). Nothing is pinned by default: nothing is chosen for the person
  // (P1, P10). The picture never carries a fact the table twin lacks.
  import {
    type LayerName,
    type Palette,
    type Scene,
    termsByKey,
    walkNodes,
  } from '@seshatlas/core/chartviz';
  import type { Snippet } from 'svelte';
  import Button from '../components/Button.svelte';
  import { chartTerms } from '../help/chart-terms.svelte.js';
  import Hint from '../help/Hint.svelte';
  import { t as ui } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import ChartLegend from './ChartLegend.svelte';
  import {
    atLeast,
    DIRECTION,
    type Direction,
    frameBox,
    litKeys,
    type Mark,
    type MarkSpec,
    readLayerChoice,
    type Shape,
    writeStored,
  } from './figure.js';
  import { chartLang, chartT } from './language.js';
  import { inPrintView } from './print-view.js';
  import SceneSvg from './SceneSvg.svelte';

  type LayerToggle = { name: LayerName; label: string; on?: boolean };
  type Props = {
    scene: Scene;
    /** The colours of the chart style in use (ADR-0075); null: the app's tokens. */
    palette?: Palette | null;
    /** The visible caption (and the name of the scrolling region). */
    caption: string;
    /** The id of the table twin (or its block): the skip link leads there. */
    tableId: string;
    /** The focusable marks in reading order; the first is where Tab enters. A mark's `label` is its table row's text. */
    marks: readonly MarkSpec[];
    /** Where an arrow key (or Home, End) leads from the mark `active`: a mark key, or the same key to stay. */
    navigate: (active: string, direction: Direction) => string;
    /** More keys to light with a mark, beyond its scene `links` (the Western wheel lights the partner of an aspect). */
    also?: (key: string) => readonly string[];
    /** Layers the person can switch off; `on: false` starts them off. Remembered per viewer. */
    layers?: readonly LayerToggle[];
    /** localStorage keys are `seshatlas.charts.<storageKey>.layers`. */
    storageKey: string;
    /** The pinned mark (null: none). Bindable, so the caller can draw things for it (飞化 from the pinned palace). */
    pinned?: string | null;
    /** The narrowest the picture is drawn at 1x, in CSS px; a phone scrolls sideways instead of shrinking it. */
    minWidth?: number;
    /** The widest it is drawn at 1x, in CSS px (default: 1.1 times `minWidth`). */
    maxWidth?: number;
    /** The layer choice, when the caller needs it too (the Western wheel rebuilds its scene when the grid or the ring is switched). Bind it. */
    chosen?: Record<string, boolean> | undefined;
    /** The keyboard help line, when the picture's keys differ from the generic ones. */
    help?: string;
    /** Under the picture: the caller's chips, a legend. It gets `pin`, which pins a mark like a click does (and says so in the live line). */
    below?: Snippet<[(key: string) => void]>;
    /** The caller's own controls (period, layout ...), above the picture. */
    toolbar?: Snippet;
    /** Drawn over the picture inside its box (the learners' 四化 arrows, M8.5 L6a): same corner, same size, `pointer-events: none`, never read by assistive technology. */
    overlay?: Snippet;
    /** A plain line under the figure, e.g. "calculation, not an interpretation". */
    note?: string;
    /** Beginner mode (ADR-0083): the (i) of a focused or pinned mark and the symbol legend. Off for a picture that is not for reading on screen. */
    explain?: boolean;
  };
  let {
    scene,
    palette = null,
    caption,
    tableId,
    marks,
    navigate,
    also,
    layers = [],
    storageKey,
    pinned = $bindable(null),
    minWidth,
    maxWidth,
    chosen = $bindable(),
    help,
    below,
    toolbar,
    overlay,
    note,
    explain = true,
  }: Props = $props();
  const t = chartT();
  const uid = $props.id();

  // ---- Beginner mode: what a guide can say about the symbols of this picture (ADR-0083) ----
  // The print view is paper: nothing is asked for and nothing is drawn there. With the mode off nothing is either (chartTerms).
  const printing = inPrintView();
  const terms = chartTerms(
    () => scene,
    () => explain && !printing,
  );
  const termOf = $derived(termsByKey(scene));

  // ---- marks, with hit boxes of at least 24 x 24 CSS px (WCAG 2.5.8) ----
  let stage: HTMLDivElement | undefined = $state();
  let stageWidth = $state(0);
  $effect(() => {
    const node = stage;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => (stageWidth = node.clientWidth));
    ro.observe(node);
    stageWidth = node.clientWidth;
    return () => ro.disconnect();
  });
  const unitsPerPx = $derived(stageWidth > 0 ? scene.width / stageWidth : 0);
  const list = $derived(
    marks.flatMap((m): Mark[] => {
      const box = m.box ?? frameBox(scene, m.key);
      if (!box) return [];
      // A shape draws its own hit area; a line gets a 12 CSS px stroke. The box (grown to 24 CSS px) places the tooltip and hits.
      const shape: Shape | undefined =
        m.shape?.kind === 'line'
          ? { ...m.shape, width: m.shape.width ?? 12 * (unitsPerPx || 1) }
          : m.shape;
      return [
        {
          key: m.key,
          label: m.label,
          box: atLeast(box, 24 * unitsPerPx),
          ...(shape ? { shape } : {}),
        },
      ];
    }),
  );

  // ---- state: nothing is pinned until the person pins it ----
  let roving = $state<string | null>(null);
  let hovered = $state<string | null>(null);
  let focused = $state<string | null>(null);
  let dismissed = $state(false);
  let said = $state('');
  /** The mark the keyboard last reached while focus is still in the figure: the (i) must outlive the blur when Tab moves onto it. */
  let reached = $state<string | null>(null);
  // A mark that is gone (its layer was switched off) cannot stay pinned, hovered or focused: an element that leaves the
  // page never blurs, and everything would stay dim for nothing.
  $effect(() => {
    const gone = (k: string | null) => k !== null && !list.some((m) => m.key === k);
    if (gone(pinned)) pinned = null;
    if (gone(focused)) focused = null;
    if (gone(hovered)) hovered = null;
    if (gone(reached)) reached = null;
  });
  const tabStop = $derived(list.some((m) => m.key === roving) ? roving : (list[0]?.key ?? null));
  /** The pinned mark stays lit whatever the pointer or the focus does; with none pinned, hover and focus preview. Esc ends a preview. */
  const active = $derived(pinned ?? (dismissed ? null : (hovered ?? focused)));
  const lit = $derived(active ? [...litKeys(scene, active, also)] : []);
  const labelOf = (key: string) => list.find((m) => m.key === key)?.label ?? key;
  /** The mark the (i) speaks about: the pinned one, else the one the keyboard is on. A mark that left the picture has none. */
  const aboutKey = $derived(pinned ?? reached);
  const aboutTerm = $derived(aboutKey === null ? undefined : termOf.get(aboutKey));
  /** The text for that term: the guide's own, else its group's (ADR-0085); none draws no (i). */
  const about = $derived(aboutTerm === undefined ? undefined : terms.of(aboutTerm));
  /** A group's text explains a kind of mark, so the row names the mark itself: its short accessible name, else its table row. */
  const nameOf = $derived(new Map(walkNodes(scene.layers).map((n) => [n.key, n.label])));
  const aboutName = $derived(aboutKey === null ? '' : (nameOf.get(aboutKey) ?? labelOf(aboutKey)));
  const chartLanguage = chartLang();

  function pin(key: string) {
    pinned = pinned === key ? null : key;
    said = pinned ? t('charts.fig.pinned', { name: labelOf(key) }) : t('charts.fig.cleared');
  }
  function clear() {
    dismissed = true;
    reached = null;
    if (pinned === null) return;
    pinned = null;
    said = t('charts.fig.cleared');
  }
  function focusMark(key: string) {
    for (const el of stage?.querySelectorAll('[data-mark]') ?? [])
      if (el.getAttribute('data-mark') === key) (el as SVGElement).focus();
  }
  function keydown(e: KeyboardEvent, key: string) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pin(key);
    } else if (e.key === 'Escape') {
      clear();
    } else if (Object.hasOwn(DIRECTION, e.key)) {
      e.preventDefault();
      const to = navigate(key, DIRECTION[e.key] as Direction);
      if (to !== key && list.some((m) => m.key === to)) {
        roving = to;
        focusMark(to);
      }
    }
  }

  // ---- the tooltip: percentages of the picture, so it needs no measuring ----
  const tip = $derived(dismissed ? undefined : list.find((m) => m.key === (hovered ?? focused)));
  const tipAt = $derived.by(() => {
    if (!tip) return null;
    const { x, y, w, h } = tip.box;
    const cx = (x + w / 2) / scene.width;
    const above = (y + h / 2) / scene.height > 0.6;
    const side = cx < 0.33 ? 'start' : cx > 0.66 ? 'end' : 'mid';
    const px = side === 'start' ? x : side === 'end' ? x + w : x + w / 2;
    return {
      side,
      above,
      x: (px / scene.width) * 100,
      y: ((above ? y : y + h) / scene.height) * 100,
    };
  });
  let tipEl: HTMLDivElement | undefined = $state();
  $effect(() => {
    // CSSOM, not a style attribute: the CSP allows those by hash only.
    if (!tipEl || !tipAt) return;
    tipEl.style.setProperty('--tip-x', `${tipAt.x}%`);
    tipEl.style.setProperty('--tip-y', `${tipAt.y}%`);
  });

  // ---- layer toggles, remembered per viewer ----
  const stored = () => readLayerChoice(storageKey);
  let own = $state<Record<string, boolean>>(stored());
  const choice = $derived(chosen ?? own);
  const isOn = (l: LayerToggle) => choice[l.name] ?? l.on ?? true;
  const hiddenLayers = $derived(layers.filter((l) => !isOn(l)).map((l) => l.name));
  function toggle(l: LayerToggle, on: boolean) {
    const next = { ...choice, [l.name]: on };
    if (chosen !== undefined) chosen = next;
    else own = next;
    writeStored(`seshatlas.charts.${storageKey}.layers`, JSON.stringify(next));
  }

  // ---- zoom: the container scrolls (ScrollRegion); the wheel is never taken over ----
  let zoom = $state<1 | 2>(1);
  $effect(() => {
    stage?.style.setProperty('--fig-min', `${minWidth ?? scene.width}px`);
    stage?.style.setProperty('--fig-max', `${maxWidth ?? (minWidth ?? scene.width) * 1.1}px`);
  });

  function skip(e: MouseEvent) {
    const target = document.getElementById(tableId);
    if (!target) return;
    e.preventDefault();
    if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
    target.focus();
    target.scrollIntoView?.({ block: 'start' });
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (focusout only forgets the mark the (i) spoke about, once focus has left the figure) -->
<figure
  class="fig"
  onfocusout={(e) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) reached = null;
  }}
>
  <figcaption>{caption}</figcaption>
  <a class="skip-link" href="#{tableId}" onclick={skip}>{t('charts.fig.skip')}</a>
  {#if toolbar}<div class="controls">{@render toolbar()}</div>{/if}
  <div class="zoom" role="group" aria-label={t('charts.fig.zoom')}>
    <span class="zoom-label" aria-hidden="true">{t('charts.fig.zoom')}</span>
    {#each [1, 2] as const as z (z)}
      <Button
        size="sm"
        variant={zoom === z ? 'primary' : 'secondary'}
        aria-pressed={zoom === z}
        onclick={() => (zoom = z)}>{z}×</Button
      >
    {/each}
  </div>
  <ScrollRegion label={caption} hint={t('charts.fig.scroll')} tabStop={false}>
    <div class="stage z{zoom}" bind:this={stage}>
      <SceneSvg
        {scene}
        {palette}
        activeKey={active}
        linkedKeys={lit}
        {hiddenLayers}
        marks={list}
        rovingKey={tabStop}
        pinnedKey={pinned}
        onmarkfocus={(key) => {
          focused = key;
          reached = key;
          roving = key;
          dismissed = false;
        }}
        onmarkblur={(key) => {
          if (focused === key) focused = null;
        }}
        onmarkhover={(key) => {
          hovered = key;
          if (key) dismissed = false;
        }}
        onmarkpress={pin}
        onmarkkeydown={keydown}
        onbackground={clear}
      />
      {#if overlay}{@render overlay()}{/if}
      {#if tip && tipAt}
        <div
          class="tip {tipAt.side}"
          class:above={tipAt.above}
          aria-hidden="true"
          bind:this={tipEl}
        >
          {tip.label}
        </div>
      {/if}
    </div>
  </ScrollRegion>
  {#if about}
    {@const viaGroup = about.id !== about.carried}
    <!-- One (i), outside the marks' roving tabindex: the picture is still one tab stop; this is the next one, and only while a mark with a term is pinned or reached. -->
    <div class="about" data-about={aboutKey}>
      {#if viaGroup}
        <span lang={chartLanguage()}>{aboutName}</span>
      {:else}
        <span lang={about.lang}>{about.term}</span>
      {/if}
      {#key `${aboutKey}\n${about.id}`}<Hint
          term={about.id}
          {...viaGroup ? { label: ui('charts.fig.via', { mark: aboutName, group: about.term }) } : {}}
          subject="chart"
        />{/key}
    </div>
  {/if}
  {#if below}{@render below(pin)}{/if}
  <ChartLegend items={terms.explained} />
  <p class="status" aria-live="polite" id="{uid}-status">{said}</p>
  {#if layers.length}
    <fieldset class="layers">
      <legend>{t('charts.fig.layers')}</legend>
      {#each layers as l (l.name)}
        <label>
          <input
            type="checkbox"
            checked={isOn(l)}
            onchange={(e) => toggle(l, e.currentTarget.checked)}
          />
          <span>{l.label}</span>
        </label>
      {/each}
    </fieldset>
  {/if}
  <p class="keys">{help ?? t('charts.fig.keys')}</p>
  {#if note}<p class="note">{note}</p>{/if}
</figure>

<style>
  .fig {
    position: relative;
    margin: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  /* base.css parks a skip link 100px above its positioned parent, which here is the figure, in the middle of the page:
     it must stay out of sight until it takes the focus. */
  .skip-link:not(:focus) {
    width: 1px;
    height: 1px;
    padding: 0;
    overflow: hidden;
    white-space: nowrap;
    clip-path: inset(50%);
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-3) var(--sp-5);
  }
  .zoom {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .zoom-label {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  /* 1x: the width of the page, never narrower than --fig-min (a phone scrolls) and never huge; 2x: twice that, scrolling. */
  .stage {
    position: relative;
    margin-inline: auto;
  }
  .stage.z1 {
    width: max(var(--fig-min), min(100%, var(--fig-max)));
  }
  .stage.z2 {
    width: calc(var(--fig-min) * 2);
    margin-inline: 0;
  }
  .tip {
    position: absolute;
    left: var(--tip-x);
    top: var(--tip-y);
    z-index: 2;
    max-width: min(20rem, 70%);
    padding: var(--sp-1) var(--sp-2);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-sm);
    background: var(--c-paper-raised);
    color: var(--c-ink);
    box-shadow: var(--shadow-1);
    font-size: var(--fs-xs);
    pointer-events: none;
    margin-top: 4px;
    transform: translateX(-50%);
  }
  .tip.start {
    transform: none;
  }
  .tip.end {
    transform: translateX(-100%);
  }
  .tip.above {
    margin-top: -4px;
    transform: translate(-50%, -100%);
  }
  .tip.above.start {
    transform: translateY(-100%);
  }
  .tip.above.end {
    transform: translate(-100%, -100%);
  }
  .about {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
    margin: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .status {
    min-height: 1.4em;
    margin: 0;
    font-size: var(--fs-sm);
  }
  .layers {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-5);
    margin: 0;
    padding: 0;
    border: 0;
    font-size: var(--fs-sm);
  }
  .layers legend {
    padding: 0;
    margin-bottom: var(--sp-1);
    font-weight: var(--fw-medium);
  }
  .layers label {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: 24px;
  }
  @media (pointer: coarse) {
    .layers label {
      min-height: var(--tap);
    }
  }
  figcaption,
  .keys,
  .note {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  @media print {
    /* Paper is white: a dark theme would print pale ink on it. The tokens are light-dark() on the root, so the root flips (a
       descendant's color-scheme does not re-resolve them). */
    :global(:root) {
      color-scheme: light !important;
    }
    .fig {
      background: #fff;
    }
    .controls,
    .zoom,
    .layers,
    .status,
    .keys,
    .tip,
    .about,
    .skip-link {
      display: none;
    }
    .stage,
    .stage.z1,
    .stage.z2 {
      width: 100%;
      min-width: 0;
    }
    .fig :global(.scroll) {
      overflow: visible;
    }
  }
</style>

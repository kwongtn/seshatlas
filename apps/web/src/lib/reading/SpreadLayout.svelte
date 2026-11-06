<script lang="ts" module>
  import type { CardView } from '@seshatlas/core';

  /** A card lying in a position. */
  export interface LaidCard {
    card: CardView | null;
    card_ref: string;
    rotation_deg: number;
    face_down: boolean;
    /** Resolved orientation label ("Reversed"), for the accessible name. */
    orientation_label?: string | null | undefined;
  }
</script>

<script lang="ts">
  // The spread as it lies on the table (SVG from the spread geometry). Interactive: each position is a
  // button; arrow keys move between positions in `order`; the next position to fill is marked, and the
  // live region says which one it is. The layout never fills a position by itself.
  import type { SpreadDetail } from '@seshatlas/core';
  import { t } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { faceText } from './card-text.js';
  import { layoutGeometry, type Slot, wrapName } from './layout.js';
  import { visualRotation } from './orientation.js';
  import { positionName, positionWhere } from './position-label.js';

  interface Props {
    spread: SpreadDetail;
    cards?: Record<string, LaidCard>;
    /** Position key the person fills next (marked, not filled). */
    next?: string | null;
    /** Position being edited (bindable). */
    selected?: string | null;
    interactive?: boolean;
    onselect?: (key: string) => void;
    /** Heading-free accessible name for the whole layout. */
    label?: string;
    showLabels?: boolean;
    /** Grand Tableau: the name of house n ("Birds"), from the Lenormand deck. */
    houseName?: ((n: number) => string | undefined) | undefined;
  }

  let {
    spread,
    cards = {},
    next = null,
    selected = $bindable(null),
    interactive = false,
    onselect,
    label,
    showLabels = true,
    houseName,
  }: Props = $props();

  const geo = $derived(layoutGeometry(spread));
  const failed = $state<Record<string, boolean>>({});
  const nodes: Record<string, SVGGElement> = $state({});

  // Roving tab stop: the selected position, else the next one, else the first.
  const tabStop = $derived(selected ?? next ?? geo.slots[0]?.key ?? null);

  // Wide grids (a Grand Tableau of 8 or 9 columns) keep readable cards and scroll inside the figure.
  const cols = $derived(spread.layout.type === 'grid' ? (spread.layout.cols ?? 0) : 0);
  const scrolls = $derived(cols > 6);
  const nameFor = (slot: Slot) => positionName(slot.position, houseName);

  function nameOf(slot: Slot): string {
    const laid = cards[slot.key];
    const where = positionWhere(slot.position, houseName);
    if (!laid) return `${where}: ${slot.key === next ? t('layout.nextEmpty') : t('layout.empty')}`;
    if (laid.face_down) return `${where}: ${t('layout.faceDown')}`;
    const card = laid.card?.name ?? laid.card_ref;
    return `${where}: ${laid.orientation_label ? `${card}, ${laid.orientation_label}` : card}`;
  }

  function choose(key: string) {
    selected = key;
    onselect?.(key);
  }

  /** The slot one row/column away on a grid; -1 where the grid has none. */
  function neighbour(index: number, dr: number, dc: number): number {
    const p = (geo.slots[index] as Slot).position;
    const { row, col } = p;
    if (row === null || col === null) return -1;
    return geo.slots.findIndex((s) => s.position.row === row + dr && s.position.col === col + dc);
  }

  function onkeydown(e: KeyboardEvent, index: number) {
    const last = geo.slots.length - 1;
    const grid = cols > 0;
    let to = -1;
    if (grid && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      // On a grid the vertical arrows stay in the column; at the edge nothing moves.
      to = neighbour(index, e.key === 'ArrowDown' ? 1 : -1, 0);
      if (to < 0) {
        e.preventDefault();
        return;
      }
    } else if (grid && e.key === 'ArrowRight' && neighbour(index, 0, 1) >= 0) to = neighbour(index, 0, 1);
    else if (grid && e.key === 'ArrowLeft' && neighbour(index, 0, -1) >= 0) to = neighbour(index, 0, -1);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = index === last ? 0 : index + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = index === 0 ? last : index - 1;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = last;
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose((geo.slots[index] as Slot).key);
      return;
    }
    if (to < 0) return;
    e.preventDefault();
    const key = (geo.slots[to] as Slot).key;
    nodes[key]?.focus();
  }

  const status = $derived.by(() => {
    if (!interactive || !next) return '';
    const slot = geo.slots.find((s) => s.key === next);
    return slot ? t('layout.nextIs', { order: slot.order, total: geo.slots.length, label: nameFor(slot) }) : '';
  });
</script>

{#snippet drawing()}
  <svg viewBox="0 0 {geo.width} {geo.height}" class:wide={scrolls} style:min-width={scrolls ? `${cols * 5.5}rem` : undefined} role={interactive ? 'group' : 'img'} aria-label={label ?? spread.name}>
    <rect class="felt" x="0" y="0" width={geo.width} height={geo.height} rx="18" />
    {#each geo.slots as slot, i (slot.key)}
      {@const laid = cards[slot.key]}
      {@const turn = laid && !laid.face_down ? visualRotation(laid.card?.orientation_model, laid.rotation_deg) : 0}
      {@const src = laid && !laid.face_down && !failed[slot.key] ? (laid.card?.thumb_url ?? laid.card?.image_url ?? null) : null}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (role is button whenever tabindex is set) -->
      <g
        bind:this={nodes[slot.key]}
        class="slot"
        class:filled={!!laid}
        class:next={slot.key === next}
        class:selected={slot.key === selected}
        class:interactive
        transform="translate({slot.cx} {slot.cy}) rotate({slot.rotation})"
        role={interactive ? 'button' : undefined}
        tabindex={interactive ? (slot.key === tabStop ? 0 : -1) : undefined}
        aria-label={interactive ? nameOf(slot) : undefined}
        aria-pressed={interactive ? slot.key === selected : undefined}
        onclick={interactive ? () => choose(slot.key) : undefined}
        onkeydown={interactive ? (e) => onkeydown(e, i) : undefined}
      >
        <rect class="outline" x={-slot.w / 2} y={-slot.h / 2} width={slot.w} height={slot.h} rx={slot.w * 0.07} />
        {#if !laid}
          <text class="order" x="0" y="0" font-size={slot.w * 0.32}>{slot.order}</text>
        {/if}
        <!-- A space between the texts, so the visible words ("1 Past") are part of the accessible name (axe label-content-name-mismatch). -->
        {' '}
        <!-- Cells the spread did not name (grid cells, line cards) carry their number, not a label. -->
        {#if showLabels && !slot.position.generated}
          <text class="plabel" x="0" y={slot.h / 2 + slot.w * 0.2} font-size={Math.max(12, slot.w * 0.13)}>
            {nameFor(slot).length > 18 ? `${nameFor(slot).slice(0, 17)}…` : nameFor(slot)}
          </text>
        {/if}
      </g>
      {#if laid}
        <!-- The card as drawn is decoration, outside the button: its accessible name (position, card, orientation) names it; the
             painted marks (corner, inset, glyph) are not part of the control, so they cannot disagree with it (WCAG 2.5.3). -->
        <g class="drawn" aria-hidden="true" transform="translate({slot.cx} {slot.cy}) rotate({slot.rotation})">
        <g transform="rotate({turn})">
          {#if laid.face_down}
            <rect class="back" x={-slot.w / 2 + 3} y={-slot.h / 2 + 3} width={slot.w - 6} height={slot.h - 6} rx={slot.w * 0.06} />
          {:else if src}
            <image
              href={src}
              x={-slot.w / 2}
              y={-slot.h / 2}
              width={slot.w}
              height={slot.h}
              preserveAspectRatio="xMidYMid slice"
              onerror={() => (failed[slot.key] = true)}
            />
          {:else}
            {@const face = faceText(laid.card, laid.card_ref)}
            {@const rich = face.kind !== 'tarot' && !!(face.corner || face.glyph || face.foot)}
            {@const lines = wrapName(face.name, Math.max(6, Math.round(slot.w / (rich ? 9 : 11))), rich ? 2 : 3)}
            {@const mid = rich && face.glyph ? slot.h * 0.2 : rich && face.corner ? slot.h * 0.1 : 0}
            <rect class="stock" x={-slot.w / 2} y={-slot.h / 2} width={slot.w} height={slot.h} rx={slot.w * 0.07} />
            {#if rich}
              {#if face.corner}<text class="corner" x="0" y={-slot.h / 2 + slot.w * 0.24} font-size={slot.w * 0.26}>{face.corner}</text>{/if}
              {#if face.glyph}<text class="glyph {face.kind}" x="0" y={-slot.h * 0.05} font-size={slot.w * 0.4}>{face.glyph}</text>{/if}
              {#if face.foot}<text class="foot" x="0" y={slot.h / 2 - slot.w * 0.14} font-size={slot.w * 0.14}>{face.foot}</text>{/if}
            {/if}
            {#each lines as line, li (li)}
              <text class="name" x="0" y={mid + (li - (lines.length - 1) / 2) * slot.w * 0.17} font-size={slot.w * (rich ? 0.12 : 0.13)}>{line}</text>
            {/each}
          {/if}
        </g>
        {#if slot.position.house != null}
          <text class="house" x={-slot.w / 2 + slot.w * 0.08} y={slot.h / 2 - slot.w * 0.08} font-size={slot.w * 0.15}>{slot.position.house}</text>
        {/if}
        </g>
      {/if}
    {/each}
  </svg>
{/snippet}

<figure class="layout" class:few={geo.slots.length <= 3}>
  {#if scrolls}
    <ScrollRegion label={t('layout.scrollRegion', { spread: label ?? spread.name })} hint={t('layout.scrollHint', { cols })}>
      {@render drawing()}
    </ScrollRegion>
  {:else}
    {@render drawing()}
  {/if}
  {#if interactive}<p class="visually-hidden" aria-live="polite">{status}</p>{/if}
</figure>

<style>
  .layout {
    margin: 0;
  }
  svg {
    width: 100%;
    height: auto;
    max-height: 70vh;
    overflow: visible;
  }
  /* One to three cards would otherwise fill the screen. */
  .few svg {
    max-height: 17rem;
  }
  /* A wide grid scrolls sideways inside its region instead of shrinking the cards. */
  svg.wide {
    max-height: none;
  }
  .felt {
    fill: var(--c-felt);
  }
  .slot {
    outline: none;
  }
  .outline {
    pointer-events: all; /* a filled cell stays clickable although its outline has no fill */
    fill: color-mix(in srgb, var(--c-paper) 55%, transparent);
    stroke: var(--c-line-strong);
    stroke-width: 2;
    stroke-dasharray: 8 6;
  }
  .drawn {
    pointer-events: none;
  }
  .filled .outline {
    stroke: none;
    fill: none;
  }
  .stock {
    fill: var(--c-card-stock);
    stroke: color-mix(in srgb, var(--c-ink) 30%, transparent);
    stroke-width: 2;
  }
  .back {
    fill: var(--c-accent-soft);
    stroke: var(--c-accent);
    stroke-width: 2;
  }
  .next .outline {
    stroke: var(--c-accent);
    stroke-dasharray: none;
    stroke-width: 3;
    fill: var(--c-accent-soft);
  }
  .selected .outline,
  .selected.filled .outline {
    stroke: var(--c-accent);
    stroke-dasharray: none;
    stroke-width: 5;
    fill: none;
  }
  .interactive {
    cursor: pointer;
  }
  .interactive:focus-visible .outline {
    stroke: var(--c-accent);
    stroke-width: 6;
    stroke-dasharray: none;
  }
  .interactive.filled:focus-visible .outline {
    fill: none;
  }
  .order {
    fill: var(--c-ink-muted);
    font-family: var(--font-serif);
    text-anchor: middle;
    dominant-baseline: central;
  }
  .next .order {
    fill: var(--c-accent);
  }
  .name {
    fill: var(--c-ink);
    font-family: var(--font-serif);
    text-anchor: middle;
    dominant-baseline: central;
  }
  .corner,
  .glyph {
    fill: var(--c-ink);
    font-family: var(--font-serif);
    font-weight: var(--fw-medium);
    text-anchor: middle;
    dominant-baseline: central;
  }
  .glyph.rune {
    font-family: 'Noto Sans Runic', 'Segoe UI Historic', 'Junicode', 'Symbola', var(--font-serif);
  }
  .foot {
    fill: var(--c-ink-muted);
    font-family: var(--font-serif);
    text-anchor: middle;
    dominant-baseline: central;
  }
  .house {
    fill: var(--c-ink-muted);
    font-family: var(--font-sans);
    font-variant-numeric: tabular-nums;
    text-anchor: start;
    dominant-baseline: auto;
  }
  .plabel {
    fill: var(--c-ink-muted);
    font-family: var(--font-sans);
    text-anchor: middle;
    dominant-baseline: hanging;
  }
  image {
    clip-path: inset(0 round 6%);
  }
  /* Position names are unreadable at phone width; the list beside the layout carries them. */
  @media (max-width: 40rem) {
    .plabel {
      display: none;
    }
  }
</style>

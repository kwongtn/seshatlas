<script lang="ts">
  // The 四化 arrows of a layer (plan 5.2, 7), drawn over the palace picture and hidden from assistive technology: the layer table lists the
  // same four arrows as text. They appear one after the other in the order 禄 权 科 忌 (the line grows from the layer's 命宫 palace, 250 ms
  // each, by the kit's frame loop); under reduced motion (the system setting or the lab's switch) all four are whole at once, still
  // numbered 1 to 4 and labelled. Colour is never the only cue: the number, the label, the dash and the weight say which is which.
  import { TONE_VAR } from '@seshatlas/core/chartviz';
  import { createFrameLoop, type FrameHost } from '../frame-loop.js';
  import type { Visibility } from '../visibility.js';
  import { ARROW_TOTAL_MS, type ArrowShape, arrowProgress, BADGE_R } from './arrows.js';

  interface Props {
    shapes: readonly ArrowShape[];
    width: number;
    height: number;
    /** The short label of a kind next to the end of its arrow (禄, 权, 科, 忌 or A, B, C, D). */
    label: (kind: ArrowShape['kind']) => string;
    reduced: boolean;
    /** Changes when the layer changes: the draw-on starts again. */
    restart: string;
    frameHost?: FrameHost;
    visibility?: Visibility;
  }
  let { shapes, width, height, label, reduced, restart, frameHost, visibility }: Props = $props();

  let progress = $state<number[]>([1, 1, 1, 1]);
  let elapsed = 0;
  // svelte-ignore state_referenced_locally (the hosts are fixed for the life of the overlay; tests pass their own)
  const loop = createFrameLoop(
    (dt) => {
      elapsed += dt;
      progress = arrowProgress(elapsed, false);
      return elapsed < ARROW_TOTAL_MS;
    },
    frameHost,
    visibility,
  );
  $effect(() => {
    void restart;
    const still = reduced;
    elapsed = 0;
    if (still || shapes.length === 0) {
      loop.stop();
      progress = arrowProgress(0, true);
      return;
    }
    progress = arrowProgress(0, false);
    loop.wake();
  });
  $effect(() => () => loop.destroy());

  const stroke = (k: ArrowShape['kind']) => `var(${TONE_VAR[`mutagen.${k}`]})`;
  const at = (s: ArrowShape) => progress[s.n - 1] ?? 1;
</script>

<svg
  class="arrows"
  viewBox="0 0 {width} {height}"
  aria-hidden="true"
  focusable="false"
  data-arrows={shapes.length}
>
  {#each shapes as s (s.n)}
    {@const p = at(s)}
    <g class="arrow k-{s.kind}" data-arrow={s.n} data-kind={s.kind} data-progress={p.toFixed(2)}>
      {#if s.ring}
        {#if p > 0}
          <circle
            class="stroke"
            cx={s.ring.cx}
            cy={s.ring.cy}
            r={s.ring.r}
            fill="none"
            stroke={stroke(s.kind)}
            stroke-width={s.width}
            stroke-dasharray={s.dash?.join(' ')}
          />
        {/if}
      {:else if s.line}
        <line
          class="stroke"
          x1={s.line.x1}
          y1={s.line.y1}
          x2={s.line.x1 + (s.line.x2 - s.line.x1) * p}
          y2={s.line.y1 + (s.line.y2 - s.line.y1) * p}
          stroke={stroke(s.kind)}
          stroke-width={s.width}
          stroke-dasharray={s.dash?.join(' ')}
          stroke-linecap="butt"
        />
        {#if p >= 1 && s.head}
          <polygon class="head" points={s.head} fill={stroke(s.kind)} stroke={stroke(s.kind)} stroke-width="1" />
        {/if}
      {/if}
      {#if p > 0}
        <circle class="badge" cx={s.badge.x} cy={s.badge.y} r={BADGE_R} stroke={stroke(s.kind)} />
        <text class="num" x={s.badge.x} y={s.badge.y + 4.2} text-anchor="middle">{s.n}</text>
      {/if}
      {#if p >= 1}
        <text class="label" x={s.label.x} y={s.label.y} text-anchor={s.label.anchor}>{s.n} {label(s.kind)}</text>
      {/if}
    </g>
  {/each}
</svg>

<style>
  .arrows {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    overflow: visible;
  }
  .badge {
    fill: var(--c-paper);
    stroke-width: 1.5;
  }
  .num,
  .label {
    fill: var(--c-ink);
    font-family: var(--font-sans);
    font-weight: 700;
  }
  .num {
    font-size: 12px;
  }
  .label {
    font-size: 13px;
    paint-order: stroke;
    stroke: var(--c-paper);
    stroke-width: 3px;
    stroke-linejoin: round;
  }
  @media (forced-colors: active) {
    .stroke,
    .head,
    .badge {
      stroke: CanvasText;
    }
    .head {
      fill: CanvasText;
    }
    .badge {
      fill: Canvas;
    }
    .num,
    .label {
      fill: CanvasText;
    }
    .label {
      stroke: Canvas;
    }
  }
</style>

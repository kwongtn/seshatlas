<script lang="ts">
  // A hexagram (or a part of one) drawn as SVG, top line at the top, line 1 at the bottom.
  // 1 / 7 solid, 0 / 8 broken. A changing line (9 old yang, 6 old yin) carries a mark besides the
  // accent colour, which the person chooses (Settings, ADR-0161): by default a ring on the bar (9) or a cross in the gap (6),
  // or a dot, or a cross, at the centre of either. A line not set yet is a faint dashed outline. Nothing here chooses a
  // value; it only draws what it is given.
  import type { IChingSettings } from '@seshatlas/core';
  import { t } from '../i18n/index.svelte.js';
  import { type FigureLine, lineKind } from './iching.js';
  import { ichingPrefs } from './iching-prefs.js';

  interface Props {
    /** Bottom line first. */
    lines: readonly FigureLine[];
    size?: 'sm' | 'md' | 'lg';
    /** Accessible name override. */
    label?: string | undefined;
    /** The text beside it already says everything: hide it from assistive technology. */
    decorative?: boolean;
    /** How a changing line is marked; the person's setting unless a screen shows the choices. */
    mark?: IChingSettings['changing_mark'] | undefined;
  }

  let { lines, size = 'md', label, decorative = false, mark: markProp }: Props = $props();
  const mark = $derived(markProp ?? ichingPrefs().changing_mark);

  const W = 120;
  const BAR = 10;
  const GAP = 8;
  const PAD = 6;
  const MID = W / 2;
  const n = $derived(lines.length);
  const height = $derived(n * BAR + Math.max(0, n - 1) * GAP + PAD * 2);
  // Top line first, because that is how it is drawn and how it is read aloud.
  const rows = $derived(
    lines.map((v, i) => ({ kind: lineKind(v), y: PAD + (n - 1 - i) * (BAR + GAP) })).reverse(),
  );
  const name = $derived(
    label ??
      t('hexagram.figure', {
        lines: rows
          .map((r) => t('hexagram.figureLine', { kind: r.kind }))
          .join(t('hexagram.figureSep')),
      }),
  );
</script>

<svg
  class="fig {size}"
  viewBox="0 0 {W} {height}"
  role={decorative ? undefined : 'img'}
  aria-label={decorative ? undefined : name}
  aria-hidden={decorative ? 'true' : undefined}
  focusable="false"
>
  {#each rows as r (r.y)}
    {#if r.kind === 'unset'}
      <rect class="unset" x="0.75" y={r.y + 0.75} width={W - 1.5} height={BAR - 1.5} rx="1.5" />
    {:else}
      {@const yang = r.kind === 'yang' || r.kind === 'yangChanging'}
      {@const changing = r.kind === 'yangChanging' || r.kind === 'yinChanging'}
      <g class={changing ? 'chg' : 'bar'}>
        {#if yang}
          <rect x="0" y={r.y} width={W} height={BAR} rx="1.5" />
        {:else}
          <rect x="0" y={r.y} width="50" height={BAR} rx="1.5" />
          <rect x="70" y={r.y} width="50" height={BAR} rx="1.5" />
        {/if}
      </g>
      {#if changing}
        {#if mark === 'dot'}
          <circle class="dot" class:on={yang} cx={MID} cy={r.y + BAR / 2} r="3.5" />
        {:else if mark === 'cross' || !yang}
          <path
            class="cross"
            class:on={yang}
            d="M{MID - 6},{r.y + 0.5} L{MID + 6},{r.y + BAR - 0.5} M{MID + 6},{r.y + 0.5} L{MID - 6},{r.y + BAR - 0.5}"
          />
        {:else}
          <circle class="ring" cx={MID} cy={r.y + BAR / 2} r="6.5" />
        {/if}
      {/if}
    {/if}
  {/each}
</svg>

<style>
  .fig {
    display: block;
    flex: none;
    height: auto;
    max-width: 100%;
  }
  .sm {
    width: 2.25rem;
  }
  .md {
    width: 4.5rem;
  }
  .lg {
    width: 7.5rem;
  }
  .bar {
    fill: var(--c-ink);
  }
  .chg {
    fill: var(--c-accent);
  }
  .unset {
    fill: none;
    stroke: var(--c-line-strong);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
    opacity: 0.8;
  }
  .ring {
    fill: var(--c-paper-raised);
    stroke: var(--c-accent);
    stroke-width: 2.5;
  }
  .cross {
    fill: none;
    stroke: var(--c-accent);
    stroke-width: 2.5;
    stroke-linecap: round;
  }
  .dot {
    fill: var(--c-accent);
  }
  /* On a solid bar, which is the accent colour, a mark takes the paper colour to show. */
  .dot.on {
    fill: var(--c-paper-raised);
  }
  .cross.on {
    stroke: var(--c-paper-raised);
  }
</style>

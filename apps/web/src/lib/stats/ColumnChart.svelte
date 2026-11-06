<script lang="ts">
  // Columns over time, one hue, from one baseline, with a clean top value as the only axis tick. At
  // most six period labels under the plot; each column names its period and count on hover, and the
  // table twin has them all. A long series scrolls inside its own focusable region.

  import { t } from '../i18n/index.svelte.js';
  import { count, niceMax } from './format.js';

  interface Column {
    key: string;
    /** Full name ("Oct 2026"), for the hover title and the summary. */
    label: string;
    /** Short axis label ("Oct 26"). */
    tick: string;
    value: number;
  }
  interface Props {
    title: string;
    columns: readonly Column[];
  }
  let { title, columns }: Props = $props();

  const n = $derived(columns.length);
  const top = $derived(niceMax(Math.max(0, ...columns.map((c) => c.value))));
  const peak = $derived(
    columns.reduce<Column | undefined>((a, c) => (!a || c.value > a.value ? c : a), undefined),
  );
  const step = $derived(Math.max(1, Math.ceil(n / 6)));
  const ticks = $derived(columns.map((_, i) => i).filter((i) => i % step === 0));
  const wide = $derived(n > 90);
  const summary = $derived(
    t('stats.chart.columns', {
      title,
      count: n,
      peak: peak?.label ?? '',
      value: count(peak?.value ?? 0),
    }),
  );
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrolling region must be reachable by keyboard, WCAG 2.1.1) -->
<div
  class="chart"
  class:wide
  role={wide ? 'region' : undefined}
  aria-label={wide ? title : undefined}
  tabindex={wide ? 0 : undefined}
>
  <div class="frame" style:--n={n}>
    <div class="y meta" aria-hidden="true"><span>{count(top)}</span><span>0</span></div>
    <div class="plot" role="img" aria-label={summary}>
      <div class="cols" class:dense={n > 40}>
        {#each columns as c (c.key)}
          <span class="col" title="{c.label}: {count(c.value)}">
            <span class="bar" style:block-size="{(c.value / top) * 100}%"></span>
          </span>
        {/each}
      </div>
      <div class="ticks" aria-hidden="true">
        {#each ticks as i (i)}
          <span style:inset-inline-start="{((i + 0.5) / n) * 100}%">{columns[i]?.tick}</span>
        {/each}
      </div>
    </div>
  </div>
</div>

<style>
  .chart {
    min-inline-size: 0;
  }
  .wide {
    overflow-x: auto;
    padding-block-end: var(--sp-1);
  }
  .frame {
    display: flex;
    gap: var(--sp-2);
  }
  .wide .frame {
    min-inline-size: calc(var(--n) * 4px + 3rem);
  }
  .y {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    block-size: 10rem;
    font-size: var(--fs-xs);
    font-variant-numeric: tabular-nums;
    text-align: end;
    line-height: 1;
  }
  .plot {
    flex: 1;
    min-inline-size: 0;
    padding-inline: var(--sp-3);
  }
  .cols {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    block-size: 10rem;
    border-block-start: 1px solid var(--c-line);
    border-block-end: 1px solid var(--c-line-strong);
  }
  .cols.dense {
    gap: 1px;
  }
  .col {
    display: flex;
    flex: 1 1 0;
    justify-content: center;
    align-items: flex-end;
    block-size: 100%;
    min-inline-size: 0;
  }
  .bar {
    display: block;
    inline-size: min(24px, 80%);
    background: var(--c-accent);
    border-start-start-radius: 4px;
    border-start-end-radius: 4px;
  }
  .dense .bar {
    inline-size: 100%;
    border-radius: 1px 1px 0 0;
  }
  .col:hover .bar {
    background: var(--c-accent-strong);
  }
  .ticks {
    position: relative;
    block-size: 1.6em;
    margin-block-start: var(--sp-1);
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
  .ticks span {
    position: absolute;
    transform: translateX(-50%);
    white-space: nowrap;
  }
</style>

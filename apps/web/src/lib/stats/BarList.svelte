<script lang="ts">
  // Ranked horizontal bars, one hue (the accent), the value at each tip. An optional expected count is
  // drawn as an ink reference line on every row and named in a key below, so the line is never
  // colour alone. The chart is one image for assistive tech; its table twin carries every figure.
  import { t } from '../i18n/index.svelte.js';

  interface Row {
    key: string;
    label: string;
    value: number;
    /** The figure printed at the tip ("62% · 31"). */
    text: string;
  }
  interface Props {
    title: string;
    rows: readonly Row[];
    expected?: number | undefined;
    expectedLabel?: string | undefined;
    /** Show the first rows, with a "Show all" toggle for the rest. */
    limit?: number;
  }
  let { title, rows, expected, expectedLabel, limit = Infinity }: Props = $props();

  let all = $state(false);
  const shown = $derived(all ? rows : rows.slice(0, limit));
  const max = $derived(Math.max(1, expected ?? 0, ...rows.map((r) => r.value)));
  const pct = (v: number) => `${(v / max) * 100}%`;
  const summary = $derived(
    t('stats.chart.bars', {
      title,
      list: rows
        .slice(0, 3)
        .map((r) => `${r.label} ${r.text}`)
        .join('; '),
    }),
  );
</script>

<div class="barlist">
  <div class="bars" role="img" aria-label={summary}>
    {#each shown as r (r.key)}
      <span class="label">{r.label}</span>
      <span class="track">
        <span class="bar" style:inline-size={pct(r.value)}></span>
        {#if expected !== undefined}<span class="exp" style:inset-inline-start={pct(expected)}></span>{/if}
      </span>
      <span class="value">{r.text}</span>
    {/each}
  </div>
  {#if expected !== undefined && expectedLabel}
    <p class="meta key"><span class="exp-key" aria-hidden="true"></span>{expectedLabel}</p>
  {/if}
  {#if rows.length > limit}
    <button type="button" class="more" aria-expanded={all} onclick={() => (all = !all)}>
      {all ? t('stats.showFewer') : t('stats.showAll', { count: rows.length })}
    </button>
  {/if}
</div>

<style>
  .barlist {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-inline-size: 0;
  }
  .bars {
    display: grid;
    grid-template-columns: fit-content(45%) minmax(3rem, 1fr) auto;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
  }
  .label {
    font-size: var(--fs-sm);
    line-height: var(--lh-snug);
    overflow-wrap: anywhere;
  }
  .track {
    position: relative;
    block-size: 12px;
    border-inline-start: 1px solid var(--c-line-strong);
  }
  .bar {
    display: block;
    block-size: 100%;
    min-inline-size: 0;
    background: var(--c-accent);
    border-start-end-radius: 4px;
    border-end-end-radius: 4px;
  }
  .exp {
    position: absolute;
    inset-block: -5px;
    inline-size: 2px;
    margin-inline-start: -1px;
    background: var(--c-ink-muted);
    box-shadow: 0 0 0 1px var(--c-paper-raised);
  }
  .value {
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
    text-align: end;
    white-space: nowrap;
  }
  .key {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .exp-key {
    flex: none;
    inline-size: 2px;
    block-size: 1.1em;
    background: var(--c-ink-muted);
  }
  .more {
    align-self: flex-start;
    min-block-size: var(--tap);
    padding: 0 var(--sp-2);
    border: 0;
    background: none;
    color: var(--c-accent);
    font-size: var(--fs-sm);
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 0.18em;
  }
</style>

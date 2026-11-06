<script lang="ts">
  // Counts per period as a real table (it is its own text alternative): every cell prints its number,
  // and a light accent tint, darker for more, only supports it. Wide tables scroll in their region.
  import type { StatsResult } from '@seshatlas/core';
  import { t } from '../i18n/index.svelte.js';
  import { count, heatLevel } from './format.js';

  type TrendRow = StatsResult['categories']['categories'][number];
  interface Props {
    caption: string;
    rowHead: string;
    rows: readonly TrendRow[];
    periods: readonly string[];
    rowLabel: (key: string | null) => string;
    periodLabel: (key: string) => string;
    limit?: number;
  }
  let { caption, rowHead, rows, periods, rowLabel, periodLabel, limit = 12 }: Props = $props();

  let all = $state(false);
  const shown = $derived(all ? rows : rows.slice(0, limit));
  const max = $derived(Math.max(0, ...rows.flatMap((r) => r.by_period.map((p) => p.count))));
</script>

<div class="trend">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrolling region must be reachable by keyboard, WCAG 2.1.1) -->
  <div class="scroll" role="region" aria-label={caption} tabindex="0">
    <table>
      <caption class="visually-hidden">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{rowHead}</th>
          <th scope="col">{t('stats.col.total')}</th>
          {#each periods as p (p)}<th scope="col">{periodLabel(p)}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each shown as row (row.key)}
          {@const counts = new Map(row.by_period.map((p) => [p.key, p.count]))}
          <tr>
            <th scope="row">{rowLabel(row.key)}</th>
            <td class="total">{count(row.total)}</td>
            {#each periods as p (p)}
              {@const v = counts.get(p) ?? 0}
              <td class="h{heatLevel(v, max)}">{count(v)}</td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if rows.length > limit}
    <button type="button" class="more" aria-expanded={all} onclick={() => (all = !all)}>
      {all ? t('stats.showFewer') : t('stats.showAll', { count: rows.length })}
    </button>
  {/if}
</div>

<style>
  .trend {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-inline-size: 0;
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    border-collapse: separate;
    border-spacing: 2px;
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: var(--sp-1) var(--sp-2);
    text-align: end;
    white-space: nowrap;
  }
  th[scope='row'],
  thead th:first-child {
    position: sticky;
    inset-inline-start: 0;
    z-index: 1;
    background: var(--c-paper-raised);
    text-align: start;
    font-weight: var(--fw-regular);
    white-space: normal;
    min-inline-size: 7rem;
  }
  thead th {
    color: var(--c-ink-muted);
    font-weight: var(--fw-medium);
  }
  td {
    min-inline-size: 2.5rem;
    border-radius: 3px;
  }
  .total {
    font-weight: var(--fw-semibold);
  }
  /* Tints stay light enough that ink text keeps 4.5:1 in both themes. */
  .h0 {
    color: var(--c-ink-muted);
  }
  .h1 {
    background: color-mix(in srgb, var(--c-accent) 10%, var(--c-paper-raised));
  }
  .h2 {
    background: color-mix(in srgb, var(--c-accent) 18%, var(--c-paper-raised));
  }
  .h3 {
    background: color-mix(in srgb, var(--c-accent) 27%, var(--c-paper-raised));
  }
  .h4 {
    background: color-mix(in srgb, var(--c-accent) 36%, var(--c-paper-raised));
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

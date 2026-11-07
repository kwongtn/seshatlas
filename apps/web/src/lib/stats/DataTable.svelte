<script lang="ts">
  // The table every chart has as its text twin. Inside "Show as table" by default; a wide table
  // scrolls in its own focusable, labelled region so the page never scrolls sideways.
  import Hint from '../help/Hint.svelte';
  import { t } from '../i18n/index.svelte.js';

  interface Props {
    caption: string;
    /** A column header; `help` is a Beginner mode term for an (i) after it (ADR-0080). */
    head: readonly (string | { label: string; help: string })[];
    /** The first cell of a row is its header; the others are right-aligned figures. */
    rows: readonly (readonly (string | number)[])[];
    /** false: show the table itself (it is the content, not an alternative). */
    collapsible?: boolean;
  }
  let { caption, head, rows, collapsible = true }: Props = $props();
</script>

{#snippet table()}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrolling region must be reachable by keyboard, WCAG 2.1.1) -->
  <div class="scroll" role="region" aria-label={caption} tabindex="0">
    <table>
      <caption class="visually-hidden">{caption}</caption>
      <thead>
        <tr>
          {#each head as h, i (i)}<th scope="col">{typeof h === 'string' ? h : h.label}{#if typeof h !== 'string'} <Hint term={h.help} />{/if}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as row, r (r)}
          <tr>
            {#each row as cell, c (c)}
              {#if c === 0}<th scope="row">{cell}</th>{:else}<td>{cell}</td>{/if}
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/snippet}

{#if collapsible}
  <details class="alt">
    <summary>{t('stats.table.show')}</summary>
    {@render table()}
  </details>
{:else}
  {@render table()}
{/if}

<style>
  .alt summary {
    display: inline-flex;
    align-items: center;
    min-block-size: var(--tap);
    color: var(--c-accent);
    font-size: var(--fs-sm);
    cursor: pointer;
  }
  .scroll {
    overflow-x: auto;
    max-inline-size: 100%;
  }
  table {
    border-collapse: collapse;
    inline-size: 100%;
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: var(--sp-2) var(--sp-3);
    border-block-end: 1px solid var(--c-line);
    text-align: end;
    white-space: nowrap;
  }
  th:first-child {
    text-align: start;
    white-space: normal;
    min-inline-size: 8rem;
  }
  thead th {
    color: var(--c-ink-muted);
    font-weight: var(--fw-medium);
  }
  tbody th {
    font-weight: var(--fw-regular);
  }
</style>

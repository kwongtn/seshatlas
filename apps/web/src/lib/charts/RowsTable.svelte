<script lang="ts">
  // A table twin of a picture of the cycles family (MM.D, wave 2): a caption, a header row and rows of plain words and numbers, one number
  // or one name in each cell. The first cell of a row is its row header, with no minimum width, so a phone shows the whole table without a
  // sideways page scroll; a wider table scrolls inside its own region. Nothing here says what a number means (P2).
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { chartT } from './language.js';

  let {
    caption,
    head,
    rows,
    id,
  }: {
    caption: string;
    head: readonly string[];
    rows: readonly (readonly string[])[];
    /** The table's own name for a test or a link (`data-table`). */
    id: string;
  } = $props();
  const t = chartT();
</script>

<section data-table-twin={id}>
  <h4>{caption}</h4>
  <ScrollRegion label={caption} hint={t('charts.scroll')}>
    <table class="calc" data-table={id}>
      <caption class="visually-hidden">{caption}</caption>
      <thead>
        <tr>
          {#each head as h, i (i)}<th scope="col">{h}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as [first, ...rest], r (r)}
          <tr>
            <th scope="row">{first}</th>
            {#each rest as cell, i (i)}<td>{cell}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </ScrollRegion>
</section>

<style>
  h4 {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-base);
  }
  table.calc th,
  table.calc td {
    white-space: normal;
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }
</style>

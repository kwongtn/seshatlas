<script lang="ts">
  // The twelve house cusps of the natal chart: house number, the sign the cusp falls in and the degrees in it.
  import type { HouseCusp } from '@seshatlas/core';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { chartT } from './language.js';

  let { cusps, caption }: { cusps: readonly HouseCusp[]; caption: string } = $props();
  const t = chartT();
</script>

<ScrollRegion label={caption} hint={t('charts.scroll')}>
  <table class="calc">
    <caption>{caption}</caption>
    <thead>
      <tr>
        <th scope="col">{t('charts.we.house')}</th>
        <th scope="col">{t('charts.we.cuspSign')}</th>
        <th scope="col">{t('charts.we.cuspDegree')}</th>
      </tr>
    </thead>
    <tbody>
      {#each cusps as c (c.house)}
        <tr>
          <th scope="row">{c.house}</th>
          <td>{t(`sky.sign.${c.sign}`)}</td>
          <td>{t('charts.we.deg', { degree: c.degree.toFixed(2) })}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</ScrollRegion>

<style>
  th[scope='col'] {
    white-space: normal;
  }
</style>

<script lang="ts">
  // Positions of the western chart (natal, angles, transit or the sky of a reading): a table inside its own
  // scroll region. Signs and degrees as calculated; a house column appears when the natal houses were
  // calculated. Nothing is read into them.
  import type { BodyPosition } from '@seshatlas/core';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { bodyName, type WesternLabels } from './labels.js';
  import { chartLang, chartT } from './language.js';

  let {
    positions,
    caption,
    labels,
  }: { positions: readonly BodyPosition[]; caption: string; labels?: WesternLabels } = $props();
  const t = chartT();
  const lang = chartLang();

  // A natal table has `house`; a transit table has `natal_house` (the natal house the body is passing through).
  const house = (p: BodyPosition) => p.house ?? p.natal_house;
  const housed = $derived(positions.some((p) => house(p) !== undefined));
  const transit = $derived(positions.some((p) => p.natal_house !== undefined));
</script>

<ScrollRegion label={caption} hint={t('charts.scroll')}>
  <table class="calc">
    <caption>{caption}</caption>
    <thead>
      <tr>
        <th scope="col">{t('charts.we.body')}</th>
        <th scope="col">{t('charts.we.sign')}</th>
        <th scope="col">{t('charts.we.degree')}</th>
        {#if housed}<th scope="col">{transit ? t('charts.we.natalHouse') : t('charts.we.house')}</th>{/if}
        <th scope="col">{t('charts.we.motion')}</th>
      </tr>
    </thead>
    <tbody>
      {#each positions as p (p.body)}
        <tr>
          <th scope="row">{bodyName(labels, p.body, lang())}</th>
          <td>{t(`sky.sign.${p.sign}`)}</td>
          <td>{t('charts.we.deg', { degree: p.degree.toFixed(2) })}</td>
          {#if housed}<td>{house(p) ?? ''}</td>{/if}
          <td>{p.retrograde ? t('charts.we.retrograde') : t('charts.we.direct')}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</ScrollRegion>

<style>
  /* Headings wrap, so the columns fit a phone without a sideways scroll. */
  th[scope='col'] {
    white-space: normal;
  }
</style>

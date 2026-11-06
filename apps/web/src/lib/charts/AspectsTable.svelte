<script lang="ts">
  // Aspects between two sets of bodies (natal against natal, or transit against natal), as calculated.
  import type { WesternAspect } from '@seshatlas/core';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { aspectName, bodyName, type WesternLabels } from './labels.js';
  import { chartLang, chartT } from './language.js';

  let {
    aspects,
    caption,
    transit = false,
    labels,
  }: {
    aspects: readonly WesternAspect[];
    caption: string;
    transit?: boolean;
    labels?: WesternLabels;
  } = $props();
  const t = chartT();
  const lang = chartLang();
</script>

{#if aspects.length === 0}
  <p class="meta">{t('charts.we.noAspects')}</p>
{:else}
  <ScrollRegion label={caption} hint={t('charts.scroll')}>
    <table class="calc">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{transit ? t('charts.we.transiting') : t('charts.we.first')}</th>
          <th scope="col">{t('charts.we.aspect')}</th>
          <th scope="col">{transit ? t('charts.we.natalBody') : t('charts.we.second')}</th>
          <th scope="col">{t('charts.we.orb')}</th>
        </tr>
      </thead>
      <tbody>
        {#each aspects as a (`${a.a}-${a.aspect}-${a.b}`)}
          <tr>
            <th scope="row">{bodyName(labels, a.a, lang())}</th>
            <td>{aspectName(labels, a.aspect, lang())}</td>
            <td>{bodyName(labels, a.b, lang())}</td>
            <td>{t('charts.we.deg', { degree: a.orb.toFixed(2) })}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </ScrollRegion>
{/if}

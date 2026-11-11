<script lang="ts">
  // The chart page's own pictures of one window, each behind its own disclosure so a phone does not draw six charts at once. The 紫微 chart is
  // the flow's natal chart (the learners' lab draws it the same way: `scenePayload` with no layer); the Western chart is the payload the
  // window-backed backend assembled. A chart the builder refuses leaves a plain line, not a broken page.
  import type { ZiweiFlow, ZiweiPayload } from '@seshatlas/core';
  import WesternChart from '../../charts/WesternChart.svelte';
  import ZiweiChart from '../../charts/ZiweiChart.svelte';
  import Disclosure from '../../components/Disclosure.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { scenePayload } from '../../learn/ziwei/payload.js';
  import type { Charts } from './load.js';

  interface Props {
    /** 1-based, as the column heads number the windows. */
    n: number;
    charts: Charts;
    /** The date the window was drawn on (the charts print it as their "as of"). */
    asOf: string;
  }
  let { n, charts, asOf }: Props = $props();
  const uid = $props.id();

  function natal(flow: ZiweiFlow): ZiweiPayload | null {
    const item = flow.items[0];
    return item ? scenePayload(flow, item, null, false) : null;
  }
  const zw = $derived(charts.ziwei.ok ? natal(charts.ziwei.value) : null);
  const we = $derived(charts.western.ok ? charts.western.value : null);
</script>

{#snippet broken()}
  <p>{t('rectify.compare.na')}</p>
{/snippet}

<div class="pictures">
  {#if zw}
    <Disclosure id="{uid}-zw" label={t('rectify.compare.pictures.ziwei', { n })}>
      <svelte:boundary failed={broken}>
        <ZiweiChart payload={zw} {asOf} />
      </svelte:boundary>
    </Disclosure>
  {/if}
  {#if we}
    <Disclosure id="{uid}-we" label={t('rectify.compare.pictures.western', { n })}>
      <svelte:boundary failed={broken}>
        <WesternChart payload={we} {asOf} />
      </svelte:boundary>
    </Disclosure>
  {/if}
</div>

<style>
  .pictures {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  p {
    margin: 0;
  }
</style>

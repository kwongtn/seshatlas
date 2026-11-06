<script lang="ts">
  // Test host for the 八字 chart in a chart language of its own (ADR-0058), as the chart section provides it.
  import type { BaziPayload, WesternPayload } from '@seshatlas/core';
  import BaziChart from '../lib/charts/BaziChart.svelte';
  import { type ChartLang, provideChartLang } from '../lib/charts/language.js';

  let {
    payload,
    western,
    lang,
    chosen = true,
  }: {
    payload: BaziPayload;
    western: WesternPayload;
    lang: ChartLang;
    chosen?: boolean;
  } = $props();
  provideChartLang({ lang: () => lang, chosen: () => chosen });
</script>

<BaziChart {payload} {western} />

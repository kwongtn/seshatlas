<script lang="ts">
  // One computed chart as the page shows it, in the chart language: the notes (approximate time, a pack that stands in, a
  // language limit), the chart itself and its footer. The Charts section and the print view both draw it; it fetches nothing.
  // `print` asks the charts for the printed form: the picture with the tables, never the table-only choice, and no switch.
  import type { ChartState, EntityChart, WesternPayload } from '@seshatlas/core';
  import BaziChart from './BaziChart.svelte';
  import { chartChosen, chartLang, chartT, languageNote } from './language.js';
  import { baziPayload, westernPayload, ziweiPayload } from './payload.js';
  import WesternChart from './WesternChart.svelte';
  import ZiweiChart from './ZiweiChart.svelte';

  interface Props {
    id: ChartState['provider_id'];
    /** The state of the chart (the page's own list): notes, approximate time, houses. */
    st: ChartState;
    chart: EntityChart;
    /** The Western payload, which the 八字 sky picture needs. */
    western: WesternPayload | null;
    asOf: string;
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
    /** Where the birth place is edited (the Western chart links there). */
    birthHref?: string | undefined;
    print?: boolean;
  }
  let { id, st, chart, western, asOf, schoolLabel, birthHref, print = false }: Props = $props();
  const tc = chartT();
  const lang = chartLang();
  const chosen = chartChosen();

  const zw = $derived(id === 'ziwei' ? ziweiPayload(chart.payload) : null);
  const bz = $derived(id === 'bazi' ? baziPayload(chart.payload) : null);
  const we = $derived(id === 'western-astrology' ? westernPayload(chart.payload) : null);
  const note = $derived(languageNote(id, lang(), we?.labels, chosen()));
</script>

<div class="region" lang={lang()}>
  {#if st.approximate_time}<p class="note">{tc('charts.approx')}</p>{/if}
  {#each st.notes ?? [] as n (n.code)}
    {#if n.code === 'pack_fallback'}
      <p class="note">{tc('charts.packFallback', { reason: n.reason, wanted: n.wanted, used: n.in_use ?? tc('charts.we.packBuiltIn') })}</p>
    {/if}
  {/each}
  {#if note}<p class="note">{tc(note)}</p>{/if}
  {#if zw}
    <ZiweiChart payload={zw} {asOf} {schoolLabel} {print} />
  {:else if bz}
    <BaziChart payload={bz} {western} {schoolLabel} />
  {:else if we}
    <WesternChart payload={we} {asOf} {birthHref} houseState={st.houses} {print} />
  {:else}
    <p class="meta">{tc('charts.failed')}</p>
  {/if}
  <p class="foot">{tc('sky.footer', { provider: chart.provider_id, version: chart.provider_version ?? '' })}</p>
</div>

<style>
  .region {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  .note {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
  .foot {
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
    font-style: italic;
  }
</style>

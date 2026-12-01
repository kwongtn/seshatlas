<script lang="ts">
  // One computed chart as the page shows it, in the chart language: the notes (approximate time, a pack that stands in, a
  // language limit), the chart itself and its footer. The Charts section and the print view both draw it; it fetches nothing.
  // `print` asks the charts for the printed form: the picture with the tables, never the table-only choice, and no switch.
  import {
    CHART_NEEDS,
    type ChartState,
    type EntityChart,
    type EntityView,
    type WesternPayload,
  } from '@seshatlas/core';
  import BaziChart from './BaziChart.svelte';
  import FengShuiChart from './FengShuiChart.svelte';
  import type { FengShuiOrientation, FengShuiPlateChoice } from './feng-shui-figure.js';
  import GematriaChart from './GematriaChart.svelte';
  import HebrewChart from './HebrewChart.svelte';
  import HumanDesignChart from './HumanDesignChart.svelte';
  import KpChart from './KpChart.svelte';
  import { chartChosen, chartLang, chartT, languageNote } from './language.js';
  import MesoamericanChart from './MesoamericanChart.svelte';
  import NumerologyChart from './NumerologyChart.svelte';
  import {
    baziPayload,
    fengShuiPayload,
    gematriaPayload,
    hebrewPayload,
    humanDesignPayload,
    kpPayload,
    mesoamericanPayload,
    numerologyPayload,
    vedicPayload,
    westernPayload,
    ziweiPayload,
  } from './payload.js';
  import type { PrintLayout } from './print.js';
  import VedicChart from './VedicChart.svelte';
  import {
    VEDIC_PICTURES,
    type VedicAshtakavargaTable,
    type VedicDivision,
    type VedicPicture,
  } from './vedic-figure.js';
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
    /** The entity, for the numerology tab's cycle panel (its birth date); nothing else reads it. */
    entity?: EntityView | undefined;
    print?: boolean;
    /**
     * The picture of the tab in the print view (the address's `layout` word): the Vedic tab's square, dasha bars, nakshatra ring or
     * Ashtakavarga points, the Western grid (`counts`) or the Mesoamerican cycles (`cycles`). A word of another tab is ignored there.
     */
    layout?: PrintLayout | undefined;
    /** The table of the Vedic Ashtakavarga picture in the print view (the address's `table` word). */
    table?: VedicAshtakavargaTable | undefined;
    /** The division of the Vedic squares in the print view (the address's `division` word). */
    division?: VedicDivision | undefined;
    /** The orientation and the plate of the Feng Shui pictures in the print view (the address's `orientation` and `plate` words). */
    orientation?: FengShuiOrientation | undefined;
    plate?: FengShuiPlateChoice | undefined;
  }
  let {
    id,
    st,
    chart,
    western,
    asOf,
    schoolLabel,
    birthHref,
    entity,
    print = false,
    layout,
    table,
    division,
    orientation,
    plate,
  }: Props = $props();
  const tc = chartT();
  const lang = chartLang();
  const chosen = chartChosen();

  const zw = $derived(id === 'ziwei' ? ziweiPayload(chart.payload) : null);
  const bz = $derived(id === 'bazi' ? baziPayload(chart.payload) : null);
  const we = $derived(id === 'western-astrology' ? westernPayload(chart.payload) : null);
  const mm = $derived(id === 'mesoamerican' ? mesoamericanPayload(chart.payload) : null);
  const he = $derived(id === 'hebrew' ? hebrewPayload(chart.payload) : null);
  const hd = $derived(id === 'human-design' ? humanDesignPayload(chart.payload) : null);
  const vd = $derived(id === 'vedic' ? vedicPayload(chart.payload) : null);
  const fs = $derived(id === 'feng-shui' ? fengShuiPayload(chart.payload) : null);
  const nm = $derived(id === 'numerology' ? numerologyPayload(chart.payload) : null);
  const gm = $derived(id === 'gematria' ? gematriaPayload(chart.payload) : null);
  const kp = $derived(id === 'kp' ? kpPayload(chart.payload) : null);
  const note = $derived(languageNote(id, lang(), we?.labels, chosen()));
  /** A word of the address that names a Vedic picture; the Western and Mesoamerican words are for their own tabs. */
  const vedicLayout = $derived(
    layout && (VEDIC_PICTURES as readonly string[]).includes(layout)
      ? (layout as VedicPicture)
      : undefined,
  );
</script>

<div class="region" lang={lang()}>
  <!-- A chart that reads no time of day (the Mesoamerican calendars) has nothing to be approximate. -->
  {#if st.approximate_time && CHART_NEEDS[id].time === 'time'}<p class="note">{tc('charts.approx')}</p>{/if}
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
    <WesternChart payload={we} {asOf} {birthHref} houseState={st.houses} {print} {...layout === 'counts' ? { picture: 'counts' as const } : {}} />
  {:else if mm}
    <MesoamericanChart payload={mm} {schoolLabel} {print} {...layout === 'cycles' ? { layout: 'cycles' as const } : {}} />
  {:else if he}
    <!-- The Hebrew date reads the time of day only for the sunset rule and a dated name: it says an approximate time itself. -->
    <HebrewChart payload={he} {schoolLabel} approximate={st.approximate_time} {print} />
  {:else if hd}
    <HumanDesignChart payload={hd} {schoolLabel} {print} />
  {:else if vd}
    <!-- The approximate time is said above for every chart that reads a time of day. -->
    <VedicChart payload={vd} {schoolLabel} {birthHref} {print} {...vedicLayout ? { layout: vedicLayout } : {}} {...table ? { table } : {}} {...division ? { division } : {}} />
  {:else if fs}
    <!-- The approximate time is said by the tab itself: it counts only when a block read the year (the general note speaks of the double hour). -->
    <FengShuiChart payload={fs} {schoolLabel} {print} {...orientation ? { orientation } : {}} {...plate ? { plate } : {}} />
  {:else if nm}
    <!-- Reads the date only: no time of day, so the approximate-time note above does not apply (CHART_NEEDS time is `date`). -->
    <NumerologyChart payload={nm} {birthHref} {entity} {print} />
  {:else if gm}
    <GematriaChart payload={gm} />
  {:else if kp}
    <!-- The approximate time is said above for every chart that reads a time of day. -->
    <KpChart payload={kp} {schoolLabel} {birthHref} {print} />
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

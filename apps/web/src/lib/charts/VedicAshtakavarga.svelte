<script lang="ts">
  // The Ashtakavarga picture of the Vedic chart (MM.D, wave 3): the twelve boxes of the South Indian square, each with its number of points
  // in ONE of the nine tables (the seven grahas', the Ascendant's or the seven added), the name of the table in the middle. Drawn by core
  // (the words are core's own table, the one a saved file is written with) and made interactive by SceneFigure: the twelve boxes are the
  // marks, each with the text of its row in the tab's own Ashtakavarga table (the table twin); one tab stop, arrows by the place of the
  // boxes in the grid. The table drawn is the tab's own choice (its select). A block that is switched off, or that holds no counts (a typed
  // state: no place, not in the pack ...), is one calm sentence, never a half picture. Every box has the same fill and every count the same
  // look: no hue, no weight, no ranking (P2).
  import type { VedicPayload } from '@seshatlas/core';
  import { vedicAshtakavargaOf, vedicAshtakavargaWords } from '@seshatlas/core/chartviz';
  import { resolve } from '$app/paths';
  import { chartLang, chartT } from './language.js';
  import SceneFigure from './SceneFigure.svelte';
  import { vedicAshtakavargaScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';
  import { ashtakavargaMarks, ashtakavargaNavigate } from './vedic-ashtakavarga-figure.js';
  import type { VedicAshtakavargaTable, VedicDensity } from './vedic-figure.js';

  let {
    payload,
    density,
    table,
    tableId,
    print = false,
  }: {
    payload: VedicPayload;
    density: VedicDensity;
    /** The table drawn: the seven grahas', the Ascendant's or `sav`, the seven added. */
    table: VedicAshtakavargaTable;
    /** The id of the table twin (the heading of the tab's Ashtakavarga table): the skip link leads there. */
    tableId: string;
    /** The print view: no link to the settings. */
    print?: boolean;
  } = $props();
  const t = chartT();
  const lang = chartLang();

  const style = $derived(chartStyle('vedic', lang()));
  const input = $derived(vedicAshtakavargaOf(payload, lang()));
  const words = $derived(vedicAshtakavargaWords(lang()));
  const scene = $derived(
    input?.status === 'ok' ? vedicAshtakavargaScene(input, lang(), density, table, style) : null,
  );
  const marks = $derived(scene ? ashtakavargaMarks(scene) : []);
  let pinned = $state<string | null>(null);
</script>

{#if scene}
  <SceneFigure
    {scene}
    palette={style?.palette ?? null}
    caption={words.desc.replace('{table}', words.tables[table])}
    {tableId}
    {marks}
    navigate={ashtakavargaNavigate}
    storageKey="vedic-ashtakavarga"
    bind:pinned
  />
{:else if payload.ashtakavarga === undefined}
  <!-- The block is off (the person's choice): the picture is not drawn, and this says how to bring it back. -->
  <p class="note">
    {t('charts.vd.av.off')}
    {#if !print}<a href="{resolve('/settings')}#charts">{t('charts.fix.settings')}</a>{/if}
  </p>
{:else if input?.status === 'unavailable'}
  <p class="note">{words.states[input.reason]}</p>
{:else}
  <p class="note">{t('charts.pic.none')}</p>
{/if}

<style>
  .note {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>

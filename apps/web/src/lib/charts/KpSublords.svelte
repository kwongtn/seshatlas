<script lang="ts">
  // The sub lord picture of the KP tab (MM.D, wave 3, the tab's first picture): the sidereal zodiac as twelve rows, one for each sign, cut
  // into the parts of the pack's table (each as wide as its arc) with the 27 nakshatras under them, the nine planets marked above a row at
  // their longitudes and, when the payload holds the place, the twelve cusps under it. Drawn by core (the words are core's own table, the one
  // a saved file is written with) and made interactive by SceneFigure: the planets and then the cusps are the marks, each with the text of
  // its row in the tab's own tables (the table twin); one tab stop, arrows in reading order. The 249 parts are not marks (the pointer
  // tooltip names them). A payload stored before the table, or without the names of all the nakshatras and lords, is one calm sentence,
  // never a bar with unnamed parts. Nothing says what a lord, a part or a cusp means, and no part or mark is told by a colour (P2).
  import type { KpPayload } from '@seshatlas/core';
  import { kpSublordsOf, kpSublordsWords } from '@seshatlas/core/chartviz';
  import type { CycleDensity } from './cycles-figure.js';
  import { notesOf } from './feng-shui-figure.js';
  import { kpSublordsMarks, kpSublordsNavigate } from './kp-sublords-figure.js';
  import { chartLang, chartT } from './language.js';
  import SceneFigure from './SceneFigure.svelte';
  import { kpSublordsScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';

  let {
    payload,
    density,
    tableId,
  }: {
    payload: KpPayload;
    density: CycleDensity;
    /** The id of the table twin (the tab's Planets section): the skip link leads there. */
    tableId: string;
  } = $props();
  const t = chartT();
  const lang = chartLang();

  const style = $derived(chartStyle('vedic', lang()));
  const input = $derived(kpSublordsOf(payload, lang()));
  const rows = $derived(input?.status === 'ok' ? input : null);
  const words = $derived(kpSublordsWords(lang()));
  const scene = $derived(rows ? kpSublordsScene(rows, lang(), density, style) : null);
  const marks = $derived(scene && rows ? kpSublordsMarks(scene, rows) : null);
  // The notes the scene writes in its background layer (how to read the rows, the bars, the cusps that are not shown, the planets not
  // placed) are not drawn on the page, so they stand under the picture.
  const notes = $derived(scene ? notesOf(scene) : []);
  const caption = $derived(
    rows?.cusps.status === 'ok' ? `${words.desc} ${words.descCusps}` : words.desc,
  );
  let pinned = $state<string | null>(null);
</script>

{#if scene && rows && marks}
  <SceneFigure
    {scene}
    palette={style?.palette ?? null}
    {caption}
    {tableId}
    marks={marks.specs}
    navigate={kpSublordsNavigate(marks.keys)}
    storageKey="kp-sublords"
    bind:pinned
  >
    {#snippet below()}
      {#if notes.length}
        <ul class="lines">
          {#each notes as line (line)}<li>{line}</li>{/each}
        </ul>
      {/if}
    {/snippet}
  </SceneFigure>
{:else if input?.status === 'table_missing'}
  <!-- A chart stored before the table of the parts: one sentence, never a bar with unnamed parts. -->
  <p class="note">{words.tableMissing}</p>
{:else if input?.status === 'names_missing'}
  <p class="note">{words.namesMissing}</p>
{:else}
  <p class="note">{t('charts.pic.none')}</p>
{/if}

<style>
  .lines {
    margin: 0;
    padding-left: var(--sp-5);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .note {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>

<script lang="ts">
  // The dasha picture of the Vedic chart (MM.D, wave 2): one bar of the lords of the first pass in running order, each as wide as its
  // years, with the second and third level nested under it, a marker at the as-of date, the running period of every level told by a
  // heavier outline and the word, and the balance of the first period under the bars. Drawn by core (the words are core's own table, the
  // one a saved file is written with) and made interactive by SceneFigure: the first-level periods are the marks, in running order, each
  // with the text of its row in the dasha tables beneath (the table twin); one tab stop, arrows by position. Every period has the same
  // fill; nothing here says what a period, a lord or a balance means, and no period is graded (P2). The picture choice and the detail are
  // the tab's own controls (they are shared with the two squares).
  import type { VedicPayload } from '@seshatlas/core';
  import { vedicDashaOf, vedicDashaWords } from '@seshatlas/core/chartviz';
  import type { CycleDensity } from './cycles-figure.js';
  import { notesOf } from './feng-shui-figure.js';
  import { chartLang, chartT } from './language.js';
  import SceneFigure from './SceneFigure.svelte';
  import { vedicDashaScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';
  import { dashaMarks } from './vedic-dasha-figure.js';

  let {
    payload,
    density,
    tableId,
  }: {
    payload: VedicPayload;
    density: CycleDensity;
    /** The id of the table twin (the tab's dasha tables): the skip link leads there. */
    tableId: string;
  } = $props();
  const t = chartT();
  const lang = chartLang();

  const style = $derived(chartStyle('vedic', lang()));
  const input = $derived(vedicDashaOf(payload, lang()));
  const scene = $derived(vedicDashaScene(input, lang(), density, style));
  const marks = $derived(scene ? dashaMarks(scene) : null);
  const caption = $derived(vedicDashaWords(lang()).desc);
  // The notes the scene writes in its background layer (which levels the bars show, why the first bar begins before the birth) are not drawn
  // on the page, so they stand under the picture.
  const notes = $derived(scene ? notesOf(scene) : []);
  let pinned = $state<string | null>(null);
</script>

{#if scene && marks}
  <SceneFigure
    {scene}
    palette={style?.palette ?? null}
    {caption}
    {tableId}
    marks={marks.specs}
    navigate={marks.navigate}
    storageKey="vedic-dasha"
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

<script lang="ts">
  // The nakshatra picture of the Vedic chart (MM.D, wave 2): a ring of the 27 equal parts of the sidereal zodiac, each with its number and
  // name, four padas to a part, and a mark for each of the nine grahas at its own longitude; 0 degrees is at the top and the longitude
  // grows clockwise, which the picture says. Drawn by core (the words are core's own table, the one a saved file is written with) and made
  // interactive by SceneFigure: the 27 parts and then the grahas are the marks, each with the text of its row in the tables under the
  // picture (the table twin); one tab stop, arrows in reading order. A payload stored before it held the 27 names is one frame with one
  // sentence, never a ring with unnamed parts. No colour tells one part from another and nothing says what a nakshatra means (P2).
  import type { VedicPayload } from '@seshatlas/core';
  import { vedicNakshatraOf, vedicNakshatraWords } from '@seshatlas/core/chartviz';
  import type { CycleDensity } from './cycles-figure.js';
  import { notesOf } from './feng-shui-figure.js';
  import { chartLang, chartT } from './language.js';
  import RowsTable from './RowsTable.svelte';
  import SceneFigure from './SceneFigure.svelte';
  import { vedicNakshatraScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';
  import { nakshatraMarks, nakshatraNavigate, nakshatraTables } from './vedic-nakshatra-figure.js';

  let {
    payload,
    density,
    graha,
  }: {
    payload: VedicPayload;
    density: CycleDensity;
    /** The name of a graha in the chart language: the word the tab's table uses. */
    graha: (id: string) => string;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  const style = $derived(chartStyle('vedic', lang()));
  const input = $derived(vedicNakshatraOf(payload, lang()));
  const ring = $derived(input?.status === 'ok' ? input : null);
  const scene = $derived(vedicNakshatraScene(input, lang(), density, style));
  const words = $derived(vedicNakshatraWords(lang()));
  const marks = $derived(scene && ring ? nakshatraMarks(scene, ring) : null);
  const tables = $derived(
    ring
      ? nakshatraTables(ring, graha, {
          graha: t('charts.vd.graha'),
          number: t('charts.vd.nk.number'),
          nakshatra: t('charts.vd.nakshatra'),
          pada: t('charts.vd.pada'),
          lord: t('charts.vd.lord'),
          longitude: t('charts.vd.longitude'),
        })
      : [],
  );
  // The notes the scene writes in its background layer (where 0 degrees is, the width of a part, the grahas not placed) are not drawn on the
  // page, so they stand under the picture.
  const notes = $derived(scene && ring ? notesOf(scene) : []);
  const CAPTION = { grahas: 'charts.vd.nk.table', ring: 'charts.vd.nakshatra' } as const;
  let pinned = $state<string | null>(null);
</script>

{#if scene && ring}
  <SceneFigure
    {scene}
    palette={style?.palette ?? null}
    caption={density === 'glyphs' ? words.descGlyphs : words.desc}
    tableId="{uid}-twin"
    marks={marks?.specs ?? []}
    navigate={nakshatraNavigate(marks?.keys ?? [])}
    storageKey="vedic-nakshatra"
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
  <!-- The table twin of the picture: the skip link leads here. -->
  <div class="twin" id="{uid}-twin">
    {#each tables as tb (tb.id)}
      <RowsTable id="nakshatra-{tb.id}" caption={t(CAPTION[tb.id])} head={tb.head} rows={tb.rows} />
    {/each}
  </div>
{:else if input?.status === 'names_missing'}
  <!-- A chart stored without the 27 names: one sentence, never a ring with unnamed parts. -->
  <p class="note">{words.unnamed}</p>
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
  .twin {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  .note {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>

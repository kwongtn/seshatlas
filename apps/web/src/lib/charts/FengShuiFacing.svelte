<script lang="ts">
  // The third figure of the Feng Shui chart (MM.D, wave 3): a ring of the 24 mountains from North, each with its number and name, a needle at
  // the bearing of the facing, and the facing and the sitting mountain marked. Drawn by core (the words are core's own table, the one a
  // saved file is written with) and made interactive by SceneFigure: the 24 mountains are the marks, in the order of the circle, each with
  // the text of its row in the tables beneath (the table twin); one tab stop, arrows along the ring. The detail and which end is at the
  // top are the picture's shared choices (FengShuiPicture.svelte). A chart with no facing, or stored before the 24 names were kept, is one
  // calm sentence, never a half ring; the other two figures do not depend on it. No colour tells one mountain from another and nothing says
  // what a mountain, a facing or a sitting means (P2).
  import {
    type FengShuiFacingInput,
    fengShuiFacingRows,
    fengShuiFacingWords,
  } from '@seshatlas/core/chartviz';
  import type { CycleDensity } from './cycles-figure.js';
  import { facingMarks, facingNavigate } from './feng-shui-facing-figure.js';
  import { type FengShuiOrientation, notesOf } from './feng-shui-figure.js';
  import { chartLang } from './language.js';
  import RowsTable from './RowsTable.svelte';
  import SceneFigure from './SceneFigure.svelte';
  import { fengShuiFacingScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';

  let {
    input,
    density,
    orientation,
  }: {
    /** What `fengShuiFacingOf` read from the payload: a ring, a typed state, or null for a value it cannot read. */
    input: FengShuiFacingInput | null;
    density: CycleDensity;
    orientation: FengShuiOrientation;
  } = $props();
  const lang = chartLang();
  const uid = $props.id();

  const style = $derived(chartStyle('cycles', lang()));
  const words = $derived(fengShuiFacingWords(lang()));
  const ring = $derived(input?.kind === 'ring' ? input : null);
  const scene = $derived(
    ring ? fengShuiFacingScene(ring, lang(), density, orientation, style) : null,
  );
  const marks = $derived(scene ? facingMarks(scene, orientation) : []);
  const tables = $derived(input ? fengShuiFacingRows(input, words) : []);
  // The notes the scene writes in its background layer (which end is at the top, the facing, the sitting) are not drawn on the page.
  const notes = $derived(scene ? notesOf(scene) : []);
  const CAPTION = $derived({
    facing: words.facing,
    mountains: words.listHead,
    state: words.notComputed,
  });
  let pinned = $state<string | null>(null);
</script>

{#if scene && ring}
  <SceneFigure
    {scene}
    palette={style?.palette ?? null}
    caption={words.desc}
    tableId="{uid}-twin"
    {marks}
    navigate={facingNavigate}
    storageKey="fengshui-facing"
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
      <RowsTable id={tb.id} caption={CAPTION[tb.id]} head={tb.head} rows={tb.rows} />
    {/each}
  </div>
{:else if input?.kind === 'state'}
  <!-- No facing recorded, a chart stored before the 24 names, or not computed: one sentence, never a half ring. -->
  <p class="note">{tables[0]?.rows[0]?.[0] ?? words.notComputed}</p>
{/if}

<style>
  .twin {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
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

<script lang="ts">
  // The cycles picture of the Mesoamerican chart (MM.D, wave 3): the Tzolk'in as a table of its 260 positions (the 20 day signs are the rows,
  // the 13 numbers the columns), the Haab as a ring of its 19 periods and the Calendar Round as two rings, with the date marked in each by a
  // heavier outline and the word, never by hue. Drawn by core (the words are core's own table, the one a saved file is written with) and made
  // interactive by SceneFigure: the 260 cells, the 19 periods and the two entries of the Round are the marks, in the order the scene draws
  // them, each with the text of its row in the tables beneath (the table twin); one tab stop, arrows by where the cells sit. A payload stored
  // before the names of the signs and periods were kept is one sentence, never a grid or a ring with unnamed parts. A 29 February is an
  // ordinary date here (the Dreamspell count, which has the leap-day state, is the birth picture's). Nothing says what a position, a sign, a
  // period or a cycle means (P2).
  import type { MesoamericanPayload } from '@seshatlas/core';
  import {
    mesoamericanCyclesOf,
    mesoamericanCyclesRows,
    mesoamericanCyclesWords,
  } from '@seshatlas/core/chartviz';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import { notesOf } from './feng-shui-figure.js';
  import { chartLang, chartT } from './language.js';
  import { mesoamericanCyclesMarks } from './mesoamerican-cycles-figure.js';
  import RowsTable from './RowsTable.svelte';
  import SceneFigure from './SceneFigure.svelte';
  import { mesoamericanCyclesScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';

  let {
    payload,
    density = $bindable('labelled'),
    print = false,
    ondensity,
  }: {
    payload: MesoamericanPayload;
    density?: CycleDensity;
    /** The print view: no controls (and, in the figure, no (i)). */
    print?: boolean;
    ondensity?: (v: CycleDensity) => void;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  const style = $derived(chartStyle('cycles', lang()));
  const input = $derived(mesoamericanCyclesOf(payload, lang()));
  const words = $derived(mesoamericanCyclesWords(lang()));
  const cycles = $derived(input?.kind === 'cycles' ? input : null);
  const scene = $derived(mesoamericanCyclesScene(cycles, lang(), density, style));
  const marks = $derived(scene ? mesoamericanCyclesMarks(scene) : null);
  const tables = $derived(cycles ? mesoamericanCyclesRows(cycles, words) : []);
  // The one sentence of a payload stored before the lists (core's own words).
  const stored = $derived(
    input?.kind === 'state' ? mesoamericanCyclesRows(input, words)[0]?.rows[0]?.[0] : undefined,
  );
  // The notes the scene writes in its background layer are not drawn on the page, so they stand under the picture.
  const notes = $derived(scene ? notesOf(scene) : []);
  const CAPTION = $derived({
    date: words.date,
    tzolkin: words.tzolkin,
    haab: words.haab,
    constants: words.calendarRound,
  });
  let pinned = $state<string | null>(null);
  const DETAIL_LABEL = {
    glyphs: 'charts.pic.detail.glyphs',
    labelled: 'charts.pic.detail.labelled',
    full: 'charts.pic.detail.full',
  } as const satisfies Record<CycleDensity, MessageKey>;
</script>

<div class="mmc">
  {#if !print && scene}
    <div class="controls">
      <Segmented
        size="sm"
        label={t('charts.pic.detail')}
        options={CYCLE_DENSITIES.map((value) => ({ value, label: t(DETAIL_LABEL[value]) }))}
        bind:value={density}
        onchange={(v) => ondensity?.(v)}
      />
    </div>
  {/if}
  {#if scene && marks}
    <SceneFigure
      {scene}
      palette={style?.palette ?? null}
      caption={words.desc}
      tableId="{uid}-twin"
      marks={marks.specs}
      navigate={marks.navigate}
      storageKey="mesoamerican-cycles"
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
        <RowsTable
          id="meso-cycles-{tb.id}"
          caption={CAPTION[tb.id as keyof typeof CAPTION]}
          head={tb.head}
          rows={tb.rows}
        />
      {/each}
    </div>
  {:else if stored}
    <!-- A chart stored without the names of the signs and periods: one sentence, never a grid or a ring with unnamed parts. -->
    <p class="note">{stored}</p>
  {:else}
    <p class="note">{t('charts.pic.none')}</p>
  {/if}
</div>

<style>
  .mmc,
  .twin {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  .twin {
    gap: var(--sp-4);
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-3) var(--sp-5);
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

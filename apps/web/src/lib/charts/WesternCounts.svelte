<script lang="ts">
  // The elements and modalities grid of the Western chart (MM.D, wave 3): the natal bodies counted into four rows (the elements) and three
  // columns (the modalities), the number of bodies in each of the twelve cells. Drawn by core (the words are core's own table, the one a
  // saved file is written with) and made interactive by SceneFigure: the twelve cells are the marks, each with the text of its row in the
  // table beneath (the table twin); one tab stop, arrows over the grid. Every cell is drawn alike whatever its count, and there is no
  // total of any kind (P2). A chart without a birth time is one calm sentence, never a half grid.
  import type { WesternPayload } from '@seshatlas/core';
  import { westernCountsOf, westernCountsWords } from '@seshatlas/core/chartviz';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import { chartLang, chartT } from './language.js';
  import RowsTable from './RowsTable.svelte';
  import SceneFigure from './SceneFigure.svelte';
  import { westernCountsScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';
  import { countsMarks, countsNavigate, countsTable } from './western-counts-figure.js';

  let {
    payload,
    density = $bindable('labelled'),
    print = false,
    ondensity,
  }: {
    payload: WesternPayload;
    density?: CycleDensity;
    /** The print view: no controls (and, in the figure, no (i)). */
    print?: boolean;
    ondensity?: (v: CycleDensity) => void;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  const style = $derived(chartStyle('western', lang()));
  const input = $derived(westernCountsOf(payload, lang()));
  const words = $derived(westernCountsWords(lang()));
  const grid = $derived(input?.status === 'ok' ? input : null);
  const scene = $derived(grid ? westernCountsScene(grid, lang(), density, style) : null);
  const table = $derived(grid ? countsTable(grid, words) : null);
  let pinned = $state<string | null>(null);
  const DETAIL_LABEL = {
    glyphs: 'charts.pic.detail.glyphs',
    labelled: 'charts.pic.detail.labelled',
    full: 'charts.pic.detail.full',
  } as const satisfies Record<CycleDensity, MessageKey>;
</script>

<div class="wcp">
  {#if scene && table}
    {#if !print}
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
    <SceneFigure
      {scene}
      palette={style?.palette ?? null}
      caption={words.desc}
      tableId="{uid}-twin"
      marks={countsMarks(scene)}
      navigate={countsNavigate}
      storageKey="western-counts"
      bind:pinned
    />
    <!-- The table twin of the picture: the skip link leads here. -->
    <div id="{uid}-twin">
      <RowsTable id="counts" caption={words.title} head={table.head} rows={table.rows} />
    </div>
  {:else if input?.status === 'unavailable'}
    <!-- A chart without a birth time: one sentence, never a half grid. -->
    <p class="note">{words.states[input.reason]}</p>
  {:else}
    <p class="note">{t('charts.pic.none')}</p>
  {/if}
</div>

<style>
  .wcp {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-3) var(--sp-5);
  }
  .note {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>

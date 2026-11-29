<script lang="ts">
  // The birth-day picture of the Mesoamerican chart (MM.D, wave 1): ONE scene with two panels, drawn by core and made interactive by
  // SceneFigure (ADR-0068). Panel A is the traditional page (the Long Count as bar-and-dot numerals, the Tzolk'in position "n of 260",
  // the Haab, the Calendar Round, the thirteen-day group, the Lord of the Night, the year bearer, the Aztec day); panel B is the Dreamspell
  // cross, labelled as a modern count that is not the traditional one, or its typed state (no kin on 29 February, or not in this chart).
  // The words drawn are core's own table, the one a saved file is written with. The cells are the marks, in reading order, each with the
  // text of its row in the tables beneath (the table twin is the tab's own tables); one tab stop, arrows by position, no hue tells
  // one cell from another. Names and numbers only: nothing here says what a day, a position or a count means (P2).
  import type { MesoamericanPayload } from '@seshatlas/core';
  import {
    mesoamericanBirthMarks,
    mesoamericanBirthNavigate,
    mesoamericanBirthWords,
  } from '@seshatlas/core/chartviz';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import { chartLang, chartT } from './language.js';
  import SceneFigure from './SceneFigure.svelte';
  import { mesoamericanBirthScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';

  let {
    payload,
    density = $bindable('labelled'),
    tableId,
    print = false,
    ondensity,
  }: {
    payload: MesoamericanPayload;
    density?: CycleDensity;
    /** The id of the table twin (the tab's tables): the skip link leads there. */
    tableId: string;
    /** The print view: no controls (and, in the figure, no (i)). */
    print?: boolean;
    ondensity?: (v: CycleDensity) => void;
  } = $props();
  const t = chartT();
  const lang = chartLang();

  const style = $derived(chartStyle('cycles', lang()));
  const scene = $derived(mesoamericanBirthScene(payload, lang(), density, style));
  const marks = $derived(scene ? mesoamericanBirthMarks(scene) : []);
  const navigate = $derived(mesoamericanBirthNavigate(marks));
  const caption = $derived(mesoamericanBirthWords(lang()).desc);
  let pinned = $state<string | null>(null);
  const DETAIL_LABEL = {
    glyphs: 'charts.mm.pic.detail.glyphs',
    labelled: 'charts.mm.pic.detail.labelled',
    full: 'charts.mm.pic.detail.full',
  } as const satisfies Record<CycleDensity, MessageKey>;
</script>

<div class="mmp">
  {#if !print}
    <div class="controls">
      <Segmented
        size="sm"
        label={t('charts.mm.pic.detail')}
        options={CYCLE_DENSITIES.map((value) => ({ value, label: t(DETAIL_LABEL[value]) }))}
        bind:value={density}
        onchange={(v) => ondensity?.(v)}
      />
    </div>
  {/if}
  {#if scene}
    <SceneFigure
      {scene}
      palette={style?.palette ?? null}
      {caption}
      {tableId}
      marks={marks.map((m) => ({ key: m.key, label: m.label }))}
      {navigate}
      storageKey="mesoamerican-birth"
      bind:pinned
    />
  {:else}
    <p class="note">{t('charts.failed')}</p>
  {/if}
</div>

<style>
  .mmp {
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
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
</style>

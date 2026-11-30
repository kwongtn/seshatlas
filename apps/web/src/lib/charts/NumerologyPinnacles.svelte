<script lang="ts">
  // The pinnacles picture of the Numerology tab (MM.D, wave 2): a timeline from age 0 with the four pinnacles as bands (an open last band
  // runs to the right edge and says it has no end age), the life path at the left and the four challenge numbers in a row, without ages.
  // Only the numbers of the date of birth are drawn. Drawn by core (the words are core's own table, the one a saved file is written with)
  // and made interactive by SceneFigure: the life path, the four bands and the four challenges are the marks, in reading order, each with
  // the text of its row in the tab's tables beneath (the table twin); one tab stop, arrows by position. A master number is drawn like any
  // other, and nothing says what a number, a pinnacle or a challenge means (P2). A payload with no date of birth is one frame with one
  // sentence.
  import type { NumerologyPayload } from '@seshatlas/core';
  import {
    numerologyPinnaclesMarks,
    numerologyPinnaclesNavigate,
    numerologyPinnaclesWords,
  } from '@seshatlas/core/chartviz';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import { chartLang, chartT } from './language.js';
  import SceneFigure from './SceneFigure.svelte';
  import { numerologyPinnaclesScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';

  let {
    payload,
    density = $bindable('labelled'),
    tableId,
    print = false,
    ondensity,
  }: {
    payload: NumerologyPayload;
    density?: CycleDensity;
    /** The id of the table twin (the tab's pinnacles table): the skip link leads there. */
    tableId: string;
    /** The print view: no controls (and, in the figure, no (i)). */
    print?: boolean;
    ondensity?: (v: CycleDensity) => void;
  } = $props();
  const t = chartT();
  const lang = chartLang();

  const style = $derived(chartStyle('cycles', lang()));
  const scene = $derived(numerologyPinnaclesScene(payload, lang(), density, style));
  const marks = $derived(scene ? numerologyPinnaclesMarks(scene) : []);
  const navigate = $derived(numerologyPinnaclesNavigate(marks));
  const caption = $derived(numerologyPinnaclesWords(lang()).desc);
  let pinned = $state<string | null>(null);
  const DETAIL_LABEL = {
    glyphs: 'charts.pic.detail.glyphs',
    labelled: 'charts.pic.detail.labelled',
    full: 'charts.pic.detail.full',
  } as const satisfies Record<CycleDensity, MessageKey>;
</script>

<div class="nmp">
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
  {#if scene}
    <SceneFigure
      {scene}
      palette={style?.palette ?? null}
      {caption}
      {tableId}
      marks={marks.map((m) => ({ key: m.key, label: m.label }))}
      {navigate}
      storageKey="numerology-pinnacles"
      bind:pinned
    />
  {:else}
    <p class="note">{t('charts.pic.none')}</p>
  {/if}
</div>

<style>
  .nmp {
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

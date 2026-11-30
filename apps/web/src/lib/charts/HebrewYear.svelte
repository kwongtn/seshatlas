<script lang="ts">
  // The Hebrew year picture (MM.D, wave 2): a ring of the months of the year in the order of the calendar (twelve, or thirteen in a leap
  // year) with the month and the day of the date marked, and, only when the date is a day of the Omer count, a grid of the 49 days with the
  // day marked. Drawn by core (the words are core's own table, the one a saved file is written with) and made interactive by SceneFigure:
  // the months and then the days of the count are the marks, in reading order, each with the text of its row in the tables beneath (the
  // table twin); one tab stop, arrows by position. A date that turns at sunset and may not leave without the place is one frame with the
  // tab's own sentence, and a payload stored before the lists were kept is one frame with one sentence: never a ring with unnamed months.
  // Nothing says what a month, a day of the count or a pairing means, and no festival is named (P2).
  import type { HebrewPayload } from '@seshatlas/core';
  import { hebrewYearOf, hebrewYearRows } from '@seshatlas/core/chartviz';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import { hebrewMarks, hebrewNavigate } from './hebrew-figure.js';
  import { chartLang, chartT } from './language.js';
  import RowsTable from './RowsTable.svelte';
  import SceneFigure from './SceneFigure.svelte';
  import { hebrewPageWords, hebrewYearScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';

  let {
    payload,
    density = $bindable('labelled'),
    tableId,
    print = false,
    ondensity,
  }: {
    payload: HebrewPayload;
    density?: CycleDensity;
    /** The id the skip link leads to when the picture is a typed state (the tab's date section). */
    tableId: string;
    /** The print view: no controls (and, in the figure, no (i)). */
    print?: boolean;
    ondensity?: (v: CycleDensity) => void;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  const style = $derived(chartStyle('cycles', lang()));
  const input = $derived(hebrewYearOf(payload, lang()));
  const words = $derived(hebrewPageWords(lang(), t('charts.he.withheld')));
  const scene = $derived(hebrewYearScene(input, words, lang(), density, style));
  const marks = $derived(scene && input ? hebrewMarks(scene, input) : []);
  const navigate = $derived(input ? hebrewNavigate(input) : (active: string) => active);
  const year = $derived(input?.kind === 'year' ? input : null);
  const tables = $derived(year ? hebrewYearRows(year, words) : []);
  const CAPTION = $derived({
    date: words.date,
    months: words.monthsInYear,
    sefirot: t('charts.he.pic.sefirot'),
    omer: words.omerCaption,
    state: words.notComputed,
  });
  let pinned = $state<string | null>(null);
  const DETAIL_LABEL = {
    glyphs: 'charts.pic.detail.glyphs',
    labelled: 'charts.pic.detail.labelled',
    full: 'charts.pic.detail.full',
  } as const satisfies Record<CycleDensity, MessageKey>;
</script>

<div class="hbp">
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
      caption={year ? words.desc : words.title}
      tableId={year ? `${uid}-twin` : tableId}
      marks={marks}
      {navigate}
      storageKey="hebrew-year"
      bind:pinned
    />
    {#if year}
      <!-- The table twin of the picture: the skip link leads here. -->
      <div class="twin" id="{uid}-twin">
        {#each tables as tb (tb.id)}
          <RowsTable id="hebrew-{tb.id}" caption={CAPTION[tb.id]} head={tb.head} rows={tb.rows} />
        {/each}
      </div>
    {/if}
  {:else}
    <p class="note">{t('charts.pic.none')}</p>
  {/if}
</div>

<style>
  .hbp,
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
  .note {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>

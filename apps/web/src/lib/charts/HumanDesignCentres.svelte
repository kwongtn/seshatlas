<script lang="ts">
  // The Human Design centres picture (MM.D, wave 4): the nine centres on a ring of our own, the 36 channels as lines between the two centres
  // each joins, and the number of a gate at each end of a channel. A centre the chart lists has a second ring inside it and a channel it lists
  // is a solid line against a dashed one: the same tone and width for all, so no hue tells one from another (the word is in the two tables
  // beneath, which are the twin of the picture). Drawn by core (the words are core's own table, the one a saved file is written with) and
  // made interactive by SceneFigure: the nine centres and then the 36 channels are the marks, in the order of the tables, each with the text
  // of its row; one tab stop, arrows in reading order. A chart calculated with another chart-data pack than the standard one is one calm
  // sentence of core's, never a half picture. Ids and numbers only: nothing says what a centre, a channel or a gate is or means (P2).
  import type { HumanDesignPayload } from '@seshatlas/core';
  import {
    humanDesignCentresOf,
    humanDesignCentresRows,
    humanDesignCentresWords,
  } from '@seshatlas/core/chartviz';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import { hdMarks, hdNavigate } from './human-design-figure.js';
  import { chartLang, chartT } from './language.js';
  import RowsTable from './RowsTable.svelte';
  import SceneFigure from './SceneFigure.svelte';
  import { humanDesignCentresScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';

  let {
    payload,
    density = $bindable('labelled'),
    print = false,
    ondensity,
  }: {
    payload: HumanDesignPayload;
    density?: CycleDensity;
    /** The print view: no controls (and, in the figure, no (i)). */
    print?: boolean;
    ondensity?: (v: CycleDensity) => void;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  const style = $derived(chartStyle('cycles', lang()));
  const input = $derived(humanDesignCentresOf(payload, lang()));
  const drawn = $derived(input?.status === 'ok' ? input : null);
  const words = $derived(humanDesignCentresWords(lang()));
  const scene = $derived(humanDesignCentresScene(drawn, lang(), density, style));
  const marks = $derived(scene ? hdMarks(scene) : null);
  // The table twin: one row for each centre and each channel, an id and the word of its row (one id or one word in each cell).
  const twin = $derived.by(() => {
    const rows = drawn ? humanDesignCentresRows(drawn) : [];
    const of = (kind: 'centre' | 'channel') =>
      rows
        .filter((r) => r.kind === kind)
        .map((r) => [r.id, r.defined ? words.defined : words.notDefined]);
    return [
      {
        id: 'human-design-centres',
        caption: t('charts.hd.pic.centres'),
        head: [words.centre, t('charts.hd.pic.status')],
        rows: of('centre'),
      },
      {
        id: 'human-design-channels',
        caption: t('charts.hd.pic.channels'),
        head: [words.channel, t('charts.hd.pic.status')],
        rows: of('channel'),
      },
    ];
  });
  let pinned = $state<string | null>(null);
  const DETAIL_LABEL = {
    glyphs: 'charts.pic.detail.glyphs',
    labelled: 'charts.pic.detail.labelled',
    full: 'charts.pic.detail.full',
  } as const satisfies Record<CycleDensity, MessageKey>;
</script>

<div class="hdp">
  {#if scene && marks}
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
      caption={density === 'glyphs' ? words.descGlyphs : words.desc}
      tableId="{uid}-twin"
      marks={marks.specs}
      navigate={hdNavigate(marks.keys)}
      storageKey="human-design-centres"
      bind:pinned
    />
    <!-- The table twin of the picture: the skip link leads here. -->
    <div class="twin" id="{uid}-twin">
      {#each twin as tb (tb.id)}
        <RowsTable id={tb.id} caption={tb.caption} head={tb.head} rows={tb.rows} />
      {/each}
    </div>
  {:else if input?.status === 'pack_not_standard'}
    <!-- Another chart-data pack than the standard one: core's one sentence, never a half picture. -->
    <p class="note">{words.standardOnly}</p>
  {:else}
    <p class="note">{t('charts.pic.none')}</p>
  {/if}
</div>

<style>
  .hdp,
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

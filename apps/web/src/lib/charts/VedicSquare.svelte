<script lang="ts">
  // The North and South Indian pictures of the Vedic chart (MM.5f): a core scene (the diamond of twelve houses, or the square of twelve
  // fixed signs) drawn and made interactive by SceneFigure (ADR-0068). A box is a SIGN by the graha's `rashi`, never by its `house`, so
  // the picture and the table's rashi column say the same. The twelve boxes are the marks, in reading order (houses 1 to 12, or the
  // signs from Aries), with the text of their row of the table twin; the picture is one tab stop and the arrows follow where the boxes
  // sit. North needs the Ascendant and is not drawn without it: the sentence says why and where to add the place. Names and numbers only (P2).
  import type { VedicPayload } from '@seshatlas/core';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { chartLang, chartT } from './language.js';
  import SceneFigure from './SceneFigure.svelte';
  import { vedicInput, vedicScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';
  import {
    boxKey,
    northBox,
    northShape,
    regionsOf,
    regionText,
    VEDIC_DENSITIES,
    VEDIC_LAYOUTS,
    type VedicDensity,
    type VedicLayout,
    vedicNavigate,
  } from './vedic-figure.js';

  let {
    payload,
    layout = $bindable('north'),
    density = $bindable('labelled'),
    graha,
    tableId,
    birthHref,
    print = false,
    onlayout,
    ondensity,
  }: {
    payload: VedicPayload;
    layout?: VedicLayout;
    density?: VedicDensity;
    /** The name of a graha in the chart language: the word the table's first column uses. */
    graha: (id: string) => string;
    /** The id of the table twin (the grahas table): the skip link leads there. */
    tableId: string;
    /** Where the birth place is edited: offered where North has no Ascendant for want of it. */
    birthHref?: string | undefined;
    /** The print view: no controls, the layout is the one asked for in the address. */
    print?: boolean;
    onlayout?: (v: VedicLayout) => void;
    ondensity?: (v: VedicDensity) => void;
  } = $props();
  const t = chartT();
  const chartLanguage = chartLang();

  const style = $derived(chartStyle('vedic', chartLanguage()));
  const scene = $derived(vedicScene(payload, t, layout, density, style));
  const input = $derived(vedicInput(payload, layout));
  const regions = $derived(input ? regionsOf(input, layout) : null);
  const hasAsc = $derived(regions?.some((r) => r.ascendant) ?? false);
  const marks = $derived(
    (regions ?? []).map((r) => ({
      key: boxKey(layout, r.id),
      label: regionText(r, layout, t, graha),
      ...(layout === 'north'
        ? { box: northBox(r.id), shape: { kind: 'path' as const, d: northShape(r.id) } }
        : {}),
    })),
  );
  const navigate = $derived(vedicNavigate(layout));
  /** What the picture shows, as one line: the same words as the file's description. */
  const caption = $derived(
    t(
      layout === 'north'
        ? density === 'glyphs'
          ? 'charts.vd.fig.northDescPlain'
          : 'charts.vd.fig.northDesc'
        : hasAsc && density !== 'glyphs'
          ? 'charts.vd.fig.southDesc'
          : 'charts.vd.fig.southDescNoAsc',
    ),
  );
  // Under the equal houses a graha's house can differ from the house of its sign: the picture is by sign, and says so.
  const bySign = $derived(
    layout === 'north' && payload.options.house_system === 'equal'
      ? t('charts.vd.fig.bySign')
      : undefined,
  );
  /** The place is missing (not withheld by a gate, which only a file meets): the one case the link to add it is for. */
  const placeMissing = $derived(
    payload.lagna.status !== 'ok' && payload.lagna.reason === 'location_required',
  );
  let pinned = $state<string | null>(null);
  const DETAIL_LABEL = {
    glyphs: 'charts.vd.detail.glyphs',
    labelled: 'charts.vd.detail.labelled',
    full: 'charts.vd.detail.full',
  } as const satisfies Record<VedicDensity, MessageKey>;
</script>

<div class="vsq">
  {#if !print}
    <div class="controls">
      <Segmented
        size="sm"
        label={t('charts.vd.layout')}
        options={VEDIC_LAYOUTS.map((value) => ({ value, label: t(`charts.vd.layout.${value}`) }))}
        bind:value={layout}
        onchange={(v) => {
          pinned = null;
          onlayout?.(v);
        }}
      />
      <Segmented
        size="sm"
        label={t('charts.vd.detail')}
        options={VEDIC_DENSITIES.map((value) => ({ value, label: t(DETAIL_LABEL[value]) }))}
        bind:value={density}
        onchange={(v) => ondensity?.(v)}
      />
    </div>
  {/if}
  {#if scene}
    <!-- Remounted for each layout: the pinned box and the remembered layers belong to one picture (`storageKey` per kind). -->
    {#key layout}
      <SceneFigure
        {scene}
        palette={style?.palette ?? null}
        {caption}
        {tableId}
        {marks}
        {navigate}
        storageKey="vedic-{layout}"
        bind:pinned
        {...bySign ? { note: bySign } : {}}
      />
    {/key}
  {:else if layout === 'north'}
    <div class="note" role="note">
      <p>{t('charts.vd.north.needsPlace')}</p>
      {#if birthHref && placeMissing}<p><a href={birthHref}>{t('charts.fix.place')}</a></p>{/if}
    </div>
  {:else}
    <p class="note">{t('charts.failed')}</p>
  {/if}
</div>

<style>
  .vsq {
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
  .note p {
    margin: 0;
  }
  .note a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
</style>

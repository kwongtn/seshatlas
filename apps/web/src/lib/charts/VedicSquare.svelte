<script lang="ts">
  // The North and South Indian pictures of the Vedic chart (MM.5f): a core scene (the diamond of twelve houses, or the square of twelve
  // fixed signs) drawn and made interactive by SceneFigure (ADR-0068). A box is a SIGN by the graha's `rashi`, never by its `house`, so
  // the picture and the table's rashi column say the same. The twelve boxes are the marks, in reading order (houses 1 to 12, or the
  // signs from Aries), with the text of their row of the table twin; the picture is one tab stop and the arrows follow where the boxes
  // sit. North needs the Ascendant and is not drawn without it: the sentence says why and where to add the place. Names and numbers only (P2).
  // The layout and the detail are the tab's own controls (MM.D wave 2: they are shared with the dasha bars and the nakshatra ring).
  // The division (V-3) is the tab's too: `d1` is the birth chart; any other is read from the payload's `vargas` block, and one the payload does
  // not hold is a plain sentence saying why, never the birth chart in its place.
  import type { VedicPayload } from '@seshatlas/core';
  import { vedicDivisionBoxes } from '@seshatlas/core/chartviz';
  import { chartLang, chartT } from './language.js';
  import SceneFigure from './SceneFigure.svelte';
  import { vedicInput, vedicScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';
  import {
    boxKey,
    divisionLabel,
    northBox,
    northShape,
    regionsOf,
    regionText,
    type VedicDensity,
    type VedicDivision,
    type VedicLayout,
    vedicNavigate,
  } from './vedic-figure.js';

  let {
    payload,
    layout,
    density,
    division = 'd1',
    graha,
    tableId,
    birthHref,
  }: {
    payload: VedicPayload;
    layout: VedicLayout;
    density: VedicDensity;
    /** The division drawn: `d1` (the birth chart, the default) or one of the `vargas` block. */
    division?: VedicDivision;
    /** The name of a graha in the chart language: the word the table's first column uses. */
    graha: (id: string) => string;
    /** The id of the table twin (the grahas table): the skip link leads there. */
    tableId: string;
    /** Where the birth place is edited: offered where North has no Ascendant for want of it. */
    birthHref?: string | undefined;
  } = $props();
  const t = chartT();
  const chartLanguage = chartLang();

  const style = $derived(chartStyle('vedic', chartLanguage()));
  const drawn = $derived(vedicDivisionBoxes(payload, division));
  const scene = $derived(vedicScene(payload, t, layout, density, style, division));
  const input = $derived(vedicInput(payload, layout, division));
  /** The sentence of a division the payload does not hold, by its reason (the same words as the file's refusal says in the dialog). */
  const STATE = {
    block_off: 'charts.vd.division.off',
    not_in_pack: 'charts.vd.notInPack.vargas',
    not_held: 'charts.vd.division.notHeld',
    unreadable: 'charts.failed',
  } as const;
  /** `Division D9, Navamsa`: the line the file draws under the frame, said first in the caption too. */
  const divisionLine = $derived(
    drawn.status === 'ok' && drawn.division
      ? `${t('charts.vd.fig.division')} ${divisionLabel(division, drawn.division.name)}`
      : '',
  );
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
    `${divisionLine ? `${divisionLine}. ` : ''}${t(
      layout === 'north'
        ? density === 'glyphs'
          ? 'charts.vd.fig.northDescPlain'
          : 'charts.vd.fig.northDesc'
        : hasAsc && density !== 'glyphs'
          ? 'charts.vd.fig.southDesc'
          : 'charts.vd.fig.southDescNoAsc',
    )}`,
  );
  // Under the equal houses a graha's house can differ from the house of its sign: the picture is by sign, and says so. (A division has no
  // house of its own in the payload: its boxes are whole signs from its own Ascendant, so there is nothing to say.)
  const bySign = $derived(
    layout === 'north' && division === 'd1' && payload.options.house_system === 'equal'
      ? t('charts.vd.fig.bySign')
      : undefined,
  );
  /** The place is missing (not withheld by a gate, which only a file meets): the one case the link to add it is for. */
  const placeMissing = $derived(
    payload.lagna.status !== 'ok' && payload.lagna.reason === 'location_required',
  );
  let pinned = $state<string | null>(null);
</script>

<div class="vsq">
  {#if scene}
    <!-- Remounted for each layout: the pinned box and the remembered layers belong to one picture (`storageKey` per kind). -->
    {#key `${layout}.${division}`}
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
  {:else if drawn.status === 'unavailable'}
    <p class="note" role="note">{t(STATE[drawn.reason])}</p>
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

<script lang="ts">
  // The pictures of the Feng Shui chart (MM.D, wave 1): the compass of the Eight Mansions (eight sectors with one mansion name each, the
  // Kua number, the trigram and the group in the centre) and the Flying Stars plate (the nine palaces of the Lo Shu square: the base,
  // mountain and water star of each, or one star to a cell for the annual and monthly plates). Each is drawn only where the chart holds
  // what it needs, and drawn by core (the words are core's own table, the one a saved file is written with) and made interactive by
  // SceneFigure: the cells are the marks, in reading order, each with the text of its row in the tables beneath (the table twin), one tab
  // stop, arrows by position. South is at the top unless North is chosen; the choice is remembered on this device. Nothing tells one name
  // or one palace from another by hue or weight, and nothing says what a direction, a mansion or a star means (P2).
  // The third figure (MM.D, wave 3) is the ring of the 24 mountains with the facing and the sitting mountain marked, after the plate (its own
  // component, FengShuiFacing.svelte); it shares the Detail and the end at the top, and a typed state is a note there, never a half ring.
  import type { FengShuiPayload } from '@seshatlas/core';
  import {
    fengShuiFacingOf,
    fengShuiMansionsNavigate,
    fengShuiPlateNavigate,
    fengShuiPlateOf,
    fengShuiWords,
  } from '@seshatlas/core/chartviz';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import FengShuiFacing from './FengShuiFacing.svelte';
  import {
    effectivePlate,
    FENG_SHUI_VIEW_ORIENTATIONS,
    type FengShuiOrientation,
    type FengShuiPlateChoice,
    mansionsMarks,
    notesOf,
    plateMarks,
    platesOf,
  } from './feng-shui-figure.js';
  import { chartLang, chartT } from './language.js';
  import { pictureState } from './picture-state.svelte.js';
  import SceneFigure from './SceneFigure.svelte';
  import { fengShuiMansionsScene, fengShuiPlateScene } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';

  let {
    payload,
    density = $bindable('labelled'),
    orientation = $bindable('south_up'),
    plate = $bindable('natal'),
    tableIds,
    settingsHref,
    print = false,
    ondensity,
    onorientation,
    onplate,
  }: {
    payload: FengShuiPayload;
    density?: CycleDensity;
    orientation?: FengShuiOrientation;
    /** The plate asked for; the natal one is drawn when the chart does not hold it. */
    plate?: FengShuiPlateChoice;
    /** The ids the skip links lead to: the Kua section (the compass), the flying stars and the annual section (the plate). */
    tableIds: { kua: string; flying: string; annual: string };
    /** Where the year or date of the annual plate is typed. */
    settingsHref?: string | undefined;
    /** The print view: both figures, no controls, no (i). */
    print?: boolean;
    ondensity?: (v: CycleDensity) => void;
    onorientation?: (v: FengShuiOrientation) => void;
    onplate?: (v: FengShuiPlateChoice) => void;
  } = $props();
  const t = chartT();
  const lang = chartLang();

  const style = $derived(chartStyle('cycles', lang()));
  const words = $derived(fengShuiWords(lang()).scene);
  const palette = $derived(style?.palette ?? null);

  // ---- the compass ----
  const mansions = $derived(fengShuiMansionsScene(payload, lang(), density, orientation, style));
  const mansionMarks = $derived(mansions ? mansionsMarks(mansions, orientation) : []);
  const mansionKeys = $derived(fengShuiMansionsNavigate(orientation));
  const mansionNotes = $derived(mansions ? notesOf(mansions) : []);

  // ---- the plate: the plates the chart holds, and the one drawn ----
  const plateInput = $derived(fengShuiPlateOf(payload, lang()));
  const held = $derived(platesOf(plateInput));
  const drawn = $derived(effectivePlate(plate, held));
  const plateScene = $derived(
    drawn ? fengShuiPlateScene(payload, lang(), density, orientation, drawn, style) : null,
  );
  const plateCells = $derived(plateScene && plateInput ? plateMarks(plateScene, plateInput) : []);
  const plateKeys = $derived(fengShuiPlateNavigate(plateInput?.palaces ?? [], orientation));
  const plateNotes = $derived(plateScene ? notesOf(plateScene) : []);
  const plateCaption = $derived(
    drawn === 'annual'
      ? words.annualDesc
      : drawn === 'monthly'
        ? words.monthlyDesc
        : words.plateDesc,
  );
  const plateTable = $derived(drawn === 'natal' ? tableIds.flying : tableIds.annual);
  /** The switch is for a chart that holds more than one plate; the note is for one that holds only the flying stars. */
  const annual = $derived(payload.annual);
  const askForTarget = $derived(
    held.length === 1 &&
      drawn === 'natal' &&
      annual.status === 'unavailable' &&
      annual.reason === 'target_required',
  );

  // ---- the facing: the ring of the 24 mountains, its own component; a typed state is a note there, never a half ring ----
  const facingInput = $derived(fengShuiFacingOf(payload, lang()));
  const facingDrawn = $derived(facingInput?.kind === 'ring');

  let pinnedMansions = $state<string | null>(null);
  let pinnedPlate = $state<string | null>(null);

  // What the pictures show now, for "Save as a picture" (the dialog opens on the first figure drawn).
  const picture = pictureState();
  $effect(() => {
    if (picture && !print)
      picture.fengshui = {
        density,
        orientation,
        plate: drawn ?? 'natal',
        kind: mansions
          ? 'fengshui-mansions'
          : plateScene
            ? 'fengshui-plate'
            : facingDrawn
              ? 'fengshui-facing'
              : 'fengshui-mansions',
      };
  });
  $effect(() => () => {
    if (picture) picture.fengshui = null;
  });

  const DETAIL_LABEL = {
    glyphs: 'charts.fs.pic.detail.glyphs',
    labelled: 'charts.fs.pic.detail.labelled',
    full: 'charts.fs.pic.detail.full',
  } as const satisfies Record<CycleDensity, MessageKey>;
  const ORIENTATION_LABEL = {
    south_up: 'charts.fs.pic.orientation.south_up',
    north_up: 'charts.fs.pic.orientation.north_up',
  } as const satisfies Record<FengShuiOrientation, MessageKey>;
  const PLATE_LABEL = {
    natal: 'charts.fs.pic.plate.natal',
    annual: 'charts.fs.pic.plate.annual',
    monthly: 'charts.fs.pic.plate.monthly',
  } as const satisfies Record<FengShuiPlateChoice, MessageKey>;
</script>

{#snippet notes(lines: readonly string[])}
  {#if lines.length}
    <ul class="lines">
      {#each lines as line (line)}<li>{line}</li>{/each}
    </ul>
  {/if}
{/snippet}

<div class="fsp">
  {#if !print}
    <div class="controls">
      <Segmented
        size="sm"
        label={t('charts.fs.pic.detail')}
        options={CYCLE_DENSITIES.map((value) => ({ value, label: t(DETAIL_LABEL[value]) }))}
        bind:value={density}
        onchange={(v) => ondensity?.(v)}
      />
      <Segmented
        size="sm"
        label={t('charts.fs.pic.orientation')}
        options={FENG_SHUI_VIEW_ORIENTATIONS.map((value) => ({
          value,
          label: t(ORIENTATION_LABEL[value]),
        }))}
        bind:value={orientation}
        onchange={(v) => onorientation?.(v)}
      />
    </div>
  {/if}
  {#if mansions}
    <SceneFigure
      scene={mansions}
      {palette}
      caption={density === 'glyphs' ? words.mansionsDescGlyphs : words.mansionsDesc}
      tableId={tableIds.kua}
      marks={mansionMarks}
      navigate={mansionKeys}
      storageKey="fengshui-mansions"
      bind:pinned={pinnedMansions}
    >
      {#snippet below()}{@render notes(mansionNotes)}{/snippet}
    </SceneFigure>
  {/if}
  {#if plateScene}
    {#if !print && held.length > 1}
      <div class="controls">
        <Segmented
          size="sm"
          label={t('charts.fs.pic.plate')}
          options={held.map((value) => ({ value, label: t(PLATE_LABEL[value]) }))}
          bind:value={plate}
          onchange={(v) => onplate?.(v)}
        />
      </div>
    {/if}
    <SceneFigure
      scene={plateScene}
      {palette}
      caption={plateCaption}
      tableId={plateTable}
      marks={plateCells}
      navigate={plateKeys}
      storageKey="fengshui-plate"
      bind:pinned={pinnedPlate}
    >
      {#snippet below()}{@render notes(plateNotes)}{/snippet}
    </SceneFigure>
    {#if !print && askForTarget}
      <p class="note">
        {t('charts.fs.pic.noAnnual')}
        {#if settingsHref}<a href={settingsHref}>{t('charts.fix.settings')}</a>{/if}
      </p>
    {/if}
  {/if}
  <FengShuiFacing input={facingInput} {density} {orientation} />
  {#if !mansions && !plateScene && !facingDrawn}
    <p class="note">{t('charts.fs.pic.none')}</p>
  {/if}
</div>

<style>
  .fsp {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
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
  .lines {
    margin: 0;
    padding-left: var(--sp-5);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .note a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
</style>

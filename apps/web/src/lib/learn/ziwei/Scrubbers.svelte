<script lang="ts">
  // One scrubber per unit (plan 5.2): a native range with a typed twin, step buttons and, on the one that is the chosen step size, a Play
  // button. The lists come from the server with their own start and end, so a month of a leap year or an unequal 节 month needs no
  // arithmetic here. A lower list lies inside the unit chosen above it. Keys: Left and Right move one unit, Page Up and Page Down move the
  // unit one list up, Home and End go to the ends. 流分 and 流秒 (extension on) are two more scrubbers of 12 slices; the note that they are
  // not in common use stays on their rows.
  import { type MessageKey, t } from '../../i18n/index.svelte.js';
  import AxisSlider from '../AxisSlider.svelte';
  import { type AnyUnit, LEVEL_UNIT, LEVELS, type Level, unitFromKey, unitKey } from './axes.js';
  import type { ZiweiLab } from './lab.svelte.js';
  import { unitText } from './units-text.js';

  let { lab, helpId }: { lab: ZiweiLab; helpId: string } = $props();

  const chain = $derived(lab.chain);
  const shown = $derived(LEVELS.filter((l) => chain.lists[l] !== undefined));
  const NAME: Record<Level, MessageKey> = {
    decadal: 'learn.zw.scrub.decadal',
    yearly: 'learn.zw.scrub.yearly',
    monthly: 'learn.zw.scrub.monthly',
    daily: 'learn.zw.scrub.daily',
    hourly: 'learn.zw.scrub.hourly',
  };
  const STEP: Record<Level, MessageKey> = {
    decadal: 'learn.zw.step.decadal',
    yearly: 'learn.zw.step.yearly',
    monthly: 'learn.zw.step.monthly',
    daily: 'learn.zw.step.daily',
    hourly: 'learn.zw.step.hourly',
  };
  const unitsOf = (l: Level) => (chain.lists[l] ?? []) as readonly AnyUnit[];

  /** Page Up and Page Down move the unit one list up (the kit's slider would jump by its own page step). */
  function pageKeys(e: KeyboardEvent, level: Level) {
    if ((e.key !== 'PageUp' && e.key !== 'PageDown') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (LEVELS.indexOf(level) === 0) return;
    e.preventDefault();
    e.stopPropagation();
    lab.scene.grab();
    lab.selectParent(level, e.key === 'PageUp' ? 1 : -1);
  }

  const slices = $derived(lab.slices);
  const sliceLayers = $derived(
    (['liu_fen', 'liu_miao'] as const).filter(
      (id) =>
        lab.extension &&
        (id === 'liu_fen' || lab.unit === 'slice50s') &&
        slices?.some((s) => s.layer === id),
    ),
  );
  const sliceName = (id: 'liu_fen' | 'liu_miao') =>
    t(id === 'liu_fen' ? 'learn.zw.layer.liu_fen.name' : 'learn.zw.layer.liu_miao.name');
  const clockPart = (reading: string) => reading.slice(11, 19);
</script>

<div
  class="scrubbers"
  role="group"
  aria-label={t('learn.zw.scrub.group')}
  aria-busy={chain.missing !== undefined}
>
  {#each shown as level (level)}
    {@const units = unitsOf(level)}
    {@const at = chain.selected[level] ?? 0}
    {#if units.length > 0}
      <!-- svelte-ignore a11y_no_static_element_interactions (the keydown is a capture-phase hook for Page Up and Page Down of the slider inside) -->
      <div class="scrub" data-level={level} onkeydowncapture={(e) => pageKeys(e, level)}>
        <AxisSlider
          name={t(NAME[level])}
          value={at}
          min={0}
          max={units.length - 1}
          step={1}
          pageStep={1}
          stepText={t(STEP[level])}
          pageText={t('learn.zw.page')}
          format={(v) => {
            const u = units[v];
            return u ? unitKey(level, u) : '';
          }}
          parse={(text) => unitFromKey(level, units, text)}
          valueText={(v) => {
            const u = units[v];
            return u ? unitText(t, level, u) : '';
          }}
          playable={LEVEL_UNIT[level] === lab.unit}
          playing={lab.playing === level}
          help={false}
          describedby={helpId}
          onchange={(v) => lab.select(level, v)}
          ongrab={() => lab.scene.grab()}
          onplaychange={(p) => lab.setPlaying(p ? level : undefined)}
        />
        <p class="what">{units[at] ? unitText(t, level, units[at]) : ''}</p>
      </div>
    {/if}
  {/each}
  {#each sliceLayers as id (id)}
    {@const s = slices?.find((x) => x.layer === id)}
    {#if s}
      <div class="scrub" data-level={id}>
        <AxisSlider
          name={sliceName(id)}
          value={s.ordinal}
          min={0}
          max={s.count - 1}
          step={1}
          pageStep={1}
          stepText={t('learn.zw.step.slice')}
          pageText={t('learn.zw.step.slice')}
          format={(v) => String(v + 1)}
          parse={(text) => {
            const n = Number(text.trim());
            return Number.isInteger(n) ? n - 1 : undefined;
          }}
          valueText={(v) =>
            t('learn.zw.unit.slice', { n: v + 1, count: s.count, from: clockPart(s.from), to: clockPart(s.to), branch: s.branch })}
          playable={(id === 'liu_fen' && lab.unit === 'slice10m') || (id === 'liu_miao' && lab.unit === 'slice50s')}
          playing={lab.playing === id}
          help={false}
          describedby={helpId}
          onchange={(v) => lab.selectSlice(id, v)}
          ongrab={() => lab.scene.grab()}
          onplaychange={(p) => lab.setPlaying(p ? id : undefined)}
        />
        <p class="what">
          {t('learn.zw.unit.slice', { n: s.ordinal + 1, count: s.count, from: clockPart(s.from), to: clockPart(s.to), branch: s.branch })}
        </p>
        <p class="note" role="note">{t('learn.gran.extensionNote')}</p>
      </div>
    {/if}
  {/each}
</div>

<style>
  .scrubbers {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
    gap: var(--sp-3) var(--sp-5);
    min-width: 0;
  }
  .scrub {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    min-width: 0;
    padding-block-end: var(--sp-2);
    border-bottom: 1px solid var(--c-line);
  }
  .what,
  .note {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .note {
    border-inline-start: 3px solid var(--c-line-strong);
    padding-inline-start: var(--sp-2);
  }
</style>

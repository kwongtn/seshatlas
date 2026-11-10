<script lang="ts">
  // One scrubber per unit (plan 5.2): a native range with a typed twin, step buttons and, on the one that is the chosen step size, a Play
  // button. The lists come from the server's items with their own start and end, so an unequal 节 month or a 立春 year boundary needs no
  // arithmetic here. A lower list lies inside the unit chosen above it. Keys: Left and Right move one unit, Page Up and Page Down move the
  // unit one list up, Home and End go to the ends. The list ends at 流时: 八字 has nothing finer (plan 5.4).
  import { type MessageKey, t } from '../../i18n/index.svelte.js';
  import AxisSlider from '../AxisSlider.svelte';
  import type { BaziLab } from './lab.svelte.js';
  import { LEVEL_STEP, LEVELS, type Level } from './spans.js';
  import { unitFromKey, unitKey, unitText } from './units-text.js';

  let { lab, helpId }: { lab: BaziLab; helpId: string } = $props();

  const chain = $derived(lab.chain);
  const tz = $derived(lab.asOfTz);
  const shown = $derived(LEVELS.filter((l) => chain.lists[l] !== undefined));
  const NAME: Record<Level, MessageKey> = {
    dayun: 'learn.bz.scrub.dayun',
    liunian: 'learn.bz.scrub.liunian',
    liuyue: 'learn.bz.scrub.liuyue',
    liuri: 'learn.bz.scrub.liuri',
    liushi: 'learn.bz.scrub.liushi',
  };
  const STEP: Record<Level, MessageKey> = {
    dayun: 'learn.bz.step.dayun',
    liunian: 'learn.bz.step.liunian',
    liuyue: 'learn.bz.step.liuyue',
    liuri: 'learn.bz.step.liuri',
    liushi: 'learn.bz.step.liushi',
  };

  /** Page Up and Page Down move the unit one list up (the kit's slider would jump by its own page step). */
  function pageKeys(e: KeyboardEvent, level: Level) {
    if ((e.key !== 'PageUp' && e.key !== 'PageDown') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (LEVELS.indexOf(level) === 0) return;
    e.preventDefault();
    e.stopPropagation();
    lab.scene.grab();
    lab.selectParent(level, e.key === 'PageUp' ? 1 : -1);
  }
</script>

<div
  class="scrubbers"
  role="group"
  aria-label={t('learn.bz.scrub.group')}
  aria-busy={chain.missing !== undefined}
>
  {#each shown as level (level)}
    {@const units = chain.lists[level] ?? []}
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
          pageText={t('learn.bz.page')}
          format={(v) => {
            const u = units[v];
            return u ? unitKey(level, u, tz, t('learn.bz.unit.beforeKey')) : '';
          }}
          parse={(text) => unitFromKey(level, units, text, tz, t('learn.bz.unit.beforeKey'))}
          valueText={(v) => {
            const u = units[v];
            return u ? unitText(t, level, u, tz) : '';
          }}
          playable={LEVEL_STEP[level] === lab.unit}
          playing={lab.playing === level}
          help={false}
          describedby={helpId}
          onchange={(v) => lab.select(level, v)}
          ongrab={() => lab.scene.grab()}
          onplaychange={(p) => lab.setPlaying(p ? level : undefined)}
        />
        <p class="what">{units[at] ? unitText(t, level, units[at], tz) : ''}</p>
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
  .what {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>

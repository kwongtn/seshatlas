<script lang="ts">
  // The wheel of the Western lab. While a control is held, or a jump is being eased, it is a bare `SceneSvg` inside an `aria-hidden`
  // wrapper (ADR-0089 row A6: no marks, chips or legend to rebuild, no title or description to repeat per frame); the readout beside it
  // is the text alternative. At rest it is the full labelled `ChartWheel` (the figure with its caption, marks and keys). Aspect lines
  // that enter or leave fade (lab-local, skipped under reduced motion), and every line is drawn by its tightness.
  import {
    DEFAULT_WESTERN_LAYERS,
    WESTERN_LAYERS,
    type WesternLayer,
  } from '@seshatlas/core/chartviz';
  import { untrack } from 'svelte';
  import ChartWheel from '../../charts/ChartWheel.svelte';
  import { readLayerChoice } from '../../charts/figure.js';
  import { chartLang, chartT } from '../../charts/language.js';
  import SceneSvg from '../../charts/SceneSvg.svelte';
  import { westernScene } from '../../charts/scene-words.js';
  import { chartStyle } from '../../charts/style.svelte.js';
  import { t } from '../../i18n/index.svelte.js';
  import { copyLeaving, runFades } from './fade.js';
  import type { WesternLab } from './lab.svelte.js';
  import { aspectKey } from './readout.js';
  import { tightenAspects } from './wheel-aspects.js';

  let { lab, tableId }: { lab: WesternLab; tableId: string } = $props();
  const tc = chartT();
  const lang = chartLang();

  const payload = $derived(lab.wheel?.payload);
  /**
   * The ghost costs 56 more scene nodes a frame (ADR-0093). Whether it is drawn WHILE a control is held is decided by measurement, not
   * by feeling (`e2e/tests/m85-perf.spec.ts`, 4x CPU, 120 frames, ADR-0095): true when the bar is met with it on.
   */
  const GHOST_WHILE_HELD = true;
  const reference = $derived(
    lab.ghostOn && (GHOST_WHILE_HELD || !lab.moving) ? lab.committed?.frame.payload : undefined,
  );
  const style = $derived(chartStyle('western', lang()));
  // The layers the person switched on the full figure (remembered on this device) are the layers of the bare picture too.
  const chosen = readLayerChoice('western');
  const layers = Object.fromEntries(
    WESTERN_LAYERS.map((k) => [k, chosen[k] ?? DEFAULT_WESTERN_LAYERS[k]]),
  ) as Record<WesternLayer, boolean>;
  const bare = $derived.by(() => {
    if (!payload || !lab.moving) return null;
    const scene = westernScene(payload, tc, lang(), 'labelled', layers, style, reference);
    return scene ? tightenAspects(scene, payload) : null;
  });

  // ---- the fade of aspect lines that enter or leave
  let host = $state<HTMLElement>();
  const svg = () => host?.querySelector('svg.scene') ?? null;
  const keysOf = (p: typeof payload) =>
    p?.natal?.status === 'ok' ? p.natal.aspects.map((a) => `western.aspect.${aspectKey(a)}`) : [];
  let before: { keys: string[]; moving: boolean } | undefined;
  let leaving: Element[] = [];
  let entering: string[] = [];
  $effect.pre(() => {
    const p = payload;
    const moving = lab.moving;
    untrack(() => {
      const keys = keysOf(p);
      leaving = [];
      entering = [];
      if (before && before.moving === moving && !lab.motion.reduced) {
        const was = new Set(before.keys);
        const is = new Set(keys);
        entering = keys.filter((k) => !was.has(k));
        leaving = copyLeaving(
          svg(),
          before.keys.filter((k) => !is.has(k)),
        );
      }
      before = { keys, moving };
    });
  });
  $effect(() => {
    void payload;
    void lab.moving;
    untrack(() => {
      runFades(svg(), leaving, entering);
      leaving = [];
      entering = [];
    });
  });

  // The space of the full figure is kept while the bare picture is drawn, so the controls beside or under it do not move under a hand.
  let fullHeight = $state(0);
  $effect(() => {
    if (!lab.moving && payload) fullHeight = untrack(() => host?.offsetHeight ?? 0);
  });
</script>

<div class="wheel" bind:this={host} style:min-height={lab.moving && fullHeight ? `${fullHeight}px` : undefined}>
  {#if !payload}
    <p class="empty" role="status">{lab.loading ? t('learn.west.loading') : t('learn.west.empty')}</p>
  {:else if lab.moving}
    {#if bare}
      <div class="bare" aria-hidden="true">
        <SceneSvg scene={bare} palette={style?.palette ?? null} decorative />
      </div>
    {/if}
    <p class="scrub">{t('learn.west.scrub')}</p>
  {:else}
    <ChartWheel
      {payload}
      {reference}
      showGhost={lab.ghostOn}
      transformScene={(s) => tightenAspects(s, payload)}
      {tableId}
    />
  {/if}
</div>

<style>
  .wheel {
    min-width: 0;
  }
  .bare {
    max-width: 34rem;
    margin-inline: auto;
  }
  .scrub,
  .empty {
    margin-block-start: var(--sp-2);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>

<script lang="ts">
  // The 24 solar terms (节气) as a ring in the lunar block (MM.D, screen only): the names of the 八字 sky ring's own list in order from 立春
  // at the top, the current term on a filled disc and the next one on an outlined disc (a stroke, not a hue), the current term and the
  // next in words in the middle, and the ganzhi as a line of words beside it. Plain SVG from the payload (`solarTermRing`), no scene, no
  // Save, no export, no print view. The picture is one labelled image; the table twin is the hidden list of the 24 and the block's own
  // list (which keeps the dates). A term name that is not in the list of 24 draws no ring and says so. Nothing says what a term means (P2).
  import { type LunarPayload, solarTermEn } from '@seshatlas/core';
  import Hint from '../help/Hint.svelte';
  import { i18n, type MessageKey, t, zhText as zh, zhLang } from '../i18n/index.svelte.js';
  import { solarTermRing } from './solar-terms.js';

  let { lunar }: { lunar: LunarPayload } = $props();
  const ring = $derived(solarTermRing(lunar.solar_term.current.name, lunar.solar_term.next.name));
  // The English gloss of a term (as the 八字 tab prints it beside the characters) in an English interface only.
  const gloss = (name: string) => (i18n.locale.startsWith('zh') ? undefined : solarTermEn(name));
  const words = (name: string) => {
    const g = gloss(name);
    return g ? `${zh(name)} (${g})` : zh(name);
  };
  // The converter reads 丑 as 醜 (ugly); in a ganzhi it is only ever the branch 丑 (as the 八字 tab does).
  const pillar = (s: string) => zh(s).replaceAll('醜', '丑');
  const GANZHI = [
    ['charts.bz.year', 'year'],
    ['charts.bz.month', 'month'],
    ['charts.bz.day', 'day'],
    ['charts.bz.hour', 'hour'],
  ] as const satisfies readonly [MessageKey, keyof LunarPayload['ganzhi']][];
</script>

<div class="strip">
  <p class="cap">{t('sky.termRing.caption')} <Hint term="bazi-concept:节气" subject="chart" /></p>
  {#if ring}
    <div class="row">
      <svg
        class="fig"
        viewBox="-120 -120 240 240"
        role="img"
        aria-label={t('sky.termRing.label', { current: words(lunar.solar_term.current.name), next: words(lunar.solar_term.next.name) })}
      >
        <circle class="rim" r="74" />
        {#each ring.terms as k (k.name)}
          <line class="tick" x1={k.tick.x1} y1={k.tick.y1} x2={k.tick.x2} y2={k.tick.y2} />
          {#if k.mark}<circle class="disc {k.mark}" cx={k.label.x} cy={k.label.y} r="11.5" />{/if}
          <text class="name {k.mark ?? ''}" x={k.label.x} y={k.label.y} dy="0.35em" lang={zhLang()}>{zh(k.name)}</text>
        {/each}
        <text class="small" x="0" y="-22">{t('sky.ring.current')}</text>
        <text class="now" x="0" y="2" dy="0.35em" lang={zhLang()}>{zh(lunar.solar_term.current.name)}</text>
        {#if gloss(lunar.solar_term.current.name)}<text class="small" x="0" y="20">{gloss(lunar.solar_term.current.name)}</text>{/if}
        <text class="small" x="0" y="40" lang={zhLang()}>{t('sky.termRing.next', { name: zh(lunar.solar_term.next.name) })}</text>
      </svg>
      <ul class="gz" aria-hidden="true">
        {#each GANZHI as [label, part] (part)}
          <li><span class="k">{t(label)}</span> <span lang={zhLang()}>{pillar(lunar.ganzhi[part])}</span></li>
        {/each}
      </ul>
    </div>
    <ol class="visually-hidden" aria-label={t('sky.termRing.list')}>
      {#each ring.terms as k (k.name)}
        <li><span lang={zhLang()}>{zh(k.name)}</span>{gloss(k.name) ? ` (${gloss(k.name)})` : ''}{k.mark ? ` · ${t(k.mark === 'current' ? 'sky.ring.current' : 'sky.ring.next')}` : ''}</li>
      {/each}
    </ol>
  {:else}
    <p class="meta">{t('sky.termRing.unknown')}</p>
  {/if}
</div>

<style>
  .strip {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .cap {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3) var(--sp-5);
  }
  .fig {
    flex: none;
    width: min(100%, 17rem);
    height: auto;
  }
  .rim {
    fill: none;
    stroke: var(--c-line-strong);
    stroke-width: 1;
  }
  .tick {
    stroke: var(--c-line-strong);
    stroke-width: 1;
  }
  .name {
    fill: var(--c-ink-muted);
    font-size: 11px;
    text-anchor: middle;
  }
  /* The current term: a filled disc with the page colour on it. The next: an outline. */
  .disc {
    fill: none;
    stroke: var(--c-ink);
    stroke-width: 1.5;
  }
  .disc.current {
    fill: var(--c-ink);
  }
  .name.current {
    fill: var(--c-paper);
    font-weight: 700;
  }
  .name.next {
    fill: var(--c-ink);
    font-weight: 700;
  }
  .now {
    fill: var(--c-ink);
    font-size: 22px;
    font-weight: 700;
    text-anchor: middle;
  }
  .small {
    fill: var(--c-ink-muted);
    font-size: 10px;
    text-anchor: middle;
  }
  .gz {
    display: grid;
    gap: var(--sp-1);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-sm);
  }
  .k {
    color: var(--c-ink-muted);
  }
  .meta {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  @media (forced-colors: active) {
    .rim,
    .tick,
    .disc {
      stroke: CanvasText;
    }
    .disc.current,
    .now,
    .name.next {
      fill: CanvasText;
    }
    .name.current {
      fill: Canvas;
    }
  }
</style>

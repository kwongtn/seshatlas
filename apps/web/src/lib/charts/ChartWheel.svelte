<script lang="ts">
  // A drawing of the natal chart from the same numbers as the tables: the signs, the twelve houses, the
  // planets and points at their longitudes, and the aspect lines. The picture is a core Scene (ADR-0064,
  // `buildWesternScene`) drawn by SceneSvg, and it only shows calculations; the SVG is hidden from assistive
  // technology because the tables below the chart hold every number. Without houses (no birth place) it is a
  // planets-only wheel: 0 degrees Aries at 9 o'clock, no house spokes, numbers or angle marks.
  // `minimal` is the scene's `glyphs` density: symbols instead of names; the geometry and the label layout stay the same.
  import { type WesternPayload, ZODIAC_SIGNS } from '@seshatlas/core';
  import {
    ASPECT_STYLE,
    type AspectKind,
    aspectKind,
    buildWesternScene,
    MAJOR_ASPECTS,
    TONE_VAR,
    type WesternStrings,
    walkNodes,
  } from '@seshatlas/core/chartviz';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { aspectName, bodyName } from './labels.js';
  import { chartLang, chartT } from './language.js';
  import SceneSvg from './SceneSvg.svelte';

  let { payload, minimal = false }: { payload: WesternPayload; minimal?: boolean } = $props();
  const uid = $props.id();
  const t = chartT();
  const lang = chartLang();

  type AspectLook = (typeof ASPECT_STYLE)[AspectKind];
  /** A legend sample is drawn from the same style the scene's aspect lines use, so the two cannot drift. */
  const mark = (s: AspectLook) => ({
    fill: 'none',
    stroke: `var(${TONE_VAR[s.tone]})`,
    'stroke-width': s.width,
    'stroke-dasharray': s.dash?.join(' '),
    'stroke-linecap': s.cap === 'round' ? ('round' as const) : undefined,
  });

  const strings = $derived<WesternStrings>({
    title: t('charts.wheel.title'),
    desc: t('charts.wheel.desc'),
    asc: t('charts.wheel.asc'),
    mc: t('charts.wheel.mc'),
    retrograde: t('charts.wheel.retro'),
    signs: Object.fromEntries(
      ZODIAC_SIGNS.map((s) => [s, t(`charts.wheel.sign.${s}` as MessageKey)]),
    ) as WesternStrings['signs'],
  });

  const scene = $derived.by(() => {
    const natal = payload.natal;
    if (natal?.status !== 'ok') return null;
    const l = lang();
    // The scene takes the finished name in the chart language (a Traditional rendering of a Simplified name included).
    const bodies = Object.fromEntries(
      natal.bodies.map((b) => [b.body, { [l]: bodyName(payload.labels, b.body, l) }]),
    );
    return buildWesternScene(
      { ...payload, labels: { ...payload.labels, bodies } },
      { strings, density: minimal ? 'glyphs' : 'labelled', language: l },
    );
  });

  const hasHouses = $derived(scene?.layers.some((l) => l.name === 'houses') ?? false);
  const caption = $derived<MessageKey>(
    !hasHouses
      ? 'charts.wheel.captionNoHouses'
      : minimal
        ? 'charts.wheel.captionMinimal'
        : 'charts.wheel.caption',
  );

  // The legend lists the aspects the scene draws (`western.aspect.<a>.<aspect>.<b>`), majors first in their usual order.
  // shortcut: an aspect id with a dot in it would be skipped; pack ids are plain words, widen the key if one needs it.
  const legend = $derived.by(() => {
    if (!scene) return [];
    const used = [
      ...new Set(
        [...walkNodes(scene.layers)]
          .filter((n) => n.role === 'aspect')
          .map((n) => n.key.split('.'))
          .filter((k) => k.length === 5)
          .map((k) => k[3] as string),
      ),
    ];
    const rank = (id: string) => {
      const k = (MAJOR_ASPECTS as readonly string[]).indexOf(id);
      return k < 0 ? MAJOR_ASPECTS.length : k;
    };
    return used
      .map((id, i) => ({ id, i }))
      .sort((x, y) => rank(x.id) - rank(y.id) || x.i - y.i)
      .map(({ id }) => ({
        id,
        style: ASPECT_STYLE[aspectKind(id)],
        name: aspectName(payload.labels, id, lang()),
      }));
  });
</script>

{#snippet sample(style: AspectLook)}
  <svg class="sample" viewBox="0 0 36 12" aria-hidden="true" focusable="false">
    {#if style.shape === 'ring'}
      <circle class="asp" cx="18" cy="6" r="3.5" {...mark(style)} />
    {:else}
      <line class="asp" x1="2" y1="6" x2="34" y2="6" {...mark(style)} />
    {/if}
  </svg>
{/snippet}

{#if scene}
  <figure class="wheel">
    <SceneSvg {scene} decorative />
    {#if legend.length}
      <p class="legend-title" id="{uid}-legend">{t('charts.wheel.legend')}</p>
      <ul class="legend" aria-labelledby="{uid}-legend">
        {#each legend as l (l.id)}
          <li>{@render sample(l.style)}<span>{l.name}</span></li>
        {/each}
      </ul>
    {/if}
    <figcaption>{t(caption)}</figcaption>
  </figure>
{/if}

<style>
  .wheel {
    margin: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .wheel > :global(svg) {
    max-width: 34rem;
    margin-inline: auto;
  }
  .legend-title {
    margin: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-5);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-sm);
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .sample {
    flex: none;
    width: 2.25rem;
    height: auto;
  }
  figcaption {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>

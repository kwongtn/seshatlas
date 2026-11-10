<script lang="ts">
  // Draws a chart Scene (core, ADR-0064) as DOM: `{#each}` and attributes only, no raw HTML insertion, never a `style`
  // attribute (the CSP allows those by hash only). A tone becomes `var(--c-...)` through core's TONE_VAR, so the
  // theme follows. Every node carries `data-key` and a DOM id of this instance's prefix plus the key, so two charts
  // can share a page. The scene's background layer is skipped: the page is the background. The same scene as a file
  // is `sceneToSvg`; a test holds the two serialisers to the same elements and text. `activeKey` and `linkedKeys`
  // put the classes `lit` and `dim` on the nodes. With `marks` (ADR-0068) the picture is interactive: an overlay
  // layer on top holds one `role="button"` group per mark (a transparent hit rectangle, the focus ring and the pin
  // ring); the events go to SceneFigure, which owns the state. Without marks it draws as before.
  import {
    type Palette,
    type Scene,
    type SceneNode,
    type Theme,
    TONE_VAR,
    type Tone,
    toneProp,
  } from '@seshatlas/core/chartviz';
  import type { Mark } from './figure.js';
  import { setPalette } from './style.svelte.js';

  type Props = {
    scene: Scene;
    /**
     * The colours of a chart style (ADR-0075), or null for the app's tokens. A tone then reads its own custom property
     * (`--t-ink`) with the token as the fallback; the properties are set from script (CSSOM, so no `style` attribute and no
     * CSP exception), as `light-dark(light, dark)` so the theme still follows, or as one theme's colour with `paletteTheme`.
     */
    palette?: Palette | null;
    paletteTheme?: Theme;
    /** A picture the tables repeat is hidden from assistive technology (a picture with marks never is). */
    decorative?: boolean;
    activeKey?: string | null;
    linkedKeys?: readonly string[];
    /** Layers hidden by a toggle (the group stays in the page with `hidden`). */
    hiddenLayers?: readonly string[];
    marks?: readonly Mark[];
    /** The one mark that is a tab stop (roving tabindex). */
    rovingKey?: string | null;
    pinnedKey?: string | null;
    onmarkfocus?: (key: string) => void;
    onmarkblur?: (key: string) => void;
    onmarkhover?: (key: string | null) => void;
    onmarkpress?: (key: string) => void;
    onmarkkeydown?: (e: KeyboardEvent, key: string) => void;
    /** A click on the picture that is not on a mark. */
    onbackground?: () => void;
  };
  let {
    scene,
    palette = null,
    paletteTheme,
    decorative = false,
    activeKey = null,
    linkedKeys = [],
    hiddenLayers = [],
    marks = [],
    rovingKey = null,
    pinnedKey = null,
    onmarkfocus,
    onmarkblur,
    onmarkhover,
    onmarkpress,
    onmarkkeydown,
    onbackground,
  }: Props = $props();
  const uid = $props.id();
  const linked = $derived(new Set(linkedKeys));
  const interactive = $derived(marks.length > 0);
  /** A switched-off layer keeps its group in the page: `hidden` for the tests and tools, `display` because an SVG group is not HTML. */
  const hide = (off: boolean): Record<string, string | boolean> =>
    off ? { hidden: true, display: 'none' } : {};

  const colour = (tone: Tone) =>
    palette ? `var(${toneProp(tone)}, var(${TONE_VAR[tone]}))` : `var(${TONE_VAR[tone]})`;
  let svg = $state<SVGSVGElement>();
  $effect(() => {
    const el = svg;
    const p = palette;
    if (!el || !p) return;
    return setPalette(el, p, paletteTheme);
  });
  /** Two decimals, like the file serialiser (-0 becomes 0). */
  const num = (x: number) => Math.round(x * 100) / 100 + 0;

  function emphasis(key: string): string[] {
    // The reference layer (ADR-0093) is a steady backdrop: it never lights or dims with a pinned mark, so it keeps its contrast.
    if (activeKey == null || key.startsWith('ghost:')) return [];
    return key === activeKey || linked.has(key) ? ['lit'] : ['dim'];
  }
  const common = (n: SceneNode) => ({
    id: `${uid}-${n.key}`,
    'data-key': n.key,
    class: [...(n.role ? [`r-${n.role}`] : []), ...emphasis(n.key)].join(' ') || undefined,
  });
  const paint = (n: Exclude<SceneNode, { type: 'g' | 'text' }>) => ({
    fill: n.fill ? colour(n.fill) : 'none',
    stroke: colour(n.tone),
    'stroke-width': num(n.width ?? 1),
    'stroke-dasharray': n.dash ? n.dash.map(num).join(' ') : undefined,
    'stroke-linecap': n.cap === 'round' ? ('round' as const) : undefined,
    'stroke-linejoin': n.type === 'path' ? ('round' as const) : undefined,
  });
</script>

{#snippet title(n: SceneNode)}{#if n.title}<title>{n.title}</title>{/if}{/snippet}

{#snippet node(n: SceneNode)}
  {#if n.type === 'g'}
    <g {...common(n)}>
      {@render title(n)}
      {#each n.children as c (c.key)}{@render node(c)}{/each}
    </g>
  {:else if n.type === 'path'}
    <path {...common(n)} d={n.d} {...paint(n)}>{@render title(n)}</path>
  {:else if n.type === 'line'}
    <line {...common(n)} x1={num(n.x1)} y1={num(n.y1)} x2={num(n.x2)} y2={num(n.y2)} {...paint(n)}
      >{@render title(n)}</line
    >
  {:else if n.type === 'circle'}
    <circle {...common(n)} cx={num(n.cx)} cy={num(n.cy)} r={num(n.r)} {...paint(n)}
      >{@render title(n)}</circle
    >
  {:else if n.type === 'rect'}
    <rect {...common(n)} x={num(n.x)} y={num(n.y)} width={num(n.w)} height={num(n.h)} {...paint(n)}
      >{@render title(n)}</rect
    >
  {:else}
    <text
      {...common(n)}
      x={num(n.x)}
      y={num(n.y)}
      dy={n.dy === undefined ? undefined : num(n.dy)}
      text-anchor={n.anchor}
      font-size={num(n.size)}
      font-weight={n.weight === 'bold' ? 'bold' : undefined}
      fill={colour(n.tone)}
      stroke={n.halo ? colour(n.halo) : undefined}
      stroke-width={n.halo ? 3 : undefined}
      stroke-linejoin={n.halo ? 'round' : undefined}
      paint-order={n.halo ? 'stroke' : undefined}
      transform={n.rotate ? `rotate(${num(n.rotate)} ${num(n.x)} ${num(n.y)})` : undefined}
      >{@render title(n)}{n.text}</text
    >
  {/if}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events (the picture's keyboard model is on the marks: Enter or Space pins, Esc clears) -->
<svg
  bind:this={svg}
  class="scene"
  class:interactive
  viewBox={scene.viewBox}
  aria-hidden={decorative && !interactive ? 'true' : undefined}
  focusable={decorative && !interactive ? 'false' : undefined}
  role={decorative && !interactive ? undefined : interactive ? 'group' : 'img'}
  aria-labelledby={decorative && !interactive
    ? undefined
    : interactive
      ? `${uid}-title`
      : `${uid}-title ${uid}-desc`}
  aria-describedby={interactive ? `${uid}-desc` : undefined}
  onclick={interactive
    ? (e) => {
        if (!(e.target as Element).closest('[data-mark]')) onbackground?.();
      }
    : undefined}
>
  <title id="{uid}-title">{scene.title}</title>
  <desc id="{uid}-desc">{scene.desc}</desc>
  {#each scene.layers as layer (layer.name)}
    {#if layer.name !== 'background'}
      {@const off = hiddenLayers.includes(layer.name)}
      <!-- A group is not an HTML element, so `hidden` alone would not hide it: `display` does. -->
      <g
        id="{uid}-layer-{layer.name}"
        data-layer={layer.name}
        aria-hidden={layer.name === 'ghost' ? 'true' : undefined}
        {...hide(off)}
      >
        {#each layer.nodes as n (n.key)}{@render node(n)}{/each}
      </g>
    {/if}
  {/each}
  {#if interactive}
    <g id="{uid}-layer-marks" data-layer="marks">
      {#each marks as m (m.key)}
        <g
          class="mark"
          role="button"
          tabindex={m.key === rovingKey ? 0 : -1}
          aria-label={m.label}
          aria-pressed={m.key === pinnedKey}
          data-mark={m.key}
          onfocus={() => onmarkfocus?.(m.key)}
          onblur={() => onmarkblur?.(m.key)}
          onpointerenter={() => onmarkhover?.(m.key)}
          onpointerleave={() => onmarkhover?.(null)}
          onclick={() => onmarkpress?.(m.key)}
          onkeydown={(e) => onmarkkeydown?.(e, m.key)}
        >
          {#if m.shape?.kind === 'line'}
            <!-- A line mark: a ring along the line when focused or pinned, and an invisible wide stroke to hit. -->
            <line class="ring" x1={num(m.shape.x1)} y1={num(m.shape.y1)} x2={num(m.shape.x2)} y2={num(m.shape.y2)} />
            <line
              class="hit-line"
              x1={num(m.shape.x1)}
              y1={num(m.shape.y1)}
              x2={num(m.shape.x2)}
              y2={num(m.shape.y2)}
              stroke-width={num(m.shape.width ?? 12)}
            />
          {:else if m.shape?.kind === 'path'}
            <path class="hit" d={m.shape.d} />
          {:else}
            <rect class="hit" x={num(m.box.x)} y={num(m.box.y)} width={num(m.box.w)} height={num(m.box.h)} />
          {/if}
        </g>
      {/each}
    </g>
  {/if}
</svg>

<style>
  .scene {
    display: block;
    width: 100%;
    height: auto;
    font-family: var(--font-sans);
  }
  /* Lit and dim: a 120 ms opacity change, none under prefers-reduced-motion. A dim group's dim children stay as dim as it. */
  .scene.interactive :global(*) {
    transition: opacity 120ms;
  }
  .dim {
    opacity: 0.4;
  }
  .dim :global(.dim) {
    opacity: 1;
  }
  /* The hit rectangle is invisible but takes the pointer; the rings are its stroke. */
  .hit {
    fill: transparent;
    stroke: none;
    pointer-events: all;
  }
  /* An aspect line: the hit is a wide transparent stroke, the ring a thin accent line on top of it while focused or pinned. */
  .hit-line {
    fill: none;
    stroke: transparent;
    stroke-linecap: round;
    pointer-events: stroke;
  }
  .ring {
    display: none;
    fill: none;
    stroke: var(--c-accent);
    stroke-width: 3.5;
    stroke-linecap: round;
    pointer-events: none;
  }
  .mark:focus-visible .ring,
  .mark[aria-pressed='true'] .ring {
    display: inline;
  }
  .mark {
    cursor: pointer;
    outline: none;
  }
  .mark:focus-visible .hit {
    stroke: var(--c-accent);
    stroke-width: 3;
  }
  .mark[aria-pressed='true'] .hit {
    stroke: var(--c-accent);
    stroke-width: 2;
    fill: color-mix(in srgb, var(--c-accent) 8%, transparent);
  }
  .mark[aria-pressed='true']:focus-visible .hit {
    stroke-width: 4;
  }
  @media (prefers-reduced-motion: reduce) {
    .scene.interactive :global(*) {
      transition: none;
    }
  }
  /* High contrast: system colours; the lit and pinned marks are Highlight, and the lines keep their shape. */
  @media (forced-colors: active) {
    .scene :is(line, path, circle, rect):not(.hit, .hit-line, .ring, [data-key$='.halo']) {
      stroke: CanvasText;
    }
    /* A halo is the picture's background under a glyph where it crosses lines: in these colours it stays the background. */
    .scene [data-key$='.halo'] {
      stroke: Canvas;
    }
    .scene text {
      fill: CanvasText;
    }
    /* Not the halo of a lit glyph: it must stay the background, or the symbol becomes a solid blob (review P5). */
    .scene .lit :is(line, path, circle):not([data-key$='.halo']),
    .mark:focus-visible .hit,
    .mark:focus-visible .ring,
    .mark[aria-pressed='true'] .hit,
    .mark[aria-pressed='true'] .ring {
      stroke: Highlight;
    }
    .dim {
      opacity: 0.45;
    }
  }
</style>

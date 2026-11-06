<script lang="ts">
  // Draws a chart Scene (core, ADR-0064) as DOM: `{#each}` and attributes only, no raw HTML insertion, never a `style`
  // attribute (the CSP allows those by hash only). A tone becomes `var(--c-...)` through core's TONE_VAR, so the
  // theme follows. Every node carries `data-key` and a DOM id of this instance's prefix plus the key, so two charts
  // can share a page. The scene's background layer is skipped: the page is the background. The same scene as a file
  // is `sceneToSvg`; a test holds the two serialisers to the same elements and text. No interaction yet (M7.1):
  // `activeKey` and `linkedKeys` only put the classes `lit` and `dim` on the nodes.
  import { type Scene, type SceneNode, TONE_VAR, type Tone } from '@seshatlas/core/chartviz';

  type Props = {
    scene: Scene;
    /** A picture the tables repeat is hidden from assistive technology (M7.1 changes the model). */
    decorative?: boolean;
    activeKey?: string | null;
    linkedKeys?: readonly string[];
  };
  let { scene, decorative = false, activeKey = null, linkedKeys = [] }: Props = $props();
  const uid = $props.id();

  const colour = (tone: Tone) => `var(${TONE_VAR[tone]})`;
  /** Two decimals, like the file serialiser (-0 becomes 0). */
  const num = (x: number) => Math.round(x * 100) / 100 + 0;

  function state(key: string): string[] {
    if (activeKey == null) return [];
    return key === activeKey || linkedKeys.includes(key) ? ['lit'] : ['dim'];
  }
  const common = (n: SceneNode) => ({
    id: `${uid}-${n.key}`,
    'data-key': n.key,
    class: [...(n.role ? [`r-${n.role}`] : []), ...state(n.key)].join(' ') || undefined,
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

<svg
  class="scene"
  viewBox={scene.viewBox}
  aria-hidden={decorative ? 'true' : undefined}
  focusable={decorative ? 'false' : undefined}
  role={decorative ? undefined : 'img'}
  aria-labelledby={decorative ? undefined : `${uid}-title ${uid}-desc`}
>
  <title id="{uid}-title">{scene.title}</title>
  <desc id="{uid}-desc">{scene.desc}</desc>
  {#each scene.layers as layer (layer.name)}
    {#if layer.name !== 'background'}
      <g id="{uid}-layer-{layer.name}" data-layer={layer.name}>
        {#each layer.nodes as n (n.key)}{@render node(n)}{/each}
      </g>
    {/if}
  {/each}
</svg>

<style>
  .scene {
    display: block;
    width: 100%;
    height: auto;
    font-family: var(--font-sans);
  }
</style>

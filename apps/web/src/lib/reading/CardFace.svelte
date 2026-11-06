<script lang="ts">
  // A card as it lay: the pack image (or a typeset face when the pack has none or it fails to load),
  // turned by its recorded rotation, or its back when laid face down.
  import type { CardView, OrientationModel } from '@seshatlas/core';
  import { faceText } from './card-text.js';
  import { visualRotation } from './orientation.js';

  interface Props {
    card: CardView | null;
    /** Shown when the card is unknown to the installed deck (e.g. a pinned version was removed). */
    fallbackName?: string | undefined;
    rotation?: number;
    model?: OrientationModel | null | undefined;
    faceDown?: boolean;
    backUrl?: string | null | undefined;
    /** Rendered width in CSS pixels; height follows the card ratio. */
    width?: number;
    thumb?: boolean;
    /** Accessible description; omit when the surrounding text already names the card. */
    alt?: string | undefined;
  }

  let {
    card,
    fallbackName,
    rotation = 0,
    model,
    faceDown = false,
    backUrl,
    width = 96,
    thumb = width <= 120,
    alt,
  }: Props = $props();

  let failed = $state<string | null>(null);
  const src = $derived(
    faceDown
      ? (backUrl ?? null)
      : thumb
        ? (card?.thumb_url ?? card?.image_url ?? null)
        : (card?.image_url ?? null),
  );
  const showImage = $derived(!!src && failed !== src);
  const turn = $derived(faceDown ? 0 : visualRotation(model ?? card?.orientation_model, rotation));
  const text = $derived(faceText(card, fallbackName ?? ''));
</script>

<span
  class="face"
  class:down={faceDown}
  class:small={width < 72}
  style:--w="{width}px"
  style:--turn="{turn}deg"
  role={alt ? 'img' : undefined}
  aria-label={alt}
  aria-hidden={alt ? undefined : 'true'}
>
  <span class="inner">
    {#if showImage && src}
      <img {src} alt="" width={width} height={Math.round((width * 600) / 346)} loading="lazy" decoding="async" onerror={() => (failed = src)} />
    {:else if faceDown}
      <span class="back"></span>
    {:else}
      <!-- A typeset face: numbers and suits as text (a symbol and a word), never colour alone. -->
      <span class="typeset {text.kind}">
        {#if text.corner}<span class="num">{text.corner}</span>{/if}
        {#if text.glyph}<span class="glyph">{text.glyph}</span>{/if}
        <span class="name">{text.name}</span>
        {#if text.foot}<span class="suit">{text.foot}</span>{/if}
      </span>
    {/if}
  </span>
</span>

<style>
  .face {
    --h: calc(var(--w) * 600 / 346);
    display: inline-grid;
    place-items: center;
    width: var(--w);
    height: var(--h);
    flex: none;
  }
  .inner {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: var(--r-card);
    overflow: hidden;
    background: var(--c-card-stock);
    box-shadow: var(--shadow-2);
    transform: rotate(var(--turn));
    transition: transform var(--dur-3) var(--ease-out);
    outline: 1px solid color-mix(in srgb, var(--c-ink) 12%, transparent);
    outline-offset: -1px;
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .typeset {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.4em;
    height: 100%;
    padding: 8% 10%;
    border: max(2px, calc(var(--w) * 0.03)) double color-mix(in srgb, var(--c-ink) 35%, transparent);
    border-radius: inherit;
    text-align: center;
    font-family: var(--font-serif);
    color: var(--c-ink);
    font-size: max(9px, calc(var(--w) * 0.12));
    line-height: 1.15;
  }
  .num {
    font-size: 1.1em;
    letter-spacing: 0.08em;
    color: var(--c-ink-muted);
  }
  .name {
    overflow-wrap: anywhere;
  }
  .suit {
    font-family: var(--font-sans);
    font-size: 0.7em;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--c-ink-muted);
  }
  .small .suit,
  .small .num {
    display: none;
  }
  /* A Lenormand card is its number: keep it on the small faces of lists. */
  .small .lenormand .num {
    display: block;
  }
  .glyph {
    font-size: 2em;
    line-height: 1;
  }
  /* Rune glyphs need a font that has them; the name below always carries the meaning. */
  .rune .glyph {
    font-family: 'Noto Sans Runic', 'Segoe UI Historic', 'Junicode', 'Symbola', var(--font-serif);
    font-size: 2.6em;
  }
  .playing .glyph {
    font-family: var(--font-sans);
  }
  .lenormand .num {
    font-size: 1.5em;
    letter-spacing: 0;
    color: var(--c-ink);
  }
  .lenormand .suit {
    font-family: var(--font-serif);
    text-transform: none;
    letter-spacing: 0;
    font-size: 0.9em;
  }
  .playing .suit {
    text-transform: none;
  }
  .back {
    display: block;
    height: 100%;
    background:
      repeating-linear-gradient(45deg, color-mix(in srgb, var(--c-accent) 22%, transparent) 0 2px, transparent 2px 9px),
      repeating-linear-gradient(-45deg, color-mix(in srgb, var(--c-accent) 22%, transparent) 0 2px, transparent 2px 9px),
      var(--c-accent-soft);
    border: max(3px, calc(var(--w) * 0.05)) solid var(--c-card-stock);
    border-radius: inherit;
  }
</style>

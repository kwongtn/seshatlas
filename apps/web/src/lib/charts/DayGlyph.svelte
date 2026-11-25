<script lang="ts">
  // The picture of a Maya day sign, beside its name (the name is the text; the picture is decoration, so it has no alt text and is
  // hidden from assistive technology). A fixed square, so nothing moves while it loads. A picture that does not load (or an
  // address that is not one) hides itself and the name stays. A one-colour set is inverted by the dark theme, the same way the
  // theme tokens choose a side: the media query while the theme is automatic, the attribute when the person chose dark.
  import type { GlyphChoice } from './glyph-sets.svelte.js';

  let { set, glyph }: { set: GlyphChoice; glyph: string } = $props();
  const src = $derived(set.src(glyph));
  let failed = $state<string | null>(null);
</script>

{#if src && failed !== src}
  <img
    class="glyph"
    class:mono={set.monochrome}
    {src}
    alt=""
    aria-hidden="true"
    width="32"
    height="32"
    loading="lazy"
    decoding="async"
    onerror={() => (failed = src)}
  />
{/if}

<style>
  .glyph {
    flex: none;
    display: inline-block;
    box-sizing: border-box;
    width: 2em;
    height: 2em;
    object-fit: contain;
    vertical-align: middle;
    border-radius: 2px;
  }
  /* The built-in pictures are black ink on an opaque white tile: inverted, a black tile with white ink. */
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-theme='light'])) .mono {
      filter: invert(1);
    }
  }
  :global(:root[data-theme='dark']) .mono {
    filter: invert(1);
  }
</style>

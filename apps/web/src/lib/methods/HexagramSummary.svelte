<script lang="ts">
  // One hexagram from `describeCast`: figure, number, Chinese name, pinyin, English gloss and its
  // two trigrams. Names come from the method pack; nothing here is the app's own wording (P2).
  import { effectiveLocaleChain, type HexagramRef, type TrigramRef } from '@seshatlas/core';
  import Hint from '../help/Hint.svelte';
  import { i18n, t, zhLang } from '../i18n/index.svelte.js';
  import HexagramFigure from './HexagramFigure.svelte';
  import { type FigureLine, hexagramInfo, nameParts } from './iching.js';
  import { hexagramLabel } from './iching-prefs.js';

  interface Props {
    hex: HexagramRef;
    title: string;
    /** Line values to draw (a cast shows its changing lines); the hexagram's own lines by default. */
    figure?: readonly FigureLine[] | undefined;
    methodData: Readonly<Record<string, unknown>> | null;
    localeChain?: readonly string[] | undefined;
    heading?: 'h3' | 'p';
    /** A glossary term for an (i) beside the title (Beginner mode, ADR-0084). The title element stays alone. */
    help?: string | undefined;
  }

  const uid = $props.id();
  let { hex, title, figure, methodData, localeChain, heading = 'p', help }: Props = $props();

  const chain = $derived(localeChain ?? effectiveLocaleChain({ ui_locale: i18n.locale }));
  const info = $derived(hexagramInfo(methodData, hex.number));
  const name = $derived(nameParts(hex.name, chain));
  const drawn = $derived(figure ?? hex.lines.map((b): FigureLine => (b ? 1 : 0)));
  const trigrams = $derived([
    { label: t('hexagram.lower'), ref: hex.lower },
    { label: t('hexagram.upper'), ref: hex.upper },
  ]);
  const tri = (r: TrigramRef) => nameParts(r.name, chain);
</script>

<div class="hex" role="group" aria-labelledby="hex-{uid}">
  <HexagramFigure lines={drawn} size="md" decorative />
  <div class="body">
    <div class="titlerow">
      <svelte:element this={heading} class="title" id="hex-{uid}">{title}</svelte:element>
      {#if help}<Hint term={help} />{/if}
    </div>
    {#if hex.number === null}
      <p class="quiet">{t('hexagram.unknown')}</p>
    {:else}
      <p class="name">
        <strong>{hexagramLabel(hex)}</strong>
        {#if name.zh}<span class="zh" lang={zhLang()}>{name.zh}</span>{/if}
        {#if info.pinyin}<span class="pinyin" lang="zh-Latn-pinyin">{info.pinyin}</span>{/if}
        {#if name.gloss}<span class="gloss">{name.gloss}</span>{/if}
      </p>
    {/if}
    <dl class="tri">
      {#each trigrams as { label, ref } (label)}
        {@const n = tri(ref)}
        <div>
          <dt>{label}</dt>
          <dd>
            {#if ref.symbol}<span class="sym" aria-hidden="true">{ref.symbol}</span>{/if}
            {#if n.zh}<span lang={zhLang()}>{n.zh}</span>{/if}
            {#if n.gloss}<span class="gloss">{n.gloss}</span>{/if}
            {#if !n.zh && !n.gloss && ref.key}{ref.key}{/if}
          </dd>
        </div>
      {/each}
    </dl>
  </div>
</div>

<style>
  .hex {
    display: flex;
    gap: var(--sp-4);
    align-items: flex-start;
    min-width: 0;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  .titlerow {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--sp-1);
  }
  .title {
    margin: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  .name {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-1) var(--sp-3);
    margin: 0;
  }
  .zh {
    font-family: var(--font-serif);
    font-size: var(--fs-lg);
    line-height: var(--lh-tight);
  }
  .pinyin,
  .gloss {
    color: var(--c-ink-muted);
  }
  .quiet {
    margin: 0;
    color: var(--c-ink-muted);
  }
  .tri {
    display: grid;
    gap: var(--sp-1);
    margin: 0;
    font-size: var(--fs-sm);
  }
  .tri div {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1) var(--sp-2);
  }
  dt {
    color: var(--c-ink-muted);
  }
  dt::after {
    content: ':';
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .sym {
    font-size: var(--fs-md);
    margin-inline-end: var(--sp-1);
  }
</style>

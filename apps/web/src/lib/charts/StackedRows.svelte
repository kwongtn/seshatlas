<script lang="ts">
  // The phone layout of a wide calculation table: one small block per row (a heading, then labelled lines), so
  // every value stays on screen. It sits next to the table in the page and CSS shows one of the two (`calc-wide`
  // and `calc-stack` in base.css, below 40rem); a display:none one is out of the accessibility tree.
  // `lang` is the language of the calculation's own words (names, stems); the labels follow the interface, and
  // text of the interface (not the calculation) is marked `plain`.
  interface Card {
    key: string;
    title: string;
    /** Printed beside the title and never broken across lines (a stem-branch pair). */
    side?: string | undefined;
    plainTitle?: boolean;
    /** The row the reading is at (marked with aria-current and a heavier heading). */
    current?: boolean;
    rows: readonly (readonly [label: string, value: string, plain?: boolean])[];
  }
  let {
    caption,
    cards,
    lang,
    hideCaption = false,
  }: { caption: string; cards: readonly Card[]; lang?: string; hideCaption?: boolean } = $props();
  const uid = $props.id();
</script>

<div class="calc-stack">
  <p class="cap" class:visually-hidden={hideCaption} id="stack-{uid}">{caption}</p>
  <ul aria-labelledby="stack-{uid}">
    {#each cards as c (c.key)}
      <li aria-current={c.current ? 'true' : undefined}>
        <h5 lang={c.plainTitle ? undefined : lang}>{c.title}{#if c.side}{' '}<span class="side">{c.side}</span>{/if}</h5>
        <dl>
          {#each c.rows as [label, value, plain] (label)}
            <div><dt>{label}</dt><dd lang={plain ? undefined : lang}>{value}</dd></div>
          {/each}
        </dl>
      </li>
    {/each}
  </ul>
</div>

<style>
  .cap {
    margin: 0 0 var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  ul {
    display: grid;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    padding: var(--sp-3);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    font-size: var(--fs-sm);
    min-width: 0;
  }
  li[aria-current='true'] {
    background: var(--c-paper-sunken);
  }
  h5 {
    margin: 0 0 var(--sp-2);
    font-size: var(--fs-base);
    font-weight: var(--fw-medium);
  }
  .side {
    color: var(--c-ink-muted);
    white-space: nowrap;
  }
  dl {
    display: grid;
    gap: var(--sp-1);
    margin: 0;
  }
  dl div {
    display: grid;
    grid-template-columns: minmax(5.5rem, 9.5rem) 1fr;
    gap: var(--sp-3);
  }
  dt {
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
  }
  dd {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>

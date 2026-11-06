<script lang="ts">
  // A picture of the 八字 numbers the tables below hold: the four pillars (stem over branch, the ten god under the stem,
  // the hidden stems under the branch), the 大运 in order with the current one marked, and the five element counts as bars.
  // Each stem and branch is tinted by its element, but the character and the element's name are always written: colour is
  // never the only cue. The picture is hidden from assistive technology (the tables are the full record) and draws no
  // reading of any of it.
  import type { BaziPayload } from '@seshatlas/core';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { baziWords, ELEMENT_KEY } from './bazi-words.js';

  let { payload }: { payload: BaziPayload } = $props();
  const uid = $props.id();
  const { t, lang: langOf, zh, god, elem } = baziWords();
  const lang = $derived(langOf());

  const POSITIONS = ['year', 'month', 'day', 'hour'] as const;
  const pillars = $derived(POSITIONS.map((k) => ({ k, p: payload.pillars[k] })));
  const cycles = $derived(payload.da_yun.cycles);
  const current = $derived(payload.liu_nian.da_yun_index);
  const counts = $derived(
    Object.entries(payload.element_counts.visible) as [keyof typeof ELEMENT_KEY, number][],
  );
  // The bars are counts out of the eight characters.
  const total = $derived(counts.reduce((sum, [, n]) => sum + n, 0));
</script>

<section aria-labelledby="{uid}-h">
  <h4 id="{uid}-h">{t('charts.bzp.title')}</h4>
  <figure>
    <div class="picture" aria-hidden="true">
      <div class="pillars">
        {#each pillars as { k, p } (k)}
          <div class="pillar" class:day={k === 'day'}>
            <p class="pos">{t(`charts.bz.${k}` as MessageKey)}</p>
            <p class="char {ELEMENT_KEY[p.stem_element]}" {lang}>{zh(p.stem)}</p>
            <p class="small" {lang}>{elem(p.stem_element)}</p>
            <p class="small god" {lang}>{god(p.ten_god_stem)}</p>
            <p class="char {ELEMENT_KEY[p.branch_element]}" {lang}>{zh(p.branch)}</p>
            <p class="small" {lang}>{elem(p.branch_element)}</p>
            <p class="small stems" {lang}>{p.hidden_stems.map(zh).join(' ')}</p>
          </div>
        {/each}
      </div>

      <p class="cap">{t('charts.bz.luck')}</p>
      <ol class="luck">
        {#each cycles as c, i (i)}
          <li class:now={current === i}>
            <span class="gz" {lang}>{zh(c.ganzhi)}</span>
            <span class="small">{c.start_age}–{c.end_age}</span>
            <span class="small">{c.start_year}–{c.end_year}</span>
            {#if current === i}<span class="small tag">{t('charts.bz.current')}</span>{/if}
          </li>
        {/each}
      </ol>

      <p class="cap">{t('charts.bz.counts')}</p>
      <ul class="bars">
        {#each counts as [e, n] (e)}
          <li class={ELEMENT_KEY[e]}>
            <span class="name" {lang}>{elem(e)}</span>
            <span class="track"><span class="fill" style:width="{total ? (n / total) * 100 : 0}%"></span></span>
            <span class="n">{n}</span>
          </li>
        {/each}
      </ul>
    </div>
    <figcaption>{t('charts.bzp.caption')}</figcaption>
  </figure>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  h4 {
    font-size: var(--fs-md);
    margin: 0;
  }
  figure {
    margin: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .picture {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    width: 100%;
    max-width: 34rem;
    margin-inline: auto;
  }
  p {
    margin: 0;
  }
  /* The five elements: the colour of a character or a bar (tokens.css; the name is written next to it as well). */
  .wood {
    --tint: var(--c-wood);
  }
  .fire {
    --tint: var(--c-fire);
  }
  .earth {
    --tint: var(--c-earth);
  }
  .metal {
    --tint: var(--c-metal);
  }
  .water {
    --tint: var(--c-water);
  }
  .pillars {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--sp-2);
  }
  .pillar {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-1);
    min-width: 0;
    padding: var(--sp-2) var(--sp-1);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    text-align: center;
  }
  /* The day pillar holds the 日主: a heavier frame and a sunken ground, besides its ten god reading 日主. */
  .pillar.day {
    border-width: 3px;
    padding: calc(var(--sp-2) - 2px) calc(var(--sp-1) - 2px);
    background: var(--c-paper-sunken);
  }
  .pos {
    font-size: var(--fs-xs);
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  .char {
    font-family: var(--font-serif);
    font-size: clamp(2rem, 9vw, 2.75rem);
    font-weight: var(--fw-medium);
    line-height: var(--lh-tight);
    color: var(--tint);
  }
  .small {
    font-size: var(--fs-xs);
    line-height: var(--lh-snug);
    color: var(--c-ink-muted);
    overflow-wrap: anywhere;
  }
  .god {
    color: var(--c-ink);
    margin-bottom: var(--sp-1);
  }
  .stems {
    letter-spacing: 0.1em;
  }
  .cap {
    margin-top: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  /* Ten cycles are two rows of five: they wrap on a phone and need no sideways scroll. */
  .luck {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: var(--sp-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .luck li {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    padding: var(--sp-1) 1px;
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-sm);
    background: var(--c-paper-raised);
    text-align: center;
  }
  .luck li.now {
    border: 3px solid var(--c-accent);
    padding: calc(var(--sp-1) - 2px) 0;
    background: var(--c-accent-soft);
  }
  /* Years such as 2023–2032 stay on one line in a fifth of a phone's width. */
  .luck .small {
    font-size: 0.6875rem;
  }
  .gz {
    font-family: var(--font-serif);
    font-size: var(--fs-md);
    font-weight: var(--fw-medium);
  }
  .tag {
    color: var(--c-ink);
    font-weight: var(--fw-semibold);
  }
  .bars {
    display: grid;
    gap: var(--sp-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .bars li {
    display: grid;
    grid-template-columns: minmax(3.5rem, 7rem) 1fr 1.5rem;
    align-items: center;
    gap: var(--sp-2);
    font-size: var(--fs-sm);
  }
  .name {
    color: var(--tint);
    font-weight: var(--fw-medium);
  }
  .track {
    height: 0.75rem;
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-pill);
    background: var(--c-paper-raised);
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    background: var(--tint);
  }
  .n {
    text-align: end;
    font-variant-numeric: tabular-nums;
  }
  figcaption {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  /* Forced colours turn every background to the page's: keep the bars and the frames visible with system colours. */
  @media (forced-colors: active) {
    .fill {
      background: CanvasText;
    }
    .pillar.day,
    .luck li.now {
      border-color: Highlight;
    }
  }
</style>

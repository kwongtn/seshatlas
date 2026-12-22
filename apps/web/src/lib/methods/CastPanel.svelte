<script lang="ts">
  // An I Ching cast on the reading page (SPEC §7.7): the figure, the technique and the person's
  // note, the primary and relating hexagram, the classical text of the pack (shown as source text,
  // never as the app's words, P2) and the facts worked out from the line values. The caller adds
  // no heading. Nothing is shown for a missing or unusable cast.
  import {
    castLinesValid,
    describeCast,
    effectiveLocaleChain,
    type RegroupHalf,
  } from '@seshatlas/core';
  import Hint from '../help/Hint.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';
  import HexagramFigure from './HexagramFigure.svelte';
  import HexagramSummary from './HexagramSummary.svelte';
  import { hexagramInfo, isTechnique, nameParts } from './iching.js';
  import { ichingPrefs } from './iching-prefs.js';
  import RegroupPanel from './RegroupPanel.svelte';

  interface Props {
    cast: Record<string, unknown> | null;
    /** The method's data tables; null when not loaded or unavailable. */
    methodData: Record<string, unknown> | null;
    localeChain?: readonly string[] | undefined;
    /** The half the regroup block uses when changing lines are in both; the person's choice. */
    half?: RegroupHalf | undefined;
  }

  const uid = $props.id();
  let { cast, methodData, localeChain, half = $bindable() }: Props = $props();

  const chain = $derived(localeChain ?? effectiveLocaleChain({ ui_locale: i18n.locale }));
  const lines = $derived(cast && castLinesValid(cast.lines) ? cast.lines : null);
  const technique = $derived(isTechnique(cast?.technique) ? cast.technique : null);
  const note = $derived(typeof cast?.note === 'string' ? cast.note.trim() : '');
  const facts = $derived(lines ? describeCast(lines, methodData, technique) : null);
  const info = $derived(hexagramInfo(methodData, facts?.primary.number));
  // 用九 / 用六: the extra text of hexagram 1 and 2 when all six lines change.
  const extra = $derived(
    facts && facts.changing.length === 6 && info.extra_line_zh ? info.extra_line_zh : null,
  );
  const lineTexts = $derived(
    facts && info.lines_zh
      ? facts.changing.map((n) => ({ n, text: info.lines_zh?.[n - 1] ?? '' })).filter((x) => x.text)
      : [],
  );
  const hasClassical = $derived(!!info.judgment_zh || lineTexts.length > 0 || !!extra);
  const prefs = $derived(ichingPrefs());
  const trigramText = (r: {
    name: Parameters<typeof nameParts>[0];
    key: string | null;
    symbol: string | null;
  }) => {
    const n = nameParts(r.name, chain);
    return [r.symbol, n.zh, n.gloss].filter(Boolean).join(' ') || (r.key ?? '');
  };
</script>

{#if lines && facts}
  <section class="cast" aria-labelledby="cast-{uid}">
    <h2 id="cast-{uid}">{t('cast.title')}</h2>

    <div class="top">
      <HexagramFigure lines={lines} size="lg" />
      <dl class="meta">
        {#if technique}
          <div>
            <dt>{t('cast.technique')}</dt>
            <dd>{t('iching.technique', { technique })}</dd>
          </div>
        {/if}
        <div>
          <dt>{t('cast.values')}</dt>
          <dd>{lines.join(', ')}</dd>
        </div>
        {#if note}
          <div>
            <dt>{t('cast.note')}</dt>
            <dd class="note">{note}</dd>
          </div>
        {/if}
      </dl>
    </div>

    {#if methodData}
      <!-- The person's order: 本卦, 之卦 (only when a line changes) and 互卦, stacked or side by side (Settings, ADR-0161). -->
      <div class="hexes" class:row={prefs.hexagram_flow === 'row'}>
        {#each prefs.hexagram_sequence as part (part)}
          {#if part === 'primary'}
            <HexagramSummary
              hex={facts.primary}
              title={t('hexagram.primary')}
              figure={lines}
              {methodData}
              localeChain={chain}
              heading="h3"
              help="iching:primary-hexagram"
            />
          {:else if part === 'relating' && facts.changing.length}
            <HexagramSummary
              hex={facts.relating}
              title={t('hexagram.relating')}
              {methodData}
              localeChain={chain}
              heading="h3"
            />
          {:else if part === 'nuclear'}
            <HexagramSummary
              hex={facts.nuclear}
              title={t('hexagram.nuclear')}
              {methodData}
              localeChain={chain}
              heading="h3"
            />
          {/if}
        {/each}
      </div>

      <RegroupPanel {lines} {methodData} {chain} bind:half />

      {#if hasClassical}
        <section class="classical" aria-labelledby="cl-{uid}">
          <h3 id="cl-{uid}">{t('cast.classical')}</h3>
          {#if info.judgment_zh}
            <figure>
              <figcaption>{t('cast.judgment')}</figcaption>
              <p lang="zh-Hant">{info.judgment_zh}</p>
            </figure>
          {/if}
          {#each lineTexts as x (x.n)}
            <figure>
              <figcaption>{t('cast.lineText', { n: x.n })}</figcaption>
              <p lang="zh-Hant">{x.text}</p>
            </figure>
          {/each}
          {#if extra}
            <figure>
              <figcaption>{t('cast.extraLine')}</figcaption>
              <p lang="zh-Hant">{extra}</p>
            </figure>
          {/if}
        </section>
      {/if}

      <section class="derived" aria-labelledby="dv-{uid}">
        <h3 id="dv-{uid}">{t('cast.derived')}</h3>
        <table>
          <tbody>
            <tr>
              <th scope="row">{t('hexagram.lower')}</th>
              <td>{trigramText(facts.primary.lower)}</td>
            </tr>
            <tr>
              <th scope="row">{t('hexagram.upper')}</th>
              <td>{trigramText(facts.primary.upper)}</td>
            </tr>
            <tr>
              <th scope="row">{t('hexagram.changingLines')} <Hint term="iching:changing-line" /></th>
              <td>{facts.changing.length ? facts.changing.join(', ') : t('hexagram.noChanging')}</td>
            </tr>
          </tbody>
        </table>
      </section>
    {:else}
      <p class="quiet">{t('cast.noTable')}</p>
    {/if}
  </section>
{/if}

<style>
  .cast {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  h2,
  h3 {
    margin: 0;
  }
  h3 {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  .top,
  .hexes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-5);
    align-items: flex-start;
  }
  /* Stacked unless the person chose side by side; each then takes the room of its figure and words. */
  .hexes:not(.row) {
    flex-direction: column;
  }
  .hexes.row > :global(*) {
    flex: 1 1 16rem;
  }
  .meta {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    min-width: 0;
    flex: 1 1 14rem;
  }
  .meta div {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--sp-2);
  }
  dt {
    color: var(--c-ink-muted);
  }
  dt::after {
    content: ':';
  }
  dd {
    margin: 0;
    min-width: 0;
  }
  .note {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .classical,
  .derived {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  figure {
    margin: 0;
  }
  figcaption {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  figure p {
    margin: 0;
    font-family: var(--font-serif);
    font-size: var(--fs-md);
    overflow-wrap: anywhere;
  }
  table {
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  th,
  td {
    padding: var(--sp-1) var(--sp-3) var(--sp-1) 0;
    text-align: start;
    vertical-align: top;
  }
  th {
    font-weight: var(--fw-regular);
    color: var(--c-ink-muted);
    white-space: nowrap;
  }
  .quiet {
    margin: 0;
    color: var(--c-ink-muted);
  }
</style>

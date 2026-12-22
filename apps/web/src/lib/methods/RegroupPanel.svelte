<script lang="ts">
  // Regrouped halves (半相重组, SPEC §7.7): six hexagrams from the half that holds the changing lines, as numbers and
  // names only (P2). With changing lines in both halves the person chooses; the app never picks one (P1). Closed by
  // default, as most casts have a changing line; whether it is open is not stored.
  import { describeCast, kingWenLines, type RegroupHalf, regroup } from '@seshatlas/core';
  import Disclosure from '../components/Disclosure.svelte';
  import Segmented from '../components/Segmented.svelte';
  import { t, zhLang } from '../i18n/index.svelte.js';
  import HexagramFigure from './HexagramFigure.svelte';
  import { nameParts } from './iching.js';
  import { hexagramLabel } from './iching-prefs.js';

  interface Props {
    /** Six values from 6 to 9, bottom line first. */
    lines: readonly number[];
    methodData: Record<string, unknown>;
    chain: readonly string[];
    /** Counts only when both halves change; not stored. */
    half?: RegroupHalf | undefined;
  }

  const uid = $props.id();
  let { lines, methodData, chain, half = $bindable() }: Props = $props();

  const result = $derived(regroup(lines, half ? { half } : {}));
  const both = $derived(
    lines.slice(0, 3).some((v) => v === 6 || v === 9) &&
      lines.slice(3).some((v) => v === 6 || v === 9),
  );
  const rows = $derived(
    result.ok
      ? result.rows.map(({ pair, number }) => {
          const bits = [...kingWenLines(number)].map((b) => (b === '1' ? 7 : 8));
          return { pair, hex: describeCast(bits, methodData)?.primary };
        })
      : [],
  );
</script>

{#if result.ok || result.reason === 'both_halves'}
  <section class="regroup" aria-labelledby="rg-{uid}">
    <Disclosure id="rg-{uid}" label={t('regroup.title')}>
      <div class="body">
      {#if both}
        <Segmented
          label={t('regroup.half')}
          options={[
            { value: 'lower', label: t('regroup.lower') },
            { value: 'upper', label: t('regroup.upper') },
          ]}
          value={half ?? ''}
          onchange={(v) => (half = v === 'upper' ? 'upper' : 'lower')}
        />
      {/if}
      {#if result.ok}
        <p class="legend">{t('regroup.legend')}</p>
        <ul>
          {#each rows as { pair, hex } (pair)}
            {#if hex}
              {@const name = nameParts(hex.name, chain)}
              <li>
                <span class="pair">{pair}</span>
                <HexagramFigure lines={hex.lines.map((b) => (b ? 1 : 0))} size="sm" decorative />
                <span class="words">
                  <strong>{hexagramLabel(hex) ?? t('hexagram.unknown')}</strong>
                  {#if name.zh}<span class="zh" lang={zhLang()}>{name.zh}</span>{/if}
                  {#if name.gloss}<span class="gloss">{name.gloss}</span>{/if}
                </span>
              </li>
            {/if}
          {/each}
        </ul>
      {:else}
        <p class="legend">{t('regroup.choose')}</p>
      {/if}
      </div>
    </Disclosure>
  </section>
{/if}

<style>
  .regroup {
    min-width: 0;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .legend {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-width: 0;
  }
  .pair {
    font-family: var(--font-mono);
  }
  .words {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--sp-2);
    min-width: 0;
  }
  .zh {
    font-family: var(--font-serif);
    font-size: var(--fs-md);
  }
  .gloss {
    color: var(--c-ink-muted);
  }
</style>

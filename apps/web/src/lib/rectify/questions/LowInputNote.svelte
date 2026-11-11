<script lang="ts">
  // What is missing when the answers so far leave the search without windows (plan 6.2, MRE.3 U4): which of the five states it is, what
  // input is absent, and which answers would bound the search, cheapest first. It never blocks: every question below stays answerable.
  import { effectiveLocaleChain, type LowInput, type Question, resolveI18n } from '@seshatlas/core';
  import { formatNumber, i18n, t } from '../../i18n/index.svelte.js';

  interface Props {
    low: LowInput;
    bounding: readonly Question[];
    /** The Set-up screen of this case. */
    setupHref: string;
    onpick: (q: Question) => void;
  }
  let { low, bounding, setupHref, onpick }: Props = $props();

  const uid = $props.id();
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  const hours = $derived(formatNumber(Math.round((low.axes.time_of_day_minutes / 60) * 10) / 10));
</script>

<section class="low" aria-labelledby="low-{uid}" data-low-input={low.state}>
  <h2 id="low-{uid}">{t('rectify.q.low.title')}</h2>
  <p>
    {#if low.state === 'time_axis_only'}
      {t('rectify.q.low.time_axis_only', { hours })}
    {:else}
      {t(`rectify.q.low.${low.state}`)}
    {/if}
  </p>
  {#if low.missing.length > 0}
    <ul aria-label={t('rectify.q.low.missingLabel')}>
      {#each low.missing as m (m)}<li>{t(`rectify.q.low.missing.${m}`)}</li>{/each}
    </ul>
  {/if}
  {#if bounding.length > 0}
    <p id="bound-{uid}">{t('rectify.q.low.bounding')}</p>
    <ul aria-labelledby="bound-{uid}">
      {#each bounding as q (q.id)}
        <li>
          <button type="button" class="link" onclick={() => onpick(q)}>
            {resolveI18n(q.text, chain) ?? q.id}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  <p><a href={setupHref}>{t('rectify.q.low.setup')}</a></p>
</section>

<style>
  .low {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-inline-start: 3px solid var(--c-warning);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
  }
  h2 {
    margin: 0;
    font-size: var(--fs-md, 1rem);
  }
  p,
  ul {
    margin: 0;
  }
  ul {
    padding-inline-start: 1.25rem;
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    min-block-size: var(--tap);
    color: var(--c-accent);
    font: inherit;
    text-align: start;
    text-decoration: underline;
    cursor: pointer;
  }
</style>

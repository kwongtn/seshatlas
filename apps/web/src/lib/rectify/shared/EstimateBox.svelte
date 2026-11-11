<script lang="ts">
  // The one-line estimate (plan 6.5.4): where a search runs and how long it may take, as the range the device's own benchmark gives
  // (R3: the point estimate times the band), then the plain notes that make it larger. Arithmetic only (P2). It does not decide the
  // level or ask for a confirmation: the run panel does, from the same estimate. It is not a live region, because it changes at every
  // answer; the run panel announces what matters.
  import type { Estimate } from '@seshatlas/core';
  import { t } from '../../i18n/index.svelte.js';

  interface Props {
    estimate: Estimate | null;
    /** The estimate is being made again (an answer changed). */
    busy?: boolean;
  }
  let { estimate, busy = false }: Props = $props();

  const SECOND = 1000;
  const MINUTE = 60 * SECOND;
  const HOUR = 60 * MINUTE;

  /** The range in whole seconds, minutes or hours, chosen by the high end; the low end is never shown as less than 1. */
  const range = $derived.by(() => {
    if (!estimate) return '';
    const { low_ms, high_ms } = estimate;
    if (high_ms < SECOND) return t('rectify.estimate.under');
    const [unit, size] =
      high_ms < 90 * SECOND
        ? (['seconds', SECOND] as const)
        : high_ms < 90 * MINUTE
          ? (['minutes', MINUTE] as const)
          : (['hours', HOUR] as const);
    const high = Math.ceil(high_ms / size);
    const low = Math.min(high, Math.max(1, Math.floor(low_ms / size)));
    const words = t(`rectify.estimate.unit.${unit}`, { n: high });
    return low === high
      ? t('rectify.estimate.about', { high, unit: words })
      : t('rectify.estimate.range', { low, high, unit: words });
  });
</script>

<div class="estimate" aria-busy={busy}>
  {#if !estimate}
    <p class="line">{t('rectify.estimate.none')}</p>
  {:else}
    <p class="line">
      {t('rectify.estimate.line', { where: t(`rectify.estimate.where.${estimate.runner}`), range })}
    </p>
    {#if estimate.notes.length > 0}
      <ul>
        {#each estimate.notes as note (note)}
          <li>{t(`rectify.estimate.note.${note}`)}</li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .estimate {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .estimate[aria-busy='true'] {
    opacity: 0.7;
  }
  p {
    margin: 0;
  }
  ul {
    margin: 0;
    padding-inline-start: 1.25rem;
  }
</style>

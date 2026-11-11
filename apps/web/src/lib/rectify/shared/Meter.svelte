<script lang="ts">
  // The remaining-uncertainty meter (plan 6.6): what the person gave, then what is left, as windows, days and mean feasible hours a day.
  // The picture is a bar of "now" against "before" and the figures beside it; both are hidden from assistive technology and replaced by
  // one sentence with the same numbers (WCAG: no meaning by the bar alone). Arithmetic only: it never says what the numbers mean.
  import type { Measure } from '@seshatlas/core';
  import Hint from '../../help/Hint.svelte';
  import { formatNumber, t } from '../../i18n/index.svelte.js';

  interface Props {
    /** The measure of everything the person gave, or null before a first result. */
    before: Measure | null;
    /** The measure after the answers, or null while it is not computed (then only `before` is shown). */
    after?: Measure | null;
  }
  let { before, after = null }: Props = $props();

  const uid = $props.id();

  function words(m: Measure) {
    return {
      windows: t('rectify.meter.windows', { n: m.windows }),
      days: t('rectify.meter.days', { n: m.days }),
      hours: t('rectify.meter.hours', {
        hours: formatNumber(Math.round(m.hours_per_day * 10) / 10),
      }),
    };
  }

  const was = $derived(before ? words(before) : null);
  const now = $derived(after ? words(after) : null);
  /** Share of the feasible time that is left, 0..100, when both measures are known and there was time to start with. */
  const share = $derived(
    before && after && before.total_ms > 0
      ? Math.min(100, (after.total_ms / before.total_ms) * 100)
      : null,
  );
  /** A sliver stays visible when something is left, so the bar never reads as "empty" by rounding. */
  const fill = $derived(
    share === null || !after || after.total_ms === 0 ? 0 : Math.round(Math.max(share, 2) * 10) / 10,
  );
  const left = $derived(
    after && after.total_ms === 0
      ? t('rectify.meter.empty')
      : share === null
        ? ''
        : share < 1
          ? t('rectify.meter.leftTiny')
          : t('rectify.meter.left', { percent: Math.round(share) }),
  );
  const summary = $derived(
    was && now
      ? t('rectify.meter.summary', {
          fromWindows: was.windows,
          fromDays: was.days,
          fromHours: was.hours,
          toWindows: now.windows,
          toDays: now.days,
          toHours: now.hours,
        })
      : was
        ? t('rectify.meter.summaryOnly', was)
        : '',
  );
</script>

<div class="meter" role="group" aria-labelledby="meter-{uid}">
  <p class="title">
    <span id="meter-{uid}">{t('rectify.meter.title')}</span>
    <Hint term="app:rectify-feasible" />
  </p>
  {#if !was}
    <p class="none">{t('rectify.meter.none')}</p>
  {:else}
    <p class="visually-hidden">{summary} {left}</p>
    <div class="figures" aria-hidden="true">
      <p><b>{t('rectify.meter.before')}</b> {was.windows} · {was.days} · {was.hours}</p>
      {#if now}
        <p><b>{t('rectify.meter.after')}</b> {now.windows} · {now.days} · {now.hours}</p>
        <div class="track"><div class="fill" style:inline-size="{fill}%"></div></div>
        <p class="left">{left}</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .meter {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  p {
    margin: 0;
  }
  .title {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-weight: var(--fw-semibold);
  }
  .figures {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    font-variant-numeric: tabular-nums;
  }
  .figures b {
    display: inline-block;
    min-inline-size: 5ch;
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  .track {
    block-size: 0.5rem;
    border-radius: var(--r-pill);
    background: var(--c-paper-sunken);
    border: 1px solid var(--c-line);
    overflow: hidden;
  }
  .fill {
    block-size: 100%;
    background: var(--c-accent);
  }
  .left,
  .none {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>

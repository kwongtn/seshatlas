<script lang="ts">
  // A search that is running (plan 6.5.4): the step it is in, a bar of `done` out of `total`, the time left in that step and Cancel.
  // The time left comes from the rate seen so far in the step (the run store), never from the estimate, so it is blank until the step
  // has moved. Cancel always works and loses nothing. The bar is a native <progress>: a screen reader reads its value when it is
  // reached, and the panel's own status line says only that the search started and stopped (the bar is not read out at every tick).
  import type { Progress, RunnerKind } from '@seshatlas/core';
  import Button from '../../components/Button.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { leftIn } from './panel.js';

  interface Props {
    progress: Progress | null;
    remainingMs: number | null;
    runner: RunnerKind | null;
    oncancel: () => void;
    /** The soft stage is counting (it has its own title). */
    soft?: boolean;
  }
  let { progress, remainingMs, runner, oncancel, soft = false }: Props = $props();

  const where = $derived(t(`rectify.run.where.${runner ?? 'browser-worker'}`));
  const left = $derived.by(() => {
    if (remainingMs === null) return t('rectify.run.progress.leftNone');
    const { unit, n } = leftIn(remainingMs);
    return t('rectify.run.progress.left', { time: t(`rectify.run.time.${unit}`, { n }) });
  });
</script>

<div class="progress" data-testid="run-progress">
  <p class="head">
    <strong>
      {soft ? t('rectify.run.soft.progress.title', { where }) : t('rectify.run.progress.title', { where })}
    </strong>
  </p>
  {#if progress}
    <p class="meta">{t(`rectify.run.phase.${progress.phase}`)}</p>
    {#if progress.total > 0}
      <progress
        max={progress.total}
        value={Math.min(progress.done, progress.total)}
        aria-label={t('rectify.run.progress.label')}
      ></progress>
      <p class="meta">{t('rectify.run.progress.count', { done: progress.done, total: progress.total })}</p>
    {/if}
  {:else}
    <p class="meta">{t('rectify.run.preparing')}</p>
  {/if}
  <p class="meta">{left}</p>
  <div class="actions">
    <Button onclick={oncancel}>{t('rectify.run.cancel')}</Button>
    <span class="meta">{t('rectify.run.progress.safe')}</span>
  </div>
</div>

<style>
  .progress {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  progress {
    width: 100%;
    max-width: 32rem;
    height: 0.75rem;
    accent-color: var(--c-accent);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
  }
</style>

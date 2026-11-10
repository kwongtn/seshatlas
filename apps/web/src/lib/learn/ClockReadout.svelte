<script lang="ts">
  // The scene clock as text (plan 5.5). `role="timer"` is not announced: a ticking clock must not speak every second. The
  // state (following, set by hand, paused) is written out, never colour alone.
  import { t } from '../i18n/index.svelte.js';
  import type { LiveMode } from './scene-time.svelte.js';

  /** The scene time already formatted by the lab (its own zone and clocks); the kit does no calendar arithmetic. */
  let { text, mode }: { text: string; mode: LiveMode } = $props();

  const status = $derived(
    mode === 'live'
      ? t('learn.live.following')
      : mode === 'paused'
        ? t('learn.live.paused')
        : t('learn.live.manual'),
  );
</script>

<div class="clock" role="timer" aria-live="off" aria-label={t('learn.live.clock')}>
  <span class="time">{text}</span>
  <span class="status">{status}</span>
</div>

<style>
  .clock {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-2) var(--sp-3);
  }
  .time {
    font-size: var(--fs-md);
    font-variant-numeric: tabular-nums;
  }
  .status {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>

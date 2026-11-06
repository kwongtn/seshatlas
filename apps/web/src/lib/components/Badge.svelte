<script lang="ts">
  // Small status label. Text always carries the meaning; colour only supports it.
  import type { Snippet } from 'svelte';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
    icon?: IconName;
    title?: string;
    children: Snippet;
  }
  let { tone = 'neutral', icon, title, children }: Props = $props();
</script>

<span class="badge {tone}" {title}>
  {#if icon}<Icon name={icon} size={13} strokeWidth={1.9} />{/if}
  {@render children()}
</span>

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
    padding: 0.1em 0.55em;
    border-radius: var(--r-sm);
    font-size: var(--fs-xs);
    font-weight: var(--fw-medium);
    line-height: 1.5;
    white-space: nowrap;
    background: var(--c-paper-sunken);
    color: var(--c-ink-muted);
    letter-spacing: 0.01em;
  }
  .accent {
    background: var(--c-accent-soft);
    color: var(--c-accent);
  }
  .success {
    background: var(--c-success-soft);
    color: var(--c-success);
  }
  .warning {
    background: var(--c-warning-soft);
    color: var(--c-warning);
  }
  .danger {
    background: var(--c-danger-soft);
    color: var(--c-danger);
  }
</style>

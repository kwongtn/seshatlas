<script lang="ts">
  // A boxed note: what to know, or what to be careful about. Tone is never the only signal: an icon
  // and the words carry it.
  import type { Snippet } from 'svelte';
  import Icon, { type IconName } from '../components/Icon.svelte';

  interface Props {
    tone?: 'info' | 'warning' | 'danger';
    title?: string | undefined;
    icon?: IconName;
    children: Snippet;
  }
  let { tone = 'info', title, icon, children }: Props = $props();
  const glyph = $derived(icon ?? (tone === 'info' ? 'info' : 'alert'));
</script>

<div class="callout {tone}">
  <span class="mark" aria-hidden="true"><Icon name={glyph} size={18} /></span>
  <div class="text">
    {#if title}<p class="title">{title}</p>{/if}
    {@render children()}
  </div>
</div>

<style>
  .callout {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--sp-3);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--tone-line);
    border-inline-start-width: 4px;
    border-radius: var(--r-md);
    background: var(--tone-soft);
    color: var(--c-ink);
  }
  .info {
    --tone-line: var(--c-line-strong);
    --tone-soft: var(--c-paper-sunken);
    --tone-ink: var(--c-ink-muted);
  }
  .warning {
    --tone-line: var(--c-warning);
    --tone-soft: var(--c-warning-soft);
    --tone-ink: var(--c-warning);
  }
  .danger {
    --tone-line: var(--c-danger);
    --tone-soft: var(--c-danger-soft);
    --tone-ink: var(--c-danger);
  }
  .mark {
    margin-top: 2px;
    color: var(--tone-ink);
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .title {
    font-weight: var(--fw-semibold);
  }
  .text :global(p) {
    margin: 0;
  }
</style>

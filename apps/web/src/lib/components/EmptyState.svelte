<script lang="ts">
  // Says what is missing and what to do next.
  import type { Snippet } from 'svelte';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    title: string;
    body?: string;
    icon?: IconName;
    actions?: Snippet;
    compact?: boolean;
  }
  let { title, body, icon = 'card', actions, compact = false }: Props = $props();
</script>

<div class="empty" class:compact>
  <span class="mark" aria-hidden="true"><Icon name={icon} size={compact ? 22 : 28} strokeWidth={1.3} /></span>
  <p class="title serif">{title}</p>
  {#if body}<p class="body">{body}</p>{/if}
  {#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-7) var(--sp-4);
    text-align: center;
  }
  .compact {
    padding: var(--sp-5) var(--sp-3);
  }
  .mark {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    margin-bottom: var(--sp-2);
    border: 1px dashed var(--c-line-strong);
    border-radius: 50%;
    color: var(--c-ink-muted);
  }
  .compact .mark {
    width: 44px;
    height: 44px;
  }
  .title {
    font-size: var(--fs-lg);
  }
  .compact .title {
    font-size: var(--fs-md);
  }
  .body {
    max-width: 36ch;
    color: var(--c-ink-muted);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--sp-2);
    margin-top: var(--sp-3);
  }
</style>

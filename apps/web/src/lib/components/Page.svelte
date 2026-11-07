<script lang="ts">
  // Page frame: document title, one h1, optional lead and actions, and a readable width.
  import type { Snippet } from 'svelte';
  import Hint from '../help/Hint.svelte';

  interface Props {
    title: string;
    /** Shown above the title (a date, a breadcrumb). */
    eyebrow?: string | undefined;
    lead?: string | undefined;
    /** A Beginner mode term (`app:...`) for an (i) at the end of the lead (ADR-0080). Needs a lead. */
    help?: string | undefined;
    width?: 'narrow' | 'normal' | 'wide';
    /** Visually hide the h1 (it stays the page's heading for screen readers). */
    hideTitle?: boolean;
    actions?: Snippet;
    children: Snippet;
  }
  let {
    title,
    eyebrow,
    lead,
    help,
    width = 'normal',
    hideTitle = false,
    actions,
    children,
  }: Props = $props();
</script>

<svelte:head><title>{title} · Seshatlas</title></svelte:head>

<div class="page {width}">
  <header class="head" class:visually-hidden={hideTitle}>
    <div class="titles">
      {#if eyebrow}<p class="eyebrow">{eyebrow}</p>{/if}
      <h1>{title}</h1>
      {#if lead}<p class="lead">{lead}{#if help} <Hint term={help} />{/if}</p>{/if}
    </div>
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </header>
  {@render children()}
</div>

<style>
  .page {
    width: 100%;
    margin: 0 auto;
    padding: var(--sp-5) var(--gutter) 0;
  }
  .narrow {
    max-width: 40rem;
  }
  .normal {
    max-width: 56rem;
  }
  .wide {
    max-width: 78rem;
  }
  @media (min-width: 64rem) {
    .page {
      padding: var(--sp-6) var(--sp-6) 0;
    }
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--sp-3) var(--sp-4);
    margin-bottom: var(--sp-5);
  }
  .titles {
    min-width: 0;
    flex: 1 1 20rem;
  }
  .eyebrow {
    margin-bottom: var(--sp-1);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
    letter-spacing: 0.02em;
  }
  h1 {
    font-size: var(--fs-xl);
  }
  @media (min-width: 40rem) {
    h1 {
      font-size: var(--fs-2xl);
    }
  }
  .lead {
    margin-top: var(--sp-2);
    max-width: var(--measure);
    color: var(--c-ink-muted);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
</style>
